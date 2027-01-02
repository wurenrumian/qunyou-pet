import type { EffectsExecutePayload } from '../preload/effects';
import {
  sonicChargeOmega,
  sonicFlightOmega,
  sonicLaunchSpeed,
  sonicSpeedIntensity,
} from '../shared/sonic';
import { LONG_PRESS_TUNING_DEFAULTS } from '../shared/types';

const SPRITE_SIZE = 224;
const PET_BASE_SIZE = 188;

interface Point {
  x: number;
  y: number;
}

export interface SonicSprites {
  hero: HTMLCanvasElement;
  rimCobalt: HTMLCanvasElement;
  cyanTint: HTMLCanvasElement;
}

export interface TrailSample {
  x: number;
  y: number;
  age: number;
  speed: number;
}

export interface RicochetSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  age: number;
  life: number;
  size: number;
  drag: number;
  gravity: number;
  kind: 'cyan' | 'white' | 'gold' | 'cobalt';
}

export interface BounceRing {
  x: number;
  y: number;
  nx: number;
  ny: number;
  age: number;
  life: number;
  startR: number;
  endR: number;
  power: number;
  isWall: boolean;
}

let cachedSprites: SonicSprites | null = null;
let spritePromise: Promise<SonicSprites | null> | null = null;
let cachedSvgSource: string | null = null;

export function getCachedSonicSprites(): SonicSprites | null {
  return cachedSprites;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function tintSilhouette(source: HTMLCanvasElement | HTMLImageElement, color: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(SPRITE_SIZE);
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  ctx.drawImage(source, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

function serializePigSvg(pigTemplate: HTMLTemplateElement): string | null {
  const proto = pigTemplate.content.firstElementChild as SVGSVGElement | null;
  if (!proto) return null;
  const clone = proto.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', '0 0 128 128');
  clone.setAttribute('width', String(SPRITE_SIZE));
  clone.setAttribute('height', String(SPRITE_SIZE));
  clone.removeAttribute('class');
  clone.removeAttribute('style');
  return new XMLSerializer().serializeToString(clone);
}

function bakeSprites(img: HTMLImageElement): SonicSprites {
  const [hero, heroCtx] = makeCanvas(SPRITE_SIZE);
  heroCtx.drawImage(img, 0, 0, SPRITE_SIZE, SPRITE_SIZE);

  // Subtle deep-cobalt rim keeps the spinning pig sharp against pure white windows.
  const solidCobalt = tintSilhouette(hero, 'rgba(11, 28, 92, 0.92)');
  const [rimCobalt, rimCtx] = makeCanvas(SPRITE_SIZE);
  const pad = 4;
  for (const [ox, oy] of [
    [-pad, 0],
    [pad, 0],
    [0, -pad],
    [0, pad],
    [-pad * 0.7, -pad * 0.7],
    [pad * 0.7, -pad * 0.7],
    [-pad * 0.7, pad * 0.7],
    [pad * 0.7, pad * 0.7],
  ]) {
    rimCtx.drawImage(solidCobalt, ox, oy);
  }
  const cyanTint = tintSilhouette(hero, '#38d9ff');
  return { hero, rimCobalt, cyanTint };
}

/** Pre-warm the offscreen pig silhouette cache used by the Spin-Dash energy ball. */
export function prewarmSonicPig(pigTemplate: HTMLTemplateElement): void {
  const source = serializePigSvg(pigTemplate);
  if (!source) return;
  if (cachedSprites && cachedSvgSource === source) return;
  if (spritePromise && cachedSvgSource === source) return;
  cachedSvgSource = source;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  spritePromise = new Promise<SonicSprites | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      cachedSprites = bakeSprites(img);
      resolve(cachedSprites);
    };
    img.onerror = () => {
      spritePromise = null;
      resolve(null);
    };
    img.src = url;
  });
}

function sparkColor(kind: RicochetSpark['kind'], u: number): string {
  if (kind === 'gold') {
    const a = clamp(1 - Math.pow(u, 1.35), 0, 1);
    return `rgba(255, 214, 72, ${a.toFixed(3)})`;
  }
  if (kind === 'white') {
    const a = clamp(1 - Math.pow(u, 1.45), 0, 1);
    return `rgba(240, 253, 255, ${a.toFixed(3)})`;
  }
  if (kind === 'cobalt') {
    const a = clamp(1 - Math.pow(u, 1.25), 0, 1);
    return `rgba(29, 92, 255, ${a.toFixed(3)})`;
  }
  const a = clamp(1 - Math.pow(u, 1.3), 0, 1);
  return `rgba(56, 217, 255, ${a.toFixed(3)})`;
}

