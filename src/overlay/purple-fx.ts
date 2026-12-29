/**
 * High-DPI 60fps Canvas engine for Gojo Satoru's Hollow Purple (虚式「茈」).
 *
 * Exports:
 * - `updatePurpleAimCanvas` / `clearPurpleAimCanvas`: live orbiting Cursed Blue (苍) & Red (赫)
 *   orbs that spiral inward with the incantation and fuse into a violet singularity at charge = 1.
 * - `runPurpleCanvas`: 3-act annihilation blast (compression -> colossal Hollow Purple sphere +
 *   void wake + shards -> implosion collapse & drifting embers).
 */

import type { EffectsAimPayload, EffectsExecutePayload } from '../preload/effects';

interface Point {
  x: number;
  y: number;
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  life: number;
  maxLife: number;
  tint: string;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface Bolt {
  pts: Point[];
  life: number;
  maxLife: number;
  width: number;
  color: 'blue' | 'red' | 'purple';
}

interface AimRuntime {
  layer: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  payload: EffectsAimPayload;
  rafId: number;
  startedAt: number;
  lastTs: number;
  nextBoltAt: number;
  bolts: Bolt[];
  angle: number;
  dpr: number;
  width: number;
  height: number;
}

let aimRuntime: AimRuntime | null = null;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function directionFromPoints(origin: Point, target: Point, facing: 'left' | 'right'): Point {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 1) {
    return { x: facing === 'left' ? -1 : 1, y: 0 };
  }
  return { x: dx / len, y: dy / len };
}

function rayExitDistance(origin: Point, dir: Point, width: number, height: number): number {
  let d = Infinity;
  if (dir.x > 1e-6) d = Math.min(d, (width - origin.x) / dir.x);
  else if (dir.x < -1e-6) d = Math.min(d, -origin.x / dir.x);
  if (dir.y > 1e-6) d = Math.min(d, (height - origin.y) / dir.y);
  else if (dir.y < -1e-6) d = Math.min(d, -origin.y / dir.y);
  return Math.max(0, Number.isFinite(d) ? d : Math.max(width, height));
}

function resizeCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): number {
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  const pw = Math.max(1, Math.round(width * dpr));
  const ph = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return dpr;
}

function buildFractalBolt(ax: number, ay: number, bx: number, by: number, depth: number, spread: number): Point[] {
  let pts: Point[] = [
    { x: ax, y: ay },
    { x: bx, y: by },
  ];
  let disp = spread;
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
      const offset = (Math.random() * 2 - 1) * disp;
      next.push({
        x: (p0.x + p1.x) * 0.5 + nx * offset,
        y: (p0.y + p1.y) * 0.5 + ny * offset,
      });
      next.push(p1);
    }
    pts = next;
    disp *= 0.55;
  }
  return pts;
}

function strokeBolt(ctx: CanvasRenderingContext2D, bolt: Bolt, alphaScale: number): void {
  if (bolt.pts.length < 2) return;
  const lifeFrac = clamp(1 - bolt.life / bolt.maxLife, 0, 1);
  const alpha = lifeFrac * alphaScale;
  if (alpha <= 0.02) return;

  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(bolt.pts[0].x, bolt.pts[0].y);
    for (let i = 1; i < bolt.pts.length; i += 1) {
      ctx.lineTo(bolt.pts[i].x, bolt.pts[i].y);
    }
  };

  const palette =
    bolt.color === 'blue'
      ? { dark: 'rgba(10, 26, 86, ', mid: 'rgba(41, 168, 255, ', core: 'rgba(224, 247, 255, ' }
      : bolt.color === 'red'
        ? { dark: 'rgba(72, 6, 28, ', mid: 'rgba(255, 51, 88, ', core: 'rgba(255, 228, 236, ' }
        : { dark: 'rgba(28, 6, 62, ', mid: 'rgba(192, 132, 252, ', core: 'rgba(253, 244, 255, ' };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Dark outer contrast halo keeps bolts vivid on pure white desktops.
  ctx.strokeStyle = `${palette.dark}${(alpha * 0.72).toFixed(3)})`;
  ctx.lineWidth = bolt.width * 3.4;
  trace();
  ctx.stroke();

  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `${palette.mid}${(alpha * 0.96).toFixed(3)})`;
  ctx.lineWidth = bolt.width * 1.9;
  trace();
  ctx.stroke();

  ctx.strokeStyle = `${palette.core}${alpha.toFixed(3)})`;
  ctx.lineWidth = Math.max(0.9, bolt.width * 0.78);
  trace();
  ctx.stroke();

  ctx.restore();
}

