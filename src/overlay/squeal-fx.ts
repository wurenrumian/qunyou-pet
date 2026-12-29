/**
 * 60fps high-DPI canvas VFX engine for the 猪叫 (`squeal`) long-press action.
 * Choreographed after Dota 2 Queen of Pain's Sonic Wave (痛苦女王·超声冲击波):
 *   Act 1 (~0–10%)  : Breath-in acoustic suction ring + luminous rose-white muzzle flare.
 *   Act 2 (~10–82%) : Expanding cone of tapered 3D-tilted Sonic Wave crescent fronts
 *                     with subtle standing-wave pressure ripples, crimson-magenta volumetric
 *                     wakes, taut energy rails, shock chevrons & feathered velocity embers.
 *   Act 3 (~82–100%): Trailing echo rings expand, calm, and fade cleanly to zero.
 */

import type { EffectsExecutePayload } from '../preload/effects';

interface Point {
  x: number;
  y: number;
}

interface SquealWave {
  born: number;
  life: number;
  phase: number;
  seed: number;
  major: boolean;
  energy: number;
  wobbleScale: number;
  glyphSide: number;
}

interface SquealParticle {
  // Cone-local space (x along aim ray from snout, y perpendicular).
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  kind: 'spark' | 'ember' | 'streak' | 'inward';
  color: string;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}

interface ShearRibbon {
  born: number;
  life: number;
  side: -1 | 1;
  offset: number;
  length: number;
  amp: number;
  freq: number;
  width: number;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mouthStart(payload: EffectsExecutePayload): Point {
  const unit = clamp(payload.unit, 0.55, 1.4);
  const side = payload.facing === 'left' ? -1 : 1;
  return {
    x: payload.origin.x + side * 60 * unit,
    y: payload.origin.y + 20 * unit,
  };
}

function aimDirection(from: Point, payload: EffectsExecutePayload): Point {
  const dx = payload.target.x - from.x;
  const dy = payload.target.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 8) {
    return { x: payload.facing === 'left' ? -1 : 1, y: 0 };
  }
  return { x: dx / length, y: dy / length };
}

function rayExit(origin: Point, dir: Point, width: number, height: number): number {
  let distance = Infinity;
  if (dir.x > 1e-6) distance = Math.min(distance, (width - origin.x) / dir.x);
  else if (dir.x < -1e-6) distance = Math.min(distance, (0 - origin.x) / dir.x);
  if (dir.y > 1e-6) distance = Math.min(distance, (height - origin.y) / dir.y);
  else if (dir.y < -1e-6) distance = Math.min(distance, (0 - origin.y) / dir.y);
  return Math.max(0, Number.isFinite(distance) ? distance : Math.max(width, height));
}

/**
 * Sample a pressurized 3D-tilted Sonic Wave arc in cone-local coordinates.
 * Perturbation is intentionally restrained and harmonic so the bow reads as
 * living sound pressure rather than a squiggly wire.
 */
function sampleCrescentArc(
  outX: Float32Array,
  outY: Float32Array,
  cx: number,
  rx: number,
  ry: number,
  span: number,
  phase: number,
  elapsed: number,
  seed: number,
  wobbleAmp: number,
  forwardSign: 1 | -1,
): void {
  const count = outX.length;
  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    const norm = u * 2 - 1; // -1 .. +1
    const theta = norm * span;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    // Smooth bell envelope: zero at the horn tips so they lock cleanly onto the cone walls.
    const edgeEnv = Math.pow(Math.max(0, 1 - norm * norm), 1.15);
    const h1 = Math.sin(theta * 6 + phase) * 0.56;
    const h2 = Math.sin(theta * 11 - phase * 1.4 + seed) * 0.28;
    const h3 = Math.cos(theta * 17 + elapsed * 18 + seed * 1.5) * 0.16;
    const radial = (h1 + h2 + h3) * wobbleAmp * edgeEnv;
    outX[i] = cx + forwardSign * (cosT * rx + radial);
    outY[i] = sinT * ry + radial * sinT * 0.08;
  }
}

/**
 * Trace a filled tapered ribbon along a sampled arc: thick blazing bow at the center,
 * razor-feathered sharp horns at both ends (zero blunt rounded sausage caps!).
 */
