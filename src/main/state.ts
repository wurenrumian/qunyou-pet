import fs from 'node:fs';
import path from 'node:path';
import type { Display, Rectangle } from 'electron';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_EDGE_DEFAULT,
  CHARGE_BURST_FOOD_RATIO_DEFAULT,
  CHARGE_BURST_FOOD_RATIO_MAX,
  CHARGE_BURST_FOOD_RATIO_MIN,
  CHARGE_BURST_FOODS_DEFAULT,
  DOCK_BUBBLE_ENABLED_DEFAULT,
  DOCK_MOTION_ENABLED_DEFAULT,
  EDGE_PEEK_SCALE_DEFAULT,
  EDGE_PEEK_SCALE_MAX,
  EDGE_PEEK_SCALE_MIN,
  FOLLOW_KEYBOARD_STYLE_DEFAULT,
  COMBO_LABEL_MAX,
  COMBO_LIMIT,
  COMBO_STEPS_MAX,
  COMBO_STEP_EXTRAS_MAX,
  COMBO_STEP_EXTRA_LIMITS,
  COMBO_WAIT_MS_MAX,
  COMBO_WAIT_MS_MIN,
  FEED_FOOD_DEFAULT,
  FOOD_IDS,
  HEART_COUNT_DEFAULT,
  HEART_COUNT_MAX,
  HEART_COUNT_MIN,
  LONG_PRESS_MODE_DEFAULT,
  LONG_PRESS_POOL_DEFAULT,
  LONG_PRESS_TUNING_DEFAULTS,
  LOCK_SCREEN_COUNT_DEFAULT,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  MENU_SELECTABLE_ACTIONS,
  isBuiltinMacroId,
  isChargeBurstEdgeMode,
  isChargeBurstMode,
  isComboEffect,
  isFeedFoodChoice,
  isFollowKeyboardStyle,
  isFoodId,
  isHeartStyle,
  isLongPressMode,
  isMenuAction,
  isQuickMusicMode,
  isThemePreference,
  THEME_PREFERENCE_DEFAULT,
  isRandomIdleAction,
  isRoundAction,
  normalizeLongPressPool,
  normalizeLongPressTuning,
  PET_ACTIONS,
  PET_SCALE_DEFAULT,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  PET_SCALE_STEP,
  QUICK_MUSIC_MODE_DEFAULT,
  RANDOM_IDLE_ACTIONS,
  RANDOM_IDLE_ACTIONS_DEFAULT,
  RANDOM_IDLE_ENABLED_DEFAULT,
  RANDOM_IDLE_MAX_SEC_DEFAULT,
  RANDOM_IDLE_MIN_SEC_DEFAULT,
  RANDOM_IDLE_SEC_MAX,
  RANDOM_IDLE_SEC_MIN,
  ROUND_ACTION_IDS,
  type ActionRounds,
  type ChargeBurstEdgeMode,
  type ChargeBurstMode,
  type BubbleMountId,
  type ComboAction,
  type ComboStep,
  type ComboStepExtra,
  type CustomBubbleLine,
  type EdgeDockSide,
  type FeedFoodChoice,
  type FollowKeyboardStyle,
  type FoodId,
  type HeartStyle,
  type LongPressEffectMode,
  type LongPressMode,
  type LongPressTuning,
  type MenuAction,
  type QuickMusicMode,
  type ThemePreference,
  type RandomIdleAction,
} from '../shared/types';
import {
  localDateKey,
  normalizeCustomTitle,
  normalizePetXp,
  normalizeXpCooldowns,
  normalizeXpDailyDate,
  normalizeXpDailyGain,
  type XpCooldowns,
} from '../shared/progression';
import { normalizeAccessories, type AccessoryId } from '../shared/accessories';
import {
  EXPRESSION_ENABLED_DEFAULT,
  clampExpressionDuration,
  expressionIdFromMacroId,
  isExpressionId,
  normalizeExpressionDuration,
  normalizeExpressionEnabled,
} from '../shared/expressions';
import {
  MUSIC_LOOP_DEFAULT,
  MUSIC_TRACK_DEFAULT,
  MUSIC_VOLUME_DEFAULT,
  MUSIC_HEADPHONES_DEFAULT,
  MUSIC_NOTES_DEFAULT,
  MUSIC_QUICK_HOVER_DEFAULT,
  MUSIC_RANDOM_POOL_DEFAULT,
  isLegacyDefaultMusicRandomPool,
  normalizeMusicHeadphones,
  normalizeMusicLoop,
  normalizeMusicMuted,
  normalizeMusicNotes,
  normalizeMusicQuickHover,
  normalizeMusicRandomPool,
  normalizeMusicTrackId,
  normalizeMusicVolume,
  normalizeUnlockedTracks,
  type MusicHeadphonesMode,
  type MusicLoopMode,
  type MusicTrackId,
} from '../shared/music';
import { MEEPO_GOPHER_ENABLED_DEFAULT, normalizeMeepoGopherEnabled } from '../shared/meepo';
import {
  BUBBLE_CHANCE_DEFAULT,
  BUBBLE_ENABLED_DEFAULT,
  BUBBLE_MIX_BUILTIN_DEFAULT,
  SFX_ENABLED_DEFAULT,
  VOICE_ENABLED_DEFAULT,
  VOICE_MUTED_DEFAULT,
  VOICE_VOLUME_DEFAULT,
  isBubbleMountId,
  isComboSoundId,
  normalizeBubbleChance,
  normalizeBubbleCustomLines,
  normalizeBubbleEnabled,
  normalizeBubbleMixBuiltin,
  normalizeDisabledBuiltinLines,
  normalizeDisabledBubbleMounts,
  normalizeSfxEnabled,
  normalizeVoiceEnabled,
  normalizeVoiceMuted,
  normalizeVoiceVolume,
  validateBubbleLine,
} from '../shared/bubble';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface PersistedState {
  position: Point | null;
  menuActions: MenuAction[] | null;
  autoWalk: boolean | null;
  autoCheckUpdate: boolean | null;
  followClick: boolean | null;
  followKeyboard: boolean | null;
  followKeyboardStyle: FollowKeyboardStyle | null;
  mirror: boolean | null;
  petScale: number | null;
  heartStyle: HeartStyle | null;
  heartCount: number | null;
  actionRounds: ActionRounds | null;
  longPressMode: LongPressMode | null;
  longPressPool: LongPressEffectMode[];
  longPressTuning: LongPressTuning | null;
  meepoGopherEnabled: boolean | null;
  chargeBurstMode: ChargeBurstMode | null;
  chargeBurstFoods: FoodId[] | null;
  chargeBurstFoodRatio: number | null;
  chargeBurstEdgeMode: ChargeBurstEdgeMode | null;
  feedFood: FeedFoodChoice | null;
  combos: ComboAction[] | null;
  menuMacros: string[] | null;
  edgeDocked: EdgeDockSide | null;
  lockScreenCount: number | null;
  edgePeekScale: number | null;
  dockMotionEnabled: boolean | null;
  dockBubbleEnabled: boolean | null;
  randomIdleEnabled: boolean | null;
  randomIdleActions: RandomIdleAction[] | null;
  randomIdleMinSec: number | null;
  randomIdleMaxSec: number | null;
  /** Growth / title progression. Missing or corrupt values fall back to 0 / ''. */
  petXp: number;
  customTitle: string;
  xpDailyDate: string | null;
  xpDailyGain: number | null;
  xpCooldowns: XpCooldowns | null;
  levelModifierUnlocked: boolean;
  musicTrack: MusicTrackId | null;
  musicVolume: number | null;
  musicMuted: boolean | null;
  musicLoop: MusicLoopMode | null;
  musicNotes: boolean | null;
  musicQuickHover: boolean | null;
  themePreference: ThemePreference | null;
  quickMusicMode: QuickMusicMode | null;
  musicHeadphones: MusicHeadphonesMode | null;
  musicRandomPool: MusicTrackId[] | null;
  unlockedTracks: MusicTrackId[];
  accessories: AccessoryId[] | null;
  expressionEnabled: boolean | null;
  expressionDurationMs: number | null;
  bubbleEnabled: boolean | null;
  bubbleChance: number | null;
  bubbleCustomLines: CustomBubbleLine[] | null;
  bubbleMixBuiltin: boolean | null;
  bubbleDisabledMounts: BubbleMountId[] | null;
  bubbleDisabledLines: string[] | null;
  voiceEnabled: boolean | null;
  sfxEnabled: boolean | null;
  voiceVolume: number | null;
  voiceMuted: boolean | null;
}

