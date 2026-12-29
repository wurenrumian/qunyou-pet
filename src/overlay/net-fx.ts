/**
 * Pure DOM/SVG overlay FX for the "发射捕获网" (mode: `net`) long-press action.
 *
 * Flat, front-facing spider-web net: radial spoke threads converging on the hub with
 * concentric polygonal rings and a braided rope rim. Single plane, no dome/bag/perspective.
 * Strictly visual (no window capture, no food/decor mutations), pointer-events: none,
 * high-contrast dual-stroke hemp lines (dark outline + warm cord) for both light and
 * dark desktops, full cleanup on end/re-trigger/dispose, and prefers-reduced-motion support.
 */

import type { EffectsAimPayload, EffectsExecutePayload } from '../preload/effects';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Warm natural hemp rope accent; paired with dark underlay strokes for light/dark walls. */
export const AIM_NET_ACCENT = '#d4a259';

/** Base radius (px) of the flat spider-web net when `netScale === 1`. */
const BASE_NET_RADIUS = 58;
const WEB_SPOKE_COUNT = 10;
/** Slight per-spoke length variation so the spread edge reads as a thrown net, not a perfect circle. */
const WEB_SPOKE_FACTORS = [1, 0.95, 1.03, 0.98, 1.02, 0.94, 1.01, 1.04, 0.96, 0.99] as const;
/** Concentric ring radii as fractions of each spoke's length (outer rim is always 1). */
export const WEB_RINGS_FULL = [0.28, 0.5, 0.7, 0.86] as const;
const WEB_RINGS_SMALL = [0.44, 0.74] as const;

interface Point {
  x: number;
  y: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function easeInCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * u;
}

function easeOutBack(t: number): number {
  const u = clamp(t, 0, 1) - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
}

function quadPoint(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag) as SVGElementTagNameMap[K];
  for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, String(val));
  return el;
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Smoothly scale total capture-net duration with charge, bounded to [800, baseMs]. */
function resolveNetDurationMs(baseMs: number, charge: number): number {
  const clampedBase = clamp(Math.round(Number.isFinite(baseMs) ? baseMs : 1600), 800, 3000);
  const c = clamp(Number.isFinite(charge) ? charge : 1, 0, 1);
  return clamp(Math.round(clampedBase * (0.65 + 0.35 * c)), 800, clampedBase);
}

/**
 * Build flat spider-web geometry: radial spokes from the hub plus concentric polygonal
 * rings (straight chords between spokes), closed by the outer rim outline.
 */
