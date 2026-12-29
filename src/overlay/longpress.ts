import type {
  EffectsAimPayload,
  EffectsExecutePayload,
} from '../preload/effects';
import {
  RAILGUN_COIN_TOSS_RATIO,
  RAILGUN_IGNITE_FREEZE_MS,
  fireworkShellSchedule,
  railgunCoinMs,
} from '../shared/sonic';
import type { LongPressMode } from '../shared/types';
import { createBundledEmojiNode, preloadBundledEmojis } from './emoji';
import { runSquealCanvas } from './squeal-fx';
import { prewarmSandevistanPig, runSandevistanCanvas } from './sandevistan-fx';
import {
  clearPurpleAimCanvas,
  runPurpleCanvas,
  updatePurpleAimCanvas,
} from './purple-fx';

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
  squeal: '#ff4f97',
  railgun: '#52d8ff',
  firework: '#ffb84d',
  sandevistan: '#00f0d8',
  purple: '#c084fc',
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

/** Launch point for the 超电磁炮 coin: hovering cleanly in front of the pig's snout/brow. */
function railgunLaunchPoint(payload: AimLike): Point {
  const unit = clamp(payload.unit, 0.55, 1.4);
  const side = payload.facing === 'left' ? -1 : 1;
  return { x: payload.origin.x + side * 96 * unit, y: payload.origin.y - 6 * unit };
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
  const squealCleanups = new Set<() => void>();
  const cleanups = new Set<() => void>();
  const externalCleanups = new Set<() => void>();
  let rafId = 0;
  let lastTs = 0;

  function registerCleanup(fn: () => void): () => void {
    cleanups.add(fn);
    return () => {
      cleanups.delete(fn);
    };
  }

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
  let aimRgArcsSvg: SVGSVGElement | null = null;
  let aimRgArcEls: { base: SVGPolylineElement; glow: SVGPolylineElement; core: SVGPolylineElement }[] = [];
  let aimRgTicks: SVGGElement | null = null;
  let aimRgTickLines: { under: SVGLineElement; top: SVGLineElement }[] = [];
  let aimSquealFan: SVGGElement | null = null;
  let aimSquealGrad: SVGLinearGradientElement | null = null;
  let aimSquealWedge: SVGPathElement | null = null;
  let aimSquealEdgeTopUnder: SVGLineElement | null = null;
  let aimSquealEdgeBotUnder: SVGLineElement | null = null;
  let aimSquealEdgeTop: SVGLineElement | null = null;
  let aimSquealEdgeBot: SVGLineElement | null = null;
  let aimSquealArcs: { under: SVGPathElement; top: SVGPathElement }[] = [];
  let aimFwArcUnder: SVGPathElement | null = null;
  let aimFwArcDash: SVGPathElement | null = null;
  let aimFwBurst: SVGGElement | null = null;
  let aimFwBurstUnder: SVGPathElement | null = null;
  let aimFwBurstTop: SVGPathElement | null = null;
  let aimSdBrackets: SVGGElement | null = null;
  let aimSdBracketUnder: SVGPathElement | null = null;
  let aimSdBracketTop: SVGPathElement | null = null;
  let aimRgState: {
    origin: Point;
    coin: Point;
    facing: 'left' | 'right';
    unit: number;
    charge: number;
    width: number;
    height: number;
    coinBaseY: number;
  } | null = null;
  let aimRgTask: Task | null = null;
  let aimRgNextArcAt = 0;
  /** Tint rolled when the fire aim starts; consumed by runFire so aim and spray match. */
  let fireTintBlue: boolean | null = null;

  /** Exquisite brass/red-gold arcade token SVG (modeled after Mikoto's game-center coin). */
  function buildArcadeCoinSvg(): SVGSVGElement {
    const uid = ++effectSeq;
    const svg = svgNode('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' });
    const defs = svgNode('defs', {});
    const rimGrad = svgNode('linearGradient', { id: `rg-c-rim-${uid}`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    rimGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#fff4bf' }),
      svgNode('stop', { offset: '26%', 'stop-color': '#f3be42' }),
      svgNode('stop', { offset: '62%', 'stop-color': '#c77a18' }),
      svgNode('stop', { offset: '100%', 'stop-color': '#6e3708' }),
    );
    const faceGrad = svgNode('radialGradient', { id: `rg-c-face-${uid}`, cx: '34%', cy: '28%', r: '72%' });
    faceGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#fffbe0' }),
      svgNode('stop', { offset: '22%', 'stop-color': '#ffdf75' }),
      svgNode('stop', { offset: '58%', 'stop-color': '#dfa02e' }),
      svgNode('stop', { offset: '100%', 'stop-color': '#8f4d0c' }),
    );
    const sheenGrad = svgNode('linearGradient', { id: `rg-c-sheen-${uid}`, x1: '10%', y1: '0%', x2: '90%', y2: '100%' });
    sheenGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': 0 }),
      svgNode('stop', { offset: '42%', 'stop-color': '#fffdf0', 'stop-opacity': 0.56 }),
      svgNode('stop', { offset: '52%', 'stop-color': '#ffffff', 'stop-opacity': 0.16 }),
      svgNode('stop', { offset: '100%', 'stop-color': '#ffffff', 'stop-opacity': 0 }),
    );
    const clipId = `rg-c-clip-${uid}`;
    const clip = svgNode('clipPath', { id: clipId });
    clip.appendChild(svgNode('circle', { cx: 32, cy: 32, r: 24 }));
    defs.append(rimGrad, faceGrad, sheenGrad, clip);

    // Outer dark bronze border for razor contrast on pure white wallpapers.
    svg.append(
      defs,
      svgNode('circle', { cx: 32, cy: 32, r: 30.2, fill: `url(#rg-c-rim-${uid})`, stroke: '#4b2406', 'stroke-width': 1.6 }),
    );
    // Milled knurling notches around the brass bezel.
    const knurl = svgNode('g', { stroke: '#6c380a', 'stroke-width': 1.25, opacity: 0.72 });
    for (let i = 0; i < 28; i += 1) {
      const a = (i / 28) * Math.PI * 2;
      knurl.appendChild(
        svgNode('line', {
          x1: (32 + Math.cos(a) * 25.4).toFixed(2),
          y1: (32 + Math.sin(a) * 25.4).toFixed(2),
          x2: (32 + Math.cos(a) * 29.0).toFixed(2),
          y2: (32 + Math.sin(a) * 29.0).toFixed(2),
        }),
      );
    }
    svg.appendChild(knurl);

    // Recessed inner dish + concentric raised lip.
    svg.append(
      svgNode('circle', { cx: 32, cy: 32, r: 24.4, fill: `url(#rg-c-face-${uid})`, stroke: '#7a3f0c', 'stroke-width': 1.4 }),
      svgNode('circle', { cx: 32, cy: 32, r: 21.8, fill: 'none', stroke: '#fff2b0', 'stroke-width': 1.0, opacity: 0.78 }),
      svgNode('circle', { cx: 32, cy: 32, r: 19.6, fill: 'none', stroke: '#8c4b0e', 'stroke-width': 0.9, opacity: 0.55 }),
    );

    // Embossed arcade token emblem (shadow layer + bright relief highlight).
    const motif = 'M 32 15.5 L 36.6 25.2 L 46.8 26.8 L 39 34 L 40.9 44.5 L 32 39.2 L 23.1 44.5 L 25 34 L 17.2 26.8 L 27.4 25.2 Z';
    svg.append(
      svgNode('path', { d: motif, fill: '#7c410a', opacity: 0.5, transform: 'translate(0.7 1.1)' }),
      svgNode('path', { d: motif, fill: '#ffefaa', stroke: '#a05912', 'stroke-width': 0.9, 'stroke-linejoin': 'round' }),
      svgNode('circle', { cx: 32, cy: 31.2, r: 4.1, fill: '#d69026', stroke: '#fff3bc', 'stroke-width': 0.9 }),
      svgNode('circle', { cx: 32, cy: 31.2, r: 1.8, fill: '#fff8d6' }),
    );

    // Diagonal metallic specular sweep clipped to the coin face.
    svg.append(
      svgNode('rect', {
        x: 10,
        y: 0,
        width: 24,
        height: 64,
        fill: `url(#rg-c-sheen-${uid})`,
        transform: 'rotate(-28 32 32)',
        'clip-path': `url(#${clipId})`,
      }),
    );
    return svg;
  }

  /** Midpoint-displacement jagged lightning polyline between two points. */
  function buildFractalPolyline(ax: number, ay: number, bx: number, by: number, depth: number, disp: number): Point[] {
    let pts: Point[] = [{ x: ax, y: ay }, { x: bx, y: by }];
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
        next.push({ x: (p0.x + p1.x) * 0.5 + nx * offset, y: (p0.y + p1.y) * 0.5 + ny * offset });
        next.push(p1);
      }
      pts = next;
      curDisp *= 0.54;
    }
    return pts;
  }

  function refreshAimRgArcs(): void {
    if (!aimRgArcsSvg || !aimRgState) return;
    const { origin, coin, facing, unit, charge, width, height } = aimRgState;
    aimRgArcsSvg.setAttribute('width', String(width));
    aimRgArcsSvg.setAttribute('height', String(height));
    aimRgArcsSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const side = facing === 'left' ? -1 : 1;
    // Anchors on the pig's forehead/bangs and cheek/snout area crackling toward the floating coin.
    const anchors: Point[] = [
      { x: origin.x + side * 44 * unit, y: origin.y - 24 * unit },
      { x: origin.x + side * 66 * unit, y: origin.y - 4 * unit },
      { x: origin.x + side * 54 * unit, y: origin.y + 18 * unit },
    ];
    const activeCount = charge < 0.25 ? 2 : charge < 0.7 ? 3 : 5;
    for (let i = 0; i < aimRgArcEls.length; i += 1) {
      const el = aimRgArcEls[i];
      if (i >= activeCount) {
        el.base.setAttribute('opacity', '0');
        el.glow.setAttribute('opacity', '0');
        el.core.setAttribute('opacity', '0');
        continue;
      }
      let pts: Point[];
      if (i < 3) {
        const a = anchors[i];
        const edgeA = rand(-Math.PI * 0.75, Math.PI * 0.75);
        const targetPt = {
          x: coin.x + Math.cos(edgeA) * 9 * unit * -side * 0.4,
          y: coin.y + Math.sin(edgeA) * 9 * unit,
        };
        pts = buildFractalPolyline(a.x, a.y, targetPt.x, targetPt.y, 3, (9 + 7 * charge) * unit);
      } else {
        // Short crackling halo arc snapping around the coin perimeter.
        const a0 = rand(0, Math.PI * 2);
        const a1 = a0 + rand(0.9, 1.8) * (Math.random() < 0.5 ? 1 : -1);
        const r = (16 + 7 * charge) * unit;
        pts = buildFractalPolyline(
          coin.x + Math.cos(a0) * r,
          coin.y + Math.sin(a0) * r,
          coin.x + Math.cos(a1) * r,
          coin.y + Math.sin(a1) * r,
          3,
          6.5 * unit,
        );
      }
      const str = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const op = clamp(0.28 + 0.72 * Math.pow(charge, 0.7), 0.25, 1) * rand(0.75, 1);
      el.base.setAttribute('points', str);
      el.base.setAttribute('stroke-width', ((2.6 + 1.4 * charge) * unit).toFixed(1));
      el.base.setAttribute('opacity', (op * 0.65).toFixed(3));
      el.glow.setAttribute('points', str);
      el.glow.setAttribute('stroke-width', ((1.7 + 1.0 * charge) * unit).toFixed(1));
      el.glow.setAttribute('opacity', (op * 0.92).toFixed(3));
      el.core.setAttribute('points', str);
      el.core.setAttribute('stroke-width', ((0.9 + 0.45 * charge) * unit).toFixed(1));
      el.core.setAttribute('opacity', op.toFixed(3));
    }
  }

  function stopAimRgTask(): void {
    if (!aimRgTask) return;
    tasks.delete(aimRgTask);
    aimRgTask = null;
  }

  function hideAimCandle(): void {
    if (!aimCandle) return;
    aimCandle.remove();
    aimCandle = null;
  }

  function hideAimCoin(): void {
    stopAimRgTask();
    aimRgState = null;
    if (aimCoin) {
      aimCoin.remove();
      aimCoin = null;
    }
    if (aimRgArcsSvg) {
      aimRgArcsSvg.remove();
      aimRgArcsSvg = null;
      aimRgArcEls = [];
    }
  }

  function updateAimCoinVisual(nowMs: number): void {
    if (!aimCoin || !aimRgState) return;
    const { coinBaseY, coin, unit, charge } = aimRgState;
    const bob = Math.sin(nowMs * 0.0052) * (2.6 + 1.2 * charge) * unit;
    const y = coinBaseY + bob;
    aimRgState.coin.y = y;
    const size = clamp(28 * unit, 20, 38);
    aimCoin.style.width = `${size.toFixed(1)}px`;
    aimCoin.style.height = `${size.toFixed(1)}px`;
    const spin = nowMs * (0.0028 + 0.0052 * charge);
    const flip = Math.max(0.22, Math.abs(Math.cos(spin)));
    const tilt = Math.sin(nowMs * 0.0031) * (4 + 4 * charge);
    const buzz = charge > 0.65 ? (Math.sin(nowMs * 0.09) * 0.9 * (charge - 0.65) * 2.8) * unit : 0;
    aimCoin.style.left = `${(coin.x + buzz).toFixed(1)}px`;
    aimCoin.style.top = `${y.toFixed(1)}px`;
    aimCoin.style.transform =
      `translate(-50%, -50%) rotate(${tilt.toFixed(2)}deg) ` +
      `scaleX(${flip.toFixed(3)}) scale(${(0.92 + 0.16 * charge).toFixed(3)})`;
    aimCoin.style.opacity = (0.88 + 0.12 * charge).toFixed(3);
    aimCoin.classList.toggle('charging', charge >= 0.2);
    aimCoin.classList.toggle('ready', charge >= 0.995);
    if (nowMs >= aimRgNextArcAt) {
      aimRgNextArcAt = nowMs + (charge > 0.8 ? 36 : 48);
      refreshAimRgArcs();
    }
  }

  function setAimCoin(payload: EffectsAimPayload): void {
    const pos = railgunLaunchPoint(payload);
    const unit = clamp(payload.unit, 0.55, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    if (!aimCoin) {
      aimCoin = document.createElement('div');
      aimCoin.className = 'lp-aim-coin';
      aimCoin.appendChild(buildArcadeCoinSvg());
      aimLayer.appendChild(aimCoin);
    }
    if (!aimRgArcsSvg) {
      aimRgArcsSvg = svgNode('svg', { class: 'lp-aim-rg-arcs', 'aria-hidden': 'true' });
      aimRgArcEls = [];
      for (let i = 0; i < 5; i += 1) {
        const base = svgNode('polyline', { class: 'lp-aim-rg-arc-base' });
        const glow = svgNode('polyline', { class: 'lp-aim-rg-arc-glow' });
        const core = svgNode('polyline', { class: 'lp-aim-rg-arc-core' });
        aimRgArcsSvg.append(base, glow, core);
        aimRgArcEls.push({ base, glow, core });
      }
      aimLayer.appendChild(aimRgArcsSvg);
    }
    aimRgState = {
      origin: { x: payload.origin.x, y: payload.origin.y },
      coin: { x: pos.x, y: pos.y },
      facing: payload.facing,
      unit,
      charge,
      width: payload.width,
      height: payload.height,
      coinBaseY: pos.y,
    };
    updateAimCoinVisual(performance.now());
    if (!aimRgTask) {
      const task: Task = {
        start: performance.now(),
        tick: () => {
          if (!aimCoin || !aimRgState) return false;
          updateAimCoinVisual(performance.now());
          return true;
        },
        end: () => {
          aimRgTask = null;
        },
      };
      aimRgTask = task;
      tasks.add(task);
      if (rafId === 0) {
        lastTs = 0;
        rafId = requestAnimationFrame(frame);
      }
    }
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
    aimSquealGrad = svgNode('linearGradient', {
      id: 'lp-aim-squeal-grad',
      gradientUnits: 'userSpaceOnUse',
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
    });
    aimSquealGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#ffd6e8', 'stop-opacity': 0.36 }),
      svgNode('stop', { offset: '42%', 'stop-color': '#ff4f97', 'stop-opacity': 0.2 }),
      svgNode('stop', { offset: '100%', 'stop-color': '#b81458', 'stop-opacity': 0.04 }),
    );
    defs.append(aimSquealGrad);
    aimSquealFan = svgNode('g', { class: 'aim-squeal-fan' });
    aimSquealFan.style.display = 'none';
    aimSquealWedge = svgNode('path', {
      class: 'aim-squeal-wedge',
      fill: 'url(#lp-aim-squeal-grad)',
    });
    aimSquealEdgeTopUnder = svgNode('line', { class: 'aim-squeal-edge-under' });
    aimSquealEdgeBotUnder = svgNode('line', { class: 'aim-squeal-edge-under' });
    aimSquealEdgeTop = svgNode('line', { class: 'aim-squeal-edge' });
    aimSquealEdgeBot = svgNode('line', { class: 'aim-squeal-edge' });
    aimSquealFan.append(
      aimSquealWedge,
      aimSquealEdgeTopUnder,
      aimSquealEdgeBotUnder,
      aimSquealEdgeTop,
      aimSquealEdgeBot,
    );
    aimSquealArcs = [];
    for (let i = 0; i < 3; i += 1) {
      const under = svgNode('path', { class: 'aim-squeal-arc-under' });
      const top = svgNode('path', { class: 'aim-squeal-arc' });
      aimSquealFan.append(under, top);
      aimSquealArcs.push({ under, top });
    }
    aimUnder = svgNode('line', { class: 'aim-under' });
    aimDash = svgNode('line', { class: 'aim-dash', stroke: 'url(#lp-aim-stroke)' });
    aimHead = svgNode('path', { class: 'aim-head', fill: 'url(#lp-aim-stroke)' });
    aimRingUnder = svgNode('circle', { class: 'aim-ring-under' });
    aimRing = svgNode('circle', { class: 'aim-ring' });
    aimDot = svgNode('circle', { class: 'aim-dot' });
    aimRgTicks = svgNode('g', { class: 'aim-rg-ticks' });
    aimRgTicks.style.display = 'none';
    aimRgTickLines = [];
    for (let i = 0; i < 4; i += 1) {
      const under = svgNode('line', { class: 'aim-rg-tick-under', 'stroke-width': 3.2 });
      const top = svgNode('line', { class: 'aim-rg-tick', 'stroke-width': 1.5 });
      aimRgTicks.append(under, top);
      aimRgTickLines.push({ under, top });
    }
    aimFwArcUnder = svgNode('path', { class: 'aim-fw-arc-under' });
    aimFwArcDash = svgNode('path', { class: 'aim-fw-arc-dash', stroke: 'url(#lp-aim-stroke)' });
    aimFwArcUnder.style.display = 'none';
    aimFwArcDash.style.display = 'none';
    aimFwBurst = svgNode('g', { class: 'aim-fw-burst' });
    aimFwBurst.style.display = 'none';
    aimFwBurstUnder = svgNode('path', { class: 'aim-fw-burst-under' });
    aimFwBurstTop = svgNode('path', { class: 'aim-fw-burst-top' });
    aimFwBurst.append(aimFwBurstUnder, aimFwBurstTop);
    aimSdBrackets = svgNode('g', { class: 'aim-sd-brackets' });
    aimSdBracketUnder = svgNode('path', { class: 'aim-sd-bracket-under' });
    aimSdBracketTop = svgNode('path', { class: 'aim-sd-bracket-top' });
    aimSdBrackets.append(aimSdBracketUnder, aimSdBracketTop);
    svg.append(
      defs,
      aimSquealFan,
      aimUnder,
      aimDash,
      aimFwArcUnder,
      aimFwArcDash,
      aimRingUnder,
      aimRing,
      aimRgTicks,
      aimFwBurst,
      aimSdBrackets,
      aimHead,
      aimDot,
    );
    aimLayer.appendChild(svg);
    aimSvg = svg;
  }

  function setAim(payload: EffectsAimPayload | null): void {
    if (!payload) {
      hideAimCandle();
      hideAimCoin();
      clearPurpleAimCanvas();
      if (aimSvg) aimSvg.style.display = 'none';
      return;
    }
    if (payload.mode === 'purple') {
      hideAimCandle();
      hideAimCoin();
      if (aimSvg) aimSvg.style.display = 'none';
      updatePurpleAimCanvas(aimLayer, payload);
      return;
    }
    clearPurpleAimCanvas();
    ensureAimElements();
    if (payload.mode === 'fire') setAimCandle(payload);
    else hideAimCandle();
    if (payload.mode === 'railgun') setAimCoin(payload);
    else hideAimCoin();
    if (payload.mode === 'sandevistan') prewarmSandevistanPig(template);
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
    const isSqueal = payload.mode === 'squeal';
    const isFirework = payload.mode === 'firework';
    const isSandevistan = payload.mode === 'sandevistan';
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
    const lineTrim = isWalk || isSandevistan ? ringRadius + 3 : headLength * 0.85;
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
      line.style.display = isFirework ? 'none' : '';
    }
    aimUnder.setAttribute('stroke-width', String(isWalk ? 5.2 : isRailgun ? 3.8 + 0.8 * charge : 6.0 + 1.4 * charge));
    aimDash.setAttribute('stroke-width', String(isWalk ? 2.8 : isRailgun ? 1.85 + 0.65 * charge : 3.0 + 1.1 * charge));
    aimDash.setAttribute('stroke-dasharray', isWalk ? '7 9' : isRailgun ? '7 7' : '10 9');

    if (aimFwArcUnder && aimFwArcDash && aimFwBurst && aimFwBurstUnder && aimFwBurstTop) {
      if (isFirework) {
        const fwOrigin = { x: origin.x, y: origin.y - 6 * unit };
        const ctrl = fireworkArcControl(fwOrigin, { x: tipX, y: tipY }, length);
        const arcPath =
          `M ${fwOrigin.x.toFixed(1)} ${fwOrigin.y.toFixed(1)} ` +
          `Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}`;
        aimFwArcUnder.setAttribute('d', arcPath);
        aimFwArcDash.setAttribute('d', arcPath);
        aimFwArcUnder.setAttribute('stroke-width', String((4.6 + 1.1 * charge).toFixed(2)));
        aimFwArcDash.setAttribute('stroke-width', String((2.4 + 0.9 * charge).toFixed(2)));
        aimFwArcDash.setAttribute('stroke-dasharray', '9 8');
        aimFwArcUnder.style.display = '';
        aimFwArcDash.style.display = '';

        // Festive 8-ray starburst reticle centered on the target point.
        const rays = 8;
        const innerR = Math.max(5.5, (7.5 - 1.5 * charge) * unit);
        const outerLong = (19 + 4.5 * charge) * unit;
        const outerShort = (13.5 + 3 * charge) * unit;
        let rayD = '';
        for (let i = 0; i < rays; i += 1) {
          const a = (i * Math.PI * 2) / rays - Math.PI / 2;
          const rOut = i % 2 === 0 ? outerLong : outerShort;
          rayD +=
            `M ${(Math.cos(a) * innerR).toFixed(1)} ${(Math.sin(a) * innerR).toFixed(1)} ` +
            `L ${(Math.cos(a) * rOut).toFixed(1)} ${(Math.sin(a) * rOut).toFixed(1)} `;
        }
        aimFwBurst.setAttribute('transform', `translate(${tipX.toFixed(1)} ${tipY.toFixed(1)})`);
        aimFwBurstUnder.setAttribute('d', rayD);
        aimFwBurstTop.setAttribute('d', rayD);
        aimFwBurst.style.display = '';
      } else {
        aimFwArcUnder.style.display = 'none';
        aimFwArcDash.style.display = 'none';
        aimFwBurst.style.display = 'none';
      }
    }

    // Target reticle ring + center dot (focuses tighter as charge builds; walk shows gentle drop-ring).
    for (const circle of [aimRingUnder, aimRing]) {
      circle.setAttribute('cx', tipX.toFixed(1));
      circle.setAttribute('cy', tipY.toFixed(1));
      circle.setAttribute('r', ringRadius.toFixed(1));
    }
    aimRingUnder.setAttribute('stroke-width', isWalk ? '4.4' : isRailgun ? '3.8' : '4.8');
    aimRing.setAttribute('stroke-width', isWalk ? '2.2' : isRailgun ? String((1.8 + 0.7 * charge).toFixed(2)) : String((2.2 + 0.9 * charge).toFixed(2)));
    aimDot.setAttribute('cx', tipX.toFixed(1));
    aimDot.setAttribute('cy', tipY.toFixed(1));
    aimDot.setAttribute('r', isWalk ? '3.4' : isRailgun ? String((2.2 + 0.9 * charge).toFixed(2)) : String((2.6 + 1.2 * charge).toFixed(2)));

    if (aimRgTicks) {
      if (isRailgun) {
        aimRgTicks.style.display = '';
        const innerR = Math.max(5.5, ringRadius * 0.52);
        const outerR = ringRadius + (7 - 2 * charge);
        for (let i = 0; i < 4; i += 1) {
          const a = (i * Math.PI) / 2;
          const x1 = tipX + Math.cos(a) * innerR;
          const y1 = tipY + Math.sin(a) * innerR;
          const x2 = tipX + Math.cos(a) * outerR;
          const y2 = tipY + Math.sin(a) * outerR;
          for (const line of [aimRgTickLines[i].under, aimRgTickLines[i].top]) {
            line.setAttribute('x1', x1.toFixed(1));
            line.setAttribute('y1', y1.toFixed(1));
            line.setAttribute('x2', x2.toFixed(1));
            line.setAttribute('y2', y2.toFixed(1));
          }
        }
      } else {
        aimRgTicks.style.display = 'none';
      }
    }
    if (aimSdBrackets && aimSdBracketUnder && aimSdBracketTop) {
      if (isSandevistan) {
        const r = ringRadius + 7.5 - 3.0 * charge;
        const arm = 8.5 + 2.5 * unit;
        const d =
          `M ${(tipX - r).toFixed(1)} ${(tipY - r + arm).toFixed(1)} V ${(tipY - r).toFixed(1)} H ${(tipX - r + arm).toFixed(1)} ` +
          `M ${(tipX + r - arm).toFixed(1)} ${(tipY - r).toFixed(1)} H ${(tipX + r).toFixed(1)} V ${(tipY - r + arm).toFixed(1)} ` +
          `M ${(tipX + r).toFixed(1)} ${(tipY + r - arm).toFixed(1)} V ${(tipY + r).toFixed(1)} H ${(tipX + r - arm).toFixed(1)} ` +
          `M ${(tipX - r + arm).toFixed(1)} ${(tipY + r).toFixed(1)} H ${(tipX - r).toFixed(1)} V ${(tipY + r - arm).toFixed(1)}`;
        aimSdBracketUnder.setAttribute('d', d);
        aimSdBracketTop.setAttribute('d', d);
        aimSdBrackets.setAttribute('data-active', 'true');
      } else {
        aimSdBrackets.setAttribute('data-active', 'false');
      }
    }

    if (aimSquealFan && aimSquealGrad && aimSquealWedge && aimSquealEdgeTopUnder && aimSquealEdgeBotUnder && aimSquealEdgeTop && aimSquealEdgeBot) {
      if (isSqueal) {
        const snout = mouthStart(payload);
        const sDir = aimDirection(snout, payload);
        const sPx = -sDir.y;
        const sPy = sDir.x;
        const sDist = Math.max(90 * unit, Math.hypot(tipX - snout.x, tipY - snout.y));
        const coneHalf = 0.21 + 0.045 * charge;
        const coneTan = Math.tan(coneHalf);
        const baseOff = 78 * unit;
        const startOff = 10 * unit;
        const startHalf = (startOff + baseOff) * coneTan * 0.56;
        const endHalf = (sDist + baseOff) * coneTan;
        const x0 = snout.x + sDir.x * startOff;
        const y0 = snout.y + sDir.y * startOff;
        const x1 = snout.x + sDir.x * sDist;
        const y1 = snout.y + sDir.y * sDist;
        const topStartX = x0 + sPx * startHalf;
        const topStartY = y0 + sPy * startHalf;
        const botStartX = x0 - sPx * startHalf;
        const botStartY = y0 - sPy * startHalf;
        const topEndX = x1 + sPx * endHalf;
        const topEndY = y1 + sPy * endHalf;
        const botEndX = x1 - sPx * endHalf;
        const botEndY = y1 - sPy * endHalf;
        const bow = Math.min(48 * unit, endHalf * 0.32);
        const endCtrlX = x1 + sDir.x * bow;
        const endCtrlY = y1 + sDir.y * bow;
        aimSquealGrad.setAttribute('x1', x0.toFixed(1));
        aimSquealGrad.setAttribute('y1', y0.toFixed(1));
        aimSquealGrad.setAttribute('x2', x1.toFixed(1));
        aimSquealGrad.setAttribute('y2', y1.toFixed(1));
        aimSquealWedge.setAttribute(
          'd',
          `M ${topStartX.toFixed(1)} ${topStartY.toFixed(1)} ` +
            `L ${topEndX.toFixed(1)} ${topEndY.toFixed(1)} ` +
            `Q ${endCtrlX.toFixed(1)} ${endCtrlY.toFixed(1)} ${botEndX.toFixed(1)} ${botEndY.toFixed(1)} ` +
            `L ${botStartX.toFixed(1)} ${botStartY.toFixed(1)} Z`,
        );
        for (const [edge, sx1, sy1, ex1, ey1] of [
          [aimSquealEdgeTopUnder, topStartX, topStartY, topEndX, topEndY],
          [aimSquealEdgeBotUnder, botStartX, botStartY, botEndX, botEndY],
          [aimSquealEdgeTop, topStartX, topStartY, topEndX, topEndY],
          [aimSquealEdgeBot, botStartX, botStartY, botEndX, botEndY],
        ] as const) {
          edge.setAttribute('x1', sx1.toFixed(1));
          edge.setAttribute('y1', sy1.toFixed(1));
          edge.setAttribute('x2', ex1.toFixed(1));
          edge.setAttribute('y2', ey1.toFixed(1));
        }
        const arcFracs = [0.32, 0.58, 0.84];
        for (let i = 0; i < aimSquealArcs.length; i += 1) {
          const f = arcFracs[i];
          const ad = startOff + (sDist - startOff) * f;
          const ah = (ad + baseOff) * coneTan * (i === 0 ? 0.92 : 0.98);
          const ax = snout.x + sDir.x * ad;
          const ay = snout.y + sDir.y * ad;
          const abow = Math.min(34 * unit, ah * 0.36);
          const pTopX = ax + sPx * ah;
          const pTopY = ay + sPy * ah;
          const pBotX = ax - sPx * ah;
          const pBotY = ay - sPy * ah;
          const pCtrlX = ax + sDir.x * abow;
          const pCtrlY = ay + sDir.y * abow;
          const arcD =
            `M ${pTopX.toFixed(1)} ${pTopY.toFixed(1)} ` +
            `Q ${pCtrlX.toFixed(1)} ${pCtrlY.toFixed(1)} ${pBotX.toFixed(1)} ${pBotY.toFixed(1)}`;
          aimSquealArcs[i].under.setAttribute('d', arcD);
          aimSquealArcs[i].top.setAttribute('d', arcD);
        }
        aimSquealFan.style.display = '';
      } else {
        aimSquealFan.style.display = 'none';
      }
    }

    if (isWalk || isFirework || isSandevistan) {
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

  /* ---------- Squeal: 60fps high-DPI canvas QoP Sonic Wave (delegated) ---------- */

  function runSqueal(payload: EffectsExecutePayload): void {
    runSquealCanvas(fxLayer, payload, (cleanup) => {
      squealCleanups.add(cleanup);
      return () => {
        squealCleanups.delete(cleanup);
      };
    });
  }

  /* ---------- Railgun: 60fps high-DPI canvas 4-act Misaka Mikoto cannon ---------- */

  interface RgParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    age: number;
    life: number;
    gravity: number;
    drag: number;
    kind: 'ember' | 'streak' | 'cyan' | 'haze' | 'inward';
    tx?: number;
    ty?: number;
    sx?: number;
    sy?: number;
  }

  interface RgMachRing {
    baseX: number;
    triggerAt: number;
    isMuzzle: boolean;
    maxRy: number;
    life: number;
    drift: number;
  }

  interface RgBolt {
    pts: Point[];
    forks: Point[][];
  }

  /** Pre-renders an ornate brass/red-gold arcade token sprite once for crisp 3D flipping. */
  function buildRailgunCoinCanvas(size: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.46;

    // Outer chamfered brass rim.
    const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rimGrad.addColorStop(0, '#fff5c8');
    rimGrad.addColorStop(0.28, '#f3bf44');
    rimGrad.addColorStop(0.65, '#c47616');
    rimGrad.addColorStop(1, '#6a3408');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.lineWidth = size * 0.025;
    ctx.strokeStyle = '#472104';
    ctx.stroke();

    // Milled bezel notches (knurling).
    ctx.save();
    ctx.strokeStyle = 'rgba(98, 48, 8, 0.72)';
    ctx.lineWidth = Math.max(1, size * 0.018);
    for (let i = 0; i < 32; i += 1) {
      const a = (i / 32) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84);
      ctx.lineTo(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96);
      ctx.stroke();
    }
    ctx.restore();

    // Recessed inner coin dish.
    const faceR = r * 0.8;
    const faceGrad = ctx.createRadialGradient(
      cx - faceR * 0.34,
      cy - faceR * 0.38,
      faceR * 0.08,
      cx,
      cy,
      faceR,
    );
    faceGrad.addColorStop(0, '#fffce3');
    faceGrad.addColorStop(0.26, '#ffe076');
    faceGrad.addColorStop(0.64, '#de9c2a');
    faceGrad.addColorStop(1, '#8c4b0b');
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.fillStyle = faceGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.022);
    ctx.strokeStyle = '#753b09';
    ctx.stroke();

    // Inner double-ring lip.
    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.88, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1, size * 0.014);
    ctx.strokeStyle = 'rgba(255, 245, 190, 0.82)';
    ctx.stroke();

    // Embossed arcade star crest with subtle drop shadow.
    const drawStar = (ox: number, oy: number): void => {
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const sr = i % 2 === 0 ? faceR * 0.52 : faceR * 0.23;
        const px = cx + ox + Math.cos(a) * sr;
        const py = cy + oy + Math.sin(a) * sr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    drawStar(size * 0.012, size * 0.016);
    ctx.fillStyle = 'rgba(116, 62, 10, 0.52)';
    ctx.fill();
    drawStar(0, 0);
    ctx.fillStyle = '#fff0ae';
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.014);
    ctx.strokeStyle = '#99520e';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, faceR * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = '#d89024';
    ctx.fill();
    ctx.strokeStyle = '#fff6cf';
    ctx.stroke();

    // Diagonal metallic specular sweep.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-0.5);
    const sheen = ctx.createLinearGradient(-faceR * 0.55, 0, faceR * 0.25, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.45, 'rgba(255,253,240,0.52)');
    sheen.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-faceR, -faceR * 1.4, faceR * 2, faceR * 2.8);
    ctx.restore();
    return c;
  }

  /** Renders a foreshortened 3D flipping coin with visible milled bronze side-edge band. */
  function draw3DCoin(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement,
    x: number,
    y: number,
    radius: number,
    spinRad: number,
    tiltRad: number,
    chargeGlow: number,
  ): void {
    const cosS = Math.cos(spinRad);
    const sinS = Math.sin(spinRad);
    const faceScale = Math.max(0.1, Math.abs(cosS));
    const edgeThick = radius * 0.28 * Math.abs(sinS);
    const edgeSign = sinS >= 0 ? 1 : -1;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tiltRad);

    // Optional blue-white electromagnetic corona as charge rises.
    if (chargeGlow > 0.04) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, radius * 0.25, 0, 0, radius * (1.8 + 1.1 * chargeGlow));
      g.addColorStop(0, `rgba(232, 252, 255, ${(0.62 * chargeGlow).toFixed(3)})`);
      g.addColorStop(0.38, `rgba(66, 212, 255, ${(0.48 * chargeGlow).toFixed(3)})`);
      g.addColorStop(1, 'rgba(24, 136, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, radius * (1.8 + 1.1 * chargeGlow), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Extruded bronze cylinder edge when turned sideways.
    if (edgeThick > 0.6) {
      const edgeGrad = ctx.createLinearGradient(0, -radius, 0, radius);
      edgeGrad.addColorStop(0, '#ffe89c');
      edgeGrad.addColorStop(0.28, '#c67d18');
      edgeGrad.addColorStop(0.55, '#5f2f06');
      edgeGrad.addColorStop(0.84, '#d99124');
      edgeGrad.addColorStop(1, '#4b2404');
      const backX = -edgeSign * edgeThick * 0.5;
      const frontX = edgeSign * edgeThick * 0.5;
      ctx.fillStyle = edgeGrad;
      ctx.beginPath();
      ctx.ellipse(backX, 0, radius * faceScale, radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(Math.min(backX, frontX), -radius, edgeThick, radius * 2);
      ctx.strokeStyle = 'rgba(66, 32, 4, 0.72)';
      ctx.lineWidth = Math.max(0.8, radius * 0.06);
      ctx.beginPath();
      ctx.ellipse(backX, 0, radius * faceScale, radius, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Foreshortened front/back face.
    ctx.save();
    ctx.translate(edgeSign * edgeThick * 0.5, 0);
    ctx.scale(faceScale, 1);
    const drawSize = radius * 2.18;
    ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    const glint = Math.pow(Math.max(0, Math.abs(cosS) - 0.68) / 0.32, 2);
    if (glint > 0.04) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 250, 210, ${(glint * 0.34).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  /** Midpoint-displacement fractal lightning bolt with optional organic forks. */
  function buildRgBolt(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    depth: number,
    disp: number,
    forkProb: number,
  ): RgBolt {
    const pts = buildFractalPolyline(ax, ay, bx, by, depth, disp);
    const forks: Point[][] = [];
    if (forkProb > 0 && pts.length > 5) {
      const len = Math.hypot(bx - ax, by - ay);
      for (let i = 2; i < pts.length - 2; i += 2) {
        if (Math.random() > forkProb) continue;
        const p = pts[i];
        const prev = pts[i - 1];
        const baseAngle = Math.atan2(p.y - prev.y, p.x - prev.x);
        const side = Math.random() < 0.5 ? -1 : 1;
        const fa = baseAngle + side * rand(0.45, 0.95);
        const fl = clamp(len * rand(0.14, 0.28), 16, 86);
        forks.push(
          buildFractalPolyline(
            p.x,
            p.y,
            p.x + Math.cos(fa) * fl,
            p.y + Math.sin(fa) * fl,
            Math.max(2, depth - 1),
            disp * 0.55,
          ),
        );
      }
    }
    return { pts, forks };
  }

  function tracePolyline(ctx: CanvasRenderingContext2D, pts: Point[]): void {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  }

  /** Renders a crisp light-and-dark-safe blue-white fractal lightning bolt with forks. */
  function drawRgBolt(
    ctx: CanvasRenderingContext2D,
    bolt: RgBolt,
    baseWidth: number,
    alpha: number,
  ): void {
    if (alpha <= 0.01) return;
    const drawSet = (ptsList: Point[][], widthScale: number): void => {
      // Subtle cobalt contrast underlay so electric arcs stay sharp over white wallpaper without looking outlined.
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(14, 78, 212, ${(0.32 * alpha).toFixed(3)})`;
      ctx.lineWidth = baseWidth * 1.85 * widthScale;
      for (const pts of ptsList) {
        tracePolyline(ctx, pts);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Wide soft electric-blue ionization bloom.
      ctx.strokeStyle = `rgba(28, 168, 255, ${(0.38 * alpha).toFixed(3)})`;
      ctx.lineWidth = baseWidth * 3.8 * widthScale;
      for (const pts of ptsList) {
        tracePolyline(ctx, pts);
        ctx.stroke();
      }
      // Crisp bright cyan sheath.
      ctx.strokeStyle = `rgba(86, 224, 255, ${(0.92 * alpha).toFixed(3)})`;
      ctx.lineWidth = baseWidth * 1.45 * widthScale;
      for (const pts of ptsList) {
        tracePolyline(ctx, pts);
        ctx.stroke();
      }
      // Needle-sharp white-hot core.
      ctx.strokeStyle = `rgba(246, 254, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.65, baseWidth * 0.62 * widthScale);
      for (const pts of ptsList) {
        tracePolyline(ctx, pts);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawSet([bolt.pts], 1);
    if (bolt.forks.length > 0) drawSet(bolt.forks, 0.5);
  }

  /** Crisp anisotropic starburst lens flare (sharp tapered spikes, zero circular edge). */
  function drawStarburst(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    outerR: number,
    rotRad: number,
    alpha: number,
    warmTint: boolean,
    stretchX = 1.65,
  ): void {
    if (alpha <= 0.01 || outerR <= 1) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotRad);
    ctx.globalCompositeOperation = 'lighter';

    const drawSpike = (len: number, halfW: number, ang: number, color: string): void => {
      ctx.save();
      ctx.rotate(ang);
      const grad = ctx.createLinearGradient(-len, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.32, color);
      grad.addColorStop(0.5, `rgba(255, 255, 252, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.68, color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.quadraticCurveTo(0, -halfW, len, 0);
      ctx.quadraticCurveTo(0, halfW, -len, 0);
      ctx.fill();
      ctx.restore();
    };

    const mainColor = warmTint
      ? `rgba(255, 166, 36, ${(0.76 * alpha).toFixed(3)})`
      : `rgba(66, 212, 255, ${(0.78 * alpha).toFixed(3)})`;
    const subColor = warmTint
      ? `rgba(66, 212, 255, ${(0.45 * alpha).toFixed(3)})`
      : `rgba(255, 214, 112, ${(0.55 * alpha).toFixed(3)})`;

    drawSpike(outerR * stretchX, outerR * 0.085, 0, mainColor);
    drawSpike(outerR * 1.05, outerR * 0.075, Math.PI * 0.5, mainColor);
    drawSpike(outerR * 0.62, outerR * 0.048, Math.PI * 0.25, subColor);
    drawSpike(outerR * 0.62, outerR * 0.048, -Math.PI * 0.25, subColor);

    const coreG = ctx.createRadialGradient(0, 0, 0, 0, 0, outerR * 0.42);
    coreG.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
    coreG.addColorStop(
      0.32,
      warmTint
        ? `rgba(255, 224, 112, ${(0.72 * alpha).toFixed(3)})`
        : `rgba(190, 246, 255, ${(0.72 * alpha).toFixed(3)})`,
    );
    coreG.addColorStop(1, 'rgba(255, 136, 24, 0)');
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Draws either the back half (behind beam) or front half (in front of beam) of a 3D Mach ellipse. */
  function drawMachRingHalf(
    ctx: CanvasRenderingContext2D,
    cx: number,
    rx: number,
    ry: number,
    isFront: boolean,
    isMuzzle: boolean,
    alpha: number,
    unit: number,
  ): void {
    if (alpha <= 0.01) return;
    const startA = isFront ? -Math.PI / 2 : Math.PI / 2;
    const endA = isFront ? Math.PI / 2 : (Math.PI * 3) / 2;

    const depth = isFront ? 1.0 : 0.42;
    const a = alpha * depth;

    // Soft dark-amber / cobalt contrast rim for light wallpapers.
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    ctx.ellipse(cx, 0, rx, ry, 0, startA, endA);
    ctx.strokeStyle = isMuzzle
      ? `rgba(196, 62, 0, ${(0.32 * a).toFixed(3)})`
      : `rgba(18, 92, 218, ${(0.28 * a).toFixed(3)})`;
    ctx.lineWidth = (isMuzzle ? 6.0 : 4.6) * unit;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Wide feathered atmospheric shock bloom.
    ctx.beginPath();
    ctx.ellipse(cx, 0, rx, ry, 0, startA, endA);
    ctx.strokeStyle = isMuzzle
      ? `rgba(255, 132, 22, ${(0.36 * a).toFixed(3)})`
      : `rgba(54, 198, 255, ${(0.34 * a).toFixed(3)})`;
    ctx.lineWidth = (isMuzzle ? 11.5 : 8.5) * unit;
    ctx.stroke();
    // Crisp glowing mid rim.
    ctx.beginPath();
    ctx.ellipse(cx, 0, rx, ry, 0, startA, endA);
    ctx.strokeStyle = isMuzzle
      ? `rgba(255, 196, 68, ${(0.76 * a).toFixed(3)})`
      : `rgba(104, 228, 255, ${(0.7 * a).toFixed(3)})`;
    ctx.lineWidth = (isMuzzle ? 3.8 : 2.8) * unit;
    ctx.stroke();
    // Razor-sharp incandescent inner ring.
    ctx.beginPath();
    ctx.ellipse(cx, 0, rx, ry, 0, startA, endA);
    ctx.strokeStyle = isMuzzle
      ? `rgba(255, 252, 228, ${(0.98 * a).toFixed(3)})`
      : `rgba(238, 253, 255, ${(0.95 * a).toFixed(3)})`;
    ctx.lineWidth = (isMuzzle ? 1.55 : 1.25) * unit;
    ctx.stroke();
    ctx.restore();
  }

  /** Traces a sleek tapered plasma beam silhouette along local +X (narrow muzzle pinch → full shaft). */
  function traceTaperedBeam(
    ctx: CanvasRenderingContext2D,
    len: number,
    rMuzzle: number,
    rShaft: number,
    rEnd: number,
    pinchX: number,
  ): void {
    const px = Math.min(len * 0.2, pinchX);
    const tip = Math.max(px + 2, len);
    ctx.beginPath();
    ctx.moveTo(0, -rMuzzle);
    ctx.bezierCurveTo(px * 0.28, -rMuzzle * 1.1, px * 0.55, -rShaft, px, -rShaft);
    ctx.lineTo(tip, -rEnd);
    ctx.quadraticCurveTo(tip + rEnd * 1.15, 0, tip, rEnd);
    ctx.lineTo(px, rShaft);
    ctx.bezierCurveTo(px * 0.55, rShaft, px * 0.28, rMuzzle * 1.1, 0, rMuzzle);
    ctx.closePath();
  }

  function runRailgun(payload: EffectsExecutePayload): void {
    const layer = createLayer('railgun');
    const unit = clamp(payload.unit, 0.55, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    const totalMs = clamp(payload.durationMs, 900, 6000);
    const coinMs = railgunCoinMs(totalMs);
    const freezeSec = Math.min(0.05, RAILGUN_IGNITE_FREEZE_MS / 1000);
    const total = totalMs / 1000;
    const coinSec = coinMs / 1000;
    const tossEnd = coinSec * RAILGUN_COIN_TOSS_RATIO;
    const blastWindow = Math.max(0.42, total - coinSec);

    const launch = railgunLaunchPoint(payload);
    const origin = { x: payload.origin.x, y: payload.origin.y };
    const side = payload.facing === 'left' ? -1 : 1;
    const rawTarget = {
      x: clamp(payload.target.x, 0, payload.width),
      y: clamp(payload.target.y, 0, payload.height),
    };
    let dir = { x: rawTarget.x - launch.x, y: rawTarget.y - launch.y };
    const rawDist = Math.hypot(dir.x, dir.y);
    let beamLen: number;
    let hit: Point;
    if (!Number.isFinite(rawDist) || rawDist < 28) {
      dir = { x: side, y: 0 };
      beamLen = Math.max(260, rayExit(launch, dir, payload.width, payload.height));
      hit = { x: launch.x + dir.x * beamLen, y: launch.y + dir.y * beamLen };
    } else {
      dir = { x: dir.x / rawDist, y: dir.y / rawDist };
      beamLen = rawDist;
      hit = rawTarget;
    }
    const angleRad = Math.atan2(dir.y, dir.x);
    const shortFactor = clamp(beamLen / (260 * unit), 0.58, 1);
    const widthScale = (0.86 + 0.36 * charge) * shortFactor;
    const coinRadius = clamp(13.5 * unit, 9.5, 19);

    const canvas = document.createElement('canvas');
    canvas.className = 'lp-railgun-canvas';
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    canvas.width = Math.max(1, Math.round(payload.width * dpr));
    canvas.height = Math.max(1, Math.round(payload.height * dpr));
    canvas.style.width = `${payload.width}px`;
    canvas.style.height = `${payload.height}px`;
    layer.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      layer.remove();
      return;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const coinSprite = buildRailgunCoinCanvas(128);
    const particles: RgParticle[] = [];
    const trailHistory: Point[] = [];

    const machCount = clamp(Math.round(beamLen / (92 * unit)), 3, 9);
    const machRings: RgMachRing[] = [];
    for (let i = 0; i < machCount; i += 1) {
      const frac = machCount === 1 ? 0.14 : 0.045 + (i / (machCount - 1)) * 0.85;
      const isMuzzle = i === 0 || (i === 1 && beamLen > 320 * unit);
      machRings.push({
        baseX: beamLen * frac,
        triggerAt: frac * 0.056,
        isMuzzle,
        maxRy: ((isMuzzle ? 92 : 60 + (1 - frac) * 26) + 18 * charge) * unit * shortFactor,
        life: isMuzzle ? 0.72 : 0.62,
        drift: (isMuzzle ? 14 : 34) * unit,
      });
    }

    const striations = Array.from({ length: 14 }, (_, i) => ({
      offset: i / 14 + Math.random() * 0.05,
      yFrac: rand(-0.78, 0.78),
      speed: rand(1.9, 3.6),
      lenFrac: rand(0.1, 0.24),
      width: rand(1.6, 3.6) * unit,
      bright: rand(0.45, 0.95),
    }));

    let chargeBolts: RgBolt[] = [];
    let beamBolts: RgBolt[] = [];
    let nextChargeBoltAt = 0;
    let nextBeamBoltAt = 0;
    let blastStarted = false;
    let tossSparkAcc = 0;
    let inwardAcc = 0;
    let collapseEmbersSpawned = false;
    let strayBurst1 = false;
    let strayBurst2 = false;

    const refreshChargeBolts = (p: number): void => {
      chargeBolts = [];
      const anchors: Point[] = [
        { x: origin.x + side * 44 * unit, y: origin.y - 26 * unit },
        { x: origin.x + side * 66 * unit, y: origin.y - 4 * unit },
        { x: origin.x + side * 52 * unit, y: origin.y + 18 * unit },
      ];
      for (const a of anchors) {
        chargeBolts.push(buildRgBolt(a.x, a.y, launch.x, launch.y, 4, (11 + 8 * p) * unit, 0.35));
      }
      const ringCount = p > 0.45 ? 3 : 2;
      const ringR = (28 + 20 * (1 - p)) * unit;
      for (let i = 0; i < ringCount; i += 1) {
        const a0 = rand(0, Math.PI * 2);
        const a1 = a0 + rand(1.1, 2.2);
        chargeBolts.push(
          buildRgBolt(
            launch.x + Math.cos(a0) * ringR,
            launch.y + Math.sin(a0) * ringR,
            launch.x + Math.cos(a1) * ringR,
            launch.y + Math.sin(a1) * ringR,
            3,
            8 * unit,
            0.25,
          ),
        );
      }
    };

    const refreshBeamBolts = (intensity: number): void => {
      beamBolts = [];
      const count = Math.max(2, Math.round((3 + 1.8 * charge) * Math.max(0.45, intensity)));
      const spread = (24 + 24 * charge) * unit * shortFactor;
      for (let i = 0; i < count; i += 1) {
        // Alternate top/bottom edges so blue-white arcs frame the orange-gold core dramatically.
        const sideSign = i % 2 === 0 ? -1 : 1;
        const y0 = sideSign * rand(6, 16) * unit * shortFactor;
        const y1 = sideSign * rand(8, 22) * unit * shortFactor;
        const u0 = i < 2 ? 0.01 : rand(0.06, 0.34);
        const u1 = i < 2 ? 0.99 : rand(0.58, 0.96);
        beamBolts.push(
          buildRgBolt(
            beamLen * u0,
            y0,
            beamLen * u1,
            y1,
            clamp(Math.round(3 + beamLen / (300 * unit)), 4, 5),
            spread * rand(0.55, 0.92),
            0.28,
          ),
        );
      }
    };

    const spawnBlastParticles = (): void => {
      const mCount = Math.round(12 + 6 * charge);
      for (let i = 0; i < mCount; i += 1) {
        const a = angleRad + rand(-Math.PI * 0.52, Math.PI * 0.52);
        const spd = rand(180, 520) * unit;
        const r0 = rand(10, 26) * unit;
        particles.push({
          x: launch.x + Math.cos(a) * r0,
          y: launch.y + Math.sin(a) * r0,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: rand(1.4, 2.8) * unit,
          age: 0,
          life: rand(0.26, 0.52),
          gravity: 160 * unit,
          drag: 2.3,
          kind: i % 4 === 0 ? 'cyan' : 'streak',
        });
      }
      const iCount = Math.round(30 + 18 * charge);
      for (let i = 0; i < iCount; i += 1) {
        const forward = i < iCount * 0.48;
        const a = forward ? angleRad + rand(-0.46, 0.46) : rand(0, Math.PI * 2);
        const spd = (forward ? rand(300, 820) : rand(140, 480)) * unit;
        const r0 = rand(12, 32) * unit;
        particles.push({
          x: hit.x + Math.cos(a) * r0,
          y: hit.y + Math.sin(a) * r0,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: rand(1.5, 3.2) * unit,
          age: 0,
          life: rand(0.3, 0.78),
          gravity: 220 * unit,
          drag: forward ? 1.9 : 2.3,
          kind: i % 5 === 0 ? 'cyan' : 'streak',
        });
      }
      const axisCount = Math.round(28 + 18 * charge);
      const px = -dir.y;
      const py = dir.x;
      for (let i = 0; i < axisCount; i += 1) {
        const u = rand(0.04, 0.98);
        const perp = rand(-1, 1) * 20 * widthScale * unit;
        particles.push({
          x: launch.x + dir.x * beamLen * u + px * perp,
          y: launch.y + dir.y * beamLen * u + py * perp,
          vx: dir.x * rand(15, 95) * unit + px * rand(-65, 65) * unit,
          vy: dir.y * rand(15, 95) * unit + py * rand(-65, 65) * unit - rand(10, 45) * unit,
          size: rand(1.8, 4.2) * unit,
          age: 0,
          life: rand(0.45, Math.min(1.25, blastWindow * 0.95)),
          gravity: rand(140, 260) * unit,
          drag: 1.5,
          kind: 'ember',
        });
      }
    };

    const spawnCollapseEmbers = (): void => {
      const count = Math.round(48 + 26 * charge);
      const px = -dir.y;
      const py = dir.x;
      for (let i = 0; i < count; i += 1) {
        const u = rand(0.02, 1.0);
        const bx = launch.x + dir.x * beamLen * u;
        const by = launch.y + dir.y * beamLen * u;
        if (i % 5 === 0) {
          particles.push({
            x: bx + px * rand(-14, 14) * unit,
            y: by + py * rand(-14, 14) * unit,
            vx: rand(-18, 18) * unit,
            vy: rand(-48, -18) * unit,
            size: rand(18, 36) * unit,
            age: 0,
            life: rand(0.42, 0.72),
            gravity: -22 * unit,
            drag: 1.4,
            kind: 'haze',
          });
        } else {
          particles.push({
            x: bx + px * rand(-12, 12) * unit,
            y: by + py * rand(-12, 12) * unit,
            vx: rand(-58, 58) * unit + dir.x * rand(12, 62) * unit,
            vy: rand(-92, 14) * unit,
            size: rand(2.2, 4.8) * unit,
            age: 0,
            life: rand(0.45, 0.92),
            gravity: rand(165, 270) * unit,
            drag: 1.3,
            kind: 'ember',
          });
        }
      }
    };

    const updateAndDrawParticles = (dt: number): void => {
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const pt = particles[i];
        pt.age += dt;
        if (pt.age >= pt.life) {
          particles.splice(i, 1);
          continue;
        }
        const t = pt.age / pt.life;
        if (pt.kind === 'inward' && pt.sx !== undefined && pt.sy !== undefined && pt.tx !== undefined && pt.ty !== undefined) {
          const ease = t * t;
          const x = pt.sx + (pt.tx - pt.sx) * ease;
          const y = pt.sy + (pt.ty - pt.sy) * ease;
          const a = Math.sin(t * Math.PI);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(124, 232, 255, ${(0.9 * a).toFixed(3)})`;
          ctx.lineWidth = pt.size;
          ctx.beginPath();
          ctx.moveTo(x - (pt.tx - pt.sx) * 0.14 * (1 - t), y - (pt.ty - pt.sy) * 0.14 * (1 - t));
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const damp = Math.exp(-pt.drag * dt);
        pt.vx *= damp;
        pt.vy = pt.vy * damp + pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;

        if (pt.kind === 'haze') {
          const a = Math.sin(t * Math.PI) * 0.16;
          const r = pt.size * (0.65 + 0.8 * t);
          const hg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
          hg.addColorStop(0, `rgba(255, 194, 112, ${a.toFixed(3)})`);
          hg.addColorStop(1, 'rgba(255, 128, 42, 0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        const fade = Math.pow(1 - t, 1.35);
        if (pt.kind === 'cyan') {
          const speed = Math.hypot(pt.vx, pt.vy);
          const tail = clamp(speed * 0.04, 4, 26 * unit);
          const nx = speed > 1 ? pt.vx / speed : 1;
          const ny = speed > 1 ? pt.vy / speed : 0;
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = `rgba(16, 98, 224, ${(0.55 * fade).toFixed(3)})`;
          ctx.lineWidth = pt.size * 1.4;
          ctx.beginPath();
          ctx.moveTo(pt.x - nx * tail, pt.y - ny * tail);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(220, 250, 255, ${(0.95 * fade).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.9, pt.size * 0.72);
          ctx.beginPath();
          ctx.moveTo(pt.x - nx * tail, pt.y - ny * tail);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const spd = Math.hypot(pt.vx, pt.vy);
        const nx = spd > 1 ? pt.vx / spd : 0;
        const ny = spd > 1 ? pt.vy / spd : 1;
        const colCore =
          t < 0.25
            ? `rgba(255, 252, 224, ${fade.toFixed(3)})`
            : t < 0.58
              ? `rgba(255, 212, 82, ${fade.toFixed(3)})`
              : `rgba(255, 118, 24, ${fade.toFixed(3)})`;
        const colGlow =
          t < 0.45
            ? `rgba(255, 152, 28, ${(fade * 0.65).toFixed(3)})`
            : `rgba(228, 62, 0, ${(fade * 0.55).toFixed(3)})`;

        if (pt.kind === 'ember') {
          // Luminous floating molten droplet with soft amber halo (zero dark outline!).
          const er = Math.max(1.2, pt.size * (1.2 - 0.35 * t));
          const eg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, er * 3.1);
          eg.addColorStop(0, colCore);
          eg.addColorStop(0.32, colGlow);
          eg.addColorStop(1, 'rgba(255, 86, 0, 0)');
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, er * 3.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          // Tiny saturated amber center for pure-white wallpaper contrast.
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = `rgba(232, 108, 12, ${(fade * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(0.9, er * 0.62), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Razor-sharp tapered directional spark dart (bright head → 0px tail).
          const tailLen = clamp(spd * 0.056, 8, 48 * unit);
          const tx = pt.x - nx * tailLen;
          const ty = pt.y - ny * tailLen;
          const px = -ny * pt.size * 0.68;
          const py = nx * pt.size * 0.68;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const sg = ctx.createLinearGradient(tx, ty, pt.x, pt.y);
          sg.addColorStop(0, 'rgba(255, 92, 0, 0)');
          sg.addColorStop(0.58, colGlow);
          sg.addColorStop(1, colCore);
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(pt.x - nx * pt.size * 0.4 + px, pt.y - ny * pt.size * 0.4 + py);
          ctx.lineTo(pt.x + nx * pt.size * 0.6, pt.y + ny * pt.size * 0.6);
          ctx.lineTo(pt.x - nx * pt.size * 0.4 - px, pt.y - ny * pt.size * 0.4 - py);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    };

    const startTs = performance.now();
    addTask(
      startTs,
      (elapsed, dt) => {
        if (elapsed >= total) return false;
        ctx.clearRect(0, 0, payload.width, payload.height);

        const globalFadeTail = Math.min(0.24, total * 0.14);
        const globalAlpha = elapsed > total - globalFadeTail ? clamp((total - elapsed) / globalFadeTail, 0, 1) : 1;
        canvas.style.opacity = globalAlpha.toFixed(3);

        // ================= ACT 1: COIN FLICK & 3D FLIP =================
        if (elapsed < tossEnd) {
          const p = clamp(elapsed / tossEnd, 0, 1);
          const lift = (96 + 18 * charge) * unit;
          const arc = Math.sin(Math.PI * Math.pow(p, 0.85));
          const x = launch.x + dir.x * 24 * unit * arc;
          const y = launch.y - lift * arc;
          const spin = p * Math.PI * 7.0;
          const tilt = (p * 0.45 - 0.2) * side;

          trailHistory.push({ x, y });
          if (trailHistory.length > 24) trailHistory.shift();
          if (trailHistory.length >= 2) {
            for (let i = 1; i < trailHistory.length; i += 1) {
              const u = i / trailHistory.length;
              const p0 = trailHistory[i - 1];
              const p1 = trailHistory[i];
              ctx.save();
              ctx.strokeStyle = `rgba(218, 120, 8, ${(u * 0.56).toFixed(3)})`;
              ctx.lineWidth = (2.2 + 8.5 * u) * unit;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();

              ctx.globalCompositeOperation = 'lighter';
              ctx.strokeStyle = `rgba(255, 244, 186, ${(u * 0.95).toFixed(3)})`;
              ctx.lineWidth = (1.1 + 3.6 * u) * unit;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
              ctx.restore();
            }
          }

          if (elapsed < 0.34) {
            const fp = elapsed / 0.34;
            const ringR = (14 + 46 * (1 - Math.pow(1 - fp, 3))) * unit;
            ctx.save();
            ctx.strokeStyle = `rgba(255, 224, 120, ${((1 - fp) * 0.94).toFixed(3)})`;
            ctx.lineWidth = 3.2 * (1 - fp * 0.55) * unit;
            ctx.beginPath();
            ctx.arc(launch.x, launch.y, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            drawStarburst(
              ctx,
              launch.x,
              launch.y,
              (42 + 18 * (1 - fp)) * unit,
              Math.PI * 0.1 * fp,
              Math.pow(1 - fp, 1.25),
              true,
              1.4,
            );
          }

          tossSparkAcc += dt;
          if (tossSparkAcc >= 0.045) {
            tossSparkAcc = 0;
            particles.push({
              x: x + rand(-6, 6) * unit,
              y: y + rand(-6, 6) * unit,
              vx: rand(-26, 26) * unit,
              vy: rand(-12, 26) * unit,
              size: rand(1.4, 2.5) * unit,
              age: 0,
              life: rand(0.22, 0.36),
              gravity: 90 * unit,
              drag: 2.2,
              kind: 'ember',
            });
          }

          draw3DCoin(ctx, coinSprite, x, y, coinRadius * (1.0 - 0.06 * arc + 0.04 * p), spin, tilt, 0.16 * p);
          updateAndDrawParticles(dt);
          return true;
        }

        // ================= ACT 2: EM LOCK & 32ms HITSTOP FREEZE =================
        if (elapsed < coinSec) {
          const p = clamp((elapsed - tossEnd) / Math.max(0.05, coinSec - tossEnd), 0, 1);
          const inFreeze = elapsed >= coinSec - freezeSec;
          const jitter = inFreeze ? 0.5 * unit : (0.5 + 2.6 * Math.pow(p, 1.4)) * unit;
          const cx = launch.x + rand(-jitter, jitter);
          const cy = launch.y + rand(-jitter, jitter) * 0.7;

          if (trailHistory.length >= 2 && p < 0.35) {
            const tf = 1 - p / 0.35;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(255, 226, 134, ${(tf * 0.5).toFixed(3)})`;
            ctx.lineWidth = 2.6 * unit;
            tracePolyline(ctx, trailHistory);
            ctx.stroke();
            ctx.restore();
          }

          const outerR = Math.max(15 * unit, (66 - 48 * Math.pow(p, 0.74)) * unit) * (inFreeze ? 0.88 : 1);
          const innerR = Math.max(10 * unit, (36 - 21 * p) * unit) * (inFreeze ? 0.84 : 1);
          ctx.save();
          ctx.translate(launch.x, launch.y);

          ctx.rotate(elapsed * 7.5);
          ctx.setLineDash([12 * unit, 7 * unit]);
          ctx.strokeStyle = `rgba(16, 76, 198, ${(0.55 * (0.35 + 0.65 * p)).toFixed(3)})`;
          ctx.lineWidth = 4.6 * unit;
          ctx.beginPath();
          ctx.arc(0, 0, outerR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(66, 212, 255, ${(0.95 * (0.35 + 0.65 * p)).toFixed(3)})`;
          ctx.lineWidth = 2.2 * unit;
          ctx.beginPath();
          ctx.arc(0, 0, outerR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.rotate(-elapsed * 18.0);
          ctx.setLineDash([7 * unit, 5 * unit]);
          ctx.strokeStyle = `rgba(255, 224, 128, ${(0.96 * (0.4 + 0.6 * p)).toFixed(3)})`;
          ctx.lineWidth = 1.9 * unit;
          ctx.beginPath();
          ctx.arc(0, 0, innerR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          inwardAcc += dt;
          if (inwardAcc >= 0.028) {
            inwardAcc = 0;
            const a = rand(0, Math.PI * 2);
            const r0 = (56 + 24 * (1 - p)) * unit;
            particles.push({
              x: launch.x + Math.cos(a) * r0,
              y: launch.y + Math.sin(a) * r0,
              sx: launch.x + Math.cos(a) * r0,
              sy: launch.y + Math.sin(a) * r0,
              tx: launch.x,
              ty: launch.y,
              vx: 0,
              vy: 0,
              size: rand(1.3, 2.4) * unit,
              age: 0,
              life: rand(0.12, 0.2),
              gravity: 0,
              drag: 0,
              kind: 'inward',
            });
          }

          if (elapsed >= nextChargeBoltAt) {
            nextChargeBoltAt = elapsed + 0.036;
            refreshChargeBolts(p);
          }
          for (const bolt of chargeBolts) {
            drawRgBolt(ctx, bolt, (1.3 + 0.8 * p) * unit, 0.52 + 0.48 * p);
          }

          draw3DCoin(
            ctx,
            coinSprite,
            cx,
            cy,
            coinRadius * (1.06 + 0.14 * p + (inFreeze ? -0.1 : 0)),
            Math.PI * 7 + p * Math.PI * 9,
            Math.sin(elapsed * 44) * 0.08 * p,
            0.3 + 0.7 * p,
          );

          drawStarburst(
            ctx,
            launch.x,
            launch.y,
            (22 + 54 * Math.pow(p, 1.4) + (inFreeze ? 32 : 0)) * unit,
            p * 1.1,
            inFreeze ? 1.0 : 0.25 + 0.7 * p,
            false,
            1.4,
          );
          updateAndDrawParticles(dt);
          return true;
        }

        // ================= ACT 3 & ACT 4: IGNITION, MACH BEAM, COLLAPSE & EMBERS =================
        if (!blastStarted) {
          blastStarted = true;
          particles.length = 0;
          spawnBlastParticles();
          refreshBeamBolts(1);
          nextBeamBoltAt = elapsed + 0.038;
        }

        const since = elapsed - coinSec;
        const blastFrac = clamp(since / blastWindow, 0, 1);
        const extendP = clamp(since / 0.058, 0, 1);
        const extendEase = 1 - Math.pow(1 - extendP, 3);
        const activeLen = beamLen * extendEase;

        const collapseT = smoothstep(0.65, 0.93, blastFrac);
        const beamVisible = blastFrac < 0.94;
        const pinch = beamVisible ? Math.max(0.035, 1 - Math.pow(collapseT, 1.15)) : 0;
        const flicker = 0.94 + 0.07 * Math.sin(elapsed * 78) + 0.04 * Math.sin(elapsed * 133);
        const bodyScale = pinch * flicker;
        const beamAlpha = beamVisible ? 1 - smoothstep(0.8, 0.94, blastFrac) : 0;

        if (!collapseEmbersSpawned && blastFrac >= 0.62) {
          collapseEmbersSpawned = true;
          spawnCollapseEmbers();
        }
        if (!strayBurst1 && blastFrac >= 0.78) {
          strayBurst1 = true;
          refreshBeamBolts(0.45);
        }
        if (!strayBurst2 && blastFrac >= 0.9) {
          strayBurst2 = true;
          refreshBeamBolts(0.32);
        }

        if (since < 0.16) {
          const fp = 1 - since / 0.16;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const fg = ctx.createRadialGradient(launch.x, launch.y, 0, launch.x, launch.y, 260 * unit);
          fg.addColorStop(0, `rgba(255, 250, 224, ${(0.68 * fp).toFixed(3)})`);
          fg.addColorStop(0.24, `rgba(255, 174, 48, ${(0.38 * fp).toFixed(3)})`);
          fg.addColorStop(0.55, `rgba(66, 200, 255, ${(0.18 * fp).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(24, 136, 255, 0)');
          ctx.fillStyle = fg;
          ctx.fillRect(0, 0, payload.width, payload.height);
          ctx.restore();
        }

        const activeMach = machRings.map((ring) => {
          const lt = since - ring.triggerAt;
          if (lt <= 0 || lt >= ring.life) return null;
          const p = clamp(lt / ring.life, 0, 1);
          const ease = 1 - Math.pow(1 - p, 2.7);
          const ry = 11 * unit + (ring.maxRy - 11 * unit) * ease;
          const rx = Math.max(4 * unit, ry * (ring.isMuzzle ? 0.34 : 0.28));
          const cx = ring.baseX + ring.drift * ease;
          const a = Math.min(1, p / 0.06) * Math.pow(1 - p, 1.2);
          return { cx, rx, ry, isMuzzle: ring.isMuzzle, alpha: a };
        });

        ctx.save();
        ctx.translate(launch.x, launch.y);
        ctx.rotate(angleRad);

        // 1) Back halves of 3D perspective Mach shockwave rings.
        for (const m of activeMach) {
          if (m) drawMachRingHalf(ctx, m.cx, m.rx, m.ry, false, m.isMuzzle, m.alpha, unit);
        }

        const helixTurns = clamp(beamLen / (175 * unit), 1.4, 5.2);
        const helixAmp = (18 + 10 * charge) * unit * widthScale * (0.45 + 0.55 * pinch);
        const drawHelixHalf = (frontPass: boolean): void => {
          if (beamAlpha <= 0.02 || activeLen < 20) return;
          const hAlpha = beamAlpha * (1 - smoothstep(0.55, 0.9, blastFrac));
          if (hAlpha <= 0.02) return;
          const segs = Math.max(36, Math.min(84, Math.round(activeLen / (10 * unit))));
          for (let h = 0; h < 2; h += 1) {
            const phase = h * Math.PI - elapsed * 26;
            for (let s = 0; s < segs; s += 1) {
              const u0 = s / segs;
              const u1 = (s + 1) / segs;
              const midU = (u0 + u1) * 0.5;
              const angMid = midU * helixTurns * Math.PI * 2 + phase;
              const isFront = Math.cos(angMid) >= 0;
              if (isFront !== frontPass) continue;

              const env0 = Math.pow(Math.sin(clamp(u0, 0, 1) * Math.PI), 0.45);
              const env1 = Math.pow(Math.sin(clamp(u1, 0, 1) * Math.PI), 0.45);
              const x0 = activeLen * u0;
              const y0 = Math.sin(u0 * helixTurns * Math.PI * 2 + phase) * helixAmp * env0;
              const x1 = activeLen * u1;
              const y1 = Math.sin(u1 * helixTurns * Math.PI * 2 + phase) * helixAmp * env1;

              const depthOp = frontPass ? 1.0 : 0.48;
              ctx.save();
              ctx.globalCompositeOperation = 'source-over';
              ctx.strokeStyle = `rgba(12, 72, 198, ${(0.46 * hAlpha * depthOp).toFixed(3)})`;
              ctx.lineWidth = 4.6 * unit;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.stroke();

              ctx.globalCompositeOperation = 'lighter';
              ctx.strokeStyle = `rgba(66, 212, 255, ${(0.84 * hAlpha * depthOp).toFixed(3)})`;
              ctx.lineWidth = 3.1 * unit;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.stroke();

              ctx.strokeStyle = `rgba(232, 252, 255, ${(0.98 * hAlpha * depthOp).toFixed(3)})`;
              ctx.lineWidth = 1.25 * unit;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.stroke();
              ctx.restore();
            }
          }
        };

        // 2) Back segments of blue-white electromagnetic helices.
        drawHelixHalf(false);

        // 3) Main orange-gold incandescent plasma beam (faithful Misaka palette).
        if (beamVisible && activeLen > 4) {
          const pinchX = Math.min(activeLen * 0.24, 42 * unit * shortFactor);
          const rBloom = 74 * widthScale * unit * bodyScale;
          const rBase = 48 * widthScale * unit * bodyScale;
          const rOrange = 27 * widthScale * unit * bodyScale;
          const rGold = 15.5 * widthScale * unit * bodyScale;
          const rCore = 8.2 * widthScale * unit * bodyScale;

          // Light-wallpaper-safe deep amber feather (gradient reaches 0 well inside rectangle!).
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          const baseG = ctx.createLinearGradient(0, -rBase, 0, rBase);
          baseG.addColorStop(0, 'rgba(180, 42, 0, 0)');
          baseG.addColorStop(0.18, `rgba(192, 52, 0, ${(0.12 * beamAlpha).toFixed(3)})`);
          baseG.addColorStop(0.36, `rgba(218, 72, 0, ${(0.34 * beamAlpha).toFixed(3)})`);
          baseG.addColorStop(0.5, `rgba(242, 108, 0, ${(0.52 * beamAlpha).toFixed(3)})`);
          baseG.addColorStop(0.64, `rgba(218, 72, 0, ${(0.34 * beamAlpha).toFixed(3)})`);
          baseG.addColorStop(0.82, `rgba(192, 52, 0, ${(0.12 * beamAlpha).toFixed(3)})`);
          baseG.addColorStop(1, 'rgba(180, 42, 0, 0)');
          ctx.fillStyle = baseG;
          traceTaperedBeam(ctx, activeLen, Math.max(4, rBase * 0.34), rBase * 1.15, rBase * 0.96, pinchX * 1.3);
          ctx.fill();
          ctx.restore();

          // Additive feathered molten bloom — pure 0-alpha margin eliminates ANY hard edge!
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const bloomG = ctx.createLinearGradient(0, -rBloom, 0, rBloom);
          bloomG.addColorStop(0, 'rgba(255, 64, 0, 0)');
          bloomG.addColorStop(0.16, `rgba(255, 78, 8, ${(0.08 * beamAlpha).toFixed(3)})`);
          bloomG.addColorStop(0.32, `rgba(255, 118, 16, ${(0.28 * beamAlpha).toFixed(3)})`);
          bloomG.addColorStop(0.5, `rgba(255, 184, 48, ${(0.62 * beamAlpha).toFixed(3)})`);
          bloomG.addColorStop(0.68, `rgba(255, 118, 16, ${(0.28 * beamAlpha).toFixed(3)})`);
          bloomG.addColorStop(0.84, `rgba(255, 78, 8, ${(0.08 * beamAlpha).toFixed(3)})`);
          bloomG.addColorStop(1, 'rgba(255, 64, 0, 0)');
          ctx.fillStyle = bloomG;
          traceTaperedBeam(ctx, activeLen, Math.max(6, rBloom * 0.42), rBloom * 1.1, rBloom, pinchX * 1.35);
          ctx.fill();

          const orangeG = ctx.createLinearGradient(0, -rOrange, 0, rOrange);
          orangeG.addColorStop(0, 'rgba(232, 68, 0, 0)');
          orangeG.addColorStop(0.22, `rgba(238, 78, 0, ${(0.76 * beamAlpha).toFixed(3)})`);
          orangeG.addColorStop(0.5, `rgba(255, 160, 32, ${beamAlpha.toFixed(3)})`);
          orangeG.addColorStop(0.78, `rgba(238, 78, 0, ${(0.76 * beamAlpha).toFixed(3)})`);
          orangeG.addColorStop(1, 'rgba(232, 68, 0, 0)');
          ctx.fillStyle = orangeG;
          traceTaperedBeam(ctx, activeLen, Math.max(3, rOrange * 0.36), rOrange * 1.12, rOrange * 0.86, pinchX);
          ctx.fill();

          const goldG = ctx.createLinearGradient(0, -rGold, 0, rGold);
          goldG.addColorStop(0, 'rgba(255, 172, 24, 0)');
          goldG.addColorStop(0.24, `rgba(255, 214, 92, ${(0.92 * beamAlpha).toFixed(3)})`);
          goldG.addColorStop(0.5, `rgba(255, 248, 212, ${beamAlpha.toFixed(3)})`);
          goldG.addColorStop(0.76, `rgba(255, 214, 92, ${(0.92 * beamAlpha).toFixed(3)})`);
          goldG.addColorStop(1, 'rgba(255, 172, 24, 0)');
          ctx.fillStyle = goldG;
          traceTaperedBeam(ctx, activeLen, Math.max(2, rGold * 0.42), rGold * 1.08, rGold * 0.84, pinchX * 0.82);
          ctx.fill();

          const coreG = ctx.createLinearGradient(0, -rCore, 0, rCore);
          coreG.addColorStop(0, 'rgba(255, 248, 224, 0)');
          coreG.addColorStop(0.26, `rgba(255, 252, 232, ${(0.96 * beamAlpha).toFixed(3)})`);
          coreG.addColorStop(0.5, `rgba(255, 255, 255, ${beamAlpha.toFixed(3)})`);
          coreG.addColorStop(0.74, `rgba(255, 252, 232, ${(0.96 * beamAlpha).toFixed(3)})`);
          coreG.addColorStop(1, 'rgba(255, 248, 224, 0)');
          ctx.fillStyle = coreG;
          traceTaperedBeam(ctx, activeLen, Math.max(1.5, rCore * 0.46), rCore * 1.05, rCore * 0.82, pinchX * 0.68);
          ctx.fill();

          for (const st of striations) {
            const headU = ((st.offset + elapsed * st.speed) % 1.25) - 0.12;
            const tailU = headU - st.lenFrac;
            const x0 = Math.max(0, tailU * activeLen);
            const x1 = Math.min(activeLen, headU * activeLen);
            if (x1 - x0 < 6) continue;
            const sy = st.yFrac * rGold * 0.92;
            const sg = ctx.createLinearGradient(x0, sy, x1, sy);
            sg.addColorStop(0, 'rgba(255, 208, 89, 0)');
            sg.addColorStop(0.5, `rgba(255, 248, 214, ${(st.bright * beamAlpha * 0.72).toFixed(3)})`);
            sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.strokeStyle = sg;
            ctx.lineWidth = Math.max(0.8, st.width * pinch);
            ctx.beginPath();
            ctx.moveTo(x0, sy);
            ctx.lineTo(x1, sy);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 4) Front segments of blue-white electromagnetic helices.
        drawHelixHalf(true);

        // 5) Front halves of 3D perspective Mach shockwave rings.
        for (const m of activeMach) {
          if (m) drawMachRingHalf(ctx, m.cx, m.rx, m.ry, true, m.isMuzzle, m.alpha, unit);
        }

        // 6) Molten coin comet warhead blasting along the beam tip.
        if (since < 0.088) {
          const cp = clamp(since / 0.088, 0, 1);
          const ce = 1 - Math.pow(1 - cp, 2.5);
          const cx = Math.min(beamLen + 14 * unit, beamLen * ce * 1.04);
          const tailL = Math.min(cx + 18 * unit, 118 * unit);
          const cw = (11 + 5 * (1 - cp)) * unit;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const cg = ctx.createLinearGradient(cx - tailL, 0, cx + cw * 1.4, 0);
          cg.addColorStop(0, 'rgba(232, 72, 0, 0)');
          cg.addColorStop(0.5, 'rgba(255, 180, 48, 0.86)');
          cg.addColorStop(1, 'rgba(255, 255, 255, 1)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.moveTo(cx - tailL, 0);
          ctx.lineTo(cx, -cw * 0.65);
          ctx.quadraticCurveTo(cx + cw * 1.5, 0, cx, cw * 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 7) Live midpoint-displacement fractal blue-white lightning arcs wrapping the shaft.
        if (elapsed >= nextBeamBoltAt && blastFrac < 0.96) {
          nextBeamBoltAt = elapsed + 0.038;
          refreshBeamBolts(blastFrac < 0.65 ? 1 : 0.42);
        }
        const boltAlpha =
          blastFrac < 0.66
            ? 0.96
            : blastFrac < 0.8
              ? 0.72 * (1 - (blastFrac - 0.66) / 0.14)
              : blastFrac < 0.95 && Math.sin(elapsed * 55) > 0.15
                ? 0.46 * (1 - (blastFrac - 0.8) / 0.15)
                : 0;
        if (boltAlpha > 0.02) {
          for (const bolt of beamBolts) {
            drawRgBolt(ctx, bolt, 1.55 * unit * shortFactor, boltAlpha);
          }
        }

        ctx.restore();

        // Expanding perspective shockwave rings at impact point.
        for (let i = 0; i < 3; i += 1) {
          const lt = since - i * 0.068 - 0.02;
          if (lt <= 0 || lt >= 0.48) continue;
          const rp = lt / 0.48;
          const ease = 1 - Math.pow(1 - rp, 2.5);
          const rr = (16 + (86 + 26 * charge) * ease) * unit * shortFactor;
          const ra = (1 - rp) * 0.92;
          ctx.save();
          ctx.translate(hit.x, hit.y);
          ctx.rotate(angleRad);
          ctx.strokeStyle =
            i === 0
              ? `rgba(198, 62, 0, ${(ra * 0.48).toFixed(3)})`
              : `rgba(16, 86, 208, ${(ra * 0.44).toFixed(3)})`;
          ctx.lineWidth = (5.2 - 2.4 * rp) * unit;
          ctx.beginPath();
          ctx.ellipse(0, 0, rr * 0.45, rr, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle =
            i === 0
              ? `rgba(255, 224, 128, ${ra.toFixed(3)})`
              : `rgba(124, 232, 255, ${ra.toFixed(3)})`;
          ctx.lineWidth = (2.4 - 1.1 * rp) * unit;
          ctx.beginPath();
          ctx.ellipse(0, 0, rr * 0.45, rr, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Anisotropic starburst flares at muzzle & impact.
        if (beamVisible) {
          const muzzlePulse = 0.85 + 0.15 * Math.sin(elapsed * 52);
          const mFade = 1 - smoothstep(0.58, 0.92, blastFrac);
          const initialKick = since < 0.12 ? 1.45 - (since / 0.12) * 0.45 : 1;
          drawStarburst(
            ctx,
            launch.x,
            launch.y,
            (58 + 26 * charge) * unit * shortFactor * muzzlePulse * initialKick,
            angleRad,
            mFade,
            true,
            1.75,
          );
          if (extendP > 0.35) {
            const impactKick = since < 0.18 ? 1.4 - (since / 0.18) * 0.4 : 1;
            drawStarburst(
              ctx,
              hit.x,
              hit.y,
              (74 + 34 * charge) * unit * shortFactor * muzzlePulse * impactKick,
              angleRad + Math.PI * 0.25,
              mFade * clamp((extendP - 0.35) / 0.4, 0, 1),
              true,
              1.6,
            );
          }
        }

        updateAndDrawParticles(dt);
        return true;
      },
      () => {
        particles.length = 0;
        trailHistory.length = 0;
        chargeBolts = [];
        beamBolts = [];
        canvas.remove();
        layer.remove();
      },
    );
  }

  /* ---------- Fireworks: 60fps high-DPI multi-shell canvas engine ---------- */

  function fireworkArcControl(origin: Point, target: Point, dist: number): Point {
    const safeDist = Number.isFinite(dist) ? dist : Math.hypot(target.x - origin.x, target.y - origin.y);
    const lift = clamp(safeDist * 0.28 + 44, 68, 220);
    return {
      x: origin.x + (target.x - origin.x) * 0.42,
      y: Math.min(origin.y, target.y) - lift,
    };
  }

  type FwStyle = 'chrysanthemum' | 'willow' | 'peonyCrackle' | 'easterEgg';

  interface FwRgb {
    r: number;
    g: number;
    b: number;
  }

  interface FwPalette {
    a: FwRgb;
    b: FwRgb;
  }

  const FW_CHRYS_PALETTES: readonly FwPalette[] = [
    { a: { r: 255, g: 82, b: 102 }, b: { r: 255, g: 214, b: 102 } }, // coral-red -> gold
    { a: { r: 255, g: 122, b: 192 }, b: { r: 226, g: 242, b: 255 } }, // sakura-pink -> silver
    { a: { r: 54, g: 222, b: 255 }, b: { r: 176, g: 118, b: 255 } }, // cyan -> violet
    { a: { r: 62, g: 236, b: 152 }, b: { r: 255, g: 208, b: 92 } }, // jade -> warm gold
    { a: { r: 255, g: 144, b: 56 }, b: { r: 255, g: 238, b: 152 } }, // tangerine -> pale gold
  ];

  const FW_PEONY_PALETTES: readonly FwPalette[] = [
    { a: { r: 255, g: 72, b: 138 }, b: { r: 255, g: 214, b: 98 } }, // magenta inner + gold outer
    { a: { r: 58, g: 198, b: 255 }, b: { r: 255, g: 232, b: 146 } }, // azure inner + gold outer
    { a: { r: 255, g: 112, b: 68 }, b: { r: 232, g: 246, b: 255 } }, // vermilion inner + silver outer
    { a: { r: 168, g: 104, b: 255 }, b: { r: 255, g: 204, b: 86 } }, // amethyst inner + gold outer
  ];

  const FW_WILLOW_GOLD: FwRgb = { r: 255, g: 208, b: 92 };
  const FW_WILLOW_AMBER: FwRgb = { r: 240, g: 138, b: 42 };
  const FW_HEART_PINK: FwRgb = { r: 255, g: 94, b: 148 };
  const FW_HEART_GOLD: FwRgb = { r: 255, g: 216, b: 118 };
  const FW_PIG_PINK: FwRgb = { r: 255, g: 142, b: 168 };
  const FW_PIG_SNOUT: FwRgb = { r: 255, g: 102, b: 122 };
  const FW_PIG_DARK: FwRgb = { r: 92, g: 52, b: 60 };

  function lerpRgb(c1: FwRgb, c2: FwRgb, t: number): FwRgb {
    const u = clamp(t, 0, 1);
    return {
      r: Math.round(c1.r + (c2.r - c1.r) * u),
      g: Math.round(c1.g + (c2.g - c1.g) * u),
      b: Math.round(c1.b + (c2.b - c1.b) * u),
    };
  }

  function rgbStr(c: FwRgb, a: number): string {
    return `rgba(${c.r},${c.g},${c.b},${clamp(a, 0, 1).toFixed(3)})`;
  }

  interface FwStar {
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    drag: number;
    gravity: number;
    size: number;
    cStart: FwRgb;
    cEnd: FwRgb;
    colorShift: boolean;
    depth: number; // 0.65..1.18 for subtle 3D sphere shading
    twinkleFreq: number;
    twinklePhase: number;
    willowDust: boolean;
    dustCooldown: number;
    crackleAt: number; // >0 pops into secondary micro-sparks
    crackled: boolean;
    maxTrail: number;
    trail: Point[];
    darkCore: boolean;
  }

  interface FwEmber {
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    size: number;
    color: FwRgb;
    gravity: number;
    strobe: boolean;
    phase: number;
  }

  interface FwRing {
    x: number;
    y: number;
    age: number;
    life: number;
    maxRadius: number;
    color: FwRgb;
  }

  interface FwShell {
    delay: number;
    ascent: number;
    start: Point;
    ctrl: Point;
    burst: Point;
    style: FwStyle;
    paletteIdx: number;
    burstScale: number;
    eggKind: 'heart' | 'pig';
    detonated: boolean;
    detonateAt: number;
    emberCooldown: number;
  }

  function bezierPt(p0: Point, p1: Point, p2: Point, t: number): Point {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  }

  function runFirework(payload: EffectsExecutePayload): void {
    const layer = createLayer('firework');
    const unit = clamp(payload.unit, 0.55, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    const totalMs = clamp(payload.durationMs, 1600, 4600);
    const configuredCount = payload.count > 0 ? payload.count : 3;
    const schedule = fireworkShellSchedule(configuredCount, charge, totalMs);
    const width = payload.width;
    const height = payload.height;

    const canvas = document.createElement('canvas');
    canvas.className = 'lp-firework-canvas';
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    layer.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      layer.remove();
      return;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const side = payload.facing === 'left' ? -1 : 1;
    const launchOrigin: Point = {
      x: payload.origin.x + side * 24 * unit,
      y: payload.origin.y - 12 * unit,
    };

    const padX = Math.min(90, Math.max(24, width * 0.08));
    const padTop = Math.min(96, Math.max(28, height * 0.09));
    const padBottom = Math.min(110, Math.max(40, height * 0.14));
    const clampBurst = (p: Point): Point => ({
      x: clamp(p.x, padX, Math.max(padX, width - padX)),
      y: clamp(p.y, padTop, Math.max(padTop, height - padBottom)),
    });

    const primaryTarget = clampBurst(payload.target);
    const baseStyles: FwStyle[] = ['chrysanthemum', 'peonyCrackle', 'willow'];
    // Shuffle the starting style slightly while keeping salvos richly varied.
    const styleOffset = Math.floor(Math.random() * baseStyles.length);
    const hasEasterEgg = schedule.length >= 2 && Math.random() < 0.22;
    const eggSlot = hasEasterEgg ? 1 + Math.floor(Math.random() * (schedule.length - 1)) : -1;
    const paletteSeed = Math.floor(Math.random() * FW_CHRYS_PALETTES.length);

    const shells: FwShell[] = schedule.map((timing, i) => {
      let burst: Point;
      if (i === 0) {
        burst = primaryTarget;
      } else {
        const ringDir = i % 2 === 1 ? -1 : 1;
        const tier = Math.ceil(i / 2);
        const spreadX = ringDir * (105 + tier * 58 + rand(-22, 28)) * clamp(width / 1280, 0.72, 1.35);
        const spreadY = (-42 + (tier - 1) * 26 + rand(-34, 48)) * clamp(height / 720, 0.72, 1.25);
        burst = clampBurst({ x: primaryTarget.x + spreadX, y: primaryTarget.y + spreadY });
      }
      const dist = Math.hypot(burst.x - launchOrigin.x, burst.y - launchOrigin.y);
      const ctrl = fireworkArcControl(launchOrigin, burst, dist);
      const style: FwStyle =
        i === eggSlot ? 'easterEgg' : baseStyles[(styleOffset + i) % baseStyles.length];
      return {
        delay: timing.delayMs / 1000,
        ascent: timing.ascentMs / 1000,
        start: launchOrigin,
        ctrl,
        burst,
        style,
        paletteIdx: (paletteSeed + i) % FW_CHRYS_PALETTES.length,
        burstScale: (i === 0 ? 1.0 : rand(0.84, 0.96)) * clamp(unit, 0.85, 1.25),
        eggKind: Math.random() < 0.55 ? 'heart' : 'pig',
        detonated: false,
        detonateAt: -1,
        emberCooldown: 0,
      };
    });

    const stars: FwStar[] = [];
    const embers: FwEmber[] = [];
    const rings: FwRing[] = [];
    const totalSec = totalMs / 1000;
    const maxEndSec = Math.max(
      totalSec + 0.35,
      ...shells.map((s) => s.delay + s.ascent + (s.style === 'willow' ? 2.05 : 1.65)),
    );

    const pushStar = (star: FwStar): void => {
      star.trail.push({ x: star.x, y: star.y });
      stars.push(star);
    };

    const detonateShell = (shell: FwShell, elapsed: number): void => {
      shell.detonated = true;
      shell.detonateAt = elapsed;
      const bx = shell.burst.x;
      const by = shell.burst.y;
      const scale = shell.burstScale * (0.9 + 0.16 * charge);

      const palette =
        shell.style === 'peonyCrackle'
          ? FW_PEONY_PALETTES[shell.paletteIdx % FW_PEONY_PALETTES.length]
          : FW_CHRYS_PALETTES[shell.paletteIdx % FW_CHRYS_PALETTES.length];
      const ringColor =
        shell.style === 'willow'
          ? FW_WILLOW_GOLD
          : shell.style === 'easterEgg'
            ? FW_HEART_PINK
            : palette.a;

      rings.push({
        x: bx,
        y: by,
        age: 0,
        life: 0.28,
        maxRadius: (shell.style === 'willow' ? 86 : 96) * scale,
        color: ringColor,
      });

      // Tiny crisp core spark scatter on detonation.
      for (let k = 0; k < 14; k += 1) {
        const a = rand(0, Math.PI * 2);
        const spd = rand(40, 145) * scale;
        embers.push({
          x: bx,
          y: by,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          age: 0,
          life: rand(0.24, 0.48),
          size: rand(1.6, 2.8) * scale,
          color: k % 2 === 0 ? { r: 255, g: 244, b: 196 } : ringColor,
          gravity: 90,
          strobe: true,
          phase: rand(0, Math.PI * 2),
        });
      }

      if (shell.style === 'chrysanthemum') {
        const n = 62 + Math.floor(Math.random() * 14); // 62..75 stars
        const goldenAngle = Math.PI * (3 - Math.sqrt(5));
        const baseSpeed = 295 * scale;
        for (let i = 0; i < n; i += 1) {
          // Fibonacci sphere projection for crisp 3D fullness.
          const z = 1 - ((i + 0.5) / n) * 2;
          const rad = Math.sqrt(Math.max(0, 1 - z * z));
          const theta = goldenAngle * i + rand(-0.08, 0.08);
          const dirX = Math.cos(theta) * rad;
          const dirY = Math.sin(theta) * rad;
          const speedJitter = rand(0.88, 1.08);
          const depth = clamp(0.72 + (z + 1) * 0.22, 0.68, 1.16);
          pushStar({
            x: bx,
            y: by,
            vx: dirX * baseSpeed * speedJitter,
            vy: dirY * baseSpeed * speedJitter,
            age: 0,
            life: rand(1.22, 1.56),
            drag: 0.964,
            gravity: rand(104, 128),
            size: rand(2.1, 3.0) * scale * depth,
            cStart: palette.a,
            cEnd: palette.b,
            colorShift: true,
            depth,
            twinkleFreq: rand(18, 30),
            twinklePhase: rand(0, Math.PI * 2),
            willowDust: false,
            dustCooldown: 0,
            crackleAt: 0,
            crackled: false,
            maxTrail: 16,
            trail: [],
            darkCore: false,
          });
        }
      } else if (shell.style === 'willow') {
        const n = 46 + Math.floor(Math.random() * 10); // 46..55 long drooping gold filaments
        const baseSpeed = 242 * scale;
        for (let i = 0; i < n; i += 1) {
          const angle = (i / n) * Math.PI * 2 + rand(-0.09, 0.09);
          // Slight hemispherical fullness with gentle variation.
          const ringFactor = i % 3 === 0 ? rand(0.58, 0.82) : rand(0.88, 1.12);
          const spd = baseSpeed * ringFactor;
          pushStar({
            x: bx,
            y: by,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd - 28 * scale,
            age: 0,
            life: rand(1.55, 2.02),
            drag: 0.956,
            gravity: rand(168, 200),
            size: rand(1.9, 2.7) * scale,
            cStart: FW_WILLOW_GOLD,
            cEnd: FW_WILLOW_AMBER,
            colorShift: true,
            depth: rand(0.82, 1.12),
            twinkleFreq: rand(14, 24),
            twinklePhase: rand(0, Math.PI * 2),
            willowDust: true,
            dustCooldown: rand(0.03, 0.08),
            crackleAt: 0,
            crackled: false,
            maxTrail: 22,
            trail: [],
            darkCore: false,
          });
        }
      } else if (shell.style === 'peonyCrackle') {
        // Inner vivid ring.
        const innerN = 26;
        const innerSpd = 178 * scale;
        for (let i = 0; i < innerN; i += 1) {
          const a = (i / innerN) * Math.PI * 2 + rand(-0.04, 0.04);
          pushStar({
            x: bx,
            y: by,
            vx: Math.cos(a) * innerSpd * rand(0.92, 1.06),
            vy: Math.sin(a) * innerSpd * rand(0.92, 1.06),
            age: 0,
            life: rand(1.06, 1.32),
            drag: 0.96,
            gravity: 96,
            size: rand(2.2, 2.9) * scale,
            cStart: palette.a,
            cEnd: lerpRgb(palette.a, { r: 255, g: 245, b: 220 }, 0.45),
            colorShift: true,
            depth: 1.0,
            twinkleFreq: rand(16, 26),
            twinklePhase: rand(0, Math.PI * 2),
            willowDust: false,
            dustCooldown: 0,
            crackleAt: 0,
            crackled: false,
            maxTrail: 12,
            trail: [],
            darkCore: false,
          });
        }
        // Outer contrasting gold/silver ring with crackling secondary micro-sparks.
        const outerN = 36;
        const outerSpd = 312 * scale;
        for (let i = 0; i < outerN; i += 1) {
          const a = (i / outerN) * Math.PI * 2 + rand(-0.035, 0.035);
          const life = rand(1.26, 1.52);
          pushStar({
            x: bx,
            y: by,
            vx: Math.cos(a) * outerSpd * rand(0.94, 1.06),
            vy: Math.sin(a) * outerSpd * rand(0.94, 1.06),
            age: 0,
            life,
            drag: 0.963,
            gravity: 112,
            size: rand(2.1, 2.8) * scale,
            cStart: palette.b,
            cEnd: palette.a,
            colorShift: true,
            depth: 1.06,
            twinkleFreq: rand(22, 34),
            twinklePhase: rand(0, Math.PI * 2),
            willowDust: false,
            dustCooldown: 0,
            crackleAt: life * rand(0.62, 0.78),
            crackled: false,
            maxTrail: 14,
            trail: [],
            darkCore: false,
          });
        }
      } else {
        // Easter egg: crisp recognizable heart OR cute pig silhouette ring!
        const tilt = rand(-0.14, 0.14);
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const rot = (x: number, y: number): Point => ({
          x: x * cosT - y * sinT,
          y: x * sinT + y * cosT,
        });
        const emitShape = (
          x: number,
          y: number,
          cStart: FwRgb,
          cEnd: FwRgb,
          size: number,
          darkCore = false,
        ): void => {
          const r = rot(x, y);
          pushStar({
            x: bx,
            y: by,
            vx: r.x * scale,
            vy: r.y * scale,
            age: 0,
            life: rand(1.38, 1.56),
            drag: 0.948,
            gravity: 34,
            size: size * scale,
            cStart,
            cEnd,
            colorShift: false,
            depth: 1.05,
            twinkleFreq: rand(16, 24),
            twinklePhase: rand(0, Math.PI * 2),
            willowDust: false,
            dustCooldown: 0,
            crackleAt: 0,
            crackled: false,
            maxTrail: 7,
            trail: [],
            darkCore,
          });
        };

        if (shell.eggKind === 'heart') {
          const pts = 34;
          for (let i = 0; i < pts; i += 1) {
            const t = (i / pts) * Math.PI * 2;
            const hx = 16 * Math.pow(Math.sin(t), 3) * 14.5;
            const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 14.5;
            emitShape(hx, hy, i % 2 === 0 ? FW_HEART_PINK : FW_HEART_GOLD, FW_HEART_GOLD, 3.6);
          }
          // Subtle inner sparkle echo.
          for (let i = 0; i < 12; i += 1) {
            const t = (i / 12) * Math.PI * 2;
            const hx = 16 * Math.pow(Math.sin(t), 3) * 7.8;
            const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 7.8;
            emitShape(hx, hy, FW_HEART_GOLD, FW_HEART_PINK, 2.5);
          }
        } else {
          // Cute piggy face: head circle + 2 perky ears + snout oval + 2 eyes.
          for (let i = 0; i < 24; i += 1) {
            const a = (i / 24) * Math.PI * 2;
            emitShape(Math.cos(a) * 170, Math.sin(a) * 146, FW_PIG_PINK, FW_HEART_GOLD, 3.5);
          }
          // Left & right ears.
          for (const ex of [-1, 1]) {
            const earPts: [number, number][] = [
              [ex * 82, -132],
              [ex * 124, -196],
              [ex * 158, -162],
              [ex * 148, -104],
            ];
            for (const [px, py] of earPts) {
              emitShape(px, py, FW_PIG_PINK, FW_PIG_SNOUT, 3.4);
            }
          }
          // Snout oval + two cute nostrils.
          for (let i = 0; i < 10; i += 1) {
            const a = (i / 10) * Math.PI * 2;
            emitShape(Math.cos(a) * 60, 38 + Math.sin(a) * 40, FW_PIG_SNOUT, FW_HEART_PINK, 3.2);
          }
          emitShape(-22, 38, FW_PIG_DARK, FW_PIG_DARK, 3.2, true);
          emitShape(22, 38, FW_PIG_DARK, FW_PIG_DARK, 3.2, true);
          // Eyes.
          emitShape(-68, -28, FW_PIG_DARK, FW_PIG_DARK, 4.0, true);
          emitShape(68, -28, FW_PIG_DARK, FW_PIG_DARK, 4.0, true);
        }
      }
    };

    addTask(
      performance.now(),
      (elapsed, dt) => {
        ctx.clearRect(0, 0, width, height);

        // 1. Update & render ascending shells.
        let pendingShells = 0;
        for (const shell of shells) {
          if (elapsed < shell.delay) {
            pendingShells += 1;
            continue;
          }
          if (!shell.detonated) {
            pendingShells += 1;
            const u = clamp((elapsed - shell.delay) / shell.ascent, 0, 1);
            // Smooth ease-out ballistic feel: zips fast from the pig, decelerates at apex.
            const eased = 1 - Math.pow(1 - u, 2.05);
            const pos = bezierPt(shell.start, shell.ctrl, shell.burst, eased);
            // Sample comet ribbon directly along the analytical quadratic Bézier arc so it stays
            // silky-smooth even if a frame hiccups.
            const trailSpan = Math.min(eased, 0.38);
            const trailSteps = 18;
            let prevPt = bezierPt(shell.start, shell.ctrl, shell.burst, eased - trailSpan);
            for (let i = 1; i <= trailSteps; i += 1) {
              const frac = i / trailSteps;
              const sampleT = eased - trailSpan * (1 - frac);
              const curPt = bezierPt(shell.start, shell.ctrl, shell.burst, sampleT);
              ctx.beginPath();
              ctx.moveTo(prevPt.x, prevPt.y);
              ctx.lineTo(curPt.x, curPt.y);
              ctx.strokeStyle = `rgba(42,18,10,${(frac * 0.24).toFixed(3)})`;
              ctx.lineWidth = 1.8 + frac * 4.0;
              ctx.stroke();

              ctx.strokeStyle = `rgba(255,${Math.round(168 + 72 * frac)},${Math.round(52 + 132 * frac)},${(frac * 0.95).toFixed(3)})`;
              ctx.lineWidth = 1.0 + frac * 3.0;
              ctx.stroke();
              prevPt = curPt;
            }
            // Drifting golden embers trailing behind the rocket.
            shell.emberCooldown -= dt;
            if (shell.emberCooldown <= 0 && u < 0.94) {
              shell.emberCooldown = 0.011;
              embers.push({
                x: pos.x + rand(-2.5, 2.5),
                y: pos.y + rand(-2.5, 2.5),
                vx: rand(-22, 22),
                vy: rand(10, 42),
                age: 0,
                life: rand(0.22, 0.44),
                size: rand(1.1, 2.0),
                color: Math.random() < 0.45 ? { r: 255, g: 242, b: 190 } : FW_WILLOW_GOLD,
                gravity: 115,
                strobe: true,
                phase: rand(0, Math.PI * 2),
              });
            }

            // Glowing comet head.
            const headR = 11 * unit;
            const headGrad = ctx.createRadialGradient(pos.x, pos.y, 0.5, pos.x, pos.y, headR);
            headGrad.addColorStop(0, 'rgba(255,254,244,0.98)');
            headGrad.addColorStop(0.28, 'rgba(255,220,122,0.88)');
            headGrad.addColorStop(0.68, 'rgba(255,144,48,0.28)');
            headGrad.addColorStop(1, 'rgba(255,120,40,0)');
            ctx.fillStyle = headGrad;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, headR, 0, Math.PI * 2);
            ctx.fill();

            if (u >= 1) {
              detonateShell(shell, elapsed);
            }
          }
        }

        // 2. Render brief detonation core flashes (white-gold radial bloom + crisp star glint).
        for (const shell of shells) {
          if (!shell.detonated) continue;
          const dtBurst = elapsed - shell.detonateAt;
          if (dtBurst < 0 || dtBurst > 0.28) continue;
          const u = dtBurst / 0.28;
          const alpha = Math.pow(1 - u, 1.9);
          const radius = (42 + 78 * Math.pow(u, 0.55)) * shell.burstScale;
          const g = ctx.createRadialGradient(shell.burst.x, shell.burst.y, 1, shell.burst.x, shell.burst.y, radius);
          g.addColorStop(0, `rgba(255,255,248,${(alpha * 0.96).toFixed(3)})`);
          g.addColorStop(0.24, `rgba(255,232,148,${(alpha * 0.72).toFixed(3)})`);
          g.addColorStop(0.58, `rgba(255,148,72,${(alpha * 0.24).toFixed(3)})`);
          g.addColorStop(1, 'rgba(255,120,48,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(shell.burst.x, shell.burst.y, radius, 0, Math.PI * 2);
          ctx.fill();

          // Subtle 6-point flare glint during the first 140ms.
          if (dtBurst < 0.14) {
            const gu = 1 - dtBurst / 0.14;
            const len = (24 + 44 * gu) * shell.burstScale;
            ctx.strokeStyle = `rgba(255,252,232,${(gu * 0.9).toFixed(3)})`;
            ctx.lineWidth = 2.0 * gu;
            for (let k = 0; k < 3; k += 1) {
              const a = (k * Math.PI) / 3 + 0.2;
              ctx.beginPath();
              ctx.moveTo(shell.burst.x - Math.cos(a) * len, shell.burst.y - Math.sin(a) * len);
              ctx.lineTo(shell.burst.x + Math.cos(a) * len, shell.burst.y + Math.sin(a) * len);
              ctx.stroke();
            }
          }
        }

        // 3. Update & render expanding shock rings (with refined dark-warm edge for white wallpapers).
        for (let i = rings.length - 1; i >= 0; i -= 1) {
          const ring = rings[i];
          ring.age += dt;
          if (ring.age >= ring.life) {
            rings.splice(i, 1);
            continue;
          }
          const u = ring.age / ring.life;
          const r = ring.maxRadius * (1 - Math.pow(1 - u, 2.4));
          const a = Math.pow(1 - u, 1.8);
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(42,18,10,${(a * 0.14).toFixed(3)})`;
          ctx.lineWidth = 3.2 * (1 - u * 0.55);
          ctx.stroke();
          ctx.strokeStyle = rgbStr(ring.color, a * 0.42);
          ctx.lineWidth = 1.5 * (1 - u * 0.55);
          ctx.stroke();
        }

        // 4. Update & render stars with silky trails, drag, gravity, color shift, willow dust & crackle.
        const dtDragFactor = dt * 60;
        for (let i = stars.length - 1; i >= 0; i -= 1) {
          const s = stars[i];
          s.age += dt;
          if (s.age >= s.life) {
            stars.splice(i, 1);
            continue;
          }
          const dragMul = Math.pow(s.drag, dtDragFactor);
          s.vx *= dragMul;
          s.vy = s.vy * dragMul + s.gravity * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.trail.push({ x: s.x, y: s.y });
          if (s.trail.length > s.maxTrail) s.trail.shift();

          const lifeU = s.age / s.life;
          // Willow filament dust embers.
          if (s.willowDust && lifeU > 0.14 && lifeU < 0.88) {
            s.dustCooldown -= dt;
            if (s.dustCooldown <= 0) {
              s.dustCooldown = rand(0.055, 0.11);
              embers.push({
                x: s.x + rand(-1.5, 1.5),
                y: s.y + rand(-1.5, 1.5),
                vx: s.vx * 0.08 + rand(-12, 12),
                vy: rand(6, 30),
                age: 0,
                life: rand(0.28, 0.52),
                size: rand(1.1, 1.9),
                color: Math.random() < 0.35 ? { r: 255, g: 244, b: 196 } : FW_WILLOW_GOLD,
                gravity: 68,
                strobe: true,
                phase: rand(0, Math.PI * 2),
              });
            }
          }

          // Peony outer crackle secondary micro-sparks.
          if (s.crackleAt > 0 && !s.crackled && s.age >= s.crackleAt) {
            s.crackled = true;
            for (let k = 0; k < 3; k += 1) {
              const a = rand(0, Math.PI * 2);
              const spd = rand(38, 92);
              embers.push({
                x: s.x,
                y: s.y,
                vx: s.vx * 0.25 + Math.cos(a) * spd,
                vy: s.vy * 0.25 + Math.sin(a) * spd,
                age: 0,
                life: rand(0.22, 0.4),
                size: rand(1.5, 2.5),
                color: k === 0 ? { r: 255, g: 250, b: 224 } : s.cStart,
                gravity: 115,
                strobe: true,
                phase: rand(0, Math.PI * 2),
              });
            }
          }

          // Smooth fade + gentle strobe sparkle near the end of life.
          const baseFade = lifeU < 0.62 ? 1 : Math.pow(1 - (lifeU - 0.62) / 0.38, 1.45);
          const twinkle =
            lifeU > 0.45
              ? 0.68 + 0.32 * Math.sin(s.age * s.twinkleFreq + s.twinklePhase)
              : 0.92 + 0.08 * Math.sin(s.age * s.twinkleFreq + s.twinklePhase);
          const alpha = clamp(baseFade * twinkle * (s.depth > 1 ? 1 : 0.94), 0, 1);
          const col = s.colorShift ? lerpRgb(s.cStart, s.cEnd, smoothstep(0.18, 0.78, lifeU)) : s.cStart;

          // Pass 1: refined dark-warm halo backing (keeps colors jewel-bright on white desktops).
          const tLen = s.trail.length;
          if (tLen > 1 && !s.darkCore) {
            for (let j = 1; j < tLen; j += 1) {
              const p0 = s.trail[j - 1];
              const p1 = s.trail[j];
              const frac = j / tLen;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.strokeStyle = `rgba(38,16,10,${(alpha * frac * 0.19).toFixed(3)})`;
              ctx.lineWidth = s.size * (0.45 + frac * 1.0) + 0.9;
              ctx.stroke();
            }
            // Pass 2: rich saturated color trail.
            for (let j = 1; j < tLen; j += 1) {
              const p0 = s.trail[j - 1];
              const p1 = s.trail[j];
              const frac = j / tLen;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.strokeStyle = rgbStr(col, alpha * frac * 0.96);
              ctx.lineWidth = s.size * (0.22 + frac * 0.88);
              ctx.stroke();
            }
          }

          // Pass 3: star head (refined halo + vivid glow + crisp incandescent tip).
          if (s.darkCore) {
            ctx.fillStyle = rgbStr({ r: 255, g: 242, b: 224 }, alpha * 0.65);
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size + 1.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = rgbStr(col, alpha * 0.95);
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size * 0.88, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(38,16,10,${(alpha * 0.2).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size * 1.06 + 0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = rgbStr(col, alpha * 0.98);
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size * 0.86, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(255,253,242,${(alpha * 0.95).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(s.x, s.y, Math.max(0.85, s.size * 0.42), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 5. Update & render drifting embers & crackling micro-sparks.
        for (let i = embers.length - 1; i >= 0; i -= 1) {
          const e = embers[i];
          e.age += dt;
          if (e.age >= e.life) {
            embers.splice(i, 1);
            continue;
          }
          e.vx *= Math.pow(0.95, dtDragFactor);
          e.vy = e.vy * Math.pow(0.95, dtDragFactor) + e.gravity * dt;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          const u = e.age / e.life;
          const strobe = e.strobe ? 0.45 + 0.55 * Math.abs(Math.sin(e.age * 36 + e.phase)) : 1;
          const a = clamp((1 - u) * strobe, 0, 1);
          ctx.fillStyle = `rgba(38,16,10,${(a * 0.28).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.size + 0.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = rgbStr(e.color, a * 0.95);
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
          ctx.fill();
        }

        const alive = pendingShells > 0 || stars.length > 0 || embers.length > 0 || rings.length > 0;
        return alive && elapsed < maxEndSec;
      },
      () => {
        stars.length = 0;
        embers.length = 0;
        rings.length = 0;
        canvas.remove();
        layer.remove();
      },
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
    else if (payload.mode === 'firework') runFirework(payload);
    else if (payload.mode === 'sandevistan') {
      runSandevistanCanvas(fxLayer, template, payload, registerCleanup);
    } else if (payload.mode === 'purple') {
      let removeRef: (() => void) | null = null;
      runPurpleCanvas(stage, payload, (fn) => {
        const wrapped = (): void => {
          externalCleanups.delete(wrapped);
          fn();
        };
        removeRef = wrapped;
        externalCleanups.add(wrapped);
      });
      if (removeRef) {
        void removeRef;
      }
    }
  }

  function dispose(): void {
    if (rafId !== 0) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTs = 0;
    clearPurpleAimCanvas();
    for (const fn of [...externalCleanups]) fn();
    externalCleanups.clear();
    for (const task of [...tasks]) task.end();
    tasks.clear();
    for (const cleanup of [...squealCleanups]) cleanup();
    squealCleanups.clear();
    for (const fn of [...cleanups]) fn();
    cleanups.clear();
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
    aimRgArcsSvg = null;
    aimRgArcEls = [];
    aimRgTicks = null;
    aimRgTickLines = [];
    aimSquealFan = null;
    aimSquealGrad = null;
    aimSquealWedge = null;
    aimSquealEdgeTopUnder = null;
    aimSquealEdgeBotUnder = null;
    aimSquealEdgeTop = null;
    aimSquealEdgeBot = null;
    aimSquealArcs = [];
    aimFwArcUnder = null;
    aimFwArcDash = null;
    aimFwBurst = null;
    aimFwBurstUnder = null;
    aimFwBurstTop = null;
    aimSdBrackets = null;
    aimSdBracketUnder = null;
    aimSdBracketTop = null;
    aimRgState = null;
    aimRgTask = null;
    fireTintBlue = null;
  }

  return { setAim, execute, dispose };
}