export { normalizeLongPressPool };

export function normalizeLongPressMode(value: unknown): LongPressMode | null {
  return isLongPressMode(value) ? value : null;
}

/** Keep valid, unique food ids in canonical order; an explicit [] means "no food". */
export function normalizeChargeBurstFoods(value: unknown): FoodId[] | null {
  if (!Array.isArray(value)) return null;
  const picked = new Set(value.filter(isFoodId));
  return FOOD_IDS.filter((food) => picked.has(food));
}

export function normalizeChargeBurstFoodRatio(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < CHARGE_BURST_FOOD_RATIO_MIN ||
    value > CHARGE_BURST_FOOD_RATIO_MAX
  ) {
    return null;
  }
  return value;
}

export function normalizeChargeBurstEdgeMode(value: unknown): ChargeBurstEdgeMode | null {
  return isChargeBurstEdgeMode(value) ? value : null;
}

export function normalizeFeedFood(value: unknown): FeedFoodChoice | null {
  return isFeedFoodChoice(value) ? value : null;
}

export function normalizeEdgeDocked(value: unknown): EdgeDockSide | null {
  return value === 'left' || value === 'right' ? value : null;
}

export function normalizeEdgePeekScale(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < EDGE_PEEK_SCALE_MIN ||
    value > EDGE_PEEK_SCALE_MAX
  ) {
    return null;
  }
  return value;
}

