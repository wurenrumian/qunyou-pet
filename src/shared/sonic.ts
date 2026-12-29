/**
 * Shared physics curves for long-press "旋转冲撞" (sonic) and "超电磁炮" (railgun timing).
 * Both the renderer (charge spin-up / synthesized SFX) and the overlay (coin toss timeline)
 * read from here so the coin flip and electromagnetic blast stay in sync.
 */

export const SONIC_CHARGE_OMEGA_MIN = 3.2; // rad/s (~0.51 rev/s) at charge = 0
export const SONIC_CHARGE_OMEGA_MAX = 38.0; // rad/s (~6.05 rev/s) at charge = 1
export const SONIC_FLIGHT_OMEGA_MIN = 2.6; // rad/s floor while flying
export const SONIC_FLIGHT_OMEGA_MAX = 50.0; // rad/s cap (~8 rev/s, avoids 60Hz aliasing)
export const SONIC_SPEED_MIN = 280; // px/s
export const SONIC_SPEED_MAX = 3200; // px/s

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Normalized 0..1 spin-energy ratio built up during charging. */
export function sonicChargeRatio(charge: number): number {
  const p = Number.isFinite(charge) ? clamp(charge, 0, 1) : 0;
  return Math.pow(p, 1.35);
}

/** Angular velocity (rad/s) while charging on the spot. */
export function sonicChargeOmega(charge: number): number {
  return (
    SONIC_CHARGE_OMEGA_MIN +
    (SONIC_CHARGE_OMEGA_MAX - SONIC_CHARGE_OMEGA_MIN) * sonicChargeRatio(charge)
  );
}

/**
 * Launch speed (px/s) driven by BOTH accumulated charge spin and aim distance.
 * Reference distance adapts to display diagonal so far drags stay distinct from mid drags
 * without saturating early.
 */
export function sonicLaunchSpeed(charge: number, distance: number, displayDiag: number): number {
  const spinRatio = sonicChargeRatio(charge);
  const safeDist = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  const safeDiag = Number.isFinite(displayDiag) && displayDiag > 0 ? displayDiag : 1800;
  const distRef = clamp(safeDiag * 0.52, 460, 1000);
  const distRatio = clamp(safeDist / distRef, 0, 1.35);
  const distCurve = Math.pow(distRatio, 0.92);
  const raw =
    SONIC_SPEED_MIN +
    1220 * spinRatio +
    920 * distCurve +
    680 * spinRatio * Math.min(1.15, distCurve);
  return clamp(raw, SONIC_SPEED_MIN, SONIC_SPEED_MAX);
}

/**
 * Live flight angular speed magnitude (rad/s) blending decaying charge spin reserve
 * with current translational velocity (accounting for pet scale).
 */
export function sonicFlightOmega(spinReserve: number, linearSpeed: number, petScaleFactor: number): number {
  const scale = clamp(Number.isFinite(petScaleFactor) ? petScaleFactor : 1, 0.6, 1.4);
  const speedOmega = Math.max(0, linearSpeed) / (105 * scale);
  return clamp(spinReserve * 0.78 + speedOmega * 0.62, SONIC_FLIGHT_OMEGA_MIN, SONIC_FLIGHT_OMEGA_MAX);
}

/** Normalized 0..1 visual intensity from translational speed (used for glow & bounce FX). */
export function sonicSpeedIntensity(linearSpeed: number): number {
  if (!Number.isFinite(linearSpeed)) return 0.2;
  return clamp((linearSpeed - 240) / 2600, 0.12, 1);
}

