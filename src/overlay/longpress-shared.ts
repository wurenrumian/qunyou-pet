import type { EffectsExecutePayload } from '../preload/effects';

export const SVG_NS = 'http://www.w3.org/2000/svg';

export interface Point {
  x: number;
  y: number;
}

export interface AimLike {
  origin: Point;
  target: Point;
  facing: 'left' | 'right';
  unit: number;
}

export interface Task {
  start: number;
  tick(elapsedSeconds: number, dt: number): boolean;
  end(): void;
}

/** Per-cast cancellation handle compatible with both overlay and duel arena interruption. */
export interface FxCancelHandle {
  cancel(): void;
}

/** Stage services passed to extracted long-press effect modules (per-window instance, never global). */
export interface LongPressStage {
  addTask(start: number, tick: Task['tick'], end: Task['end']): FxCancelHandle;
  createLayer(kind: string): HTMLDivElement;
  createPig(size: number): SVGSVGElement;
}

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function svgNode<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag) as SVGElementTagNameMap[K];
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  return el;
}

export function waitAnim(
  el: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): void {
  const anim = el.animate(keyframes, options);
  const cleanup = (): void => el.remove();
  anim.finished.then(cleanup, cleanup);
}

export function directionOf(payload: EffectsExecutePayload): Point {
  const dx = payload.target.x - payload.origin.x;
  const dy = payload.target.y - payload.origin.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 0.5) {
    return { x: payload.facing === 'left' ? -1 : 1, y: 0 };
  }
  return { x: dx / length, y: dy / length };
}

/** Distance from an in-viewport point to the display edge along `dir`. */
export function rayExit(origin: Point, dir: Point, width: number, height: number): number {
  let distance = Infinity;
  if (dir.x > 1e-6) distance = Math.min(distance, (width - origin.x) / dir.x);
  else if (dir.x < -1e-6) distance = Math.min(distance, (0 - origin.x) / dir.x);
  if (dir.y > 1e-6) distance = Math.min(distance, (height - origin.y) / dir.y);
  else if (dir.y < -1e-6) distance = Math.min(distance, (0 - origin.y) / dir.y);
  return Math.max(0, Number.isFinite(distance) ? distance : Math.max(width, height));
}

/** Mouth/nozzle start in overlay CSS px: snout sits lower-left (or lower-right when mirrored). */
export function mouthStart(payload: AimLike): Point {
  const unit = clamp(payload.unit, 0.55, 1.4);
  const side = payload.facing === 'left' ? -1 : 1;
  return {
    x: payload.origin.x + side * 60 * unit,
    y: payload.origin.y + 20 * unit,
  };
}

/** Unit vector from the nozzle toward the aim target (falls back to body facing). */
export function aimDirection(from: Point, payload: AimLike): Point {
  const dx = payload.target.x - from.x;
  const dy = payload.target.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 8) {
    return { x: payload.facing === 'left' ? -1 : 1, y: 0 };
  }
  return { x: dx / length, y: dy / length };
}

/** Launch point for the 超电磁炮 coin: hovering cleanly in front of the pig's snout/brow. */
export function railgunLaunchPoint(payload: AimLike): Point {
  const unit = clamp(payload.unit, 0.55, 1.4);
  const side = payload.facing === 'left' ? -1 : 1;
  return { x: payload.origin.x + side * 96 * unit, y: payload.origin.y - 6 * unit };
}

export function fireworkArcControl(origin: Point, target: Point, dist: number): Point {
  const safeDist = Number.isFinite(dist)
    ? dist
    : Math.hypot(target.x - origin.x, target.y - origin.y);
  const lift = clamp(safeDist * 0.28 + 44, 68, 220);
  return {
    x: origin.x + (target.x - origin.x) * 0.42,
    y: Math.min(origin.y, target.y) - lift,
  };
}

export function bezierPt(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/** Midpoint-displacement jagged lightning polyline between two points. */
export function buildFractalPolyline(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  depth: number,
  disp: number,
): Point[] {
  let pts: Point[] = [
    { x: ax, y: ay },
    { x: bx, y: by },
  ];
  let curDisp = disp;
  for (let d = 0; d < depth; d += 1) {
    const next: Point[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const offset = (Math.random() * 2 - 1) * curDisp;
      next.push({
        x: (p0.x + p1.x) * 0.5 + nx * offset,
        y: (p0.y + p1.y) * 0.5 + ny * offset,
      });
      next.push(p1);
    }
    pts = next;
    curDisp *= 0.54;
  }
  return pts;
}

export function makeRadialSprite(
  size: number,
  stops: ReadonlyArray<readonly [number, string]>,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (gctx) {
    const half = size * 0.5;
    const g = gctx.createRadialGradient(half, half, 0, half, half, half);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, size, size);
  }
  return c;
}

export function spawnSparks(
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
