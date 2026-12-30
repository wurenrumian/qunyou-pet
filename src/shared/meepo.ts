/**
 * Pure scheduling and timing helpers for the "群殴（米波）" (`meepo`) long-press mode.
 * Shared by main (approach/fight durations), overlay (mounds/clones/nets/hits/cleanup)
 * and renderer WebAudio synth (`synth-sfx.ts`) so audio and visuals stay strictly on-beat.
 */

/** Default for the persisted meepo Gopher-face setting (white eyes + buck teeth on). */
export const MEEPO_GOPHER_ENABLED_DEFAULT = true;

export function normalizeMeepoGopherEnabled(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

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

/** Opening Earthbind net thrown by the real pig from home before it dashes over. */
export const MEEPO_OPENING_NET_FLIGHT_MS = 280;
/** Brief settle after the opening net snares the sandbag so the root registers before dashing. */
export const MEEPO_SNARE_HOLD_MS = 50;
/** Time from release (ms) when the real pig begins moving toward the snared target. */
export const MEEPO_MOVE_START_MS = MEEPO_OPENING_NET_FLIGHT_MS + MEEPO_SNARE_HOLD_MS;

/** Overlay choreography stage durations (ms), relative to the real pig's arrival at the target. */
export const MEEPO_POOF_CHANNEL_MS = 180;
/** Legacy alias kept equal to the Poof channel duration. */
export const MEEPO_MOUND_MS = MEEPO_POOF_CHANNEL_MS;
export const MEEPO_EMERGE_STAGGER_MS = 45;
export const MEEPO_EMERGE_DURATION_MS = 140;
export const MEEPO_NET_START_OFFSET_MS = 190;
export const MEEPO_NET_STAGGER_MS = 60;
/** Fixed cadence (ms) between consecutive round-robin chain-net throws (0.7s). */
export const MEEPO_NET_INTERVAL_MS = 700;
export const MEEPO_NET_FLIGHT_MS = 280;
/** First lunge starts right as clones finish Poofing in around the snared sandbag. */
export const MEEPO_FIRST_HIT_MS = 320;
export const MEEPO_MIN_HIT_INTERVAL_MS = 100;
export const MEEPO_HIT_JUMP_MS = 160;
export const MEEPO_HIT_FX_MS = 210;
/** Final tightening + sandbag collapse + clone Poof-out (must stay <= 300ms). */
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

export interface MeepoPoint {
  x: number;
  y: number;
}

export interface MeepoBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MeepoActorPlacement {
  index: number;
  /** Actor centre in the same coordinate space as the layout bounds. */
  x: number;
  y: number;
  /** Unit vector from the actor toward the sandbag centre. */
  dirX: number;
  dirY: number;
  faceRight: boolean;
}

export interface MeepoFightLayout {
  center: MeepoPoint;
  cloneSize: number;
  ringRadius: number;
  /** Index 0 is the real pig; indices 1..cloneCount are the summoned clones. */
  actors: MeepoActorPlacement[];
}

/** Ring angles around the sandbag: actor 0 (real pig) starts at the top-left corner when 4+ surround. */
export function meepoRingAngles(actorCount: number): number[] {
  const count = Math.max(1, Math.round(actorCount));
  if (count === 1) return [Math.PI / 2];
  if (count === 2) return [Math.PI, 0];
  if (count === 4) return [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
  const angles: number[] = [];
  for (let i = 0; i < count; i += 1) {
    angles.push(-Math.PI / 2 + (i * Math.PI * 2) / count);
  }
  return angles;
}

/**
 * Deterministic arena layout shared by main (real pig window placement/lunges) and the
 * overlay (same-size clone ring), so the real pig and its clones surround the exact same
 * point. `cloneCount` is the number of summoned clones; the real pig adds one more actor.
 */
export function meepoFightLayout(
  cloneCount: unknown,
  unitRaw: number,
  bounds: MeepoBounds,
  target: MeepoPoint,
): MeepoFightLayout {
  const clones = clampMeepoClones(cloneCount);
  const actorCount = clones + 1;
  const unit = clamp(Number.isFinite(unitRaw) ? unitRaw : 1, 0.7, 1.3);
  // Clones match the real pig's on-screen size (the pet stage draws the pig at 188px @100%).
  const cloneSize = clamp(Math.round(188 * unit), 120, 250);
  const ringRadius = Math.round(cloneSize * 0.72);
  // Keep the whole ring of same-size pigs inside the display around the target point.
  const padX = Math.max(70, ringRadius * 0.9 + cloneSize * 0.5);
  const padY = Math.max(70, ringRadius + cloneSize * 0.5);
  const safePadX = Math.min(padX, Math.max(4, bounds.width / 2 - 4));
  const safePadY = Math.min(padY, Math.max(4, bounds.height / 2 - 4));
  const center: MeepoPoint = {
    x: clamp(
      target.x,
      bounds.x + safePadX,
      Math.max(bounds.x + safePadX, bounds.x + bounds.width - safePadX),
    ),
    y: clamp(
      target.y,
      bounds.y + safePadY,
      Math.max(bounds.y + safePadY, bounds.y + bounds.height - safePadY),
    ),
  };
  const angles = meepoRingAngles(actorCount);
  const edge = cloneSize * 0.42;
  const minX = bounds.x + Math.min(edge, bounds.width / 2);
  const maxX = Math.max(minX, bounds.x + bounds.width - edge);
  const minY = bounds.y + Math.min(edge, bounds.height / 2);
  const maxY = Math.max(minY, bounds.y + bounds.height - edge);
  const actors: MeepoActorPlacement[] = angles.map((angle, index) => {
    const x = clamp(center.x + Math.cos(angle) * ringRadius, minX, maxX);
    const y = clamp(center.y + Math.sin(angle) * ringRadius, minY, maxY);
    const dx = center.x - x;
    const dy = center.y - y;
    const len = Math.hypot(dx, dy) || 1;
    return { index, x, y, dirX: dx / len, dirY: dy / len, faceRight: dx > 6 };
  });
  return { center, cloneSize, ringRadius, actors };
}

/** Approach run duration (ms): 0 when distance <= 40px, otherwise eased within 140..360ms. */
export function meepoApproachMs(distancePx: number): number {
  if (!Number.isFinite(distancePx) || distancePx <= MEEPO_SKIP_APPROACH_PX) return 0;
  const extra = distancePx - MEEPO_SKIP_APPROACH_PX;
  return Math.round(clamp(MEEPO_APPROACH_MIN_MS + extra * 0.42, MEEPO_APPROACH_MIN_MS, MEEPO_APPROACH_MAX_MS));
}

export interface MeepoOpeningTimeline {
  openingNetFlightMs: number;
  snareHoldMs: number;
  moveStartMs: number;
  approachMs: number;
  arriveAtMs: number;
  castFaceRight: boolean;
}

/**
 * Deterministic opening-phase timing shared by main (`pet-window.ts`) and overlay (`meepo-fx.ts`):
 * 1) Real pig throws the opening Earthbind net from `origin` to `center` (`0..280ms`).
 * 2) Brief snare beat (`280..330ms`) so the root registers visually.
 * 3) Real pig runs from `origin` to `realSlot` (`330..330+approachMs`), then triggers Poof + fight.
 */
export function meepoOpeningTimeline(
  origin: MeepoPoint,
  realSlot: MeepoPoint,
  center: MeepoPoint,
  fallbackFaceRight: boolean,
): MeepoOpeningTimeline {
  const dist = Math.hypot(realSlot.x - origin.x, realSlot.y - origin.y);
  const approachMs = meepoApproachMs(dist);
  const dxCenter = center.x - origin.x;
  const castFaceRight = Math.abs(dxCenter) >= 6 ? dxCenter > 0 : fallbackFaceRight;
  return {
    openingNetFlightMs: MEEPO_OPENING_NET_FLIGHT_MS,
    snareHoldMs: MEEPO_SNARE_HOLD_MS,
    moveStartMs: MEEPO_MOVE_START_MS,
    approachMs,
    arriveAtMs: MEEPO_MOVE_START_MS + approachMs,
    castFaceRight,
  };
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

export interface MeepoNetEvent {
  index: number;
  round: number;
  actorIndex: number;
  /** Time from start of gang-fight phase (ms) when the net is thrown. */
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
  /** Round-robin net throws (one per clone) spread across the fight before cleanup. */
  netEvents: MeepoNetEvent[];
  cleanupMs: number;
  finishAtMs: number;
  totalMs: number;
}

/**
 * Deterministic choreography schedule shared by overlay rendering and WebAudio SFX.
 * `cloneCount` is the number of fighters sharing the ring; callers that include the real pig
 * pass the total attacker count (real pig + summoned clones).
 * `charge >= 0.66` -> 3 rounds, `>= 0.33` -> 2 rounds, else 1 round.
 * Each round hits once per clone; interval is `max(100, availableWindow / hitCount)`,
 * and hits beyond the available window are truncated cleanly before cleanup.
 * Each clone takes its turn throwing one net (`netEvents`, round-robin actor order),
 * spread evenly between `netStartMs` and the last moment a net can land before cleanup.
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
  const moundMs = MEEPO_POOF_CHANNEL_MS;
  const emergeStaggerMs = MEEPO_EMERGE_STAGGER_MS;
  const emergeDurationMs = MEEPO_EMERGE_DURATION_MS;
  const netStaggerMs = MEEPO_NET_STAGGER_MS;
  const netFlightMs = MEEPO_NET_FLIGHT_MS;
  const cleanupMs = MEEPO_CLEANUP_MS;
  const fightStartMs = Math.min(MEEPO_FIRST_HIT_MS, Math.max(240, safeFightMs - cleanupMs - MEEPO_MIN_HIT_INTERVAL_MS));
  // First follow-up chain-net fires once beating starts and at least 0.7s after the opening net.
  const netStartMs = Math.max(
    fightStartMs + 50,
    MEEPO_NET_INTERVAL_MS - MEEPO_MOVE_START_MS,
  );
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

  const netEvents: MeepoNetEvent[] = [];
  for (let i = 0; ; i += 1) {
    const atMs = netStartMs + i * MEEPO_NET_INTERVAL_MS;
    if (atMs + netFlightMs > finishAtMs) break;
    // Actor 0 already threw the opening Earthbind net; clones start the follow-up chain-net rotation.
    const actorIndex = safeClones > 1 ? (i + 1) % safeClones : 0;
    netEvents.push({
      index: i,
      round: Math.floor(i / safeClones),
      actorIndex,
      atMs,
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
    netEvents,
    cleanupMs,
    finishAtMs,
    totalMs: safeFightMs,
  };
}