export function buildWebGeometry(
  radius: number,
  ringFractions: readonly number[],
): { outline: string; lattice: string } {
  const tips: Point[] = [];
  for (let i = 0; i < WEB_SPOKE_COUNT; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / WEB_SPOKE_COUNT;
    const r = radius * WEB_SPOKE_FACTORS[i % WEB_SPOKE_FACTORS.length];
    tips.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  const polygon = (scale: number): string => {
    const parts = tips.map((p, i) => {
      const cmd = i === 0 ? 'M' : 'L';
      return `${cmd} ${(p.x * scale).toFixed(1)} ${(p.y * scale).toFixed(1)}`;
    });
    return `${parts.join(' ')} Z`;
  };
  let lattice = '';
  for (const p of tips) lattice += `M 0 0 L ${p.x.toFixed(1)} ${p.y.toFixed(1)} `;
  for (const f of ringFractions) lattice += `${polygon(f)} `;
  return { outline: polygon(1), lattice };
}

/** Point on the top spoke tip of a flat web net after an in-plane rotation. */
function rimTopPoint(center: Point, radius: number, rotDeg: number): Point {
  const rad = (rotDeg * Math.PI) / 180;
  return {
    x: center.x + Math.sin(rad) * radius,
    y: center.y - Math.cos(rad) * radius,
  };
}

/* ---------- Aim reticle flat spider-web hint ---------- */

let aimReticleSvg: SVGSVGElement | null = null;
let aimReticleGroup: SVGGElement | null = null;
let aimFace: SVGPathElement | null = null;
let aimMeshUnder: SVGPathElement | null = null;
let aimMeshTop: SVGPathElement | null = null;
let aimRimUnder: SVGPathElement | null = null;
let aimRimTop: SVGPathElement | null = null;

function ensureAimReticle(aimLayer: HTMLElement): void {
  if (aimReticleSvg && aimReticleSvg.parentElement === aimLayer) return;
  hideNetAimReticle();
  const svg = svgEl('svg', {
    class: 'lp-net-aim-svg',
    'aria-hidden': 'true',
  });
  const group = svgEl('g', { class: 'lp-net-aim-group' });
  const face = svgEl('path', { class: 'lp-net-aim-face' });
  const meshUnder = svgEl('path', { class: 'lp-net-aim-mesh-under' });
  const meshTop = svgEl('path', { class: 'lp-net-aim-mesh-top' });
  const rimUnder = svgEl('path', { class: 'lp-net-aim-rim-under' });
  const rimTop = svgEl('path', { class: 'lp-net-aim-rim-top' });
  group.append(face, meshUnder, meshTop, rimUnder, rimTop);
  svg.appendChild(group);
  aimLayer.appendChild(svg);
  aimReticleSvg = svg;
  aimReticleGroup = group;
  aimFace = face;
  aimMeshUnder = meshUnder;
  aimMeshTop = meshTop;
  aimRimUnder = rimUnder;
  aimRimTop = rimTop;
}

/** Draw a miniature flat spider-web net as the aim hint. */
export function updateNetAimReticle(aimLayer: HTMLElement, payload: EffectsAimPayload): void {
  ensureAimReticle(aimLayer);
  if (!aimReticleSvg || !aimReticleGroup || !aimFace || !aimMeshUnder || !aimMeshTop || !aimRimUnder || !aimRimTop) {
    return;
  }

  const { target, width, height } = payload;
  const unit = clamp(payload.unit, 0.55, 1.4);
  const charge = clamp(payload.charge, 0, 1);
  const r = (20 - 5.5 * charge + 3 * unit) * 0.92;
  const { outline, lattice } = buildWebGeometry(r, WEB_RINGS_SMALL);

  aimReticleSvg.setAttribute('width', String(width));
  aimReticleSvg.setAttribute('height', String(height));
  aimReticleSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  aimReticleSvg.dataset.ready = String(charge >= 0.99);
  aimReticleGroup.setAttribute('transform', `translate(${target.x.toFixed(1)} ${target.y.toFixed(1)})`);
  aimFace.setAttribute('d', outline);
  aimMeshUnder.setAttribute('d', lattice);
  aimMeshTop.setAttribute('d', lattice);
  aimRimUnder.setAttribute('d', outline);
  aimRimTop.setAttribute('d', outline);
}

export function hideNetAimReticle(): void {
  if (aimReticleSvg) {
    aimReticleSvg.remove();
    aimReticleSvg = null;
  }
  aimReticleGroup = null;
  aimFace = null;
  aimMeshUnder = null;
  aimMeshTop = null;
  aimRimUnder = null;
  aimRimTop = null;
}

/* ---------- Pure SVG builders ---------- */

/** Flat circular target marker revealed under the net; purely visual, no 3D bevel or shadow. */
function buildFlatTarget(): SVGGElement {
  const g = svgEl('g', { class: 'lp-net-target' });
  g.append(
    svgEl('circle', { class: 'lp-net-target-ring-under', cx: 0, cy: 0, r: 34 }),
    svgEl('circle', { class: 'lp-net-target-ring-top', cx: 0, cy: 0, r: 34 }),
    svgEl('circle', { class: 'lp-net-target-inner-under', cx: 0, cy: 0, r: 22 }),
    svgEl('circle', { class: 'lp-net-target-inner-top', cx: 0, cy: 0, r: 22 }),
    svgEl('circle', { class: 'lp-net-target-core-under', cx: 0, cy: 0, r: 10 }),
    svgEl('circle', { class: 'lp-net-target-core', cx: 0, cy: 0, r: 10 }),
    svgEl('circle', { class: 'lp-net-target-pip', cx: 0, cy: 0, r: 3.4 }),
  );
  return g;
}

/**
 * One flat spider-web net: uniform translucent fill inside the outer outline, radial
 * spokes + concentric polygonal rings, braided dual-stroke rope rim with stitched highlight.
 * Single plane, front-facing, no shading.
 */
export function buildSpiderWeb(radius: number, rings: readonly number[], className: string): SVGGElement {
  const g = svgEl('g', { class: className });
  const { outline, lattice } = buildWebGeometry(radius, rings);
  g.append(
    svgEl('path', { class: 'lp-net-face', d: outline }),
    svgEl('path', { class: 'lp-net-mesh-under', d: lattice }),
    svgEl('path', { class: 'lp-net-mesh-top', d: lattice }),
    svgEl('path', { class: 'lp-net-rim-under', d: outline }),
    svgEl('path', { class: 'lp-net-rim-top', d: outline }),
    svgEl('path', { class: 'lp-net-rim-highlight', d: outline }),
  );
  return g;
}

/* ---------- Active instance guard (clean re-trigger) ---------- */

let activeNetCleanup: (() => void) | null = null;

/**
 * Run the pure DOM/SVG "发射捕获网" effect:
 * Parabolic throw of a folded web net -> flat spider-web net snaps open over the target
 * -> brief open hold -> light planar spin/shrink/fade retract -> full DOM cleanup.
 */
export function runNetFx(
  fxLayer: HTMLElement,
  payload: EffectsExecutePayload,
  registerCleanup: (fn: () => void) => () => void,
): void {
  if (activeNetCleanup) activeNetCleanup();

  const reduced = prefersReducedMotion();
  const charge = clamp(payload.charge, 0, 1);
  const unit = clamp(payload.unit, 0.55, 1.4);
  const netScale = (0.85 + 0.3 * charge) * unit;
  const totalMs = resolveNetDurationMs(payload.durationMs, charge);
  const side = payload.facing === 'left' ? -1 : 1;

  const launchPt: Point = {
    x: payload.origin.x + side * 42 * unit,
    y: payload.origin.y + 4 * unit,
  };
  const landPt: Point = {
    x: payload.target.x,
    y: payload.target.y,
  };
  const dist = Math.hypot(landPt.x - launchPt.x, landPt.y - launchPt.y);
  const arcLift = clamp(dist * 0.28 + 38 * unit, 48 * unit, 175 * unit);
  const arcCtrl: Point = {
    x: (launchPt.x + landPt.x) * 0.5,
    y: Math.min(launchPt.y, landPt.y) - arcLift,
  };

  // Timing breakdown (parabolic throw 220–320ms, hold, planar retract 280–380ms).
  const flightMs = reduced ? 0 : clamp(Math.round(220 + dist * 0.14), 220, 320);
  const retractMs = reduced
    ? Math.min(260, Math.round(totalMs * 0.3))
    : clamp(Math.round(totalMs * 0.24), 280, 380);
  const retractStartMs = Math.max(flightMs + 220, totalMs - retractMs);

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-net';
  const svg = svgEl('svg', {
    class: 'lp-net-svg',
    width: payload.width,
    height: payload.height,
    viewBox: `0 0 ${payload.width} ${payload.height}`,
    'aria-hidden': 'true',
  });

  const trailUnder = svgEl('path', { class: 'lp-net-trail-under', opacity: 0 });
  const trailTop = svgEl('path', { class: 'lp-net-trail-top', opacity: 0 });
  const ropeUnder = svgEl('path', { class: 'lp-net-rope-under', opacity: 0 });
  const ropeTop = svgEl('path', { class: 'lp-net-rope-top', opacity: 0 });

  // Flat expanding impact ring centred on the landing spot.
  const impactRingUnder = svgEl('circle', { class: 'lp-net-ring-under', cx: 0, cy: 0, r: 0 });
  const impactRingTop = svgEl('circle', { class: 'lp-net-ring-top', cx: 0, cy: 0, r: 0 });
  const impactGroup = svgEl('g', {
    class: 'lp-net-impact',
    transform: `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)})`,
    opacity: 0,
  });
  impactGroup.append(impactRingUnder, impactRingTop);

  const targetGroup = buildFlatTarget();
  targetGroup.setAttribute('opacity', '0');
  targetGroup.setAttribute(
    'transform',
    `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${(unit * 0.96).toFixed(3)})`,
  );

  const bundleGroup = buildSpiderWeb(17, WEB_RINGS_SMALL, 'lp-net-bundle');
  bundleGroup.setAttribute('opacity', '0');

  const netGroup = buildSpiderWeb(BASE_NET_RADIUS, WEB_RINGS_FULL, 'lp-net-net');
  netGroup.setAttribute('opacity', '0');

  svg.append(
    trailUnder,
    trailTop,
    impactGroup,
    targetGroup,
    ropeUnder,
    ropeTop,
    bundleGroup,
    netGroup,
  );
  layer.appendChild(svg);
  fxLayer.appendChild(layer);

  let rafId = 0;
  let disposed = false;
  const startedAt = performance.now();

  const unregister = registerCleanup(() => cleanup());

  function cleanup(): void {
    if (disposed) return;
    disposed = true;
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (activeNetCleanup === cleanup) activeNetCleanup = null;
    unregister();
    layer.remove();
  }

  activeNetCleanup = cleanup;

  function setRope(endPt: Point, sagPx: number, opacity: number): void {
    if (opacity <= 0.01) {
      ropeUnder.setAttribute('opacity', '0');
      ropeTop.setAttribute('opacity', '0');
      return;
    }
    const midX = (launchPt.x + endPt.x) * 0.5;
    const midY = (launchPt.y + endPt.y) * 0.5 + sagPx;
    const d =
      `M ${launchPt.x.toFixed(1)} ${launchPt.y.toFixed(1)} ` +
      `Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endPt.x.toFixed(1)} ${endPt.y.toFixed(1)}`;
    ropeUnder.setAttribute('d', d);
    ropeTop.setAttribute('d', d);
    ropeUnder.setAttribute('opacity', opacity.toFixed(3));
    ropeTop.setAttribute('opacity', opacity.toFixed(3));
  }

  function renderTrail(u: number): void {
    if (u <= 0.05 || u >= 1) {
      trailUnder.setAttribute('opacity', '0');
      trailTop.setAttribute('opacity', '0');
      return;
    }
    const head = clamp(u - 0.02, 0, 1);
    const tail = clamp(head - 0.24, 0, head);
    const pTail = quadPoint(launchPt, arcCtrl, landPt, tail);
    const pMid = quadPoint(launchPt, arcCtrl, landPt, (tail + head) * 0.5);
    const pHead = quadPoint(launchPt, arcCtrl, landPt, head);
    const d =
      `M ${pTail.x.toFixed(1)} ${pTail.y.toFixed(1)} ` +
      `Q ${pMid.x.toFixed(1)} ${pMid.y.toFixed(1)} ${pHead.x.toFixed(1)} ${pHead.y.toFixed(1)}`;
    const op = Math.sin(clamp(u, 0, 1) * Math.PI) * 0.72;
    trailUnder.setAttribute('d', d);
    trailTop.setAttribute('d', d);
    trailUnder.setAttribute('opacity', (op * 0.75).toFixed(3));
    trailTop.setAttribute('opacity', op.toFixed(3));
  }

  function frame(now: number): void {
    if (disposed) return;
    rafId = 0;
    const elapsed = Math.max(0, now - startedAt);
    if (elapsed >= totalMs) {
      cleanup();
      return;
    }

    if (reduced) {
      // Gentle static fade-in -> hold -> fade-out for reduced motion preference.
      const fadeIn = clamp(elapsed / 180, 0, 1);
      const fadeOut = elapsed >= retractStartMs ? 1 - clamp((elapsed - retractStartMs) / retractMs, 0, 1) : 1;
      const alpha = fadeIn * fadeOut;
      targetGroup.setAttribute('opacity', alpha.toFixed(3));
      netGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${netScale.toFixed(3)})`,
      );
      netGroup.setAttribute('opacity', alpha.toFixed(3));
      const topPt = rimTopPoint(landPt, BASE_NET_RADIUS * netScale, 0);
      setRope(topPt, -12 * unit, alpha * 0.85);
      bundleGroup.setAttribute('opacity', '0');
      trailUnder.setAttribute('opacity', '0');
      trailTop.setAttribute('opacity', '0');
      impactGroup.setAttribute('opacity', '0');
      rafId = requestAnimationFrame(frame);
      return;
    }

    if (elapsed < flightMs) {
      // Stage 1: Folded web net flies along a parabola, spinning lightly in its own plane.
      const u = clamp(elapsed / flightMs, 0, 1);
      const pos = quadPoint(launchPt, arcCtrl, landPt, u);
      const unfold = u < 0.72 ? lerp(0.85, 1.1, u / 0.72) : lerp(1.1, 1.55, (u - 0.72) / 0.28);
      const scale = unfold * (0.9 + 0.1 * charge) * unit;
      const rotDeg = side * u * 150;
      bundleGroup.setAttribute(
        'transform',
        `translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)}) rotate(${rotDeg.toFixed(1)}) scale(${scale.toFixed(3)})`,
      );
      bundleGroup.setAttribute('opacity', (u > 0.88 ? clamp((1 - u) / 0.12, 0, 1) : 1).toFixed(3));
      netGroup.setAttribute('opacity', '0');
      impactGroup.setAttribute('opacity', '0');

      // Target marker pops in ahead of impact so the landing point reads clearly.
      const bagIn = clamp((u - 0.1) / 0.45, 0, 1);
      const bagScale = unit * 0.96 * (0.45 + 0.55 * easeOutBack(bagIn));
      targetGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${bagScale.toFixed(3)})`,
      );
      targetGroup.setAttribute('opacity', clamp(bagIn * 1.25, 0, 1).toFixed(3));

      setRope(pos, Math.sin(u * Math.PI) * -arcLift * 0.16, 0.95);
      renderTrail(u);
    } else if (elapsed < retractStartMs) {
      // Stage 2: Flat spider-web net snaps open over the target and stays spread flat.
      bundleGroup.setAttribute('opacity', '0');
      renderTrail(1);
      const tSinceHit = elapsed - flightMs;
      const snapU = clamp(tSinceHit / 200, 0, 1);
      const snap = easeOutBack(snapU);
      const scale = netScale * (0.32 + 0.68 * snap);
      const settle = 1 - easeOutCubic(snapU);
      const damp = Math.exp(-tSinceHit / 220);
      const rotDeg = side * (24 * settle + Math.sin(tSinceHit * 0.045) * 2.2 * damp);

      netGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) rotate(${rotDeg.toFixed(2)}) scale(${scale.toFixed(3)})`,
      );
      netGroup.setAttribute('opacity', '1');
      targetGroup.setAttribute('opacity', '1');
      targetGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${(unit * 0.96).toFixed(3)})`,
      );

      // Tether ties to the top of the flat rim with a soft overhead drape.
      const topPt = rimTopPoint(landPt, BASE_NET_RADIUS * scale, rotDeg);
      const overheadArch = -clamp(dist * 0.06, 10, 26) * (0.9 + 0.1 * Math.sin(tSinceHit * 0.012));
      setRope(topPt, overheadArch, 0.95);

      // Flat expanding impact ring.
      const ringU = clamp(tSinceHit / 320, 0, 1);
      if (ringU < 1) {
        const r = lerp(BASE_NET_RADIUS * netScale * 0.55, BASE_NET_RADIUS * netScale * 1.4, easeOutCubic(ringU));
        impactRingUnder.setAttribute('r', r.toFixed(1));
        impactRingTop.setAttribute('r', r.toFixed(1));
        impactGroup.setAttribute('opacity', (1 - easeOutCubic(ringU)).toFixed(3));
      } else {
        impactGroup.setAttribute('opacity', '0');
      }
    } else {
      // Stage 3: Light planar spin + uniform shrink + fade as the net is reeled back.
      bundleGroup.setAttribute('opacity', '0');
      impactGroup.setAttribute('opacity', '0');
      renderTrail(1);

      const u = clamp((elapsed - retractStartMs) / retractMs, 0, 1);
      const pull = easeInCubic(u);
      const shrink = lerp(1, 0.24, pull);
      const spin = side * -24 * easeOutCubic(u);
      const center: Point = {
        x: lerp(landPt.x, launchPt.x, pull * 0.4),
        y: lerp(landPt.y, launchPt.y, pull * 0.4),
      };
      const fade = 1 - clamp((u - 0.2) / 0.8, 0, 1);

      netGroup.setAttribute(
        'transform',
        `translate(${center.x.toFixed(1)} ${center.y.toFixed(1)}) rotate(${spin.toFixed(2)}) scale(${(netScale * shrink).toFixed(3)})`,
      );
      netGroup.setAttribute('opacity', fade.toFixed(3));

      const targetFade = 1 - easeOutCubic(clamp(u / 0.6, 0, 1));
      targetGroup.setAttribute('opacity', targetFade.toFixed(3));

      const topPt = rimTopPoint(center, BASE_NET_RADIUS * netScale * shrink, spin);
      setRope(topPt, 0, fade * 0.95);
    }

    rafId = requestAnimationFrame(frame);
  }

  rafId = requestAnimationFrame(frame);
}
