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
export function railgunCoinMs(durationMs: number): number {
  const total = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 2200;
  return Math.round(clamp(total * 0.36, RAILGUN_COIN_MIN_MS, RAILGUN_COIN_MAX_MS));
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