/** Railgun lead-in (coin toss + electric charge-up) before the beam fires. */
export const RAILGUN_COIN_MIN_MS = 540;
export const RAILGUN_COIN_MAX_MS = 900;
/** Fraction of `railgunCoinMs` spent on the upward flick, parabolic toss & 3D flip before EM lock. */
export const RAILGUN_COIN_TOSS_RATIO = 0.62;
/** Brief anticipation freeze right before the coin ignites into the electromagnetic beam. */
export const RAILGUN_IGNITE_FREEZE_MS = 32;
/** Full-charge upward flick height (canvas units) of the tossed railgun coin. */
export const RAILGUN_COIN_LIFT_UNITS = 114;
/** Coin toss height scales linearly with charge time (50% at zero charge → 100% at full charge). */
export function railgunCoinLift(unit: number, charge: number): number {
  const u = Number.isFinite(unit) ? clamp(unit, 0.55, 1.4) : 1;
  const c = clamp(charge, 0, 1);
  return RAILGUN_COIN_LIFT_UNITS * (0.5 + 0.5 * c) * u;
}
export function railgunCoinMs(durationMs: number): number {
  const total = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 2200;
  return Math.round(clamp(total * 0.36, RAILGUN_COIN_MIN_MS, RAILGUN_COIN_MAX_MS));
}

/**
 * Scale the tuned railgun duration linearly with normalized charge time: the shortest release
 * gets half the tuned full-charge duration, full charge gets the full tuned duration.
 */
export function railgunDurationMsForCharge(fullDurationMs: number, charge: number): number {
  const base = Number.isFinite(fullDurationMs) ? Math.max(0, fullDurationMs) : 2200;
  const c = clamp(charge, 0, 1);
  return Math.round(clamp(base * (0.5 + 0.5 * c), 1000, 6000));
}

/** Firework salvo timing shared by renderer WebAudio SFX and the overlay canvas engine. */
export const FIREWORK_ASCENT_MIN_MS = 380;
export const FIREWORK_ASCENT_MAX_MS = 560;
export const FIREWORK_STAGGER_MIN_MS = 160;
export const FIREWORK_STAGGER_MAX_MS = 230;

export interface FireworkShellTiming {
  delayMs: number;
  ascentMs: number;
}

/**
 * How many shells launch for a given configured count (1..5) and release charge (0..1).
 * Full charge always fires all configured shells; a quick tap still fires at least 35% (min 1).
 */
export function fireworkSalvoCount(configuredCount: number, charge: number): number {
  const safeCount = Number.isFinite(configuredCount)
    ? Math.round(clamp(configuredCount, 1, 5))
    : 3;
  const safeCharge = Number.isFinite(charge) ? clamp(charge, 0, 1) : 1;
  if (safeCharge >= 0.99) return safeCount;
  return Math.min(safeCount, Math.max(1, Math.ceil(safeCount * Math.max(0.35, safeCharge))));
}

/**
 * Deterministic launch delay + ascent duration per shell so the visual comets and synthesized
 * whistle/boom/crackle audio stay aligned across any `fireworkDurationMs` and `fireworkCount`.
 */
export function fireworkShellSchedule(
  configuredCount: number,
  charge: number,
  durationMs: number,
): FireworkShellTiming[] {
  const count = fireworkSalvoCount(configuredCount, charge);
  const totalMs = Number.isFinite(durationMs) ? clamp(durationMs, 1600, 4600) : 2800;
  // Leave ample room after the final burst for the willow/chrysanthemum fade tail.
  const tailReserveMs = Math.max(950, totalMs * 0.44);
  const maxLaunchSpanMs = Math.max(0, totalMs - tailReserveMs - FIREWORK_ASCENT_MAX_MS);
  const idealStepMs = count <= 1 ? 0 : clamp(maxLaunchSpanMs / (count - 1), FIREWORK_STAGGER_MIN_MS, FIREWORK_STAGGER_MAX_MS);
  const stepMs = count <= 1 ? 0 : Math.min(idealStepMs, maxLaunchSpanMs / (count - 1));
  const schedule: FireworkShellTiming[] = [];
  for (let i = 0; i < count; i += 1) {
    // Alternating gentle ascent variance makes multi-shell salvos feel organic yet synchronized.
    const ascentT = count <= 1 ? 0.45 : (i % 3) * 0.35;
    const ascentMs = Math.round(
      clamp(
        FIREWORK_ASCENT_MIN_MS + (FIREWORK_ASCENT_MAX_MS - FIREWORK_ASCENT_MIN_MS) * ascentT * (totalMs >= 2200 ? 1 : 0.6),
        FIREWORK_ASCENT_MIN_MS,
        FIREWORK_ASCENT_MAX_MS,
      ),
    );
    schedule.push({
      delayMs: Math.round(i * stepMs),
      ascentMs,
    });
  }
  return schedule;
}

