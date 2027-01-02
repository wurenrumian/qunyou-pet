import type { EffectsExecutePayload } from '../preload/effects';
import {
  RAILGUN_COIN_TOSS_RATIO,
  RAILGUN_IGNITE_FREEZE_MS,
  railgunCoinLift,
  railgunCoinMs,
} from '../shared/sonic';
import {
  buildFractalPolyline,
  clamp,
  makeRadialSprite,
  railgunLaunchPoint,
  rand,
  rayExit,
  smoothstep,
  type FxCancelHandle,
  type LongPressStage,
  type Point,
} from './longpress-shared';

export function createRailgunFxSprites(): RailgunSprites {
  return {
    haze: makeRadialSprite(64, [
      [0, 'rgba(255, 194, 112, 0.16)'],
      [1, 'rgba(255, 128, 42, 0)'],
    ]),
    emberHot: makeRadialSprite(48, [
      [0, 'rgba(255, 252, 224, 1)'],
      [0.32, 'rgba(255, 152, 28, 0.65)'],
      [1, 'rgba(255, 86, 0, 0)'],
    ]),
    emberWarm: makeRadialSprite(48, [
      [0, 'rgba(255, 118, 24, 1)'],
      [0.32, 'rgba(228, 62, 0, 0.55)'],
      [1, 'rgba(255, 86, 0, 0)'],
    ]),
  };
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

export interface RailgunSprites {
  readonly haze: HTMLCanvasElement;
  readonly emberHot: HTMLCanvasElement;
  readonly emberWarm: HTMLCanvasElement;
}

export function runRailgunFx(
  stage: LongPressStage,
  sprites: RailgunSprites,
  payload: EffectsExecutePayload,
): FxCancelHandle {
  const layer = stage.createLayer('railgun');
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
    return { cancel() {} };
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

  interface RgSpreadArc {
    angle: number;
    born: number;
    life: number;
    reach: number;
    width: number;
    bolt: RgBolt | null;
    nextBoltAt: number;
  }
  const spreadArcs: RgSpreadArc[] = [];
  interface RgPathArc {
    u: number;
    side: number;
    born: number;
    life: number;
    reach: number;
    width: number;
    drift: number;
    bolt: RgBolt | null;
    nextBoltAt: number;
  }
  const pathArcs: RgPathArc[] = [];
  const shaftArcs: { bolt: RgBolt; born: number; life: number }[] = [];
  let nextShaftArcAt = 0;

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
    const count = Math.max(2, Math.round((3 + 1.3 * charge) * Math.max(0.45, intensity)));
    const spread = (28 + 22 * charge) * unit * shortFactor;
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
    const mCount = Math.round(7 + 3 * charge);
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
    const iCount = Math.round(16 + 8 * charge);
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
    const axisCount = Math.round(14 + 8 * charge);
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
    const count = Math.round(28 + 14 * charge);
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
    if (particles.length === 0) return;
    let mode: 'source-over' | 'lighter' = 'source-over';
    const setMode = (next: 'source-over' | 'lighter'): void => {
      if (mode !== next) {
        mode = next;
        ctx.globalCompositeOperation = next;
      }
    };
    ctx.globalCompositeOperation = 'source-over';
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        const last = particles.pop();
        if (last && i < particles.length) particles[i] = last;
        continue;
      }
      const t = pt.age / pt.life;
      if (pt.kind === 'inward' && pt.sx !== undefined && pt.sy !== undefined && pt.tx !== undefined && pt.ty !== undefined) {
        const ease = t * t;
        const x = pt.sx + (pt.tx - pt.sx) * ease;
        const y = pt.sy + (pt.ty - pt.sy) * ease;
        const a = Math.sin(t * Math.PI);
        setMode('lighter');
        ctx.strokeStyle = `rgba(124, 232, 255, ${(0.9 * a).toFixed(3)})`;
        ctx.lineWidth = pt.size;
        ctx.beginPath();
        ctx.moveTo(x - (pt.tx - pt.sx) * 0.14 * (1 - t), y - (pt.ty - pt.sy) * 0.14 * (1 - t));
        ctx.lineTo(x, y);
        ctx.stroke();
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
        setMode('source-over');
        ctx.globalAlpha = a / 0.16;
        ctx.drawImage(sprites.haze, pt.x - r, pt.y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
        continue;
      }

      const fade = Math.pow(1 - t, 1.35);
      if (pt.kind === 'cyan') {
        const speed = Math.hypot(pt.vx, pt.vy);
        const tail = clamp(speed * 0.04, 4, 26 * unit);
        const nx = speed > 1 ? pt.vx / speed : 1;
        const ny = speed > 1 ? pt.vy / speed : 0;
        const tx = pt.x - nx * tail;
        const ty = pt.y - ny * tail;
        setMode('source-over');
        ctx.strokeStyle = `rgba(16, 98, 224, ${(0.55 * fade).toFixed(3)})`;
        ctx.lineWidth = pt.size * 1.4;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        setMode('lighter');
        ctx.strokeStyle = `rgba(220, 250, 255, ${(0.95 * fade).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.9, pt.size * 0.72);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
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
        const er = Math.max(1.2, pt.size * (1.2 - 0.35 * t));
        const hr = er * 3.1;
        setMode('lighter');
        ctx.globalAlpha = fade;
        ctx.drawImage(t < 0.45 ? sprites.emberHot : sprites.emberWarm, pt.x - hr, pt.y - hr, hr * 2, hr * 2);
        ctx.globalAlpha = 1;
        // Tiny saturated amber center for pure-white wallpaper contrast.
        setMode('source-over');
        ctx.fillStyle = `rgba(232, 108, 12, ${(fade * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.9, er * 0.62), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Razor-sharp tapered directional spark dart (bright head → 0px tail).
        const tailLen = clamp(spd * 0.056, 8, 48 * unit);
        const tx = pt.x - nx * tailLen;
        const ty = pt.y - ny * tailLen;
        const px = -ny * pt.size * 0.68;
        const py = nx * pt.size * 0.68;
        setMode('lighter');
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
      }
    }
    setMode('source-over');
  };

  const startTs = performance.now();
  return stage.addTask(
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
        const lift = railgunCoinLift(unit, charge);
        const arc = Math.sin(Math.PI * Math.pow(p, 0.85));
        const x = launch.x + dir.x * 24 * unit * arc;
        const y = launch.y - lift * arc;
        const spin = p * Math.PI * 7.0;
        const tilt = (p * 0.45 - 0.2) * side;

        trailHistory.push({ x, y });
        if (trailHistory.length > 24) trailHistory.shift();
        if (trailHistory.length >= 2) {
          ctx.save();
          for (let i = 1; i < trailHistory.length; i += 1) {
            const u = i / trailHistory.length;
            const p0 = trailHistory[i - 1];
            const p1 = trailHistory[i];
            ctx.strokeStyle = `rgba(218, 120, 8, ${(u * 0.56).toFixed(3)})`;
            ctx.lineWidth = (2.2 + 8.5 * u) * unit;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 1; i < trailHistory.length; i += 1) {
            const u = i / trailHistory.length;
            const p0 = trailHistory[i - 1];
            const p1 = trailHistory[i];
            ctx.strokeStyle = `rgba(255, 244, 186, ${(u * 0.95).toFixed(3)})`;
            ctx.lineWidth = (1.1 + 3.6 * u) * unit;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.restore();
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
        spreadArcs.length = 0;
        pathArcs.length = 0;
        shaftArcs.length = 0;
        nextShaftArcAt = elapsed + 0.05;
        // Seed current diffusion arcs anchored along the whole beam path so lightning
        // crawls outward across the full length, not only at the impact point.
        const pathCount = Math.round(6 + 3 * charge);
        for (let i = 0; i < pathCount; i += 1) {
          pathArcs.push({
            u: clamp(0.08 + (i / Math.max(1, pathCount - 1)) * 0.84 + rand(-0.04, 0.04), 0.05, 0.95),
            side: i % 2 === 0 ? -1 : 1,
            born: rand(0, 0.3),
            life: rand(0.42, 0.72),
            reach: rand(60, 130) * unit * shortFactor * (0.85 + 0.3 * charge),
            width: rand(1.2, 2.0) * unit * shortFactor,
            drift: rand(-0.4, 0.4),
            bolt: null,
            nextBoltAt: 0,
          });
        }
        // Seed radial current arcs that crawl outward from the impact point.
        const spreadCount = Math.round(4 + 2 * charge);
        const spreadReach = (150 + 110 * charge) * unit * shortFactor;
        for (let i = 0; i < spreadCount; i += 1) {
          spreadArcs.push({
            angle: (i / spreadCount) * Math.PI * 2 + rand(-0.3, 0.3),
            born: rand(0, 0.22),
            life: rand(0.38, 0.62),
            reach: spreadReach * rand(0.72, 1.2),
            width: rand(1.3, 2.1) * unit * shortFactor,
            bolt: null,
            nextBoltAt: 0,
          });
        }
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
        const depthOp = frontPass ? 1.0 : 0.48;
        ctx.beginPath();
        for (let h = 0; h < 2; h += 1) {
          const phase = h * Math.PI - elapsed * 26;
          let drawing = false;
          for (let s = 0; s < segs; s += 1) {
            const u0 = s / segs;
            const u1 = (s + 1) / segs;
            const midU = (u0 + u1) * 0.5;
            const angMid = midU * helixTurns * Math.PI * 2 + phase;
            if ((Math.cos(angMid) >= 0) !== frontPass) {
              drawing = false;
              continue;
            }
            const env0 = Math.pow(Math.sin(clamp(u0, 0, 1) * Math.PI), 0.45);
            const env1 = Math.pow(Math.sin(clamp(u1, 0, 1) * Math.PI), 0.45);
            const x0 = activeLen * u0;
            const y0 = Math.sin(u0 * helixTurns * Math.PI * 2 + phase) * helixAmp * env0;
            const x1 = activeLen * u1;
            const y1 = Math.sin(u1 * helixTurns * Math.PI * 2 + phase) * helixAmp * env1;
            if (!drawing) {
              ctx.moveTo(x0, y0);
              drawing = true;
            }
            ctx.lineTo(x1, y1);
          }
        }
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgba(12, 72, 198, ${(0.46 * hAlpha * depthOp).toFixed(3)})`;
        ctx.lineWidth = 4.6 * unit;
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(66, 212, 255, ${(0.84 * hAlpha * depthOp).toFixed(3)})`;
        ctx.lineWidth = 3.1 * unit;
        ctx.stroke();

        ctx.strokeStyle = `rgba(232, 252, 255, ${(0.98 * hAlpha * depthOp).toFixed(3)})`;
        ctx.lineWidth = 1.25 * unit;
        ctx.stroke();
        ctx.restore();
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

      // 8) Spreading electric current: radial arcs diffuse from the impact point while
      //    short fork arcs crawl laterally off the beam shaft.
      for (const arc of spreadArcs) {
        const age = since - arc.born;
        if (age <= 0 || age >= arc.life) continue;
        const ap = clamp(age / arc.life, 0, 1);
        const reach = arc.reach * (1 - Math.pow(1 - ap, 2.1));
        if (reach < 8 * unit) continue;
        const alpha = Math.min(1, ap / 0.06) * Math.pow(1 - ap, 0.65);
        if (!arc.bolt || elapsed >= arc.nextBoltAt) {
          arc.nextBoltAt = elapsed + 0.038;
          const drift = Math.sin(elapsed * 33 + arc.angle * 5) * 0.16;
          const startR = Math.min(reach * 0.24, 22 * unit);
          arc.bolt = buildRgBolt(
            hit.x + Math.cos(arc.angle) * startR,
            hit.y + Math.sin(arc.angle) * startR,
            hit.x + Math.cos(arc.angle + drift) * reach,
            hit.y + Math.sin(arc.angle + drift) * reach,
            4,
            (9 + 6 * charge) * unit * shortFactor,
            0.26,
          );
        }
        drawRgBolt(ctx, arc.bolt, arc.width, alpha);
      }
      // Diffusing along the whole beam path: arcs anchored at staggered points along
      // the shaft crawl outward on both sides as the current spreads across the screen.
      for (const arc of pathArcs) {
        const age = since - arc.born;
        if (age <= 0 || age >= arc.life) continue;
        const ap = clamp(age / arc.life, 0, 1);
        const baseDist = activeLen * arc.u;
        if (baseDist < 16 * unit) continue;
        const reach = arc.reach * (1 - Math.pow(1 - ap, 2.0));
        if (reach < 8 * unit) continue;
        const alpha = Math.min(1, ap / 0.08) * Math.pow(1 - ap, 0.6) * clamp(beamAlpha * 1.25, 0, 1);
        if (!arc.bolt || elapsed >= arc.nextBoltAt) {
          arc.nextBoltAt = elapsed + 0.038;
          const sx = launch.x + dir.x * baseDist;
          const sy = launch.y + dir.y * baseDist;
          const nx = -dir.y * arc.side;
          const ny = dir.x * arc.side;
          const startOut = Math.min(reach * 0.18, 14 * unit);
          arc.bolt = buildRgBolt(
            sx + nx * startOut,
            sy + ny * startOut,
            sx + nx * (startOut + reach) + dir.x * arc.drift * reach,
            sy + ny * (startOut + reach) + dir.y * arc.drift * reach,
            4,
            (10 + 6 * charge) * unit * shortFactor,
            0.28,
          );
        }
        drawRgBolt(ctx, arc.bolt, arc.width, alpha);
      }
      if (blastFrac < 0.82 && activeLen > 70 * unit && elapsed >= nextShaftArcAt) {
        nextShaftArcAt = elapsed + 0.085;
        const u = rand(0.1, 0.88);
        const baseX = launch.x + dir.x * activeLen * u;
        const baseY = launch.y + dir.y * activeLen * u;
        const sideSign = Math.random() < 0.5 ? 1 : -1;
        const len = rand(55, 105) * unit * shortFactor * (0.82 + 0.38 * charge);
        shaftArcs.push({
          bolt: buildRgBolt(
            baseX,
            baseY,
            baseX - dir.y * sideSign * len + dir.x * rand(-20, 28) * unit,
            baseY + dir.x * sideSign * len + dir.y * rand(-20, 28) * unit,
            4,
            10 * unit * shortFactor,
            0.32,
          ),
          born: elapsed,
          life: rand(0.14, 0.22),
        });
      }
      for (let i = shaftArcs.length - 1; i >= 0; i -= 1) {
        const arc = shaftArcs[i];
        const ap = (elapsed - arc.born) / arc.life;
        if (ap >= 1) {
          shaftArcs.splice(i, 1);
          continue;
        }
        if (ap <= 0) continue;
        drawRgBolt(ctx, arc.bolt, 1.5 * unit * shortFactor, Math.min(1, ap / 0.1) * (1 - ap) * 0.95);
      }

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
      spreadArcs.length = 0;
      pathArcs.length = 0;
      shaftArcs.length = 0;
      canvas.width = 0;
      canvas.height = 0;
      canvas.remove();
      layer.remove();
    },
  );
}
