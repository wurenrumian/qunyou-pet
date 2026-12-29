/**
 * Pure scheduling and timing helpers for the "群殴（米波）" (`meepo`) long-press mode.
 * Shared by main (approach/fight durations), overlay (mounds/clones/nets/hits/cleanup)
 * and renderer WebAudio synth (`synth-sfx.ts`) so audio and visuals stay strictly on-beat.
 */

export const MEEPO_MIN_CLONES = 1;
export const MEEPO_MAX_CLONES = 5;
export const MEEPO_DEFAULT_CLONES = 3;

export const MEEPO_MIN_CONFIG_DURATION_MS = 1000;
export const MEEPO_MAX_CONFIG_DURATION_MS = 3600;
export const MEEPO_DEFAULT_DURATION_MS = 2000;
export const MEEPO_MIN_FIGHT_MS = 800;

/** Distance (px) at or below which the real pig skips the approach run. */
export const MEEPO_SKIP_APPROACH_PX = 40;
export const MEEPO_APPROACH_MIN_MS = 140;
export const MEEPO_APPROACH_MAX_MS = 360;
/** Real pig stops behind/above the aim point so it supervises without hiding the sandbag. */
export const MEEPO_STANDOFF_Y_PX = 45;
/** Return glide duration back to the pig's home bounds after cleanup. */
export const MEEPO_RETURN_MS = 220;
/** Safe screen margin (px) keeping the target, pig and clone ring inside the display. */
export const MEEPO_SAFE_MARGIN_PX = 70;

/** Overlay choreography stage durations (ms). */
export const MEEPO_MOUND_MS = 120;
export const MEEPO_EMERGE_STAGGER_MS = 50;
export const MEEPO_EMERGE_DURATION_MS = 150;
export const MEEPO_NET_START_OFFSET_MS = 40;
export const MEEPO_NET_STAGGER_MS = 60;
export const MEEPO_NET_FLIGHT_MS = 140;
/** First lunge starts right as the first net lands so clones throw nets while piling on. */
export const MEEPO_FIRST_HIT_MS = 260;
export const MEEPO_MIN_HIT_INTERVAL_MS = 100;
export const MEEPO_HIT_JUMP_MS = 160;
export const MEEPO_HIT_FX_MS = 210;
/** Final tightening + sandbag collapse + clone retract (must stay <= 300ms). */
export const MEEPO_NET_TIGHTEN_MS = 140;
export const MEEPO_CLEANUP_MS = 240;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function clampMeepoClones(count: unknown): number {
  if (typeof count !== 'number' || !Number.isFinite(count)) return MEEPO_DEFAULT_CLONES;
  return Math.min(MEEPO_MAX_CLONES, Math.max(MEEPO_MIN_CLONES, Math.round(count)));
}

export function clampMeepoDurationMs(durationMs: unknown): number {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs)) {
    return MEEPO_DEFAULT_DURATION_MS;
  }
  return Math.min(
    MEEPO_MAX_CONFIG_DURATION_MS,
    Math.max(MEEPO_MIN_CONFIG_DURATION_MS, Math.round(durationMs)),
  );
}

/** Approach run duration (ms): 0 when distance <= 40px, otherwise eased within 140..360ms. */
export function meepoApproachMs(distancePx: number): number {
  if (!Number.isFinite(distancePx) || distancePx <= MEEPO_SKIP_APPROACH_PX) return 0;
  const extra = distancePx - MEEPO_SKIP_APPROACH_PX;
  return Math.round(clamp(MEEPO_APPROACH_MIN_MS + extra * 0.42, MEEPO_APPROACH_MIN_MS, MEEPO_APPROACH_MAX_MS));
}

/** Total gang-fight phase duration scaled by release charge and clamped to [800, configured]. */
export function meepoFightMs(configuredDurationMs: number, charge: number): number {
  const maxMs = clampMeepoDurationMs(configuredDurationMs);
  const c = Number.isFinite(charge) ? clamp(charge, 0, 1) : 1;
  return Math.round(clamp(Math.round(maxMs * c), MEEPO_MIN_FIGHT_MS, maxMs));
}

