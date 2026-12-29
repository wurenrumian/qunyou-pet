/**
 * 60fps high-DPI Canvas VFX engine for 镭射眼 (`laser`) long-press mode.
 *
 * Preserves exact eye origins from `longpress.ts` so twin plasma beams fire straight
 * from the pig's eyes and converge sharply onto `payload.target`.
 *
 * Visual choreography:
 *   1. Ignition (~0–65ms): instant twin-beam extension, eye starburst flares, pressure ripples.
 *   2. Active burn: tapered dark-crimson backing feather + layered scarlet-crimson plasma sheaths
 *      + incandescent white-hot cores + counter-rotating helical filaments + zipping pulse beads
 *      + organic molten scorch crater with feathered heat-wave ripples & directional spark fountain.
 *   3. Pinch-off & cooldown: beams snap thin and extinguish while the molten scorch crater
 *      and rising heat embers cool and dissolve cleanly with zero leftover DOM nodes.
 */

import type { EffectsExecutePayload } from '../preload/effects';

interface Point {
  x: number;
  y: number;
}

interface MoltenSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  age: number;
  color: string;
  streak: number;
  gravity: number;
}

interface HeatEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  age: number;
  phase: number;
  color: string;
}

interface ImpactRing {
  born: number;
  life: number;
  maxRadius: number;
  width: number;
}

interface BeamPulse {
  eyeIdx: 0 | 1;
  born: number;
  life: number;
  size: number;
}

interface ScorchCrack {
  pts: Point[];
  width: number;
  alpha: number;
  glow: boolean;
}

type CleanupRegistrar = (fn: () => void) => (() => void) | void;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function computeEyeStarts(payload: EffectsExecutePayload): [Point, Point] {
  const unit = payload.unit;
  const eyeOffsets: [Point, Point] = [
    { x: -60 * unit, y: -9.6 * unit },
    { x: -17 * unit, y: -0.7 * unit },
  ];
  if (payload.facing === 'right') {
    eyeOffsets[0].x = -eyeOffsets[0].x;
    eyeOffsets[1].x = -eyeOffsets[1].x;
  }
  return [
    {
      x: clamp(payload.origin.x + eyeOffsets[0].x, -80, payload.width + 80),
      y: clamp(payload.origin.y + eyeOffsets[0].y, -80, payload.height + 80),
    },
    {
      x: clamp(payload.origin.x + eyeOffsets[1].x, -80, payload.width + 80),
      y: clamp(payload.origin.y + eyeOffsets[1].y, -80, payload.height + 80),
    },
  ];
}

