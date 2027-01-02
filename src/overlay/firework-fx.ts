import type { EffectsExecutePayload } from '../preload/effects';
import { fireworkShellSchedule } from '../shared/sonic';
import {
  bezierPt,
  clamp,
  fireworkArcControl,
  makeRadialSprite,
  rand,
  smoothstep,
  type FxCancelHandle,
  type LongPressStage,
  type Point,
} from './longpress-shared';

export function createFireworkFxSprites(): FireworkSprites {
  return {
    flash: makeRadialSprite(128, [
      [0, 'rgba(255, 255, 248, 0.96)'],
      [0.24, 'rgba(255, 232, 148, 0.72)'],
      [0.58, 'rgba(255, 148, 72, 0.24)'],
      [1, 'rgba(255, 120, 48, 0)'],
    ]),
    head: makeRadialSprite(48, [
      [0, 'rgba(255, 254, 244, 0.98)'],
      [0.28, 'rgba(255, 220, 122, 0.88)'],
      [0.68, 'rgba(255, 144, 48, 0.28)'],
      [1, 'rgba(255, 120, 40, 0)'],
    ]),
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
  trailX: Float32Array;
  trailY: Float32Array;
  trailHead: number;
  trailLen: number;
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

export interface FireworkSprites {
  readonly flash: HTMLCanvasElement;
  readonly head: HTMLCanvasElement;
}

export function runFireworkFx(
  stage: LongPressStage,
  sprites: FireworkSprites,
  payload: EffectsExecutePayload,
): FxCancelHandle {
  const layer = stage.createLayer('firework');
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
    return { cancel() {} };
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

  const pushStar = (star: Omit<FwStar, 'trailX' | 'trailY' | 'trailHead' | 'trailLen'>): void => {
    const cap = Math.max(2, star.maxTrail);
    const trailX = new Float32Array(cap);
    const trailY = new Float32Array(cap);
    trailX[0] = star.x;
    trailY[0] = star.y;
    stars.push({
      ...star,
      maxTrail: cap,
      trailX,
      trailY,
      trailHead: 0,
      trailLen: 1,
    });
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

  return stage.addTask(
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
          const trailPtsX = new Float32Array(trailSteps + 1);
          const trailPtsY = new Float32Array(trailSteps + 1);
          for (let i = 0; i <= trailSteps; i += 1) {
            const frac = i / trailSteps;
            const sampleT = eased - trailSpan * (1 - frac);
            const pt = bezierPt(shell.start, shell.ctrl, shell.burst, sampleT);
            trailPtsX[i] = pt.x;
            trailPtsY[i] = pt.y;
          }
          const chunks = 6;
          const perChunk = trailSteps / chunks;
          for (let c = 0; c < chunks; c += 1) {
            const i0 = Math.round(c * perChunk);
            const i1 = Math.round((c + 1) * perChunk);
            const frac = (c + 0.7) / chunks;
            ctx.beginPath();
            ctx.moveTo(trailPtsX[i0], trailPtsY[i0]);
            for (let k = i0 + 1; k <= i1; k += 1) ctx.lineTo(trailPtsX[k], trailPtsY[k]);
            ctx.strokeStyle = `rgba(42,18,10,${(frac * 0.24).toFixed(3)})`;
            ctx.lineWidth = 1.8 + frac * 4.0;
            ctx.stroke();

            ctx.strokeStyle = `rgba(255,${Math.round(168 + 72 * frac)},${Math.round(52 + 132 * frac)},${(frac * 0.95).toFixed(3)})`;
            ctx.lineWidth = 1.0 + frac * 3.0;
            ctx.stroke();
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

          // Glowing comet head (cached radial sprite).
          const headR = 11 * unit;
          ctx.drawImage(sprites.head, pos.x - headR, pos.y - headR, headR * 2, headR * 2);

          if (u >= 1) {
            detonateShell(shell, elapsed);
          }
        }
      }

      // 2. Render brief detonation core flashes (cached white-gold radial sprite + star glint).
      for (const shell of shells) {
        if (!shell.detonated) continue;
        const dtBurst = elapsed - shell.detonateAt;
        if (dtBurst < 0 || dtBurst > 0.28) continue;
        const u = dtBurst / 0.28;
        const alpha = Math.pow(1 - u, 1.9);
        const radius = (42 + 78 * Math.pow(u, 0.55)) * shell.burstScale;
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites.flash, shell.burst.x - radius, shell.burst.y - radius, radius * 2, radius * 2);
        ctx.globalAlpha = 1;

        // Subtle 6-point flare glint during the first 140ms.
        if (dtBurst < 0.14) {
          const gu = 1 - dtBurst / 0.14;
          const len = (24 + 44 * gu) * shell.burstScale;
          ctx.strokeStyle = `rgba(255,252,232,${(gu * 0.9).toFixed(3)})`;
          ctx.lineWidth = 2.0 * gu;
          ctx.beginPath();
          for (let k = 0; k < 3; k += 1) {
            const a = (k * Math.PI) / 3 + 0.2;
            const dx = Math.cos(a) * len;
            const dy = Math.sin(a) * len;
            ctx.moveTo(shell.burst.x - dx, shell.burst.y - dy);
            ctx.lineTo(shell.burst.x + dx, shell.burst.y + dy);
          }
          ctx.stroke();
        }
      }

      // 3. Update & render expanding shock rings (swap-pop for O(1) removal).
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.age += dt;
        if (ring.age >= ring.life) {
          const last = rings.pop();
          if (last && i < rings.length) rings[i] = last;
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

      // 4. Update & render stars with ring-buffer trails, 3-chunk tapered strokes & batched tips.
      const dtDragFactor = dt * 60;
      const emberDragMul = Math.pow(0.95, dtDragFactor);
      const starTipPath = new Path2D();
      const starHaloPath = new Path2D();
      const starDarkHalos: number[] = [];
      for (let i = stars.length - 1; i >= 0; i -= 1) {
        const s = stars[i];
        s.age += dt;
        if (s.age >= s.life) {
          const last = stars.pop();
          if (last && i < stars.length) stars[i] = last;
          continue;
        }
        const dragMul = Math.pow(s.drag, dtDragFactor);
        s.vx *= dragMul;
        s.vy = s.vy * dragMul + s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const cap = s.maxTrail;
        s.trailHead = (s.trailHead + 1) % cap;
        s.trailX[s.trailHead] = s.x;
        s.trailY[s.trailHead] = s.y;
        if (s.trailLen < cap) s.trailLen += 1;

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
        const rCol = Math.round(col.r);
        const gCol = Math.round(col.g);
        const bCol = Math.round(col.b);

        // 3 tapered polyline chunks per star (cuts trail stroke calls by ~5x with identical look).
        const tLen = s.trailLen;
        if (tLen > 1 && !s.darkCore) {
          const oldestIdx = (s.trailHead - tLen + 1 + cap) % cap;
          const chunks = tLen <= 3 ? 1 : tLen <= 7 ? 2 : 3;
          for (let c = 0; c < chunks; c += 1) {
            const s0 = Math.floor((c * (tLen - 1)) / chunks);
            const s1 = Math.floor(((c + 1) * (tLen - 1)) / chunks);
            if (s1 <= s0) continue;
            const frac = (c + 0.75) / chunks;
            ctx.beginPath();
            let idx = (oldestIdx + s0) % cap;
            ctx.moveTo(s.trailX[idx], s.trailY[idx]);
            for (let j = s0 + 1; j <= s1; j += 1) {
              idx = (oldestIdx + j) % cap;
              ctx.lineTo(s.trailX[idx], s.trailY[idx]);
            }
            ctx.strokeStyle = `rgba(38,16,10,${(alpha * frac * 0.19).toFixed(2)})`;
            ctx.lineWidth = s.size * (0.45 + frac * 1.0) + 0.9;
            ctx.stroke();

            ctx.strokeStyle = `rgba(${rCol},${gCol},${bCol},${(alpha * frac * 0.96).toFixed(2)})`;
            ctx.lineWidth = s.size * (0.22 + frac * 0.88);
            ctx.stroke();
          }
        }

        // Pass 3: star head (batched halo & incandescent tip).
        if (s.darkCore) {
          starDarkHalos.push(s.x, s.y, s.size + 1.2, alpha * 0.65);
          ctx.fillStyle = `rgba(${rCol},${gCol},${bCol},${(alpha * 0.95).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * 0.88, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const haloR = s.size * 1.06 + 0.5;
          starHaloPath.moveTo(s.x + haloR, s.y);
          starHaloPath.arc(s.x, s.y, haloR, 0, Math.PI * 2);

          ctx.fillStyle = `rgba(${rCol},${gCol},${bCol},${(alpha * 0.98).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * 0.86, 0, Math.PI * 2);
          ctx.fill();

          if (alpha > 0.2) {
            const tipR = Math.max(0.85, s.size * 0.42);
            starTipPath.moveTo(s.x + tipR, s.y);
            starTipPath.arc(s.x, s.y, tipR, 0, Math.PI * 2);
          }
        }
      }
      if (starDarkHalos.length > 0) {
        for (let j = 0; j < starDarkHalos.length; j += 4) {
          ctx.fillStyle = `rgba(255,242,224,${starDarkHalos[j + 3].toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(starDarkHalos[j], starDarkHalos[j + 1], starDarkHalos[j + 2], 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(38,16,10,0.18)';
      ctx.fill(starHaloPath);
      ctx.fillStyle = 'rgba(255,253,242,0.92)';
      ctx.fill(starTipPath);

      // 5. Update & render drifting embers & crackling micro-sparks (swap-pop + batched halos).
      const emberHaloPath = new Path2D();
      for (let i = embers.length - 1; i >= 0; i -= 1) {
        const e = embers[i];
        e.age += dt;
        if (e.age >= e.life) {
          const last = embers.pop();
          if (last && i < embers.length) embers[i] = last;
          continue;
        }
        e.vx *= emberDragMul;
        e.vy = e.vy * emberDragMul + e.gravity * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const u = e.age / e.life;
        const strobe = e.strobe ? 0.45 + 0.55 * Math.abs(Math.sin(e.age * 36 + e.phase)) : 1;
        const a = clamp((1 - u) * strobe, 0, 1);
        const hr = e.size + 0.9;
        emberHaloPath.moveTo(e.x + hr, e.y);
        emberHaloPath.arc(e.x, e.y, hr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${Math.round(e.color.r)},${Math.round(e.color.g)},${Math.round(e.color.b)},${(a * 0.95).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(38,16,10,0.22)';
      ctx.fill(emberHaloPath);

      const alive = pendingShells > 0 || stars.length > 0 || embers.length > 0 || rings.length > 0;
      return alive && elapsed < maxEndSec;
    },
    () => {
      stars.length = 0;
      embers.length = 0;
      rings.length = 0;
      canvas.width = 0;
      canvas.height = 0;
      canvas.remove();
      layer.remove();
    },
  );
}