/* ---------- Sandevistan (斯安维斯坦) spectral palette & trajectory helpers ---------- */

/** Iconic Cyberpunk: Edgerunners 7-stop rainbow spectral afterimage palette (tail -> head). */
export const SANDEVISTAN_PALETTE = [
  '#2dff7a', // neon emerald
  '#00f0d8', // cyber cyan
  '#2585ff', // electric blue
  '#9048ff', // neon violet
  '#ff2ea6', // hot magenta
  '#ff3b4e', // crimson
  '#ffb82e', // amber-gold
] as const;

/** Normalized 4-act timeline boundaries (fraction of `sandevistanDurationMs`). */
export const SANDEVISTAN_ACT_IGNITE = 0.14;
export const SANDEVISTAN_ACT_BLITZ_END = 0.68;
export const SANDEVISTAN_ACT_HOLD_END = 0.78;
export const SANDEVISTAN_ACT_CASCADE_END = 0.91;

export interface SandevistanPoint {
  x: number;
  y: number;
}

export interface SandevistanWaypoint {
  x: number;
  y: number;
  /** Arc-length fraction 0..1 where this waypoint occurs along the blitz path. */
  u: number;
  isTarget: boolean;
}

export interface SandevistanPath {
  points: SandevistanPoint[];
  /** Cumulative arc length matching `points`. */
  cumLen: number[];
  totalLen: number;
  waypoints: SandevistanWaypoint[];
  /** Number of dynamic blink legs (2..4). */
  blinkCount: number;
}

