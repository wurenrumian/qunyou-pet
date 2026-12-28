import type {
  EffectsAimPayload,
  EffectsExecutePayload,
} from '../preload/effects';
import { railgunCoinMs } from '../shared/sonic';
import type { LongPressMode } from '../shared/types';
import { createBundledEmojiNode, preloadBundledEmojis } from './emoji';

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
  fire: '#ff9640',
  squeal: '#ff9ec4',
  railgun: '#7df3ff',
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

let effectSeq = 0;

interface AimLike {
  origin: Point;
  target: Point;
  facing: 'left' | 'right';
  unit: number;
}

/** Mouth/nozzle start in overlay CSS px: snout sits lower-left (or lower-right when mirrored). */
function mouthStart(payload: AimLike): Point {
  const unit = clamp(payload.unit, 0.55, 1.4);
  const side = payload.facing === 'left' ? -1 : 1;
  return {
    x: payload.origin.x + side * 60 * unit,
    y: payload.origin.y + 20 * unit,
  };
}

/** Unit vector from the nozzle toward the aim target (falls back to body facing). */
function aimDirection(from: Point, payload: AimLike): Point {
  const dx = payload.target.x - from.x;
  const dy = payload.target.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 8) {
    return { x: payload.facing === 'left' ? -1 : 1, y: 0 };
  }
  return { x: dx / length, y: dy / length };
}

/** Launch point for the 超电磁炮 coin: in front of the pig at chest/snout level. */
function railgunLaunchPoint(payload: AimLike): Point {
  const unit = clamp(payload.unit, 0.55, 1.4);
  const side = payload.facing === 'left' ? -1 : 1;
  return { x: payload.origin.x + side * 56 * unit, y: payload.origin.y + 4 * unit };
}

interface CandlePose {
  x: number;
  y: number;
  deg: number;
  size: number;
  /** Candle flame/wick tip in overlay CSS px: the flame emoji stream emits from here. */
  wickX: number;
  wickY: number;
}

/** 🕯️ held in front of the snout (slightly toward the aim) while charging or spraying fire. */
function candlePose(payload: AimLike, chargeInput: number): CandlePose {
  const unit = clamp(payload.unit, 0.55, 1.4);
  const charge = clamp(chargeInput, 0, 1);
  const side = payload.facing === 'left' ? -1 : 1;
  const dir = aimDirection(mouthStart(payload), payload);
  const x = payload.origin.x + side * 68 * unit + dir.x * 7 * unit;
  const y = payload.origin.y + 24 * unit + dir.y * 5 * unit;
  const deg = clamp(dir.x * 13 + dir.y * 7, -22, 22);
  const size = clamp((44 + 8 * charge) * unit, 26, 58);
  const rad = (deg * Math.PI) / 180;
  const wickDist = size * 0.31;
  return {
    x,
    y,
    deg,
    size,
    wickX: x + Math.sin(rad) * wickDist,
    wickY: y - Math.cos(rad) * wickDist,
  };
}

type FireTint = 'red' | 'blue';

/** Red candle is the default (~73%); blue candle + blue flames roll ~27% per fire charge. */
function pickFireBlue(): boolean {
  return Math.random() < 0.27;
}

/** Shared candle element (bundled Fluent 3D PNG with emoji fallback) for aim and spray layers. */
function buildCandle(pose: CandlePose, blue = false): HTMLDivElement {
  const el = document.createElement('div');
  el.className = blue ? 'lp-candle lp-candle-blue' : 'lp-candle';
  el.style.left = `${pose.x.toFixed(1)}px`;
  el.style.top = `${pose.y.toFixed(1)}px`;
  el.style.fontSize = `${pose.size.toFixed(1)}px`;
  el.style.transform = `translate(-50%, -50%) rotate(${pose.deg.toFixed(2)}deg)`;
  const halo = document.createElement('span');
  halo.className = 'lp-candle-halo';
  const glyph = createBundledEmojiNode('candle', 'lp-candle-emoji');
  el.append(halo, glyph);
  return el;
}

export interface LongPressFx {
  setAim(payload: EffectsAimPayload | null): void;
  execute(payload: EffectsExecutePayload): void;
  dispose(): void;
}

