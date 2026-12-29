/**
 * Pure DOM/SVG overlay FX for the "发射捕获网" (mode: `net`) long-press action.
 *
 * Strictly visual (no window capture, no food/decor mutations), pointer-events: none,
 * high-contrast dual-stroke hemp lines (dark outline + warm cord) for both light and
 * dark desktops, full cleanup on end/re-trigger/dispose, and prefers-reduced-motion support.
 */

import type { EffectsAimPayload, EffectsExecutePayload } from '../preload/effects';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Warm natural hemp rope accent; paired with dark underlay strokes for light/dark walls. */
export const AIM_NET_ACCENT = '#d4a259';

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

/* ---------- Aim reticle diamond-mesh hint ---------- */

let aimReticleSvg: SVGSVGElement | null = null;
let aimReticleGroup: SVGGElement | null = null;
let aimMeshUnder: SVGPathElement | null = null;
let aimMeshTop: SVGPathElement | null = null;
let aimCornerGroup: SVGGElement | null = null;

function ensureAimReticle(aimLayer: HTMLElement): void {
  if (aimReticleSvg && aimReticleSvg.parentElement === aimLayer) return;
  hideNetAimReticle();
  const svg = svgEl('svg', {
    class: 'lp-net-aim-svg',
    'aria-hidden': 'true',
  });
  const group = svgEl('g', { class: 'lp-net-aim-group' });
  const meshUnder = svgEl('path', { class: 'lp-net-aim-mesh-under' });
  const meshTop = svgEl('path', { class: 'lp-net-aim-mesh-top' });
  const corners = svgEl('g', { class: 'lp-net-aim-corners' });
  for (let i = 0; i < 4; i += 1) {
    corners.append(
      svgEl('circle', { class: 'lp-net-aim-weight-under', r: 3.4 }),
      svgEl('circle', { class: 'lp-net-aim-weight', r: 2.3 }),
    );
  }
  group.append(meshUnder, meshTop, corners);
  svg.appendChild(group);
  aimLayer.appendChild(svg);
  aimReticleSvg = svg;
  aimReticleGroup = group;
  aimMeshUnder = meshUnder;
  aimMeshTop = meshTop;
  aimCornerGroup = corners;
}

/** Draw a lightweight diamond crosshatch net hint inside the existing aim reticle. */
export function updateNetAimReticle(aimLayer: HTMLElement, payload: EffectsAimPayload): void {
  ensureAimReticle(aimLayer);
  if (!aimReticleSvg || !aimReticleGroup || !aimMeshUnder || !aimMeshTop || !aimCornerGroup) return;

  const { target, width, height } = payload;
  const unit = clamp(payload.unit, 0.55, 1.4);
  const charge = clamp(payload.charge, 0, 1);
  const r = (20 - 5.5 * charge + 3 * unit) * 0.92;
  const d =
    `M ${(-r * 0.62).toFixed(1)} ${(-r * 0.62).toFixed(1)} L ${(r * 0.62).toFixed(1)} ${(r * 0.62).toFixed(1)} ` +
    `M ${(r * 0.62).toFixed(1)} ${(-r * 0.62).toFixed(1)} L ${(-r * 0.62).toFixed(1)} ${(r * 0.62).toFixed(1)} ` +
    `M 0 ${(-r * 0.92).toFixed(1)} L ${(r * 0.92).toFixed(1)} 0 L 0 ${(r * 0.92).toFixed(1)} L ${(-r * 0.92).toFixed(1)} 0 Z`;

  aimReticleSvg.setAttribute('width', String(width));
  aimReticleSvg.setAttribute('height', String(height));
  aimReticleSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  aimReticleSvg.dataset.ready = String(charge >= 0.99);
  aimReticleGroup.setAttribute('transform', `translate(${target.x.toFixed(1)} ${target.y.toFixed(1)})`);
  aimMeshUnder.setAttribute('d', d);
  aimMeshTop.setAttribute('d', d);

  const cornerDist = r * 0.72;
  const pts: Point[] = [
    { x: -cornerDist, y: -cornerDist },
    { x: cornerDist, y: -cornerDist },
    { x: cornerDist, y: cornerDist },
    { x: -cornerDist, y: cornerDist },
  ];
  const circles = aimCornerGroup.children;
  for (let i = 0; i < 4; i += 1) {
    const p = pts[i];
    const under = circles[i * 2];
    const top = circles[i * 2 + 1];
    if (under && top) {
      under.setAttribute('cx', p.x.toFixed(1));
      under.setAttribute('cy', p.y.toFixed(1));
      top.setAttribute('cx', p.x.toFixed(1));
      top.setAttribute('cy', p.y.toFixed(1));
    }
  }
}

