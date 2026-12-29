import type { EffectsExecutePayload } from '../preload/effects';
import { createBundledEmojiNode } from './emoji';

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

export interface CandlePose {
  x: number;
  y: number;
  deg: number;
  size: number;
  /** Candle flame/wick tip in overlay CSS px: the dragon-breath stream emits from here. */
  wickX: number;
  wickY: number;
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

/** Unit vector from a nozzle point toward the aim target (falls back to body facing). */
function aimDirection(from: Point, payload: AimLike): Point {
  const dx = payload.target.x - from.x;
  const dy = payload.target.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 8) {
    return { x: payload.facing === 'left' ? -1 : 1, y: 0 };
  }
  return { x: dx / length, y: dy / length };
}

/** Red candle is the default (~73%); blue candle + sapphire plasma flames roll ~27% per charge. */
export function pickFireBlue(): boolean {
  return Math.random() < 0.27;
}

/** Candle held in front of the snout (slightly toward the aim) while charging or breathing fire. */
export function candlePose(payload: AimLike, chargeInput: number): CandlePose {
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

/** Shared bundled Fluent 3D candle element (with emoji fallback) for aim and spray layers. */
export function buildCandle(pose: CandlePose, blue = false): HTMLDivElement {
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

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

interface FirePalette {
  isBlue: boolean;
  /** RGB triples for puff/ribbon interpolation */
  whiteHot: [number, number, number];
  inner: [number, number, number];
  mid: [number, number, number];
  outer: [number, number, number];
  tip: [number, number, number];
  smoke: [number, number, number];
  rimDark: [number, number, number];
  sparkHot: string;
  sparkMid: string;
  sparkEdge: string;
  wickCore: string;
  wickMid: string;
  wickOuter: string;
}

const WARM_PALETTE: FirePalette = {
  isBlue: false,
  whiteHot: [255, 253, 234],
  inner: [255, 210, 74], // molten gold #ffd24a
  mid: [255, 116, 23], // blazing orange #ff7417
  outer: [217, 38, 28], // rich crimson #d9261c
  tip: [138, 20, 16], // deep ember-crimson
  smoke: [54, 30, 24], // warm charcoal soot
  rimDark: [68, 20, 10], // subtle backlit depth rim for white desktops
  sparkHot: '#fffbe0',
  sparkMid: '#ffd24a',
  sparkEdge: '#ff6b14',
  wickCore: 'rgba(255, 255, 242, 0.96)',
  wickMid: 'rgba(255, 210, 74, 0.78)',
  wickOuter: 'rgba(255, 102, 20, 0)',
};

const BLUE_PALETTE: FirePalette = {
  isBlue: true,
  whiteHot: [240, 253, 255],
  inner: [56, 217, 255], // electric azure #38d9ff
  mid: [29, 92, 255], // deep cobalt #1d5cff
  outer: [122, 64, 248], // neon violet tips
  tip: [82, 38, 198], // deep ultraviolet plasma tip
  smoke: [28, 36, 82], // cool indigo vapor
  rimDark: [12, 22, 68], // crisp navy-cobalt backing rim for white desktops
  sparkHot: '#f0fdff',
  sparkMid: '#38d9ff',
  sparkEdge: '#8b5cf6',
  wickCore: 'rgba(242, 253, 255, 0.97)',
  wickMid: 'rgba(56, 217, 255, 0.8)',
  wickOuter: 'rgba(29, 92, 255, 0)',
};

function rgbStr(c: [number, number, number], alpha: number): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

interface SpriteBank {
  rim: HTMLCanvasElement;
  smoke: HTMLCanvasElement;
  tip: HTMLCanvasElement;
  outer: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  inner: HTMLCanvasElement;
  core: HTMLCanvasElement;
  spark: HTMLCanvasElement;
}

const spriteBankCache = new Map<'warm' | 'blue', SpriteBank>();

function makeRadialSprite(
  size: number,
  stops: Array<[number, string]>,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function getSpriteBank(isBlue: boolean): SpriteBank {
  const key = isBlue ? 'blue' : 'warm';
  const existing = spriteBankCache.get(key);
  if (existing) return existing;
  const p = isBlue ? BLUE_PALETTE : WARM_PALETTE;
  const bank: SpriteBank = {
    rim: makeRadialSprite(96, [
      [0, rgbStr(p.rimDark, 0.72)],
      [0.45, rgbStr(p.rimDark, 0.42)],
      [0.78, rgbStr(p.rimDark, 0.14)],
      [1, rgbStr(p.rimDark, 0)],
    ]),
    smoke: makeRadialSprite(96, [
      [0, rgbStr(p.smoke, 0.52)],
      [0.42, rgbStr(p.smoke, 0.28)],
      [0.75, rgbStr(p.smoke, 0.09)],
      [1, rgbStr(p.smoke, 0)],
    ]),
    tip: makeRadialSprite(96, [
      [0, rgbStr(p.tip, 0.88)],
      [0.42, rgbStr(p.tip, 0.56)],
      [0.74, rgbStr(p.tip, 0.18)],
      [1, rgbStr(p.tip, 0)],
    ]),
    outer: makeRadialSprite(96, [
      [0, rgbStr(p.outer, 0.96)],
      [0.42, rgbStr(p.outer, 0.68)],
      [0.75, rgbStr(p.outer, 0.22)],
      [1, rgbStr(p.outer, 0)],
    ]),
    mid: makeRadialSprite(96, [
      [0, rgbStr(p.mid, 0.98)],
      [0.44, rgbStr(p.mid, 0.76)],
      [0.76, rgbStr(p.mid, 0.24)],
      [1, rgbStr(p.mid, 0)],
    ]),
    inner: makeRadialSprite(96, [
      [0, rgbStr(p.inner, 1)],
      [0.4, rgbStr(p.inner, 0.8)],
      [0.72, rgbStr(p.mid, 0.26)],
      [1, rgbStr(p.mid, 0)],
    ]),
    core: makeRadialSprite(96, [
      [0, rgbStr(p.whiteHot, 1)],
      [0.32, rgbStr(p.whiteHot, 0.86)],
      [0.62, rgbStr(p.inner, 0.42)],
      [1, rgbStr(p.inner, 0)],
    ]),
    spark: makeRadialSprite(48, [
      [0, rgbStr(p.whiteHot, 1)],
      [0.28, rgbStr(p.inner, 0.85)],
      [0.68, rgbStr(p.mid, 0.24)],
      [1, rgbStr(p.mid, 0)],
    ]),
  };
  spriteBankCache.set(key, bank);
  return bank;
}

interface FlamePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  baseRadius: number;
  growRadius: number;
  stretch: number;
  drag: number;
  buoyancy: number;
  curlAmp: number;
  curlFreq: number;
  phase: number;
  rot: number;
  spin: number;
  heat: number; // 0.7..1.15 initial temperature bias
  layerBias: number; // 0 = outer billow, 1 = core jet
}

interface FlameSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  drag: number;
  buoyancy: number;
  jitter: number;
  phase: number;
  isHot: boolean;
  /** Recent positions for plasma crackle / glowing ember streak tail. */
  prevX: number;
  prevY: number;
}

interface SmokeWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  baseRadius: number;
  growRadius: number;
  drag: number;
  curlAmp: number;
  phase: number;
  alpha: number;
}