export function createLongPressFx(stage: HTMLElement, template: HTMLTemplateElement): LongPressFx {
  preloadBundledEmojis();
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
  let aimRingUnder: SVGCircleElement | null = null;
  let aimRing: SVGCircleElement | null = null;
  let aimDot: SVGCircleElement | null = null;
  let aimGrad: SVGLinearGradientElement | null = null;
  let aimGradStart: SVGStopElement | null = null;
  let aimGradEnd: SVGStopElement | null = null;
  let aimCandle: HTMLDivElement | null = null;
  let aimCoin: HTMLDivElement | null = null;
  /** Tint rolled when the fire aim starts; consumed by runFire so aim and spray match. */
  let fireTintBlue: boolean | null = null;

  function hideAimCandle(): void {
    if (!aimCandle) return;
    aimCandle.remove();
    aimCandle = null;
  }

  function hideAimCoin(): void {
    if (!aimCoin) return;
    aimCoin.remove();
    aimCoin = null;
  }

  function setAimCoin(payload: EffectsAimPayload): void {
    const pos = railgunLaunchPoint(payload);
    const unit = clamp(payload.unit, 0.55, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    const size = clamp(22 * unit, 15, 30);
    if (!aimCoin) {
      aimCoin = document.createElement('div');
      aimCoin.className = 'lp-railgun-coin lp-aim-coin';
      aimLayer.appendChild(aimCoin);
    }
    aimCoin.style.width = `${size.toFixed(1)}px`;
    aimCoin.style.height = `${size.toFixed(1)}px`;
    const spin = performance.now() * 0.004 * (6 + 10 * charge);
    const flip = Math.max(0.28, Math.abs(Math.cos(spin)));
    aimCoin.style.left = `${pos.x.toFixed(1)}px`;
    aimCoin.style.top = `${pos.y.toFixed(1)}px`;
    aimCoin.style.transform =
      `translate(-50%, -50%) scaleX(${flip.toFixed(3)}) ` +
      `scale(${(0.88 + 0.24 * charge).toFixed(3)})`;
    aimCoin.style.opacity = (0.8 + 0.2 * charge).toFixed(3);
    aimCoin.classList.toggle('charging', charge >= 0.35);
    aimCoin.classList.toggle('ready', charge >= 0.995);
  }

  function setAimCandle(payload: EffectsAimPayload): void {
    const pose = candlePose(payload, payload.charge);
    if (!aimCandle) {
      fireTintBlue = pickFireBlue();
      aimCandle = buildCandle(pose, fireTintBlue);
      aimLayer.appendChild(aimCandle);
    }
    aimCandle.style.left = `${pose.x.toFixed(1)}px`;
    aimCandle.style.top = `${pose.y.toFixed(1)}px`;
    aimCandle.style.fontSize = `${pose.size.toFixed(1)}px`;
    aimCandle.style.transform =
      `translate(-50%, -50%) rotate(${pose.deg.toFixed(2)}deg) ` +
      `scale(${(0.94 + 0.12 * clamp(payload.charge, 0, 1)).toFixed(3)})`;
  }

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
    aimRingUnder = svgNode('circle', { class: 'aim-ring-under' });
    aimRing = svgNode('circle', { class: 'aim-ring' });
    aimDot = svgNode('circle', { class: 'aim-dot' });
    svg.append(defs, aimUnder, aimDash, aimRingUnder, aimRing, aimHead, aimDot);
    aimLayer.appendChild(svg);
    aimSvg = svg;
  }

  function setAim(payload: EffectsAimPayload | null): void {
    if (!payload) {
      hideAimCandle();
      hideAimCoin();
      if (aimSvg) aimSvg.style.display = 'none';
      return;
    }
    ensureAimElements();
    if (payload.mode === 'fire') setAimCandle(payload);
    else hideAimCandle();
    if (payload.mode === 'railgun') setAimCoin(payload);
    else hideAimCoin();
    const svg = aimSvg;
    if (
      !svg ||
      !aimUnder ||
      !aimDash ||
      !aimHead ||
      !aimRingUnder ||
      !aimRing ||
      !aimDot ||
      !aimGrad ||
      !aimGradStart ||
      !aimGradEnd
    ) {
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
    const isWalk = payload.mode === 'walk';
    const isRailgun = payload.mode === 'railgun';
    const accent = AIM_ACCENTS[payload.mode];
    const headLength = 14 + 3 * charge + 4 * unit;
    const headHalf = 7 + 1.8 * charge + 2.4 * unit;
    const tipX = target.x;
    const tipY = target.y;
    let sx: number;
    let sy: number;
    let startDistance: number;
    if (isRailgun) {
      const coinPos = railgunLaunchPoint(payload);
      const cdx = tipX - coinPos.x;
      const cdy = tipY - coinPos.y;
      const cLen = Math.hypot(cdx, cdy);
      if (Number.isFinite(cLen) && cLen > 24 * unit) {
        const coinOffset = Math.min(18 * unit, cLen * 0.35);
        sx = coinPos.x + (cdx / cLen) * coinOffset;
        sy = coinPos.y + (cdy / cLen) * coinOffset;
        startDistance = Math.hypot(sx - origin.x, sy - origin.y);
      } else {
        startDistance = Math.min(34 * unit, length * 0.35);
        sx = origin.x + ux * startDistance;
        sy = origin.y + uy * startDistance;
      }
    } else {
      startDistance = Math.min(34 * unit, length * 0.35);
      sx = origin.x + ux * startDistance;
      sy = origin.y + uy * startDistance;
    }
    const ringRadius = isWalk ? 15 + 3 * unit : 20 - 5.5 * charge + 3 * unit;
    const lineTrim = isWalk ? ringRadius + 2 : headLength * 0.85;
    const lineEndX = length > lineTrim + startDistance ? tipX - ux * lineTrim : tipX;
    const lineEndY = length > lineTrim + startDistance ? tipY - uy * lineTrim : tipY;

    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.dataset.mode = payload.mode;
    svg.dataset.ready = String(!isWalk && charge >= 0.99);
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
    aimUnder.setAttribute('stroke-width', String(isWalk ? 5.2 : 6.0 + 1.4 * charge));
    aimDash.setAttribute('stroke-width', String(isWalk ? 2.8 : 3.0 + 1.1 * charge));
    aimDash.setAttribute('stroke-dasharray', isWalk ? '7 9' : '10 9');

    // Target reticle ring + center dot (focuses tighter as charge builds; walk shows gentle drop-ring).
    for (const circle of [aimRingUnder, aimRing]) {
      circle.setAttribute('cx', tipX.toFixed(1));
      circle.setAttribute('cy', tipY.toFixed(1));
      circle.setAttribute('r', ringRadius.toFixed(1));
    }
    aimRingUnder.setAttribute('stroke-width', isWalk ? '4.4' : '4.8');
    aimRing.setAttribute('stroke-width', isWalk ? '2.2' : String((2.2 + 0.9 * charge).toFixed(2)));
    aimDot.setAttribute('cx', tipX.toFixed(1));
    aimDot.setAttribute('cy', tipY.toFixed(1));
    aimDot.setAttribute('r', isWalk ? '3.4' : String((2.6 + 1.2 * charge).toFixed(2)));

    if (isWalk) {
      aimHead.style.display = 'none';
    } else {
      aimHead.style.display = '';
      const baseX = tipX - ux * headLength;
      const baseY = tipY - uy * headLength;
      const notchX = tipX - ux * headLength * 0.62;
      const notchY = tipY - uy * headLength * 0.62;
      const headPath =
        `M ${tipX.toFixed(1)} ${tipY.toFixed(1)} ` +
        `L ${(baseX + px * headHalf).toFixed(1)} ${(baseY + py * headHalf).toFixed(1)} ` +
        `L ${notchX.toFixed(1)} ${notchY.toFixed(1)} ` +
        `L ${(baseX - px * headHalf).toFixed(1)} ${(baseY - py * headHalf).toFixed(1)} Z`;
      aimHead.setAttribute('d', headPath);
    }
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

  /* ---------- Sonic launch & wall-bounce shockwaves ---------- */

  function runSonic(payload: EffectsExecutePayload): void {
    const layer = createLayer('sonic');
    const x = clamp(payload.origin.x, 0, payload.width);
    const y = clamp(payload.origin.y, 0, payload.height);
    const isBounce = payload.maxBounces > 0;
    const power = clamp(payload.charge, 0.12, 1);
    const ringCount = power >= 0.42 ? 2 : 1;
    for (let i = 0; i < ringCount; i += 1) {
      const ring = document.createElement('div');
      ring.className = 'lp-sonic-ring';
      ring.style.left = `${x.toFixed(1)}px`;
      ring.style.top = `${y.toFixed(1)}px`;
      layer.appendChild(ring);
      const endScale = (isBounce ? 1.15 : 1.35) + i * 0.42 + power * (isBounce ? 1.0 : 1.15);
      const peakOpacity = 0.55 + power * 0.42;
      waitAnim(
        ring,
        [
          { transform: 'translate(-50%, -50%) scale(0.24)', opacity: peakOpacity },
          { transform: `translate(-50%, -50%) scale(${endScale.toFixed(2)})`, opacity: 0 },
        ],
        {
          duration: 320 + Math.round(power * 90) + i * 65,
          delay: i * 45,
          easing: 'cubic-bezier(0.12, 0.78, 0.25, 1)',
          fill: 'forwards',
        },
      );
    }
    const sparkCount = Math.round((isBounce ? 4 : 5) + power * (isBounce ? 10 : 12));
    spawnSparks(
      layer,
      x,
      y,
      sparkCount,
      ['#e6fbff', '#7ce8ff', '#38bdf8', '#a5f3fc'],
      22 + power * 24,
      (isBounce ? 60 : 75) + power * (isBounce ? 85 : 100),
      3 + power * 1.2,
      6.5 + power * 3,
      320 + Math.round(power * 90),
    );
    window.setTimeout(() => layer.remove(), 540);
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
    const beamLines: { el: SVGLineElement; len: number }[] = [];
    for (const offset of eyeOffsets) {
      const sx = clamp(payload.origin.x + offset.x, -80, payload.width + 80);
      const sy = clamp(payload.origin.y + offset.y, -80, payload.height + 80);
      const ex = hitX;
      const ey = hitY;
      const len = Math.max(20, Math.hypot(ex - sx, ey - sy));
      eyeStarts.push({ x: sx, y: sy });
      const attrs = {
        x1: sx.toFixed(1),
        y1: sy.toFixed(1),
        x2: ex.toFixed(1),
        y2: ey.toFixed(1),
        'stroke-linecap': 'round',
        'stroke-dasharray': `${len.toFixed(1)} ${len.toFixed(1)}`,
      };
      for (const spec of [
        { cls: 'lp-laser-glow', w: 24 },
        { cls: 'lp-laser-out', w: 12 },
        { cls: 'lp-laser-mid', w: 5.5 },
        { cls: 'lp-laser-core', w: 2.4 },
      ]) {
        const line = svgNode('line', { ...attrs, class: spec.cls, 'stroke-width': spec.w });
        beams.appendChild(line);
        beamLines.push({ el: line, len });
      }
    }
    svg.appendChild(beams);
    layer.appendChild(svg);

    // Fast beam extension from the eyes to the target over the first 70ms for crisp punch.
    for (const { el, len } of beamLines) {
      el.animate(
        [
          { strokeDashoffset: len },
          { strokeDashoffset: 0 },
        ],
        { duration: 72, easing: 'cubic-bezier(0.15, 0.9, 0.25, 1)', fill: 'forwards' },
      );
    }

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
    const tier = charge < 0.34 ? 0 : charge < 0.72 ? 1 : 2;
    const reach = Math.max(150, Math.min(540, Math.max(width, height) * 0.245)) * [0.74, 1, 1.3][tier];
    const rays = [8, 11, 15][tier];

    const addPolyline = (points: string, lightWidth: number, opacity = 1): void => {
      g.append(
        svgNode('polyline', {
          points,
          fill: 'none',
          stroke: `rgba(18, 22, 30, ${(0.52 * opacity).toFixed(3)})`,
          'stroke-width': lightWidth + 1.6,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
        svgNode('polyline', {
          points,
          fill: 'none',
          stroke: `rgba(248, 252, 255, ${(0.94 * opacity).toFixed(3)})`,
          'stroke-width': lightWidth,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
      );
    };

    // Collect ray vertices per ring index so we can connect crisp spider-web concentric glass cracks.
    const rayNodes: Point[][] = [];
    for (let i = 0; i < rays; i += 1) {
      const baseAngle = (i / rays) * Math.PI * 2 + rand(-0.16, 0.16);
      const radius = reach * rand(0.58, 1.08);
      const steps = 5;
      let angle = baseAngle;
      const pts: Point[] = [];
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        if (s > 0) angle += rand(-0.085, 0.085);
        const r = s === 0 ? rand(2, 5) : radius * t + rand(-4, 4);
        pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
      }
      rayNodes.push(pts);
      addPolyline(
        pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
        rand(1.15, 2.05),
      );
      // Forked secondary cracks on alternating rays, plus a small twig on half of those.
      if (i % 2 === 0 && pts[2]) {
        const forkStart = pts[2];
        const forkAngle = angle + (Math.random() < 0.5 ? -1 : 1) * rand(0.42, 0.8);
        const forkLen = radius * rand(0.28, 0.46);
        const midX = forkStart.x + Math.cos(forkAngle) * forkLen * 0.52;
        const midY = forkStart.y + Math.sin(forkAngle) * forkLen * 0.52;
        const endX = midX + Math.cos(forkAngle + rand(-0.18, 0.18)) * forkLen * 0.52;
        const endY = midY + Math.sin(forkAngle + rand(-0.18, 0.18)) * forkLen * 0.52;
        addPolyline(
          `${forkStart.x.toFixed(1)},${forkStart.y.toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`,
          0.95,
          0.82,
        );
        if (i % 4 === 0) {
          const twigAngle = forkAngle + rand(-0.6, 0.6);
          const twigLen = forkLen * rand(0.28, 0.42);
          const tx = midX + Math.cos(twigAngle) * twigLen;
          const ty = midY + Math.sin(twigAngle) * twigLen;
          addPolyline(`${midX.toFixed(1)},${midY.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}`, 0.75, 0.66);
        }
      }
    }

    // Subtle translucent fracture facets between rays (depth without hiding the desktop); heavier tiers add more.
    if (tier >= 1) {
      g.append(
        svgNode('path', {
          d: `M 0 0 L ${rayNodes[0][1].x.toFixed(1)} ${rayNodes[0][1].y.toFixed(1)} L ${rayNodes[1][2].x.toFixed(1)} ${rayNodes[1][2].y.toFixed(1)} L ${rayNodes[2][1].x.toFixed(1)} ${rayNodes[2][1].y.toFixed(1)} Z`,
          fill: 'rgba(232, 245, 255, 0.07)',
        }),
        svgNode('path', {
          d: `M 0 0 L ${rayNodes[5][2].x.toFixed(1)} ${rayNodes[5][2].y.toFixed(1)} L ${rayNodes[6][1].x.toFixed(1)} ${rayNodes[6][1].y.toFixed(1)} L ${rayNodes[7][2].x.toFixed(1)} ${rayNodes[7][2].y.toFixed(1)} Z`,
          fill: 'rgba(222, 240, 255, 0.06)',
        }),
      );
    }
    if (tier >= 2) {
      g.append(
        svgNode('path', {
          d: `M 0 0 L ${rayNodes[2][2].x.toFixed(1)} ${rayNodes[2][2].y.toFixed(1)} L ${rayNodes[3][3].x.toFixed(1)} ${rayNodes[3][3].y.toFixed(1)} L ${rayNodes[4][2].x.toFixed(1)} ${rayNodes[4][2].y.toFixed(1)} Z`,
          fill: 'rgba(238, 248, 255, 0.07)',
        }),
      );
    }

    // Irregular cobweb fracture rings: light tier keeps 2, medium 3, full charge adds an outer ring.
    const ringSteps = tier === 0 ? [1, 2] : tier === 1 ? [1, 2, 3] : [1, 2, 3, 4];
    for (const ringStep of ringSteps) {
      for (let i = 0; i < rayNodes.length; i += 1) {
        if (ringStep === 2 && i % 3 === 1) continue;
        if (ringStep === 3 && i % 2 === 1) continue;
        if (ringStep === 4 && i % 3 !== 0) continue;
        const a = rayNodes[i][ringStep];
        const b = rayNodes[(i + 1) % rayNodes.length][ringStep];
        if (!a || !b) continue;
        const midX = (a.x + b.x) * 0.5 * rand(0.86, 0.98);
        const midY = (a.y + b.y) * 0.5 * rand(0.86, 0.98);
        addPolyline(
          `${a.x.toFixed(1)},${a.y.toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`,
          ringStep === 1 ? 1.1 : ringStep === 2 ? 0.9 : 0.75,
          ringStep === 1 ? 0.9 : ringStep === 2 ? 0.68 : 0.5,
        );
      }
    }

    // Crisp impact center fracture pit (replaces the busy cartoon starburst).
    g.append(
      svgNode('circle', {
        cx: 0,
        cy: 0,
        r: 7.5,
        fill: 'rgba(18, 22, 30, 0.36)',
        stroke: 'rgba(255, 255, 255, 0.92)',
        'stroke-width': 1.4,
      }),
      svgNode('circle', {
        cx: 0,
        cy: 0,
        r: 3.2,
        fill: 'rgba(255, 255, 255, 0.95)',
      }),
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
    const tier = charge < 0.34 ? 0 : charge < 0.72 ? 1 : 2;

    // Subtle localized impact flash (crisp cool-white glass glint, not an opaque orange haze).
    const flash = document.createElement('div');
    flash.className = 'lp-ram-flash';
    flash.style.background = `radial-gradient(circle at ${target.x.toFixed(1)}px ${target.y.toFixed(1)}px, rgba(255,255,255,0.88) 0%, rgba(235,246,255,0.48) 12%, rgba(255,220,175,0.16) 26%, rgba(255,220,175,0) 46%)`;
    layer.appendChild(flash);
    waitAnim(
      flash,
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.08 },
        { opacity: 0 },
      ],
      { duration: 260, easing: 'ease-out', fill: 'forwards' },
    );

    // Hot white impact core burst.
    const core = document.createElement('div');
    core.className = 'lp-ram-core';
    core.style.left = `${target.x.toFixed(1)}px`;
    core.style.top = `${target.y.toFixed(1)}px`;
    core.style.width = core.style.height = `${[120, 150, 195][tier]}px`;
    layer.appendChild(core);
    waitAnim(
      core,
      [
        { transform: 'translate(-50%, -50%) scale(0.18)', opacity: 0.95 },
        { transform: 'translate(-50%, -50%) scale(1.25)', opacity: 0 },
      ],
      { duration: 230, easing: 'cubic-bezier(0.16, 0.78, 0.28, 1)', fill: 'forwards' },
    );

    // Brief glassy frost flash around the screen edges.
    const edgeFlash = document.createElement('div');
    edgeFlash.className = 'lp-ram-edge';
    layer.appendChild(edgeFlash);
    waitAnim(
      edgeFlash,
      [
        { opacity: 0 },
        { opacity: [0.34, 0.55, 0.8][tier], offset: 0.18 },
        { opacity: 0 },
      ],
      { duration: 300, easing: 'ease-out', fill: 'forwards' },
    );

    // Crisp shockwave rings expanding from the impact point (2 / 3 / 4 by charge tier).
    const ringCount = [2, 3, 4][tier];
    for (let i = 0; i < ringCount; i += 1) {
      const ring = document.createElement('div');
      ring.className = 'lp-ram-ring';
      ring.style.left = `${target.x.toFixed(1)}px`;
      ring.style.top = `${target.y.toFixed(1)}px`;
      ring.style.borderWidth = `${[2, 2.5, 3][tier]}px`;
      layer.appendChild(ring);
      const reach = (170 + 95 * charge) * (1 + i * 0.42) * [0.78, 1, 1.25][tier];
      waitAnim(
        ring,
        [
          { transform: 'translate(-50%, -50%) scale(0.12)', opacity: 0.92 - i * 0.1 },
          { transform: `translate(-50%, -50%) scale(${(reach / 100).toFixed(2)})`, opacity: 0 },
        ],
        { duration: 320 + i * 90, delay: i * 34, easing: 'cubic-bezier(0.12, 0.78, 0.24, 1)', fill: 'forwards' },
      );
    }

    const shake = document.createElement('div');
    shake.className = 'lp-ram-shake';
    const cracks = buildCracks(width, height, target, charge);
    shake.appendChild(cracks);
    layer.appendChild(shake);
    cracks.style.transformOrigin = `${target.x.toFixed(1)}px ${target.y.toFixed(1)}px`;
    cracks.animate(
      [
        { transform: 'scale(0.35)', opacity: 0 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 135, easing: 'cubic-bezier(0.14, 0.82, 0.24, 1)', fill: 'backwards' },
    );
    const jitter: Keyframe[] = [{ transform: 'translate(0px, 0px)' }];
    const jitterFrames = [8, 12, 15][tier];
    const jitterBase = [9, 15, 24][tier];
    for (let i = 1; i <= jitterFrames; i += 1) {
      const decay = 1 - i / (jitterFrames + 1);
      const amp = jitterBase * decay;
      jitter.push({
        transform: `translate(${rand(-amp, amp).toFixed(1)}px, ${rand(-amp, amp).toFixed(1)}px)`,
        offset: i / (jitterFrames + 1),
      });
    }
    jitter.push({ transform: 'translate(0px, 0px)' });
    shake.animate(jitter, { duration: [280, 360, 450][tier], easing: 'linear', fill: 'none' });

    // Crisp white/ice sparks + varied translucent glass splinters (more and wider at higher tiers).
    spawnSparks(layer, target.x, target.y, [9, 15, 24][tier], ['#ffffff', '#e4f1ff', '#ffe6c7'], 45, [150, 195, 260][tier], 2.5, 6.5, 500);

    const shardClips = [
      'polygon(50% 0, 100% 72%, 12% 100%)',
      'polygon(8% 18%, 96% 0, 78% 100%, 0 76%)',
      'polygon(30% 0, 100% 42%, 62% 100%)'
    ];
    const shardCount = [7, 13, 20][tier];
    for (let i = 0; i < shardCount; i += 1) {
      const shard = document.createElement('div');
      shard.className = 'lp-ram-shard';
      const size = rand(5.5, 14);
      shard.style.left = `${target.x.toFixed(1)}px`;
      shard.style.top = `${target.y.toFixed(1)}px`;
      shard.style.width = `${size.toFixed(1)}px`;
      shard.style.height = `${(size * rand(0.5, 1)).toFixed(1)}px`;
      shard.style.clipPath = shardClips[i % shardClips.length];
      layer.appendChild(shard);
      const angle = rand(0, Math.PI * 2);
      const distance = rand(55, 215) * [0.78, 1, 1.28][tier];
      const spin = rand(-520, 520);
      waitAnim(
        shard,
        [
          { transform: 'translate(-50%, -50%) rotate(0deg) scale(1)', opacity: 0.95 },
          {
            transform: `translate(calc(-50% + ${(Math.cos(angle) * distance).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * distance + 62).toFixed(1)}px)) rotate(${spin.toFixed(0)}deg) scale(0.38)`,
            opacity: 0,
          },
        ],
        {
          duration: Math.min(680, Math.max(340, stayMs * 0.5)) * rand(0.82, 1),
          easing: 'cubic-bezier(0.16, 0.68, 0.3, 1)',
          fill: 'forwards',
        },
      );
    }

    const fade = layer.animate(
      [
        { opacity: 1 },
        { opacity: 1, offset: 0.72 },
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
    let lastTrailAt = 0;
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
          if (elapsed - lastTrailAt >= 0.042) {
            lastTrailAt = elapsed;
            spawnSparks(layer, x, y, 2, ['#ffe580', '#ff8c7a', '#fff7d6'], 8, 28, 3, 6, 320);
          }
        } else {
          const after = elapsed - flight;
          if (!landed) {
            landed = true;
            spawnSparks(
              layer,
              end.x,
              end.y,
              14,
              ['#ffe066', '#ff6b6b', '#ffb24a', '#fff4c9'],
              24,
              86,
              3.5,
              8,
              480,
            );
            const pop = document.createElement('div');
            pop.className = 'lp-blessing-pop';
            pop.style.left = `${end.x.toFixed(1)}px`;
            pop.style.top = `${end.y.toFixed(1)}px`;
            layer.appendChild(pop);
            waitAnim(
              pop,
              [
                { transform: 'translate(-50%, -50%) scale(0.45)', opacity: 0.95 },
                { transform: 'translate(-50%, -50%) scale(1.65)', opacity: 0 },
              ],
              { duration: 380, easing: 'ease-out', fill: 'forwards' },
            );
            const outer = document.createElement('div');
            outer.className = 'lp-blessing-pop lp-blessing-pop-outer';
            outer.style.left = `${end.x.toFixed(1)}px`;
            outer.style.top = `${end.y.toFixed(1)}px`;
            layer.appendChild(outer);
            waitAnim(
              outer,
              [
                { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0.85 },
                { transform: 'translate(-50%, -50%) scale(2.2)', opacity: 0 },
              ],
              { duration: 480, delay: 55, easing: 'ease-out', fill: 'forwards' },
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
    const dustLayer = document.createElement('div');
    dustLayer.className = 'lp-layer';
    const pigLayer = document.createElement('div');
    pigLayer.className = 'lp-layer';
    layer.append(dustLayer, pigLayer);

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
      pigLayer.appendChild(pig);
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
      // Separate dustLayer stays behind pigLayer without insertBefore DOM churn.
      dustLayer.appendChild(dust);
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

  /* ---------- Fire: 🕯️ candle + 🔥 emoji flames sprayed toward the aim point ---------- */

  function runFire(payload: EffectsExecutePayload): void {
    const layer = createLayer('fire');
    const unit = clamp(payload.unit, 0.55, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    const total = clamp(payload.durationMs, 300, 8000) / 1000;
    const fadeTail = Math.min(0.22, total * 0.28);
    const blue = fireTintBlue ?? pickFireBlue();
    fireTintBlue = null;
    const tint: FireTint = blue ? 'blue' : 'red';
    layer.dataset.tint = tint;
    if (blue) layer.classList.add('lp-fire-blue');
    const pose = candlePose(payload, charge);
    const candle = buildCandle(pose, blue);

    const target = payload.target;
    const targetDist = Math.hypot(target.x - pose.wickX, target.y - pose.wickY);
    const travelDir = aimDirection({ x: pose.wickX, y: pose.wickY }, payload);
    const perp = { x: -travelDir.y, y: travelDir.x };
    const spread = (44 + 42 * charge) * unit;
    const stopRadius = clamp(targetDist * 0.24, 24 * unit, (72 + 58 * charge) * unit);
    const spacing = 1 / (11 + 1.5 * charge);

    // Soft wick flare sits behind the candle (gradients only; no blur filters).
    const wickFlare = document.createElement('div');
    wickFlare.className = 'lp-fire-wick';
    const flareSize = (32 + 12 * charge) * unit;
    wickFlare.style.width = `${flareSize.toFixed(1)}px`;
    wickFlare.style.height = `${flareSize.toFixed(1)}px`;
    wickFlare.style.left = `${pose.wickX.toFixed(1)}px`;
    wickFlare.style.top = `${pose.wickY.toFixed(1)}px`;
    layer.appendChild(wickFlare);
    layer.appendChild(candle);

    interface Flame {
      el: HTMLDivElement;
      born: number;
      life: number;
      flight: number;
      startX: number;
      startY: number;
      ctrlX: number;
      ctrlY: number;
      stopX: number;
      stopY: number;
      rot0: number;
      rot1: number;
      floatAmp: number;
      floatPhase: number;
    }
    const flames: Flame[] = [];

    const spawnFlame = (born: number): void => {
      const size = clamp((34 + 16 * charge) * unit * rand(0.84, 1.18), 22, 66);
      const startX = pose.wickX + rand(-5, 5) * unit;
      const startY = pose.wickY + rand(-5, 5) * unit;
      const el = document.createElement('div');
      el.className = 'lp-fire-emoji';
      el.style.width = `${(size * 1.4).toFixed(1)}px`;
      el.style.height = `${(size * 1.4).toFixed(1)}px`;
      el.style.fontSize = `${size.toFixed(1)}px`;
      // Position at the candle wick and start invisible so delayed companion flames never flash at (0,0).
      el.style.opacity = '0';
      el.style.transform = `translate3d(${startX.toFixed(1)}px, ${startY.toFixed(1)}px, 0) translate(-50%, -50%) scale(0.5)`;
      const glyph = createBundledEmojiNode('fire', 'lp-fire-emoji-glyph');
      el.appendChild(glyph);
      layer.appendChild(el);

      // Scatter to rest in a small cluster around the aim point (tightens for close targets).
      const stopAngle = rand(0, Math.PI * 2);
      const stopDist = Math.sqrt(Math.random()) * stopRadius;
      const stopX = target.x + Math.cos(stopAngle) * stopDist;
      const stopY = target.y + Math.sin(stopAngle) * stopDist;
      const lateral = rand(-1, 1) * spread;
      const alongBias = rand(0.42, 0.62);
      const ctrlX = startX + (stopX - startX) * alongBias + perp.x * lateral;
      const ctrlY = startY + (stopY - startY) * alongBias + perp.y * lateral;
      const dist = Math.hypot(stopX - startX, stopY - startY);
      const speed = (540 + 140 * charge) * unit;
      const flight = clamp(dist / speed, 0.34, 0.82);
      const linger = rand(0.55, 0.95);
      const remaining = Math.max(0.08, total - born);
      const life = Math.min(flight + linger, remaining);
      const rot0 = rand(-18, 18);
      const rot1 = clamp(rot0 + rand(-12, 12), -18, 18);
      flames.push({
        el,
        born,
        life,
        flight,
        startX,
        startY,
        ctrlX,
        ctrlY,
        stopX,
        stopY,
        rot0,
        rot1,
        floatAmp: rand(1.5, 4) * unit,
        floatPhase: rand(0, Math.PI * 2),
      });
    };

    const updateFlame = (flame: Flame, elapsed: number): boolean => {
      const age = elapsed - flame.born;
      if (age >= flame.life) {
        flame.el.remove();
        return false;
      }
      if (age < 0) return true;
      const u = clamp(age / flame.flight, 0, 1);
      // Ease-out: fast launch, long visible deceleration into the resting cluster.
      const p = 1 - Math.pow(1 - u, 3);
      const inv = 1 - p;
      let x = inv * inv * flame.startX + 2 * inv * p * flame.ctrlX + p * p * flame.stopX;
      let y = inv * inv * flame.startY + 2 * inv * p * flame.ctrlY + p * p * flame.stopY;
      if (u >= 1) {
        const lingerAge = age - flame.flight;
        x += Math.sin(lingerAge * 2.6 + flame.floatPhase) * flame.floatAmp;
        y += Math.cos(lingerAge * 2.1 + flame.floatPhase * 1.7) * flame.floatAmp * 0.75 - lingerAge * 5 * unit;
      }
      const lifeFrac = clamp(age / flame.life, 0, 1);
      const fadeIn = clamp(age / 0.05, 0, 1);
      const fadeOut = 1 - Math.pow(lifeFrac, 1.25);
      const opacity = fadeIn * fadeOut * (0.94 + 0.06 * Math.sin(age * 19 + flame.floatPhase));
      const pop = 0.6 + 0.42 * (1 - Math.pow(1 - clamp(age / 0.24, 0, 1), 2));
      const shrink = 1 - 0.2 * smoothstep(0.55, 1, lifeFrac);
      const scale = pop * shrink * (1 + 0.03 * Math.sin(age * 14 + flame.floatPhase));
      const rot = flame.rot0 + (flame.rot1 - flame.rot0) * p + Math.sin(age * 2.4 + flame.floatPhase) * 2.5;
      flame.el.style.transform =
        `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) ` +
        `rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      flame.el.style.opacity = opacity.toFixed(3);
      return true;
    };

    let spawnAcc = spacing;
    const startTs = performance.now();
    addTask(
      startTs,
      (elapsed, dt) => {
        if (elapsed >= total) return false;
        const fade = elapsed > total - fadeTail ? clamp((total - elapsed) / fadeTail, 0, 1) : 1;
        layer.style.opacity = fade.toFixed(3);
        const sway = pose.deg + Math.sin(elapsed * 19) * 2.4;
        const pulse = 1 + 0.035 * Math.sin(elapsed * 23);
        candle.style.transform =
          `translate(-50%, -50%) rotate(${sway.toFixed(2)}deg) scale(${((0.94 + 0.12 * charge) * pulse).toFixed(3)})`;
        const flarePulse = 0.86 + 0.12 * Math.sin(elapsed * 31) + 0.09 * Math.sin(elapsed * 47 + 1.1);
        wickFlare.style.transform = `translate(-50%, -50%) scale(${flarePulse.toFixed(3)})`;
        wickFlare.style.opacity = (0.5 + 0.14 * Math.sin(elapsed * 37)).toFixed(3);
        spawnAcc += dt;
        while (spawnAcc >= spacing) {
          spawnAcc -= spacing;
          if (elapsed <= total - 0.1) {
            spawnFlame(elapsed);
            if (Math.random() < 0.18 + 0.22 * charge) spawnFlame(elapsed + 0.02);
          }
        }
        for (let i = flames.length - 1; i >= 0; i -= 1) {
          if (!updateFlame(flames[i], elapsed)) flames.splice(i, 1);
        }
        return true;
      },
      () => {
        for (const flame of flames) flame.el.remove();
        flames.length = 0;
        layer.remove();
      },
    );
  }

  /* ---------- Squeal: traveling fan of warm pink/gold sound-wave arcs ---------- */

  function runSqueal(payload: EffectsExecutePayload): void {
    const layer = createLayer('squeal');
    const unit = clamp(payload.unit, 0.7, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    const total = clamp(payload.durationMs, 300, 8000) / 1000;
    const fadeTail = Math.min(0.18, total * 0.28);
    const from = mouthStart(payload);
    const dir = aimDirection(from, payload);
    const angleDeg = (Math.atan2(dir.y, dir.x) * 180) / Math.PI;
    const exit = rayExit(from, dir, payload.width, payload.height);
    // QoP Sonic Wave: blast all the way to the screen edge in the aimed direction, regardless of target distance.
    const reach = Math.max(exit * 1.08 + 70, 720 * unit * (0.94 + 0.12 * charge));

    const svg = svgNode('svg', {
      class: 'lp-squeal-svg',
      width: payload.width,
      height: payload.height,
      viewBox: `0 0 ${payload.width} ${payload.height}`,
    });
    const uid = ++effectSeq;
    const defs = svgNode('defs', {});
    const coneGrad = svgNode('linearGradient', {
      id: `lp-squeal-cone-${uid}`,
      gradientUnits: 'userSpaceOnUse',
      x1: 0,
      y1: 0,
      x2: reach.toFixed(1),
      y2: 0,
    });
    coneGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#fff0b8', 'stop-opacity': 0.56 }),
      svgNode('stop', { offset: '35%', 'stop-color': '#ffadcf', 'stop-opacity': 0.34 }),
      svgNode('stop', { offset: '100%', 'stop-color': '#ff8fb8', 'stop-opacity': 0 }),
    );
    defs.append(coneGrad);
    const g = svgNode('g', {
      transform: `translate(${from.x.toFixed(2)} ${from.y.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
    });
    svg.append(defs, g);
    layer.append(svg);

    const coneHalf = 0.14 + 0.04 * charge;
    const coneTan = Math.tan(coneHalf);
    const coneRadius = reach;
    // Donut-sector beam whose virtual apex sits behind the snout, so the mouth end starts noticeably wider
    // while the circular cut-out (around the mouth) still removes any sharp cone tip.
    const baseOffset = 140 * unit;
    const innerRadius = Math.min(reach * 0.45, 58 * unit);
    const outerHalfWidth = (coneRadius + baseOffset) * coneTan;
    const t2 = coneTan * coneTan;
    const qa = 1 + t2;
    const qb = 2 * t2 * baseOffset;
    const qc = t2 * baseOffset * baseOffset - innerRadius * innerRadius;
    const innerX = clamp((-qb + Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc))) / (2 * qa), 0, coneRadius);
    const innerY = (innerX + baseOffset) * coneTan;
    const outerArcRadius = Math.hypot(coneRadius, outerHalfWidth);
    const cone = svgNode('path', {
      class: 'lp-squeal-cone',
      fill: `url(#lp-squeal-cone-${uid})`,
      d:
        `M ${coneRadius.toFixed(1)} ${(-outerHalfWidth).toFixed(1)} ` +
        `L ${innerX.toFixed(1)} ${(-innerY).toFixed(1)} ` +
        `A ${innerRadius.toFixed(1)} ${innerRadius.toFixed(1)} 0 0 1 ${innerX.toFixed(1)} ${innerY.toFixed(1)} ` +
        `L ${coneRadius.toFixed(1)} ${outerHalfWidth.toFixed(1)} ` +
        `A ${outerArcRadius.toFixed(1)} ${outerArcRadius.toFixed(1)} 0 0 0 ${coneRadius.toFixed(1)} ${(-outerHalfWidth).toFixed(1)} Z`,
    });
    g.append(cone);

    interface Wave {
      group: SVGGElement;
      born: number;
      life: number;
      under: SVGEllipseElement;
      main: SVGEllipseElement;
      hi: SVGEllipseElement;
    }
    const waves: Wave[] = [];
    const underWidth = (10 + 4 * charge) * unit;
    const mainWidth = underWidth * 0.58;
    const hiWidth = mainWidth * 0.44;
    // QoP Sonic Wave: flattened elliptical rings (perspective tilt) travelling down the beam.
    const spawnWave = (at: number): void => {
      const group = svgNode('g', { class: 'lp-squeal-wave', opacity: 0 });
      const under = svgNode('ellipse', { class: 'lp-squeal-wave-under', cx: 0, cy: 0, rx: 0, ry: 0, 'stroke-width': underWidth.toFixed(2) });
      const main = svgNode('ellipse', { class: 'lp-squeal-wave-main', cx: 0, cy: 0, rx: 0, ry: 0, 'stroke-width': mainWidth.toFixed(2) });
      const hi = svgNode('ellipse', { class: 'lp-squeal-wave-hi', cx: 0, cy: 0, rx: 0, ry: 0, 'stroke-width': hiWidth.toFixed(2) });
      group.append(under, main, hi);
      g.append(group);
      waves.push({ group, born: at, life: 1.02, under, main, hi });
    };
    const spawnPuff = (): void => {
      const el = document.createElement('div');
      el.className = 'lp-squeal-puff';
      const size = (44 + 22 * charge) * unit;
      el.style.width = `${size.toFixed(1)}px`;
      el.style.height = `${size.toFixed(1)}px`;
      el.style.left = `${from.x.toFixed(1)}px`;
      el.style.top = `${from.y.toFixed(1)}px`;
      layer.appendChild(el);
      waitAnim(
        el,
        [
          { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0.85 },
          {
            transform:
              `translate(calc(-50% + ${(dir.x * 16 * unit).toFixed(1)}px), calc(-50% + ${(dir.y * 16 * unit).toFixed(1)}px)) ` +
              'scale(1.7)',
            opacity: 0,
          },
        ],
        { duration: 300, easing: 'ease-out', fill: 'forwards' },
      );
    };

    // Emission accelerates over the cast (sparser at the mouth, dense near the far end).
    const spacingStart = 0.23;
    const spacingEnd = 0.06;
    let nextSpawn = 0;
    let doneSpawning = false;
    const startTs = performance.now();
    addTask(
      startTs,
      (elapsed) => {
        if (elapsed >= total) return false;
        const fade = elapsed > total - fadeTail ? clamp((total - elapsed) / fadeTail, 0, 1) : 1;
        layer.style.opacity = fade.toFixed(3);
        cone.setAttribute('opacity', (0.55 + 0.12 * Math.sin(elapsed * 13) + 0.08 * charge).toFixed(3));
        while (!doneSpawning && elapsed >= nextSpawn) {
          if (nextSpawn > total - 0.12) {
            doneSpawning = true;
            break;
          }
          spawnWave(nextSpawn);
          spawnPuff();
          const k = clamp(nextSpawn / Math.max(0.001, total), 0, 1);
          nextSpawn += spacingStart + (spacingEnd - spacingStart) * k;
        }
        for (let i = waves.length - 1; i >= 0; i -= 1) {
          const wave = waves[i];
          const p = (elapsed - wave.born) / wave.life;
          if (p >= 1) {
            wave.group.remove();
            waves.splice(i, 1);
            continue;
          }
          if (p < 0) continue;
          // Fast launch, then strong deceleration so rings pile up densely near the far end.
          const center = reach * (0.03 + 0.86 * (1 - Math.pow(1 - p, 2.8)));
          // Vertical radius matches the cone's half-width; horizontal radius is squashed to read as a 3D hoop.
          const ry = Math.max(10 * unit, (center + baseOffset) * coneTan);
          const rx = Math.max(5 * unit, ry * 0.48);
          const widthScale = 0.74 + 0.42 * p;
          wave.under.setAttribute('cx', center.toFixed(1));
          wave.under.setAttribute('rx', rx.toFixed(1));
          wave.under.setAttribute('ry', ry.toFixed(1));
          wave.under.setAttribute('stroke-width', (underWidth * widthScale).toFixed(2));
          wave.main.setAttribute('cx', center.toFixed(1));
          wave.main.setAttribute('rx', rx.toFixed(1));
          wave.main.setAttribute('ry', ry.toFixed(1));
          wave.main.setAttribute('stroke-width', (mainWidth * widthScale).toFixed(2));
          wave.hi.setAttribute('cx', center.toFixed(1));
          wave.hi.setAttribute('rx', rx.toFixed(1));
          wave.hi.setAttribute('ry', ry.toFixed(1));
          wave.hi.setAttribute('stroke-width', (hiWidth * widthScale).toFixed(2));
          const opacity = Math.min(1, p / 0.1) * Math.pow(1 - p, 0.55);
          wave.group.setAttribute('opacity', opacity.toFixed(3));
        }
        return true;
      },
      () => {
        for (const wave of waves) wave.group.remove();
        waves.length = 0;
        layer.remove();
      },
    );
  }

  /* ---------- Railgun: coin toss + electric charge + electromagnetic cannon ---------- */

  function spawnStreakSparks(
    layer: HTMLElement,
    x: number,
    y: number,
    count: number,
    colors: readonly string[],
    baseAngle: number,
    spreadAngle: number,
    minDist: number,
    maxDist: number,
    minLen: number,
    maxLen: number,
    thickness: number,
    lifeMs: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const el = document.createElement('div');
      el.className = 'lp-railgun-streak';
      const angle = baseAngle + rand(-spreadAngle * 0.5, spreadAngle * 0.5);
      const dist = rand(minDist, maxDist);
      const len = rand(minLen, maxLen);
      const thick = thickness * rand(0.75, 1.35);
      const color = colors[Math.floor(Math.random() * colors.length)];
      el.style.width = `${len.toFixed(1)}px`;
      el.style.height = `${thick.toFixed(1)}px`;
      el.style.left = `${x.toFixed(1)}px`;
      el.style.top = `${y.toFixed(1)}px`;
      el.style.background = `linear-gradient(90deg, rgba(255,255,255,0) 0%, ${color} 55%, #ffffff 100%)`;
      el.style.boxShadow = `0 0 6px ${color}`;
      layer.appendChild(el);
      const deg = (angle * 180) / Math.PI;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const life = lifeMs * rand(0.72, 1.18);
      waitAnim(
        el,
        [
          {
            transform: `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg) scaleX(0.55)`,
            opacity: 1,
          },
          {
            transform: `translate(calc(-50% + ${(dx * 0.45).toFixed(1)}px), calc(-50% + ${(dy * 0.45).toFixed(1)}px)) rotate(${deg.toFixed(1)}deg) scaleX(1.15)`,
            opacity: 0.95,
            offset: 0.25,
          },
          {
            transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) rotate(${deg.toFixed(1)}deg) scaleX(0.28)`,
            opacity: 0,
          },
        ],
        { duration: life, easing: 'cubic-bezier(0.1, 0.78, 0.24, 1)', fill: 'forwards' },
      );
    }
  }

  function spawnInwardSpark(
    layer: HTMLElement,
    cx: number,
    cy: number,
    radius: number,
    color: string,
    lifeMs: number,
  ): void {
    const angle = rand(0, Math.PI * 2);
    const sx = cx + Math.cos(angle) * radius;
    const sy = cy + Math.sin(angle) * radius;
    const deg = ((angle + Math.PI) * 180) / Math.PI;
    const el = document.createElement('div');
    el.className = 'lp-railgun-streak';
    el.style.width = `${rand(10, 20).toFixed(1)}px`;
    el.style.height = `${rand(1.8, 3.0).toFixed(1)}px`;
    el.style.left = `${sx.toFixed(1)}px`;
    el.style.top = `${sy.toFixed(1)}px`;
    el.style.background = `linear-gradient(90deg, rgba(255,255,255,0) 0%, ${color} 60%, #ffffff 100%)`;
    el.style.boxShadow = `0 0 6px ${color}`;
    layer.appendChild(el);
    waitAnim(
      el,
      [
        { transform: `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg) scaleX(0.6)`, opacity: 0 },
        {
          transform: `translate(calc(-50% + ${((cx - sx) * 0.35).toFixed(1)}px), calc(-50% + ${((cy - sy) * 0.35).toFixed(1)}px)) rotate(${deg.toFixed(1)}deg) scaleX(1.2)`,
          opacity: 1,
          offset: 0.3,
        },
        {
          transform: `translate(calc(-50% + ${(cx - sx).toFixed(1)}px), calc(-50% + ${(cy - sy).toFixed(1)}px)) rotate(${deg.toFixed(1)}deg) scaleX(0.25)`,
          opacity: 0.2,
        },
      ],
      { duration: lifeMs, easing: 'cubic-bezier(0.32, 0, 0.7, 0.4)', fill: 'forwards' },
    );
  }

  /** Tapered plasma path along local +X with smooth rounded muzzle/tip envelopes. */
  function taperedBeamPath(len: number, rStart: number, rEnd: number, pinchX: number): string {
    const px = Math.min(len * 0.22, pinchX);
    const tip = Math.max(px + 2, len);
    return (
      `M 0 0 ` +
      `C ${(px * 0.18).toFixed(1)} ${(-rStart * 0.85).toFixed(1)} ${(px * 0.6).toFixed(1)} ${(-rStart).toFixed(1)} ${px.toFixed(1)} ${(-rStart).toFixed(1)} ` +
      `L ${tip.toFixed(1)} ${(-rEnd * 0.78).toFixed(1)} ` +
      `Q ${(tip + rEnd * 0.65).toFixed(1)} 0 ${tip.toFixed(1)} ${(rEnd * 0.78).toFixed(1)} ` +
      `L ${px.toFixed(1)} ${rStart.toFixed(1)} ` +
      `C ${(px * 0.6).toFixed(1)} ${rStart.toFixed(1)} ${(px * 0.18).toFixed(1)} ${(rStart * 0.85).toFixed(1)} 0 0 Z`
    );
  }

  function runRailgun(payload: EffectsExecutePayload): void {
    const layer = createLayer('railgun');
    const unit = clamp(payload.unit, 0.55, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    const totalMs = clamp(payload.durationMs, 900, 6000);
    const coinMs = railgunCoinMs(totalMs);
    const total = totalMs / 1000;
    const coinSec = coinMs / 1000;
    const uid = ++effectSeq;
    const launch = railgunLaunchPoint(payload);
    const rawTarget = {
      x: clamp(payload.target.x, 0, payload.width),
      y: clamp(payload.target.y, 0, payload.height),
    };
    let dir = { x: rawTarget.x - launch.x, y: rawTarget.y - launch.y };
    const rawDist = Math.hypot(dir.x, dir.y);
    let beamLen: number;
    let hit: Point;
    if (!Number.isFinite(rawDist) || rawDist < 28) {
      dir = { x: payload.facing === 'left' ? -1 : 1, y: 0 };
      beamLen = Math.max(260, rayExit(launch, dir, payload.width, payload.height));
      hit = { x: launch.x + dir.x * beamLen, y: launch.y + dir.y * beamLen };
    } else {
      dir = { x: dir.x / rawDist, y: dir.y / rawDist };
      beamLen = rawDist;
      hit = rawTarget;
    }
    const angleRad = Math.atan2(dir.y, dir.x);
    const angleDeg = (angleRad * 180) / Math.PI;
    const coinSize = clamp(24 * unit, 16, 34);
    const widthScale = 0.9 + 0.36 * charge;

    // Lead-in SVG (world coords): golden coin toss ribbon + compressing charge ring + radial sparks.
    const chargeSvg = svgNode('svg', {
      class: 'lp-railgun-charge-svg',
      width: payload.width,
      height: payload.height,
      viewBox: `0 0 ${payload.width} ${payload.height}`,
    });

    const tossTrailGlow = svgNode('polyline', {
      class: 'lp-railgun-toss-trail-glow',
      'stroke-width': (8.5 * unit).toFixed(1),
      opacity: 0,
    });
    const tossTrail = svgNode('polyline', {
      class: 'lp-railgun-toss-trail',
      'stroke-width': (3.2 * unit).toFixed(1),
      opacity: 0,
    });
    const chargeRingOuter = svgNode('circle', {
      class: 'lp-railgun-charge-ring',
      cx: launch.x.toFixed(1),
      cy: launch.y.toFixed(1),
      r: (42 * unit).toFixed(1),
      opacity: 0,
    });
    const chargeRingInner = svgNode('circle', {
      class: 'lp-railgun-charge-ring-inner',
      cx: launch.x.toFixed(1),
      cy: launch.y.toFixed(1),
      r: (26 * unit).toFixed(1),
      opacity: 0,
    });
    const chargeArcsGroup = svgNode('g', { class: 'lp-railgun-charge-arcs' });
    const chargeArcEls: { halo: SVGPolylineElement; core: SVGPolylineElement }[] = [];
    for (let i = 0; i < 4; i += 1) {
      const halo = svgNode('polyline', {
        class: 'lp-railgun-arc-sheath',
        'stroke-width': (3.6 * unit).toFixed(1),
      });
      const core = svgNode('polyline', {
        class: 'lp-railgun-arc',
        'stroke-width': (1.6 * unit).toFixed(1),
      });
      chargeArcsGroup.append(halo, core);
      chargeArcEls.push({ halo, core });
    }
    chargeSvg.append(tossTrailGlow, tossTrail, chargeRingOuter, chargeRingInner, chargeArcsGroup);
    layer.appendChild(chargeSvg);

    const halo = document.createElement('div');
    halo.className = 'lp-railgun-halo';
    layer.appendChild(halo);

    const chargeGlint = document.createElement('div');
    chargeGlint.className = 'lp-railgun-charge-glint';
    chargeGlint.style.left = `${launch.x.toFixed(1)}px`;
    chargeGlint.style.top = `${launch.y.toFixed(1)}px`;
    layer.appendChild(chargeGlint);

    const coin = document.createElement('div');
    coin.className = 'lp-railgun-coin';
    coin.style.width = `${coinSize.toFixed(1)}px`;
    coin.style.height = `${coinSize.toFixed(1)}px`;
    coin.style.opacity = '0';
    layer.appendChild(coin);

    // Subtle coin-flick ping ring at t=0.
    {
      const ping = document.createElement('div');
      ping.className = 'lp-railgun-coin-ping';
      ping.style.left = `${launch.x.toFixed(1)}px`;
      ping.style.top = `${launch.y.toFixed(1)}px`;
      ping.style.width = ping.style.height = `${(44 * unit).toFixed(1)}px`;
      layer.appendChild(ping);
      waitAnim(
        ping,
        [
          { transform: 'translate(-50%, -50%) scale(0.32)', opacity: 0.95 },
          { transform: 'translate(-50%, -50%) scale(1.7)', opacity: 0 },
        ],
        { duration: 280, easing: 'cubic-bezier(0.14, 0.8, 0.28, 1)', fill: 'forwards' },
      );
    }

    // Main beam SVG in local rotated coordinates: (0,0) = muzzle, (beamLen,0) = impact.
    const svg = svgNode('svg', {
      class: 'lp-railgun-svg',
      width: payload.width,
      height: payload.height,
      viewBox: `0 0 ${payload.width} ${payload.height}`,
    });
    const defs = svgNode('defs', {});
    const beamClipId = `lp-rg-clip-${uid}`;
    const clip = svgNode('clipPath', { id: beamClipId });
    const clipRect = svgNode('rect', {
      x: (-12 * unit).toFixed(1),
      y: (-220 * unit).toFixed(1),
      width: '0',
      height: (440 * unit).toFixed(1),
    });
    clip.appendChild(clipRect);

    const glowGrad = svgNode('linearGradient', {
      id: `lp-rg-glow-${uid}`,
      gradientUnits: 'objectBoundingBox',
      x1: '0',
      y1: '0',
      x2: '0',
      y2: '1',
    });
    glowGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#1888ff', 'stop-opacity': 0 }),
      svgNode('stop', { offset: '26%', 'stop-color': '#1478ff', 'stop-opacity': 0.24 }),
      svgNode('stop', { offset: '50%', 'stop-color': '#56dcff', 'stop-opacity': 0.56 }),
      svgNode('stop', { offset: '74%', 'stop-color': '#1478ff', 'stop-opacity': 0.24 }),
      svgNode('stop', { offset: '100%', 'stop-color': '#1888ff', 'stop-opacity': 0 }),
    );

    const sheathGrad = svgNode('linearGradient', {
      id: `lp-rg-sheath-${uid}`,
      gradientUnits: 'objectBoundingBox',
      x1: '0',
      y1: '0',
      x2: '0',
      y2: '1',
    });
    sheathGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#1062e8', 'stop-opacity': 0 }),
      svgNode('stop', { offset: '22%', 'stop-color': '#1b82ff', 'stop-opacity': 0.72 }),
      svgNode('stop', { offset: '50%', 'stop-color': '#6ae8ff', 'stop-opacity': 0.96 }),
      svgNode('stop', { offset: '78%', 'stop-color': '#1b82ff', 'stop-opacity': 0.72 }),
      svgNode('stop', { offset: '100%', 'stop-color': '#1062e8', 'stop-opacity': 0 }),
    );

    const innerGrad = svgNode('linearGradient', {
      id: `lp-rg-inner-${uid}`,
      gradientUnits: 'userSpaceOnUse',
      x1: 0,
      y1: 0,
      x2: beamLen.toFixed(1),
      y2: 0,
    });
    innerGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#fff4b8' }),
      svgNode('stop', { offset: '18%', 'stop-color': '#86f2ff' }),
      svgNode('stop', { offset: '86%', 'stop-color': '#a8f8ff' }),
      svgNode('stop', { offset: '100%', 'stop-color': '#ffffff' }),
    );

    defs.append(clip, glowGrad, sheathGrad, innerGrad);

    const localGroup = svgNode('g', {
      transform: `translate(${launch.x.toFixed(2)} ${launch.y.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
    });

    const beamClipGroup = svgNode('g', { 'clip-path': `url(#${beamClipId})` });
    const beamBody = svgNode('g', { class: 'lp-railgun-body' });

    const pinchX = 24 * unit;
    const outerGlow = svgNode('path', {
      d: taperedBeamPath(beamLen, 42 * widthScale * unit, 32 * widthScale * unit, pinchX * 1.45),
      fill: `url(#lp-rg-glow-${uid})`,
    });
    const cobaltSheath = svgNode('path', {
      d: taperedBeamPath(beamLen, 21 * widthScale * unit, 15.5 * widthScale * unit, pinchX),
      fill: `url(#lp-rg-sheath-${uid})`,
    });
    const cyanInner = svgNode('path', {
      d: taperedBeamPath(beamLen, 10.6 * widthScale * unit, 7.6 * widthScale * unit, pinchX * 0.78),
      fill: `url(#lp-rg-inner-${uid})`,
    });
    const whiteCore = svgNode('path', {
      d: taperedBeamPath(beamLen, 6.0 * widthScale * unit, 4.3 * widthScale * unit, pinchX * 0.65),
      fill: '#ffffff',
    });

    // Twin subtle incandescent amber-gold electromagnetic guide edges hugging the beam.
    const railEdgeOff = 13.5 * widthScale * unit;
    const railEdges = [-1, 1].map((sign) =>
      svgNode('line', {
        x1: (6 * unit).toFixed(1),
        y1: (railEdgeOff * sign).toFixed(1),
        x2: Math.max(10 * unit, beamLen - 8 * unit).toFixed(1),
        y2: (railEdgeOff * 0.74 * sign).toFixed(1),
        class: 'lp-railgun-gold-edge',
        'stroke-width': ((1.4 + 0.4 * charge) * unit).toFixed(1),
      }),
    );
    beamBody.append(outerGlow, cobaltSheath, ...railEdges, cyanInner, whiteCore);

    // Smooth double-helix plasma ribbons (cyan + warm amber-gold) wrapping around the shaft.
    const helixGroup = svgNode('g', { class: 'lp-railgun-helix' });
    const helixDefs = [
      { cls: 'lp-railgun-helix-gold-halo', coreCls: 'lp-railgun-helix-gold', phase: 0, w: 2.2 },
      { cls: 'lp-railgun-helix-cyan-halo', coreCls: 'lp-railgun-helix-cyan', phase: Math.PI, w: 2.4 },
    ];
    const helixPaths = helixDefs.map((def) => {
      const haloPath = svgNode('path', {
        class: def.cls,
        'stroke-width': (def.w * 2.6 * unit).toFixed(1),
      });
      const corePath = svgNode('path', {
        class: def.coreCls,
        'stroke-width': (def.w * unit).toFixed(1),
      });
      helixGroup.append(haloPath, corePath);
      return { haloPath, corePath, phase: def.phase };
    });

    // Crisp organic branching electric arcs (soft azure sheath + white core, NO dark wireframe!).
    const arcsGroup = svgNode('g', { class: 'lp-railgun-arcs' });
    const arcCount = Math.round(3 + 2 * charge);
    const arcPairs: { sheath: SVGPolylineElement; main: SVGPolylineElement; twig: SVGPolylineElement }[] = [];
    for (let i = 0; i < arcCount; i += 1) {
      const sheath = svgNode('polyline', {
        class: 'lp-railgun-arc-sheath',
        'stroke-width': (4.2 * unit).toFixed(1),
      });
      const main = svgNode('polyline', {
        class: 'lp-railgun-arc',
        'stroke-width': (1.7 * unit).toFixed(1),
      });
      const twig = svgNode('polyline', {
        class: 'lp-railgun-arc-twig',
        'stroke-width': (1.15 * unit).toFixed(1),
      });
      arcsGroup.append(sheath, main, twig);
      arcPairs.push({ sheath, main, twig });
    }

    beamClipGroup.append(beamBody, helixGroup, arcsGroup);

    // Perspective Mach / shockwave ellipses slicing perpendicular across the beam axis.
    const machGroup = svgNode('g', { class: 'lp-railgun-mach' });
    const machCount = clamp(Math.round(beamLen / (82 * unit)), 3, 7);
    interface MachRing {
      baseX: number;
      triggerAt: number;
      isMuzzle: boolean;
      maxRy: number;
      outer: SVGEllipseElement;
      inner: SVGEllipseElement;
    }
    const machRings: MachRing[] = [];
    for (let i = 0; i < machCount; i += 1) {
      const frac = machCount === 1 ? 0.12 : 0.05 + (i / (machCount - 1)) * 0.84;
      const isMuzzle = i === 0;
      const outer = svgNode('ellipse', {
        class: isMuzzle ? 'lp-railgun-mach-halo lp-railgun-mach-gold' : 'lp-railgun-mach-halo',
        cx: 0,
        cy: 0,
        rx: 0,
        ry: 0,
        'stroke-width': ((isMuzzle ? 6.5 : 5.2) * unit).toFixed(1),
        opacity: 0,
      });
      const inner = svgNode('ellipse', {
        class: isMuzzle ? 'lp-railgun-mach-rim lp-railgun-mach-gold-rim' : 'lp-railgun-mach-rim',
        cx: 0,
        cy: 0,
        rx: 0,
        ry: 0,
        'stroke-width': ((isMuzzle ? 2.6 : 2.1) * unit).toFixed(1),
        opacity: 0,
      });
      machGroup.append(outer, inner);
      machRings.push({
        baseX: beamLen * frac,
        triggerAt: frac * 0.068,
        isMuzzle,
        maxRy: (isMuzzle ? 58 : 42 + (1 - frac) * 16 + 10 * charge) * unit,
        outer,
        inner,
      });
    }

    // Blazing molten coin projectile comet racing slightly ahead of the beam tip.
    const comet = svgNode('path', {
      class: 'lp-railgun-comet',
      opacity: 0,
    });

    localGroup.append(beamClipGroup, machGroup, comet);
    svg.append(defs, localGroup);
    layer.appendChild(svg);

    // Sustained compact muzzle glow (stays alive during beam instead of dying early).
    const muzzleSustained = document.createElement('div');
    muzzleSustained.className = 'lp-railgun-muzzle-core';
    muzzleSustained.style.left = `${launch.x.toFixed(1)}px`;
    muzzleSustained.style.top = `${launch.y.toFixed(1)}px`;
    muzzleSustained.style.width = muzzleSustained.style.height = `${((126 + 34 * charge) * unit).toFixed(1)}px`;
    muzzleSustained.style.opacity = '0';
    layer.appendChild(muzzleSustained);

    // Persistent impact core (created on ignition).
    let impactCore: HTMLDivElement | null = null;
    let impactStar: HTMLDivElement | null = null;
    let muzzleStar: HTMLDivElement | null = null;

    const refreshChargeArcs = (radius: number): void => {
      for (let i = 0; i < chargeArcEls.length; i += 1) {
        const baseAngle = rand(0, Math.PI * 2);
        const pts: string[] = [];
        const steps = 4;
        for (let s = 0; s <= steps; s += 1) {
          const u = s / steps;
          const r = radius * u + (s > 0 && s < steps ? rand(-5, 5) * unit : 0);
          const a = baseAngle + (s > 0 && s < steps ? rand(-0.28, 0.28) : 0);
          pts.push(`${(launch.x + Math.cos(a) * r).toFixed(1)},${(launch.y + Math.sin(a) * r).toFixed(1)}`);
        }
        const points = pts.join(' ');
        chargeArcEls[i].halo.setAttribute('points', points);
        chargeArcEls[i].core.setAttribute('points', points);
      }
    };

    const refreshHelix = (elapsed: number): void => {
      const steps = Math.max(48, Math.min(96, Math.round(beamLen / (8 * unit))));
      const turns = clamp(beamLen / (165 * unit), 1.4, 4.4);
      const ampBase = (13.5 + 6.5 * charge) * unit;
      for (const h of helixPaths) {
        let d = '';
        let prevX = 0;
        let prevY = 0;
        for (let s = 0; s <= steps; s += 1) {
          const u = s / steps;
          const env = Math.pow(Math.sin(u * Math.PI), 0.55);
          const x = beamLen * u;
          const y = Math.sin(u * turns * Math.PI * 2 - elapsed * 22 + h.phase) * ampBase * env;
          if (s === 0) {
            d += `M ${x.toFixed(1)} ${y.toFixed(1)} `;
          } else {
            const mx = (prevX + x) * 0.5;
            const my = (prevY + y) * 0.5;
            d += `Q ${prevX.toFixed(1)} ${prevY.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)} `;
          }
          prevX = x;
          prevY = y;
        }
        d += `L ${prevX.toFixed(1)} ${prevY.toFixed(1)}`;
        h.haloPath.setAttribute('d', d);
        h.corePath.setAttribute('d', d);
      }
    };

    const refreshArcs = (elapsed: number): void => {
      const segments = Math.max(14, Math.min(26, Math.round(beamLen / (24 * unit))));
      const spread = (14 + 16 * charge) * unit;
      for (let i = 0; i < arcPairs.length; i += 1) {
        const pts: string[] = [];
        const basePhase = i * 2.17;
        const sideBias = i % 2 === 0 ? 1 : -1;
        let twigOrigin: Point | null = null;
        let twigDir = sideBias;
        const twigAt = 2 + Math.floor(Math.random() * Math.max(1, segments - 4));
        for (let s = 0; s <= segments; s += 1) {
          const u = s / segments;
          const envelope = Math.sin(u * Math.PI);
          const wave =
            Math.sin(u * 11 + elapsed * 31 + basePhase) * 0.42 +
            rand(-0.58, 0.58) * (0.65 + 0.35 * Math.abs(Math.sin(u * 7 + basePhase)));
          const offset = (wave + sideBias * 0.14) * spread * (0.38 + 0.62 * envelope);
          const along = beamLen * u;
          pts.push(`${along.toFixed(1)},${offset.toFixed(1)}`);
          if (s === twigAt) {
            twigOrigin = { x: along, y: offset };
            twigDir = offset >= 0 ? 1 : -1;
          }
        }
        const points = pts.join(' ');
        arcPairs[i].sheath.setAttribute('points', points);
        arcPairs[i].main.setAttribute('points', points);
        if (twigOrigin && i < 2) {
          const tLen = rand(14, 28) * unit;
          const midX = twigOrigin.x + tLen * 0.52;
          const midY = twigOrigin.y + twigDir * rand(6, 13) * unit;
          const endX = midX + tLen * 0.56;
          const endY = midY + twigDir * rand(5, 12) * unit;
          arcPairs[i].twig.setAttribute(
            'points',
            `${twigOrigin.x.toFixed(1)},${twigOrigin.y.toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`,
          );
          arcPairs[i].twig.setAttribute('opacity', '0.88');
        } else {
          arcPairs[i].twig.setAttribute('opacity', '0');
        }
      }
    };

    const trailHistory: Point[] = [];
    let blastStarted = false;
    let nextArcAt = 0;
    let nextChargeArcAt = 0;
    let sparkAcc = 0;
    let afterBurn1 = false;
    let afterBurn2 = false;
    const coinTossFraction = 0.62;
    const blastWindow = Math.max(0.4, total - coinSec);

    const startBlast = (): void => {
      blastStarted = true;
      chargeSvg.style.opacity = '0';
      chargeGlint.style.opacity = '0';
      svg.style.opacity = '1';
      refreshHelix(coinSec);
      refreshArcs(coinSec);

      // Brief, tight atmospheric flash (not a giant muddy teal wash).
      const flash = document.createElement('div');
      flash.className = 'lp-railgun-flash';
      flash.style.background =
        `radial-gradient(circle at ${launch.x.toFixed(1)}px ${launch.y.toFixed(1)}px, ` +
        'rgba(255,253,240,0.72) 0%, rgba(120,224,255,0.34) 14%, ' +
        'rgba(32,126,255,0.12) 30%, rgba(32,110,255,0) 52%)';
      layer.appendChild(flash);
      waitAnim(flash, [{ opacity: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 0 }], {
        duration: 185,
        easing: 'ease-out',
        fill: 'forwards',
      });

      // Sharp 4-point anisotropic muzzle starburst flare aligned with the beam.
      muzzleStar = document.createElement('div');
      muzzleStar.className = 'lp-railgun-star lp-railgun-star-muzzle';
      muzzleStar.style.left = `${launch.x.toFixed(1)}px`;
      muzzleStar.style.top = `${launch.y.toFixed(1)}px`;
      muzzleStar.style.width = `${((128 + 38 * charge) * unit).toFixed(1)}px`;
      muzzleStar.style.height = `${((128 + 38 * charge) * unit).toFixed(1)}px`;
      layer.appendChild(muzzleStar);
      waitAnim(
        muzzleStar,
        [
          {
            transform: `translate(-50%, -50%) rotate(${angleDeg.toFixed(1)}deg) scale(0.3)`,
            opacity: 1,
          },
          {
            transform: `translate(-50%, -50%) rotate(${angleDeg.toFixed(1)}deg) scale(1.22)`,
            opacity: 0.95,
            offset: 0.18,
          },
          {
            transform: `translate(-50%, -50%) rotate(${angleDeg.toFixed(1)}deg) scale(0.7)`,
            opacity: 0,
          },
        ],
        { duration: 360, easing: 'cubic-bezier(0.14, 0.8, 0.24, 1)', fill: 'forwards' },
      );

      // Sharp 4-point starburst impact flare.
      impactStar = document.createElement('div');
      impactStar.className = 'lp-railgun-star lp-railgun-star-impact';
      impactStar.style.left = `${hit.x.toFixed(1)}px`;
      impactStar.style.top = `${hit.y.toFixed(1)}px`;
      impactStar.style.width = `${((152 + 48 * charge) * unit).toFixed(1)}px`;
      impactStar.style.height = `${((152 + 48 * charge) * unit).toFixed(1)}px`;
      layer.appendChild(impactStar);
      waitAnim(
        impactStar,
        [
          {
            transform: `translate(-50%, -50%) rotate(${(angleDeg + 45).toFixed(1)}deg) scale(0.25)`,
            opacity: 0,
          },
          {
            transform: `translate(-50%, -50%) rotate(${(angleDeg + 45).toFixed(1)}deg) scale(1.18)`,
            opacity: 1,
            offset: 0.12,
          },
          {
            transform: `translate(-50%, -50%) rotate(${(angleDeg + 45).toFixed(1)}deg) scale(0.88)`,
            opacity: 0.85,
            offset: 0.45,
          },
          {
            transform: `translate(-50%, -50%) rotate(${(angleDeg + 45).toFixed(1)}deg) scale(1.25)`,
            opacity: 0,
          },
        ],
        { duration: Math.min(820, Math.max(360, blastWindow * 700)), easing: 'ease-out', fill: 'forwards' },
      );

      // Sustained impact core.
      impactCore = document.createElement('div');
      impactCore.className = 'lp-railgun-impact-core';
      impactCore.style.left = `${hit.x.toFixed(1)}px`;
      impactCore.style.top = `${hit.y.toFixed(1)}px`;
      impactCore.style.width = impactCore.style.height = `${((160 + 48 * charge) * unit).toFixed(1)}px`;
      layer.appendChild(impactCore);

      // Impact shockwave rings (cyan + crisp white-gold accent).
      for (let i = 0; i < 3; i += 1) {
        const ring = document.createElement('div');
        ring.className = i === 0 ? 'lp-railgun-ring lp-railgun-ring-gold' : 'lp-railgun-ring';
        ring.style.left = `${hit.x.toFixed(1)}px`;
        ring.style.top = `${hit.y.toFixed(1)}px`;
        ring.style.animationDelay = `${i * 75}ms`;
        layer.appendChild(ring);
      }

      // Muzzle recoil rings (gold coin vaporization ring).
      for (let i = 0; i < 2; i += 1) {
        const ring = document.createElement('div');
        ring.className = 'lp-railgun-ring lp-railgun-ring-muzzle';
        ring.style.left = `${launch.x.toFixed(1)}px`;
        ring.style.top = `${launch.y.toFixed(1)}px`;
        ring.style.animationDelay = `${i * 65}ms`;
        layer.appendChild(ring);
      }

      // High-speed directional streak sparks radiating from muzzle + blasting past impact.
      spawnStreakSparks(
        layer,
        launch.x,
        launch.y,
        Math.round(8 + 6 * charge),
        ['#ffe082', '#ffad38', '#8af0ff'],
        angleRad,
        Math.PI * 0.9,
        46 * unit,
        150 * unit,
        16 * unit,
        36 * unit,
        2.6 * unit,
        340,
      );
      spawnStreakSparks(
        layer,
        hit.x,
        hit.y,
        Math.round(12 + 10 * charge),
        ['#ffffff', '#8af0ff', '#2e9dff', '#ffd966'],
        angleRad,
        Math.PI * 2,
        48 * unit,
        165 * unit,
        18 * unit,
        44 * unit,
        2.8 * unit,
        480,
      );
      // Forward momentum spray piercing slightly past the target for unstoppable railgun punch.
      spawnStreakSparks(
        layer,
        hit.x,
        hit.y,
        Math.round(8 + 6 * charge),
        ['#ffe27a', '#ffad38', '#bff6ff', '#ffffff'],
        angleRad,
        0.52,
        85 * unit,
        260 * unit,
        26 * unit,
        58 * unit,
        3.0 * unit,
        440,
      );
      spawnSparks(
        layer,
        hit.x,
        hit.y,
        Math.round(10 + 8 * charge),
        ['#ffffff', '#bff5ff', '#45baff', '#ffd36b'],
        32,
        155 + 75 * charge,
        2.6,
        6.5,
        580,
      );
    };

    const startTs = performance.now();
    addTask(
      startTs,
      (elapsed, dt) => {
        if (elapsed >= total) return false;
        const fadeTail = Math.min(0.28, total * 0.2);
        const fade = elapsed > total - fadeTail ? clamp((total - elapsed) / fadeTail, 0, 1) : 1;
        layer.style.opacity = fade.toFixed(3);

        if (elapsed < coinSec) {
          const u = clamp(elapsed / coinSec, 0, 1);
          const lift = (86 + 18 * charge) * unit;
          let x: number;
          let y: number;
          let spin: number;
          let tilt: number;
          let scale: number;
          if (u < coinTossFraction) {
            const p = u / coinTossFraction;
            // Snappy launch flick with slight apex hang-time.
            const arc = Math.sin(Math.PI * Math.pow(p, 0.84));
            x = launch.x + dir.x * 22 * unit * arc;
            y = launch.y - lift * arc;
            spin = p * Math.PI * 6;
            tilt = p * 720 * (dir.x >= 0 ? 1 : -1);
            scale = 1.0 - 0.08 * arc + 0.06 * p;
            trailHistory.push({ x, y });
            if (trailHistory.length > 26) trailHistory.shift();
            const trailPoints = trailHistory.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
            const trailOp = 0.9 * Math.sin(Math.PI * p * 0.92 + 0.1);
            tossTrailGlow.setAttribute('points', trailPoints);
            tossTrailGlow.setAttribute('opacity', (trailOp * 0.55).toFixed(3));
            tossTrail.setAttribute('points', trailPoints);
            tossTrail.setAttribute('opacity', trailOp.toFixed(3));
            chargeRingOuter.setAttribute('opacity', '0');
            chargeRingInner.setAttribute('opacity', '0');
            chargeGlint.style.opacity = '0';
            sparkAcc += dt;
            if (sparkAcc >= 0.048) {
              sparkAcc = 0;
              spawnSparks(
                layer,
                x,
                y,
                2,
                ['#fffbe0', '#ffd45a', '#ffae38'],
                10,
                36,
                2.2,
                5.0,
                320,
              );
            }
          } else {
            const p = clamp((u - coinTossFraction) / (1 - coinTossFraction), 0, 1);
            const jitter = (0.4 + 2.0 * Math.pow(p, 1.3)) * unit;
            x = launch.x + rand(-jitter, jitter);
            y = launch.y - 2 * unit + rand(-jitter, jitter) * 0.7;
            spin = Math.PI * 6 + p * Math.PI * 10;
            tilt = Math.sin(elapsed * 42) * (3 + 5 * p);
            scale = 1.08 + 0.12 * Math.sin(elapsed * 34) + 0.12 * p;
            const trailFade = Math.max(0, 1 - p * 3.5);
            tossTrailGlow.setAttribute('opacity', (trailFade * 0.5).toFixed(3));
            tossTrail.setAttribute('opacity', trailFade.toFixed(3));

            // Compressing electromagnetic charge rings closing tight onto the coin!
            const outerR = (54 - 36 * Math.pow(p, 0.75)) * unit;
            const innerR = (30 - 15 * p) * unit;
            chargeRingOuter.setAttribute('cx', launch.x.toFixed(1));
            chargeRingOuter.setAttribute('cy', launch.y.toFixed(1));
            chargeRingOuter.setAttribute('r', Math.max(12 * unit, outerR).toFixed(1));
            chargeRingOuter.setAttribute('opacity', (0.28 + 0.68 * p).toFixed(3));
            chargeRingInner.setAttribute('cx', launch.x.toFixed(1));
            chargeRingInner.setAttribute('cy', launch.y.toFixed(1));
            chargeRingInner.setAttribute('r', Math.max(9 * unit, innerR).toFixed(1));
            chargeRingInner.setAttribute('opacity', (0.35 + 0.65 * p).toFixed(3));

            // Crackling radial mini-bolts around the charging coin.
            if (elapsed >= nextChargeArcAt) {
              nextChargeArcAt = elapsed + 0.042;
              refreshChargeArcs(Math.max(24 * unit, outerR + 10 * unit));
            }
            chargeArcsGroup.setAttribute('opacity', (0.4 + 0.6 * p).toFixed(3));

            // Rising crisp glint flare right on the coin before ignition.
            chargeGlint.style.opacity = Math.pow(p, 0.9).toFixed(3);
            chargeGlint.style.transform =
              `translate(-50%, -50%) rotate(${(p * 110).toFixed(1)}deg) ` +
              `scale(${(0.32 + 0.95 * p).toFixed(3)})`;

            if (p > 0.15) coin.classList.add('charging');
            sparkAcc += dt;
            if (sparkAcc >= 0.036) {
              sparkAcc = 0;
              spawnInwardSpark(
                layer,
                launch.x,
                launch.y,
                (44 + 26 * (1 - p)) * unit,
                Math.random() < 0.35 ? '#ffd45a' : '#7aefff',
                Math.round(140 + 80 * (1 - p)),
              );
            }
          }
          const flip = Math.max(0.24, Math.abs(Math.cos(spin)));
          coin.style.transform =
            `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) ` +
            `rotate(${tilt.toFixed(1)}deg) scaleX(${flip.toFixed(3)}) scale(${scale.toFixed(3)})`;
          coin.style.opacity = '1';

          const haloSize = (54 + 48 * u) * unit;
          const haloStrength = smoothstep(coinTossFraction * 0.72, 1, u);
          halo.style.width = `${haloSize.toFixed(1)}px`;
          halo.style.height = `${haloSize.toFixed(1)}px`;
          halo.style.left = `${x.toFixed(1)}px`;
          halo.style.top = `${y.toFixed(1)}px`;
          halo.style.opacity = (0.18 + 0.64 * haloStrength).toFixed(3);
          halo.style.transform =
            `translate(-50%, -50%) scale(${(0.62 + 0.44 * haloStrength + 0.08 * Math.sin(elapsed * 32)).toFixed(3)})`;
          return true;
        }

        if (!blastStarted) startBlast();
        const since = elapsed - coinSec;
        const blastFrac = clamp(since / blastWindow, 0, 1);

        // Reveal clip races down the beam in ~65ms with the superheated coin comet leading it.
        const extendP = clamp(since / 0.068, 0, 1);
        const extendEase = 1 - Math.pow(1 - extendP, 3);
        clipRect.setAttribute('width', (beamLen * extendEase + 28 * unit).toFixed(1));

        if (since < 0.095) {
          const p = clamp(since / 0.095, 0, 1);
          const e = 1 - Math.pow(1 - p, 2.6);
          const cx = beamLen * e;
          const cometLen = Math.min(cx + 12 * unit, 92 * unit);
          const cw = (7.5 + 3.5 * (1 - p)) * unit;
          comet.setAttribute(
            'd',
            `M ${(cx - cometLen).toFixed(1)} 0 L ${cx.toFixed(1)} ${(-cw * 0.55).toFixed(1)} ` +
              `Q ${(cx + cw * 1.4).toFixed(1)} 0 ${cx.toFixed(1)} ${(cw * 0.55).toFixed(1)} Z`,
          );
          comet.setAttribute('opacity', (1 - Math.pow(p, 3)).toFixed(3));
          const wx = launch.x + dir.x * cx;
          const wy = launch.y + dir.y * cx;
          coin.classList.add('fired');
          coin.style.transform =
            `translate(${wx.toFixed(1)}px, ${wy.toFixed(1)}px) translate(-50%, -50%) ` +
            `rotate(${angleDeg.toFixed(1)}deg) scaleX(1.55) scaleY(${(0.75 + 0.25 * (1 - p)).toFixed(3)})`;
          coin.style.opacity = (1 - Math.pow(p, 2.4)).toFixed(3);
        } else {
          if (comet.getAttribute('opacity') !== '0') comet.setAttribute('opacity', '0');
          if (coin.style.opacity !== '0') coin.style.opacity = '0';
        }
        halo.style.opacity = '0';

        // Vertical pinch-out as the beam dissipates (looks like cooling plasma collapsing into a thread).
        const pinch = 1 - 0.88 * smoothstep(0.56, 1, blastFrac);
        const shimmer = 0.94 + 0.08 * Math.sin(elapsed * 64);
        const bodyScaleY = Math.max(0.08, pinch * shimmer);
        beamBody.setAttribute('transform', `scale(1 ${bodyScaleY.toFixed(3)})`);
        const beamOpacity =
          (0.9 + 0.1 * Math.sin(elapsed * 58)) * (1 - smoothstep(0.72, 1, blastFrac));
        svg.style.opacity = beamOpacity.toFixed(3);

        // Animate sustained muzzle & impact cores with matching pinch/fade.
        const coreOpacity = (0.86 + 0.14 * Math.sin(elapsed * 46)) * (1 - smoothstep(0.62, 1, blastFrac));
        const coreScale = (0.9 + 0.14 * Math.sin(elapsed * 38)) * (0.45 + 0.55 * (1 - smoothstep(0.68, 1, blastFrac)));
        muzzleSustained.style.opacity = coreOpacity.toFixed(3);
        muzzleSustained.style.transform = `translate(-50%, -50%) scale(${coreScale.toFixed(3)})`;
        if (impactCore) {
          impactCore.style.opacity = coreOpacity.toFixed(3);
          impactCore.style.transform = `translate(-50%, -50%) scale(${(coreScale * 1.12).toFixed(3)})`;
        }

        // Perspective Mach rings expand outward and drift slightly along the beam!
        for (const ring of machRings) {
          const localT = since - ring.triggerAt;
          if (localT <= 0) {
            ring.outer.setAttribute('opacity', '0');
            ring.inner.setAttribute('opacity', '0');
            continue;
          }
          const life = ring.isMuzzle ? 0.62 : 0.56;
          const p = clamp(localT / life, 0, 1);
          const ease = 1 - Math.pow(1 - p, 2.6);
          const ry = (12 + (ring.maxRy - 12) * ease) * (1 + 0.06 * Math.sin(p * Math.PI));
          const rx = Math.max(4 * unit, ry * (ring.isMuzzle ? 0.34 : 0.28));
          const cx = ring.baseX + (ring.isMuzzle ? 10 : 22) * unit * ease;
          const op = Math.min(1, p / 0.07) * Math.pow(1 - p, 1.15);
          ring.outer.setAttribute('cx', cx.toFixed(1));
          ring.outer.setAttribute('rx', rx.toFixed(1));
          ring.outer.setAttribute('ry', ry.toFixed(1));
          ring.outer.setAttribute('opacity', (op * 0.62).toFixed(3));
          ring.inner.setAttribute('cx', cx.toFixed(1));
          ring.inner.setAttribute('rx', rx.toFixed(1));
          ring.inner.setAttribute('ry', ry.toFixed(1));
          ring.inner.setAttribute('opacity', (op * 0.98).toFixed(3));
        }

        // Smooth helical ribbons update every frame; crackling arcs refresh at ~24Hz and fade ahead of the core.
        refreshHelix(elapsed);
        helixGroup.setAttribute('opacity', (0.9 * (1 - smoothstep(0.58, 0.96, blastFrac))).toFixed(3));
        arcsGroup.setAttribute('opacity', (1 - smoothstep(0.55, 0.9, blastFrac)).toFixed(3));
        if (elapsed >= nextArcAt) {
          nextArcAt = elapsed + 0.042;
          refreshArcs(elapsed);
        }

        // After-burn drifting embers along the beam axis as it cools.
        if (!afterBurn1 && blastFrac >= 0.32) {
          afterBurn1 = true;
          for (let i = 0; i < 6; i += 1) {
            const u = rand(0.08, 0.92);
            spawnSparks(
              layer,
              launch.x + dir.x * beamLen * u,
              launch.y + dir.y * beamLen * u,
              1,
              ['#fffbe0', '#ffd45a', '#7ceeff'],
              14,
              46,
              2,
              4.2,
              420,
            );
          }
        }
        if (!afterBurn2 && blastFrac >= 0.62) {
          afterBurn2 = true;
          for (let i = 0; i < 6; i += 1) {
            const u = rand(0.1, 0.9);
            spawnSparks(
              layer,
              launch.x + dir.x * beamLen * u,
              launch.y + dir.y * beamLen * u,
              1,
              ['#ffe282', '#7de9ff', '#ffffff'],
              12,
              42,
              1.8,
              3.8,
              460,
            );
          }
        }
        return true;
      },
      () => layer.remove(),
    );
  }

  function execute(payload: EffectsExecutePayload): void {
    if (payload.mode === 'sonic') runSonic(payload);
    else if (payload.mode === 'laser') runLaser(payload);
    // Ram drives the real pet window in main; overlay paints crisp impact cracks only.
    else if (payload.mode === 'ram') {
      runRamImpact(payload.target, payload.charge, payload.width, payload.height, payload.durationMs);
    } else if (payload.mode === 'blessing') runBlessing(payload);
    else if (payload.mode === 'herd') runHerd(payload);
    else if (payload.mode === 'fire') runFire(payload);
    else if (payload.mode === 'squeal') runSqueal(payload);
    else if (payload.mode === 'railgun') runRailgun(payload);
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
    aimRingUnder = null;
    aimRing = null;
    aimDot = null;
    aimGrad = null;
    aimGradStart = null;
    aimGradEnd = null;
    aimCandle = null;
    aimCoin = null;
    fireTintBlue = null;
  }

  return { setAim, execute, dispose };
}