export function hideNetAimReticle(): void {
  if (aimReticleSvg) {
    aimReticleSvg.remove();
    aimReticleSvg = null;
  }
  aimReticleGroup = null;
  aimMeshUnder = null;
  aimMeshTop = null;
  aimCornerGroup = null;
}

/* ---------- Pure SVG builders ---------- */

let netSeq = 0;

/** Compact landing target ring + stitched burlap sandbag (pure演出, zero state mutation). */
function buildTargetSandbag(uid: number): SVGGElement {
  const g = svgEl('g', { class: 'lp-net-target' });
  const defs = svgEl('defs', {});
  const bagGrad = svgEl('linearGradient', {
    id: `lp-net-bag-${uid}`,
    x1: '0%',
    y1: '0%',
    x2: '100%',
    y2: '100%',
  });
  bagGrad.append(
    svgEl('stop', { offset: '0%', 'stop-color': '#f6e6c8' }),
    svgEl('stop', { offset: '55%', 'stop-color': '#dfc08c' }),
    svgEl('stop', { offset: '100%', 'stop-color': '#b98b54' }),
  );
  defs.appendChild(bagGrad);
  g.appendChild(defs);

  // Grounded target ring (dual stroke for light & dark wallpapers).
  g.append(
    svgEl('ellipse', {
      cx: 0,
      cy: 16,
      rx: 46,
      ry: 15,
      fill: 'rgba(34, 22, 10, 0.16)',
      stroke: 'rgba(42, 24, 10, 0.65)',
      'stroke-width': 4,
      'stroke-dasharray': '8 6',
    }),
    svgEl('ellipse', {
      cx: 0,
      cy: 16,
      rx: 46,
      ry: 15,
      fill: 'none',
      stroke: '#f0cf8b',
      'stroke-width': 2,
      'stroke-dasharray': '8 6',
    }),
    // Soft ground contact shadow under the sandbag.
    svgEl('ellipse', {
      cx: 0,
      cy: 17,
      rx: 25,
      ry: 7.5,
      fill: 'rgba(26, 16, 8, 0.34)',
    }),
  );

  // Plump burlap sandbag body (transforms from ground center for crisp squash).
  const body = svgEl('g', { class: 'lp-net-sandbag-body' });
  body.append(
    // Tied cloth ears at the top.
    svgEl('path', {
      d: 'M -8 -24 Q -13 -32 -4 -31 L 0 -25 L 4 -31 Q 13 -32 8 -24 Z',
      fill: '#e3c796',
      stroke: '#3a2410',
      'stroke-width': 2.2,
      'stroke-linejoin': 'round',
    }),
    // Sandbag sack silhouette.
    svgEl('path', {
      d: 'M -9 -22 C -20 -16, -24 0, -21 11 C -19 17, -10 19, 0 19 C 10 19, 19 17, 21 11 C 24 0, 20 -16, 9 -22 Z',
      fill: `url(#lp-net-bag-${uid})`,
      stroke: '#3a2410',
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
    }),
    // Gentle highlight crescent.
    svgEl('path', {
      d: 'M -13 -11 C -16 -3, -16 5, -13 10',
      fill: 'none',
      stroke: 'rgba(255, 250, 236, 0.65)',
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    }),
    // Rope neck tie.
    svgEl('path', {
      d: 'M -10 -21 Q 0 -18 10 -21',
      fill: 'none',
      stroke: '#6e451d',
      'stroke-width': 4.4,
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: 'M -10 -21 Q 0 -18 10 -21',
      fill: 'none',
      stroke: '#d9a95b',
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
    }),
    // Cute bullseye patch painted on front of sandbag.
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: 9.2,
      fill: '#fff7e6',
      stroke: '#3a2410',
      'stroke-width': 1.6,
    }),
    svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: '#c94d3b' }),
    svgEl('circle', { cx: 0, cy: 0, r: 2.3, fill: '#fff7e6' }),
    // Stitched corner seam ticks.
    svgEl('path', {
      d: 'M -14 13 L -11 10 M 14 13 L 11 10',
      stroke: '#6c4926',
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
    }),
  );
  g.appendChild(body);
  return g;
}

