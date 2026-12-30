/**
 * 60fps high-DPI Canvas VFX engine for 碎屏冲撞 (`ram`) long-press impact.
 *
 * Preserves the 3 charge tiers:
 *   - Light (`< 0.4`)   : 2 shockwave rings, 14 shards, tighter crack radius.
 *   - Mid (`0.4..0.82`) : 3 shockwave rings, 24 shards, medium crack radius.
 *   - Full (`>= 0.82`)  : 4 shockwave rings, 36 shards, colossal screen-spanning shatter.
 *
 * Visual choreography:
 *   1. Impact Frame Punch (~0–85ms): high-contrast radial flash burst + peripheral tapered
 *      motion speedlines framing the center + edge frost vignette + decaying camera shake.
 *   2. Tempered-Glass Screen Shatter: procedural multi-branched spiderweb & angular fracture
 *      cells rendered to an offscreen canvas with razor-tapered crack tips, dark fracture ink,
 *      bevel shadows, crisp white specular edges, and cyan/amber prism refraction glints.
 *   3. Flying 3D-Tumbling Glass Shards: translucent polygonal shards (including hero shards)
 *      spinning in 3D space under gravity with specular glints, soft pressure-wave rings & dust.
 *   4. Smooth Dissolve: holds crisply through `durationMs`, then fades out cleanly.
 */

import type { EffectsExecutePayload } from '../preload/effects';

interface Point {
  x: number;
  y: number;
}

interface CrackSegment {
  a: Point;
  b: Point;
  wStart: number;
  wEnd: number;
  alpha: number;
  prism: 'none' | 'cyan' | 'amber';
}

interface FractureCell {
  pts: Point[];
  fill: string;
  prismTint: string | null;
}

interface GlintPoint {
  x: number;
  y: number;
  phase: number;
  speed: number;
  size: number;
  color: string;
}

interface GlassShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  tiltX: number;
  vTiltX: number;
  tiltY: number;
  vTiltY: number;
  pts: Point[];
  life: number;
  age: number;
  gravity: number;
  prismHue: 'cyan' | 'amber' | 'white';
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  grow: number;
  life: number;
  age: number;
  alpha: number;
}

interface GlassSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  age: number;
  color: string;
}

interface SpeedLine {
  angle: number;
  innerR: number;
  len: number;
  width: number;
  alpha: number;
}

type CleanupRegistrar = (fn: () => void) => (() => void) | void;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function tierOf(charge: number): 0 | 1 | 2 {
  if (charge < 0.4) return 0;
  if (charge < 0.82) return 1;
  return 2;
}

function makeShardShape(radius: number): Point[] {
  const kind = Math.floor(Math.random() * 4);
  if (kind === 0) {
    return [
      { x: 0, y: -radius * rand(1.05, 1.5) },
      { x: radius * rand(0.68, 1.08), y: radius * rand(0.5, 0.92) },
      { x: -radius * rand(0.55, 0.96), y: radius * rand(0.6, 1.1) },
    ];
  }
  if (kind === 1) {
    return [
      { x: -radius * rand(0.5, 0.82), y: -radius * rand(0.65, 1.02) },
      { x: radius * rand(0.55, 0.95), y: -radius * rand(0.45, 0.82) },
      { x: radius * rand(0.42, 0.85), y: radius * rand(0.65, 1.06) },
      { x: -radius * rand(0.6, 0.92), y: radius * rand(0.42, 0.82) },
    ];
  }
  if (kind === 2) {
    return [
      { x: -radius * 0.22, y: -radius * rand(1.35, 1.8) },
      { x: radius * 0.46, y: radius * 0.14 },
      { x: radius * 0.08, y: radius * rand(1.08, 1.42) },
      { x: -radius * 0.5, y: -radius * 0.22 },
    ];
  }
  const pts: Point[] = [];
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + rand(-0.22, 0.22);
    const r = radius * rand(0.58, 1.14);
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return pts;
}