function normalizeComboStepExtras(rawExtras: unknown, legacyEffect: unknown): ComboStepExtra[] {
  const out: ComboStepExtra[] = [];
  const fxSeen = new Set<string>();
  const counts = { fx: 0, expression: 0, bubble: 0, sound: 0 };

  const pushExtra = (item: unknown): void => {
    if (out.length >= COMBO_STEP_EXTRAS_MAX) return;
    if (typeof item !== 'object' || item === null) return;
    const raw = item as Record<string, unknown>;
    if (raw.kind === 'fx') {
      if (!isComboEffect(raw.effect)) return;
      if (fxSeen.has(raw.effect) || counts.fx >= COMBO_STEP_EXTRA_LIMITS.fx) return;
      fxSeen.add(raw.effect);
      counts.fx += 1;
      out.push({ kind: 'fx', effect: raw.effect });
      return;
    }
    if (raw.kind === 'expression') {
      if (!isExpressionId(raw.id) || counts.expression >= COMBO_STEP_EXTRA_LIMITS.expression) return;
      counts.expression += 1;
      if (typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs)) {
        out.push({
          kind: 'expression',
          id: raw.id,
          durationMs: clampExpressionDuration(raw.durationMs, raw.durationMs),
        });
      } else {
        out.push({ kind: 'expression', id: raw.id });
      }
      return;
    }
    if (raw.kind === 'bubble') {
      if (counts.bubble >= COMBO_STEP_EXTRA_LIMITS.bubble) return;
      if (raw.mode === 'mount' && isBubbleMountId(raw.mount)) {
        counts.bubble += 1;
        out.push({ kind: 'bubble', mode: 'mount', mount: raw.mount });
      } else if (raw.mode === 'text' && typeof raw.text === 'string') {
        const checked = validateBubbleLine(raw.text);
        if (!checked.ok) return;
        counts.bubble += 1;
        out.push({ kind: 'bubble', mode: 'text', text: checked.value });
      }
      return;
    }
    if (raw.kind === 'sound') {
      if (!isComboSoundId(raw.id) || counts.sound >= COMBO_STEP_EXTRA_LIMITS.sound) return;
      counts.sound += 1;
      out.push({ kind: 'sound', id: raw.id });
    }
  };

  if (Array.isArray(rawExtras)) {
    for (const entry of rawExtras) pushExtra(entry);
  }
  // Idempotent migration of legacy `step.effect` into `extras`.
  if (isComboEffect(legacyEffect)) {
    pushExtra({ kind: 'fx', effect: legacyEffect });
  }
  return out;
}

function normalizeComboStep(raw: unknown, index: number, seen: Set<string>): ComboStep | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const step = raw as Record<string, unknown>;
  let id =
    typeof step.id === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(step.id)
      ? step.id
      : `step-${index + 1}-${Math.random().toString(36).slice(2, 7)}`;
  if (seen.has(id)) id = `${id}-${index + 1}`;
  seen.add(id);
  const extras = normalizeComboStepExtras(step.extras, step.effect);
  const base = extras.length > 0 ? { id, extras } : { id };
  if (step.type === 'charge' || step.type === 'lockScreen') {
    return { ...base, type: step.type };
  }
  if (step.type === 'wait') {
    if (typeof step.durationMs !== 'number' || !Number.isFinite(step.durationMs)) return null;
    const durationMs = Math.min(
      COMBO_WAIT_MS_MAX,
      Math.max(COMBO_WAIT_MS_MIN, Math.round(step.durationMs)),
    );
    return { ...base, type: 'wait', durationMs };
  }
  if (step.type === 'feed') {
    const food = normalizeFeedFood(step.food);
    return food ? { ...base, type: 'feed', food } : null;
  }
  if (step.type === 'action') {
    // The old 鼓劲 (turn) action was replaced by 拱一下 (ram).
    const migrated = step.action === 'turn' ? 'ram' : step.action;
    if (
      typeof migrated !== 'string' ||
      !(PET_ACTIONS as readonly string[]).includes(migrated)
    ) {
      return null;
    }
    return {
      ...base,
      type: 'action',
      action: migrated as (typeof PET_ACTIONS)[number],
    };
  }
  return null;
}

/** Keep valid combo definitions; malformed steps are dropped and labels/lengths capped. */
export function normalizeCombos(raw: unknown): ComboAction[] | null {
  if (!Array.isArray(raw)) return null;
  const combos: ComboAction[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (combos.length >= COMBO_LIMIT) break;
    if (typeof item !== 'object' || item === null) continue;
    const combo = item as Record<string, unknown>;
    const id =
      typeof combo.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(combo.id) ? combo.id : '';
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    const rawLabel = typeof combo.label === 'string' ? combo.label.trim() : '';
    const label = (rawLabel || '我的组合').slice(0, COMBO_LABEL_MAX);
    const stepsRaw = Array.isArray(combo.steps) ? combo.steps : [];
    const seenStepIds = new Set<string>();
    const steps: ComboStep[] = [];
    for (let i = 0; i < stepsRaw.length && steps.length < COMBO_STEPS_MAX; i += 1) {
      const step = normalizeComboStep(stepsRaw[i], i, seenStepIds);
      if (step) steps.push(step);
    }
    combos.push({ id, label, steps });
  }
  return combos;
}

/** Ring macros must reference a built-in macro, an expression preset, or an existing combo. */
export function normalizeMenuMacros(
  raw: unknown,
  combos: readonly ComboAction[],
): string[] | null {
  if (!Array.isArray(raw)) return null;
  const comboIds = new Set(combos.map((combo) => combo.id));
  const seen = new Set<string>();
  const macros: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string' || seen.has(value) || macros.length >= MENU_ACTION_LIMIT) continue;
    const valid =
      isBuiltinMacroId(value) ||
      expressionIdFromMacroId(value) !== null ||
      (value.startsWith('combo:') && comboIds.has(value.slice('combo:'.length)));
    if (!valid) continue;
    seen.add(value);
    macros.push(value);
  }
  return macros;
}

