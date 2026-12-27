import type {
  EffectsAimPayload,
  EffectsExecutePayload,
} from '../preload/effects';
import type { LongPressMode } from '../shared/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Aim accents per long-press mode; every stroke is backed by a dark underlay for light/dark walls. */
const AIM_ACCENTS: Record<LongPressMode, string> = {
  burst: '#ffd27a',
  sonic: '#6fe6ff',
  laser: '#ff6350',
  ram: '#ffb24a',
  blessing: '#ffe066',
  herd: '#a6eb84',
  walk: '#8fd8ff',
};

const BLESSING_FADE_MS = 340;
const STICKER_SIZE = 108;

interface Task {
  start: number;
  tick(elapsedSeconds: number, dt: number): boolean;
  end(): void;
}

interface Point {
  x: number;
  y: number;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function svgNode<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag) as SVGElementTagNameMap[K];
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  return el;
}

function waitAnim(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): void {
  const anim = el.animate(keyframes, options);
  const cleanup = (): void => el.remove();
  anim.finished.then(cleanup, cleanup);
}

function directionOf(payload: EffectsExecutePayload): Point {
  const dx = payload.target.x - payload.origin.x;
  const dy = payload.target.y - payload.origin.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 0.5) {
    return { x: payload.facing === 'left' ? -1 : 1, y: 0 };
  }
  return { x: dx / length, y: dy / length };
}

/** Distance from an in-viewport point to the display edge along `dir`. */
function rayExit(origin: Point, dir: Point, width: number, height: number): number {
  let distance = Infinity;
  if (dir.x > 1e-6) distance = Math.min(distance, (width - origin.x) / dir.x);
  else if (dir.x < -1e-6) distance = Math.min(distance, (0 - origin.x) / dir.x);
  if (dir.y > 1e-6) distance = Math.min(distance, (height - origin.y) / dir.y);
  else if (dir.y < -1e-6) distance = Math.min(distance, (0 - origin.y) / dir.y);
  return Math.max(0, Number.isFinite(distance) ? distance : Math.max(width, height));
}

export interface LongPressFx {
  setAim(payload: EffectsAimPayload | null): void;
  execute(payload: EffectsExecutePayload): void;
  dispose(): void;
}