export interface SandevistanSample {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  facingLeft: boolean;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const SANDEVISTAN_RGB = SANDEVISTAN_PALETTE.map(parseHexRgb);

/** Smoothly interpolate an RGB hex color across the 7-stop Edgerunners spectral palette. */
export function sandevistanColorAt(t: number): string {
  const u = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const scaled = u * (SANDEVISTAN_RGB.length - 1);
  const i = Math.min(SANDEVISTAN_RGB.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const a = SANDEVISTAN_RGB[i];
  const b = SANDEVISTAN_RGB[i + 1];
  const r = Math.round(a[0] + (b[0] - a[0]) * f);
  const g = Math.round(a[1] + (b[1] - a[1]) * f);
  const bl = Math.round(a[2] + (b[2] - a[2]) * f);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Number of dynamic blink legs driven by charge (2 at low charge, up to 4 at full charge). */
export function sandevistanBlinkCount(charge: number): number {
  const c = clamp(Number.isFinite(charge) ? charge : 0.6, 0, 1);
  if (c >= 0.72) return 4;
  if (c >= 0.36) return 3;
  return 2;
}

/** Evaluate one Catmull-Rom spline span (t in [0, 1]) between p1 and p2. */
function catmullRom(
  p0: SandevistanPoint,
  p1: SandevistanPoint,
  p2: SandevistanPoint,
  p3: SandevistanPoint,
  t: number,
): SandevistanPoint {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/**
 * Build a dramatic multi-blink S-curve/zigzag Sandevistan dash path from `origin`,
 * slicing directly through `target`, sweeping across the desktop, and snapping back to `origin`.
 */
export function buildSandevistanPath(
  origin: SandevistanPoint,
  target: SandevistanPoint,
  width: number,
  height: number,
  charge: number,
  unit: number,
): SandevistanPath {
  const safeW = Math.max(320, Number.isFinite(width) ? width : 1280);
  const safeH = Math.max(240, Number.isFinite(height) ? height : 720);
  const margin = Math.max(72, 92 * clamp(unit, 0.6, 1.4));
  const padX = Math.min(safeW * 0.2, margin);
  const padY = Math.min(safeH * 0.2, margin);
  const clampPt = (x: number, y: number): SandevistanPoint => ({
    x: clamp(x, padX, safeW - padX),
    y: clamp(y, padY, safeH - padY),
  });

  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const rawDist = Math.hypot(dx, dy);
  const dist = rawDist > 20 ? rawDist : Math.min(safeW * 0.34, 340);
  const ux = rawDist > 20 ? dx / rawDist : 1;
  const uy = rawDist > 20 ? dy / rawDist : -0.15;
  const nx = -uy;
  const ny = ux;
  const blinkCount = sandevistanBlinkCount(charge);
  const hitTarget = clampPt(
    rawDist > 20 ? target.x : origin.x + ux * dist,
    rawDist > 20 ? target.y : origin.y + uy * dist,
  );

  // Wide kinetic Edgerunners S-curve / lightning Z-blitz (never a cramped oval loop).
  const testPos = { x: hitTarget.x + nx * 160, y: hitTarget.y + ny * 160 };
  const testNeg = { x: hitTarget.x - nx * 160, y: hitTarget.y - ny * 160 };
  const room = (p: SandevistanPoint): number =>
    Math.min(p.x - padX, safeW - padX - p.x, p.y - padY, safeH - padY - p.y);
  const flankSide = room(testPos) >= room(testNeg) ? 1 : -1;
  const sideSpan = clamp(dist * 0.48, 125, Math.min(safeW, safeH) * 0.34);

  const anchors: Array<{ p: SandevistanPoint; isTarget: boolean }> = [
    { p: { x: origin.x, y: origin.y }, isTarget: false },
  ];

  if (blinkCount === 2) {
    // Crisp high-low S-curve: origin -> target -> wide opposite-side return -> origin
    anchors.push({ p: hitTarget, isTarget: true });
    anchors.push({
      p: clampPt(
        origin.x + dx * 0.52 + nx * flankSide * sideSpan * 1.12,
        origin.y + dy * 0.52 + ny * flankSide * sideSpan * 1.12,
      ),
      isTarget: false,
    });
  } else if (blinkCount === 3) {
    // Lightning Z-dash: origin -> crisp low flank -> upper target -> high counter-arc -> origin
    anchors.push({
      p: clampPt(
        origin.x + dx * 0.34 + nx * flankSide * sideSpan * 0.88,
        origin.y + dy * 0.34 + ny * flankSide * sideSpan * 0.88,
      ),
      isTarget: false,
    });
    anchors.push({ p: hitTarget, isTarget: true });
    anchors.push({
      p: clampPt(
        origin.x + dx * 0.58 - nx * flankSide * sideSpan * 0.96,
        origin.y + dy * 0.58 - ny * flankSide * sideSpan * 0.96,
      ),
      isTarget: false,
    });
  } else {
    // 4-leg full Edgerunners lightning cross-slash: wide kinetic spread across the desktop!
    anchors.push({
      p: clampPt(
        origin.x + dx * 0.3 + nx * flankSide * sideSpan * 0.95,
        origin.y + dy * 0.3 + ny * flankSide * sideSpan * 0.95,
      ),
      isTarget: false,
    });
    anchors.push({ p: hitTarget, isTarget: true });
    anchors.push({
      p: clampPt(
        hitTarget.x + ux * clamp(dist * 0.24, 65, 160) + nx * flankSide * sideSpan * 1.05,
        hitTarget.y + uy * clamp(dist * 0.24, 65, 160) + ny * flankSide * sideSpan * 1.05,
      ),
      isTarget: false,
    });
    anchors.push({
      p: clampPt(
        origin.x + dx * 0.38 - nx * flankSide * sideSpan * 0.82,
        origin.y + dy * 0.38 - ny * flankSide * sideSpan * 0.82,
      ),
      isTarget: false,
    });
  }
  anchors.push({ p: { x: origin.x, y: origin.y }, isTarget: false });

  // Sample smooth Catmull-Rom curve with snappy cyber-dash corner tension.
  const pts: SandevistanPoint[] = [];
  const cumLen: number[] = [];
  const wpIndices: Array<{ idx: number; isTarget: boolean }> = [];
  const samplesPerSpan = 22;

  for (let i = 0; i < anchors.length - 1; i += 1) {
    const p0 = anchors[Math.max(0, i - 1)].p;
    const p1 = anchors[i].p;
    const p2 = anchors[i + 1].p;
    const p3 = anchors[Math.min(anchors.length - 1, i + 2)].p;
    if (i > 0) wpIndices.push({ idx: pts.length, isTarget: anchors[i].isTarget });
    const count = i === anchors.length - 2 ? samplesPerSpan + 1 : samplesPerSpan;
    for (let s = 0; s < count; s += 1) {
      const t = s / samplesPerSpan;
      // Snappier linear blend (0.48) gives crisp lightning-blink corners while keeping arcs sleek.
      const cr = catmullRom(p0, p1, p2, p3, t);
      const lx = p1.x + (p2.x - p1.x) * t;
      const ly = p1.y + (p2.y - p1.y) * t;
      const pt = {
        x: clamp(lx * 0.48 + cr.x * 0.52, padX * 0.45, safeW - padX * 0.45),
        y: clamp(ly * 0.48 + cr.y * 0.52, padY * 0.45, safeH - padY * 0.45),
      };
      if (pts.length === 0) {
        cumLen.push(0);
      } else {
        const prev = pts[pts.length - 1];
        cumLen.push(cumLen[cumLen.length - 1] + Math.hypot(pt.x - prev.x, pt.y - prev.y));
      }
      pts.push(pt);
    }
  }

  const totalLen = Math.max(1, cumLen[cumLen.length - 1] ?? 1);
  const waypoints: SandevistanWaypoint[] = wpIndices.map(({ idx, isTarget }) => ({
    x: pts[idx].x,
    y: pts[idx].y,
    u: (cumLen[idx] ?? 0) / totalLen,
    isTarget,
  }));

  return { points: pts, cumLen, totalLen, waypoints, blinkCount };
}

/** Sample position, tangent direction and horizontal facing along a `SandevistanPath`. */
export function sampleSandevistanPath(path: SandevistanPath, u: number): SandevistanSample {
  const targetLen = clamp(Number.isFinite(u) ? u : 0, 0, 1) * path.totalLen;
  const { points, cumLen } = path;
  let lo = 0;
  let hi = cumLen.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumLen[mid] < targetLen) lo = mid + 1;
    else hi = mid;
  }
  const idx = Math.max(1, Math.min(points.length - 1, lo));
  const l0 = cumLen[idx - 1];
  const l1 = cumLen[idx];
  const span = Math.max(1e-4, l1 - l0);
  const frac = clamp((targetLen - l0) / span, 0, 1);
  const a = points[idx - 1];
  const b = points[idx];
  const x = a.x + (b.x - a.x) * frac;
  const y = a.y + (b.y - a.y) * frac;
  const prevIdx = Math.max(0, idx - 2);
  const nextIdx = Math.min(points.length - 1, idx + 1);
  const vx = points[nextIdx].x - points[prevIdx].x;
  const vy = points[nextIdx].y - points[prevIdx].y;
  const angle = Math.atan2(vy, vx);
  return { x, y, vx, vy, angle, facingLeft: vx < -0.5 };
}

/** Mandatory Hollow Purple (虚式「茈」) incantation phrases shown sequentially while holding. */
export const PURPLE_CHANT_LINES = ['九纲', '偏光', '乌与声明', '表里之间', '虚式…'] as const;
/** Burst bubble line shown ONLY when the user releases at 100% chant-ready. */
export const PURPLE_RELEASE_LINE = '「茈」';

export interface PurpleChantState {
  stepIndex: number;
  text: (typeof PURPLE_CHANT_LINES)[number];
  ready: boolean;
}

/**
 * Pure incantation state helper for Hollow Purple charge progress (0..1).
 * `ready` is true ONLY once charge reaches 1.0 (full chant complete).
 */
export function purpleChantState(charge: number): PurpleChantState {
  const safe = Number.isFinite(charge) ? charge : 0;
  if (safe >= 1) {
    return { stepIndex: 4, text: PURPLE_CHANT_LINES[4], ready: true };
  }
  const c = clamp(safe, 0, 1);
  if (c < 0.25) return { stepIndex: 0, text: PURPLE_CHANT_LINES[0], ready: false };
  if (c < 0.5) return { stepIndex: 1, text: PURPLE_CHANT_LINES[1], ready: false };
  if (c < 0.75) return { stepIndex: 2, text: PURPLE_CHANT_LINES[2], ready: false };
  return { stepIndex: 3, text: PURPLE_CHANT_LINES[3], ready: false };
}