/** Stroke a razor-tapered crack polygon so outer tips come to a true hairline point. */
function fillTaperedSeg(
  ctx: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  wStart: number,
  wEnd: number,
  ox = 0,
  oy = 0,
): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.05) return;
  const nx = -dy / len;
  const ny = dx / len;
  const h0 = wStart * 0.5;
  const h1 = wEnd * 0.5;
  ctx.beginPath();
  ctx.moveTo(a.x + ox + nx * h0, a.y + oy + ny * h0);
  ctx.lineTo(b.x + ox + nx * h1, b.y + oy + ny * h1);
  ctx.lineTo(b.x + ox - nx * h1, b.y + oy - ny * h1);
  ctx.lineTo(a.x + ox - nx * h0, a.y + oy - ny * h0);
  ctx.closePath();
  ctx.fill();
}

interface ShatterWeb {
  canvas: HTMLCanvasElement;
  glints: GlintPoint[];
  maxReach: number;
}

function buildShatterWeb(
  width: number,
  height: number,
  dpr: number,
  target: Point,
  tier: 0 | 1 | 2,
): ShatterWeb {
  const reachBase = Math.max(190, Math.min(620, Math.max(width, height) * 0.285));
  const reach = reachBase * [0.78, 1.04, 1.34][tier];
  const rays = [10, 14, 18][tier];
  const ringSteps = tier === 0 ? [1, 2, 3] : tier === 1 ? [1, 2, 3, 4] : [1, 2, 3, 4, 5];
  const segCount = 6;

  const segments: CrackSegment[] = [];
  const cells: FractureCell[] = [];
  const glints: GlintPoint[] = [];
  const rayNodes: Point[][] = [];
  let maxReach = 0;

  for (let i = 0; i < rays; i += 1) {
    const baseAngle = (i / rays) * Math.PI * 2 + rand(-0.14, 0.14);
    const radius = reach * rand(0.62, 1.18);
    if (radius > maxReach) maxReach = radius;
    let angle = baseAngle;
    const pts: Point[] = [];
    for (let s = 0; s <= segCount; s += 1) {
      const t = s / segCount;
      if (s > 0) angle += rand(-0.1, 0.1);
      const r = s === 0 ? rand(2, 5) : radius * Math.pow(t, 0.96) + rand(-6, 6);
      pts.push({
        x: target.x + Math.cos(angle) * r,
        y: target.y + Math.sin(angle) * r,
      });
    }
    rayNodes.push(pts);

    const isMajor = i % 2 === 0;
    const widthBase = isMajor ? rand(2.1, 2.9) : rand(1.35, 2.0);
    for (let s = 0; s < segCount; s += 1) {
      const wStart = widthBase * (1 - (s / segCount) * 0.88);
      const wEnd = s === segCount - 1 ? 0.12 : widthBase * (1 - ((s + 1) / segCount) * 0.88);
      const prism: CrackSegment['prism'] =
        s <= 2 && i % 3 === 0 ? 'cyan' : s <= 2 && i % 3 === 1 ? 'amber' : 'none';
      segments.push({
        a: pts[s],
        b: pts[s + 1],
        wStart: Math.max(0.35, wStart),
        wEnd: Math.max(0.12, wEnd),
        alpha: clamp(1.02 - s * 0.09, 0.45, 1),
        prism,
      });
      if (s >= 1 && s <= 3 && Math.random() < (tier === 2 ? 0.45 : 0.3)) {
        glints.push({
          x: (pts[s].x + pts[s + 1].x) * 0.5,
          y: (pts[s].y + pts[s + 1].y) * 0.5,
          phase: rand(0, Math.PI * 2),
          speed: rand(4.5, 9.5),
          size: rand(3.5, 7.8),
          color:
            Math.random() < 0.6
              ? 'rgba(255,255,255,0.96)'
              : Math.random() < 0.5
                ? 'rgba(110,234,255,0.96)'
                : 'rgba(255,204,112,0.96)',
        });
      }
    }

    // Secondary forked crack branches + razor-tapered hairline twigs.
    if (i % 2 === 0 || tier === 2) {
      const startIdx = Math.random() < 0.5 ? 2 : 3;
      const forkStart = pts[startIdx];
      const forkSide = Math.random() < 0.5 ? -1 : 1;
      let forkAngle = angle + forkSide * rand(0.38, 0.85);
      const forkLen = radius * rand(0.24, 0.44);
      let prev = forkStart;
      for (let f = 1; f <= 3; f += 1) {
        forkAngle += rand(-0.22, 0.22);
        const stepLen = forkLen / 3;
        const next: Point = {
          x: prev.x + Math.cos(forkAngle) * stepLen,
          y: prev.y + Math.sin(forkAngle) * stepLen,
        };
        const w0 = 1.45 * (1 - (f - 1) * 0.28);
        const w1 = f === 3 ? 0.1 : 1.45 * (1 - f * 0.28);
        segments.push({
          a: prev,
          b: next,
          wStart: Math.max(0.25, w0),
          wEnd: Math.max(0.1, w1),
          alpha: 0.84 - f * 0.14,
          prism: f === 1 && i % 4 === 0 ? 'cyan' : 'none',
        });
        if (f === 1 && Math.random() < 0.68) {
          const twigA = forkAngle - forkSide * rand(0.45, 0.85);
          const twigL = forkLen * rand(0.28, 0.44);
          segments.push({
            a: next,
            b: { x: next.x + Math.cos(twigA) * twigL, y: next.y + Math.sin(twigA) * twigL },
            wStart: 0.82,
            wEnd: 0.08,
            alpha: 0.58,
            prism: 'none',
          });
        }
        prev = next;
      }
    }
  }

  // Concentric irregular spiderweb rings & buckled polygonal glass cells.
  for (const ringStep of ringSteps) {
    for (let i = 0; i < rayNodes.length; i += 1) {
      const skip =
        (ringStep === 3 && i % 3 === 1) ||
        (ringStep === 4 && i % 2 === 1) ||
        (ringStep === 5 && i % 3 !== 0);
      if (skip) continue;
      const a = rayNodes[i][ringStep];
      const b = rayNodes[(i + 1) % rayNodes.length][ringStep];
      if (!a || !b) continue;
      const midPull = rand(0.84, 0.99);
      const mid: Point = {
        x: target.x + ((a.x + b.x) * 0.5 - target.x) * midPull + rand(-5, 5),
        y: target.y + ((a.y + b.y) * 0.5 - target.y) * midPull + rand(-5, 5),
      };
      const w = ringStep === 1 ? 1.55 : ringStep === 2 ? 1.24 : ringStep === 3 ? 0.96 : 0.72;
      const al = ringStep === 1 ? 0.94 : ringStep === 2 ? 0.82 : ringStep === 3 ? 0.64 : 0.48;
      const pTint: CrackSegment['prism'] =
        ringStep <= 2 && i % 4 === 0 ? 'cyan' : ringStep <= 2 && i % 4 === 2 ? 'amber' : 'none';
      segments.push({ a, b: mid, wStart: w, wEnd: w * 0.85, alpha: al, prism: pTint });
      segments.push({ a: mid, b, wStart: w * 0.85, wEnd: w, alpha: al, prism: 'none' });

      const prevA = rayNodes[i][ringStep - 1];
      const prevB = rayNodes[(i + 1) % rayNodes.length][ringStep - 1];
      if (prevA && prevB && (ringStep <= 2 || Math.random() < (tier === 2 ? 0.45 : 0.3))) {
        const bright = (i + ringStep) % 2 === 0;
        cells.push({
          pts: [prevA, a, mid, b, prevB],
          fill: bright
            ? `rgba(226, 244, 255, ${(ringStep === 1 ? 0.16 : 0.085).toFixed(3)})`
            : `rgba(14, 24, 38, ${(ringStep === 1 ? 0.16 : 0.085).toFixed(3)})`,
          prismTint:
            ringStep <= 2 && i % 5 === 0
              ? 'rgba(84, 228, 255, 0.11)'
              : ringStep <= 2 && i % 5 === 3
                ? 'rgba(255, 198, 108, 0.09)'
                : null,
        });
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1) Angular glass fracture cells (depth & tilted plane sheen).
    for (const cell of cells) {
      ctx.beginPath();
      ctx.moveTo(cell.pts[0].x, cell.pts[0].y);
      for (let k = 1; k < cell.pts.length; k += 1) {
        ctx.lineTo(cell.pts[k].x, cell.pts[k].y);
      }
      ctx.closePath();
      ctx.fillStyle = cell.fill;
      ctx.fill();
      if (cell.prismTint) {
        ctx.fillStyle = cell.prismTint;
        ctx.fill();
      }
    }

    // 2) Offset bevel shadow for physical glass thickness (razor-tapered tips).
    for (const seg of segments) {
      ctx.fillStyle = `rgba(12, 18, 28, ${(0.28 * seg.alpha).toFixed(3)})`;
      fillTaperedSeg(ctx, seg.a, seg.b, seg.wStart + 1.5, seg.wEnd + 0.5, 1.3, 1.4);
    }

    // 3) Crisp dark fracture ink underlay (razor-sharp on white windows, zero marker-pen ends).
    for (const seg of segments) {
      ctx.fillStyle = `rgba(16, 24, 36, ${(0.64 * seg.alpha).toFixed(3)})`;
      fillTaperedSeg(ctx, seg.a, seg.b, seg.wStart + 1.4, seg.wEnd + 0.35);
    }

    // 4) Cyan & amber prism chromatic refraction offsets.
    for (const seg of segments) {
      if (seg.prism === 'none') continue;
      if (seg.prism === 'cyan') {
        ctx.fillStyle = `rgba(68, 224, 255, ${(0.58 * seg.alpha).toFixed(3)})`;
        fillTaperedSeg(ctx, seg.a, seg.b, seg.wStart + 0.5, seg.wEnd + 0.2, -1.1, -0.7);
      } else {
        ctx.fillStyle = `rgba(255, 192, 92, ${(0.54 * seg.alpha).toFixed(3)})`;
        fillTaperedSeg(ctx, seg.a, seg.b, seg.wStart + 0.45, seg.wEnd + 0.2, 1.1, 0.7);
      }
    }

    // 5) Pure-white specular glass highlight ridge.
    for (const seg of segments) {
      ctx.fillStyle = `rgba(250, 254, 255, ${(0.97 * seg.alpha).toFixed(3)})`;
      fillTaperedSeg(ctx, seg.a, seg.b, seg.wStart, seg.wEnd);
    }

    // 6) Realistic crushed-quartz impact rosette (layered fractured micro-shards, no flat pentagon hole).
    ctx.save();
    ctx.translate(target.x, target.y);
    const pitR = [14, 19, 25][tier];

    const pitHalo = ctx.createRadialGradient(0, 0, 0, 0, 0, pitR * 2.4);
    pitHalo.addColorStop(0, 'rgba(18, 26, 38, 0.62)');
    pitHalo.addColorStop(0.32, 'rgba(220, 240, 255, 0.34)');
    pitHalo.addColorStop(0.68, 'rgba(140, 212, 248, 0.1)');
    pitHalo.addColorStop(1, 'rgba(218, 238, 255, 0)');
    ctx.fillStyle = pitHalo;
    ctx.beginPath();
    ctx.arc(0, 0, pitR * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Micro-fractured triangular quartz facets radiating from center.
    const facets = 14;
    for (let i = 0; i < facets; i += 1) {
      const a0 = (i / facets) * Math.PI * 2;
      const a1 = ((i + 1) / facets) * Math.PI * 2;
      const rOuter = pitR * rand(0.55, 1.08);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a0) * rOuter, Math.sin(a0) * rOuter);
      ctx.lineTo(Math.cos(a1) * pitR * rand(0.42, 0.92), Math.sin(a1) * pitR * rand(0.42, 0.92));
      ctx.closePath();
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(255, 255, 255, 0.72)'
          : i % 3 === 1
            ? 'rgba(148, 232, 255, 0.42)'
            : 'rgba(16, 24, 38, 0.48)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }

    // Crisp white pulverized stress core.
    const coreG = ctx.createRadialGradient(0, 0, 0, 0, 0, pitR * 0.45);
    coreG.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    coreG.addColorStop(0.55, 'rgba(222, 244, 255, 0.78)');
    coreG.addColorStop(1, 'rgba(180, 224, 255, 0)');
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(0, 0, pitR * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return { canvas, glints, maxReach };
}

function drawFourPointGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0.02 || size <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.22, -size * 0.22);
  ctx.lineTo(size, 0);
  ctx.lineTo(size * 0.22, size * 0.22);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.22, size * 0.22);
  ctx.lineTo(-size, 0);
  ctx.lineTo(-size * 0.22, -size * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function runRamCanvas(
  stage: HTMLElement,
  payload: EffectsExecutePayload,
  registerCleanup: CleanupRegistrar,
): void {
  const width = Math.max(1, payload.width);
  const height = Math.max(1, payload.height);
  const stayMs = clamp(payload.durationMs, 600, 6000);
  const charge = clamp(payload.charge, 0, 1);
  const tier = tierOf(charge);
  const target: Point = {
    x: clamp(payload.target.x, 0, width),
    y: clamp(payload.target.y, 0, height),
  };

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-ram-impact';
  const canvas = document.createElement('canvas');
  canvas.className = 'lp-ram-canvas';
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

  const web = buildShatterWeb(width, height, dpr, target, tier);

  // Peripheral razor-thin speedlines that FRAME the impact burst & spiderweb instead of burying it.
  const speedLines: SpeedLine[] = [];
  const lineCount = [20, 28, 36][tier];
  for (let i = 0; i < lineCount; i += 1) {
    const isMajor = i % 3 === 0;
    speedLines.push({
      angle: (i / lineCount) * Math.PI * 2 + rand(-0.08, 0.08),
      innerR: rand(120, isMajor ? 185 : 230),
      len: rand(isMajor ? 180 : 95, Math.max(width, height) * (isMajor ? 0.36 : 0.22)),
      width: isMajor ? rand(1.6, 2.8) : rand(0.9, 1.6),
      alpha: isMajor ? rand(0.45, 0.72) : rand(0.28, 0.52),
    });
  }

  // Exact tier-scaled shockwave rings: 2 / 3 / 4 feathered air-pressure halos.
  const ringCount = [2, 3, 4][tier];
  const rings = Array.from({ length: ringCount }, (_, i) => ({
    delay: i * 0.042,
    life: 0.38 + i * 0.1,
    maxRadius: (175 + 100 * charge) * (1 + i * 0.38) * [0.82, 1.05, 1.28][tier],
    band: [18, 22, 28][tier] * (1 - i * 0.1),
  }));

  // Tumbling 3D glass shards: 14 / 24 / 36 by charge tier (mix of bold hero shards & fine splinters).
  const shardCount = [14, 24, 36][tier];
  const shards: GlassShard[] = [];
  const shardLifeBase = clamp(stayMs * 0.58, 520, 1280) / 1000;
  for (let i = 0; i < shardCount; i += 1) {
    const angle = (i / shardCount) * Math.PI * 2 + rand(-0.26, 0.26);
    const isHero = i % 5 === 0;
    const speed = rand(isHero ? 260 : 200, isHero ? 560 : 720) * [0.76, 1.0, 1.3][tier];
    const radius = isHero
      ? rand(16, [22, 28, 34][tier])
      : rand(7.5, [13, 17, 22][tier]);
    shards.push({
      x: target.x + Math.cos(angle) * rand(8, 24),
      y: target.y + Math.sin(angle) * rand(8, 24),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - rand(50, 190),
      rot: rand(0, Math.PI * 2),
      vRot: rand(-10, 10),
      tiltX: rand(0, Math.PI * 2),
      vTiltX: rand(5.2, 12.5) * (Math.random() < 0.5 ? -1 : 1),
      tiltY: rand(0, Math.PI * 2),
      vTiltY: rand(4.5, 10.5) * (Math.random() < 0.5 ? -1 : 1),
      pts: makeShardShape(radius),
      life: shardLifeBase * rand(0.76, 1.2),
      age: 0,
      gravity: rand(480, 860),
      prismHue: i % 4 === 0 ? 'cyan' : i % 4 === 2 ? 'amber' : 'white',
    });
  }

  // Impact dust puffs near the fracture center.
  const dusts: DustPuff[] = [];
  const dustCount = [8, 12, 18][tier];
  for (let i = 0; i < dustCount; i += 1) {
    const a = rand(0, Math.PI * 2);
    const spd = rand(55, 220) * [0.8, 1, 1.25][tier];
    dusts.push({
      x: target.x + rand(-8, 8),
      y: target.y + rand(-8, 8),
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      radius: rand(12, 28),
      grow: rand(38, 84),
      life: rand(0.32, 0.62),
      age: 0,
      alpha: rand(0.18, 0.36),
    });
  }

  // Razor glass sparks.
  const sparks: GlassSpark[] = [];
  const sparkCount = [14, 24, 34][tier];
  const sparkColors = ['#ffffff', '#c6f0ff', '#ffe2ab'];
  for (let i = 0; i < sparkCount; i += 1) {
    const a = rand(0, Math.PI * 2);
    const spd = rand(260, 780) * [0.78, 1, 1.28][tier];
    sparks.push({
      x: target.x,
      y: target.y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - rand(25, 110),
      size: rand(1.4, 3.2),
      life: rand(0.26, 0.56),
      age: 0,
      color: sparkColors[i % sparkColors.length],
    });
  }

  const shakeDurSec = [0.24, 0.34, 0.44][tier];
  const shakeAmp = [10, 17, 26][tier];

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
    shards.length = 0;
    dusts.length = 0;
    sparks.length = 0;
    speedLines.length = 0;
    canvas.width = 0;
    canvas.height = 0;
    web.canvas.width = 0;
    web.canvas.height = 0;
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

    const staySec = stayMs / 1000;
    const fadeStartSec = staySec * 0.72;
    const globalFade =
      elapsedSec < fadeStartSec
        ? 1
        : Math.max(0, 1 - Math.pow((elapsedSec - fadeStartSec) / Math.max(0.12, staySec - fadeStartSec), 1.45));

    let shakeX = 0;
    let shakeY = 0;
    if (elapsedSec < shakeDurSec) {
      const decay = Math.pow(1 - elapsedSec / shakeDurSec, 1.8);
      shakeX = Math.sin(elapsedSec * 124) * shakeAmp * decay;
      shakeY = Math.cos(elapsedSec * 158) * shakeAmp * 0.85 * decay;
    }

    for (let i = shards.length - 1; i >= 0; i -= 1) {
      const s = shards[i];
      s.age += dt;
      if (s.age >= s.life) {
        shards.splice(i, 1);
        continue;
      }
      s.vx *= Math.pow(0.32, dt);
      s.vy = s.vy * Math.pow(0.46, dt) + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vRot * dt;
      s.tiltX += s.vTiltX * dt;
      s.tiltY += s.vTiltY * dt;
    }

    for (let i = dusts.length - 1; i >= 0; i -= 1) {
      const d = dusts[i];
      d.age += dt;
      if (d.age >= d.life) {
        dusts.splice(i, 1);
        continue;
      }
      d.vx *= Math.pow(0.14, dt);
      d.vy *= Math.pow(0.14, dt);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.radius += d.grow * dt;
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) {
        sparks.splice(i, 1);
        continue;
      }
      sp.vx *= Math.pow(0.26, dt);
      sp.vy = sp.vy * Math.pow(0.36, dt) + 380 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }

    ctx.clearRect(0, 0, width, height);

    // 1) Crisp anime impact frame flash & edge frost (~0–220ms).
    if (elapsedSec < 0.24) {
      const flashAlpha =
        elapsedSec < 0.03
          ? elapsedSec / 0.03
          : Math.max(0, 1 - (elapsedSec - 0.03) / 0.21);
      const flashR = Math.max(width, height) * [0.36, 0.48, 0.62][tier];
      const fg = ctx.createRadialGradient(target.x, target.y, 0, target.x, target.y, flashR);
      fg.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * flashAlpha).toFixed(3)})`);
      fg.addColorStop(0.12, `rgba(222, 246, 255, ${(0.64 * flashAlpha).toFixed(3)})`);
      fg.addColorStop(0.32, `rgba(255, 210, 146, ${(0.22 * flashAlpha).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(255, 210, 146, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, width, height);

      const edgeA = flashAlpha * [0.22, 0.36, 0.52][tier];
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.32,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72,
      );
      vig.addColorStop(0, 'rgba(255, 255, 255, 0)');
      vig.addColorStop(0.75, `rgba(255, 198, 128, ${(0.35 * edgeA).toFixed(3)})`);
      vig.addColorStop(1, `rgba(255, 246, 232, ${edgeA.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    // 2) Pre-baked tempered-glass shatter web (progressive snap propagation 0..72ms).
    if (globalFade > 0.005) {
      ctx.save();
      ctx.globalAlpha = globalFade;
      ctx.translate(shakeX, shakeY);
      if (elapsedSec < 0.072) {
        const spread = 1 - Math.pow(1 - elapsedSec / 0.072, 2.5);
        const clipR = Math.max(96, web.maxReach * 1.15 * spread);
        ctx.beginPath();
        ctx.arc(target.x, target.y, clipR, 0, Math.PI * 2);
        ctx.clip();
      }
      ctx.drawImage(web.canvas, 0, 0, width, height);

      for (const glint of web.glints) {
        const wave = Math.sin(elapsedSec * glint.speed + glint.phase);
        if (wave > 0.42) {
          const ga = ((wave - 0.42) / 0.58) * globalFade;
          drawFourPointGlint(ctx, glint.x, glint.y, glint.size * (0.7 + ga * 0.6), glint.color, ga);
        }
      }
      ctx.restore();
    }

    // 3) Peripheral razor-thin diamond speedlines (tapered on BOTH ends, framing the shatter web).
    if (elapsedSec < 0.16) {
      const sp = elapsedSec / 0.16;
      const sa = Math.pow(1 - sp, 1.3);
      const expand = 1 + sp * 0.48;
      ctx.save();
      ctx.translate(target.x + shakeX * 0.4, target.y + shakeY * 0.4);
      for (const line of speedLines) {
        const cos = Math.cos(line.angle);
        const sin = Math.sin(line.angle);
        const perpX = -sin;
        const perpY = cos;
        const r0 = line.innerR * expand;
        const rMid = r0 + line.len * 0.25;
        const r1 = r0 + line.len * (0.72 + sp * 0.3);
        const halfW = line.width * (1 - sp * 0.38);

        ctx.fillStyle = `rgba(240, 248, 255, ${(line.alpha * sa).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(cos * r0, sin * r0);
        ctx.lineTo(cos * rMid + perpX * halfW, sin * rMid + perpY * halfW);
        ctx.lineTo(cos * r1, sin * r1);
        ctx.lineTo(cos * rMid - perpX * halfW, sin * rMid - perpY * halfW);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 4) Expanding tier-scaled concentric shockwave halos (2 / 3 / 4 feathered pressure waves).
    for (const ring of rings) {
      const age = elapsedSec - ring.delay;
      if (age < 0 || age >= ring.life) continue;
      const p = age / ring.life;
      const eased = 1 - Math.pow(1 - p, 2.6);
      const r = 18 + (ring.maxRadius - 18) * eased;
      const band = ring.band * (1 + p * 0.55);
      const a = Math.pow(1 - p, 1.45);
      const inner = Math.max(0, r - band);
      const outer = r + band;

      ctx.save();
      const rg = ctx.createRadialGradient(target.x, target.y, inner, target.x, target.y, outer);
      rg.addColorStop(0, 'rgba(130, 224, 255, 0)');
      rg.addColorStop(0.38, `rgba(110, 210, 248, ${(0.18 * a).toFixed(3)})`);
      rg.addColorStop(0.55, `rgba(255, 255, 255, ${(0.44 * a).toFixed(3)})`);
      rg.addColorStop(0.68, `rgba(22, 34, 52, ${(0.14 * a).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(22, 34, 52, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(target.x, target.y, outer, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5) Glass dust puffs.
    for (const d of dusts) {
      const p = d.age / d.life;
      const a = d.alpha * (1 - p) * Math.min(1, p * 5);
      const grad = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.radius);
      grad.addColorStop(0, `rgba(240, 248, 255, ${a.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(195, 222, 245, ${(a * 0.45).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(195, 222, 245, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6) Flying 3D-tumbling glass polygon shards with subtle drop shadow for depth.
    for (const s of shards) {
      const p = s.age / s.life;
      const a = p < 0.72 ? 1 : 1 - (p - 0.72) / 0.28;
      const sx = Math.cos(s.tiltX);
      const sy = Math.cos(s.tiltY);
      const faceLight = Math.abs(sx * sy);
      const glintBoost = faceLight > 0.62 ? (faceLight - 0.62) / 0.38 : 0;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.scale(
        Math.sign(sx || 1) * Math.max(0.18, Math.abs(sx)),
        Math.sign(sy || 1) * Math.max(0.22, Math.abs(sy)),
      );
      ctx.globalAlpha = a;

      ctx.beginPath();
      ctx.moveTo(s.pts[0].x, s.pts[0].y);
      for (let k = 1; k < s.pts.length; k += 1) {
        ctx.lineTo(s.pts[k].x, s.pts[k].y);
      }
      ctx.closePath();

      // Subtle floating shadow so shards visually lift off the cracked screen plane.
      ctx.save();
      ctx.translate(3, 5);
      ctx.fillStyle = 'rgba(12, 20, 32, 0.2)';
      ctx.fill();
      ctx.restore();

      const bodyGrad = ctx.createLinearGradient(-14, -14, 14, 14);
      if (s.prismHue === 'cyan') {
        bodyGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.9 + glintBoost * 0.1).toFixed(3)})`);
        bodyGrad.addColorStop(0.5, `rgba(138, 230, 255, ${(0.64 + glintBoost * 0.24).toFixed(3)})`);
        bodyGrad.addColorStop(1, 'rgba(54, 118, 162, 0.48)');
      } else if (s.prismHue === 'amber') {
        bodyGrad.addColorStop(0, `rgba(255, 255, 250, ${(0.9 + glintBoost * 0.1).toFixed(3)})`);
        bodyGrad.addColorStop(0.52, `rgba(255, 212, 138, ${(0.6 + glintBoost * 0.24).toFixed(3)})`);
        bodyGrad.addColorStop(1, 'rgba(116, 138, 164, 0.44)');
      } else {
        bodyGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.94 + glintBoost * 0.06).toFixed(3)})`);
        bodyGrad.addColorStop(0.5, 'rgba(208, 232, 252, 0.7)');
        bodyGrad.addColorStop(1, 'rgba(116, 144, 178, 0.46)');
      }
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(18, 28, 42, 0.68)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      ctx.restore();

      if (glintBoost > 0.55 && a > 0.4) {
        drawFourPointGlint(ctx, s.x, s.y, 8 * glintBoost, '#ffffff', a * glintBoost * 0.88);
      }
    }

    // 7) Razor glass sparks.
    if (sparks.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const sp of sparks) {
        const p = sp.age / sp.life;
        const a = Math.pow(1 - p, 1.25);
        const tx = sp.x - sp.vx * 0.042;
        const ty = sp.y - sp.vy * 0.042;
        ctx.globalAlpha = 0.44 * a;
        ctx.strokeStyle = '#182436';
        ctx.lineWidth = sp.size + 1.3;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();

        ctx.globalAlpha = 0.96 * a;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.size * (1 - p * 0.35);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    if (elapsedMs < stayMs || shards.length > 0 || sparks.length > 0 || dusts.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  rafId = requestAnimationFrame(tick);
}