function buildScorchCracks(count: number): ScorchCrack[] {
  const cracks: ScorchCrack[] = [];
  for (let i = 0; i < count; i += 1) {
    let angle = (i / count) * Math.PI * 2 + rand(-0.26, 0.26);
    const totalLen = rand(0.85, 1.9);
    const steps = 3 + Math.floor(Math.random() * 2);
    const pts: Point[] = [];
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      if (s > 0) angle += rand(-0.34, 0.34);
      const r = 0.22 + t * (totalLen - 0.22);
      pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
    }
    cracks.push({
      pts,
      width: rand(1.1, 2.5),
      alpha: rand(0.32, 0.62),
      glow: i % 2 === 0,
    });
  }
  return cracks;
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  angle: number,
  spikeCount: number,
  anamorphicLen: number,
): void {
  if (alpha <= 0.005 || radius <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);

  // Soft crimson backing halo so the flare retains depth on pure white windows.
  ctx.globalCompositeOperation = 'source-over';
  const backGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.1);
  backGrad.addColorStop(0, `rgba(140, 14, 12, ${(0.32 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.55, `rgba(92, 10, 10, ${(0.12 * alpha).toFixed(3)})`);
  backGrad.addColorStop(1, 'rgba(60, 8, 8, 0)');
  ctx.fillStyle = backGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'lighter';

  // Soft outer crimson-amber flare halo.
  const outer = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.08);
  outer.addColorStop(0, `rgba(255, 253, 232, ${(0.95 * alpha).toFixed(3)})`);
  outer.addColorStop(0.18, `rgba(255, 214, 118, ${(0.88 * alpha).toFixed(3)})`);
  outer.addColorStop(0.42, `rgba(255, 64, 24, ${(0.6 * alpha).toFixed(3)})`);
  outer.addColorStop(0.75, `rgba(215, 20, 18, ${(0.22 * alpha).toFixed(3)})`);
  outer.addColorStop(1, 'rgba(180, 12, 12, 0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.08, 0, Math.PI * 2);
  ctx.fill();

  // Anamorphic horizontal glare streak.
  if (anamorphicLen > 1) {
    ctx.save();
    ctx.scale(1, 0.12);
    const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, anamorphicLen);
    hg.addColorStop(0, `rgba(255, 255, 242, ${(0.92 * alpha).toFixed(3)})`);
    hg.addColorStop(0.28, `rgba(255, 165, 78, ${(0.52 * alpha).toFixed(3)})`);
    hg.addColorStop(0.62, `rgba(255, 48, 24, ${(0.18 * alpha).toFixed(3)})`);
    hg.addColorStop(1, 'rgba(255, 32, 20, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, anamorphicLen, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp rotating needle spikes (dark rim underneath for light-wallpaper legibility).
  ctx.rotate(angle);
  for (let i = 0; i < spikeCount; i += 1) {
    const a = (i / spikeCount) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const len = radius * (isMajor ? 1.24 : 0.72);
    const halfW = radius * (isMajor ? 0.075 : 0.048);
    ctx.save();
    ctx.rotate(a);

    ctx.globalCompositeOperation = 'source-over';
    const bsg = ctx.createLinearGradient(0, 0, len, 0);
    bsg.addColorStop(0, `rgba(220, 32, 18, ${(0.5 * alpha).toFixed(3)})`);
    bsg.addColorStop(0.65, `rgba(180, 20, 14, ${(0.18 * alpha).toFixed(3)})`);
    bsg.addColorStop(1, 'rgba(180, 20, 14, 0)');
    ctx.fillStyle = bsg;
    ctx.beginPath();
    ctx.moveTo(0, -halfW * 1.4);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfW * 1.4);
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createLinearGradient(0, 0, len, 0);
    sg.addColorStop(0, `rgba(255, 254, 240, ${(0.95 * alpha).toFixed(3)})`);
    sg.addColorStop(0.35, `rgba(255, 198, 92, ${(0.68 * alpha).toFixed(3)})`);
    sg.addColorStop(0.76, `rgba(255, 58, 28, ${(0.22 * alpha).toFixed(3)})`);
    sg.addColorStop(1, 'rgba(255, 40, 20, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, -halfW);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfW);
    ctx.lineTo(-radius * 0.08, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Pinpoint incandescent center.
  const coreR = Math.max(2.4, radius * 0.21);
  ctx.fillStyle = `rgba(255, 255, 248, ${(0.98 * alpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw a softly feathered tapered beam ribbon in local beam coordinates so there is
 * zero harsh sausage-cap outline behind the eyes on bright white backgrounds.
 */
function fillTaperedBeam(
  ctx: CanvasRenderingContext2D,
  len: number,
  halfStart: number,
  halfEnd: number,
  fillStyle: string | CanvasGradient,
): void {
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(0, -halfStart);
  ctx.lineTo(len, -halfEnd);
  ctx.lineTo(len, halfEnd);
  ctx.lineTo(0, halfStart);
  ctx.closePath();
  ctx.fill();
}

function drawBeamShaft(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  reach: number,
  widthScale: number,
  alpha: number,
  timeSec: number,
  eyeIdx: number,
): void {
  if (reach <= 0.005 || alpha <= 0.005 || widthScale <= 0.01) return;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const fullLen = Math.max(1, Math.hypot(dx, dy));
  const curLen = fullLen * reach;
  const angle = Math.atan2(dy, dx);

  // High-frequency harmonic plasma breath.
  const flutter =
    1 +
    0.08 * Math.sin(timeSec * 52 + eyeIdx * 2.1) +
    0.045 * Math.sin(timeSec * 97 + eyeIdx * 4.3);
  const w = widthScale * flutter;

  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(angle);

  // 1) Feathered crimson backing gradient perpendicular to beam axis (zero sausage outline on white walls).
  ctx.globalCompositeOperation = 'source-over';
  const backHalf = 19 * w;
  const backGrad = ctx.createLinearGradient(0, -backHalf, 0, backHalf);
  backGrad.addColorStop(0, 'rgba(92, 6, 10, 0)');
  backGrad.addColorStop(0.24, `rgba(148, 12, 16, ${(0.28 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.4, `rgba(218, 26, 18, ${(0.64 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.5, `rgba(255, 62, 24, ${(0.86 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.6, `rgba(218, 26, 18, ${(0.64 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.76, `rgba(148, 12, 16, ${(0.28 * alpha).toFixed(3)})`);
  backGrad.addColorStop(1, 'rgba(92, 6, 10, 0)');
  fillTaperedBeam(ctx, curLen, backHalf * 0.72, backHalf * 1.12, backGrad);

  // 2) Additive incandescent heat bloom -> scarlet sheath -> molten orange -> white-hot core.
  ctx.globalCompositeOperation = 'lighter';
  const bloomHalf = 16 * w;
  const bloomGrad = ctx.createLinearGradient(0, -bloomHalf, 0, bloomHalf);
  bloomGrad.addColorStop(0, 'rgba(255, 24, 16, 0)');
  bloomGrad.addColorStop(0.28, `rgba(255, 48, 22, ${(0.34 * alpha).toFixed(3)})`);
  bloomGrad.addColorStop(0.5, `rgba(255, 118, 42, ${(0.66 * alpha).toFixed(3)})`);
  bloomGrad.addColorStop(0.72, `rgba(255, 48, 22, ${(0.34 * alpha).toFixed(3)})`);
  bloomGrad.addColorStop(1, 'rgba(255, 24, 16, 0)');
  fillTaperedBeam(ctx, curLen, bloomHalf * 0.75, bloomHalf * 1.16, bloomGrad);

  // Tight orange-gold thermal sheath.
  const goldHalf = 4.6 * w;
  const goldGrad = ctx.createLinearGradient(0, -goldHalf, 0, goldHalf);
  goldGrad.addColorStop(0, 'rgba(255, 120, 42, 0)');
  goldGrad.addColorStop(0.3, `rgba(255, 198, 88, ${(0.76 * alpha).toFixed(3)})`);
  goldGrad.addColorStop(0.5, `rgba(255, 252, 220, ${(0.98 * alpha).toFixed(3)})`);
  goldGrad.addColorStop(0.7, `rgba(255, 198, 88, ${(0.76 * alpha).toFixed(3)})`);
  goldGrad.addColorStop(1, 'rgba(255, 120, 42, 0)');
  fillTaperedBeam(ctx, curLen, goldHalf * 0.8, goldHalf * 1.08, goldGrad);

  // Razor-sharp incandescent white-hot needle core.
  fillTaperedBeam(
    ctx,
    curLen,
    Math.max(0.9, 1.3 * w),
    Math.max(1.1, 1.85 * w),
    `rgba(255, 255, 245, ${(0.98 * alpha).toFixed(3)})`,
  );

  // 3) Turbulent counter-rotating helical plasma filaments along the shaft.
  const steps = Math.max(20, Math.min(80, Math.round(curLen / 9)));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let strand = 0; strand < 2; strand += 1) {
    const dir = strand === 0 ? 1 : -1;
    const baseAmp = (5.4 + strand * 2.2) * w;
    const freq = 0.044 + strand * 0.017;
    const speed = (30 + strand * 9) * (strand === 0 ? 1 : 0.88);
    const phase = eyeIdx * 1.9 + strand * Math.PI;

    ctx.beginPath();
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const dist = t * curLen;
      const env = Math.sin(t * Math.PI);
      const jitter = Math.sin(dist * 0.14 - timeSec * 46 + phase) * 0.28;
      const off =
        dir *
        Math.sin(dist * freq - timeSec * speed + phase) *
        baseAmp *
        (0.22 + 0.78 * env) *
        (1 + jitter);
      if (s === 0) ctx.moveTo(dist, off);
      else ctx.lineTo(dist, off);
    }

    // Soft crimson underlay for light desktop readability.
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(155, 16, 12, ${(0.34 * alpha).toFixed(3)})`;
    ctx.lineWidth = (2.4 - strand * 0.35) * w;
    ctx.stroke();

    // Glowing plasma filament.
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle =
      strand === 0
        ? `rgba(255, 228, 138, ${(0.82 * alpha).toFixed(3)})`
        : `rgba(255, 86, 36, ${(0.76 * alpha).toFixed(3)})`;
    ctx.lineWidth = (1.5 - strand * 0.22) * w;
    ctx.stroke();
  }

  ctx.restore();
}

function drawScorchCrater(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  heat: number,
  charAlpha: number,
  timeSec: number,
  cracks: ScorchCrack[],
  beamDir: Point,
): void {
  if (charAlpha <= 0.005 && heat <= 0.005) return;
  ctx.save();
  ctx.translate(x, y);

  // Soft diffused soot & scorch halo (zero hard circle boundary).
  ctx.globalCompositeOperation = 'source-over';
  const sootR = radius * 2.15;
  const soot = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, sootR);
  soot.addColorStop(0, `rgba(24, 6, 4, ${(0.7 * charAlpha).toFixed(3)})`);
  soot.addColorStop(0.28, `rgba(54, 12, 8, ${(0.52 * charAlpha).toFixed(3)})`);
  soot.addColorStop(0.56, `rgba(68, 16, 10, ${(0.24 * charAlpha).toFixed(3)})`);
  soot.addColorStop(0.82, `rgba(42, 10, 8, ${(0.06 * charAlpha).toFixed(3)})`);
  soot.addColorStop(1, 'rgba(20, 6, 4, 0)');
  ctx.fillStyle = soot;
  ctx.beginPath();
  ctx.arc(0, 0, sootR, 0, Math.PI * 2);
  ctx.fill();

  // Organic jagged magma fissures & charred tendrils etched around the impact crater.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const crack of cracks) {
    for (let i = 0; i < crack.pts.length - 1; i += 1) {
      const a = crack.pts[i];
      const b = crack.pts[i + 1];
      const taper = 1 - i / crack.pts.length;
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(34, 8, 6, ${(crack.alpha * charAlpha * taper).toFixed(3)})`;
      ctx.lineWidth = crack.width * taper + 0.9;
      ctx.beginPath();
      ctx.moveTo(a.x * radius, a.y * radius);
      ctx.lineTo(b.x * radius, b.y * radius);
      ctx.stroke();

      if (crack.glow && heat > 0.08) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(255, 118, 36, ${(heat * 0.72 * taper).toFixed(3)})`;
        ctx.lineWidth = crack.width * taper * 0.7;
        ctx.stroke();
      }
    }
  }

  // Deep molten crater core (softly feathered magma pool -> white-hot convergence center).
  if (heat > 0.01) {
    const pulse = 1 + 0.06 * Math.sin(timeSec * 38) + 0.03 * Math.sin(timeSec * 71);
    const craterR = radius * (0.86 + 0.24 * heat) * pulse;

    ctx.globalCompositeOperation = 'source-over';
    const rim = ctx.createRadialGradient(0, 0, 0, 0, 0, craterR * 1.45);
    rim.addColorStop(0, `rgba(255, 252, 224, ${(0.96 * heat).toFixed(3)})`);
    rim.addColorStop(0.18, `rgba(255, 202, 76, ${(0.94 * heat).toFixed(3)})`);
    rim.addColorStop(0.38, `rgba(244, 68, 22, ${(0.82 * heat).toFixed(3)})`);
    rim.addColorStop(0.62, `rgba(128, 18, 10, ${(0.42 * heat).toFixed(3)})`);
    rim.addColorStop(0.84, `rgba(42, 8, 6, ${(0.12 * heat).toFixed(3)})`);
    rim.addColorStop(1, 'rgba(20, 4, 4, 0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(0, 0, craterR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Additive radiant bloom from molten lava center.
    ctx.globalCompositeOperation = 'lighter';
    const glowR = craterR * 2.25;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
    glow.addColorStop(0, `rgba(255, 255, 244, ${(0.98 * heat).toFixed(3)})`);
    glow.addColorStop(0.16, `rgba(255, 214, 110, ${(0.82 * heat).toFixed(3)})`);
    glow.addColorStop(0.38, `rgba(255, 68, 22, ${(0.52 * heat).toFixed(3)})`);
    glow.addColorStop(0.7, `rgba(215, 28, 12, ${(0.18 * heat).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(180, 12, 8, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Thin perpendicular heat-glare flare along impact tangent.
    if (heat > 0.2) {
      const flareAlpha = (heat - 0.2) / 0.8;
      const tangentAngle = Math.atan2(-beamDir.x, beamDir.y);
      ctx.save();
      ctx.rotate(tangentAngle);
      ctx.scale(1, 0.11);
      const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 2.75);
      fg.addColorStop(0, `rgba(255, 255, 242, ${(0.9 * flareAlpha).toFixed(3)})`);
      fg.addColorStop(0.3, `rgba(255, 162, 62, ${(0.45 * flareAlpha).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(255, 42, 20, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 2.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

export function runLaserCanvas(
  stage: HTMLElement,
  payload: EffectsExecutePayload,
  registerCleanup: CleanupRegistrar,
): void {
  const width = Math.max(1, payload.width);
  const height = Math.max(1, payload.height);
  const lifeMs = clamp(payload.durationMs, 300, 4000);
  const cooldownMs = 280;
  const totalMs = lifeMs + cooldownMs;
  const charge = clamp(payload.charge, 0, 1);
  const power = 0.78 + 0.48 * charge;

  const [eye0, eye1] = computeEyeStarts(payload);
  const eyes: [Point, Point] = [eye0, eye1];
  const hitX = clamp(payload.target.x, 0, width);
  const hitY = clamp(payload.target.y, 0, height);
  const hit: Point = { x: hitX, y: hitY };

  // Average beam direction toward target for realistic spark ricochet bias.
  const midEyeX = (eye0.x + eye1.x) * 0.5;
  const midEyeY = (eye0.y + eye1.y) * 0.5;
  const bdx = hitX - midEyeX;
  const bdy = hitY - midEyeY;
  const bLen = Math.max(1, Math.hypot(bdx, bdy));
  const beamDir: Point = { x: bdx / bLen, y: bdy / bLen };
  const ricochetBaseAngle = Math.atan2(-beamDir.y, -beamDir.x);

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-laser';
  const canvas = document.createElement('canvas');
  canvas.className = 'lp-laser-canvas';
  layer.appendChild(canvas);
  stage.appendChild(layer);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    layer.remove();
    return;
  }

  const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const scorchCracks = buildScorchCracks(12 + Math.round(charge * 6));
  const sparks: MoltenSpark[] = [];
  const embers: HeatEmber[] = [];
  const rings: ImpactRing[] = [];
  const pulses: BeamPulse[] = [];

  const sparkColors = ['#fffdf0', '#ffd87a', '#ff8c34', '#ff3e1a'];
  const emberColors = ['#ffd476', '#ff8830', '#ff481e', '#ffba58'];

  const emitSparks = (count: number, speedScale = 1): void => {
    for (let i = 0; i < count; i += 1) {
      // Dramatic fountain spraying back along incoming beams + wide splash arc.
      const angle =
        i % 3 === 0
          ? rand(0, Math.PI * 2)
          : ricochetBaseAngle + rand(-1.55, 1.55);
      const speed = rand(260, 780) * power * speedScale;
      sparks.push({
        x: hitX + rand(-5, 5),
        y: hitY + rand(-5, 5),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(45, 160),
        size: rand(1.4, 3.3) * (0.88 + charge * 0.3),
        life: rand(0.34, 0.72),
        age: 0,
        color: sparkColors[Math.floor(Math.random() * sparkColors.length)],
        streak: rand(0.042, 0.082),
        gravity: rand(420, 780),
      });
    }
  };

  const emitEmbers = (count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const a = rand(0, Math.PI * 2);
      const r = rand(6, 36 * power);
      embers.push({
        x: hitX + Math.cos(a) * r,
        y: hitY + Math.sin(a) * r,
        vx: rand(-55, 55),
        vy: -rand(48, 150),
        size: rand(1.8, 4.4),
        life: rand(0.48, 1.05),
        age: 0,
        phase: rand(0, Math.PI * 2),
        color: emberColors[Math.floor(Math.random() * emberColors.length)],
      });
    }
  };

  // Seed opening burst immediately so sparks & heat ripples bloom dramatically from frame 2.
  rings.push({ born: 0, life: 0.48, maxRadius: 112 * power, width: 12 });
  rings.push({ born: 0.1, life: 0.54, maxRadius: 156 * power, width: 10 });
  emitSparks(22, 1.15);
  emitEmbers(6);

  let disposed = false;
  let rafId = 0;
  let startTs = 0;
  let lastTs = 0;
  let nextSparkBurstAt = 0.055;
  let nextEmberAt = 0.075;
  let nextRingAt = 0.24;
  let nextPulseAt = 0.05;
  let pinchBurstDone = false;
  let unregister: (() => void) | void;

  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (typeof unregister === 'function') unregister();
    sparks.length = 0;
    embers.length = 0;
    rings.length = 0;
    pulses.length = 0;
    canvas.remove();
    layer.remove();
  };

  unregister = registerCleanup(cleanup);

  const tick = (ts: number): void => {
    if (disposed) return;
    if (startTs === 0) {
      startTs = ts;
      lastTs = ts;
    }
    const elapsedMs = ts - startTs;
    const elapsedSec = elapsedMs / 1000;
    const dt = clamp((ts - lastTs) / 1000, 0.001, 0.05);
    lastTs = ts;

    const lifeSec = lifeMs / 1000;
    const pinchStartSec = lifeSec * 0.8;
    const beamOffSec = lifeSec * 0.98;

    const reach = smoothstep(0, 0.055, elapsedSec);

    let beamWidthScale = power;
    let beamAlpha = 1;
    if (elapsedSec < 0.04) {
      const u = elapsedSec / 0.04;
      beamAlpha = 0.5 + 0.5 * u;
      beamWidthScale = power * (0.68 + 0.45 * Math.sin(u * Math.PI * 0.5));
    } else if (elapsedSec > pinchStartSec) {
      const p = clamp((elapsedSec - pinchStartSec) / Math.max(0.05, beamOffSec - pinchStartSec), 0, 1);
      beamWidthScale = power * Math.max(0, 1 - Math.pow(p, 1.45));
      beamAlpha = Math.max(0, 1 - Math.pow(p, 1.9));
    }

    const hitActive = elapsedSec >= 0.03;
    let heat = 0;
    let charAlpha = 0;
    if (hitActive) {
      if (elapsedSec < beamOffSec) {
        const ramp = smoothstep(0.03, 0.13, elapsedSec);
        heat = ramp * (0.9 + 0.1 * Math.sin(elapsedSec * 40));
        charAlpha = smoothstep(0.03, 0.18, elapsedSec);
      } else {
        const cool = clamp((elapsedMs - beamOffSec * 1000) / Math.max(120, totalMs - beamOffSec * 1000), 0, 1);
        heat = Math.max(0, Math.pow(1 - cool, 1.6) * 0.84);
        charAlpha = Math.max(0, 1 - Math.pow(cool, 1.25));
      }
    }

    if (hitActive && elapsedSec < pinchStartSec) {
      if (elapsedSec >= nextSparkBurstAt) {
        emitSparks(8, 0.96);
        nextSparkBurstAt = elapsedSec + 0.055;
      }
      if (elapsedSec >= nextEmberAt) {
        emitEmbers(3);
        nextEmberAt = elapsedSec + 0.08;
      }
      if (elapsedSec >= nextRingAt) {
        rings.push({
          born: elapsedSec,
          life: 0.46,
          maxRadius: rand(96, 152) * power,
          width: rand(8, 13),
        });
        nextRingAt = elapsedSec + rand(0.18, 0.25);
      }
      if (elapsedSec >= nextPulseAt) {
        const eyeIdx: 0 | 1 = pulses.length % 2 === 0 ? 0 : 1;
        pulses.push({
          eyeIdx,
          born: elapsedSec,
          life: rand(0.11, 0.16),
          size: rand(5.5, 9) * power,
        });
        nextPulseAt = elapsedSec + 0.05;
      }
    } else if (!pinchBurstDone && elapsedSec >= pinchStartSec) {
      pinchBurstDone = true;
      emitSparks(14, 0.78);
      emitEmbers(6);
    }

    // Step particles with realistic drag and arc.
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        sparks.splice(i, 1);
        continue;
      }
      s.vx *= Math.pow(0.42, dt);
      s.vy = s.vy * Math.pow(0.54, dt) + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    for (let i = embers.length - 1; i >= 0; i -= 1) {
      const e = embers[i];
      e.age += dt;
      if (e.age >= e.life) {
        embers.splice(i, 1);
        continue;
      }
      e.x += (e.vx + Math.sin(elapsedSec * 9 + e.phase) * 32) * dt;
      e.y += e.vy * dt;
      e.vy *= Math.pow(0.68, dt);
    }

    ctx.clearRect(0, 0, width, height);

    // 1) Scorch crater underneath beams.
    const craterRadius = (36 + 18 * charge) * power;
    drawScorchCrater(ctx, hitX, hitY, craterRadius, heat, charAlpha, elapsedSec, scorchCracks, beamDir);

    // 2) Feathered heat-wave impact ripples (radial gradient rings, zero wireframe edge).
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const ring = rings[i];
      const age = elapsedSec - ring.born;
      if (age < 0) continue;
      if (age >= ring.life) {
        rings.splice(i, 1);
        continue;
      }
      const p = age / ring.life;
      const eased = 1 - Math.pow(1 - p, 2.5);
      const r = 18 + (ring.maxRadius - 18) * eased;
      const band = ring.width * (1 + p * 0.65);
      const a = Math.pow(1 - p, 1.55);
      const inner = Math.max(0, r - band);
      const outer = r + band;

      ctx.save();
      const rGrad = ctx.createRadialGradient(hitX, hitY, inner, hitX, hitY, outer);
      rGrad.addColorStop(0, 'rgba(255, 86, 26, 0)');
      rGrad.addColorStop(0.4, `rgba(255, 112, 34, ${(0.24 * a).toFixed(3)})`);
      rGrad.addColorStop(0.58, `rgba(255, 224, 152, ${(0.44 * a).toFixed(3)})`);
      rGrad.addColorStop(0.72, `rgba(218, 42, 18, ${(0.24 * a).toFixed(3)})`);
      rGrad.addColorStop(1, 'rgba(180, 20, 14, 0)');
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.arc(hitX, hitY, outer, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3) Twin plasma beams.
    if (beamAlpha > 0.01 && beamWidthScale > 0.01) {
      drawBeamShaft(ctx, eyes[0], hit, reach, beamWidthScale * 0.94, beamAlpha, elapsedSec, 0);
      drawBeamShaft(ctx, eyes[1], hit, reach, beamWidthScale * 1.04, beamAlpha, elapsedSec, 1);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = pulses.length - 1; i >= 0; i -= 1) {
        const pulse = pulses[i];
        const age = elapsedSec - pulse.born;
        if (age >= pulse.life) {
          pulses.splice(i, 1);
          continue;
        }
        const u = age / pulse.life;
        if (u > reach) continue;
        const origin = eyes[pulse.eyeIdx];
        const px = origin.x + (hitX - origin.x) * u;
        const py = origin.y + (hitY - origin.y) * u;
        const ang = Math.atan2(hitY - origin.y, hitX - origin.x);
        const pa = beamAlpha * Math.sin(u * Math.PI);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.scale(2.5, 0.72);
        const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, pulse.size);
        pg.addColorStop(0, `rgba(255, 255, 245, ${(0.94 * pa).toFixed(3)})`);
        pg.addColorStop(0.45, `rgba(255, 198, 92, ${(0.62 * pa).toFixed(3)})`);
        pg.addColorStop(1, 'rgba(255, 48, 22, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, pulse.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 4) Twin eye starburst flares + subtle pulsing concentric energy rings.
    if (beamAlpha > 0.01) {
      const flarePulse = 0.92 + 0.12 * Math.sin(elapsedSec * 44);
      const igniteBoost = elapsedSec < 0.09 ? 1.35 - (elapsedSec / 0.09) * 0.35 : 1;
      for (let i = 0; i < 2; i += 1) {
        const eye = eyes[i];
        const flareR = (25 + 10 * charge) * power * flarePulse * igniteBoost;
        drawStarburst(
          ctx,
          eye.x,
          eye.y,
          flareR,
          beamAlpha,
          elapsedSec * (i === 0 ? 1.8 : -1.6) + i * 0.5,
          6,
          flareR * 2.0,
        );

        const ringCycle = (elapsedSec * 4.2 + i * 0.5) % 1;
        const ringR = (9 + ringCycle * 25) * power;
        const ringA = beamAlpha * (1 - ringCycle) * 0.68;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(255, 208, 128, ${ringA.toFixed(3)})`;
        ctx.lineWidth = 1.6 * (1 - ringCycle * 0.5);
        ctx.beginPath();
        ctx.arc(eye.x, eye.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5) Hot starburst right at the convergence point.
    if (hitActive && beamAlpha > 0.04) {
      const hitStarR = (30 + 15 * charge) * power * (0.9 + 0.14 * Math.sin(elapsedSec * 58));
      drawStarburst(ctx, hitX, hitY, hitStarR, beamAlpha * 0.96, -elapsedSec * 2.2, 8, hitStarR * 2.35);
    }

    // 6) Rising heat embers.
    if (embers.length > 0) {
      ctx.save();
      for (const e of embers) {
        const p = e.age / e.life;
        const a = Math.sin(p * Math.PI) * (1 - p * 0.35);
        const r = e.size * (1 - p * 0.45);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(112, 16, 8, ${(0.34 * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, r * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 0.94 * a;
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // 7) Dramatic high-velocity molten spark fountain streaks.
    if (sparks.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const s of sparks) {
        const p = s.age / s.life;
        const a = Math.pow(1 - p, 1.15);
        const tx = s.x - s.vx * s.streak;
        const ty = s.y - s.vy * s.streak;

        // Tapered crimson edge for crisp visibility on pure white windows.
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.46 * a;
        ctx.strokeStyle = '#7a1008';
        ctx.lineWidth = s.size + 1.5;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        // Molten bright core streak.
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.98 * a;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size * (1 - p * 0.32);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    if (elapsedMs < totalMs || sparks.length > 0 || embers.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  rafId = requestAnimationFrame(tick);
}