/** Draw a Cursed Blue (苍) or Cursed Red (赫) orb with dark rim for light/dark contrast. */
function drawCursedOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  kind: 'blue' | 'red',
  time: number,
  alpha: number,
): void {
  if (alpha <= 0.01 || radius <= 0.5) return;
  const isBlue = kind === 'blue';

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);

  // Outer dark rim halo (visible on bright white desktops).
  const outer = ctx.createRadialGradient(x, y, radius * 0.35, x, y, radius * 2.15);
  if (isBlue) {
    outer.addColorStop(0, 'rgba(15, 23, 82, 0.72)');
    outer.addColorStop(0.52, 'rgba(29, 78, 216, 0.48)');
    outer.addColorStop(1, 'rgba(29, 78, 216, 0)');
  } else {
    outer.addColorStop(0, 'rgba(76, 5, 25, 0.72)');
    outer.addColorStop(0.52, 'rgba(190, 18, 60, 0.48)');
    outer.addColorStop(1, 'rgba(190, 18, 60, 0)');
  }
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.15, 0, Math.PI * 2);
  ctx.fill();

  // Saturated main energy sphere.
  const body = ctx.createRadialGradient(
    x - radius * 0.16,
    y - radius * 0.16,
    radius * 0.08,
    x,
    y,
    radius * 1.12,
  );
  if (isBlue) {
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.28, '#bae6fd');
    body.addColorStop(0.6, '#29a8ff');
    body.addColorStop(0.86, '#1d4ed8');
    body.addColorStop(1, 'rgba(15, 23, 68, 0.92)');
  } else {
    body.addColorStop(0, '#fff5f7');
    body.addColorStop(0.28, '#fecdd3');
    body.addColorStop(0.6, '#ff3358');
    body.addColorStop(0.86, '#be123c');
    body.addColorStop(1, 'rgba(62, 6, 22, 0.92)');
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Swirling crescent plasma rings inside/around orb.
  ctx.translate(x, y);
  for (let i = 0; i < 2; i += 1) {
    const dir = isBlue ? 1 : -1;
    const rot = time * (isBlue ? 4.8 : 5.4) * dir + i * Math.PI;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = isBlue ? 'rgba(224, 247, 255, 0.85)' : 'rgba(255, 228, 236, 0.85)';
    ctx.lineWidth = Math.max(1.2, radius * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.24, radius * 0.56, i * 0.5, 0.25, Math.PI * 1.2);
    ctx.stroke();
    ctx.restore();
  }

  // White-hot singularity speck.
  ctx.globalCompositeOperation = 'lighter';
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.62);
  core.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  core.addColorStop(0.55, isBlue ? 'rgba(125, 211, 252, 0.55)' : 'rgba(253, 164, 175, 0.55)');
  core.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw the Hollow Purple sphere: dark obsidian event horizon rim + turbulent violet/magenta
 * plasma swirls + incandescent lavender-white singularity core.
 */