/** Number of attack rounds per clone from release charge. */
export function meepoRoundsForCharge(charge: number): 1 | 2 | 3 {
  const c = Number.isFinite(charge) ? clamp(charge, 0, 1) : 1;
  if (c >= 0.66) return 3;
  if (c >= 0.33) return 2;
  return 1;
}

export interface MeepoHitEvent {
  index: number;
  round: number;
  actorIndex: number;
  /** Time from start of gang-fight phase (ms) when the lunge begins. */
  atMs: number;
}

export interface MeepoSchedule {
  cloneCount: number;
  charge: number;
  fightMs: number;
  rounds: 1 | 2 | 3;
  moundMs: number;
  emergeStaggerMs: number;
  emergeDurationMs: number;
  netStartMs: number;
  netStaggerMs: number;
  netFlightMs: number;
  fightStartMs: number;
  availableWindowMs: number;
  hitIntervalMs: number;
  plannedHits: number;
  hits: MeepoHitEvent[];
  cleanupMs: number;
  finishAtMs: number;
  totalMs: number;
}

/**
 * Deterministic choreography schedule shared by overlay rendering and WebAudio SFX.
 * `charge >= 0.66` -> 3 rounds, `>= 0.33` -> 2 rounds, else 1 round.
 * Each round hits once per clone; interval is `max(100, availableWindow / hitCount)`,
 * and hits beyond the available window are truncated cleanly before cleanup.
 */
export function meepoHitSchedule(
  cloneCount: number,
  charge: number,
  fightMs: number,
): MeepoSchedule {
  const safeClones = clampMeepoClones(cloneCount);
  const safeCharge = Number.isFinite(charge) ? clamp(charge, 0, 1) : 1;
  const safeFightMs = Math.round(
    clamp(
      Number.isFinite(fightMs) ? fightMs : MEEPO_DEFAULT_DURATION_MS,
      MEEPO_MIN_FIGHT_MS,
      MEEPO_MAX_CONFIG_DURATION_MS,
    ),
  );
  const rounds = meepoRoundsForCharge(safeCharge);
  const moundMs = MEEPO_MOUND_MS;
  const emergeStaggerMs = MEEPO_EMERGE_STAGGER_MS;
  const emergeDurationMs = MEEPO_EMERGE_DURATION_MS;
  const netStartMs = moundMs + MEEPO_NET_START_OFFSET_MS;
  const netStaggerMs = MEEPO_NET_STAGGER_MS;
  const netFlightMs = MEEPO_NET_FLIGHT_MS;
  const cleanupMs = MEEPO_CLEANUP_MS;
  const fightStartMs = MEEPO_FIRST_HIT_MS;
  const finishAtMs = Math.max(fightStartMs + MEEPO_MIN_HIT_INTERVAL_MS, safeFightMs - cleanupMs);
  const availableWindowMs = Math.max(MEEPO_MIN_HIT_INTERVAL_MS, finishAtMs - fightStartMs);
  const plannedHits = safeClones * rounds;
  const hitIntervalMs = Math.max(
    MEEPO_MIN_HIT_INTERVAL_MS,
    Math.round(availableWindowMs / Math.max(1, plannedHits)),
  );

  const hits: MeepoHitEvent[] = [];
  for (let i = 0; i < plannedHits; i += 1) {
    const offset = i * hitIntervalMs;
    if (i > 0 && offset > availableWindowMs) break;
    hits.push({
      index: i,
      round: Math.floor(i / safeClones),
      actorIndex: i % safeClones,
      atMs: fightStartMs + offset,
    });
  }

  return {
    cloneCount: safeClones,
    charge: safeCharge,
    fightMs: safeFightMs,
    rounds,
    moundMs,
    emergeStaggerMs,
    emergeDurationMs,
    netStartMs,
    netStaggerMs,
    netFlightMs,
    fightStartMs,
    availableWindowMs,
    hitIntervalMs,
    plannedHits,
    hits,
    cleanupMs,
    finishAtMs,
    totalMs: safeFightMs,
  };
}