interface TongueRibbon {
  angleOffset: number;
  lengthMul: number;
  widthMul: number;
  freq1: number;
  freq2: number;
  speed1: number;
  speed2: number;
  phase: number;
  curlBias: number;
}

/** Draw a sinuous tapered dragon-flame ribbon stream using normal & incandescent layered passes. */
function drawTongueRibbon(
  ctx: CanvasRenderingContext2D,
  origin: Point,
  dir: Point,
  perp: Point,
  reach: number,
  unit: number,
  elapsed: number,
  envelope: number,
  ribbon: TongueRibbon,
  palette: FirePalette,
  pass: 'rim' | 'outer' | 'core',
): void {
  const segs = 14;
  const baseAngle = Math.atan2(dir.y, dir.x) + ribbon.angleOffset;
  const ax = Math.cos(baseAngle);
  const ay = Math.sin(baseAngle);
  const nx = -ay;
  const ny = ax;

  const leftPts: Point[] = [];
  const rightPts: Point[] = [];

  const length = reach * ribbon.lengthMul * (0.94 + 0.08 * Math.sin(elapsed * 16 + ribbon.phase));
  const halfBaseWidth =
    (pass === 'rim' ? 28 : pass === 'outer' ? 21 : 10.5) * unit * ribbon.widthMul;

  for (let i = 0; i <= segs; i += 1) {
    const s = i / segs;
    const dist = s * length;
    // Buoyant gentle lift as the ribbon travels downrange & cools.
    const lift = -Math.pow(s, 1.85) * 42 * unit * (palette.isBlue ? 0.65 : 1);
    const wave =
      (Math.sin(s * ribbon.freq1 - elapsed * ribbon.speed1 + ribbon.phase) * 0.68 +
        Math.sin(s * ribbon.freq2 - elapsed * ribbon.speed2 + ribbon.phase * 1.7) * 0.32) *
      (6 + 38 * Math.pow(s, 1.25)) *
      unit;
    const curl = ribbon.curlBias * Math.pow(s, 2.0) * 26 * unit;
    const cx = origin.x + ax * dist + nx * (wave + curl) + perp.x * (wave * 0.14);
    const cy = origin.y + ay * dist + ny * (wave + curl) + lift + perp.y * (wave * 0.14);

    // Profile: tight blazing neck at candle wick -> billowing belly -> licking tapered tongue tip.
    const profile =
      Math.pow(Math.sin(Math.min(1, s * 1.02) * Math.PI * 0.92), 0.62) *
      (1 - 0.88 * Math.pow(s, 2.2)) *
      (0.86 + 0.18 * Math.sin(s * 9 - elapsed * 24 + ribbon.phase));
    const w = Math.max(0.8, halfBaseWidth * profile * (pass === 'core' ? 1 - 0.35 * s : 1));
    leftPts.push({ x: cx + nx * w, y: cy + ny * w });
    rightPts.push({ x: cx - nx * w, y: cy - ny * w });
  }

  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < leftPts.length; i += 1) {
    const p = leftPts[i];
    const prev = leftPts[i - 1];
    ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + p.x) * 0.5, (prev.y + p.y) * 0.5);
  }
  const tip = leftPts[leftPts.length - 1];
  ctx.lineTo(tip.x, tip.y);
  for (let i = rightPts.length - 1; i >= 0; i -= 1) {
    const p = rightPts[i];
    const next = rightPts[Math.min(rightPts.length - 1, i + 1)];
    ctx.quadraticCurveTo(next.x, next.y, (next.x + p.x) * 0.5, (next.y + p.y) * 0.5);
  }
  ctx.closePath();

  const endX = origin.x + ax * length;
  const endY = origin.y + ay * length - 28 * unit;
  const grad = ctx.createLinearGradient(origin.x, origin.y, endX, endY);
  if (pass === 'rim') {
    grad.addColorStop(0, rgbStr(palette.rimDark, 0.2));
    grad.addColorStop(0.55, rgbStr(palette.rimDark, 0.14));
    grad.addColorStop(0.88, rgbStr(palette.rimDark, 0.06));
    grad.addColorStop(1, rgbStr(palette.rimDark, 0));
  } else if (pass === 'outer') {
    grad.addColorStop(0, rgbStr(palette.inner, 0.56 * envelope));
    grad.addColorStop(0.32, rgbStr(palette.mid, 0.44 * envelope));
    grad.addColorStop(0.74, rgbStr(palette.outer, 0.28 * envelope));
    grad.addColorStop(1, rgbStr(palette.tip, 0));
  } else {
    grad.addColorStop(0, rgbStr(palette.whiteHot, 0.94 * envelope));
    grad.addColorStop(0.3, rgbStr(palette.inner, 0.72 * envelope));
    grad.addColorStop(0.68, rgbStr(palette.mid, 0.24 * envelope));
    grad.addColorStop(1, rgbStr(palette.mid, 0));
  }
  ctx.fillStyle = grad;
  ctx.fill();
}