/** Folded net bundle tumbling in flight before snapping open. */
function buildFlyingBundle(): SVGGElement {
  const g = svgEl('g', { class: 'lp-net-bundle' });
  const meshD =
    'M -12 -6 L 10 8 M -4 -10 L 14 2 M -14 1 L 4 11 ' +
    'M -10 8 L 12 -6 M -14 -1 L 4 -11 M -4 11 L 14 -1';
  g.append(
    svgEl('ellipse', {
      cx: 0,
      cy: 0,
      rx: 17,
      ry: 13,
      fill: 'rgba(212, 162, 89, 0.34)',
      stroke: '#38220e',
      'stroke-width': 3.6,
    }),
    svgEl('ellipse', {
      cx: 0,
      cy: 0,
      rx: 17,
      ry: 13,
      fill: 'none',
      stroke: '#e5bc73',
      'stroke-width': 1.8,
    }),
    svgEl('path', {
      d: meshD,
      fill: 'none',
      stroke: '#3a2410',
      'stroke-width': 3.1,
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: meshD,
      fill: 'none',
      stroke: '#f0cf8c',
      'stroke-width': 1.45,
      'stroke-linecap': 'round',
    }),
  );
  // Four tucked lead weights orbiting the bundle edge.
  for (const [wx, wy] of [
    [-15, -7],
    [15, -7],
    [14, 9],
    [-14, 9],
  ] as const) {
    g.append(
      svgEl('circle', {
        cx: wx,
        cy: wy,
        r: 4.1,
        fill: '#4e5b68',
        stroke: '#1f252c',
        'stroke-width': 1.6,
      }),
      svgEl('circle', {
        cx: wx - 1.1,
        cy: wy - 1.1,
        r: 1.1,
        fill: '#cfdbe6',
      }),
    );
  }
  return g;
}

/**
 * Dome-shaped translucent capture net with curved diamond mesh, dark outer strokes
 * for crisp contrast on light and dark backgrounds, braided rim hem, and 4 lead sinkers.
 */