/** Determine the inward normal of the screen edge closest to a wall-bounce point. */
function detectWallNormal(pt: Point, width: number, height: number): Point {
  const dLeft = pt.x;
  const dRight = width - pt.x;
  const dTop = pt.y;
  const dBottom = height - pt.y;
  const minD = Math.min(dLeft, dRight, dTop, dBottom);
  if (minD === dLeft) return { x: 1, y: 0 };
  if (minD === dRight) return { x: -1, y: 0 };
  if (minD === dTop) return { x: 0, y: 1 };
  return { x: 0, y: -1 };
}

/** Draw the layered electric-azure/cobalt Spin-Dash energy ball with spinning pig silhouette. */
export function drawSpinDashBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  angle: number,
  spinDir: number,
  intensity: number,
  elapsed: number,
  sprites: SonicSprites | null,
  squashX: number,
  squashY: number,
  velAngle: number,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(x, y);

  // Subtle bounce compression aligned to motion / wall normal.
  ctx.rotate(velAngle);
  ctx.scale(squashX, squashY);
  ctx.rotate(-velAngle);

  // 1. Deep-cobalt outer contrast aura (ensures razor-sharp pop on bright white desktops).
  const auraR = radius * 1.46;
  const auraGrad = ctx.createRadialGradient(0, 0, radius * 0.45, 0, 0, auraR);
  auraGrad.addColorStop(0, 'rgba(13, 36, 118, 0.56)');
  auraGrad.addColorStop(0.55, 'rgba(29, 92, 255, 0.34)');
  auraGrad.addColorStop(0.84, 'rgba(56, 217, 255, 0.14)');
  auraGrad.addColorStop(1, 'rgba(29, 92, 255, 0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(0, 0, auraR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Translucent electric-azure energy vortex sphere body.
  const ballGrad = ctx.createRadialGradient(-radius * 0.2, -radius * 0.2, radius * 0.08, 0, 0, radius * 1.06);
  ballGrad.addColorStop(0, 'rgba(220, 248, 255, 0.62)');
  ballGrad.addColorStop(0.45, 'rgba(56, 217, 255, 0.46)');
  ballGrad.addColorStop(0.78, 'rgba(29, 92, 255, 0.64)');
  ballGrad.addColorStop(0.95, 'rgba(12, 34, 116, 0.72)');
  ballGrad.addColorStop(1, 'rgba(12, 34, 116, 0)');
  ctx.fillStyle = ballGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.06, 0, Math.PI * 2);
  ctx.fill();

  // 3. Pre-rendered pig silhouette spinning rapidly inside the vortex ball!
  const pigSize = radius * 1.62;
  if (sprites) {
    // Motion-blur ghost echoes trailing slightly behind the current spin angle.
    for (let g = 2; g >= 1; g -= 1) {
      ctx.save();
      ctx.rotate(angle - spinDir * g * 0.44);
      ctx.globalAlpha = clamp(alpha * (0.28 - g * 0.08), 0, 1);
      ctx.drawImage(sprites.cyanTint, -pigSize * 0.5, -pigSize * 0.5, pigSize, pigSize);
      ctx.restore();
    }
    ctx.save();
    ctx.rotate(angle);
    ctx.globalAlpha = clamp(alpha * 0.94, 0, 1);
    ctx.drawImage(sprites.rimCobalt, -pigSize * 0.5, -pigSize * 0.5, pigSize, pigSize);
    ctx.drawImage(sprites.hero, -pigSize * 0.5, -pigSize * 0.5, pigSize, pigSize);
    ctx.restore();
  }

  // 4. Crisp blurred circular motion sheen ring.
  ctx.save();
  ctx.rotate(angle * 0.85);
  ctx.strokeStyle = 'rgba(204, 246, 255, 0.52)';
  ctx.lineWidth = Math.max(2, radius * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 5. Tapered crescent Spin-Dash energy blades (cobalt backing + electric cyan + white-hot core).
  const arcCount = 6;
  for (let i = 0; i < arcCount; i += 1) {
    const phase = angle * (1.2 + (i % 3) * 0.24) + (i * Math.PI * 2) / arcCount;
    const arcR = radius * (0.86 + (i % 3) * 0.12);
    const sweep = (0.78 + (i % 2) * 0.38) * (0.88 + 0.22 * intensity);
    const segs = 10;
    const maxW = radius * 0.16;

    const buildCrescent = (wScale: number): void => {
      const outer: Point[] = [];
      const inner: Point[] = [];
      for (let s = 0; s <= segs; s += 1) {
        const f = s / segs;
        const a = phase + sweep * f * spinDir;
        const w = Math.sin(f * Math.PI) * maxW * wScale;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        outer.push({ x: ca * (arcR + w * 0.52), y: sa * (arcR + w * 0.52) });
        inner.push({ x: ca * (arcR - w * 0.48), y: sa * (arcR - w * 0.48) });
      }
      ctx.beginPath();
      ctx.moveTo(outer[0].x, outer[0].y);
      for (let s = 1; s < outer.length; s += 1) ctx.lineTo(outer[s].x, outer[s].y);
      for (let s = inner.length - 1; s >= 0; s -= 1) ctx.lineTo(inner[s].x, inner[s].y);
      ctx.closePath();
    };

    // Deep-cobalt contrast edge for bright white desktop legibility.
    buildCrescent(1.38);
    ctx.fillStyle = 'rgba(11, 29, 98, 0.58)';
    ctx.fill();

    // Electric azure / cyan tapered blade.
    buildCrescent(1.0);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 217, 255, 0.94)' : 'rgba(37, 133, 255, 0.9)';
    ctx.fill();

    // Razor white-cyan core.
    buildCrescent(0.45);
    ctx.fillStyle = 'rgba(242, 253, 255, 0.95)';
    ctx.fill();
  }

  // 6. Dual tilted white-cyan kinetic rim rings.
  for (const [tilt, rxMul, ryMul, col, lw] of [
    [elapsed * 6.5 * spinDir, 1.18, 0.46, 'rgba(240, 253, 255, 0.86)', 2.4],
    [-elapsed * 5.2 * spinDir + 1.1, 1.24, 0.38, 'rgba(56, 217, 255, 0.74)', 2.0],
  ] as const) {
    ctx.save();
    ctx.rotate(tilt);
    ctx.scale(1, ryMul / rxMul);
    ctx.strokeStyle = 'rgba(11, 30, 98, 0.56)';
    ctx.lineWidth = lw + 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * rxMul, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(0, 0, radius * rxMul, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Orbiting tiny Sonic-gold ring glint flecks for unmistakable arcade flair.
  for (let i = 0; i < 3; i += 1) {
    const ga = elapsed * 12 * spinDir + (i * Math.PI * 2) / 3;
    const gr = radius * 1.14;
    const gx = Math.cos(ga) * gr;
    const gy = Math.sin(ga) * gr;
    ctx.fillStyle = 'rgba(14, 30, 88, 0.58)';
    ctx.beginPath();
    ctx.arc(gx, gy, Math.max(3, radius * 0.085), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(gx, gy, Math.max(2, radius * 0.058), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Draw a silky continuous tapered comet ribbon polygon (zero overlapping cap beads!). */
export function drawCometRibbon(
  ctx: CanvasRenderingContext2D,
  trail: TrailSample[],
  maxWidth: number,
  maxAge: number,
  fade: number,
): void {
  if (trail.length < 2 || fade <= 0.01) return;
  const count = trail.length;

  // Split into clean spans at sharp bounce kinks so the polygon never folds awkwardly on walls.
  const kinks: number[] = [0];
  for (let i = 2; i < count - 1; i += 1) {
    const ax = trail[i].x - trail[i - 1].x;
    const ay = trail[i].y - trail[i - 1].y;
    const bx = trail[i + 1].x - trail[i].x;
    const by = trail[i + 1].y - trail[i].y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la > 0.5 && lb > 0.5 && (ax * bx + ay * by) / (la * lb) < 0.25) {
      kinks.push(i);
    }
  }
  kinks.push(count - 1);

  const renderSpan = (startIdx: number, endIdx: number): void => {
    if (endIdx - startIdx < 1) return;
    const sub = trail.slice(startIdx, endIdx + 1);
    const sc = sub.length;
    const uStart = clamp(1 - sub[0].age / maxAge, 0, 1);
    const uEnd = clamp(1 - sub[sc - 1].age / maxAge, 0, 1);
    const subWidths: number[] = [];
    const subNx: number[] = [];
    const subNy: number[] = [];
    for (let i = 0; i < sc; i += 1) {
      const prev = sub[Math.max(0, i - 1)];
      const next = sub[Math.min(sc - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.max(0.001, Math.hypot(dx, dy));
      subNx.push(-dy / len);
      subNy.push(dx / len);
      const u = clamp(1 - sub[i].age / maxAge, 0, 1);
      subWidths.push(Math.max(0.4, maxWidth * 0.5 * Math.pow(u, 0.92)));
    }
    const drawLayer = (scale: number, rgb: string, aScale: number): void => {
      ctx.beginPath();
      ctx.moveTo(sub[0].x + subNx[0] * subWidths[0] * scale, sub[0].y + subNy[0] * subWidths[0] * scale);
      for (let i = 1; i < sc; i += 1) {
        const hw = subWidths[i] * scale;
        ctx.lineTo(sub[i].x + subNx[i] * hw, sub[i].y + subNy[i] * hw);
      }
      for (let i = sc - 1; i >= 0; i -= 1) {
        const hw = subWidths[i] * scale;
        ctx.lineTo(sub[i].x - subNx[i] * hw, sub[i].y - subNy[i] * hw);
      }
      ctx.closePath();
      const grad = ctx.createLinearGradient(sub[0].x, sub[0].y, sub[sc - 1].x, sub[sc - 1].y);
      const a0 = (Math.pow(uStart, 1.05) * aScale * fade).toFixed(3);
      const a1 = (Math.pow(uEnd, 1.05) * aScale * fade).toFixed(3);
      grad.addColorStop(0, `rgba(${rgb}, ${a0})`);
      grad.addColorStop(1, `rgba(${rgb}, ${a1})`);
      ctx.fillStyle = grad;
      ctx.fill();
    };
    drawLayer(1.18, '11, 29, 98', 0.46);
    drawLayer(0.94, '29, 92, 255', 0.88);
    drawLayer(0.56, '56, 217, 255', 0.96);
    drawLayer(0.24, '240, 253, 255', 0.99);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawLayer(0.76, '56, 217, 255', 0.24);
    ctx.restore();
  };

  for (let k = 0; k < kinks.length - 1; k += 1) {
    renderSpan(kinks[k], kinks[k + 1]);
  }
}

/** Draw directional wall-bounce shockwave half-rings & contact flash flare. */
export function drawBounceRing(
  ctx: CanvasRenderingContext2D,
  ring: BounceRing,
  unit: number,
  fade: number,
): void {
  const u = clamp(ring.age / ring.life, 0, 1);
  if (u >= 1) return;
  const ease = 1 - Math.pow(1 - u, 3);
  const r = lerp(ring.startR, ring.endR, ease);
  const a = (1 - Math.pow(u, 1.35)) * fade;
  if (a <= 0.01) return;

  ctx.save();
  ctx.translate(ring.x, ring.y);
  const normalAngle = Math.atan2(ring.ny, ring.nx);
  const halfSpan = ring.isWall ? Math.PI * 0.52 : Math.PI;
  ctx.lineCap = 'round';

  // Deep-cobalt outer contrast rim.
  ctx.strokeStyle = `rgba(11, 29, 98, ${(a * 0.68).toFixed(3)})`;
  ctx.lineWidth = (10 - 6.5 * ease) * unit * (0.75 + 0.45 * ring.power) + 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, normalAngle - halfSpan, normalAngle + halfSpan);
  ctx.stroke();

  // Electric azure shockwave body.
  ctx.strokeStyle = `rgba(56, 217, 255, ${(a * 0.96).toFixed(3)})`;
  ctx.lineWidth = (8.5 - 5.5 * ease) * unit * (0.75 + 0.45 * ring.power);
  ctx.beginPath();
  ctx.arc(0, 0, r, normalAngle - halfSpan, normalAngle + halfSpan);
  ctx.stroke();

  // White-hot inner lip.
  ctx.strokeStyle = `rgba(242, 253, 255, ${(a * 0.98).toFixed(3)})`;
  ctx.lineWidth = Math.max(1.4, (3.6 - 2.2 * ease) * unit);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, normalAngle - halfSpan * 0.92, normalAngle + halfSpan * 0.92);
  ctx.stroke();

  // Secondary trailing cyan echo arc.
  if (u > 0.08) {
    const u2 = clamp((u - 0.08) / 0.92, 0, 1);
    const e2 = 1 - Math.pow(1 - u2, 2.5);
    const r2 = lerp(ring.startR * 0.65, ring.endR * 1.24, e2);
    const a2 = (1 - u2) * 0.72 * fade;
    ctx.strokeStyle = `rgba(29, 92, 255, ${(a2 * 0.65).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.4, (4.2 - 3 * e2) * unit);
    ctx.beginPath();
    ctx.arc(0, 0, r2, normalAngle - halfSpan * 0.85, normalAngle + halfSpan * 0.85);
    ctx.stroke();
  }

  // Brief bright wall-contact flash flare on impact.
  if (u < 0.36) {
    const fu = 1 - u / 0.36;
    const flashR = (42 + 34 * ring.power) * unit * (0.75 + 0.45 * fu);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, flashR);
    g.addColorStop(0, `rgba(255, 255, 255, ${(fu * 0.95).toFixed(3)})`);
    g.addColorStop(0.26, `rgba(120, 232, 255, ${(fu * 0.78).toFixed(3)})`);
    g.addColorStop(0.6, `rgba(29, 92, 255, ${(fu * 0.36).toFixed(3)})`);
    g.addColorStop(1, 'rgba(29, 92, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, flashR, 0, Math.PI * 2);
    ctx.fill();

    // Sleek 4-point tapered anime diamond lens flare right at impact contact.
    const starLen = flashR * 0.68;
    const starW = flashR * 0.14;
    ctx.save();
    ctx.rotate(normalAngle);
    ctx.fillStyle = `rgba(255, 252, 232, ${(fu * 0.94).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(starLen, 0);
    ctx.quadraticCurveTo(starW * 0.7, starW * 0.7, 0, starLen * 0.9);
    ctx.quadraticCurveTo(-starW * 0.7, starW * 0.7, -starLen * 0.45, 0);
    ctx.quadraticCurveTo(-starW * 0.7, -starW * 0.7, 0, -starLen * 0.9);
    ctx.quadraticCurveTo(starW * 0.7, -starW * 0.7, starLen, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Mounts and plays the 60fps high-DPI Sonic the Hedgehog Spin-Dash canvas effect inside `stage`.
 *
 * - Full Spin-Dash trajectory (`durationMs > 600` or `maxBounces > 1`): simulates the exact
 *   `playSonicFlight` physics (shared `sonic.ts` curves + gravity + wall restitution + return glide),
 *   rendering the spinning `pigTemplate` energy ball, luminous curved comet ribbon, and explosive
 *   wall-bounce shockwave half-rings with cyan/gold ricochet sparks.
 * - Live-app launch (`maxBounces === 0 && durationMs <= 600`): explosive Spin-Dash launch vortex
 *   and directional speed-comet flare (while the real pet window flies).
 * - Live-app wall bounce (`maxBounces === 1 && durationMs <= 600`): crisp directional shockwave
 *   half-ring, contact flash, and shower of cyan/gold ricochet sparks aligned to the hit wall normal.
 */
export function runSonicCanvas(
  stage: HTMLElement,
  pigTemplate: HTMLTemplateElement,
  payload: EffectsExecutePayload,
  registerCleanup: (cleanup: () => void) => () => void,
): void {
  prewarmSonicPig(pigTemplate);

  const width = Math.max(1, payload.width);
  const height = Math.max(1, payload.height);
  const unit = clamp(payload.unit, 0.55, 1.5);
  const charge = clamp(payload.charge, 0.12, 1);
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  const isFullFlight = payload.maxBounces > 1 || payload.durationMs > 600;
  const isBounceBurst = !isFullFlight && payload.maxBounces > 0;

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-sonic';
  const canvas = document.createElement('canvas');
  canvas.className = 'lp-sonic-canvas';
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  layer.appendChild(canvas);
  stage.appendChild(layer);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    layer.remove();
    return;
  }

  const originX = clamp(payload.origin.x, 0, width);
  const originY = clamp(payload.origin.y, 0, height);
  const sparks: RicochetSpark[] = [];
  const rings: BounceRing[] = [];
  const trail: TrailSample[] = [];

  const spawnRicochetBurst = (
    bx: number,
    by: number,
    nx: number,
    ny: number,
    power: number,
    count: number,
    isWall: boolean,
  ): void => {
    const baseAngle = Math.atan2(ny, nx);
    const spread = isWall ? Math.PI * 0.48 : Math.PI;
    for (let i = 0; i < count; i += 1) {
      const a = baseAngle + rand(-spread, spread);
      const speed = rand(180, 620) * (0.68 + 0.55 * power) * unit;
      const roll = Math.random();
      const kind: RicochetSpark['kind'] =
        roll < 0.24 ? 'gold' : roll < 0.46 ? 'white' : roll < 0.8 ? 'cyan' : 'cobalt';
      sparks.push({
        x: bx,
        y: by,
        prevX: bx,
        prevY: by,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        age: 0,
        life: rand(0.24, 0.54),
        size: rand(2.2, 4.6) * unit * (0.8 + 0.35 * power),
        drag: rand(2.4, 4.2),
        gravity: (isWall ? 480 : 220) * unit,
        kind,
      });
    }
  };

  const spawnTrailSpark = (tx: number, ty: number, vx: number, vy: number): void => {
    if (sparks.length > 140) return;
    const roll = Math.random();
    const kind: RicochetSpark['kind'] = roll < 0.14 ? 'gold' : roll < 0.4 ? 'white' : 'cyan';
    const perpX = -vy;
    const perpY = vx;
    const pLen = Math.max(1, Math.hypot(perpX, perpY));
    const spread = rand(-180, 180) * unit;
    sparks.push({
      x: tx + (perpX / pLen) * rand(-16, 16) * unit,
      y: ty + (perpY / pLen) * rand(-16, 16) * unit,
      prevX: tx,
      prevY: ty,
      vx: -vx * rand(0.08, 0.22) + (perpX / pLen) * spread,
      vy: -vy * rand(0.08, 0.22) + (perpY / pLen) * spread,
      age: 0,
      life: rand(0.18, 0.36),
      size: rand(1.6, 3.2) * unit,
      drag: rand(3.5, 5.2),
      gravity: 120 * unit,
      kind,
    });
  };

  let rafId = 0;
  let disposed = false;
  let lastTs = 0;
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
    sparks.length = 0;
    rings.length = 0;
    trail.length = 0;
    canvas.width = 0;
    canvas.height = 0;
    canvas.remove();
    layer.remove();
  };
  unregister = registerCleanup(teardown);

  const updateSparks = (dt: number): void => {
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
      sp.vy = sp.vy * dragF + sp.gravity * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }
  };

  const renderSparks = (fade: number): void => {
    for (const sp of sparks) {
      const u = clamp(sp.age / sp.life, 0, 1);
      const a = (1 - Math.pow(u, 1.3)) * fade;
      if (a <= 0.02) continue;
      const dx = sp.vx * 0.026;
      const dy = sp.vy * 0.026;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const tailX = sp.x - dx;
      const tailY = sp.y - dy;
      const hw = Math.max(1.0, sp.size * 0.56 * (1 - 0.35 * u));

      // Subtle cobalt contrast rim keeps bright sparks sharp on pure white desktops.
      ctx.fillStyle = `rgba(11, 29, 98, ${(a * 0.34).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(sp.x + nx * (hw + 0.9), sp.y + ny * (hw + 0.9));
      ctx.lineTo(sp.x + (dx / len) * (hw + 1.4), sp.y + (dy / len) * (hw + 1.4));
      ctx.lineTo(sp.x - nx * (hw + 0.9), sp.y - ny * (hw + 0.9));
      ctx.closePath();
      ctx.fill();

      // Razor-sharp electric spark wedge.
      ctx.fillStyle = sparkColor(sp.kind, u);
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(sp.x + nx * hw, sp.y + ny * hw);
      ctx.lineTo(sp.x + (dx / len) * (hw * 1.3), sp.y + (dy / len) * (hw * 1.3));
      ctx.lineTo(sp.x - nx * hw, sp.y - ny * hw);
      ctx.closePath();
      ctx.fill();
    }
  };

  const updateRings = (dt: number): void => {
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      rings[i].age += dt;
      if (rings[i].age >= rings[i].life) rings.splice(i, 1);
    }
  };

  // ---------- Mode B / C: Crisp Real-App Launch Vortex or Wall-Bounce Impact ----------
  if (!isFullFlight) {
    const durationSec = Math.max(0.42, clamp(payload.durationMs, 260, 620) / 1000);
    const normal = isBounceBurst
      ? detectWallNormal({ x: originX, y: originY }, width, height)
      : (() => {
          const dx = payload.target.x - originX;
          const dy = payload.target.y - originY;
          const len = Math.hypot(dx, dy);
          return len > 2 ? { x: dx / len, y: dy / len } : { x: payload.facing === 'right' ? 1 : -1, y: 0 };
        })();

    rings.push({
      x: originX,
      y: originY,
      nx: normal.x,
      ny: normal.y,
      age: 0,
      life: 0.36 + 0.08 * charge,
      startR: 16 * unit,
      endR: (isBounceBurst ? 86 : 104) * unit * (0.85 + 0.45 * charge),
      power: charge,
      isWall: isBounceBurst,
    });
    spawnRicochetBurst(
      originX,
      originY,
      normal.x,
      normal.y,
      charge,
      Math.round((isBounceBurst ? 22 : 24) + charge * 10),
      isBounceBurst,
    );

    const frameBurst = (ts: number): void => {
      if (disposed) return;
      const elapsed = Math.max(0, (ts - startTs) / 1000);
      const dt = lastTs === 0 ? 1 / 60 : clamp((ts - lastTs) / 1000, 0.001, 0.045);
      lastTs = ts;

      if (elapsed >= durationSec + 0.14) {
        teardown();
        return;
      }

      updateRings(dt);
      updateSparks(dt);
      const fade = elapsed > durationSec * 0.72 ? clamp((durationSec + 0.12 - elapsed) / (durationSec * 0.28 + 0.12), 0, 1) : 1;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      for (const r of rings) drawBounceRing(ctx, r, unit, fade);

      // Brief fading Spin-Dash vortex echo at launch point (Mode B).
      if (!isBounceBurst && elapsed < 0.28) {
        const echoFade = (1 - elapsed / 0.28) * 0.72;
        const spinDir = normal.x >= 0 ? 1 : -1;
        drawSpinDashBall(
          ctx,
          originX + normal.x * elapsed * 240 * unit,
          originY + normal.y * elapsed * 240 * unit,
          44 * unit * (0.8 + 0.35 * (elapsed / 0.28)),
          elapsed * 32 * spinDir,
          spinDir,
          charge,
          elapsed,
          cachedSprites,
          1.12,
          0.9,
          Math.atan2(normal.y, normal.x),
          echoFade,
        );
      }

      renderSparks(fade);

      if (rings.length === 0 && sparks.length === 0) {
        teardown();
        return;
      }
      rafId = requestAnimationFrame(frameBurst);
    };

    rafId = requestAnimationFrame(frameBurst);
    return;
  }

  // ---------- Mode A: Full Self-Contained Spin-Dash Flight (exact pet-window.ts physics) ----------
  const halfPet = (PET_BASE_SIZE * 0.5) * unit * 0.62;
  const ballRadius = Math.max(36, 48 * unit);
  const minX = halfPet;
  const maxX = Math.max(minX + 1, width - halfPet);
  const minY = halfPet;
  const maxY = Math.max(minY + 1, height - halfPet);

  let x = clamp(originX, minX, maxX);
  let y = clamp(originY, minY, maxY);
  const dx = payload.target.x - originX;
  const dy = payload.target.y - originY;
  const dist = Math.hypot(dx, dy);
  const dir =
    dist < 0.5
      ? { x: payload.facing === 'right' ? 1 : -1, y: 0 }
      : { x: dx / dist, y: dy / dist };
  const displayDiag = Math.hypot(width, height);
  const launchSpeed = sonicLaunchSpeed(charge, dist, displayDiag);
  const gravity = LONG_PRESS_TUNING_DEFAULTS.sonicGravity;
  const lifeSec = clamp(payload.durationMs / 1000, 0.7, 5.5);
  const maxBounces = Math.max(1, Math.round(payload.maxBounces));
  const trailMaxAge = 0.34;

  let vx = dir.x * launchSpeed;
  let vy = dir.y * launchSpeed;
  let spinReserve = sonicChargeOmega(charge);
  let spinDir: -1 | 1 =
    Math.abs(dx) > 12 ? (dx >= 0 ? 1 : -1) : payload.facing === 'right' ? 1 : -1;
  let spinAngle = 0;
  let bounces = 0;
  let fadeStartAt = -1;
  let phase: 'fly' | 'return' = 'fly';
  let returnStart = 0;
  let returnFromX = x;
  let returnFromY = y;
  let impactSquash = 0;
  let impactNormalAngle = 0;
  let trailSparkAcc = 0;

  // Launch shockwave ring + burst sparks.
  rings.push({
    x,
    y,
    nx: dir.x,
    ny: dir.y,
    age: 0,
    life: 0.38,
    startR: ballRadius * 0.45,
    endR: ballRadius * 2.15,
    power: sonicSpeedIntensity(launchSpeed),
    isWall: false,
  });
  spawnRicochetBurst(x, y, -dir.x, -dir.y, sonicSpeedIntensity(launchSpeed), 18, false);
  trail.push({ x, y, age: 0, speed: launchSpeed });

  const frameFlight = (ts: number): void => {
    if (disposed) return;
    const elapsed = Math.max(0, (ts - startTs) / 1000);
    const frameDt = lastTs === 0 ? 1 / 60 : clamp((ts - lastTs) / 1000, 0.001, 0.1);
    lastTs = ts;

    // Sub-step physics at <= 1/60s so comet ribbon stays silky & never tunnels even on slow frames.
    const steps = Math.max(1, Math.ceil(frameDt / (1 / 60)));
    const dt = frameDt / steps;
    let ballAlpha = 1;
    let ribbonFade = 1;
    let curSpeed = Math.hypot(vx, vy);
    let intensity = sonicSpeedIntensity(curSpeed);

    for (let st = 0; st < steps; st += 1) {
      const stepElapsed = elapsed - frameDt + dt * (st + 1);
      for (let i = trail.length - 1; i >= 0; i -= 1) {
        trail[i].age += dt;
        if (trail[i].age > trailMaxAge) trail.splice(i, 1);
      }
      impactSquash = Math.max(0, impactSquash - dt * 6.5);
      curSpeed = Math.hypot(vx, vy);
      intensity = sonicSpeedIntensity(curSpeed);

      if (phase === 'fly') {
        const capEnd = fadeStartAt >= 0 ? Math.min(lifeSec, fadeStartAt + 0.28) : lifeSec;
        if (stepElapsed >= capEnd) {
          phase = 'return';
          returnStart = stepElapsed;
          returnFromX = x;
          returnFromY = y;
        } else {
          const airDrag = Math.exp(-0.07 * dt);
          vx *= airDrag;
          vy = vy * airDrag + gravity * dt;
          spinReserve *= Math.exp(-0.18 * dt);
          x += vx * dt;
          y += vy * dt;

          let bounced = false;
          let hitX = x;
          let hitY = y;
          let nx = 0;
          let ny = 0;
          const impactSpeed = Math.hypot(vx, vy);

          if (x < minX) {
            x = minX;
            hitX = 10;
            hitY = y;
            nx = 1;
            ny = 0;
            vx = Math.abs(vx) * 0.92;
            spinReserve *= 0.88;
            if (Math.abs(vx) > 35) spinDir = 1;
            bounced = true;
          } else if (x > maxX) {
            x = maxX;
            hitX = width - 10;
            hitY = y;
            nx = -1;
            ny = 0;
            vx = -Math.abs(vx) * 0.92;
            spinReserve *= 0.88;
            if (Math.abs(vx) > 35) spinDir = -1;
            bounced = true;
          }
          if (y < minY) {
            y = minY;
            hitX = bounced ? hitX : x;
            hitY = 10;
            nx = bounced ? nx : 0;
            ny = 1;
            vy = Math.abs(vy) * 0.92;
            spinReserve *= 0.9;
            bounced = true;
          } else if (y > maxY) {
            y = maxY;
            hitX = bounced ? hitX : x;
            hitY = height - 10;
            nx = bounced ? nx : 0;
            ny = -1;
            vy = -Math.abs(vy) * 0.84;
            vx *= 0.95;
            spinReserve *= 0.86;
            bounced = true;
          }

          if (bounced) {
            const nLen = Math.max(1, Math.hypot(nx, ny));
            nx /= nLen;
            ny /= nLen;
            bounces += 1;
            if (bounces >= maxBounces && fadeStartAt < 0) fadeStartAt = stepElapsed;
            const bPower = sonicSpeedIntensity(impactSpeed);
            impactSquash = 0.28 + 0.14 * bPower;
            impactNormalAngle = Math.atan2(ny, nx);
            rings.push({
              x: hitX,
              y: hitY,
              nx,
              ny,
              age: 0,
              life: 0.48 + 0.1 * bPower,
              startR: 16 * unit,
              endR: (116 + 48 * bPower) * unit,
              power: bPower,
              isWall: true,
            });
            spawnRicochetBurst(hitX, hitY, nx, ny, bPower, Math.round(26 + 12 * bPower), true);
          }

          const omega = spinDir * sonicFlightOmega(spinReserve, curSpeed, unit);
          spinAngle += omega * dt;
          trail.push({ x, y, age: 0, speed: curSpeed });
          trailSparkAcc += dt * (46 + 46 * intensity);
          while (trailSparkAcc >= 1) {
            trailSparkAcc -= 1;
            spawnTrailSpark(x, y, vx, vy);
          }
        }
      }

      if (phase === 'return') {
        const u = clamp((stepElapsed - returnStart) / 0.28, 0, 1);
        const ease = smoothstep(0, 1, u);
        x = lerp(returnFromX, originX, ease);
        y = lerp(returnFromY, originY, ease);
        spinAngle += spinDir * (1 - u) * 14 * dt;
        ballAlpha = 1 - smoothstep(0.62, 1, u);
        ribbonFade = 1 - u;
        trail.push({ x, y, age: 0, speed: 600 * (1 - u) });
      }

      updateRings(dt);
      updateSparks(dt);
    }

    if (phase === 'return' && elapsed - returnStart >= 0.34 && rings.length === 0 && sparks.length === 0) {
      teardown();
      return;
    }

    // ---------- Render High-DPI Spin-Dash Scene ----------
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    drawCometRibbon(ctx, trail, ballRadius * 0.96, trailMaxAge, ribbonFade);
    renderSparks(1);
    for (const r of rings) drawBounceRing(ctx, r, unit, 1);

    if (ballAlpha > 0.01) {
      const squashX = 1 - impactSquash * 0.65;
      const squashY = 1 + impactSquash * 0.52;
      const velAngle = impactSquash > 0.04 ? impactNormalAngle : Math.atan2(vy, vx);
      drawSpinDashBall(
        ctx,
        x,
        y,
        ballRadius,
        spinAngle,
        spinDir,
        intensity,
        elapsed,
        cachedSprites,
        squashX,
        squashY,
        velAngle,
        ballAlpha,
      );
    }

    rafId = requestAnimationFrame(frameFlight);
  };

  rafId = requestAnimationFrame(frameFlight);
}