export function normalizeRandomIdleEnabled(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

/** Keep valid, unique idle-safe actions in canonical order; empty/invalid pools fall back. */
export function normalizeRandomIdleActions(value: unknown): RandomIdleAction[] | null {
  if (!Array.isArray(value)) return null;
  const picked = new Set(
    value
      .map((id) => (id === 'turn' ? 'ram' : id))
      .filter(isRandomIdleAction),
  );
  const ordered = RANDOM_IDLE_ACTIONS.filter((action) => picked.has(action));
  return ordered.length ? ordered : null;
}

/** Round and clamp an interval bound to [RANDOM_IDLE_SEC_MIN, RANDOM_IDLE_SEC_MAX]. */
export function normalizeRandomIdleSeconds(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.min(RANDOM_IDLE_SEC_MAX, Math.max(RANDOM_IDLE_SEC_MIN, Math.round(value)));
}

/** Normalize a min/max pair; missing or invalid bounds fall back and an inverted range is swapped. */
export function normalizeRandomIdleInterval(
  minRaw: unknown,
  maxRaw: unknown,
): { min: number; max: number } {
  let min = normalizeRandomIdleSeconds(minRaw) ?? RANDOM_IDLE_MIN_SEC_DEFAULT;
  let max = normalizeRandomIdleSeconds(maxRaw) ?? RANDOM_IDLE_MAX_SEC_DEFAULT;
  if (min > max) [min, max] = [max, min];
  return { min, max };
}

function normalizeLockScreenCount(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < LOCK_SCREEN_COUNT_MIN ||
    value > LOCK_SCREEN_COUNT_MAX
  ) {
    return null;
  }
  return value;
}

export function normalizePetScale(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const stepped = Math.round(value / PET_SCALE_STEP) * PET_SCALE_STEP;
  return Math.min(PET_SCALE_MAX, Math.max(PET_SCALE_MIN, stepped));
}

export function normalizeHeartStyle(value: unknown): HeartStyle | null {
  return isHeartStyle(value) ? value : null;
}

export function normalizeHeartCount(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < HEART_COUNT_MIN ||
    value > HEART_COUNT_MAX
  ) {
    return null;
  }
  return value;
}

function normalizeActionRounds(raw: unknown): ActionRounds | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const rounds: ActionRounds = {};
  for (const action of ROUND_ACTION_IDS) {
    // The old 鼓劲 (turn) action was replaced by 拱一下 (ram).
    const value = action === 'ram' ? (source[action] ?? source.turn) : source[action];
    if (!isRoundAction(action) || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const count = Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, Math.round(value)));
    if (count > 1) rounds[action] = count;
  }
  return Object.keys(rounds).length ? rounds : null;
}

/** Keep only real, unique ring actions in the canonical ring order. */
function normalizeMenuActions(raw: unknown): MenuAction[] | null {
  if (!Array.isArray(raw)) return null;
  // Old "angry" and removed 鼓劲 (turn) ring slots become 拱一下 (ram).
  const migrated = raw.map((value) => (value === 'angry' || value === 'turn' ? 'ram' : value));
  const picked = new Set(migrated.filter(isMenuAction));
  if (picked.size === 0) return null;
  return MENU_SELECTABLE_ACTIONS.filter((action) => picked.has(action)).slice(0, MENU_ACTION_LIMIT);
}

export interface SaveableAppState {
  position: Point;
  menuActions: readonly MenuAction[];
  autoWalk: boolean;
  autoCheckUpdate?: boolean;
  followClick: boolean;
  followKeyboard?: boolean;
  followKeyboardStyle?: FollowKeyboardStyle;
  mirror: boolean;
  petScale: number;
  heartStyle: HeartStyle;
  heartCount: number;
  actionRounds: ActionRounds;
  longPressMode: LongPressMode;
  longPressPool: readonly LongPressEffectMode[];
  longPressTuning: LongPressTuning;
  meepoGopherEnabled?: boolean;
  chargeBurstMode: ChargeBurstMode;
  chargeBurstFoods: readonly FoodId[];
  chargeBurstFoodRatio: number;
  chargeBurstEdgeMode: ChargeBurstEdgeMode;
  feedFood: FeedFoodChoice;
  combos: readonly ComboAction[];
  menuMacros: readonly string[];
  edgeDocked: EdgeDockSide | null;
  lockScreenCount: number;
  edgePeekScale?: number;
  dockMotionEnabled?: boolean;
  dockBubbleEnabled?: boolean;
  randomIdleEnabled: boolean;
  randomIdleActions: readonly RandomIdleAction[];
  randomIdleMinSec: number;
  randomIdleMaxSec: number;
  petXp?: number;
  customTitle?: string;
  xpDailyDate?: string | null;
  xpDailyGain?: number;
  xpCooldowns?: XpCooldowns | null;
  levelModifierUnlocked?: boolean;
  musicTrack: MusicTrackId;
  musicVolume: number;
  musicMuted: boolean;
  musicLoop: MusicLoopMode;
  musicNotes?: boolean;
  musicQuickHover?: boolean;
  themePreference?: ThemePreference;
  quickMusicMode?: QuickMusicMode;
  musicHeadphones?: MusicHeadphonesMode;
  musicRandomPool?: readonly MusicTrackId[];
  unlockedTracks?: readonly string[];
  accessories?: readonly AccessoryId[];
  expressionEnabled?: boolean;
  expressionDurationMs?: number | null;
  bubbleEnabled?: boolean;
  bubbleChance?: number;
  bubbleCustomLines?: readonly CustomBubbleLine[];
  bubbleMixBuiltin?: boolean;
  bubbleDisabledMounts?: readonly BubbleMountId[];
  bubbleDisabledLines?: readonly string[];
  voiceEnabled?: boolean;
  sfxEnabled?: boolean;
  voiceVolume?: number;
  voiceMuted?: boolean;
}