function buildCanopyNet(uid: number): SVGGElement {
  const g = svgEl('g', { class: 'lp-net-canopy' });
  const clipId = `lp-net-clip-${uid}`;
  const defs = svgEl('defs', {});

  const domePath =
    'M -52 16 C -54 -14, -36 -38, 0 -41 C 36 -38, 54 -14, 52 16 C 36 28, -36 28, -52 16 Z';
  const clip = svgEl('clipPath', { id: clipId });
  clip.appendChild(svgEl('path', { d: domePath }));

  const shadeGrad = svgEl('radialGradient', {
    id: `lp-net-shade-${uid}`,
    cx: '46%',
    cy: '28%',
    r: '70%',
  });
  shadeGrad.append(
    svgEl('stop', { offset: '0%', 'stop-color': 'rgba(255, 240, 200, 0.24)' }),
    svgEl('stop', { offset: '55%', 'stop-color': 'rgba(92, 62, 28, 0.14)' }),
    svgEl('stop', { offset: '100%', 'stop-color': 'rgba(32, 20, 8, 0.28)' }),
  );
  defs.append(clip, shadeGrad);
  g.appendChild(defs);

  // Soft translucent canopy fill so the sandbag peeks through clearly.
  g.appendChild(svgEl('path', { d: domePath, fill: `url(#lp-net-shade-${uid})` }));

  // Curved diamond lattice mesh clipped to the dome.
  let meshD = '';
  const offsets = [-68, -48, -28, -8, 12, 32, 52, 72];
  for (const k of offsets) {
    // Diagonal family 1 (top-left -> bottom-right, bowed outward slightly).
    const x1 = k - 34;
    const y1 = -44;
    const x2 = k + 34;
    const y2 = 34;
    meshD += `M ${x1} ${y1} Q ${k + 2} ${-4} ${x2} ${y2} `;
    // Diagonal family 2 (top-right -> bottom-left).
    const ax1 = k + 34;
    const ay1 = -44;
    const ax2 = k - 34;
    const ay2 = 34;
    meshD += `M ${ax1} ${ay1} Q ${k - 2} ${-4} ${ax2} ${ay2} `;
  }
  const meshGroup = svgEl('g', { 'clip-path': `url(#${clipId})` });
  meshGroup.append(
    svgEl('path', {
      d: meshD,
      fill: 'none',
      stroke: 'rgba(42, 24, 10, 0.84)',
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: meshD,
      fill: 'none',
      stroke: '#e3b668',
      'stroke-width': 1.75,
      'stroke-linecap': 'round',
    }),
  );
  g.appendChild(meshGroup);

  // Outer braided rope hem (dark outline + warm rope + cream twist highlights).
  g.append(
    svgEl('path', {
      d: domePath,
      fill: 'none',
      stroke: '#331f0d',
      'stroke-width': 6.6,
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: domePath,
      fill: 'none',
      stroke: '#d4a259',
      'stroke-width': 3.6,
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: domePath,
      fill: 'none',
      stroke: '#fae3ad',
      'stroke-width': 1.5,
      'stroke-dasharray': '6 8',
      'stroke-linecap': 'round',
    }),
  );

  // Four corner lead sinker weights around the lower skirt.
  const weights: ReadonlyArray<{ x: number; y: number; rot: number }> = [
    { x: -50, y: 17, rot: 22 },
    { x: -24, y: 25, rot: 6 },
    { x: 24, y: 25, rot: -6 },
    { x: 50, y: 17, rot: -22 },
  ];
  for (const w of weights) {
    const wg = svgEl('g', {
      class: 'lp-net-weight',
      transform: `translate(${w.x} ${w.y}) rotate(${w.rot})`,
    });
    wg.append(
      svgEl('circle', { cx: 0, cy: -1, r: 3.2, fill: 'none', stroke: '#d4a259', 'stroke-width': 1.8 }),
      svgEl('path', {
        d: 'M -4.2 1.2 C -5.4 6.5, -3.6 10.6, 0 10.6 C 3.6 10.6, 5.4 6.5, 4.2 1.2 Z',
        fill: '#4d5b68',
        stroke: '#1b2229',
        'stroke-width': 1.8,
        'stroke-linejoin': 'round',
      }),
      svgEl('circle', { cx: -1.6, cy: 4.4, r: 1.35, fill: '#d8e5f0' }),
    );
    g.appendChild(wg);
  }

  // Top gather draw-knot where the tether attaches.
  g.append(
    svgEl('circle', {
      cx: 0,
      cy: -40,
      r: 5.8,
      fill: '#d4a259',
      stroke: '#331f0d',
      'stroke-width': 2.2,
    }),
    svgEl('circle', { cx: -1.6, cy: -41.5, r: 1.5, fill: '#fff1cc' }),
  );
  return g;
}

/* ---------- Active instance guard (clean re-trigger) ---------- */

let activeNetCleanup: (() => void) | null = null;

/**
 * Run the pure DOM/SVG "发射捕获网" effect:
 * Aim target sandbag -> parabolic rope-net throw -> snap-open dome capture with jitter
 * -> cinch retract back toward the pet -> complete DOM/rAF/timer cleanup.
 */