/**
 * Mounts and plays the 60fps high-DPI Volumetric Dragon-Breath Fire Plume inside `stage`.
 * Keeps the beloved bundled candle prop and ~27% sapphire-cyan Blue Candle easter egg.
 */
export function runFireCanvas(
  stage: HTMLElement,
  payload: EffectsExecutePayload,
  isBlue: boolean,
  registerCleanup: (cleanup: () => void) => () => void,
): void {
  const width = Math.max(1, payload.width);
  const height = Math.max(1, payload.height);
  const unit = clamp(payload.unit, 0.55, 1.45);
  const charge = clamp(payload.charge, 0, 1);
  const totalSec = clamp(payload.durationMs, 350, 8000) / 1000;
  const tailFadeSec = Math.min(0.34, Math.max(0.18, totalSec * 0.24));
  const stopEmitAt = Math.max(0.12, totalSec - tailFadeSec * 0.85);
  const maxEndSec = totalSec + 0.18;
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  const palette = isBlue ? BLUE_PALETTE : WARM_PALETTE;
  const sprites = getSpriteBank(isBlue);
  const pose = candlePose(payload, charge);
  const wick: Point = { x: pose.wickX, y: pose.wickY };
  const dir = aimDirection(wick, payload);
  const perp: Point = { x: -dir.y, y: dir.x };
  const aimDist = Math.hypot(payload.target.x - wick.x, payload.target.y - wick.y);
  const jetReach = clamp(
    Math.max(aimDist * 1.08, 280 * unit),
    260 * unit,
    (520 + 200 * charge) * unit,
  );
  const baseAngle = Math.atan2(dir.y, dir.x);

  const layer = document.createElement('div');
  layer.className = isBlue ? 'lp-layer lp-fire lp-fire-blue' : 'lp-layer lp-fire';
  layer.dataset.tint = isBlue ? 'blue' : 'red';

  const canvas = document.createElement('canvas');
  canvas.className = 'lp-fire-canvas';
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  layer.appendChild(canvas);

  const candle = buildCandle(pose, isBlue);
  candle.style.zIndex = '3';
  layer.appendChild(candle);
  stage.appendChild(layer);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    layer.remove();
    return;
  }

  const puffs: FlamePuff[] = [];
  const sparks: FlameSpark[] = [];
  const smoke: SmokeWisp[] = [];

  // 4 overlapping sinuous core ribbons nestled harmoniously inside the dense puff plume.
  const ribbons: TongueRibbon[] = [
    { angleOffset: 0, lengthMul: 0.88, widthMul: 1.15, freq1: 7.2, freq2: 13.5, speed1: 22, speed2: 34, phase: 0.4, curlBias: 0.08 },
    { angleOffset: -0.065, lengthMul: 0.78, widthMul: 0.92, freq1: 8.4, freq2: 15.0, speed1: 25, speed2: 37, phase: 1.8, curlBias: -0.42 },
    { angleOffset: 0.07, lengthMul: 0.76, widthMul: 0.9, freq1: 8.0, freq2: 15.6, speed1: 24, speed2: 35, phase: 3.1, curlBias: 0.38 },
    { angleOffset: rand(-0.04, 0.04), lengthMul: 0.68, widthMul: 0.76, freq1: 9.8, freq2: 18.0, speed1: 28, speed2: 42, phase: 2.3, curlBias: 0.0 },
  ];

  const MAX_PUFFS = Math.round(115 + 30 * charge); // 115..145 lush volumetric flame puffs
  const MAX_SPARKS = Math.round(42 + 22 * charge);
  const MAX_SMOKE = 28;

  const spawnPuff = (elapsed: number, seedProgress = 0): void => {
    if (puffs.length >= MAX_PUFFS) return;
    const isCore = Math.random() < 0.44;
    const coneHalf = isCore ? 0.1 + 0.06 * charge : 0.22 + 0.1 * charge;
    const spreadAngle = baseAngle + rand(-coneHalf, coneHalf);
    // Calibrated speed & drag so volumetric puffs billow across the FULL jet reach (420–680px)!
    const speedBase = (isCore ? 1020 : 840) + 340 * charge;
    const speed = speedBase * rand(0.76, 1.24) * unit;
    const life = rand(isCore ? 0.48 : 0.62, isCore ? 0.76 : 0.98);
    const age = seedProgress * life;
    const jitter = (isCore ? 4 : 10) * unit;
    const sx = wick.x + dir.x * (6 + seedProgress * jetReach * 0.72) * unit + rand(-jitter, jitter);
    const sy = wick.y + dir.y * (6 + seedProgress * jetReach * 0.72) * unit - seedProgress * 24 * unit + rand(-jitter, jitter);
    const drag = rand(1.18, 1.82);
    const buoyancy = (isBlue ? rand(42, 95) : rand(88, 175)) * unit;
    puffs.push({
      x: sx,
      y: sy,
      vx: Math.cos(spreadAngle) * speed * Math.exp(-drag * age * 0.65),
      vy: Math.sin(spreadAngle) * speed * Math.exp(-drag * age * 0.65) - seedProgress * 32 * unit,
      age,
      life,
      baseRadius: (isCore ? rand(17, 26) : rand(24, 38)) * unit * (0.88 + 0.28 * charge),
      growRadius: (isCore ? rand(34, 54) : rand(56, 88)) * unit * (0.9 + 0.3 * charge),
      stretch: isCore ? rand(1.52, 2.08) : rand(1.22, 1.65),
      drag,
      buoyancy,
      curlAmp: rand(38, 108) * unit,
      curlFreq: rand(7.0, 13.5),
      phase: rand(0, Math.PI * 2) + elapsed * 1.3,
      rot: spreadAngle,
      spin: rand(-3.0, 3.0),
      heat: isCore ? rand(0.95, 1.18) : rand(0.76, 1.05),
      layerBias: isCore ? 1 : 0,
    });
  };

  const spawnSpark = (startX: number, startY: number, inheritSpeed = 1): void => {
    if (sparks.length >= MAX_SPARKS) return;
    const cone = isBlue ? 0.38 + 0.16 * charge : 0.32 + 0.14 * charge;
    const a = baseAngle + rand(-cone, cone);
    const speed = rand(380, 880) * (0.8 + 0.35 * charge) * unit * inheritSpeed;
    sparks.push({
      x: startX,
      y: startY,
      prevX: startX,
      prevY: startY,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      age: 0,
      life: rand(0.32, 0.78),
      size: rand(1.8, 3.9) * unit,
      drag: rand(1.4, 2.7),
      buoyancy: (isBlue ? rand(20, 75) : rand(70, 185)) * unit,
      jitter: isBlue ? rand(140, 320) * unit : rand(20, 65) * unit,
      phase: rand(0, Math.PI * 2),
      isHot: Math.random() < 0.48,
    });
  };

  const spawnSmoke = (x: number, y: number, vx: number, vy: number): void => {
    if (smoke.length >= MAX_SMOKE) return;
    smoke.push({
      x,
      y,
      vx: vx * 0.35 + rand(-28, 28) * unit,
      vy: vy * 0.25 - rand(45, 95) * unit,
      age: 0,
      life: rand(0.65, 1.15),
      baseRadius: rand(16, 26) * unit,
      growRadius: rand(44, 72) * unit,
      drag: rand(1.2, 2.0),
      curlAmp: rand(24, 58) * unit,
      phase: rand(0, Math.PI * 2),
      alpha: isBlue ? rand(0.16, 0.26) : rand(0.22, 0.34),
    });
  };

  // Pre-seed a lush billowing plume along the jet so the dragon-breath roars right from launch.
  for (let i = 0; i < 38; i += 1) {
    spawnPuff(0, (i / 38) * 0.72);
  }
  for (let i = 0; i < 16; i += 1) {
    const along = rand(0.05, 0.75) * jetReach;
    const lat = rand(-28, 28) * unit;
    spawnSpark(wick.x + dir.x * along + perp.x * lat, wick.y + dir.y * along + perp.y * lat, 0.92);
  }
  for (let i = 0; i < 8; i += 1) {
    const along = rand(0.62, 1.02) * jetReach;
    const lat = rand(-34, 34) * unit;
    spawnSmoke(
      wick.x + dir.x * along + perp.x * lat,
      wick.y + dir.y * along + perp.y * lat - rand(14, 42) * unit,
      dir.x * 160 * unit,
      dir.y * 120 * unit,
    );
  }

  let rafId = 0;
  let disposed = false;
  let lastTs = 0;
  let puffAcc = 0;
  let sparkAcc = 0;
  const puffRate = 175 + 65 * charge; // puffs/sec (steady active ~105-138)
  const sparkRate = 58 + 32 * charge;
  const startTs = performance.now();

  let unregister = (): void => undefined;
  const teardown = (): void => {
    if (disposed) return;
    disposed = true;
    unregister();
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    puffs.length = 0;
    sparks.length = 0;
    smoke.length = 0;
    canvas.width = 0;
    canvas.height = 0;
    canvas.remove();
    candle.remove();
    layer.remove();
  };
  unregister = registerCleanup(teardown);

  const frame = (ts: number): void => {
    if (disposed) return;
    const elapsed = Math.max(0, (ts - startTs) / 1000);
    const dt = lastTs === 0 ? 1 / 60 : clamp((ts - lastTs) / 1000, 0.001, 0.045);
    lastTs = ts;

    if (elapsed >= maxEndSec) {
      teardown();
      return;
    }

    // Smooth launch surge -> sustained dragon roar -> graceful tail fade.
    const launchRamp = smoothstep(0, 0.085, elapsed);
    const emitActive = elapsed <= stopEmitAt;
    const endFade = elapsed > totalSec - tailFadeSec
      ? clamp((totalSec + 0.14 - elapsed) / (tailFadeSec + 0.14), 0, 1)
      : 1;
    const plumeEnv = launchRamp * endFade;

    // Gentle candle sway + recoil flicker while breathing fire.
    const sway = pose.deg + Math.sin(elapsed * 21) * 2.6 + (emitActive ? -dir.x * 2.2 : 0);
    const candlePulse = 1 + 0.036 * Math.sin(elapsed * 27) + 0.02 * Math.sin(elapsed * 43);
    candle.style.transform =
      `translate(-50%, -50%) rotate(${sway.toFixed(2)}deg) ` +
      `scale(${((0.95 + 0.12 * charge) * candlePulse).toFixed(3)})`;
    candle.style.opacity = clamp(endFade * 1.15, 0, 1).toFixed(3);

    // Emit turbulent flame puffs & sparks from the candle wick.
    if (emitActive) {
      puffAcc += dt * puffRate;
      while (puffAcc >= 1) {
        puffAcc -= 1;
        spawnPuff(elapsed);
      }
      sparkAcc += dt * sparkRate;
      while (sparkAcc >= 1) {
        sparkAcc -= 1;
        const along = rand(0, 0.42) * jetReach;
        const lat = rand(-18, 18) * unit;
        spawnSpark(
          wick.x + dir.x * along + perp.x * lat,
          wick.y + dir.y * along + perp.y * lat,
        );
      }
    }

    // Integrate smoke wisps.
    for (let i = smoke.length - 1; i >= 0; i -= 1) {
      const s = smoke[i];
      s.age += dt;
      if (s.age >= s.life) {
        smoke.splice(i, 1);
        continue;
      }
      const dragF = Math.exp(-s.drag * dt);
      s.vx *= dragF;
      s.vy *= dragF;
      const curl = Math.sin(s.age * 4.5 + s.phase) * s.curlAmp;
      s.x += (s.vx + perp.x * curl) * dt;
      s.y += (s.vy + perp.y * curl) * dt - 24 * unit * dt;
    }

    // Integrate flame puffs.
    for (let i = puffs.length - 1; i >= 0; i -= 1) {
      const p = puffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        if (Math.random() < 0.24 && elapsed < totalSec * 0.92) {
          spawnSmoke(p.x, p.y, p.vx, p.vy);
        }
        puffs.splice(i, 1);
        continue;
      }
      const dragF = Math.exp(-p.drag * dt);
      p.vx *= dragF;
      p.vy *= dragF;
      p.vy -= p.buoyancy * dt;
      const eddy =
        Math.sin(p.age * p.curlFreq + p.phase) * p.curlAmp * smoothstep(0.05, 0.6, p.age / p.life);
      const ax = perp.x * eddy;
      const ay = perp.y * eddy;
      p.vx += ax * dt * 2.2;
      p.vy += ay * dt * 2.2;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot = Math.atan2(p.vy, p.vx);
    }

    // Integrate sparks / embers.
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) {
        sparks.splice(i, 1);
        continue;
      }
      sp.prevX = sp.x;
      sp.prevY = sp.y;
      const dragF = Math.exp(-sp.drag * dt);
      sp.vx *= dragF;
      sp.vy *= dragF;
      sp.vy -= sp.buoyancy * dt;
      const j = Math.sin(sp.age * (isBlue ? 34 : 11) + sp.phase) * sp.jitter;
      sp.x += (sp.vx + perp.x * j) * dt;
      sp.y += (sp.vy + perp.y * j) * dt;
    }

    // ---------- High-DPI Canvas Render ----------
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 1. Backlit soot / charcoal depth rim (normal blend) for fierce contrast on bright white walls.
    ctx.globalCompositeOperation = 'source-over';
    for (const s of smoke) {
      const u = clamp(s.age / s.life, 0, 1);
      const r = lerp(s.baseRadius, s.growRadius, smoothstep(0, 1, u));
      const a = Math.sin(u * Math.PI) * s.alpha * endFade;
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(sprites.smoke, s.x - r, s.y - r, r * 2, r * 2);
    }

    // Backlit depth under-puffs (subtle rich contrast rim for pure white windows).
    for (const p of puffs) {
      if (p.layerBias > 0.6) continue;
      const u = clamp(p.age / p.life, 0, 1);
      const r = lerp(p.baseRadius, p.growRadius, Math.pow(u, 0.72)) * 1.12;
      const a = Math.sin(Math.min(1, u * 1.08) * Math.PI) * 0.19 * endFade;
      if (a <= 0.012) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(p.stretch, 1.0);
      ctx.drawImage(sprites.rim, -r, -r, r * 2, r * 2);
      ctx.restore();
    }

    // Backlit tongue ribbon rims.
    const ribbonEnv = launchRamp * clamp(emitActive ? 1 : endFade * 0.9, 0, 1);
    if (ribbonEnv > 0.02) {
      ctx.globalAlpha = 1;
      for (const r of ribbons) {
        drawTongueRibbon(ctx, wick, dir, perp, jetReach, unit, elapsed, ribbonEnv, r, palette, 'rim');
      }
    }

    // 2. Saturated volumetric body flames (normal blend -> rich gold/orange/crimson or azure/cobalt/violet on white & dark!).
    for (const p of puffs) {
      const u = clamp(p.age / p.life, 0, 1);
      const cool = clamp(u / p.heat, 0, 1);
      const fadeIn = smoothstep(0, 0.07, u);
      const fadeOut = 1 - Math.pow(u, 1.45);
      const a = fadeIn * fadeOut * (p.layerBias > 0.5 ? 0.88 : 0.78) * endFade;
      if (a <= 0.01) continue;
      const r = lerp(p.baseRadius, p.growRadius, Math.pow(u, 0.76));
      const sprite =
        cool < 0.2
          ? sprites.core
          : cool < 0.42
            ? sprites.inner
            : cool < 0.68
              ? sprites.mid
              : cool < 0.86
                ? sprites.outer
                : sprites.tip;
      const squash = lerp(p.stretch, 1.02, smoothstep(0.15, 0.85, u));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(squash, 0.86 + 0.14 * Math.sin(u * Math.PI));
      ctx.drawImage(sprite, -r, -r, r * 2, r * 2);
      ctx.restore();
    }

    // Outer saturated flame ribbons.
    if (ribbonEnv > 0.02) {
      ctx.globalAlpha = 1;
      for (const r of ribbons) {
        drawTongueRibbon(ctx, wick, dir, perp, jetReach, unit, elapsed, ribbonEnv, r, palette, 'outer');
      }
    }

    // 3. Additive incandescent core streaks & roaring candle wick nozzle bloom.
    ctx.globalCompositeOperation = 'lighter';
    if (ribbonEnv > 0.02) {
      for (let i = 0; i < ribbons.length; i += 1) {
        drawTongueRibbon(ctx, wick, dir, perp, jetReach * 0.9, unit, elapsed, ribbonEnv * 0.78, ribbons[i], palette, 'core');
      }
    }

    for (const p of puffs) {
      const u = clamp(p.age / p.life, 0, 1);
      if (u > 0.64) continue;
      const r = lerp(p.baseRadius * 0.84, p.growRadius * 0.56, u);
      const a = (1 - u / 0.64) * (p.layerBias > 0.5 ? 0.52 : 0.3) * endFade;
      if (a <= 0.015) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(p.stretch * 1.15, 0.78);
      ctx.drawImage(u < 0.26 ? sprites.core : sprites.inner, -r, -r, r * 2, r * 2);
      ctx.restore();
    }

    // Blazing wick nozzle flare.
    const flareR = (54 + 26 * charge) * unit * (0.9 + 0.14 * Math.sin(elapsed * 41));
    ctx.globalAlpha = clamp(plumeEnv * 0.92, 0, 1);
    const wickGrad = ctx.createRadialGradient(wick.x, wick.y, 0, wick.x, wick.y, flareR);
    wickGrad.addColorStop(0, palette.wickCore);
    wickGrad.addColorStop(0.28, palette.wickMid);
    wickGrad.addColorStop(0.7, rgbStr(palette.mid, 0.28));
    wickGrad.addColorStop(1, palette.wickOuter);
    ctx.fillStyle = wickGrad;
    ctx.beginPath();
    ctx.arc(wick.x, wick.y, flareR, 0, Math.PI * 2);
    ctx.fill();

    // 4. Drifting glowing sparks / crackling blue plasma embers (razor-tapered droplets, zero grey specs in white-hot core).
    ctx.globalCompositeOperation = 'source-over';
    for (const sp of sparks) {
      const u = clamp(sp.age / sp.life, 0, 1);
      const a = (1 - Math.pow(u, 1.25)) * endFade;
      if (a <= 0.02) continue;
      const distFromWick = Math.hypot(sp.x - wick.x, sp.y - wick.y);
      const outsideCore = distFromWick > jetReach * 0.28;
      const dxSp = sp.vx * 0.022;
      const dySp = sp.vy * 0.022;
      const tailX = sp.x - dxSp;
      const tailY = sp.y - dySp;
      const segLen = Math.max(0.5, Math.hypot(dxSp, dySp));
      const nx = -dySp / segLen;
      const ny = dxSp / segLen;
      const headR = Math.max(1.1, sp.size * 0.52 * (1 - 0.3 * u));

      // Tapered needle polygon: razor tail (0px) -> glowing pinpoint head.
      const col = sp.isHot ? mixRgb(palette.whiteHot, palette.inner, u * 0.7) : mixRgb(palette.inner, palette.outer, u);
      if (outsideCore) {
        ctx.fillStyle = rgbStr(palette.rimDark, a * 0.26);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(sp.x + nx * (headR + 0.9), sp.y + ny * (headR + 0.9));
        ctx.lineTo(sp.x + (dxSp / segLen) * (headR + 0.9), sp.y + (dySp / segLen) * (headR + 0.9));
        ctx.lineTo(sp.x - nx * (headR + 0.9), sp.y - ny * (headR + 0.9));
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = rgbStr(col, a * 0.96);
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(sp.x + nx * headR, sp.y + ny * headR);
      ctx.lineTo(sp.x + (dxSp / segLen) * headR, sp.y + (dySp / segLen) * headR);
      ctx.lineTo(sp.x - nx * headR, sp.y - ny * headR);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgbStr(palette.whiteHot, a * 0.95);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, headR * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const sp of sparks) {
      const u = clamp(sp.age / sp.life, 0, 1);
      const a = (1 - Math.pow(u, 1.4)) * 0.72 * endFade;
      if (a <= 0.03) continue;
      const glowR = sp.size * 3.1;
      ctx.globalAlpha = a;
      ctx.drawImage(sprites.spark, sp.x - glowR, sp.y - glowR, glowR * 2, glowR * 2);
    }

    // Subtle crackling plasma arcs inside the Blue Candle easter egg jet!
    if (isBlue && emitActive && plumeEnv > 0.25) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const arcCount = 2;
      for (let k = 0; k < arcCount; k += 1) {
        const seed = Math.floor(elapsed * 22) * 13.7 + k * 7.3;
        const arcLen = jetReach * (0.48 + 0.34 * ((Math.sin(seed * 3.1) + 1) * 0.5));
        const latOff = Math.sin(seed * 1.9) * 32 * unit;
        ctx.beginPath();
        const steps = 8;
        for (let s = 0; s <= steps; s += 1) {
          const frac = s / steps;
          const jag = s === 0 || s === steps ? 0 : Math.sin(seed * 9.3 + s * 4.7) * 18 * unit * Math.sin(frac * Math.PI);
          const px = wick.x + dir.x * (arcLen * frac) + perp.x * (latOff * frac + jag);
          const py = wick.y + dir.y * (arcLen * frac) + perp.y * (latOff * frac + jag);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(56, 217, 255, 0.78)';
        ctx.lineWidth = 2.6 * unit;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(240, 253, 255, 0.92)';
        ctx.lineWidth = 1.15 * unit;
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (elapsed >= totalSec && puffs.length === 0 && sparks.length === 0 && smoke.length === 0) {
      teardown();
      return;
    }

    rafId = requestAnimationFrame(frame);
  };

  rafId = requestAnimationFrame(frame);
}