export type StrictLoadResult =
  | { ok: true; state: PersistedState }
  | { ok: false; reason: 'missing' | 'corrupt'; error?: string };

export function defaultPersistedState(): PersistedState {
  return {
    position: null,
    menuActions: null,
    autoWalk: null,
    autoCheckUpdate: null,
    followClick: null,
    followKeyboard: null,
    followKeyboardStyle: null,
    mirror: null,
    petScale: null,
    heartStyle: null,
    heartCount: null,
    actionRounds: null,
    longPressMode: null,
    longPressPool: [...LONG_PRESS_POOL_DEFAULT],
    longPressTuning: null,
    meepoGopherEnabled: null,
    chargeBurstMode: null,
    chargeBurstFoods: null,
    chargeBurstFoodRatio: null,
    chargeBurstEdgeMode: null,
    feedFood: null,
    combos: null,
    menuMacros: null,
    edgeDocked: null,
    lockScreenCount: null,
    edgePeekScale: null,
    dockMotionEnabled: null,
    dockBubbleEnabled: null,
    randomIdleEnabled: null,
    randomIdleActions: null,
    randomIdleMinSec: null,
    randomIdleMaxSec: null,
    petXp: 0,
    customTitle: '',
    xpDailyDate: null,
    xpDailyGain: null,
    xpCooldowns: null,
    levelModifierUnlocked: false,
    musicTrack: null,
    musicVolume: null,
    musicMuted: null,
    musicLoop: null,
    musicNotes: null,
    musicQuickHover: null,
    themePreference: null,
    quickMusicMode: null,
    musicHeadphones: null,
    musicRandomPool: null,
    unlockedTracks: [],
    accessories: null,
    expressionEnabled: null,
    expressionDurationMs: null,
    bubbleEnabled: null,
    bubbleChance: null,
    bubbleCustomLines: null,
    bubbleMixBuiltin: null,
    bubbleDisabledMounts: null,
    bubbleDisabledLines: null,
    voiceEnabled: null,
    sfxEnabled: null,
    voiceVolume: null,
    voiceMuted: null,
  };
}

/** Normalize an untrusted JSON object into a clean PersistedState record. */
export function normalizeStateRecord(input: unknown): PersistedState | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const position =
    typeof raw.x === 'number' &&
    Number.isFinite(raw.x) &&
    typeof raw.y === 'number' &&
    Number.isFinite(raw.y)
      ? { x: Math.round(raw.x), y: Math.round(raw.y) }
      : null;
  const idleInterval = normalizeRandomIdleInterval(raw.randomIdleMinSec, raw.randomIdleMaxSec);
  const rawRandomPool = normalizeMusicRandomPool(raw.musicRandomPool);
  const musicRandomPool =
    rawRandomPool && !isLegacyDefaultMusicRandomPool(rawRandomPool) ? rawRandomPool : null;
  const normalizedCombos = normalizeCombos(raw.combos);
  return {
    position,
    menuActions: normalizeMenuActions(raw.menuActions),
    autoWalk: typeof raw.autoWalk === 'boolean' ? raw.autoWalk : null,
    autoCheckUpdate: typeof raw.autoCheckUpdate === 'boolean' ? raw.autoCheckUpdate : null,
    followClick: typeof raw.followClick === 'boolean' ? raw.followClick : null,
    followKeyboard: typeof raw.followKeyboard === 'boolean' ? raw.followKeyboard : null,
    followKeyboardStyle: isFollowKeyboardStyle(raw.followKeyboardStyle)
      ? raw.followKeyboardStyle
      : null,
    mirror: typeof raw.mirror === 'boolean' ? raw.mirror : null,
    petScale: normalizePetScale(raw.petScale),
    heartStyle: normalizeHeartStyle(raw.heartStyle),
    heartCount: normalizeHeartCount(raw.heartCount),
    actionRounds: normalizeActionRounds(raw.actionRounds),
    longPressMode: isLongPressMode(raw.longPressMode) ? raw.longPressMode : null,
    longPressPool: normalizeLongPressPool(raw.longPressPool),
    longPressTuning: normalizeLongPressTuning(raw.longPressTuning),
    meepoGopherEnabled: normalizeMeepoGopherEnabled(raw.meepoGopherEnabled),
    chargeBurstMode: isChargeBurstMode(raw.chargeBurstMode) ? raw.chargeBurstMode : null,
    chargeBurstFoods: normalizeChargeBurstFoods(raw.chargeBurstFoods),
    chargeBurstFoodRatio: normalizeChargeBurstFoodRatio(raw.chargeBurstFoodRatio),
    chargeBurstEdgeMode: normalizeChargeBurstEdgeMode(raw.chargeBurstEdgeMode),
    feedFood: normalizeFeedFood(raw.feedFood),
    combos: normalizedCombos,
    menuMacros: normalizeMenuMacros(raw.menuMacros, normalizedCombos ?? []),
    edgeDocked: normalizeEdgeDocked(raw.edgeDocked),
    lockScreenCount: normalizeLockScreenCount(raw.lockScreenCount),
    edgePeekScale: normalizeEdgePeekScale(raw.edgePeekScale),
    dockMotionEnabled: typeof raw.dockMotionEnabled === 'boolean' ? raw.dockMotionEnabled : null,
    dockBubbleEnabled: typeof raw.dockBubbleEnabled === 'boolean' ? raw.dockBubbleEnabled : null,
    randomIdleEnabled: normalizeRandomIdleEnabled(raw.randomIdleEnabled),
    randomIdleActions: normalizeRandomIdleActions(raw.randomIdleActions),
    randomIdleMinSec: idleInterval.min,
    randomIdleMaxSec: idleInterval.max,
    petXp: normalizePetXp(raw.petXp),
    customTitle: normalizeCustomTitle(raw.customTitle),
    xpDailyDate: normalizeXpDailyDate(raw.xpDailyDate),
    xpDailyGain: normalizeXpDailyGain(raw.xpDailyGain),
    xpCooldowns: normalizeXpCooldowns(raw.xpCooldowns),
    levelModifierUnlocked: raw.levelModifierUnlocked === true,
    musicTrack: normalizeMusicTrackId(raw.musicTrack),
    musicVolume: normalizeMusicVolume(raw.musicVolume),
    musicMuted: normalizeMusicMuted(raw.musicMuted),
    musicLoop: normalizeMusicLoop(raw.musicLoop),
    musicNotes: normalizeMusicNotes(raw.musicNotes),
    musicQuickHover: normalizeMusicQuickHover(raw.musicQuickHover),
    themePreference: isThemePreference(raw.themePreference) ? raw.themePreference : null,
    quickMusicMode: isQuickMusicMode(raw.quickMusicMode) ? raw.quickMusicMode : null,
    musicHeadphones: normalizeMusicHeadphones(raw.musicHeadphones),
    musicRandomPool,
    unlockedTracks: normalizeUnlockedTracks(raw.unlockedTracks),
    accessories: normalizeAccessories(raw.accessories),
    expressionEnabled: normalizeExpressionEnabled(raw.expressionEnabled),
    expressionDurationMs: normalizeExpressionDuration(raw.expressionDurationMs),
    bubbleEnabled: normalizeBubbleEnabled(raw.bubbleEnabled),
    bubbleChance: normalizeBubbleChance(raw.bubbleChance),
    bubbleCustomLines: Array.isArray(raw.bubbleCustomLines)
      ? normalizeBubbleCustomLines(raw.bubbleCustomLines)
      : null,
    bubbleMixBuiltin: normalizeBubbleMixBuiltin(raw.bubbleMixBuiltin),
    bubbleDisabledMounts: Array.isArray(raw.bubbleDisabledMounts)
      ? normalizeDisabledBubbleMounts(raw.bubbleDisabledMounts)
      : null,
    bubbleDisabledLines: Array.isArray(raw.bubbleDisabledLines)
      ? normalizeDisabledBuiltinLines(raw.bubbleDisabledLines)
      : null,
    voiceEnabled: normalizeVoiceEnabled(raw.voiceEnabled),
    sfxEnabled: normalizeSfxEnabled(raw.sfxEnabled),
    voiceVolume: normalizeVoiceVolume(raw.voiceVolume),
    voiceMuted: normalizeVoiceMuted(raw.voiceMuted),
  };
}