function traceTaperedRibbon(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  centerLead: number,
  centerTrail: number,
  taperPower: number,
): void {
  const n = xs.length;
  ctx.beginPath();
  // Leading edge (+x side).
  for (let i = 0; i < n; i += 1) {
    const norm = (i / (n - 1)) * 2 - 1;
    const w = Math.pow(Math.max(0, 1 - norm * norm), taperPower);
    const x = xs[i] + centerLead * w;
    const y = ys[i];
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  // Trailing edge (-x side) in reverse to close the crescent sharply at both tips.
  for (let i = n - 1; i >= 0; i -= 1) {
    const norm = (i / (n - 1)) * 2 - 1;
    const w = Math.pow(Math.max(0, 1 - norm * norm), taperPower);
    ctx.lineTo(xs[i] - centerTrail * w, ys[i]);
  }
  ctx.closePath();
}

function tracePolyline(ctx: CanvasRenderingContext2D, xs: Float32Array, ys: Float32Array): void {
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  for (let i = 1; i < xs.length; i += 1) {
    ctx.lineTo(xs[i], ys[i]);
  }
}

/**
 * Mounts and plays the high-DPI QoP Sonic Wave canvas effect inside `stage`.
 * Calls `registerCleanup` so `dispose()` tears down the canvas and cancels rAF immediately.
 */
export function runSquealCanvas(
  stage: HTMLElement,
  payload: EffectsExecutePayload,
  registerCleanup: (cleanup: () => void) => (() => void) | void,
): void {
  const unit = clamp(payload.unit, 0.65, 1.4);
  const charge = clamp(payload.charge, 0, 1);
  const total = clamp(payload.durationMs, 300, 8000) / 1000;
  const from = mouthStart(payload);
  const dir = aimDirection(from, payload);
  const angleRad = Math.atan2(dir.y, dir.x);
  const exit = rayExit(from, dir, payload.width, payload.height);
  const reach = Math.max(exit * 1.14 + 90, 760 * unit * (0.94 + 0.14 * charge));

  // Act timings proportional to total duration.
  const tIgnite = Math.min(0.14, Math.max(0.065, total * 0.1));
  const tEcho = total * 0.82;
  const fadeTail = Math.max(0.14, total - tEcho);

  // Expanding cone geometry with virtual apex behind the snout for a broad heroic throat.
  const coneHalf = 0.2 + 0.045 * charge;
  const coneTan = Math.tan(coneHalf);
  const baseOffset = 98 * unit;

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-squeal';
  const canvas = document.createElement('canvas');
  canvas.className = 'lp-squeal-canvas';
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  canvas.width = Math.max(1, Math.round(payload.width * dpr));
  canvas.height = Math.max(1, Math.round(payload.height * dpr));
  layer.appendChild(canvas);
  stage.appendChild(layer);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    layer.remove();
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const ARC_SAMPLES = 56;
  const frontX = new Float32Array(ARC_SAMPLES);
  const frontY = new Float32Array(ARC_SAMPLES);
  const wakeX = new Float32Array(ARC_SAMPLES);
  const wakeY = new Float32Array(ARC_SAMPLES);
  const backX = new Float32Array(ARC_SAMPLES);
  const backY = new Float32Array(ARC_SAMPLES);

  const waves: SquealWave[] = [];
  const particles: SquealParticle[] = [];
  const ribbons: ShearRibbon[] = [];

  const emberPalette = ['#fff0f7', '#ff70b3', '#e80e65', '#b8084d', '#ffdfa6'];
  const streakPalette = ['#ffd4e8', '#ff4794', '#c90a58', '#ffe4b2'];

  // Seed initial inward breath-in suction streaks for Act 1.
  const inwardCount = 14 + Math.round(6 * charge);
  for (let i = 0; i < inwardCount; i += 1) {
    const a = rand(0, Math.PI * 2);
    const dist = rand(44, 122) * unit;
    particles.push({
      x: Math.cos(a) * dist,
      y: Math.sin(a) * dist,
      vx: 0,
      vy: 0,
      size: rand(1.4, 2.7) * unit,
      age: -rand(0, tIgnite * 0.25),
      life: rand(tIgnite * 0.7, tIgnite * 1.05),
      kind: 'inward',
      color: i % 3 === 0 ? '#fff0f6' : i % 2 === 0 ? '#ff4a99' : '#c90b58',
      sx: Math.cos(a) * dist,
      sy: Math.sin(a) * dist,
      tx: rand(-4, 6) * unit,
      ty: rand(-5, 5) * unit,
    });
  }

  let ignited = false;
  let nextWaveAt = tIgnite;
  let waveIndex = 0;
  let nextRibbonAt = tIgnite;
  let emberAcc = 0;
  let rafId = 0;
  let startTs = 0;
  let lastTs = 0;
  let cleaned = false;

  const spawnBurstParticles = (originX: number, spreadAngle: number, count: number, boost: number): void => {
    for (let i = 0; i < count; i += 1) {
      const a = rand(-spreadAngle, spreadAngle);
      const speed = rand(230, 650) * unit * boost;
      const isStreak = i % 2 === 0;
      particles.push({
        x: originX + rand(-4, 14) * unit,
        y: rand(-10, 10) * unit,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: (isStreak ? rand(1.5, 2.8) : rand(1.8, 3.8)) * unit,
        age: 0,
        life: rand(0.32, 0.78),
        kind: isStreak ? 'streak' : i % 3 === 0 ? 'spark' : 'ember',
        color: isStreak
          ? streakPalette[Math.floor(Math.random() * streakPalette.length)]
          : emberPalette[Math.floor(Math.random() * emberPalette.length)],
        sx: 0,
        sy: 0,
        tx: 0,
        ty: 0,
      });
    }
  };

  const spawnWave = (born: number, energy: number, major: boolean): void => {
    waveIndex += 1;
    waves.push({
      born,
      life: major ? 0.98 + 0.14 * charge : 0.68,
      phase: waveIndex * 1.45 + rand(0, Math.PI),
      seed: rand(0, 20),
      major,
      energy,
      wobbleScale: major ? rand(0.85, 1.15) : rand(0.5, 0.75),
      glyphSide: waveIndex % 2 === 0 ? 1 : -1,
    });
    if (major) {
      spawnBurstParticles(12 * unit, coneHalf * 0.92, 6 + Math.round(3 * charge), 0.92 + 0.22 * energy);
      for (const side of [-1, 1] as const) {
        ribbons.push({
          born,
          life: rand(0.55, 0.84),
          side,
          offset: rand(0.86, 1.0),
          length: rand(120, 230) * unit,
          amp: rand(2.2, 5.2) * unit,
          freq: rand(0.032, 0.05),
          width: rand(2.0, 3.8) * unit,
        });
      }
    }
  };

  const drawConeAtmosphere = (elapsed: number, globalFade: number, roarPower: number): void => {
    const startX = -4 * unit;
    const startY = (startX + baseOffset) * coneTan * 0.58;
    const endX = reach * 1.04;
    const endY = (endX + baseOffset) * coneTan;

    // 1. Lush ruby-crimson-plum volumetric corridor (vibrant on both dark & pure white desktops).
    const corridorGrad = ctx.createLinearGradient(0, 0, endX * 0.9, 0);
    corridorGrad.addColorStop(0, `rgba(255, 224, 240, ${(0.5 * roarPower * globalFade).toFixed(3)})`);
    corridorGrad.addColorStop(0.11, `rgba(244, 38, 122, ${(0.3 * roarPower * globalFade).toFixed(3)})`);
    corridorGrad.addColorStop(0.38, `rgba(176, 12, 82, ${(0.18 * roarPower * globalFade).toFixed(3)})`);
    corridorGrad.addColorStop(0.75, `rgba(116, 8, 56, ${(0.085 * roarPower * globalFade).toFixed(3)})`);
    corridorGrad.addColorStop(1, 'rgba(92, 6, 44, 0)');

    ctx.beginPath();
    ctx.moveTo(startX, -startY);
    ctx.lineTo(endX, -endY);
    ctx.lineTo(endX, endY);
    ctx.lineTo(startX, startY);
    ctx.closePath();
    ctx.fillStyle = corridorGrad;
    ctx.fill();

    // 2. Soft dark-plum lateral edge vignette inside the cone for strong 3D tubular depth.
    for (const side of [-1, 1] as const) {
      const innerY = side * endY * 0.58;
      const edgeBand = ctx.createLinearGradient(endX * 0.5, side * endY, endX * 0.5, innerY);
      edgeBand.addColorStop(0, `rgba(148, 8, 68, ${(0.16 * roarPower * globalFade).toFixed(3)})`);
      edgeBand.addColorStop(1, 'rgba(148, 8, 68, 0)');
      ctx.fillStyle = edgeBand;
      ctx.fill();
    }

    // 3. Taut, glowing acoustic pressure boundary rails (aligns smoothly with crescent horn tips).
    for (const side of [-1, 1] as const) {
      const pulse = 0.72 + 0.28 * Math.sin(elapsed * 20 + side * 0.9);
      const railAlpha = pulse * roarPower * globalFade;
      const railEndX = endX * 0.95;
      const railEndY = side * (railEndX + baseOffset) * coneTan;

      // Soft outer ruby glow rail.
      const glowRail = ctx.createLinearGradient(0, 0, railEndX, 0);
      glowRail.addColorStop(0, `rgba(196, 12, 88, ${(0.52 * railAlpha).toFixed(3)})`);
      glowRail.addColorStop(0.35, `rgba(154, 10, 72, ${(0.34 * railAlpha).toFixed(3)})`);
      glowRail.addColorStop(0.8, `rgba(120, 8, 58, ${(0.12 * railAlpha).toFixed(3)})`);
      glowRail.addColorStop(1, 'rgba(120, 8, 58, 0)');
      ctx.beginPath();
      ctx.moveTo(startX, side * startY);
      ctx.lineTo(railEndX, railEndY);
      ctx.strokeStyle = glowRail;
      ctx.lineWidth = 7.5 * unit;
      ctx.stroke();

      // Crisp magenta-rose core rail.
      const coreRail = ctx.createLinearGradient(0, 0, railEndX, 0);
      coreRail.addColorStop(0, `rgba(255, 224, 240, ${(0.88 * railAlpha).toFixed(3)})`);
      coreRail.addColorStop(0.28, `rgba(255, 62, 144, ${(0.68 * railAlpha).toFixed(3)})`);
      coreRail.addColorStop(0.75, `rgba(208, 18, 96, ${(0.26 * railAlpha).toFixed(3)})`);
      coreRail.addColorStop(1, 'rgba(190, 14, 88, 0)');
      ctx.strokeStyle = coreRail;
      ctx.lineWidth = 2.0 * unit;
      ctx.stroke();
    }
  };

  const drawMuzzleAct1 = (elapsed: number, globalFade: number): void => {
    // Breath-in suction ring collapsing into the snout.
    if (elapsed < tIgnite) {
      const p = clamp(elapsed / tIgnite, 0, 1);
      const shrink = 1 - Math.pow(p, 1.45);
      const r = (12 + 78 * shrink) * unit;
      const alpha = smoothstep(0, 0.22, p) * (0.92 - 0.08 * p) * globalFade;

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(176, 12, 82, ${(alpha * 0.42).toFixed(3)})`;
      ctx.lineWidth = (7.5 + 3.5 * p) * unit;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 64, 148, ${(alpha * 0.92).toFixed(3)})`;
      ctx.lineWidth = (2.8 + 1.2 * p) * unit;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, r * 0.87), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 236, 246, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.4 * unit;
      ctx.stroke();

      const coreR = (10 + 20 * p + 6 * charge * p) * unit;
      const bead = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR);
      bead.addColorStop(0, `rgba(255, 250, 253, ${(alpha * 0.98).toFixed(3)})`);
      bead.addColorStop(0.38, `rgba(255, 98, 170, ${(alpha * 0.78).toFixed(3)})`);
      bead.addColorStop(1, 'rgba(196, 12, 88, 0)');
      ctx.fillStyle = bead;
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Muzzle sonic blossom right at ignition.
    const post = elapsed - tIgnite;
    if (post >= 0 && post < 0.36) {
      const p = post / 0.36;
      const flashAlpha = Math.pow(1 - p, 1.85) * globalFade;
      const flareR = (48 + 96 * Math.pow(p, 0.52) + 22 * charge) * unit;

      const bloom = ctx.createRadialGradient(10 * unit, 0, 0, 10 * unit, 0, flareR);
      bloom.addColorStop(0, `rgba(255, 252, 254, ${(flashAlpha * 0.98).toFixed(3)})`);
      bloom.addColorStop(0.22, `rgba(255, 192, 224, ${(flashAlpha * 0.86).toFixed(3)})`);
      bloom.addColorStop(0.48, `rgba(242, 34, 118, ${(flashAlpha * 0.56).toFixed(3)})`);
      bloom.addColorStop(1, 'rgba(164, 10, 74, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(10 * unit, 0, flareR, 0, Math.PI * 2);
      ctx.fill();

      // Forward-biased kinetic sonic flare rays (swept toward the cone, never sticking vertically behind).
      const rayCount = 6;
      ctx.save();
      ctx.translate(6 * unit, 0);
      for (let i = 0; i < rayCount; i += 1) {
        const f = i / (rayCount - 1);
        const a = (f * 2 - 1) * (coneHalf * 1.38);
        const len = flareR * (0.85 + 0.52 * (1 - Math.abs(f * 2 - 1)));
        const halfW = (3.4 + 3.2 * (1 - Math.abs(f * 2 - 1))) * (1 - p * 0.55) * unit;
        const grad = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
        grad.addColorStop(0, `rgba(255, 248, 252, ${(flashAlpha * 0.95).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(255, 92, 166, ${(flashAlpha * 0.58).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(220, 20, 100, 0)');
        ctx.beginPath();
        ctx.moveTo(-halfW * Math.sin(a), halfW * Math.cos(a));
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(halfW * Math.sin(a), -halfW * Math.cos(a));
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();

      // Concentric expanding 3D muzzle shock collar.
      for (let k = 0; k < 2; k += 1) {
        const kp = clamp(p - k * 0.14, 0, 1);
        if (kp <= 0) continue;
        const ka = Math.pow(1 - kp, 1.8) * globalFade * (k === 0 ? 0.9 : 0.55);
        const ringRy = (18 + 104 * (1 - Math.pow(1 - kp, 2.2))) * unit;
        const ringRx = ringRy * 0.36;
        ctx.beginPath();
        ctx.ellipse((12 + kp * 26 * unit), 0, ringRx, ringRy, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(176, 12, 82, ${(ka * 0.45).toFixed(3)})`;
        ctx.lineWidth = (7 * (1 - kp * 0.5)) * unit;
        ctx.stroke();
        ctx.strokeStyle = k === 0 ? `rgba(255, 232, 244, ${ka.toFixed(3)})` : `rgba(255, 86, 160, ${ka.toFixed(3)})`;
        ctx.lineWidth = (2.4 * (1 - kp * 0.45)) * unit;
        ctx.stroke();
      }
    } else if (elapsed >= tIgnite && elapsed < tEcho + 0.08) {
      // Sustained pulsing vocal core glow at the pig's snout during Act 2.
      const pulse = 0.78 + 0.22 * Math.sin(elapsed * 26);
      const mouthR = (26 + 14 * charge) * unit * pulse;
      const g = ctx.createRadialGradient(8 * unit, 0, 0, 8 * unit, 0, mouthR);
      g.addColorStop(0, `rgba(255, 250, 253, ${(0.86 * globalFade).toFixed(3)})`);
      g.addColorStop(0.38, `rgba(255, 76, 152, ${(0.52 * globalFade).toFixed(3)})`);
      g.addColorStop(1, 'rgba(182, 12, 84, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(8 * unit, 0, mouthR, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const drawShockChevron = (
    x: number,
    y: number,
    size: number,
    alpha: number,
    angleOffset: number,
  ): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleOffset);
    ctx.beginPath();
    ctx.moveTo(-size * 0.65, -size * 0.88);
    ctx.lineTo(size * 0.62, 0);
    ctx.lineTo(-size * 0.65, size * 0.88);
    ctx.lineTo(-size * 0.16, 0);
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 236, 246, ${(alpha * 0.92).toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(186, 12, 84, ${(alpha * 0.52).toFixed(3)})`;
    ctx.lineWidth = 1.6 * unit;
    ctx.stroke();
    ctx.restore();
  };

  const drawSoundGlyph = (x: number, y: number, r: number, alpha: number): void => {
    // Sleek comic double-wave acoustic glyph "))" riding ahead of peak wave crests.
    ctx.save();
    ctx.translate(x, y);
    for (let k = 0; k < 2; k += 1) {
      const rr = r * (0.64 + k * 0.48);
      const a = alpha * (k === 0 ? 0.92 : 0.62);
      ctx.beginPath();
      ctx.arc(-rr * 0.25, 0, rr, -0.74, 0.74);
      ctx.strokeStyle = `rgba(168, 10, 74, ${(a * 0.44).toFixed(3)})`;
      ctx.lineWidth = 3.8 * unit;
      ctx.stroke();
      ctx.strokeStyle = k === 0 ? `rgba(255, 242, 248, ${a.toFixed(3)})` : `rgba(255, 114, 178, ${a.toFixed(3)})`;
      ctx.lineWidth = (k === 0 ? 1.9 : 1.5) * unit;
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawWaveFront = (wave: SquealWave, elapsed: number, globalFade: number): boolean => {
    const p = (elapsed - wave.born) / wave.life;
    if (p >= 1) return false;
    if (p < 0) return true;

    const echoCalm = elapsed > tEcho ? clamp(1 - (elapsed - tEcho) / fadeTail, 0, 1) : 1;
    // Fast initial launch decelerating gradually — true to QoP's booming Sonic Wave travel.
    const travel = 1 - Math.pow(1 - p, 2.3);
    const cx = reach * (0.015 + 0.95 * travel);
    const ry = Math.max(18 * unit, (cx + baseOffset) * coneTan);
    const rx = Math.max(8 * unit, ry * (0.37 + 0.08 * p));
    // Half-arc ends right at the ±coneHalf walls (slightly tucked inside ±0.495π so horns marry the rails!).
    const span = wave.major ? Math.PI * 0.495 : Math.PI * 0.46;

    const lifeAlpha = Math.min(1, p / 0.075) * Math.pow(1 - p, wave.major ? 0.65 : 0.9);
    const alpha = lifeAlpha * globalFade * (wave.major ? 1 : 0.64);
    if (alpha < 0.015) return true;

    // Restrained, organic acoustic ripple — pressurized wave tension, never a loose noodle.
    const wobbleAmp =
      (wave.major ? (2.2 + 5.2 * p + 2.0 * charge) : (1.2 + 2.6 * p)) *
      unit *
      wave.wobbleScale *
      (0.3 + 0.7 * echoCalm);

    const leadThick = (wave.major ? (6.8 + 3.2 * charge) * (1.06 - 0.34 * p) : 2.6 * (1 - 0.3 * p)) * unit;
    const trailThick = leadThick * (wave.major ? 1.55 : 1.15);

    sampleCrescentArc(frontX, frontY, cx, rx, ry, span, wave.phase, elapsed, wave.seed, wobbleAmp, 1);

    // 1. Delicate recessed back-arc completing the hollow 3D QoP shock hoop (locked to exact horn tips).
    if (wave.major) {
      sampleCrescentArc(
        backX,
        backY,
        cx,
        rx * 0.66,
        ry,
        span,
        wave.phase + 0.9,
        elapsed,
        wave.seed + 3,
        wobbleAmp * 0.3,
        -1,
      );
      tracePolyline(ctx, backX, backY);
      ctx.strokeStyle = `rgba(176, 12, 82, ${(alpha * 0.32).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, leadThick * 0.36);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 112, 174, ${(alpha * 0.24).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, leadThick * 0.16);
      ctx.stroke();
    }

    // 2. Lush sweeping volumetric wake behind the leading crescent (clamped strictly inside cone walls!).
    if (wave.major) {
      const wakeDepth = (32 + 64 * p + 18 * charge) * unit;
      const wakeCx = Math.max(4 * unit, cx - wakeDepth * 0.72);
      const wakeRy = Math.max(12 * unit, (wakeCx + baseOffset) * coneTan * 0.975);
      sampleCrescentArc(
        wakeX,
        wakeY,
        wakeCx,
        Math.max(4, rx * 0.72),
        wakeRy,
        span,
        wave.phase - 0.25,
        elapsed,
        wave.seed + 1.1,
        wobbleAmp * 0.45,
        1,
      );
      ctx.beginPath();
      ctx.moveTo(frontX[0], frontY[0]);
      for (let i = 1; i < ARC_SAMPLES; i += 1) ctx.lineTo(frontX[i], frontY[i]);
      for (let i = ARC_SAMPLES - 1; i >= 0; i -= 1) ctx.lineTo(wakeX[i], wakeY[i]);
      ctx.closePath();

      const wakeGrad = ctx.createLinearGradient(cx - wakeDepth * 0.85, 0, cx + rx, 0);
      wakeGrad.addColorStop(0, 'rgba(130, 6, 58, 0)');
      wakeGrad.addColorStop(0.35, `rgba(178, 10, 82, ${(alpha * 0.24).toFixed(3)})`);
      wakeGrad.addColorStop(0.75, `rgba(244, 28, 116, ${(alpha * 0.42).toFixed(3)})`);
      wakeGrad.addColorStop(1, `rgba(255, 198, 224, ${(alpha * 0.56).toFixed(3)})`);
      ctx.fillStyle = wakeGrad;
      ctx.fill();
    }

    // 3. Soft deep ruby-crimson outer halo (feathered tapered silhouette — strong on BOTH dark & white!).
    traceTaperedRibbon(ctx, frontX, frontY, leadThick * 1.45, trailThick * 1.75, 0.72);
    ctx.fillStyle = `rgba(140, 6, 62, ${(alpha * (wave.major ? 0.32 : 0.2)).toFixed(3)})`;
    ctx.fill();

    // 4. Saturated Queen-of-Pain crimson-magenta tapered crescent body.
    traceTaperedRibbon(ctx, frontX, frontY, leadThick * 0.92, trailThick * 1.05, 0.78);
    ctx.fillStyle = `rgba(222, 16, 98, ${(alpha * (wave.major ? 0.82 : 0.58)).toFixed(3)})`;
    ctx.fill();

    // 5. Vivid hot-pink mid crest.
    traceTaperedRibbon(ctx, frontX, frontY, leadThick * 0.58, trailThick * 0.48, 0.86);
    ctx.fillStyle = `rgba(255, 72, 154, ${(alpha * (wave.major ? 0.94 : 0.74)).toFixed(3)})`;
    ctx.fill();

    // 6. Incandescent rose-white razor leading edge.
    traceTaperedRibbon(ctx, frontX, frontY, leadThick * 0.26, leadThick * 0.14, 0.96);
    ctx.fillStyle = `rgba(255, 244, 250, ${(alpha * (wave.major ? 0.98 : 0.8)).toFixed(3)})`;
    ctx.fill();

    // 7. Subtle warm rose-gold glint right on the blazing center nose of major waves.
    if (wave.major) {
      const midStart = Math.floor(ARC_SAMPLES * 0.3);
      const midEnd = Math.floor(ARC_SAMPLES * 0.7);
      ctx.beginPath();
      ctx.moveTo(frontX[midStart], frontY[midStart]);
      for (let i = midStart + 1; i <= midEnd; i += 1) {
        ctx.lineTo(frontX[i], frontY[i]);
      }
      ctx.strokeStyle = `rgba(255, 232, 184, ${(alpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, leadThick * 0.22);
      ctx.stroke();

      // Kinetic swept shock chevrons & acoustic ripple glyphs riding neatly ahead of the crest.
      if (wave.energy >= 0.88 && p > 0.08 && p < 0.86) {
        const gAlpha = Math.sin(clamp((p - 0.08) / 0.78, 0, 1) * Math.PI) * alpha * 0.9;
        const chevSize = (7.5 + 5.5 * p) * unit;
        const idxTop = Math.floor(ARC_SAMPLES * 0.22);
        const idxBot = Math.floor(ARC_SAMPLES * 0.78);
        drawShockChevron(frontX[idxTop] + 14 * unit, frontY[idxTop], chevSize, gAlpha, -coneHalf * 0.42);
        drawShockChevron(frontX[idxBot] + 14 * unit, frontY[idxBot], chevSize, gAlpha, coneHalf * 0.42);

        const gIdx = wave.glyphSide > 0 ? Math.floor(ARC_SAMPLES * 0.58) : Math.floor(ARC_SAMPLES * 0.42);
        drawSoundGlyph(frontX[gIdx] + 18 * unit, frontY[gIdx], (8.5 + 4.8 * p) * unit, gAlpha * 0.9);
      }
    }

    return true;
  };

  const drawShearRibbons = (elapsed: number, globalFade: number): void => {
    for (let i = ribbons.length - 1; i >= 0; i -= 1) {
      const r = ribbons[i];
      const p = (elapsed - r.born) / r.life;
      if (p >= 1) {
        ribbons.splice(i, 1);
        continue;
      }
      if (p < 0) continue;
      const headDist = reach * (0.04 + 0.94 * (1 - Math.pow(1 - p, 2.2)));
      const tailDist = Math.max(0, headDist - r.length * (0.65 + 0.55 * p));
      const alpha = Math.sin(p * Math.PI) * 0.7 * globalFade;
      if (alpha < 0.02) continue;

      const segs = 16;
      ctx.beginPath();
      for (let s = 0; s <= segs; s += 1) {
        const u = s / segs;
        const x = tailDist + (headDist - tailDist) * u;
        const baseY = r.side * (x + baseOffset) * coneTan * r.offset;
        const waveY = Math.sin(x * r.freq - elapsed * 20 + r.born * 11) * r.amp * u;
        if (s === 0) ctx.moveTo(x, baseY + waveY);
        else ctx.lineTo(x, baseY + waveY);
      }
      const grad = ctx.createLinearGradient(tailDist, 0, headDist, 0);
      grad.addColorStop(0, 'rgba(218, 18, 98, 0)');
      grad.addColorStop(0.6, `rgba(255, 62, 144, ${(alpha * 0.72).toFixed(3)})`);
      grad.addColorStop(1, `rgba(255, 236, 246, ${alpha.toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = r.width * (1 - 0.35 * p);
      ctx.stroke();
    }
  };

  const updateAndDrawParticles = (dt: number, globalFade: number): void => {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        particles.splice(i, 1);
        continue;
      }
      if (pt.age < 0) continue;
      const p = pt.age / pt.life;

      if (pt.kind === 'inward') {
        const ease = Math.pow(p, 1.5);
        const x = pt.sx + (pt.tx - pt.sx) * ease;
        const y = pt.sy + (pt.ty - pt.sy) * ease;
        const px = pt.sx + (pt.tx - pt.sx) * Math.max(0, ease - 0.24);
        const py = pt.sy + (pt.ty - pt.sy) * Math.max(0, ease - 0.24);
        const alpha = Math.sin(p * Math.PI) * 0.88 * globalFade;
        ctx.strokeStyle = pt.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = pt.size;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.globalAlpha = 1;
        continue;
      }

      const drag = Math.exp(-dt * (pt.kind === 'streak' ? 1.7 : 2.2));
      pt.vx *= drag;
      pt.vy *= drag;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;

      const alpha = Math.min(1, p / 0.1) * Math.pow(1 - p, 1.2) * globalFade;
      if (alpha < 0.02) continue;

      if (pt.kind === 'streak') {
        const len = Math.hypot(pt.vx, pt.vy) * 0.052;
        const ang = Math.atan2(pt.vy, pt.vx);
        const tx = pt.x - Math.cos(ang) * len;
        const ty = pt.y - Math.sin(ang) * len;
        const grad = ctx.createLinearGradient(tx, ty, pt.x, pt.y);
        grad.addColorStop(0, 'rgba(210, 14, 94, 0)');
        grad.addColorStop(1, pt.color);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = grad;
        ctx.lineWidth = pt.size;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        // Solid luminous crimson-rose/gold spark (reads vividly on both dark & white without donut rings).
        const r = pt.size * (pt.kind === 'ember' ? 1.1 - 0.25 * p : 0.95 - 0.3 * p);
        const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r * 2.1);
        glow.addColorStop(0, pt.color);
        glow.addColorStop(0.42, pt.color);
        glow.addColorStop(1, 'rgba(218, 18, 98, 0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  };

  let unregister: (() => void) | void;

  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    waves.length = 0;
    particles.length = 0;
    ribbons.length = 0;
    canvas.width = 0;
    canvas.height = 0;
    canvas.remove();
    layer.remove();
    if (typeof unregister === 'function') {
      const fn = unregister;
      unregister = undefined;
      fn();
    }
  };

  const frame = (ts: number): void => {
    if (cleaned) return;
    if (startTs === 0) {
      startTs = ts;
      lastTs = ts;
    }
    const elapsed = Math.max(0, (ts - startTs) / 1000);
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    if (elapsed >= total) {
      cleanup();
      return;
    }

    const globalFade =
      elapsed > tEcho ? Math.pow(clamp((total - elapsed) / fadeTail, 0, 1), 1.35) : 1;

    // Trigger Act 2 ignition blast once.
    if (!ignited && elapsed >= tIgnite) {
      ignited = true;
      spawnWave(elapsed, 1.15, true);
      spawnWave(elapsed + 0.05, 0.72, false);
      spawnBurstParticles(14 * unit, coneHalf * 1.04, 18 + Math.round(10 * charge), 1.2);
      nextWaveAt = elapsed + 0.175;
    }

    // Rhythmic Sonic Wave emissions throughout Act 2.
    while (ignited && elapsed < tEcho - 0.04 && elapsed >= nextWaveAt) {
      const progress = clamp((elapsed - tIgnite) / Math.max(0.05, tEcho - tIgnite), 0, 1);
      const energy = 0.88 + 0.24 * Math.sin(progress * Math.PI);
      spawnWave(nextWaveAt, energy, true);
      if (progress < 0.82) {
        spawnWave(nextWaveAt + 0.052, energy * 0.62, false);
      }
      const interval = 0.215 - 0.068 * progress;
      nextWaveAt += interval;
    }

    // Continuous velocity embers drifting down the cone during Act 2.
    if (ignited && elapsed < tEcho) {
      emberAcc += dt * (26 + 14 * charge);
      while (emberAcc >= 1) {
        emberAcc -= 1;
        const dist = rand(0.03, 0.65) * reach;
        const side = Math.random() < 0.5 ? -1 : 1;
        const yWall = side * (dist + baseOffset) * coneTan * rand(0.25, 0.96);
        const speed = rand(210, 440) * unit;
        const isStreak = Math.random() < 0.45;
        particles.push({
          x: dist,
          y: yWall,
          vx: speed,
          vy: side * speed * coneTan * rand(0.5, 1.08),
          size: (isStreak ? rand(1.3, 2.2) : rand(1.5, 2.8)) * unit,
          age: 0,
          life: rand(0.28, 0.58),
          kind: isStreak ? 'streak' : 'ember',
          color: emberPalette[Math.floor(Math.random() * emberPalette.length)],
          sx: 0,
          sy: 0,
          tx: 0,
          ty: 0,
        });
      }
    }

    if (ignited && elapsed < tEcho - 0.1 && elapsed >= nextRibbonAt) {
      nextRibbonAt = elapsed + 0.15;
      const side: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
      ribbons.push({
        born: elapsed,
        life: rand(0.48, 0.72),
        side,
        offset: rand(0.72, 0.96),
        length: rand(100, 190) * unit,
        amp: rand(2.2, 5.4) * unit,
        freq: rand(0.034, 0.055),
        width: rand(1.6, 3.0) * unit,
      });
    }

    ctx.clearRect(0, 0, payload.width, payload.height);
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(angleRad);

    if (ignited) {
      const act2Ease = smoothstep(tIgnite, tIgnite + 0.14, elapsed);
      const roarPower = act2Ease * (0.86 + 0.14 * Math.sin(elapsed * 19) + 0.12 * charge);
      drawConeAtmosphere(elapsed, globalFade, roarPower);
      drawShearRibbons(elapsed, globalFade);
    }

    // Draw wave fronts back-to-front (older wide outer fronts first, blazing fresh mouth fronts on top).
    for (let i = 0; i < waves.length; i += 1) {
      if (!drawWaveFront(waves[i], elapsed, globalFade)) {
        waves.splice(i, 1);
        i -= 1;
      }
    }

    drawMuzzleAct1(elapsed, globalFade);
    updateAndDrawParticles(dt, globalFade);

    ctx.restore();
    rafId = requestAnimationFrame(frame);
  };

  unregister = registerCleanup(cleanup);
  rafId = requestAnimationFrame(frame);
}
