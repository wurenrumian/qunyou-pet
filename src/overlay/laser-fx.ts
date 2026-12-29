/**
 * 60fps high-DPI Canvas VFX engine for 镭射眼 (`laser`) long-press mode.
 *
 * Kept deliberately lean: twin white-cored crimson beams, eye flares, one soft impact ring
 * and a light spark spray over a cool-downing scorch spot. No helical filaments, pulse beads,
 * crack webs, embers or pulsing concentric rings.
 */

import type { EffectsExecutePayload } from '../preload/effects';

interface Point {
  x: number;
  y: number;
}

interface Spark {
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

/** Compact starburst: soft halo, four needle spikes and a white pinpoint. */
function drawStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  angle: number,
  spikeCount: number,
): void {
  if (alpha <= 0.005 || radius <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);

  ctx.globalCompositeOperation = 'source-over';
  const back = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.1);
  back.addColorStop(0, `rgba(140, 14, 12, ${(0.3 * alpha).toFixed(3)})`);
  back.addColorStop(1, 'rgba(60, 8, 8, 0)');
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'lighter';
  const outer = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.08);
  outer.addColorStop(0, `rgba(255, 253, 232, ${(0.95 * alpha).toFixed(3)})`);
  outer.addColorStop(0.2, `rgba(255, 214, 118, ${(0.85 * alpha).toFixed(3)})`);
  outer.addColorStop(0.46, `rgba(255, 64, 24, ${(0.52 * alpha).toFixed(3)})`);
  outer.addColorStop(1, 'rgba(180, 12, 12, 0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(angle);
  for (let i = 0; i < spikeCount; i += 1) {
    const a = (i / spikeCount) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const len = radius * (isMajor ? 1.2 : 0.7);
    const halfW = radius * (isMajor ? 0.07 : 0.045);
    ctx.save();
    ctx.rotate(a);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(180, 20, 14, ${(0.42 * alpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -(halfW + 1));
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfW + 1);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 240, 200, ${(0.93 * alpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -halfW);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.globalCompositeOperation = 'lighter';
  const coreR = Math.max(2.2, radius * 0.2);
  ctx.fillStyle = `rgba(255, 255, 248, ${(0.98 * alpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Two-layer beam: feathered crimson backing + incandescent orange-gold sheath and white core. */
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
  const flutter = 1 + 0.05 * Math.sin(timeSec * 48 + eyeIdx * 2.1);
  const w = widthScale * flutter;

  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(angle);

  // Feathered crimson backing so the beam stays legible on white wallpapers.
  ctx.globalCompositeOperation = 'source-over';
  const backHalf = 18 * w;
  const backGrad = ctx.createLinearGradient(0, -backHalf, 0, backHalf);
  backGrad.addColorStop(0, 'rgba(92, 6, 10, 0)');
  backGrad.addColorStop(0.26, `rgba(148, 12, 16, ${(0.28 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.42, `rgba(222, 28, 18, ${(0.66 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.5, `rgba(255, 62, 24, ${(0.86 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.58, `rgba(222, 28, 18, ${(0.66 * alpha).toFixed(3)})`);
  backGrad.addColorStop(0.74, `rgba(148, 12, 16, ${(0.28 * alpha).toFixed(3)})`);
  backGrad.addColorStop(1, 'rgba(92, 6, 10, 0)');
  fillTaperedBeam(ctx, curLen, backHalf * 0.72, backHalf * 1.08, backGrad);

  // Molten core sheath + razor white-hot needle.
  ctx.globalCompositeOperation = 'lighter';
  const goldHalf = 4.8 * w;
  const goldGrad = ctx.createLinearGradient(0, -goldHalf, 0, goldHalf);
  goldGrad.addColorStop(0, 'rgba(255, 120, 42, 0)');
  goldGrad.addColorStop(0.3, `rgba(255, 196, 86, ${(0.74 * alpha).toFixed(3)})`);
  goldGrad.addColorStop(0.5, `rgba(255, 252, 220, ${(0.98 * alpha).toFixed(3)})`);
  goldGrad.addColorStop(0.7, `rgba(255, 196, 86, ${(0.74 * alpha).toFixed(3)})`);
  goldGrad.addColorStop(1, 'rgba(255, 120, 42, 0)');
  fillTaperedBeam(ctx, curLen, goldHalf * 0.8, goldHalf * 1.06, goldGrad);

  fillTaperedBeam(
    ctx,
    curLen,
    Math.max(0.9, 1.25 * w),
    Math.max(1.1, 1.75 * w),
    `rgba(255, 255, 245, ${(0.98 * alpha).toFixed(3)})`,
  );
  ctx.restore();
}

/** Soft soot spot and cooling molten core at the impact point (no crack webs or glares). */
function drawScorchSpot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  heat: number,
  charAlpha: number,
  timeSec: number,
): void {
  if (charAlpha <= 0.005 && heat <= 0.005) return;
  ctx.save();
  ctx.translate(x, y);

  ctx.globalCompositeOperation = 'source-over';
  const sootR = radius * 2.05;
  const soot = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, sootR);
  soot.addColorStop(0, `rgba(24, 6, 4, ${(0.68 * charAlpha).toFixed(3)})`);
  soot.addColorStop(0.32, `rgba(54, 12, 8, ${(0.46 * charAlpha).toFixed(3)})`);
  soot.addColorStop(0.62, `rgba(68, 16, 10, ${(0.2 * charAlpha).toFixed(3)})`);
  soot.addColorStop(1, 'rgba(20, 6, 4, 0)');
  ctx.fillStyle = soot;
  ctx.beginPath();
  ctx.arc(0, 0, sootR, 0, Math.PI * 2);
  ctx.fill();

  if (heat > 0.01) {
    const pulse = 1 + 0.05 * Math.sin(timeSec * 38);
    const craterR = radius * (0.84 + 0.22 * heat) * pulse;
    ctx.globalCompositeOperation = 'lighter';
    const glowR = craterR * 1.95;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
    glow.addColorStop(0, `rgba(255, 255, 244, ${(0.96 * heat).toFixed(3)})`);
    glow.addColorStop(0.18, `rgba(255, 210, 104, ${(0.8 * heat).toFixed(3)})`);
    glow.addColorStop(0.42, `rgba(255, 68, 22, ${(0.46 * heat).toFixed(3)})`);
    glow.addColorStop(0.75, `rgba(215, 28, 12, ${(0.16 * heat).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(180, 12, 8, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();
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
  const cooldownMs = 140;
  const totalMs = lifeMs + cooldownMs;
  const charge = clamp(payload.charge, 0, 1);
  const power = 0.78 + 0.48 * charge;

  const [eye0, eye1] = computeEyeStarts(payload);
  const eyes: [Point, Point] = [eye0, eye1];
  const hitX = clamp(payload.target.x, 0, width);
  const hitY = clamp(payload.target.y, 0, height);
  const hit: Point = { x: hitX, y: hitY };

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

  const sparks: Spark[] = [];
  const sparkColors = ['#fffdf0', '#ffd87a', '#ff8c34', '#ff3e1a'];
  const emitSparks = (count: number, speedScale = 1): void => {
    for (let i = 0; i < count; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(160, 520) * power * speedScale;
      sparks.push({
        x: hitX + rand(-4, 4),
        y: hitY + rand(-4, 4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(30, 110),
        size: rand(1.3, 2.7) * (0.88 + charge * 0.25),
        life: rand(0.28, 0.52),
        age: 0,
        color: sparkColors[Math.floor(Math.random() * sparkColors.length)],
        streak: rand(0.04, 0.07),
        gravity: rand(380, 640),
      });
    }
  };

  // Small opening spray; no continuous ember fountain.
  emitSparks(10 + Math.round(4 * charge), 1);
  let nextSparkBurstAt = 0.14;

  let disposed = false;
  let rafId = 0;
  let startTs = 0;
  let lastTs = 0;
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
    canvas.width = 0;
    canvas.height = 0;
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
    const pinchStartSec = lifeSec * 0.84;
    const beamOffSec = lifeSec;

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
        heat = smoothstep(0.03, 0.13, elapsedSec) * (0.9 + 0.08 * Math.sin(elapsedSec * 40));
        charAlpha = smoothstep(0.03, 0.16, elapsedSec);
      } else {
        const cool = clamp((elapsedMs - beamOffSec * 1000) / Math.max(100, totalMs - beamOffSec * 1000), 0, 1);
        heat = Math.max(0, Math.pow(1 - cool, 1.6) * 0.84);
        charAlpha = Math.max(0, 1 - Math.pow(cool, 1.25));
      }
    }

    if (hitActive && elapsedSec < pinchStartSec && elapsedSec >= nextSparkBurstAt) {
      nextSparkBurstAt = elapsedSec + 0.15;
      emitSparks(4, 0.86);
    }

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

    ctx.clearRect(0, 0, width, height);

    // 1) Soft scorch spot under the beams.
    const craterRadius = (34 + 16 * charge) * power;
    drawScorchSpot(ctx, hitX, hitY, craterRadius, heat, charAlpha, elapsedSec);

    // 2) Single soft impact ring on hit.
    if (hitActive && elapsedSec < 0.5) {
      const p = clamp((elapsedSec - 0.03) / 0.46, 0, 1);
      const eased = 1 - Math.pow(1 - p, 2.4);
      const r = 18 + (94 * power - 18) * eased;
      const band = 9 * (1 + p * 0.6);
      const a = Math.pow(1 - p, 1.5);
      const rGrad = ctx.createRadialGradient(hitX, hitY, Math.max(0, r - band), hitX, hitY, r + band);
      rGrad.addColorStop(0, 'rgba(255, 86, 26, 0)');
      rGrad.addColorStop(0.42, `rgba(255, 120, 40, ${(0.22 * a).toFixed(3)})`);
      rGrad.addColorStop(0.58, `rgba(255, 224, 152, ${(0.4 * a).toFixed(3)})`);
      rGrad.addColorStop(0.74, `rgba(218, 42, 18, ${(0.2 * a).toFixed(3)})`);
      rGrad.addColorStop(1, 'rgba(180, 20, 14, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.arc(hitX, hitY, r + band, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3) Twin beams.
    if (beamAlpha > 0.01 && beamWidthScale > 0.01) {
      drawBeamShaft(ctx, eyes[0], hit, reach, beamWidthScale * 0.94, beamAlpha, elapsedSec, 0);
      drawBeamShaft(ctx, eyes[1], hit, reach, beamWidthScale * 1.04, beamAlpha, elapsedSec, 1);
    }

    // 4) Compact eye flares.
    if (beamAlpha > 0.01) {
      const flarePulse = 0.94 + 0.08 * Math.sin(elapsedSec * 42);
      const igniteBoost = elapsedSec < 0.08 ? 1.25 - (elapsedSec / 0.08) * 0.25 : 1;
      for (let i = 0; i < 2; i += 1) {
        const eye = eyes[i];
        const flareR = (20 + 8 * charge) * power * flarePulse * igniteBoost;
        drawStarburst(ctx, eye.x, eye.y, flareR, beamAlpha, elapsedSec * (i === 0 ? 1.6 : -1.4) + i * 0.5, 4);
      }
    }

    // 5) Small convergence flare at the aim point while the beam is live.
    if (hitActive && beamAlpha > 0.04) {
      const hitStarR = (24 + 12 * charge) * power * (0.92 + 0.1 * Math.sin(elapsedSec * 52));
      drawStarburst(ctx, hitX, hitY, hitStarR, beamAlpha * 0.95, -elapsedSec * 2, 6);
    }

    // 6) Light spark spray.
    if (sparks.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const s of sparks) {
        const p = s.age / s.life;
        const a = Math.pow(1 - p, 1.2);
        const tx = s.x - s.vx * s.streak;
        const ty = s.y - s.vy * s.streak;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.42 * a;
        ctx.strokeStyle = '#7a1008';
        ctx.lineWidth = s.size + 1.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.96 * a;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size * (1 - p * 0.3);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    if (elapsedMs < totalMs || sparks.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  rafId = requestAnimationFrame(tick);
}