/** Read persisted state while distinguishing missing files from corrupt JSON. */
export function loadAppStateStrict(file: string): StrictLoadResult {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (code === 'ENOENT') return { ok: false, reason: 'missing' };
    return {
      ok: false,
      reason: 'corrupt',
      error: error instanceof Error ? error.message : String(error),
    };
  }
  try {
    const parsed = JSON.parse(text) as unknown;
    const state = normalizeStateRecord(parsed);
    if (!state) return { ok: false, reason: 'corrupt', error: 'invalid state shape' };
    return { ok: true, state };
  } catch (error) {
    return {
      ok: false,
      reason: 'corrupt',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** Read persisted position + ring selection; missing/corrupt fields fall back independently. */
export function loadAppState(file: string): PersistedState {
  const result = loadAppStateStrict(file);
  return result.ok ? result.state : defaultPersistedState();
}

const ensuredStateDirs = new Set<string>();
const lastWrittenState = new Map<string, string>();
const pendingAsyncState = new Map<string, string>();
const activeAsyncWrites = new Set<string>();
const writeGenerations = new Map<string, number>();
let atomicWriteSeq = 0;

function bumpWriteGeneration(file: string): number {
  const next = (writeGenerations.get(file) ?? 0) + 1;
  writeGenerations.set(file, next);
  return next;
}

/** Drop cached serialized state so the next write is always flushed to disk. */
export function resetStateWriteCache(file?: string): void {
  if (file) {
    lastWrittenState.delete(file);
    pendingAsyncState.delete(file);
    bumpWriteGeneration(file);
    return;
  }
  lastWrittenState.clear();
  pendingAsyncState.clear();
  for (const key of writeGenerations.keys()) bumpWriteGeneration(key);
}

export function writeFileAtomicSync(file: string, serialized: string): void {
  const dir = path.dirname(file);
  if (!ensuredStateDirs.has(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    ensuredStateDirs.add(dir);
  }
  atomicWriteSeq += 1;
  const tmpFile = `${file}.${process.pid}.${atomicWriteSeq}.tmp`;
  try {
    fs.writeFileSync(tmpFile, serialized, 'utf8');
    fs.renameSync(tmpFile, file);
  } catch (error) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // Ignore cleanup errors.
    }
    throw error;
  }
}

async function writeFileAtomicAsync(
  file: string,
  serialized: string,
  generation: number,
): Promise<boolean> {
  const dir = path.dirname(file);
  if (!ensuredStateDirs.has(dir)) {
    await fs.promises.mkdir(dir, { recursive: true });
    ensuredStateDirs.add(dir);
  }
  if ((writeGenerations.get(file) ?? 0) !== generation) return false;
  atomicWriteSeq += 1;
  const tmpFile = `${file}.${process.pid}.${atomicWriteSeq}.tmp`;
  try {
    await fs.promises.writeFile(tmpFile, serialized, 'utf8');
    if ((writeGenerations.get(file) ?? 0) !== generation) {
      await fs.promises.unlink(tmpFile).catch(() => {});
      return false;
    }
    await fs.promises.rename(tmpFile, file);
    return true;
  } catch (error) {
    try {
      await fs.promises.unlink(tmpFile);
    } catch {
      // Ignore cleanup errors.
    }
    throw error;
  }
}

function drainAsyncWrite(file: string): void {
  if (activeAsyncWrites.has(file)) return;
  const serialized = pendingAsyncState.get(file);
  if (serialized === undefined) return;
  pendingAsyncState.delete(file);
  activeAsyncWrites.add(file);
  const generation = writeGenerations.get(file) ?? 0;
  void writeFileAtomicAsync(file, serialized, generation)
    .then((committed) => {
      if (committed) lastWrittenState.set(file, serialized);
    })
    .catch((error) => {
      console.error('[qunyou-pet] failed to save state:', error);
    })
    .finally(() => {
      activeAsyncWrites.delete(file);
      if (pendingAsyncState.has(file)) drainAsyncWrite(file);
    });
}

/** Serialize an app state object using the canonical normalized schema. */
export function serializeAppState(state: SaveableAppState): string {
  const idleInterval = normalizeRandomIdleInterval(state.randomIdleMinSec, state.randomIdleMaxSec);
  const normalizedCombos = normalizeCombos(state.combos) ?? [];
  return JSON.stringify(
    {
      x: Math.round(state.position.x),
      y: Math.round(state.position.y),
      menuActions: normalizeMenuActions(state.menuActions) ?? [],
      autoWalk: state.autoWalk,
      autoCheckUpdate: state.autoCheckUpdate ?? false,
      followClick: state.followClick,
      followKeyboard: state.followKeyboard ?? true,
      followKeyboardStyle: isFollowKeyboardStyle(state.followKeyboardStyle)
        ? state.followKeyboardStyle
        : FOLLOW_KEYBOARD_STYLE_DEFAULT,
      mirror: state.mirror,
      petScale: normalizePetScale(state.petScale) ?? PET_SCALE_DEFAULT,
      heartStyle: normalizeHeartStyle(state.heartStyle) ?? 'eyes',
      heartCount: normalizeHeartCount(state.heartCount) ?? HEART_COUNT_DEFAULT,
      actionRounds: normalizeActionRounds(state.actionRounds) ?? {},
      longPressMode: isLongPressMode(state.longPressMode)
        ? state.longPressMode
        : LONG_PRESS_MODE_DEFAULT,
      longPressPool: normalizeLongPressPool(state.longPressPool),
      longPressTuning: normalizeLongPressTuning(state.longPressTuning) ?? {
        ...LONG_PRESS_TUNING_DEFAULTS,
      },
      meepoGopherEnabled:
        normalizeMeepoGopherEnabled(state.meepoGopherEnabled) ?? MEEPO_GOPHER_ENABLED_DEFAULT,
      chargeBurstMode: isChargeBurstMode(state.chargeBurstMode) ? state.chargeBurstMode : 'random',
      chargeBurstFoods:
        normalizeChargeBurstFoods(state.chargeBurstFoods) ?? [...CHARGE_BURST_FOODS_DEFAULT],
      chargeBurstFoodRatio:
        normalizeChargeBurstFoodRatio(state.chargeBurstFoodRatio) ?? CHARGE_BURST_FOOD_RATIO_DEFAULT,
      chargeBurstEdgeMode:
        normalizeChargeBurstEdgeMode(state.chargeBurstEdgeMode) ?? CHARGE_BURST_EDGE_DEFAULT,
      feedFood: normalizeFeedFood(state.feedFood) ?? FEED_FOOD_DEFAULT,
      combos: normalizedCombos,
      menuMacros: normalizeMenuMacros(state.menuMacros, normalizedCombos) ?? [],
      edgeDocked: normalizeEdgeDocked(state.edgeDocked),
      lockScreenCount: normalizeLockScreenCount(state.lockScreenCount) ?? LOCK_SCREEN_COUNT_DEFAULT,
      edgePeekScale: normalizeEdgePeekScale(state.edgePeekScale) ?? EDGE_PEEK_SCALE_DEFAULT,
      dockMotionEnabled:
        typeof state.dockMotionEnabled === 'boolean'
          ? state.dockMotionEnabled
          : DOCK_MOTION_ENABLED_DEFAULT,
      dockBubbleEnabled:
        typeof state.dockBubbleEnabled === 'boolean'
          ? state.dockBubbleEnabled
          : DOCK_BUBBLE_ENABLED_DEFAULT,
      randomIdleEnabled:
        normalizeRandomIdleEnabled(state.randomIdleEnabled) ?? RANDOM_IDLE_ENABLED_DEFAULT,
      randomIdleActions:
        normalizeRandomIdleActions(state.randomIdleActions) ?? [...RANDOM_IDLE_ACTIONS_DEFAULT],
      randomIdleMinSec: idleInterval.min,
      randomIdleMaxSec: idleInterval.max,
      petXp: normalizePetXp(state.petXp),
      customTitle: normalizeCustomTitle(state.customTitle),
      xpDailyDate: normalizeXpDailyDate(state.xpDailyDate) ?? localDateKey(),
      xpDailyGain: normalizeXpDailyGain(state.xpDailyGain) ?? 0,
      xpCooldowns: normalizeXpCooldowns(state.xpCooldowns ?? {}) ?? {},
      levelModifierUnlocked: state.levelModifierUnlocked === true,
      musicTrack: normalizeMusicTrackId(state.musicTrack) ?? MUSIC_TRACK_DEFAULT,
      musicVolume: normalizeMusicVolume(state.musicVolume) ?? MUSIC_VOLUME_DEFAULT,
      musicMuted: normalizeMusicMuted(state.musicMuted) ?? false,
      musicLoop: normalizeMusicLoop(state.musicLoop) ?? MUSIC_LOOP_DEFAULT,
      musicNotes: normalizeMusicNotes(state.musicNotes) ?? MUSIC_NOTES_DEFAULT,
      musicQuickHover:
        normalizeMusicQuickHover(state.musicQuickHover) ?? MUSIC_QUICK_HOVER_DEFAULT,
      themePreference: isThemePreference(state.themePreference)
        ? state.themePreference
        : THEME_PREFERENCE_DEFAULT,
      quickMusicMode: isQuickMusicMode(state.quickMusicMode)
        ? state.quickMusicMode
        : QUICK_MUSIC_MODE_DEFAULT,
      musicHeadphones:
        normalizeMusicHeadphones(state.musicHeadphones) ?? MUSIC_HEADPHONES_DEFAULT,
      musicRandomPool:
        normalizeMusicRandomPool(state.musicRandomPool) ?? [...MUSIC_RANDOM_POOL_DEFAULT],
      unlockedTracks: normalizeUnlockedTracks(state.unlockedTracks),
      accessories: normalizeAccessories(state.accessories) ?? [],
      expressionEnabled:
        normalizeExpressionEnabled(state.expressionEnabled) ?? EXPRESSION_ENABLED_DEFAULT,
      expressionDurationMs: normalizeExpressionDuration(state.expressionDurationMs),
      bubbleEnabled: normalizeBubbleEnabled(state.bubbleEnabled) ?? BUBBLE_ENABLED_DEFAULT,
      bubbleChance: normalizeBubbleChance(state.bubbleChance) ?? BUBBLE_CHANCE_DEFAULT,
      bubbleCustomLines: normalizeBubbleCustomLines(state.bubbleCustomLines ?? []),
      bubbleMixBuiltin:
        normalizeBubbleMixBuiltin(state.bubbleMixBuiltin) ?? BUBBLE_MIX_BUILTIN_DEFAULT,
      bubbleDisabledMounts: normalizeDisabledBubbleMounts(state.bubbleDisabledMounts ?? []),
      bubbleDisabledLines: normalizeDisabledBuiltinLines(state.bubbleDisabledLines ?? []),
      voiceEnabled: normalizeVoiceEnabled(state.voiceEnabled) ?? VOICE_ENABLED_DEFAULT,
      sfxEnabled: normalizeSfxEnabled(state.sfxEnabled) ?? SFX_ENABLED_DEFAULT,
      voiceVolume: normalizeVoiceVolume(state.voiceVolume) ?? VOICE_VOLUME_DEFAULT,
      voiceMuted: normalizeVoiceMuted(state.voiceMuted) ?? VOICE_MUTED_DEFAULT,
    },
    null,
    2,
  );
}

export function saveAppStateSerialized(file: string, serialized: string, sync = false): void {
  try {
    if (lastWrittenState.get(file) === serialized && !pendingAsyncState.has(file)) return;
    if (sync) {
      pendingAsyncState.delete(file);
      bumpWriteGeneration(file);
      writeFileAtomicSync(file, serialized);
      lastWrittenState.set(file, serialized);
      return;
    }
    pendingAsyncState.set(file, serialized);
    drainAsyncWrite(file);
  } catch (error) {
    console.error('[qunyou-pet] failed to save state:', error);
  }
}

export function saveAppState(file: string, state: SaveableAppState, sync = false): void {
  let serialized: string;
  try {
    serialized = serializeAppState(state);
  } catch (error) {
    console.error('[qunyou-pet] failed to save state:', error);
    return;
  }
  saveAppStateSerialized(file, serialized, sync);
}

/** Bottom-right corner of the primary work area, with a small margin. */
export function defaultPosition(workArea: Rectangle, size: Size): Point {
  return {
    x: Math.round(workArea.x + workArea.width - size.width - 24),
    y: Math.round(workArea.y + workArea.height - size.height - 12),
  };
}

/** Clamp a window position inside one display's work area (DIP coordinates). */
export function clampToDisplay(display: Display, x: number, y: number, size: Size): Point {
  const { workArea } = display;
  return {
    x: Math.round(Math.min(Math.max(x, workArea.x), workArea.x + Math.max(0, workArea.width - size.width))),
    y: Math.round(Math.min(Math.max(y, workArea.y), workArea.y + Math.max(0, workArea.height - size.height))),
  };
}

/** A restored position is usable when at least 48x48 px of the window intersects some work area. */
export function isVisibleOnSomeDisplay(displays: Display[], position: Point, size: Size): boolean {
  const minOverlap = 48;
  return displays.some(({ workArea }) => {
    const overlapX = Math.min(position.x + size.width, workArea.x + workArea.width) - Math.max(position.x, workArea.x);
    const overlapY = Math.min(position.y + size.height, workArea.y + workArea.height) - Math.max(position.y, workArea.y);
    return overlapX >= minOverlap && overlapY >= minOverlap;
  });
}
