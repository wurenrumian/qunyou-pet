import type { EffectsExecutePayload } from '../preload/effects';
import {
  SANDEVISTAN_ACT_BLITZ_END,
  SANDEVISTAN_ACT_CASCADE_END,
  SANDEVISTAN_ACT_HOLD_END,
  SANDEVISTAN_ACT_IGNITE,
  SANDEVISTAN_PALETTE,
  buildSandevistanPath,
  sampleSandevistanPath,
  sandevistanColorAt,
  type SandevistanPath,
  type SandevistanWaypoint,
} from '../shared/sonic';

/** Resolution of each baked offscreen pig silhouette sprite (px). */
const SPRITE_SIZE = 256;
/** Number of smoothly interpolated spectral pigment stops pre-baked for zero-lag drawing. */
const SPECTRAL_STOPS = 14;
/** Real pet SVG size inside the 220x220 pet window (`.sway` is 188x188 centered at y - 4). */
const PET_SVG_SIZE = 188;
const PET_SVG_OFFSET_Y = -4;

interface SandevistanSprites {
  hero: HTMLCanvasElement;
  heroCyan: HTMLCanvasElement;
  heroMagenta: HTMLCanvasElement;
  rimDark: HTMLCanvasElement;
  spectral: HTMLCanvasElement[];
  /** Crisp inner rim highlight tinted brighter toward white for punch on dark & light walls. */
  spectralBright: HTMLCanvasElement[];
  /** Pre-computed RGB strings matching `spectral`. */
  colors: string[];
}

interface CyberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  age: number;
  color: string;
  width: number;
}

interface WaypointBurstState {
  triggered: boolean;
  triggeredAt: number;
}

let cachedSprites: SandevistanSprites | null = null;
let spritePromise: Promise<SandevistanSprites | null> | null = null;
let cachedSvgSource: string | null = null;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic pseudo-random float in [0, 1] for stable glitch slicing across frames. */
function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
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