function drawHollowPurpleSphere(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
  alpha: number,
  intensity = 1,
): void {
  if (alpha <= 0.01 || radius <= 0.5) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);

  // Outer dark-violet void horizon (ensures jaw-dropping contrast on bright white wallpapers).
  const voidAura = ctx.createRadialGradient(x, y, radius * 0.65, x, y, radius * 1.72);
  voidAura.addColorStop(0, 'rgba(18, 4, 38, 0.86)');
  voidAura.addColorStop(0.45, 'rgba(76, 12, 132, 0.62)');
  voidAura.addColorStop(0.75, 'rgba(147, 51, 234, 0.28)');
  voidAura.addColorStop(1, 'rgba(88, 28, 135, 0)');
  ctx.fillStyle = voidAura;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.72, 0, Math.PI * 2);
  ctx.fill();

  // Sharp dark event-horizon disk edge.
  ctx.fillStyle = 'rgba(20, 4, 44, 0.94)';
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.03, 0, Math.PI * 2);
  ctx.fill();

  // Main turbulent Hollow Purple gradient body.
  const body = ctx.createRadialGradient(
    x - radius * 0.08,
    y - radius * 0.08,
    radius * 0.05,
    x,
    y,
    radius * 0.98,
  );
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.18, '#fdf4ff');
  body.addColorStop(0.36, '#f0abfc');
  body.addColorStop(0.58, '#a855f7');
  body.addColorStop(0.8, '#6b21a8');
  body.addColorStop(0.95, '#2e0652');
  body.addColorStop(1, '#140328');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Swirling plasma ribbons clipped inside the sphere.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.97, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  for (let i = 0; i < 6; i += 1) {
    const spin = time * (3.6 + (i % 3) * 1.55) * (i % 2 === 0 ? 1 : -1) + i * 1.05;
    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(255, 255, 255, ${(0.55 * intensity).toFixed(3)})`
        : i % 3 === 1
          ? `rgba(240, 171, 252, ${(0.68 * intensity).toFixed(3)})`
          : `rgba(236, 72, 153, ${(0.52 * intensity).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.5, radius * (0.065 + (i % 3) * 0.025));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.42 + (i % 4) * 0.14), 0.15, Math.PI * (0.85 + (i % 2) * 0.45));
    ctx.stroke();
    ctx.restore();
  }
  // Subtle crimson-blue interference flecks inside the singularity.
  ctx.globalCompositeOperation = 'lighter';
  const bluePatch = ctx.createRadialGradient(
    Math.cos(time * 5.2) * radius * 0.34,
    Math.sin(time * 5.2) * radius * 0.28,
    0,
    Math.cos(time * 5.2) * radius * 0.34,
    Math.sin(time * 5.2) * radius * 0.28,
    radius * 0.56,
  );
  bluePatch.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
  bluePatch.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = bluePatch;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  const redPatch = ctx.createRadialGradient(
    -Math.cos(time * 4.7) * radius * 0.36,
    -Math.sin(time * 4.7) * radius * 0.26,
    0,
    -Math.cos(time * 4.7) * radius * 0.36,
    -Math.sin(time * 4.7) * radius * 0.26,
    radius * 0.56,
  );
  redPatch.addColorStop(0, 'rgba(251, 113, 133, 0.42)');
  redPatch.addColorStop(1, 'rgba(251, 113, 133, 0)');
  ctx.fillStyle = redPatch;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer oblique swirling violet-magenta rim rings.
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 2; i += 1) {
    const rot = time * (i === 0 ? 4.4 : -3.8) + i * 1.1;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = 'rgba(24, 6, 52, 0.62)';
    ctx.lineWidth = Math.max(2.6, radius * 0.085);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.24, radius * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = i === 0 ? 'rgba(240, 171, 252, 0.92)' : 'rgba(192, 132, 252, 0.85)';
    ctx.lineWidth = Math.max(1.4, radius * 0.042);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.24, radius * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Incandescent white-lavender center flare.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const core = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.64);
  core.addColorStop(0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.32, 'rgba(253, 244, 255, 0.92)');
  core.addColorStop(0.66, 'rgba(216, 180, 254, 0.42)');
  core.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.64, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function renderAimFrame(rt: AimRuntime, now: number): void {
  const dt = rt.lastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (now - rt.lastTs) / 1000));
  rt.lastTs = now;
  const t = (now - rt.startedAt) / 1000;
  const { payload, ctx } = rt;
  const { width, height, origin, target } = payload;
  const unit = clamp(payload.unit, 0.55, 1.4);
  const charge = clamp(payload.charge, 0, 1);
  const ready = charge >= 0.999;

  if (rt.width !== width || rt.height !== height) {
    rt.width = width;
    rt.height = height;
    rt.dpr = resizeCanvas(rt.canvas, ctx, width, height);
  } else {
    ctx.setTransform(rt.dpr, 0, 0, rt.dpr, 0, 0);
  }
  ctx.clearRect(0, 0, width, height);

  const dir = directionFromPoints(origin, target, payload.facing);
  const px = -dir.y;
  const py = dir.x;
  // Focal point floats cleanly in front of the pig toward the aim vector.
  const focal: Point = {
    x: origin.x + dir.x * 104 * unit,
    y: origin.y + dir.y * 54 * unit - 8 * unit,
  };

  // Faint aim guide while chanting; crisp glowing violet lock beam & reticle when READY!
  const aimDist = Math.hypot(target.x - focal.x, target.y - focal.y);
  if (aimDist > 20 * unit) {
    ctx.save();
    if (ready) {
      // Dark underlay so aim ray reads razor-sharp on bright white desktops.
      ctx.strokeStyle = 'rgba(20, 4, 44, 0.56)';
      ctx.lineWidth = 7.5 * unit;
      ctx.setLineDash([12 * unit, 9 * unit]);
      ctx.lineDashOffset = -t * 140;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(focal.x + dir.x * 26 * unit, focal.y + dir.y * 26 * unit);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(216, 180, 254, 0.95)';
      ctx.lineWidth = 3.2 * unit;
      ctx.beginPath();
      ctx.moveTo(focal.x + dir.x * 26 * unit, focal.y + dir.y * 26 * unit);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(20, 8, 42, 0.3)';
      ctx.lineWidth = 4.2 * unit;
      ctx.setLineDash([7 * unit, 10 * unit]);
      ctx.lineDashOffset = -t * 48;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(focal.x + dir.x * 20 * unit, focal.y + dir.y * 20 * unit);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(192, 132, 252, ${(0.35 + 0.45 * charge).toFixed(3)})`;
      ctx.lineWidth = 1.9 * unit;
      ctx.beginPath();
      ctx.moveTo(focal.x + dir.x * 20 * unit, focal.y + dir.y * 20 * unit);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Reticle ring at target.
    const ringR = ready ? (24 + Math.sin(t * 14) * 2.5) * unit : (22 - 5 * charge) * unit;
    ctx.strokeStyle = ready ? 'rgba(24, 4, 48, 0.72)' : 'rgba(20, 8, 42, 0.42)';
    ctx.lineWidth = (ready ? 5.6 : 4) * unit;
    ctx.beginPath();
    ctx.arc(target.x, target.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ready ? '#f0abfc' : 'rgba(192, 132, 252, 0.85)';
    ctx.lineWidth = (ready ? 2.8 : 2) * unit;
    ctx.beginPath();
    ctx.arc(target.x, target.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    if (ready) {
      // Crosshair diamond ticks locking the Hollow Purple target.
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + t * 1.4;
        ctx.strokeStyle = '#fdf4ff';
        ctx.lineWidth = 2.2 * unit;
        ctx.beginPath();
        ctx.moveTo(target.x + Math.cos(a) * (ringR - 6 * unit), target.y + Math.sin(a) * (ringR - 6 * unit));
        ctx.lineTo(target.x + Math.cos(a) * (ringR + 9 * unit), target.y + Math.sin(a) * (ringR + 9 * unit));
        ctx.stroke();
      }
    }

    ctx.fillStyle = ready ? '#ffffff' : '#f5d0fe';
    ctx.beginPath();
    ctx.arc(target.x, target.y, (ready ? 4.2 : 2.8) * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Angular velocity accelerates wildly as Blue & Red spiral inward.
  const omega = ready ? 0 : 1.15 + Math.pow(charge, 1.8) * 14.5;
  rt.angle += omega * dt;

  // Compute orb separation & opacity across the 5 incantation beats.
  const maxSep = 54 * unit;
  let sep = maxSep;
  let blueAlpha = smoothstep(0, 0.08, charge);
  let redAlpha = smoothstep(0.22, 0.34, charge);
  let blueR = (14 + 10 * smoothstep(0, 0.25, charge)) * unit;
  let redR = (12 + 12 * smoothstep(0.25, 0.45, charge)) * unit;

  if (charge < 0.5) {
    // 0..0.25 (九纲) -> 0.25..0.5 (偏光): orbs hold boldly apart on opposite sides.
    sep = maxSep;
  } else if (charge < 0.75) {
    // 0.5..0.75 (乌与声明): spiraling closer rapidly.
    const k = smoothstep(0.5, 0.75, charge);
    sep = maxSep * (1 - 0.46 * k);
    blueR *= 1 + 0.1 * k;
    redR *= 1 + 0.1 * k;
  } else if (!ready) {
    // 0.75..0.99 (表里之间): violent collision approach.
    const k = smoothstep(0.75, 0.99, charge);
    sep = maxSep * 0.54 * (1 - 0.92 * k);
    blueR *= 1.1 + 0.14 * k;
    redR *= 1.1 + 0.14 * k;
  } else {
    sep = 0;
    blueAlpha = 0;
    redAlpha = 0;
  }

  // Orbit plane slightly tilted perpendicular to aim axis.
  const cosA = Math.cos(rt.angle);
  const sinA = Math.sin(rt.angle);
  const orbitOffsetX = px * cosA * sep + dir.x * sinA * sep * 0.42;
  const orbitOffsetY = py * cosA * sep + dir.y * sinA * sep * 0.42;
  const bluePos: Point = { x: focal.x - orbitOffsetX, y: focal.y - orbitOffsetY };
  const redPos: Point = { x: focal.x + orbitOffsetX, y: focal.y + orbitOffsetY };

  // Faint swirl ring connecting Blue & Red once both manifest.
  if (!ready && charge >= 0.25) {
    ctx.save();
    const ringAlpha = smoothstep(0.25, 0.55, charge) * 0.55;
    ctx.strokeStyle = `rgba(168, 85, 247, ${ringAlpha.toFixed(3)})`;
    ctx.lineWidth = (1.6 + 1.8 * charge) * unit;
    ctx.beginPath();
    ctx.arc(focal.x, focal.y, Math.max(12 * unit, sep), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Crackling energy bolts bridging Blue & Red or radiating off fused Purple singularity.
  if (now >= rt.nextBoltAt) {
    rt.nextBoltAt = now + (ready ? 40 : charge > 0.72 ? 44 : 78);
    if (ready) {
      const count = 2;
      for (let i = 0; i < count; i += 1) {
        const a = rand(0, Math.PI * 2);
        const r0 = 20 * unit;
        const r1 = (50 + rand(0, 32)) * unit;
        rt.bolts.push({
          pts: buildFractalBolt(
            focal.x + Math.cos(a) * r0,
            focal.y + Math.sin(a) * r0,
            focal.x + Math.cos(a + rand(-0.45, 0.45)) * r1,
            focal.y + Math.sin(a + rand(-0.45, 0.45)) * r1,
            3,
            12 * unit,
          ),
          life: 0,
          maxLife: rand(0.14, 0.24),
          width: rand(1.6, 2.6) * unit,
          color: 'purple',
        });
      }
    } else if (charge >= 0.45) {
      const bridgeColor: 'blue' | 'red' | 'purple' =
        charge > 0.78 ? 'purple' : Math.random() < 0.5 ? 'blue' : 'red';
      rt.bolts.push({
        pts: buildFractalBolt(bluePos.x, bluePos.y, redPos.x, redPos.y, 3, (12 + 9 * charge) * unit),
        life: 0,
        maxLife: rand(0.12, 0.2),
        width: (1.6 + 1.3 * charge) * unit,
        color: bridgeColor,
      });
    } else if (charge > 0.05) {
      const src = charge >= 0.25 && Math.random() < 0.5 ? redPos : bluePos;
      const a = rand(0, Math.PI * 2);
      const r = rand(18, 34) * unit;
      rt.bolts.push({
        pts: buildFractalBolt(src.x, src.y, src.x + Math.cos(a) * r, src.y + Math.sin(a) * r, 2, 7 * unit),
        life: 0,
        maxLife: 0.12,
        width: 1.0 * unit,
        color: src === redPos ? 'red' : 'blue',
      });
    }
  }

  for (let i = rt.bolts.length - 1; i >= 0; i -= 1) {
    const b = rt.bolts[i];
    b.life += dt;
    if (b.life >= b.maxLife) rt.bolts.splice(i, 1);
    else strokeBolt(ctx, b, 0.92);
  }

  if (ready) {
    const pulse = 1 + Math.sin(t * 22) * 0.08;
    const tremX = Math.sin(t * 78) * 1.6 * unit;
    const tremY = Math.cos(t * 92) * 1.6 * unit;
    drawHollowPurpleSphere(ctx, focal.x + tremX, focal.y + tremY, 34 * unit * pulse, t, 1, 1.15);
  } else {
    // Draw orbiting Blue (苍) & Red (赫) with simple depth sorting based on sinA.
    if (sinA >= 0) {
      drawCursedOrb(ctx, bluePos.x, bluePos.y, blueR, 'blue', t, blueAlpha);
      drawCursedOrb(ctx, redPos.x, redPos.y, redR, 'red', t, redAlpha);
    } else {
      drawCursedOrb(ctx, redPos.x, redPos.y, redR, 'red', t, redAlpha);
      drawCursedOrb(ctx, bluePos.x, bluePos.y, blueR, 'blue', t, blueAlpha);
    }
    // Emerging purple fusion core right before 100%.
    if (charge > 0.72) {
      const fAlpha = smoothstep(0.72, 0.99, charge) * 0.9;
      const fRad = (10 + 18 * smoothstep(0.72, 0.99, charge)) * unit;
      drawHollowPurpleSphere(ctx, focal.x, focal.y, fRad, t * 1.6, fAlpha, 0.85);
    }
  }
}

function tickAim(now: number): void {
  if (!aimRuntime) return;
  renderAimFrame(aimRuntime, now);
  if (aimRuntime) aimRuntime.rafId = requestAnimationFrame(tickAim);
}

/** Create/update the live Cursed Blue & Red incantation canvas overlay. */
export function updatePurpleAimCanvas(aimLayer: HTMLElement, payload: EffectsAimPayload): void {
  if (!aimRuntime || aimRuntime.layer !== aimLayer) {
    clearPurpleAimCanvas();
    const canvas = document.createElement('canvas');
    canvas.className = 'lp-purple-aim-canvas';
    aimLayer.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }
    const dpr = resizeCanvas(canvas, ctx, payload.width, payload.height);
    aimRuntime = {
      layer: aimLayer,
      canvas,
      ctx,
      payload,
      rafId: 0,
      startedAt: performance.now(),
      lastTs: 0,
      nextBoltAt: 0,
      bolts: [],
      angle: 0,
      dpr,
      width: payload.width,
      height: payload.height,
    };
    aimRuntime.rafId = requestAnimationFrame(tickAim);
  } else {
    aimRuntime.payload = payload;
  }
}

/** Remove the live Hollow Purple incantation canvas and stop its rAF loop. */
export function clearPurpleAimCanvas(): void {
  if (!aimRuntime) return;
  if (aimRuntime.rafId !== 0) cancelAnimationFrame(aimRuntime.rafId);
  aimRuntime.bolts.length = 0;
  aimRuntime.canvas.remove();
  aimRuntime = null;
}

/** Execute the full 3-act Hollow Purple annihilation blast on a high-DPI canvas. */
export function runPurpleCanvas(
  stage: HTMLElement,
  payload: EffectsExecutePayload,
  registerCleanup: (fn: () => void) => void,
): void {
  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-purple';
  const canvas = document.createElement('canvas');
  canvas.className = 'lp-purple-canvas';
  layer.appendChild(canvas);
  stage.appendChild(layer);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    layer.remove();
    return;
  }

  const width = Math.max(1, payload.width);
  const height = Math.max(1, payload.height);
  const dpr = resizeCanvas(canvas, ctx, width, height);
  const unit = clamp(payload.unit, 0.55, 1.4);
  const durationSec = clamp(payload.durationMs / 1000, 1.4, 4.4);
  const dir = directionFromPoints(payload.origin, payload.target, payload.facing);
  const angleRad = Math.atan2(dir.y, dir.x);
  const px = -dir.y;
  const py = dir.x;

  const launch: Point = {
    x: payload.origin.x + dir.x * 84 * unit,
    y: payload.origin.y + dir.y * 50 * unit - 6 * unit,
  };
  const baseRadius = clamp(102 * unit, 68, 146);
  const exitDist = rayExitDistance(launch, dir, width, height) + baseRadius * 2.4;

  const shards: Shard[] = [];
  const embers: Ember[] = [];
  const bolts: Bolt[] = [];

  let nextBoltAt = 0;
  let nextDebrisAt = 0;
  let rafId = 0;
  let disposed = false;
  const startedAt = performance.now();
  let lastTs = 0;

  const spawnDebris = (cx: number, cy: number, radius: number, burst = false): void => {
    const count = burst ? 18 : 3;
    for (let i = 0; i < count; i += 1) {
      const side = Math.random() < 0.5 ? 1 : -1;
      const spread = (Math.random() - 0.5) * radius * 1.45;
      const sx = cx + px * spread + dir.x * rand(-24, 58) * unit;
      const sy = cy + py * spread + dir.y * rand(-24, 58) * unit;
      const outSpeed = burst ? rand(220, 620) * unit : rand(100, 360) * unit;
      const fwdSpeed = burst ? rand(80, 560) * unit : rand(-110, 180) * unit;
      shards.push({
        x: sx,
        y: sy,
        vx: px * side * outSpeed + dir.x * fwdSpeed,
        vy: py * side * outSpeed + dir.y * fwdSpeed,
        size: rand(burst ? 8 : 5, burst ? 20 : 14) * unit,
        rot: rand(0, Math.PI * 2),
        vRot: rand(-8, 8),
        life: 0,
        maxLife: rand(0.42, 0.95),
        tint: Math.random() < 0.45 ? '#e879f9' : Math.random() < 0.5 ? '#c084fc' : '#f43f5e',
      });
    }
    const emberCount = burst ? 26 : 5;
    for (let i = 0; i < emberCount; i += 1) {
      const a = rand(0, Math.PI * 2);
      const r = rand(0, radius * 1.15);
      const sp = rand(40, burst ? 360 : 180) * unit;
      embers.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        vx: Math.cos(a) * sp + dir.x * rand(-90, 90) * unit,
        vy: Math.sin(a) * sp - rand(20, 90) * unit,
        size: rand(2.2, 6.2) * unit,
        life: 0,
        maxLife: rand(0.45, 1.15),
        color:
          Math.random() < 0.35
            ? '#fdf4ff'
            : Math.random() < 0.5
              ? '#c084fc'
              : Math.random() < 0.65
                ? '#f472b6'
                : '#38bdf8',
      });
    }
  };

  let ignitionBurstDone = false;

  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    if (rafId !== 0) cancelAnimationFrame(rafId);
    rafId = 0;
    shards.length = 0;
    embers.length = 0;
    bolts.length = 0;
    canvas.remove();
    layer.remove();
  };
  registerCleanup(cleanup);

  const tick = (now: number): void => {
    if (disposed) return;
    const elapsed = Math.max(0, (now - startedAt) / 1000);
    const dt = lastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const p = elapsed / durationSec;
    if (p >= 1) {
      cleanup();
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const act1End = 0.1;
    const act2End = 0.78;

    // Subtle dark-violet edge atmospheric pulse during ignition & peak travel (never whites out screen).
    const vigAlpha =
      p < act1End
        ? smoothstep(0, act1End, p) * 0.28
        : p < act2End
          ? 0.28 * (1 - 0.3 * ((p - act1End) / (act2End - act1End)))
          : 0.2 * (1 - (p - act2End) / (1 - act2End));
    if (vigAlpha > 0.01) {
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.22,
        width * 0.5,
        height * 0.5,
        Math.hypot(width, height) * 0.62,
      );
      vig.addColorStop(0, 'rgba(30, 8, 56, 0)');
      vig.addColorStop(1, `rgba(28, 6, 56, ${vigAlpha.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    if (p < act1End) {
      // ACT 1: Spatial compression & gravity pinch right at launch.
      const k = p / act1End;
      const pinchR = baseRadius * (0.95 - 0.62 * Math.sin(k * Math.PI * 0.5)) * (1 + 0.16 * Math.pow(k, 3));
      const ringR = baseRadius * (1.85 - 1.25 * k);

      ctx.save();
      ctx.strokeStyle = `rgba(24, 6, 52, ${(0.72 * k).toFixed(3)})`;
      ctx.lineWidth = (10 - 4 * k) * unit;
      ctx.beginPath();
      ctx.arc(launch.x, launch.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(240, 171, 252, ${(0.95 * k).toFixed(3)})`;
      ctx.lineWidth = (3.4 + 2 * k) * unit;
      ctx.beginPath();
      ctx.arc(launch.x, launch.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawHollowPurpleSphere(ctx, launch.x, launch.y, pinchR, elapsed * 2.2, 1, 1.35);

      if (elapsed >= nextBoltAt) {
        nextBoltAt = elapsed + 0.032;
        const a = rand(0, Math.PI * 2);
        bolts.push({
          pts: buildFractalBolt(
            launch.x + Math.cos(a) * ringR * 1.15,
            launch.y + Math.sin(a) * ringR * 1.15,
            launch.x + Math.cos(a) * pinchR * 0.65,
            launch.y + Math.sin(a) * pinchR * 0.65,
            3,
            14 * unit,
          ),
          life: 0,
          maxLife: 0.1,
          width: 1.8 * unit,
          color: 'purple',
        });
      }
    } else {
      // ACT 2 & 3: Blazing Hollow Purple annihilation sphere & collapsing void wake.
      if (!ignitionBurstDone) {
        ignitionBurstDone = true;
        spawnDebris(launch.x, launch.y, baseRadius * 0.9, true);
      }

      const travelT = clamp((p - act1End) / (act2End - act1End), 0, 1);
      // Punchy acceleration out of launch, cruising powerfully across the display.
      const easedTravel = 0.08 * travelT + 0.92 * Math.pow(travelT, 1.48);
      const dist = exitDist * easedTravel;
      const sx = launch.x + dir.x * dist;
      const sy = launch.y + dir.y * dist;
      const curRadius = baseRadius * (0.94 + 0.34 * Math.min(1, travelT * 1.6));

      const collapseFrac = p > act2End ? (p - act2End) / (1 - act2End) : 0;
      const wakeWidth = curRadius * 1.72 * (1 - Math.pow(collapseFrac, 1.4));
      const wakeAlpha = 1 - smoothstep(0.1, 1, collapseFrac);

      // Wide spatial distortion wake corridor (feathered capsule — zero hard rectangular cuts).
      if (wakeWidth > 2 && wakeAlpha > 0.01) {
        ctx.save();
        ctx.translate(launch.x, launch.y);
        ctx.rotate(angleRad);

        const capBack = curRadius * 0.65;
        const halfH = wakeWidth * 0.78;
        const innerHalfH = wakeWidth * 0.48;

        // Tapered void corridor polygon (narrow smooth pinch at launch, wide wake into sphere).
        const traceTaper = (hStart: number, hEnd: number): void => {
          ctx.beginPath();
          ctx.moveTo(-capBack * 0.35, 0);
          ctx.quadraticCurveTo(capBack * 0.45, -hStart * 0.9, dist * 0.42, -hEnd * 0.92);
          ctx.lineTo(dist, -hEnd);
          ctx.arc(dist, 0, hEnd, -Math.PI * 0.5, Math.PI * 0.5);
          ctx.lineTo(dist * 0.42, hEnd * 0.92);
          ctx.quadraticCurveTo(capBack * 0.45, hStart * 0.9, -capBack * 0.35, 0);
          ctx.closePath();
        };

        // Outer dark obsidian void corridor so the beam dominates bright white wallpapers.
        const darkGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
        darkGrad.addColorStop(0, 'rgba(18, 4, 38, 0)');
        darkGrad.addColorStop(0.22, `rgba(20, 4, 44, ${(0.66 * wakeAlpha).toFixed(3)})`);
        darkGrad.addColorStop(0.5, `rgba(59, 7, 100, ${(0.62 * wakeAlpha).toFixed(3)})`);
        darkGrad.addColorStop(0.78, `rgba(20, 4, 44, ${(0.66 * wakeAlpha).toFixed(3)})`);
        darkGrad.addColorStop(1, 'rgba(18, 4, 38, 0)');
        ctx.fillStyle = darkGrad;
        traceTaper(halfH * 0.48, halfH);
        ctx.fill();

        // Luminous royal-violet & crimson-magenta inner energy stream.
        ctx.globalCompositeOperation = 'lighter';
        const beamGrad = ctx.createLinearGradient(0, -innerHalfH, 0, innerHalfH);
        beamGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
        beamGrad.addColorStop(0.26, `rgba(192, 132, 252, ${(0.56 * wakeAlpha).toFixed(3)})`);
        beamGrad.addColorStop(0.5, `rgba(253, 244, 255, ${(0.88 * wakeAlpha).toFixed(3)})`);
        beamGrad.addColorStop(0.74, `rgba(232, 121, 249, ${(0.56 * wakeAlpha).toFixed(3)})`);
        beamGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = beamGrad;
        traceTaper(innerHalfH * 0.42, innerHalfH);
        ctx.fill();

        // Translucent oblique gravity-warp shock rings spaced along the wake.
        const ringSpacing = 175 * unit;
        const maxRings = Math.min(8, Math.floor(dist / ringSpacing) + 1);
        for (let r = 0; r < maxRings; r += 1) {
          const rx = Math.max(24 * unit, dist - r * ringSpacing - (elapsed * 110) % ringSpacing);
          if (rx < 0 || rx > dist) continue;
          const fade = (1 - r / (maxRings + 1)) * wakeAlpha;
          const ry = wakeWidth * (0.64 + 0.14 * Math.sin(elapsed * 10 + r));
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = `rgba(20, 4, 44, ${(0.52 * fade).toFixed(3)})`;
          ctx.lineWidth = 6 * unit;
          ctx.beginPath();
          ctx.ellipse(rx, 0, ry * 0.24, ry, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(240, 171, 252, ${(0.82 * fade).toFixed(3)})`;
          ctx.lineWidth = 2.4 * unit;
          ctx.beginPath();
          ctx.ellipse(rx, 0, ry * 0.24, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }

      // Ignition shockwave rings blooming from launch point.
      for (let i = 0; i < 3; i += 1) {
        const lt = elapsed - durationSec * act1End - i * 0.09;
        if (lt <= 0 || lt >= 0.72) continue;
        const rp = lt / 0.72;
        const ease = 1 - Math.pow(1 - rp, 2.6);
        const rr = (28 + 210 * ease) * unit;
        const ra = (1 - rp) * 0.85;
        ctx.save();
        ctx.translate(launch.x, launch.y);
        ctx.rotate(angleRad);
        ctx.strokeStyle = `rgba(24, 6, 52, ${(ra * 0.58).toFixed(3)})`;
        ctx.lineWidth = (7 - 3.5 * rp) * unit;
        ctx.beginPath();
        ctx.ellipse(0, 0, rr * 0.34, rr, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = i === 1 ? `rgba(56, 189, 248, ${(ra * 0.72).toFixed(3)})` : `rgba(240, 171, 252, ${ra.toFixed(3)})`;
        ctx.lineWidth = (3 - 1.5 * rp) * unit;
        ctx.beginPath();
        ctx.ellipse(0, 0, rr * 0.34, rr, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Spawn crackling tendrils & tumbling space debris along the sphere & wake.
      if (p < act2End) {
        if (elapsed >= nextBoltAt) {
          nextBoltAt = elapsed + 0.036;
          // Rim lightning lashing off the annihilation sphere.
          const a = rand(0, Math.PI * 2);
          bolts.push({
            pts: buildFractalBolt(
              sx + Math.cos(a) * curRadius * 0.85,
              sy + Math.sin(a) * curRadius * 0.85,
              sx + Math.cos(a + rand(-0.6, 0.6)) * curRadius * 1.65,
              sy + Math.sin(a + rand(-0.6, 0.6)) * curRadius * 1.65,
              3,
              18 * unit,
            ),
            life: 0,
            maxLife: rand(0.11, 0.2),
            width: rand(1.8, 3.0) * unit,
            color: 'purple',
          });
          // Longitudinal tendril tearing down the wake.
          if (dist > 80 * unit) {
            const t0 = rand(0.1, 0.85) * dist;
            const t1 = Math.min(dist, t0 + rand(90, 260) * unit);
            const side = (Math.random() - 0.5) * wakeWidth * 0.85;
            bolts.push({
              pts: buildFractalBolt(
                launch.x + dir.x * t0 + px * side,
                launch.y + dir.y * t0 + py * side,
                launch.x + dir.x * t1 + px * side * 0.6,
                launch.y + dir.y * t1 + py * side * 0.6,
                3,
                16 * unit,
              ),
              life: 0,
              maxLife: rand(0.1, 0.17),
              width: rand(1.4, 2.5) * unit,
              color: Math.random() < 0.25 ? 'blue' : Math.random() < 0.2 ? 'red' : 'purple',
            });
          }
        }
        if (elapsed >= nextDebrisAt) {
          nextDebrisAt = elapsed + 0.042;
          if (sx > -curRadius && sx < width + curRadius && sy > -curRadius && sy < height + curRadius) {
            spawnDebris(sx, sy, curRadius * 0.9, false);
          }
        }
      }

      // Draw the colossal Hollow Purple Sphere itself!
      if (p < act2End + 0.04) {
        drawHollowPurpleSphere(ctx, sx, sy, curRadius, elapsed * 1.4, 1 - smoothstep(act2End - 0.04, act2End + 0.04, p), 1.3);
      }

      // Expanding violet implosion halo in Act 3.
      if (collapseFrac > 0) {
        const impX = clamp(payload.target.x, 40, width - 40);
        const impY = clamp(payload.target.y, 40, height - 40);
        const r = (24 + 280 * (1 - Math.pow(1 - collapseFrac, 2.4))) * unit;
        const a = (1 - collapseFrac) * 0.72;
        ctx.save();
        ctx.strokeStyle = `rgba(36, 8, 68, ${(a * 0.6).toFixed(3)})`;
        ctx.lineWidth = (9 * (1 - collapseFrac) + 1) * unit;
        ctx.beginPath();
        ctx.arc(impX, impY, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(216, 180, 254, ${a.toFixed(3)})`;
        ctx.lineWidth = (3.4 * (1 - collapseFrac) + 0.8) * unit;
        ctx.beginPath();
        ctx.arc(impX, impY, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Update & render crackling bolts.
    for (let i = bolts.length - 1; i >= 0; i -= 1) {
      const b = bolts[i];
      b.life += dt;
      if (b.life >= b.maxLife) bolts.splice(i, 1);
      else strokeBolt(ctx, b, 0.96);
    }

    // Update & render tumbling luminescent space-debris shards.
    for (let i = shards.length - 1; i >= 0; i -= 1) {
      const s = shards[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        shards.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.96;
      s.vy *= 0.96;
      s.rot += s.vRot * dt;
      const a = 1 - s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = 'rgba(22, 6, 46, 0.9)';
      ctx.strokeStyle = s.tint;
      ctx.lineWidth = 1.6 * unit;
      ctx.beginPath();
      ctx.moveTo(0, -s.size);
      ctx.lineTo(s.size * 0.65, s.size * 0.2);
      ctx.lineTo(-s.size * 0.35, s.size * 0.85);
      ctx.lineTo(-s.size * 0.72, -s.size * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Update & render drifting glowing embers.
    for (let i = embers.length - 1; i >= 0; i -= 1) {
      const e = embers[i];
      e.life += dt;
      if (e.life >= e.maxLife) {
        embers.splice(i, 1);
        continue;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= 0.95;
      e.vy *= 0.95;
      const a = Math.pow(1 - e.life / e.maxLife, 1.3);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (0.45 + 0.55 * a), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
}