export function createLongPressFx(stage: HTMLElement, template: HTMLTemplateElement): LongPressFx {
  const fxLayer = document.createElement('div');
  fxLayer.className = 'lp-fx';
  const aimLayer = document.createElement('div');
  aimLayer.className = 'lp-aim-layer';
  stage.append(fxLayer, aimLayer);

  const tasks = new Set<Task>();
  let rafId = 0;
  let lastTs = 0;

  function frame(ts: number): void {
    rafId = 0;
    const dt = lastTs === 0 ? 1 / 60 : Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    for (const task of [...tasks]) {
      if (!tasks.has(task)) continue;
      const elapsed = (ts - task.start) / 1000;
      if (!task.tick(Math.max(0, elapsed), dt)) {
        tasks.delete(task);
        task.end();
      }
    }
    if (tasks.size > 0) rafId = requestAnimationFrame(frame);
    else lastTs = 0;
  }

  function addTask(start: number, tick: Task['tick'], end: Task['end']): void {
    tasks.add({ start, tick, end });
    if (rafId === 0) {
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }
  }

  function createPig(size: number): SVGSVGElement {
    const proto = template.content.firstElementChild as SVGSVGElement | null;
    const el = proto
      ? (proto.cloneNode(true) as SVGSVGElement)
      : svgNode('svg', { viewBox: '0 0 128 128' });
    el.classList.remove('piglet');
    el.classList.add('lp-pig');
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    return el;
  }

  function createLayer(kind: string): HTMLDivElement {
    const layer = document.createElement('div');
    layer.className = `lp-layer lp-${kind}`;
    fxLayer.appendChild(layer);
    return layer;
  }

  /* ---------- Aim preview ---------- */

  let aimSvg: SVGSVGElement | null = null;
  let aimUnder: SVGLineElement | null = null;
  let aimDash: SVGLineElement | null = null;
  let aimHead: SVGPathElement | null = null;
  let aimGrad: SVGLinearGradientElement | null = null;
  let aimGradStart: SVGStopElement | null = null;
  let aimGradEnd: SVGStopElement | null = null;

  function ensureAimElements(): void {
    if (aimSvg) return;
    const svg = svgNode('svg', { class: 'lp-aim', 'aria-hidden': 'true' });
    const defs = svgNode('defs', {});
    aimGrad = svgNode('linearGradient', {
      id: 'lp-aim-stroke',
      gradientUnits: 'userSpaceOnUse',
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
    });
    aimGradStart = svgNode('stop', { offset: '0%', 'stop-color': '#ffd27a', 'stop-opacity': 0.72 });
    aimGradEnd = svgNode('stop', { offset: '100%', 'stop-color': '#fff8e2', 'stop-opacity': 1 });
    aimGrad.append(aimGradStart, aimGradEnd);
    defs.append(aimGrad);
    aimUnder = svgNode('line', { class: 'aim-under' });
    aimDash = svgNode('line', { class: 'aim-dash', stroke: 'url(#lp-aim-stroke)' });
    aimHead = svgNode('path', { class: 'aim-head', fill: 'url(#lp-aim-stroke)' });
    svg.append(defs, aimUnder, aimDash, aimHead);
    aimLayer.appendChild(svg);
    aimSvg = svg;
  }

  function setAim(payload: EffectsAimPayload | null): void {
    if (!payload) {
      if (aimSvg) aimSvg.style.display = 'none';
      return;
    }
    ensureAimElements();
    const svg = aimSvg;
    if (!svg || !aimUnder || !aimDash || !aimHead || !aimGrad || !aimGradStart || !aimGradEnd) {
      return;
    }
    const { origin, target, width, height, unit } = payload;
    let dx = target.x - origin.x;
    let dy = target.y - origin.y;
    let length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length < 1) {
      dx = payload.facing === 'left' ? -1 : 1;
      dy = 0;
      length = 1;
    }
    const ux = dx / length;
    const uy = dy / length;
    const px = -uy;
    const py = ux;
    const charge = clamp(payload.charge, 0, 1);
    const accent = AIM_ACCENTS[payload.mode];
    const headLength = 15 + 3 * charge + 4 * unit;
    const headHalf = 7.5 + 1.8 * charge + 2.5 * unit;
    const startDistance = Math.min(34 * unit, length * 0.35);
    const sx = origin.x + ux * startDistance;
    const sy = origin.y + uy * startDistance;
    const tipX = target.x;
    const tipY = target.y;
    const baseX = tipX - ux * headLength;
    const baseY = tipY - uy * headLength;
    const notchX = tipX - ux * headLength * 0.62;
    const notchY = tipY - uy * headLength * 0.62;
    const lineEndX = tipX - ux * headLength * 0.82;
    const lineEndY = tipY - uy * headLength * 0.82;

    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.dataset.mode = payload.mode;
    svg.style.display = 'block';
    svg.style.setProperty('--aim-accent', accent);

    aimGrad.setAttribute('x1', sx.toFixed(1));
    aimGrad.setAttribute('y1', sy.toFixed(1));
    aimGrad.setAttribute('x2', tipX.toFixed(1));
    aimGrad.setAttribute('y2', tipY.toFixed(1));
    aimGradStart.setAttribute('stop-color', accent);
    aimGradEnd.setAttribute('stop-color', '#fff8e2');

    for (const line of [aimUnder, aimDash]) {
      line.setAttribute('x1', sx.toFixed(1));
      line.setAttribute('y1', sy.toFixed(1));
      line.setAttribute('x2', lineEndX.toFixed(1));
      line.setAttribute('y2', lineEndY.toFixed(1));
    }
    aimUnder.setAttribute('stroke-width', String(6.2 + 1.4 * charge));
    aimDash.setAttribute('stroke-width', String(3.1 + 1.1 * charge));
    aimDash.setAttribute('stroke-dasharray', '10 9');
    const headPath =
      `M ${tipX.toFixed(1)} ${tipY.toFixed(1)} ` +
      `L ${(baseX + px * headHalf).toFixed(1)} ${(baseY + py * headHalf).toFixed(1)} ` +
      `L ${notchX.toFixed(1)} ${notchY.toFixed(1)} ` +
      `L ${(baseX - px * headHalf).toFixed(1)} ${(baseY - py * headHalf).toFixed(1)} Z`;
    aimHead.setAttribute('d', headPath);
  }

  /* ---------- Shared particle helpers ---------- */

  function spawnSparks(
    layer: HTMLElement,
    x: number,
    y: number,
    count: number,
    colors: readonly string[],
    minSpeed: number,
    maxSpeed: number,
    minSize: number,
    maxSize: number,
    lifeMs: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const el = document.createElement('div');
      el.className = 'lp-particle';
      const size = rand(minSize, maxSize);
      el.style.width = `${size.toFixed(1)}px`;
      el.style.height = `${size.toFixed(1)}px`;
      el.style.left = `${x.toFixed(1)}px`;
      el.style.top = `${y.toFixed(1)}px`;
      el.style.background = colors[Math.floor(Math.random() * colors.length)];
      layer.appendChild(el);
      const angle = rand(0, Math.PI * 2);
      const distance = rand(minSpeed, maxSpeed);
      const life = lifeMs * rand(0.7, 1.15);
      waitAnim(
        el,
        [
          { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
          {
            transform: `translate(calc(-50% + ${(Math.cos(angle) * distance).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * distance + 14).toFixed(1)}px)) scale(0.25)`,
            opacity: 0,
          },
        ],
        { duration: life, easing: 'cubic-bezier(0.12, 0.7, 0.3, 1)', fill: 'forwards' },
      );
    }
  }

  /* ---------- Laser eyes ---------- */

  function runLaser(payload: EffectsExecutePayload): void {
    const layer = createLayer('laser');
    const unit = payload.unit;
    const lifeMs = clamp(payload.durationMs, 200, 4000);
    const eyeOffsets: Point[] = [
      { x: -60 * unit, y: -9.6 * unit },
      { x: -17 * unit, y: -0.7 * unit },
    ];
    if (payload.facing === 'right') {
      for (const eye of eyeOffsets) eye.x = -eye.x;
    }
    // Both beams converge on the aim marker; they stop there instead of passing
    // through and continuing to the screen edge.
    const hitX = clamp(payload.target.x, 0, payload.width);
    const hitY = clamp(payload.target.y, 0, payload.height);

    const svg = svgNode('svg', {
      class: 'lp-laser-svg',
      width: payload.width,
      height: payload.height,
      viewBox: `0 0 ${payload.width} ${payload.height}`,
    });
    const beams = svgNode('g', { class: 'lp-laser-beams' });
    const eyeStarts: Point[] = [];
    for (const offset of eyeOffsets) {
      const sx = clamp(payload.origin.x + offset.x, -80, payload.width + 80);
      const sy = clamp(payload.origin.y + offset.y, -80, payload.height + 80);
      const ex = hitX;
      const ey = hitY;
      eyeStarts.push({ x: sx, y: sy });
      const attrs = {
        x1: sx.toFixed(1),
        y1: sy.toFixed(1),
        x2: ex.toFixed(1),
        y2: ey.toFixed(1),
        'stroke-linecap': 'round',
      };
      beams.append(
        svgNode('line', { ...attrs, class: 'lp-laser-glow', 'stroke-width': 24 }),
        svgNode('line', { ...attrs, class: 'lp-laser-out', 'stroke-width': 12 }),
        svgNode('line', { ...attrs, class: 'lp-laser-mid', 'stroke-width': 5.5 }),
        svgNode('line', { ...attrs, class: 'lp-laser-core', 'stroke-width': 2.4 }),
      );
    }
    svg.appendChild(beams);
    layer.appendChild(svg);

    for (const eye of eyeStarts) {
      const flare = document.createElement('div');
      flare.className = 'lp-laser-flare';
      flare.style.left = `${eye.x.toFixed(1)}px`;
      flare.style.top = `${eye.y.toFixed(1)}px`;
      layer.appendChild(flare);
      waitAnim(
        flare,
        [
          { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0.95 },
          { transform: 'translate(-50%, -50%) scale(2.4)', opacity: 0 },
        ],
        { duration: 300, easing: 'ease-out', fill: 'forwards' },
      );
    }

    const impact = document.createElement('div');
    impact.className = 'lp-laser-impact';
    impact.style.left = `${hitX.toFixed(1)}px`;
    impact.style.top = `${hitY.toFixed(1)}px`;
    layer.appendChild(impact);
    waitAnim(
      impact,
      [
        { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.05)', opacity: 1, offset: 0.07 },
        { transform: 'translate(-50%, -50%) scale(0.92)', opacity: 0.95, offset: 0.35 },
        { transform: 'translate(-50%, -50%) scale(1.5)', opacity: 0.55, offset: 0.72 },
        { transform: 'translate(-50%, -50%) scale(1.55)', opacity: 0 },
      ],
      { duration: lifeMs, easing: 'ease-out', fill: 'forwards' },
    );

    // Persistent burning spot where the marker was, so the hit target stays obvious
    // while the beams are active.
    const burn = document.createElement('div');
    burn.className = 'lp-laser-burn';
    burn.style.left = `${hitX.toFixed(1)}px`;
    burn.style.top = `${hitY.toFixed(1)}px`;
    layer.appendChild(burn);

    for (let i = 0; i < 2; i += 1) {
      const ring = document.createElement('div');
      ring.className = 'lp-laser-hit-ring';
      ring.style.left = `${hitX.toFixed(1)}px`;
      ring.style.top = `${hitY.toFixed(1)}px`;
      ring.style.animationDelay = `${i * 120}ms`;
      layer.appendChild(ring);
    }

    spawnSparks(
      layer,
      hitX,
      hitY,
      16,
      ['#ffd9a0', '#ff5a2e', '#fff2c4'],
      28,
      112,
      3,
      9,
      Math.min(720, Math.max(280, lifeMs * 0.8)),
    );

    const anim = svg.animate(
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.08 },
        { opacity: 0.86, offset: 0.34 },
        { opacity: 1, offset: 0.55 },
        { opacity: 0.82, offset: 0.78 },
        { opacity: 0 },
      ],
      { duration: lifeMs, easing: 'linear', fill: 'forwards' },
    );
    const cleanup = (): void => {
      svg.remove();
      layer.remove();
    };
    anim.finished.then(cleanup, cleanup);
  }

  /* ---------- Ram: dash + screen shock flash + cracked landing ---------- */

  function buildCracks(
    width: number,
    height: number,
    target: Point,
    charge: number,
  ): SVGSVGElement {
    const svg = svgNode('svg', {
      class: 'lp-cracks',
      width,
      height,
      viewBox: `0 0 ${width} ${height}`,
    });
    const g = svgNode('g', { transform: `translate(${target.x.toFixed(1)} ${target.y.toFixed(1)})` });
    const reach = Math.max(96, Math.min(270, Math.max(width, height) * 0.16)) * (0.78 + 0.42 * charge);
    const rays = 11 + Math.round(charge * 4);

    const addPolyline = (points: string, lightWidth: number, opacity = 1): void => {
      g.append(
        svgNode('polyline', {
          points,
          fill: 'none',
          stroke: `rgba(36, 16, 8, ${(0.5 * opacity).toFixed(3)})`,
          'stroke-width': lightWidth + 2.8,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
        svgNode('polyline', {
          points,
          fill: 'none',
          stroke: `rgba(255, 252, 242, ${(0.94 * opacity).toFixed(3)})`,
          'stroke-width': lightWidth,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
      );
    };

    for (let i = 0; i < rays; i += 1) {
      const baseAngle = (i / rays) * Math.PI * 2 + rand(-0.16, 0.16);
      const radius = reach * rand(0.5, 1.12);
      const steps = 5;
      let angle = baseAngle;
      let point = '';
      let branchPoint = '';
      let branchAngle = baseAngle;
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        if (s > 0) angle += rand(-0.1, 0.1);
        const r = s === 0 ? rand(2, 7) : radius * t + rand(-5, 5);
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        point += `${s === 0 ? '' : ' '}${x.toFixed(1)},${y.toFixed(1)}`;
        if (s === 2) {
          branchPoint = `${x.toFixed(1)},${y.toFixed(1)}`;
          branchAngle = angle + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 0.9);
        }
      }
      addPolyline(point, rand(1.8, 2.8));
      if (branchPoint) {
        let bp = branchPoint;
        let bx = parseFloat(branchPoint.split(',')[0]);
        let by = parseFloat(branchPoint.split(',')[1]);
        const branchLen = radius * rand(0.28, 0.5);
        for (let s = 1; s <= 2; s += 1) {
          branchAngle += rand(-0.22, 0.22);
          const r = (branchLen * s) / 2;
          bx += Math.cos(branchAngle) * r * 0.55;
          by += Math.sin(branchAngle) * r * 0.55;
          bp += ` ${bx.toFixed(1)},${by.toFixed(1)}`;
        }
        addPolyline(bp, rand(1.1, 1.7), 0.86);
      }
      if (i % 3 === 0) {
        const arcRadius = rand(reach * 0.2, reach * 0.5);
        const sweep = rand(0.35, 0.85);
        const start = rand(0, Math.PI * 2);
        const x1 = Math.cos(start) * arcRadius;
        const y1 = Math.sin(start) * arcRadius;
        const x2 = Math.cos(start + sweep) * arcRadius;
        const y2 = Math.sin(start + sweep) * arcRadius;
        const arc = `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${arcRadius.toFixed(1)} ${arcRadius.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        g.append(
          svgNode('path', {
            d: arc,
            fill: 'none',
            stroke: 'rgba(36, 16, 8, 0.42)',
            'stroke-width': 3.4,
            'stroke-linecap': 'round',
          }),
          svgNode('path', {
            d: arc,
            fill: 'none',
            stroke: 'rgba(255, 250, 236, 0.78)',
            'stroke-width': 1.4,
            'stroke-linecap': 'round',
          }),
        );
      }
    }

    const starPoints: string[] = [];
    const starRays = 14;
    for (let i = 0; i < starRays * 2; i += 1) {
      const angle = (i / (starRays * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? rand(15, 26) : rand(4, 8);
      starPoints.push(`${(Math.cos(angle) * r).toFixed(1)},${(Math.sin(angle) * r).toFixed(1)}`);
    }
    g.append(
      svgNode('polygon', { points: starPoints.join(' '), fill: 'rgba(255, 249, 228, 0.88)' }),
    );

    svg.appendChild(g);
    return svg;
  }

  function runRamImpact(
    target: Point,
    charge: number,
    width: number,
    height: number,
    durationMs: number,
  ): void {
    const layer = createLayer('ram-impact');
    const stayMs = clamp(durationMs, 500, 6000);

    const flash = document.createElement('div');
    flash.className = 'lp-ram-flash';
    flash.style.background = `radial-gradient(circle at ${target.x.toFixed(1)}px ${target.y.toFixed(1)}px, rgba(255,255,255,1) 0%, rgba(255,244,214,0.95) 12%, rgba(255,190,112,0.82) 26%, rgba(255,112,58,0.44) 48%, rgba(255,100,56,0) 74%)`;
    layer.appendChild(flash);
    waitAnim(
      flash,
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.07 },
        { opacity: 0.86, offset: 0.16 },
        { opacity: 0.52, offset: 0.42 },
        { opacity: 0 },
      ],
      { duration: 560, easing: 'ease-out', fill: 'forwards' },
    );

    const edge = document.createElement('div');
    edge.className = 'lp-ram-edge';
    layer.appendChild(edge);
    waitAnim(edge, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0.62, offset: 0.4 }, { opacity: 0 }], {
      duration: 700,
      easing: 'ease-out',
      fill: 'forwards',
    });

    const core = document.createElement('div');
    core.className = 'lp-ram-core';
    core.style.left = `${target.x.toFixed(1)}px`;
    core.style.top = `${target.y.toFixed(1)}px`;
    layer.appendChild(core);
    waitAnim(
      core,
      [
        { transform: 'translate(-50%, -50%) scale(0.18)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.05)', opacity: 1, offset: 0.14 },
        { transform: 'translate(-50%, -50%) scale(1.55)', opacity: 0.82, offset: 0.45 },
        { transform: 'translate(-50%, -50%) scale(2.15)', opacity: 0 },
      ],
      { duration: 520, easing: 'cubic-bezier(0.12, 0.72, 0.25, 1)', fill: 'forwards' },
    );

    const ringCount = 5;
    for (let i = 0; i < ringCount; i += 1) {
      const ring = document.createElement('div');
      ring.className = 'lp-ram-ring';
      ring.style.left = `${target.x.toFixed(1)}px`;
      ring.style.top = `${target.y.toFixed(1)}px`;
      layer.appendChild(ring);
      const reach = (330 + 200 * charge) * (1 + i * 0.2);
      waitAnim(
        ring,
        [
          { transform: 'translate(-50%, -50%) scale(0.1)', opacity: 0.98 },
          { transform: `translate(-50%, -50%) scale(${(reach / 100).toFixed(2)})`, opacity: 0 },
        ],
        { duration: 500 + i * 95, delay: i * 42, easing: 'cubic-bezier(0.1, 0.74, 0.24, 1)', fill: 'forwards' },
      );
    }

    const shake = document.createElement('div');
    shake.className = 'lp-ram-shake';
    const cracks = buildCracks(width, height, target, charge);
    shake.appendChild(cracks);
    layer.appendChild(shake);
    const jitter: Keyframe[] = [{ transform: 'translate(0px, 0px) rotate(0deg)' }];
    const jitterFrames = 16;
    for (let i = 1; i <= jitterFrames; i += 1) {
      const decay = 1 - i / (jitterFrames + 1);
      const amp = 20 * decay;
      jitter.push({
        transform: `translate(${rand(-amp, amp).toFixed(1)}px, ${rand(-amp, amp).toFixed(1)}px) rotate(${rand(-0.35, 0.35).toFixed(2)}deg)`,
        offset: i / (jitterFrames + 1),
      });
    }
    jitter.push({ transform: 'translate(0px, 0px) rotate(0deg)' });
    shake.animate(jitter, { duration: 540, easing: 'linear', fill: 'none' });

    spawnSparks(layer, target.x, target.y, 28, ['#fff1cf', '#ffb066', '#f6e7cf', '#ff7a45'], 56, 240, 4, 12, 720);

    const shardCount = 16;
    for (let i = 0; i < shardCount; i += 1) {
      const shard = document.createElement('div');
      shard.className = 'lp-ram-shard';
      const size = rand(7, 16);
      shard.style.left = `${target.x.toFixed(1)}px`;
      shard.style.top = `${target.y.toFixed(1)}px`;
      shard.style.width = `${size.toFixed(1)}px`;
      shard.style.height = `${(size * rand(0.5, 1)).toFixed(1)}px`;
      layer.appendChild(shard);
      const angle = rand(0, Math.PI * 2);
      const distance = rand(70, 210);
      const spin = rand(-540, 540);
      waitAnim(
        shard,
        [
          { transform: 'translate(-50%, -50%) rotate(0deg) scale(1)', opacity: 0.95 },
          {
            transform: `translate(calc(-50% + ${(Math.cos(angle) * distance).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * distance + 60).toFixed(1)}px)) rotate(${spin.toFixed(0)}deg) scale(0.5)`,
            opacity: 0,
          },
        ],
        {
          duration: Math.min(760, Math.max(360, stayMs * 0.55)) * rand(0.85, 1),
          easing: 'cubic-bezier(0.15, 0.65, 0.3, 1)',
          fill: 'forwards',
        },
      );
    }

    const fade = layer.animate(
      [
        { opacity: 1 },
        { opacity: 1, offset: 0.66 },
        { opacity: 0 },
      ],
      { duration: stayMs, easing: 'linear', fill: 'forwards' },
    );
    const cleanup = (): void => layer.remove();
    fade.finished.then(cleanup, cleanup);
  }

  /* ---------- Blessing: throw the ㊗️ sticker and stick it on the target ---------- */

  function runBlessing(payload: EffectsExecutePayload): void {
    const layer = createLayer('blessing');
    const dir = directionOf(payload);
    const unit = clamp(payload.unit, 0.8, 1.25);
    const size = STICKER_SIZE * unit;
    const start: Point = {
      x: clamp(payload.origin.x + dir.x * 30 * unit, 0, payload.width),
      y: clamp(payload.origin.y - 8 * unit, 0, payload.height),
    };
    const end: Point = { x: payload.target.x, y: payload.target.y };
    const distance = Math.hypot(end.x - start.x, end.y - start.y);
    const lift = Math.min(150, 52 + distance * 0.2);
    const control: Point = {
      x: (start.x + end.x) / 2,
      y: Math.min(start.y, end.y) - lift,
    };
    const flight = 0.4 + 0.12 * payload.charge;
    const spin = Math.PI * 4 * (dir.x >= 0 ? 1 : -1);
    const sticker = document.createElement('div');
    sticker.className = 'lp-sticker';
    sticker.style.width = `${size.toFixed(1)}px`;
    sticker.style.height = `${size.toFixed(1)}px`;
    // Draw the emoji on a canvas using its real ink bounds so the visible glyph (not the
    // oversized emoji font line box) is centered exactly on the aim target.
    const emoji = document.createElement('canvas');
    emoji.className = 'lp-sticker-emoji';
    emoji.setAttribute('aria-hidden', 'true');
    const pixelRatio = Math.min(3, (window.devicePixelRatio || 1) * 1.3);
    emoji.width = Math.max(1, Math.round(size * pixelRatio));
    emoji.height = Math.max(1, Math.round(size * pixelRatio));
    const ctx = emoji.getContext('2d');
    if (ctx) {
      ctx.scale(pixelRatio, pixelRatio);
      ctx.font = `${(size * 0.82).toFixed(1)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const glyph = '㊗️';
      const metrics = ctx.measureText(glyph);
      const inkWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
      const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
      if (Number.isFinite(inkWidth) && Number.isFinite(inkHeight) && inkWidth > 0 && inkHeight > 0) {
        const originX = size / 2 - (metrics.actualBoundingBoxRight - metrics.actualBoundingBoxLeft) / 2;
        const originY = size / 2 - (metrics.actualBoundingBoxDescent - metrics.actualBoundingBoxAscent) / 2;
        ctx.fillText(glyph, originX, originY);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, size / 2, size / 2);
      }
    }
    sticker.appendChild(emoji);
    layer.appendChild(sticker);

    let landed = false;
    const startTs = performance.now();
    addTask(
      startTs,
      (elapsed) => {
        const hold = clamp(payload.durationMs / 1000, 0.2, 8);
        const fade = BLESSING_FADE_MS / 1000;
        const total = flight + hold + fade;
        if (elapsed >= total) return false;
        let x: number;
        let y: number;
        let rot: number;
        let scale: number;
        let opacity = 1;
        if (elapsed < flight) {
          const t = clamp(elapsed / flight, 0, 1);
          const e = t * t * (3 - 2 * t);
          const inv = 1 - e;
          x = inv * inv * start.x + 2 * inv * e * control.x + e * e * end.x;
          y = inv * inv * start.y + 2 * inv * e * control.y + e * e * end.y;
          rot = spin * e;
          scale = 0.42 + 0.66 * e;
        } else {
          const after = elapsed - flight;
          if (!landed) {
            landed = true;
            spawnSparks(layer, end.x, end.y, 8, ['#ffe066', '#ffb24a', '#fff4c9'], 18, 58, 3, 7, 420);
            const pop = document.createElement('div');
            pop.className = 'lp-blessing-pop';
            pop.style.left = `${end.x.toFixed(1)}px`;
            pop.style.top = `${end.y.toFixed(1)}px`;
            layer.appendChild(pop);
            waitAnim(
              pop,
              [
                { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 0.9 },
                { transform: 'translate(-50%, -50%) scale(1.55)', opacity: 0 },
              ],
              { duration: 360, easing: 'ease-out', fill: 'forwards' },
            );
          }
          x = end.x;
          y = end.y;
          // Landing pop: overshoot scale + settle tilt, then hold.
          const settle = Math.exp(-after * 13) * Math.cos(after * 30);
          rot = (-0.15 + 0.12 * settle) * (dir.x >= 0 ? 1 : -1);
          scale = 1 + 0.27 * settle;
          if (after > hold) {
            const f = clamp(1 - (after - hold) / fade, 0, 1);
            opacity = f;
            scale = 1 + 0.05 * (1 - f);
            rot += 0.1 * (1 - f);
          }
        }
        sticker.style.transform =
          `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px, 0) ` +
          `rotate(${rot.toFixed(4)}rad) scale(${scale.toFixed(3)})`;
        sticker.style.opacity = opacity.toFixed(3);
        return true;
      },
      () => layer.remove(),
    );
  }

  /* ---------- Herd: a stampeding flood of piglets ---------- */

  function runHerd(payload: EffectsExecutePayload): void {
    const layer = createLayer('herd');
    const dir = directionOf(payload);
    const perp = { x: -dir.y, y: dir.x };
    const unit = clamp(payload.unit, 0.8, 1.15);
    const back = rayExit(payload.origin, { x: -dir.x, y: -dir.y }, payload.width, payload.height) + 110;
    const forward = rayExit(payload.origin, dir, payload.width, payload.height) + 100;
    // A medium-length convoy (about a third of the cross-screen path) in four lanes:
    // long enough to read as a column, short enough to surge across as one moving group.
    const bandHalf = 88 * unit;
    const totalSeconds = clamp(payload.durationMs / 1000, 0.8, 8);
    const count = clamp(Math.round(payload.count), 4, 80);
    const COLUMN_U = 0.3;

    interface Runner {
      el: SVGSVGElement;
      size: number;
      delay: number;
      travel: number;
      /** Initial position along the path (0 = behind entry edge, 1 = past exit). */
      startU: number;
      lateral: number;
      wobble: number;
      phase: number;
      hopCycles: number;
      hopHeight: number;
      flip: number;
      tilt: number;
    }
    const runners: Runner[] = [];
    const vertical = Math.abs(dir.y) > Math.abs(dir.x);
    // Four staggered lanes forming a short column that enters from behind the edge
    // as a coherent wave and surges across instead of filling the whole screen at once.
    const laneCount = Math.min(4, count);
    const rows = Math.max(1, Math.ceil(count / laneCount));
    for (let i = 0; i < count; i += 1) {
      const size = rand(42, 74) * unit;
      const pig = createPig(size);
      pig.classList.add('lp-herd-pig');
      pig.style.opacity = '0';
      layer.appendChild(pig);
      const lane = i % laneCount;
      const row = Math.floor(i / laneCount);
      const lateral = ((lane + 0.5) / laneCount) * 2 - 1;
      const laneStagger = (lane - (laneCount - 1) / 2) * 0.022;
      const startU =
        -0.06 - COLUMN_U + ((row + 0.5) / rows) * COLUMN_U + laneStagger + rand(-0.01, 0.01);
      const delay = rand(0, totalSeconds * 0.03);
      const travel = rand(totalSeconds * 0.66, totalSeconds * 0.72);
      runners.push({
        el: pig,
        size,
        delay,
        travel,
        startU,
        lateral: lateral * bandHalf * 0.82 + rand(-7, 7),
        wobble: rand(3, 7),
        phase: rand(0, Math.PI * 2),
        hopCycles: rand(3.5, 6),
        hopHeight: rand(7, 16),
        flip: dir.x > 0.15 ? -1 : 1,
        tilt: vertical ? (dir.y > 0 ? 0.28 : -0.28) : 0,
      });
    }

    let remaining = runners.length;
    const startTs = performance.now();
    let dustAccumulator = 0;
    const spawnHerdDust = (x: number, y: number): void => {
      const dust = document.createElement('div');
      dust.className = 'lp-herd-dust';
      const size = rand(34, 72) * unit;
      dust.style.width = `${size.toFixed(1)}px`;
      dust.style.height = `${(size * 0.78).toFixed(1)}px`;
      dust.style.left = `${(x + rand(-16, 16)).toFixed(1)}px`;
      dust.style.top = `${(y + rand(-2, 10)).toFixed(1)}px`;
      // Behind the piglets so they stay readable through the billowing trail.
      layer.insertBefore(dust, layer.firstChild);
      waitAnim(
        dust,
        [
          { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0 },
          { transform: 'translate(-50%, -46%) scale(1)', opacity: 0.78, offset: 0.28 },
          {
            transform: `translate(calc(-50% + ${(-dir.x * rand(10, 28)).toFixed(1)}px), calc(-50% - ${(18 + size * 0.35).toFixed(1)}px)) scale(${rand(1.4, 1.85).toFixed(2)})`,
            opacity: 0,
          },
        ],
        {
          duration: rand(520, 800),
          easing: 'cubic-bezier(0.16, 0.7, 0.3, 1)',
          fill: 'forwards',
        },
      );
    };
    addTask(
      startTs,
      (elapsed, dt) => {
        const visible: { x: number; y: number; size: number }[] = [];
        for (const runner of runners) {
          if (!runner.el.isConnected) continue;
          const local = elapsed - runner.delay;
          if (local < 0) continue;
          const u = runner.startU + local / runner.travel;
          if (u >= 1) {
            runner.el.remove();
            remaining -= 1;
            continue;
          }
          const along = -back + (back + forward) * u;
          const lateral =
            runner.lateral + Math.sin(u * Math.PI * 2.4 + runner.phase * 0.35) * runner.wobble;
          const hop = Math.abs(Math.sin(u * Math.PI * runner.hopCycles + runner.phase)) * runner.hopHeight;
          const x = payload.origin.x + dir.x * along + perp.x * lateral;
          const y = payload.origin.y + dir.y * along + perp.y * lateral - hop;
          const edgeFade = smoothstep(0, 0.07, u) * (1 - smoothstep(0.92, 1, u));
          const bounce = 1 + 0.1 * Math.sin(u * Math.PI * runner.hopCycles * 2 + runner.phase);
          const rot = runner.tilt + Math.sin(u * Math.PI * 5 + runner.phase) * 0.1;
          runner.el.style.transform =
            `translate3d(${(x - runner.size / 2).toFixed(1)}px, ${(y - runner.size / 2).toFixed(1)}px, 0) ` +
            `rotate(${rot.toFixed(3)}rad) scale(${(runner.flip * bounce).toFixed(3)}, ${bounce.toFixed(3)})`;
          runner.el.style.opacity = edgeFade.toFixed(3);
          if (edgeFade > 0.18) visible.push({ x, y, size: runner.size });
        }
        dustAccumulator += dt;
        while (dustAccumulator >= 0.05) {
          dustAccumulator -= 0.05;
          for (let n = 0; n < 2 && visible.length > 0; n += 1) {
            const pick = visible[Math.floor(Math.random() * visible.length)];
            const drift = rand(-bandHalf * 0.55, bandHalf * 0.55);
            spawnHerdDust(
              pick.x + dir.x * rand(-42, -6) + perp.x * drift,
              pick.y + pick.size * 0.3 + perp.y * drift,
            );
          }
        }
        return remaining > 0;
      },
      () => layer.remove(),
    );
  }

  function execute(payload: EffectsExecutePayload): void {
    if (payload.mode === 'laser') runLaser(payload);
    // Sonic and ram drive the real pet window in main; ram only paints its impact cracks here.
    else if (payload.mode === 'ram') {
      runRamImpact(payload.target, payload.charge, payload.width, payload.height, payload.durationMs);
    } else if (payload.mode === 'blessing') runBlessing(payload);
    else if (payload.mode === 'herd') runHerd(payload);
  }

  function dispose(): void {
    if (rafId !== 0) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTs = 0;
    for (const task of [...tasks]) task.end();
    tasks.clear();
    fxLayer.replaceChildren();
    aimLayer.replaceChildren();
    aimSvg = null;
    aimUnder = null;
    aimDash = null;
    aimHead = null;
    aimGrad = null;
    aimGradStart = null;
    aimGradEnd = null;
  }

  return { setAim, execute, dispose };
}