function blendWithWhite(rgbColor: string, amount: number): string {
  const m = rgbColor.match(/\d+/g);
  if (!m || m.length < 3) return '#ffffff';
  const r = Math.round(lerp(Number(m[0]), 255, amount));
  const g = Math.round(lerp(Number(m[1]), 255, amount));
  const b = Math.round(lerp(Number(m[2]), 255, amount));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Extract clean standalone SVG markup from the shared `#piglet-template`. */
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

function bakeSpritesFromImage(img: HTMLImageElement): SandevistanSprites {
  const [hero, heroCtx] = makeCanvas(SPRITE_SIZE);
  heroCtx.drawImage(img, 0, 0, SPRITE_SIZE, SPRITE_SIZE);

  // Subtle dark-indigo contrast rim (sleek 2.5px halo instead of thick dark blob) for light walls.
  const solidDark = tintSilhouette(hero, 'rgba(10, 14, 34, 0.92)');
  const [rimDark, rimCtx] = makeCanvas(SPRITE_SIZE);
  const pad = 2.5;
  for (const [ox, oy] of [
    [-pad, 0],
    [pad, 0],
    [0, -pad],
    [0, pad],
  ]) {
    rimCtx.drawImage(solidDark, ox, oy);
  }
  // Punch out the interior slightly so rimDark stays a clean thin contour outline!
  rimCtx.globalCompositeOperation = 'destination-out';
  rimCtx.globalAlpha = 0.72;
  rimCtx.drawImage(hero, 0, 0);
  rimCtx.globalCompositeOperation = 'source-over';
  rimCtx.globalAlpha = 1;

  const heroCyan = tintSilhouette(hero, '#00f0d8');
  const heroMagenta = tintSilhouette(hero, '#ff2ea6');

  const spectral: HTMLCanvasElement[] = [];
  const spectralBright: HTMLCanvasElement[] = [];
  const colors: string[] = [];
  for (let i = 0; i < SPECTRAL_STOPS; i += 1) {
    const t = i / (SPECTRAL_STOPS - 1);
    const baseColor = sandevistanColorAt(t);
    const brightColor = blendWithWhite(baseColor, 0.42);
    colors.push(baseColor);
    const [layer, lCtx] = makeCanvas(SPRITE_SIZE);
    // Subtle translucent colored fill + luminous outer edge feel
    const tinted = tintSilhouette(hero, baseColor);
    lCtx.globalAlpha = 0.88;
    lCtx.drawImage(tinted, 0, 0);
    // Bright neon inner core stripe feel
    const core = tintSilhouette(hero, brightColor);
    lCtx.globalCompositeOperation = 'lighter';
    lCtx.globalAlpha = 0.24;
    lCtx.drawImage(core, 0, 0);
    // Crisp dark horizontal scanline cutouts baked lightly into each sprite for Edgerunners texture.
    lCtx.globalCompositeOperation = 'destination-out';
    lCtx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    for (let y = 2; y < SPRITE_SIZE; y += 8) {
      lCtx.fillRect(0, y, SPRITE_SIZE, 2);
    }
    lCtx.globalCompositeOperation = 'source-over';
    spectral.push(layer);
    spectralBright.push(core);
  }

  return { hero, heroCyan, heroMagenta, rimDark, spectral, spectralBright, colors };
}

/** Pre-bake the Edgerunners spectral pig silhouettes once (safe to call on aim or init). */
export function prewarmSandevistanPig(pigTemplate: HTMLTemplateElement): void {
  const svg = serializePigSvg(pigTemplate);
  if (!svg) return;
  if (cachedSprites && cachedSvgSource === svg) return;
  if (spritePromise && cachedSvgSource === svg) return;
  cachedSvgSource = svg;
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  spritePromise = new Promise<SandevistanSprites | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        cachedSprites = bakeSpritesFromImage(img);
        resolve(cachedSprites);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/** Fallback vector silhouette used only if SVG decode has not completed on frame 0. */
function drawFallbackSilhouette(
  ctx: CanvasRenderingContext2D,
  size: number,
  color: string,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.36, size * 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a pig sprite (with optional horizontal flip, tilt, chromatic split, and glitch scanline slicing).
 */
function drawSpriteTransformed(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  x: number,
  y: number,
  size: number,
  facingLeft: boolean,
  tiltRad: number,
  alpha: number,
  scaleX = 1,
  scaleY = 1,
  glitchAmount = 0,
  glitchSeed = 0,
): void {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  // Noto pig SVG faces LEFT by default; flip horizontally when traveling RIGHT.
  const flip = facingLeft ? 1 : -1;
  ctx.scale(flip * scaleX, scaleY);
  ctx.globalAlpha = clamp(alpha, 0, 1);

  const half = size * 0.5;
  if (glitchAmount < 0.02) {
    ctx.drawImage(img, -half, -half, size, size);
    ctx.restore();
    return;
  }

  // Horizontal cyber-glitch slice strips.
  const slices = 7;
  const srcH = img.height / slices;
  const dstH = size / slices;
  for (let i = 0; i < slices; i += 1) {
    const r = hash1(glitchSeed * 13.7 + i * 7.3);
    const shouldShift = r > 0.38;
    const shift = shouldShift ? (hash1(glitchSeed * 31.1 + i * 19.9) * 2 - 1) * glitchAmount : 0;
    const extraW = r > 0.8 ? glitchAmount * 0.35 : 0;
    ctx.drawImage(
      img,
      0,
      i * srcH,
      img.width,
      srcH,
      -half + shift - extraW * 0.5,
      -half + i * dstH,
      size + extraW,
      dstH + 0.6,
    );
  }
  ctx.restore();
}

/**
 * Draw the blazing horizontal edge flash (subtle cyan/magenta chromatic border vignette).
 */
function drawChromaticEdgeFlash(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
  t: number,
): void {
  if (intensity <= 0.005) return;
  ctx.save();
  const edgeW = Math.min(w * 0.26, 280);
  // Left emerald-cyan chromatic rim
  const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
  leftGrad.addColorStop(0, `rgba(0, 240, 216, ${(0.34 * intensity).toFixed(3)})`);
  leftGrad.addColorStop(0.35, `rgba(45, 255, 122, ${(0.14 * intensity).toFixed(3)})`);
  leftGrad.addColorStop(1, 'rgba(0, 240, 216, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, edgeW, h);

  // Right hot-magenta/crimson chromatic rim
  const rightGrad = ctx.createLinearGradient(w, 0, w - edgeW, 0);
  rightGrad.addColorStop(0, `rgba(255, 46, 166, ${(0.32 * intensity).toFixed(3)})`);
  rightGrad.addColorStop(0.35, `rgba(255, 59, 78, ${(0.14 * intensity).toFixed(3)})`);
  rightGrad.addColorStop(1, 'rgba(255, 46, 166, 0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(w - edgeW, 0, edgeW, h);

  // Subtle horizontal time-dilation scanlines sweeping vertically.
  ctx.fillStyle = `rgba(0, 240, 216, ${(0.14 * intensity).toFixed(3)})`;
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const bandY = ((hash1(i * 17.3 + Math.floor(t * 16)) * h) % h);
    const bandH = i % 3 === 0 ? 2.4 : 1.2;
    ctx.fillRect(0, bandY, w, bandH);
  }
  ctx.fillStyle = `rgba(255, 46, 166, ${(0.12 * intensity).toFixed(3)})`;
  for (let i = 0; i < 6; i += 1) {
    const bandY = ((hash1(i * 41.9 + 5 + Math.floor(t * 14)) * h) % h);
    ctx.fillRect(0, bandY, w, 1.4);
  }
  ctx.restore();
}

/**
 * Draw expanding segmented cyber shock-rings with rotating arc ticks.
 */
function drawCyberRings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  progress: number,
  maxRadius: number,
  alpha: number,
  primaryColor = '#00f0d8',
  secondaryColor = '#ff2ea6',
): void {
  if (alpha <= 0.005 || progress <= 0 || progress >= 1) return;
  const ease = 1 - Math.pow(1 - progress, 3);
  const rOuter = maxRadius * (0.18 + 0.82 * ease);
  const rInner = rOuter * 0.68;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = clamp(alpha, 0, 1);

  // Subtle dark backing arc for light desktop contrast.
  ctx.strokeStyle = 'rgba(10, 16, 36, 0.42)';
  ctx.lineWidth = 5.5 * (1 - progress * 0.55);
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  // Outer segmented neon emerald-cyan ring
  ctx.rotate(progress * 1.4);
  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = Math.max(1.2, 3.2 * (1 - progress * 0.6));
  ctx.setLineDash([rOuter * 0.42, rOuter * 0.16, rOuter * 0.22, rOuter * 0.18]);
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  // Inner magenta counter-rotating arc
  ctx.rotate(-progress * 2.9);
  ctx.strokeStyle = secondaryColor;
  ctx.lineWidth = Math.max(1, 2.2 * (1 - progress * 0.65));
  ctx.setLineDash([rInner * 0.55, rInner * 0.35]);
  ctx.beginPath();
  ctx.arc(0, 0, rInner, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  // Crisp cardinal HUD ticks
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    const tx1 = Math.cos(a) * (rOuter - 7);
    const ty1 = Math.sin(a) * (rOuter - 7);
    const tx2 = Math.cos(a) * (rOuter + 10);
    const ty2 = Math.sin(a) * (rOuter + 10);
    ctx.beginPath();
    ctx.moveTo(tx1, ty1);
    ctx.lineTo(tx2, ty2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw razor-thin spectral ribbon speed-streaks tracing the path from tailU to headU.
 */
function drawSpeedRibbon(
  ctx: CanvasRenderingContext2D,
  path: SandevistanPath,
  tailU: number,
  headU: number,
  unit: number,
  globalAlpha: number,
  nowSec: number,
): void {
  if (globalAlpha <= 0.005 || headU <= tailU + 0.005) return;
  const segCount = Math.min(84, Math.max(24, Math.round((headU - tailU) * 90)));
  const offsets = [-34, -18, 0, 18, 34].map((o) => o * unit);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let strand = 0; strand < offsets.length; strand += 1) {
    const lateral = offsets[strand];
    const isCenter = strand === 2;
    for (let i = 0; i < segCount; i += 1) {
      const f0 = i / segCount;
      const f1 = (i + 1) / segCount;
      const u0 = lerp(tailU, headU, f0);
      const u1 = lerp(tailU, headU, f1);
      const s0 = sampleSandevistanPath(path, u0);
      const s1 = sampleSandevistanPath(path, u1);
      const len0 = Math.max(1e-4, Math.hypot(s0.vx, s0.vy));
      const len1 = Math.max(1e-4, Math.hypot(s1.vx, s1.vy));
      const n0x = -s0.vy / len0;
      const n0y = s0.vx / len0;
      const n1x = -s1.vy / len1;
      const n1y = s1.vx / len1;
      // Subtle high-speed jitter on outer shear streaks.
      const j = isCenter ? 0 : Math.sin(nowSec * 36 + i * 0.9 + strand * 2.1) * 3.5 * unit;
      const x0 = s0.x + n0x * (lateral + j);
      const y0 = s0.y + n0y * (lateral + j);
      const x1 = s1.x + n1x * (lateral + j);
      const y1 = s1.y + n1y * (lateral + j);

      const fade = Math.sin(clamp(f0, 0, 1) * Math.PI * 0.95);
      const color = sandevistanColorAt(clamp(f0 * 0.92 + (strand - 2) * 0.05, 0, 1));
      const w = (isCenter ? 3.8 : 2.1) * unit * (0.4 + 0.85 * f0);

      // Subtle dark backing under center & mid streaks so light desktops stay punchy.
      if (Math.abs(strand - 2) <= 1) {
        ctx.strokeStyle = `rgba(10, 16, 38, ${(0.24 * fade * globalAlpha).toFixed(3)})`;
        ctx.lineWidth = w + 2.4 * unit;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      ctx.strokeStyle = color;
      ctx.globalAlpha = clamp((isCenter ? 0.56 : 0.44) * fade * globalAlpha, 0, 1);
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draw crisp cyber-HUD corner brackets & diamond flash at a sharp blink corner waypoint.
 */
function drawWaypointHud(
  ctx: CanvasRenderingContext2D,
  wp: SandevistanWaypoint,
  ageSec: number,
  unit: number,
  globalAlpha: number,
): void {
  const life = wp.isTarget ? 0.95 : 0.55;
  if (ageSec < 0 || ageSec > life || globalAlpha <= 0.01) return;
  const p = clamp(ageSec / life, 0, 1);
  const fade = (1 - Math.pow(p, 1.8)) * globalAlpha;
  const r = (wp.isTarget ? 28 + 38 * (1 - Math.pow(1 - p, 3)) : 18 + 20 * p) * unit;
  const arm = (wp.isTarget ? 11 : 7) * unit;
  const color = wp.isTarget ? '#00f0d8' : sandevistanColorAt(wp.u);

  ctx.save();
  ctx.translate(wp.x, wp.y);
  ctx.globalAlpha = clamp(fade, 0, 1);

  // Crisp impact diamond on fresh hit
  if (p < 0.42) {
    const dp = 1 - p / 0.42;
    const dr = (wp.isTarget ? 26 : 16) * unit * (0.4 + 0.8 * (1 - dp));
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.85 * dp).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -dr);
    ctx.lineTo(dr * 0.45, 0);
    ctx.lineTo(0, dr);
    ctx.lineTo(-dr * 0.45, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Dark backing + neon corner brackets
  for (const [stroke, lw] of [
    ['rgba(10, 16, 36, 0.58)', 4.2 * unit],
    [color, 2.0 * unit],
  ] as const) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineCap = 'square';
    ctx.beginPath();
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      ctx.moveTo(sx * r, sy * (r - arm));
      ctx.lineTo(sx * r, sy * r);
      ctx.lineTo(sx * (r - arm), sy * r);
    }
    ctx.stroke();
  }

  // Tiny center crosshair tick on target
  if (wp.isTarget) {
    ctx.strokeStyle = '#ff2ea6';
    ctx.lineWidth = 1.6 * unit;
    ctx.beginPath();
    ctx.moveTo(-7 * unit, 0);
    ctx.lineTo(7 * unit, 0);
    ctx.moveTo(0, -7 * unit);
    ctx.lineTo(0, 7 * unit);
    ctx.stroke();
  }

  // Crisp tiny cyber coordinate tick label with high-contrast pill backing
  ctx.font = `700 ${Math.round(10.5 * unit)}px Consolas, ui-monospace, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const label = wp.isTarget ? 'LOCK//MAX' : `BLINK:${Math.round(wp.u * 100)}%`;
  const textW = ctx.measureText(label).width;
  const lx = r + 8 * unit;
  const ly = -r - 2 * unit;
  const padX = 5 * unit;
  const boxH = 15 * unit;
  ctx.fillStyle = 'rgba(8, 12, 28, 0.82)';
  ctx.beginPath();
  ctx.roundRect(lx - padX, ly - boxH * 0.5, textW + padX * 2, boxH, 3 * unit);
  ctx.fill();
  ctx.strokeStyle = wp.isTarget ? '#00f0d8' : color;
  ctx.lineWidth = 1.1 * unit;
  ctx.stroke();
  ctx.fillStyle = wp.isTarget ? '#eafffb' : '#ffffff';
  ctx.fillText(label, lx, ly + 0.5 * unit);
  ctx.restore();
}

function spawnCyberSparks(
  sparks: CyberSpark[],
  x: number,
  y: number,
  count: number,
  colorHint: string,
  unit: number,
  speedScale = 1,
): void {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const speed = (160 + Math.random() * 380) * speedScale * unit;
    const color =
      Math.random() < 0.45
        ? colorHint
        : SANDEVISTAN_PALETTE[Math.floor(Math.random() * SANDEVISTAN_PALETTE.length)];
    sparks.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      len: (10 + Math.random() * 22) * unit,
      life: 0.24 + Math.random() * 0.34,
      age: 0,
      color,
      width: (1.4 + Math.random() * 1.8) * unit,
    });
  }
}

/**
 * 4-Act Cyberpunk: Edgerunners Sandevistan high-DPI Canvas engine.
 *
 * Act 1 (0–14%):   Cyberware ignition, chromatic edge split, expanding cyber-rings & scanline ripple.
 * Act 2 (14–68%):  Hyper-speed multi-blink blitz leaving 20–32 rainbow spectral afterimages.
 * Act 3 (68–90%):  Dramatic frozen mid-air still-frame beat, then tail-to-head scanline cascade wipe.
 * Act 4 (90–100%): Clean chromatic settle & guaranteed DOM/rAF teardown.
 */
export function runSandevistanCanvas(
  stage: HTMLElement,
  pigTemplate: HTMLTemplateElement,
  payload: EffectsExecutePayload,
  registerCleanup: (cleanup: () => void) => () => void,
): void {
  // Kick off silhouette baking immediately if not already cached.
  prewarmSandevistanPig(pigTemplate);

  const width = Math.max(1, payload.width);
  const height = Math.max(1, payload.height);
  const unit = clamp(payload.unit, 0.5, 2.0);
  const charge = clamp(payload.charge, 0, 1);
  const durationSec = Math.max(1.0, payload.durationMs / 1000);
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-sandevistan';
  const canvas = document.createElement('canvas');
  canvas.className = 'lp-sandevistan-canvas';
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  layer.appendChild(canvas);
  stage.appendChild(layer);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    layer.remove();
    return;
  }

  const pigSize = PET_SVG_SIZE * unit;
  const originCenter = { x: payload.origin.x, y: payload.origin.y + PET_SVG_OFFSET_Y * unit };
  const targetCenter = { x: payload.target.x, y: payload.target.y + PET_SVG_OFFSET_Y * unit };
  const path = buildSandevistanPath(originCenter, targetCenter, width, height, charge, unit);

  // 18–26 crisply spaced spectral afterimage silhouettes along the ribbon so the spectrum & speed streaks breathe.
  const afterimageCount = Math.round(
    clamp(16 + charge * 6 + (path.totalLen / 2200) * 4, 18, 26),
  );
  const afterimages = Array.from({ length: afterimageCount }, (_, idx) => {
    const frac = idx / Math.max(1, afterimageCount - 1);
    const u = lerp(0.025, 0.965, frac);
    const sample = sampleSandevistanPath(path, u);
    const colorIdx = Math.min(
      SPECTRAL_STOPS - 1,
      Math.round(frac * (SPECTRAL_STOPS - 1)),
    );
    const tiltMax = 0.24;
    const rawTilt = Math.sin(sample.angle) * 0.16;
    const tilt = clamp((sample.facingLeft ? -1 : 1) * rawTilt, -tiltMax, tiltMax);
    return { u, frac, sample, colorIdx, tilt, idx };
  });

  const waypointStates: WaypointBurstState[] = path.waypoints.map(() => ({
    triggered: false,
    triggeredAt: -1,
  }));
  const sparks: CyberSpark[] = [];
  let igniteBurstDone = false;
  let landingBurstDone = false;
  let cascadeSparkIdx = -1;

  const initialFacingLeft = payload.target.x < payload.origin.x - 10
    ? true
    : payload.target.x > payload.origin.x + 10
      ? false
      : payload.facing === 'left';

  let rafId = 0;
  let disposed = false;
  const startTs = performance.now();
  let lastTs = startTs;

  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    sparks.length = 0;
    canvas.width = 0;
    canvas.height = 0;
    canvas.remove();
    layer.remove();
  };
  const unregister = registerCleanup(cleanup);

  const renderFrame = (ts: number): void => {
    rafId = 0;
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const elapsed = (ts - startTs) / 1000;
    const p = clamp(elapsed / durationSec, 0, 1);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const sprites = cachedSprites;

    // Normalized sub-phases
    const igniteP = clamp(p / SANDEVISTAN_ACT_IGNITE, 0, 1);
    const blitzP = clamp(
      (p - SANDEVISTAN_ACT_IGNITE) / (SANDEVISTAN_ACT_BLITZ_END - SANDEVISTAN_ACT_IGNITE),
      0,
      1,
    );
    const holdP = clamp(
      (p - SANDEVISTAN_ACT_BLITZ_END) / (SANDEVISTAN_ACT_HOLD_END - SANDEVISTAN_ACT_BLITZ_END),
      0,
      1,
    );
    const cascadeP = clamp(
      (p - SANDEVISTAN_ACT_HOLD_END) / (SANDEVISTAN_ACT_CASCADE_END - SANDEVISTAN_ACT_HOLD_END),
      0,
      1,
    );
    const fadeP = clamp(
      (p - SANDEVISTAN_ACT_CASCADE_END) / (1 - SANDEVISTAN_ACT_CASCADE_END),
      0,
      1,
    );

    // Subtle chromatic edge pulse strongest at ignition, active during blitz, fades cleanly at resume.
    let edgeIntensity = 0;
    if (p < SANDEVISTAN_ACT_IGNITE) {
      edgeIntensity = Math.sin(igniteP * Math.PI * 0.65) * 1.0;
    } else if (p < SANDEVISTAN_ACT_BLITZ_END) {
      edgeIntensity = 0.56 + 0.14 * Math.sin(elapsed * 22);
    } else if (p < SANDEVISTAN_ACT_HOLD_END) {
      edgeIntensity = 0.62 - 0.1 * holdP;
    } else if (p < SANDEVISTAN_ACT_CASCADE_END) {
      edgeIntensity = 0.52 * (1 - cascadeP * 0.72);
    } else {
      edgeIntensity = 0.14 * (1 - fadeP);
    }
    drawChromaticEdgeFlash(ctx, width, height, edgeIntensity, elapsed);

    // Act 1 ignition sparks & expanding cyber-rings
    if (!igniteBurstDone && p >= 0.015) {
      igniteBurstDone = true;
      spawnCyberSparks(sparks, originCenter.x, originCenter.y, 18, '#2dff7a', unit, 1.05);
    }
    if (p < SANDEVISTAN_ACT_BLITZ_END) {
      const ringLife = 0.42;
      const ringP = clamp(p / ringLife, 0, 1);
      if (ringP < 1) {
        drawCyberRings(
          ctx,
          originCenter.x,
          originCenter.y,
          ringP,
          Math.max(150, 220 * unit),
          (1 - ringP) * 0.92,
          '#2dff7a',
          '#ff2ea6',
        );
      }
    }

    // Determine lead progress along the blitz path with snappy Edgerunners acceleration.
    const leadU =
      p < SANDEVISTAN_ACT_IGNITE
        ? 0
        : p < SANDEVISTAN_ACT_BLITZ_END
          ? blitzP < 0.5
            ? 2 * blitzP * blitzP
            : 1 - Math.pow(-2 * blitzP + 2, 2) / 2
          : 1;

    // Trigger waypoint corner bursts & sparks as the blitz slices through them.
    if (p >= SANDEVISTAN_ACT_IGNITE) {
      for (let i = 0; i < path.waypoints.length; i += 1) {
        const wp = path.waypoints[i];
        const st = waypointStates[i];
        if (!st.triggered && leadU >= wp.u) {
          st.triggered = true;
          st.triggeredAt = elapsed;
          spawnCyberSparks(
            sparks,
            wp.x,
            wp.y,
            wp.isTarget ? 26 : 14,
            wp.isTarget ? '#00f0d8' : sandevistanColorAt(wp.u),
            unit,
            wp.isTarget ? 1.35 : 0.95,
          );
        }
      }
    }

    // Trigger landing shock burst right as the leading pig snaps back to origin at Act 3.
    if (!landingBurstDone && p >= SANDEVISTAN_ACT_BLITZ_END) {
      landingBurstDone = true;
      spawnCyberSparks(sparks, originCenter.x, originCenter.y, 22, '#ffb82e', unit, 1.15);
    }

    // Ribbon speed-streak lines (Act 2 full sweep -> Act 3 hold -> tail-to-head wipe during cascade).
    if (p >= SANDEVISTAN_ACT_IGNITE && p < SANDEVISTAN_ACT_CASCADE_END) {
      const ribbonTailU = p >= SANDEVISTAN_ACT_HOLD_END ? cascadeP : 0;
      const ribbonAlpha =
        p < SANDEVISTAN_ACT_BLITZ_END
          ? 0.92
          : p < SANDEVISTAN_ACT_HOLD_END
            ? 0.85
            : 0.85 * (1 - cascadeP * 0.45);
      drawSpeedRibbon(ctx, path, ribbonTailU, leadU, unit, ribbonAlpha, elapsed);
    }

    // Afterimage spectral silhouette ribbon (Acts 2 & 3).
    if (p >= SANDEVISTAN_ACT_IGNITE && p < SANDEVISTAN_ACT_CASCADE_END) {
      const cascadeHead = cascadeP * (afterimageCount + 2.5);
      // Spawn tiny horizontal dissolve sparks sequentially during cascade wipe.
      if (p >= SANDEVISTAN_ACT_HOLD_END) {
        const wipeIdx = Math.min(afterimageCount - 1, Math.floor(cascadeP * afterimageCount));
        while (cascadeSparkIdx < wipeIdx) {
          cascadeSparkIdx += 1;
          const af = afterimages[cascadeSparkIdx];
          if (af) {
            spawnCyberSparks(
              sparks,
              af.sample.x,
              af.sample.y,
              4,
              sprites?.colors[af.colorIdx] ?? '#00f0d8',
              unit,
              0.7,
            );
          }
        }
      }

      for (let i = 0; i < afterimages.length; i += 1) {
        const af = afterimages[i];
        if (leadU < af.u) continue;

        let alpha = 0;
        let glitchAmt = 0;
        let brightFlash = 0;

        if (p < SANDEVISTAN_ACT_HOLD_END) {
          // Stamp pop-in as lead dashes past; hold crisp during the frozen mid-air beat!
          const sinceStamp = clamp((leadU - af.u) / 0.14, 0, 1);
          // Slightly stronger opacity for nearer/newer silhouettes, always vivid across the spectrum.
          const baseAlpha = lerp(0.5, 0.86, af.frac);
          alpha = baseAlpha * smoothstep(0, 0.18, sinceStamp);
          // Older tail afterimages carry stronger Edgerunners glitch slices.
          const tailBias = 1 - af.frac * 0.55;
          glitchAmt = (p < SANDEVISTAN_ACT_BLITZ_END ? 10.5 : 5.6) * unit * tailBias;
          if (sinceStamp < 0.35) brightFlash = (1 - sinceStamp / 0.35) * 0.5;
        } else {
          // Act 3 cascade dissolve: tail (0) snaps/wipes away first -> head (N-1) last.
          const wipeDist = i - cascadeHead;
          if (wipeDist < -1.8) continue;
          if (wipeDist < 0.8) {
            const wProg = clamp((0.8 - wipeDist) / 2.6, 0, 1);
            alpha = lerp(0.5, 0.86, af.frac) * (1 - wProg);
            glitchAmt = (10 + wProg * 30) * unit;
            brightFlash = (1 - wProg) * 0.72;
          } else {
            alpha = lerp(0.5, 0.86, af.frac);
            glitchAmt = 4.6 * unit * (1 - af.frac * 0.5);
          }
        }

        if (alpha <= 0.01) continue;
        const sizeScale = lerp(0.84, 0.96, af.frac);
        const drawSize = pigSize * sizeScale;
        const gSeed = i + Math.floor(elapsed * 20) * (p >= SANDEVISTAN_ACT_HOLD_END ? 2.1 : 0.7);

        if (sprites) {
          // Clean thin dark-indigo contour outline so neon pops on white walls without muddying dark walls!
          drawSpriteTransformed(
            ctx,
            sprites.rimDark,
            af.sample.x,
            af.sample.y,
            drawSize,
            af.sample.facingLeft,
            af.tilt,
            alpha * 0.52,
            1.0,
            1.0,
            glitchAmt * 0.55,
            gSeed,
          );
          // Primary spectral silhouette
          drawSpriteTransformed(
            ctx,
            sprites.spectral[af.colorIdx],
            af.sample.x,
            af.sample.y,
            drawSize,
            af.sample.facingLeft,
            af.tilt,
            alpha,
            1,
            1,
            glitchAmt,
            gSeed,
          );
          if (brightFlash > 0.03) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            drawSpriteTransformed(
              ctx,
              sprites.spectralBright[af.colorIdx],
              af.sample.x,
              af.sample.y,
              drawSize,
              af.sample.facingLeft,
              af.tilt,
              alpha * brightFlash,
              1.02,
              1.02,
              glitchAmt * 1.15,
              gSeed + 3.1,
            );
            ctx.restore();
          }
        } else {
          drawFallbackSilhouette(
            ctx,
            drawSize,
            sandevistanColorAt(af.frac),
            alpha * 0.85,
          );
        }
      }
    }

    // Subtle translucent speed-shear overlay ribbons on top for crisp kinetic flow.
    if (p >= SANDEVISTAN_ACT_IGNITE && p < SANDEVISTAN_ACT_CASCADE_END) {
      const ribbonTailU = p >= SANDEVISTAN_ACT_HOLD_END ? cascadeP : 0;
      const shearAlpha =
        p < SANDEVISTAN_ACT_BLITZ_END ? 0.36 : p < SANDEVISTAN_ACT_HOLD_END ? 0.28 : 0.22 * (1 - cascadeP);
      drawSpeedRibbon(ctx, path, ribbonTailU, leadU, unit * 0.86, shearAlpha, elapsed + 1.7);
    }

    // Waypoint HUD coordinate brackets & target lock diamonds (rendered above ribbon so labels stay razor-sharp!)
    for (let i = 0; i < path.waypoints.length; i += 1) {
      const st = waypointStates[i];
      if (!st.triggered) continue;
      drawWaypointHud(ctx, path.waypoints[i], elapsed - st.triggeredAt, unit, 1 - fadeP);
    }

    // Landing shockwave ring at Act 3 when hero pig snaps back to origin.
    if (p >= SANDEVISTAN_ACT_BLITZ_END && p < 1) {
      const landP = clamp((p - SANDEVISTAN_ACT_BLITZ_END) / 0.28, 0, 1);
      if (landP < 1) {
        drawCyberRings(
          ctx,
          originCenter.x,
          originCenter.y,
          landP,
          Math.max(120, 168 * unit),
          (1 - landP) * 0.9,
          '#ffb82e',
          '#00f0d8',
        );
      }
    }

    // Cyber-sparks update & draw (razor streak sparks with crisp glow)
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) {
        sparks.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-4.2 * dt);
      sp.vx *= drag;
      sp.vy *= drag;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      const frac = 1 - sp.age / sp.life;
      const speed = Math.max(1, Math.hypot(sp.vx, sp.vy));
      const tx = sp.x - (sp.vx / speed) * sp.len * (0.45 + 0.55 * frac);
      const ty = sp.y - (sp.vy / speed) * sp.len * (0.45 + 0.55 * frac);
      ctx.globalAlpha = clamp(frac * 0.95, 0, 1);
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = sp.width * (0.5 + 0.5 * frac);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
    }
    ctx.restore();

    // Leading Hero Pig (Act 1 crouch -> Act 2 blazing blitz -> Act 3 heroic landing -> Act 4 clean handoff)
    let leadX = originCenter.x;
    let leadY = originCenter.y;
    let leadFacingLeft = initialFacingLeft;
    let leadTilt = 0;
    let leadSX = 1;
    let leadSY = 1;
    let chromaOffset = 0;
    let leadGlitch = 0;

    if (p < SANDEVISTAN_ACT_IGNITE) {
      const crouch = smoothstep(0, 0.8, igniteP);
      const dir = initialFacingLeft ? -1 : 1;
      const jitter = Math.sin(elapsed * 95) * 2.5 * unit * crouch;
      leadX = originCenter.x + dir * 5 * unit * crouch + jitter;
      leadY = originCenter.y + 4 * unit * crouch;
      leadTilt = dir * 0.14 * crouch;
      leadSX = 1 + 0.05 * crouch;
      leadSY = 1 - 0.07 * crouch;
      chromaOffset = 6.5 * unit * crouch;
      leadGlitch = 3.5 * unit * crouch;
    } else if (p < SANDEVISTAN_ACT_BLITZ_END) {
      const s = sampleSandevistanPath(path, leadU);
      leadX = s.x;
      leadY = s.y;
      leadFacingLeft = s.facingLeft;
      leadTilt = clamp((s.facingLeft ? -1 : 1) * Math.sin(s.angle) * 0.2, -0.26, 0.26);
      // Slight horizontal velocity stretch
      leadSX = 1.1;
      leadSY = 0.92;
      chromaOffset = 6.8 * unit;
      leadGlitch = 2.6 * unit;
    } else if (p < SANDEVISTAN_ACT_CASCADE_END) {
      const landT = clamp((p - SANDEVISTAN_ACT_BLITZ_END) / 0.1, 0, 1);
      const bounce = Math.sin(landT * Math.PI) * (1 - landT * 0.35);
      leadX = originCenter.x;
      leadY = originCenter.y + bounce * 4 * unit;
      leadFacingLeft = initialFacingLeft;
      leadSX = 1 + bounce * 0.09;
      leadSY = 1 - bounce * 0.09;
      leadTilt = (initialFacingLeft ? -1 : 1) * (1 - landT) * 0.1;
      chromaOffset = (1 - smoothstep(0, 1, cascadeP)) * 5.2 * unit;
    } else {
      // Act 4: settle smoothly back to exact idle pet pose so reveal is zero-flicker.
      leadX = originCenter.x;
      leadY = originCenter.y;
      leadFacingLeft = initialFacingLeft;
      chromaOffset = (1 - fadeP) * 1.4 * unit;
    }

    if (sprites) {
      // Subtle cyan / magenta chromatic split behind the leading pig.
      if (chromaOffset > 0.35) {
        const chromaAlpha = p < SANDEVISTAN_ACT_CASCADE_END ? 0.62 : 0.42 * (1 - fadeP);
        drawSpriteTransformed(
          ctx,
          sprites.heroCyan,
          leadX - chromaOffset,
          leadY - chromaOffset * 0.12,
          pigSize,
          leadFacingLeft,
          leadTilt,
          chromaAlpha,
          leadSX,
          leadSY,
          leadGlitch,
          elapsed * 24,
        );
        drawSpriteTransformed(
          ctx,
          sprites.heroMagenta,
          leadX + chromaOffset,
          leadY + chromaOffset * 0.12,
          pigSize,
          leadFacingLeft,
          leadTilt,
          chromaAlpha,
          leadSX,
          leadSY,
          leadGlitch,
          elapsed * 24 + 5,
        );
      }
      // Crisp full-color hero pig on top
      drawSpriteTransformed(
        ctx,
        sprites.hero,
        leadX,
        leadY,
        pigSize,
        leadFacingLeft,
        leadTilt,
        1,
        leadSX,
        leadSY,
        leadGlitch * 0.35,
        elapsed * 30,
      );
    } else {
      ctx.save();
      ctx.translate(leadX, leadY);
      drawFallbackSilhouette(ctx, pigSize, '#ffd2b1', 0.96);
      ctx.restore();
    }

    if (p >= 1) {
      unregister();
      cleanup();
      return;
    }
    rafId = requestAnimationFrame(renderFrame);
  };

  rafId = requestAnimationFrame(renderFrame);
}