export function runNetFx(
  fxLayer: HTMLElement,
  payload: EffectsExecutePayload,
  registerCleanup: (fn: () => void) => () => void,
): void {
  if (activeNetCleanup) activeNetCleanup();

  const uid = ++netSeq;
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

  // Timing breakdown (parabolic throw 220–320ms, hold, retract 280–380ms).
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

  // Trailing speed streaks behind the flying net (dual stroke for light/dark walls).
  const trailUnder = svgEl('path', { class: 'lp-net-trail-under' });
  const trailTop = svgEl('path', { class: 'lp-net-trail-top' });
  const ropeUnder = svgEl('path', { class: 'lp-net-rope-under' });
  const ropeTop = svgEl('path', { class: 'lp-net-rope-top' });

  // Impact shockwave ring & 4 minimal corner dust puffs.
  const impactRingUnder = svgEl('ellipse', { class: 'lp-net-ring-under', cx: 0, cy: 14, rx: 24, ry: 8 });
  const impactRingTop = svgEl('ellipse', { class: 'lp-net-ring-top', cx: 0, cy: 14, rx: 24, ry: 8 });
  const impactGroup = svgEl('g', {
    class: 'lp-net-impact',
    transform: `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)})`,
    opacity: 0,
  });
  impactGroup.append(impactRingUnder, impactRingTop);

  const puffsGroup = svgEl('g', {
    class: 'lp-net-puffs',
    transform: `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)})`,
    opacity: 0,
  });
  const puffDefs = [
    { x: -50, y: 18, dx: -16, dy: -8, r: 6.5 },
    { x: -30, y: 26, dx: -8, dy: 4, r: 5.2 },
    { x: 30, y: 26, dx: 8, dy: 4, r: 5.2 },
    { x: 50, y: 18, dx: 16, dy: -8, r: 6.5 },
  ];
  const puffEls = puffDefs.map((p) => {
    const c = svgEl('circle', {
      cx: p.x,
      cy: p.y,
      r: p.r,
      fill: 'rgba(246, 232, 200, 0.85)',
      stroke: 'rgba(58, 36, 16, 0.45)',
      'stroke-width': 1.4,
    });
    puffsGroup.appendChild(c);
    return { el: c, ...p };
  });

  const targetGroup = buildTargetSandbag(uid);
  const sandbagBody = targetGroup.querySelector('.lp-net-sandbag-body') as SVGGElement | null;
  targetGroup.setAttribute(
    'transform',
    `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${(unit * 0.96).toFixed(3)})`,
  );
  targetGroup.setAttribute('opacity', '0');

  const bundleGroup = buildFlyingBundle();
  bundleGroup.setAttribute('opacity', '0');

  const canopyGroup = buildCanopyNet(uid);
  canopyGroup.setAttribute('opacity', '0');

  const knotCap = svgEl('g', { class: 'lp-net-knot-cap', opacity: '0' });
  knotCap.append(
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: 5.8,
      fill: '#d4a259',
      stroke: '#331f0d',
      'stroke-width': 2.2,
    }),
    svgEl('circle', { cx: -1.6, cy: -1.5, r: 1.5, fill: '#fff1cc' }),
  );

  svg.append(
    trailUnder,
    trailTop,
    impactGroup,
    targetGroup,
    puffsGroup,
    bundleGroup,
    canopyGroup,
    ropeUnder,
    ropeTop,
    knotCap,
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

  function setRope(endPt: Point, sagPx: number, opacity: number, capScale = 0): void {
    if (opacity <= 0.01) {
      ropeUnder.setAttribute('opacity', '0');
      ropeTop.setAttribute('opacity', '0');
      knotCap.setAttribute('opacity', '0');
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
    if (capScale > 0.05) {
      knotCap.setAttribute(
        'transform',
        `translate(${endPt.x.toFixed(1)} ${endPt.y.toFixed(1)}) scale(${capScale.toFixed(3)})`,
      );
      knotCap.setAttribute('opacity', opacity.toFixed(3));
    } else {
      knotCap.setAttribute('opacity', '0');
    }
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
      canopyGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${netScale.toFixed(3)})`,
      );
      canopyGroup.setAttribute('opacity', alpha.toFixed(3));
      setRope({ x: landPt.x, y: landPt.y - 40 * netScale }, -12 * unit, alpha * 0.85, netScale);
      bundleGroup.setAttribute('opacity', '0');
      trailUnder.setAttribute('opacity', '0');
      trailTop.setAttribute('opacity', '0');
      impactGroup.setAttribute('opacity', '0');
      puffsGroup.setAttribute('opacity', '0');
      rafId = requestAnimationFrame(frame);
      return;
    }

    if (elapsed < flightMs) {
      // Stage 1: Parabolic flight toward the target sandbag.
      const u = clamp(elapsed / flightMs, 0, 1);
      const pos = quadPoint(launchPt, arcCtrl, landPt, u);
      const unfold = u < 0.7 ? lerp(0.88, 1.08, u / 0.7) : lerp(1.08, 1.55, (u - 0.7) / 0.3);
      const sx = unfold * (0.9 + 0.1 * charge) * unit;
      const sy = (u < 0.75 ? lerp(0.88, 1.0, u / 0.75) : lerp(1.0, 1.32, (u - 0.75) / 0.25)) * unit;
      const rotDeg = side * (u * 420);

      bundleGroup.setAttribute(
        'transform',
        `translate(${pos.x.toFixed(1)} ${pos.y.toFixed(1)}) rotate(${rotDeg.toFixed(1)}) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
      );
      bundleGroup.setAttribute('opacity', '1');
      canopyGroup.setAttribute('opacity', '0');
      impactGroup.setAttribute('opacity', '0');
      puffsGroup.setAttribute('opacity', '0');

      // Show the cute sandbag target popping in ahead of impact so the landing reads clearly.
      const bagIn = clamp((u - 0.1) / 0.45, 0, 1);
      const bagScale = unit * 0.96 * (0.45 + 0.55 * easeOutBack(bagIn));
      targetGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${bagScale.toFixed(3)})`,
      );
      targetGroup.setAttribute('opacity', clamp(bagIn * 1.25, 0, 1).toFixed(3));

      setRope(pos, Math.sin(u * Math.PI) * -arcLift * 0.22, 0.95);
      renderTrail(u);
    } else if (elapsed < retractStartMs) {
      // Stage 2: Snap-open canopy covering the sandbag with damped tightening jitter.
      bundleGroup.setAttribute('opacity', '0');
      renderTrail(1);
      const tSinceHit = elapsed - flightMs;
      const snapU = clamp(tSinceHit / 180, 0, 1);
      const snapScale = easeOutBack(snapU);
      const damp = Math.exp(-tSinceHit / 160);
      const wobbleX = Math.sin(tSinceHit * 0.052) * 0.065 * damp;
      const wobbleY = -Math.sin(tSinceHit * 0.052) * 0.05 * damp;
      const jitterRot = Math.sin(tSinceHit * 0.044) * 3.8 * damp * side;

      const csx = netScale * (snapScale + wobbleX);
      const csy = netScale * (snapScale + wobbleY);
      const dropY = -12 * unit * (1 - easeOutCubic(snapU));

      canopyGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${(landPt.y + dropY).toFixed(1)}) rotate(${jitterRot.toFixed(2)}) scale(${csx.toFixed(3)}, ${csy.toFixed(3)})`,
      );
      canopyGroup.setAttribute('opacity', '1');

      // Sandbag squashes slightly on catch impact then springs back plumply.
      if (sandbagBody) {
        const bSx = 1 + 0.14 * damp * Math.max(0, Math.sin(clamp(tSinceHit / 90, 0, 1) * Math.PI));
        const bSy = 1 - 0.16 * damp * Math.max(0, Math.sin(clamp(tSinceHit / 90, 0, 1) * Math.PI));
        sandbagBody.setAttribute('transform', `translate(0 18) scale(${bSx.toFixed(3)}, ${bSy.toFixed(3)}) translate(0 -18)`);
      }
      targetGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${(unit * 0.96).toFixed(3)})`,
      );
      targetGroup.setAttribute('opacity', '1');

      // Tether ties cleanly into the top gather knot with a soft overhead drape.
      const rad = jitterRot * (Math.PI / 180);
      const knotPt: Point = {
        x: landPt.x + Math.sin(rad) * 40 * csy,
        y: landPt.y + dropY - Math.cos(rad) * 40 * csy,
      };
      const overheadArch = -clamp(dist * 0.08, 12, 34) * (0.88 + 0.12 * Math.sin(tSinceHit * 0.012));
      setRope(knotPt, overheadArch, 0.95, Math.max(0.75, Math.min(1.2, (csx + csy) * 0.5)));

      // Quick expanding impact ring.
      const ringU = clamp(tSinceHit / 300, 0, 1);
      if (ringU < 1) {
        const rx = lerp(34, 86, easeOutCubic(ringU)) * netScale;
        const ry = lerp(11, 29, easeOutCubic(ringU)) * netScale;
        impactRingUnder.setAttribute('rx', rx.toFixed(1));
        impactRingUnder.setAttribute('ry', ry.toFixed(1));
        impactRingTop.setAttribute('rx', rx.toFixed(1));
        impactRingTop.setAttribute('ry', ry.toFixed(1));
        impactGroup.setAttribute('opacity', (1 - easeOutCubic(ringU)).toFixed(3));
      } else {
        impactGroup.setAttribute('opacity', '0');
      }

      // 4 subtle rim dust puffs.
      const puffU = clamp(tSinceHit / 340, 0, 1);
      if (puffU < 1) {
        const pe = easeOutCubic(puffU);
        puffsGroup.setAttribute('opacity', (0.85 * (1 - puffU)).toFixed(3));
        for (const p of puffEls) {
          p.el.setAttribute('cx', (p.x * netScale + p.dx * pe * unit).toFixed(1));
          p.el.setAttribute('cy', (p.y * netScale + p.dy * pe * unit).toFixed(1));
          p.el.setAttribute('r', (p.r * (0.8 + 0.7 * pe) * unit).toFixed(1));
        }
      } else {
        puffsGroup.setAttribute('opacity', '0');
      }
    } else {
      // Stage 3: Cinch inward, fade out, and retract along the taut tether back to the pet.
      bundleGroup.setAttribute('opacity', '0');
      impactGroup.setAttribute('opacity', '0');
      puffsGroup.setAttribute('opacity', '0');
      renderTrail(1);

      const u = clamp((elapsed - retractStartMs) / retractMs, 0, 1);
      const easePull = easeInCubic(u);
      const cinch = lerp(1, 0.28, easePull);
      const pullX = lerp(landPt.x, launchPt.x, easePull * 0.72);
      const pullY = lerp(landPt.y, launchPt.y, easePull * 0.72);
      const fade = 1 - clamp((u - 0.15) / 0.85, 0, 1);

      canopyGroup.setAttribute(
        'transform',
        `translate(${pullX.toFixed(1)} ${pullY.toFixed(1)}) scale(${(netScale * cinch).toFixed(3)}, ${(netScale * lerp(1, 0.42, easePull)).toFixed(3)})`,
      );
      canopyGroup.setAttribute('opacity', fade.toFixed(3));

      // Sandbag gently shrinks and dissipates at the landing spot.
      const bagFade = 1 - easeOutCubic(clamp(u / 0.65, 0, 1));
      const bagScale = unit * 0.96 * lerp(1, 0.35, easeInCubic(u));
      targetGroup.setAttribute(
        'transform',
        `translate(${landPt.x.toFixed(1)} ${landPt.y.toFixed(1)}) scale(${bagScale.toFixed(3)})`,
      );
      targetGroup.setAttribute('opacity', bagFade.toFixed(3));

      // Tether pulls straight & taut as the net reels back in.
      const knotPt: Point = {
        x: pullX,
        y: pullY - 38 * netScale * lerp(1, 0.42, easePull),
      };
      setRope(knotPt, lerp(-8, 0, clamp(u * 2, 0, 1)), fade * 0.95, netScale * cinch);
    }

    rafId = requestAnimationFrame(frame);
  }

  rafId = requestAnimationFrame(frame);
}
