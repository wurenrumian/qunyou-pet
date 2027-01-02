import type { XpSource } from './progression';
import type { AuditionItemId, BubbleMountId, ComboSoundId, CustomBubbleLine } from './bubble';
import type { AccessoryId } from './accessories';
import type { ExpressionId } from './expressions';
import type {
  MusicAudioCommand,
  MusicAudioEvent,
  MusicHeadphonesMode,
  MusicLoopMode,
  MusicState,
  MusicTrackId,
} from './music';

export type {
  MusicAudioCommand,
  MusicAudioEvent,
  MusicAudioEventType,
  MusicHeadphonesMode,
  MusicLoopMode,
  MusicState,
  MusicTrackId,
} from './music';
export type {
  AuditionItemId,
  BubbleMountId,
  ComboSoundId,
  CustomBubbleLine,
  VoiceClipId,
} from './bubble';
export type { AccessoryId } from './accessories';
export type { ExpressionId } from './expressions';

/** Runtime guard for members of a string-literal constant list. */
export function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

/** Keyboard-follow hoof animation style: lift = slanted lift with rotation, stomp = pure vertical stomp. */
export const FOLLOW_KEYBOARD_STYLES = ['lift', 'stomp'] as const;
export type FollowKeyboardStyle = (typeof FOLLOW_KEYBOARD_STYLES)[number];
export const FOLLOW_KEYBOARD_STYLE_DEFAULT: FollowKeyboardStyle = 'lift';

export function isFollowKeyboardStyle(value: unknown): value is FollowKeyboardStyle {
  return isOneOf(FOLLOW_KEYBOARD_STYLES, value);
}

/** IPC channel names shared by main, preload and renderer. */
export const IPC = {
  setHitRegion: 'pet:set-hit-region',
  hovered: 'pet:hovered',
  awardXp: 'pet:award-xp',
  dropHover: 'pet:drop-hover',
  dragStart: 'pet:drag-start',
  dragMove: 'pet:drag-move',
  dragEnd: 'pet:drag-end',
  voiceAsset: 'pet:voice-asset',
  wake: 'pet:wake',
  showMenu: 'pet:show-menu',
  setDancing: 'pet:set-dancing',
  requestWalk: 'pet:request-walk',
  cancelWalk: 'pet:cancel-walk',
  command: 'pet:command',
  panelModel: 'panel:model',
  panelInvoke: 'panel:invoke',
  panelModelChanged: 'panel:model-changed',
  panelViewReady: 'panel:view-ready',
  panelMusic: 'panel:music',
  panelToast: 'panel:toast',
  panelOpenExternal: 'panel:open-external',
  panelCheckUpdate: 'panel:check-update',
  panelDownloadUpdate: 'panel:download-update',
  panelInstallUpdate: 'panel:install-update',
  panelUpdateProgress: 'panel:update-progress',
  panelUpdateStatus: 'panel:update-status',
  panelCancelUpdate: 'panel:cancel-update',
  musicEvent: 'pet:music-event',
  musicRandom: 'pet:music-random',
  chargeBurst: 'pet:charge-burst',
  chargeBurstPrewarm: 'pet:charge-burst-prewarm',
  sunStart: 'pet:sun-start',
  sunEnd: 'pet:sun-end',
  longPressAim: 'pet:long-press-aim',
  longPressAimEnd: 'pet:long-press-aim-end',
  longPressExecute: 'pet:long-press-execute',
  toggleLockScreen: 'pet:toggle-lock-screen',
  expandPet: 'pet:expand',
  finishDock: 'pet:finish-dock',
  cancelDock: 'pet:cancel-dock',
  effectsBurst: 'effects:burst',
  effectsAim: 'effects:aim',
  effectsExecute: 'effects:execute',
  effectsSun: 'effects:sun',
  effectsClearMeepo: 'effects:clear-meepo',
  effectsNewYearRain: 'effects:newyear-rain',
  lockScreenState: 'lockscreen:state',
  mediaKey: 'pet:media-key',
  unlockLevelModifier: 'pet:unlock-level-modifier',
} as const;

/** Top quick-music slot behavior: built-in random player or OS media keys. */
export const QUICK_MUSIC_MODES = ['builtin', 'media'] as const;
export type QuickMusicMode = (typeof QUICK_MUSIC_MODES)[number];
export const QUICK_MUSIC_MODE_DEFAULT: QuickMusicMode = 'builtin';

export function isQuickMusicMode(value: unknown): value is QuickMusicMode {
  return isOneOf(QUICK_MUSIC_MODES, value);
}

/** User-selectable app theme: follow OS, or force light / dark (persisted). */
export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export const THEME_PREFERENCE_DEFAULT: ThemePreference = 'system';

export function isThemePreference(value: unknown): value is ThemePreference {
  return isOneOf(THEME_PREFERENCES, value);
}

/** OS media-key actions sent from the pet's top capsule to the main process. */
export const MEDIA_KEY_ACTIONS = ['prev', 'playPause', 'next'] as const;
export type MediaKeyAction = (typeof MEDIA_KEY_ACTIONS)[number];

export function isMediaKeyAction(value: unknown): value is MediaKeyAction {
  return isOneOf(MEDIA_KEY_ACTIONS, value);
}

/** Clickable ellipse of the pig, in window CSS pixels. */
export interface HitEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export type WalkDirection = 'left' | 'right';

export interface WalkResult {
  walked: boolean;
  direction?: WalkDirection;
}

/** Global pet size as a percentage of the 220px base window. */
export const PET_BASE_SIZE = 220;
export const PET_SCALE_MIN = 60;
export const PET_SCALE_MAX = 120;
export const PET_SCALE_STEP = 5;
export const PET_SCALE_DEFAULT = 100;

/** Side-docked peek: normal-size pig cropped at the screen edge so only its head/front pokes out. */
export const EDGE_PEEK_BASE_WIDTH = 104;
export const EDGE_PEEK_BASE_HEIGHT = 164;
export const EDGE_PEEK_PIG_BASE = 188;
export const EDGE_PEEK_TOP_BASE = -12;
export const EDGE_PEEK_SCALE_MIN = 60;
export const EDGE_PEEK_SCALE_MAX = 120;
export const EDGE_PEEK_SCALE_DEFAULT = 100;
/** Side-docked peek micro-motion (blink / peek out / duck back) setting, default on. */
export const DOCK_MOTION_ENABLED_DEFAULT = true;
/** Side-docked speech-bubble setting (still gated by the global bubble switch/chance), default on. */
export const DOCK_BUBBLE_ENABLED_DEFAULT = true;
export type EdgeDockSide = 'left' | 'right';

export interface EdgePeekLayout {
  width: number;
  height: number;
  pigSize: number;
  top: number;
  left: number;
  /** Top-left of the peek clip box inside the full-size pet window. */
  boxX: number;
  boxY: number;
  factor: number;
}

/** Peek is relative to the current full-pet scale (peekScale 100 = same pig size). */
export function edgePeekLayout(
  petScalePercent: number,
  peekScalePercent: number,
  side: EdgeDockSide,
): EdgePeekLayout {
  const factor = (petScalePercent / 100) * (peekScalePercent / 100);
  const fullSize = petWindowPixels(petScalePercent);
  const width = Math.max(1, Math.round(EDGE_PEEK_BASE_WIDTH * factor));
  const height = Math.max(1, Math.round(EDGE_PEEK_BASE_HEIGHT * factor));
  const pigSize = EDGE_PEEK_PIG_BASE * factor;
  return {
    width,
    height,
    pigSize,
    top: EDGE_PEEK_TOP_BASE * factor,
    left: side === 'left' ? (EDGE_PEEK_BASE_WIDTH - EDGE_PEEK_PIG_BASE) * factor : 0,
    boxX: side === 'left' ? 0 : Math.max(0, fullSize - width),
    boxY: Math.round((fullSize - height) / 2),
    factor,
  };
}

/** Pixel size of the square pet window for a persisted scale percentage. */
export function petWindowPixels(scalePercent: number): number {
  return Math.max(1, Math.round((PET_BASE_SIZE * scalePercent) / 100));
}

/** Idle-safe transient actions that may be picked by the random idle scheduler. */
export const RANDOM_IDLE_ACTIONS = [
  'roll',
  'hop',
  'tap',
  'ram',
  'toss',
  'hang',
  'shake',
  'tremble',
  'spin',
  'spinReverse',
  'wiggle',
  'stroll',
  'dance2',
  'heart',
  'side',
] as const;
export type RandomIdleAction = (typeof RANDOM_IDLE_ACTIONS)[number];

export function isRandomIdleAction(value: unknown): value is RandomIdleAction {
  return isOneOf(RANDOM_IDLE_ACTIONS, value);
}

/** Random idle-action defaults keep the original "roll every 32–54s" experience. */
export const RANDOM_IDLE_ENABLED_DEFAULT = true;
export const RANDOM_IDLE_ACTIONS_DEFAULT: readonly RandomIdleAction[] = ['roll'];
export const RANDOM_IDLE_MIN_SEC_DEFAULT = 32;
export const RANDOM_IDLE_MAX_SEC_DEFAULT = 54;
export const RANDOM_IDLE_SEC_MIN = 2;
export const RANDOM_IDLE_SEC_MAX = 600;
export const RANDOM_IDLE_SEC_STEP = 1;

/** Red-heart action styles: hearts replace the eyes, float around the body, or random per run. */
export const HEART_STYLES = ['eyes', 'around', 'random'] as const;
export type HeartStyle = (typeof HEART_STYLES)[number];

export function isHeartStyle(value: unknown): value is HeartStyle {
  return isOneOf(HEART_STYLES, value);
}

export const HEART_COUNT_MIN = 4;
export const HEART_COUNT_MAX = 24;
export const HEART_COUNT_DEFAULT = 12;

export const PET_ACTIONS = [
  'dance',
  'dance2',
  'bounce',
  'hop',
  'heart',
  'sun',
  'shake',
  'tap',
  'ram',
  'toss',
  'hang',
  'tremble',
  'roll',
  'spin',
  'spinReverse',
  'revive',
  'fall',
  'wiggle',
  'stroll',
  'side',
  'dead',
] as const;

export type PetAction = (typeof PET_ACTIONS)[number];

export function isPetAction(value: unknown): value is PetAction {
  return isOneOf(PET_ACTIONS, value);
}

/** Actions that can be placed on the radial action ring (all except the click bounce). */
export const MENU_SELECTABLE_ACTIONS = [
  'dance',
  'dance2',
  'hop',
  'heart',
  'sun',
  'shake',
  'tap',
  'ram',
  'toss',
  'hang',
  'tremble',
  'spin',
  'spinReverse',
  'roll',
  'wiggle',
  'stroll',
  'side',
  'revive',
  'fall',
  'dead',
] as const;

export type MenuAction = (typeof MENU_SELECTABLE_ACTIONS)[number];

export function isMenuAction(value: unknown): value is MenuAction {
  return isOneOf(MENU_SELECTABLE_ACTIONS, value);
}

/** Default ring: sleeps + these five actions + settings = 7 buttons. */
export const DEFAULT_MENU_ACTIONS: readonly MenuAction[] = ['dance', 'ram', 'roll', 'spin', 'wiggle'];
export const MENU_ACTION_LIMIT = 10;

/** Timed actions that accept a repeat-count setting; dead is persistent instead. */
export const ROUND_ACTION_IDS = [
  'dance',
  'dance2',
  'hop',
  'heart',
  'shake',
  'tap',
  'ram',
  'toss',
  'hang',
  'tremble',
  'spin',
  'spinReverse',
  'roll',
  'wiggle',
  'stroll',
  'side',
  'revive',
  'fall',
] as const;

export type RoundAction = (typeof ROUND_ACTION_IDS)[number];
export type ActionRounds = Partial<Record<RoundAction, number>>;

export function isRoundAction(value: unknown): value is RoundAction {
  return isOneOf(ROUND_ACTION_IDS, value);
}

export const ACTION_ROUND_MIN = 1;
export const ACTION_ROUND_MAX = 6;

/** Long-press charge burst styles. `random` picks one of the three concrete modes per burst. */
export const CHARGE_BURST_MODES = ['random', 'all', 'forward', 'fountain'] as const;
export type ChargeBurstMode = (typeof CHARGE_BURST_MODES)[number];
export type ResolvedChargeBurstMode = Exclude<ChargeBurstMode, 'random'>;

export function isChargeBurstMode(value: unknown): value is ChargeBurstMode {
  return isOneOf(CHARGE_BURST_MODES, value);
}

export function isResolvedChargeBurstMode(value: unknown): value is ResolvedChargeBurstMode {
  return isChargeBurstMode(value) && value !== 'random';
}

export interface ChargeBurstRequest {
  mode: ResolvedChargeBurstMode;
  facing: WalkDirection;
}

/** Concrete non-burst, non-random long-press effect modes eligible for the random pool. */
export const LONG_PRESS_EFFECT_MODES = [
  'sonic',
  'laser',
  'ram',
  'blessing',
  'herd',
  'walk',
  'fire',
  'firebreath',
  'squeal',
  'railgun',
  'firework',
  'sandevistan',
  'purple',
  'meepo',
  'net',
] as const;
export type LongPressEffectMode = (typeof LONG_PRESS_EFFECT_MODES)[number];
export const LONG_PRESS_POOL_DEFAULT: readonly LongPressEffectMode[] = LONG_PRESS_EFFECT_MODES;

/** What a long press on the pig does when the button is held past the threshold. */
export const LONG_PRESS_MODES = [
  'burst',
  ...LONG_PRESS_EFFECT_MODES,
  'random',
] as const;
export type LongPressMode = (typeof LONG_PRESS_MODES)[number];
/** Concrete runtime long-press mode after resolving `'random'`. */
export type ResolvedLongPressMode = Exclude<LongPressMode, 'random'>;
export const LONG_PRESS_MODE_DEFAULT: LongPressMode = 'burst';

export function isLongPressMode(value: unknown): value is LongPressMode {
  return isOneOf(LONG_PRESS_MODES, value);
}

export function isLongPressEffectMode(value: unknown): value is LongPressEffectMode {
  return isOneOf(LONG_PRESS_EFFECT_MODES, value);
}

export function isResolvedLongPressMode(value: unknown): value is ResolvedLongPressMode {
  return value === 'burst' || isLongPressEffectMode(value);
}

/** Deduplicate and order a random long-press pool; empty or invalid pools fall back to all effect modes. */
export function normalizeLongPressPool(value: unknown): LongPressEffectMode[] {
  if (!Array.isArray(value)) return [...LONG_PRESS_POOL_DEFAULT];
  const picked = new Set(value.filter(isLongPressEffectMode));
  const ordered = LONG_PRESS_EFFECT_MODES.filter((mode) => picked.has(mode));
  return ordered.length > 0 ? ordered : [...LONG_PRESS_POOL_DEFAULT];
}

/**
 * Pick one concrete long-press effect mode uniformly from `pool`.
 * Invalid/empty pools fall back to the full default pool; pools with >=2 entries avoid repeating `lastPicked`.
 */
export function pickRandomLongPressMode(
  pool: readonly LongPressEffectMode[] | null | undefined,
  lastPicked: LongPressEffectMode | null | undefined = null,
  rng: () => number = Math.random,
): LongPressEffectMode {
  const normalized = normalizeLongPressPool(pool);
  if (normalized.length === 1) return normalized[0];
  const candidates =
    lastPicked && normalized.includes(lastPicked)
      ? normalized.filter((mode) => mode !== lastPicked)
      : normalized;
  const raw = rng();
  const unit = Number.isFinite(raw) ? raw : 0;
  const index = Math.min(candidates.length - 1, Math.max(0, Math.floor(unit * candidates.length)));
  return candidates[index] ?? normalized[0];
}

/** Tunable effect parameters per non-burst long-press mode, persisted in state.json. */
export const LONG_PRESS_TUNING_KEYS = [
  'sonicDurationMs',
  'sonicMaxBounces',
  'sonicGravity',
  'laserDurationMs',
  'ramCrackMs',
  'blessingHoldMs',
  'herdDurationMs',
  'herdCount',
  'fireDurationMs',
  'firebreathDurationMs',
  'squealDurationMs',
  'railgunDurationMs',
  'fireworkDurationMs',
  'fireworkCount',
  'sandevistanDurationMs',
  'purpleDurationMs',
  'purpleChantMs',
  'meepoDurationMs',
  'meepoClones',
  'netDurationMs',
] as const;
export type LongPressTuningKey = (typeof LONG_PRESS_TUNING_KEYS)[number];
export type LongPressTuning = Record<LongPressTuningKey, number>;

export function isLongPressTuningKey(value: unknown): value is LongPressTuningKey {
  return isOneOf(LONG_PRESS_TUNING_KEYS, value);
}

export interface LongPressTuningRange {
  min: number;
  max: number;
  step: number;
}

export const LONG_PRESS_TUNING_RANGES: Record<LongPressTuningKey, LongPressTuningRange> = {
  sonicDurationMs: { min: 800, max: 4000, step: 200 },
  sonicMaxBounces: { min: 2, max: 16, step: 1 },
  sonicGravity: { min: 0, max: 2400, step: 100 },
  laserDurationMs: { min: 300, max: 1600, step: 100 },
  ramCrackMs: { min: 600, max: 3000, step: 200 },
  blessingHoldMs: { min: 400, max: 4000, step: 200 },
  herdDurationMs: { min: 1200, max: 4000, step: 200 },
  herdCount: { min: 16, max: 60, step: 2 },
  fireDurationMs: { min: 600, max: 3600, step: 200 },
  firebreathDurationMs: { min: 600, max: 3600, step: 200 },
  squealDurationMs: { min: 500, max: 3000, step: 100 },
  railgunDurationMs: { min: 1200, max: 4000, step: 200 },
  fireworkDurationMs: { min: 1600, max: 4600, step: 200 },
  fireworkCount: { min: 1, max: 5, step: 1 },
  sandevistanDurationMs: { min: 1000, max: 3600, step: 200 },
  purpleDurationMs: { min: 1400, max: 4000, step: 200 },
  purpleChantMs: { min: 1600, max: 4000, step: 200 },
  meepoDurationMs: { min: 1000, max: 3600, step: 200 },
  meepoClones: { min: 1, max: 5, step: 1 },
  netDurationMs: { min: 800, max: 3000, step: 100 },
};

export const LONG_PRESS_TUNING_DEFAULTS: LongPressTuning = {
  sonicDurationMs: 2400,
  sonicMaxBounces: 8,
  sonicGravity: 600,
  laserDurationMs: 700,
  ramCrackMs: 1800,
  blessingHoldMs: 2200,
  herdDurationMs: 2600,
  herdCount: 42,
  fireDurationMs: 1600,
  firebreathDurationMs: 1600,
  squealDurationMs: 1400,
  railgunDurationMs: 2200,
  fireworkDurationMs: 2800,
  fireworkCount: 3,
  sandevistanDurationMs: 2000,
  purpleDurationMs: 2400,
  purpleChantMs: 2400,
  meepoDurationMs: 2000,
  meepoClones: 3,
  netDurationMs: 1600,
};

/** Snap a tuning value to its step and reject values outside the range. */
export function normalizeLongPressTuningValue(key: unknown, value: unknown): number | null {
  if (!isLongPressTuningKey(key)) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const range = LONG_PRESS_TUNING_RANGES[key];
  const stepped = Math.round(value / range.step) * range.step;
  if (stepped < range.min || stepped > range.max) return null;
  return stepped;
}

/** Merge a persisted tuning object with defaults; malformed/missing fields fall back per key. */
export function normalizeLongPressTuning(raw: unknown): LongPressTuning | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const next: LongPressTuning = { ...LONG_PRESS_TUNING_DEFAULTS };
  for (const key of LONG_PRESS_TUNING_KEYS) {
    const value = normalizeLongPressTuningValue(key, source[key]);
    if (value !== null) next[key] = value;
  }
  return next;
}

/** Screen-space aim request sent while charging; target is the pointer's screen position. */
export interface LongPressAimRequest {
  mode: ResolvedLongPressMode;
  /** 0..1 accumulated charge. */
  charge: number;
  facing: WalkDirection;
  target: { x: number; y: number };
}

/** Screen-space release request for a non-burst long-press mode. */
export interface LongPressExecuteRequest {
  mode: LongPressEffectMode;
  charge: number;
  facing: WalkDirection;
  target: { x: number; y: number };
}

export const FOOD_IDS = [
  'sweet-potato',
  'big-sweet-potato',
  'corn',
  'carrot',
  'apple',
  'watermelon',
  'tanghulu',
] as const;
export type FoodId = (typeof FOOD_IDS)[number];

export function isFoodId(value: unknown): value is FoodId {
  return isOneOf(FOOD_IDS, value);
}

/** Persisted feed preference: either a specific food or random pick per feed. */
export type FeedFoodChoice = FoodId | 'random';
export const FEED_FOOD_CHOICES: readonly FeedFoodChoice[] = ['random', ...FOOD_IDS];

/** Default feed choice for new installs and combo steps: random（不紧邻重复）. */
export const FEED_FOOD_DEFAULT: FeedFoodChoice = 'random';

export function isFeedFoodChoice(value: unknown): value is FeedFoodChoice {
  return isOneOf(FEED_FOOD_CHOICES, value);
}

/** Charge burst mixed-in food settings. */
export const CHARGE_BURST_FOODS_DEFAULT: readonly FoodId[] = FOOD_IDS;
/** Mixed-in food share relative to the piglet count, in percent. */
export const CHARGE_BURST_FOOD_RATIO_MIN = 0;
export const CHARGE_BURST_FOOD_RATIO_MAX = 100;
export const CHARGE_BURST_FOOD_RATIO_STEP = 5;
export const CHARGE_BURST_FOOD_RATIO_DEFAULT = 15;

/** How charge-burst particles behave at the display/work-area borders. */
export const CHARGE_BURST_EDGE_MODES = ['fall', 'bounce'] as const;
export type ChargeBurstEdgeMode = (typeof CHARGE_BURST_EDGE_MODES)[number];
export const CHARGE_BURST_EDGE_DEFAULT: ChargeBurstEdgeMode = 'bounce';

export function isChargeBurstEdgeMode(value: unknown): value is ChargeBurstEdgeMode {
  return isOneOf(CHARGE_BURST_EDGE_MODES, value);
}

/** Built-in reaction macros that can be placed on the radial ring or used in combos. */
export const BUILTIN_MACRO_IDS = ['charge', 'feed', 'lockScreen', 'duel'] as const;
export type BuiltinMacroId = (typeof BUILTIN_MACRO_IDS)[number];

/** Particle effects that can run alongside any combo step. */
export const COMBO_EFFECTS = ['hearts', 'burst'] as const;
export type ComboEffect = (typeof COMBO_EFFECTS)[number];

export function isComboEffect(value: unknown): value is ComboEffect {
  return isOneOf(COMBO_EFFECTS, value);
}

export const COMBO_LIMIT = 12;
export const COMBO_STEPS_MAX = 12;
export const COMBO_LABEL_MAX = 24;

/** Parallel non-blocking flourishes attached to one combo step. */
export type ComboStepExtra =
  | { kind: 'fx'; effect: ComboEffect }
  | { kind: 'expression'; id: ExpressionId; durationMs?: number }
  | { kind: 'bubble'; mode: 'mount'; mount: BubbleMountId }
  | { kind: 'bubble'; mode: 'text'; text: string }
  | { kind: 'sound'; id: ComboSoundId };

/** Per-step extras caps shared by main-process normalization and the combo editor UI. */
export const COMBO_STEP_EXTRAS_MAX = 5;
export const COMBO_STEP_EXTRA_LIMITS = {
  fx: 2,
  expression: 1,
  bubble: 1,
  sound: 1,
} as const;

/** Wait-step duration bounds shared by normalization and the combo editor UI. */
export const COMBO_WAIT_MS_MIN = 500;
export const COMBO_WAIT_MS_MAX = 5000;
export const COMBO_WAIT_MS_STEP = 500;
export const COMBO_WAIT_MS_DEFAULT = 1000;

export interface ComboStepBase {
  id: string;
  /** Legacy single-particle field: migrated into `extras` on read; omitted on write. */
  effect?: ComboEffect;
  /** Optional parallel flourishes launched alongside this step. */
  extras?: ComboStepExtra[];
}

export type ComboStep =
  | (ComboStepBase & { type: 'action'; action: PetAction })
  | (ComboStepBase & { type: 'charge' })
  | (ComboStepBase & { type: 'feed'; food: FeedFoodChoice })
  | (ComboStepBase & { type: 'lockScreen' })
  | (ComboStepBase & { type: 'wait'; durationMs: number });

export interface ComboAction {
  id: string;
  label: string;
  steps: ComboStep[];
}

/** Deep-clone a single combo step (including its `extras` array) so callers never share mutable refs. */
export function cloneComboStep(step: ComboStep): ComboStep {
  const extras = step.extras ? step.extras.map((extra) => ({ ...extra })) : undefined;
  return extras && extras.length > 0 ? { ...step, extras } : { ...step };
}

/** Deep-clone a list of combos (including every step's `extras`). */
export function cloneCombos(combos: readonly ComboAction[]): ComboAction[] {
  return combos.map((combo) => ({
    ...combo,
    steps: combo.steps.map(cloneComboStep),
  }));
}

/** Ring macro id for a user combo. */
export function comboMacroId(comboId: string): string {
  return `combo:${comboId}`;
}

export function isBuiltinMacroId(value: unknown): value is BuiltinMacroId {
  return isOneOf(BUILTIN_MACRO_IDS, value);
}

/** Runtime pig-lock overlay population bounds and default. */
export const LOCK_SCREEN_COUNT_MIN = 1;
export const LOCK_SCREEN_COUNT_MAX = 20;
export const LOCK_SCREEN_COUNT_DEFAULT = 5;

/** Local save-slot identifiers and naming limits. */
export const SAVE_SLOT_IDS = [1, 2, 3, 4] as const;
export type SaveSlotId = (typeof SAVE_SLOT_IDS)[number];
export const SAVE_SLOT_NAME_MAX = 16;

export function isSaveSlotId(value: unknown): value is SaveSlotId {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  name: string;
  occupied: boolean;
  active: boolean;
  createdAt: number | null;
  updatedAt: number | null;
  summary: {
    level: number;
    xp: number;
    title: string;
    accessoriesCount: number;
  } | null;
}

export interface SavesSnapshot {
  activeSlotId: SaveSlotId;
  levelModifierUnlocked: boolean;
  slots: SaveSlotSummary[];
  lastError: string | null;
}

/** Line-icon names available to the pastoral radial menu / settings panel. */
export type PanelIcon =
  | 'moon'
  | 'sun'
  | 'music'
  | 'bubble'
  | 'roll'
  | 'spin'
  | 'spinReverse'
  | 'shake'
  | 'tap'
  | 'ram'
  | 'toss'
  | 'hang'
  | 'stroll'
  | 'hop'
  | 'heart'
  | 'charge'
  | 'settings'
  | 'exit'
  | 'revive'
  | 'fall'
  | 'wiggle'
  | 'blush'
  | 'nod'
  | 'dead'
  | 'food'
  | 'screen'
  | 'duel'
  | 'combo'
  | 'face';

export type PanelTone = 'sage' | 'rose' | 'terracotta' | 'gold' | 'sky' | 'moss' | 'ink';

export type PanelView = 'menu' | 'settings';

export interface PanelItemBase {
  id: string;
  label: string;
  hint: string;
  icon: PanelIcon;
  tone: PanelTone;
  active?: boolean;
  selected?: boolean;
}

export type PanelItem =
  | (PanelItemBase & { kind: 'action'; action: PetAction })
  | (PanelItemBase & { kind: 'macro'; macroId: string })
  | (PanelItemBase & { kind: 'sleep' })
  | (PanelItemBase & { kind: 'settings' })
  | (PanelItemBase & { kind: 'quit' });

/** Lightweight model projected for the radial menu window (excludes combos, bubble lines, saves, and music list). */
export interface MenuPanelModel {
  view: 'menu';
  petScale: number;
  themePreference: ThemePreference;
  items: PanelItem[];
  menuActions: MenuAction[];
  menuMacros: string[];
  /** Monotonic open counter incremented each time the menu window opens (replays entrance). */
  openSeq?: number;
  /** True while the reused menu window is parked hidden so it never flashes a stale full ring on show(). */
  menuParked?: boolean;
  /** Pet centre in menu-window local CSS px (differs from 190,190 when clamped at a screen edge). */
  menuPetCenter?: { x: number; y: number };
}

/** Full model projected for the settings window. */
export interface SettingsPanelModel {
  view: 'settings';
  version: string;
  autoStart: boolean;
  autoWalk: boolean;
  autoCheckUpdate: boolean;
  followClick: boolean;
  followKeyboard: boolean;
  followKeyboardStyle: FollowKeyboardStyle;
  mirror: boolean;
  petScale: number;
  heartStyle: HeartStyle;
  heartCount: number;
  longPressMode: LongPressMode;
  longPressPool: LongPressEffectMode[];
  longPressTuning: LongPressTuning;
  /** Whether meepo clones (and real pig) wear the Gopher face (white eyes + buck teeth); persisted, default on. */
  meepoGopherEnabled: boolean;
  chargeBurstMode: ChargeBurstMode;
  chargeBurstFoods: FoodId[];
  chargeBurstFoodRatio: number;
  chargeBurstEdgeMode: ChargeBurstEdgeMode;
  /** Food used by the built-in ring feed macro and the feed card (`random` picks per feed). */
  feedFood: FeedFoodChoice;
  /** User-composed action sequences. */
  combos: ComboAction[];
  /** Ring macros: built-in ids and combo macro ids. */
  menuMacros: string[];
  /** Runtime-only lock-screen overlay state (not persisted). */
  lockScreen: boolean;
  /** Number of pet-sized pigs in the lock-screen overlay (persisted setting). */
  lockScreenCount: number;
  /** Docked peek size relative to the full pig, 60–120% (persisted setting). */
  edgePeekScale: number;
  /** Side-docked micro-motion switch (persisted, default on). */
  dockMotionEnabled: boolean;
  /** Side-docked speech-bubble switch (persisted, default on). */
  dockBubbleEnabled: boolean;
  /** Random idle-action scheduler (persisted settings). */
  randomIdleEnabled: boolean;
  randomIdleActions: RandomIdleAction[];
  randomIdleMinSec: number;
  randomIdleMaxSec: number;
  /** Persisted growth value (non-negative integer) and custom title ('' = default tier title). */
  petXp: number;
  customTitle: string;
  /** Growth value earned today (resets at local midnight) and the daily cap. */
  xpToday: number;
  xpDailyCap: number;
  /** Local save slots state. */
  activeSlotId: SaveSlotId;
  saveSlots: SaveSlotSummary[];
  savesError: string | null;
  levelModifierUnlocked: boolean;
  /** Built-in music player state (track, play status, progress, volume, loop). */
  music: MusicState;
  /** Persisted unlockable music track IDs earned by the active save slot. */
  unlockedTracks: MusicTrackId[];
  /** Current side-docked state (null when free on desktop). */
  edgeDocked: EdgeDockSide | null;
  /** Speech-bubble and sound settings (persisted). */
  bubbleEnabled: boolean;
  bubbleChance: number;
  bubbleCustomLines: CustomBubbleLine[];
  /** Mix custom lines with built-in lines (weighted pools) when true; pure custom when false. */
  bubbleMixBuiltin: boolean;
  /** Mounts whose entire built-in line pool is disabled (custom lines still apply). */
  bubbleDisabledMounts: BubbleMountId[];
  /** Individual built-in line keys (`builtinBubbleLineKey`) excluded from drawing. */
  bubbleDisabledLines: string[];
  /** Ambient voice clips (日常叫声, default off). */
  voiceEnabled: boolean;
  /** Sound effects such as the 猪叫 long-press stream and post-meal burp (default on). */
  sfxEnabled: boolean;
  voiceVolume: number;
  voiceMuted: boolean;
  /** Floating musical notes emitted while music plays (persisted, default off). */
  musicNotes: boolean;
  /** Whether hovering the pig reveals the quick random-music button (persisted, default on). */
  musicQuickHover: boolean;
  /** UI theme preference: follow system, or force light / dark (persisted). */
  themePreference: ThemePreference;
  /** Top quick-music slot: built-in random player or OS media keys (effective; non-Windows is builtin). */
  quickMusicMode: QuickMusicMode;
  /** Whether OS media keys can be delivered on this platform (Windows only). */
  mediaKeysSupported: boolean;
  /** When the pig wears its headphones: playing | always | off (persisted). */
  musicHeadphones: MusicHeadphonesMode;
  /** Manually worn accessories (persisted; auto-wear follows the playing track in the renderer). */
  accessories: AccessoryId[];
  /** Auto facial expression reactions switch (persisted, default on; preview bypasses it). */
  expressionEnabled: boolean;
  /** Global expression duration override in ms (null = follow each expression's default). */
  expressionDurationMs: number | null;
  items: PanelItem[];
  menuActions: MenuAction[];
  actionRounds: ActionRounds;
}

export type PanelModel = MenuPanelModel | SettingsPanelModel;

export type PanelCommand =
  | { type: 'action'; action: PetAction; keepOpen?: boolean }
  | { type: 'sleep'; keepOpen?: boolean }
  | { type: 'set-autostart'; enabled: boolean }
  | { type: 'set-menu-action'; action: MenuAction; enabled: boolean }
  | { type: 'set-auto-walk'; enabled: boolean }
  | { type: 'set-auto-check-update'; enabled: boolean }
  | { type: 'set-follow-click'; enabled: boolean }
  | { type: 'set-follow-keyboard'; enabled: boolean }
  | { type: 'set-follow-keyboard-style'; style: FollowKeyboardStyle }
  | { type: 'set-random-idle-enabled'; enabled: boolean }
  | { type: 'set-random-idle-action'; action: RandomIdleAction; enabled: boolean }
  | { type: 'set-random-idle-interval'; bound: 'min' | 'max'; seconds: number }
  | { type: 'set-mirror'; enabled: boolean }
  | { type: 'set-pet-scale'; scale: number }
  | { type: 'set-edge-peek-scale'; scale: number }
  | { type: 'set-dock-motion'; enabled: boolean }
  | { type: 'set-dock-bubble'; enabled: boolean }
  | { type: 'set-heart-style'; style: HeartStyle }
  | { type: 'set-heart-count'; count: number }
  | { type: 'set-action-round'; action: RoundAction; rounds: number }
  | { type: 'reset-action-rounds' }
  | { type: 'set-long-press-mode'; mode: LongPressMode }
  | { type: 'set-long-press-pool'; pool: LongPressEffectMode[] }
  | { type: 'set-long-press-tuning'; key: LongPressTuningKey; value: number }
  | { type: 'set-meepo-gopher'; enabled: boolean }
  | { type: 'set-charge-burst-mode'; mode: ChargeBurstMode }
  | { type: 'set-charge-burst-food'; food: FoodId; enabled: boolean }
  | { type: 'set-charge-burst-food-ratio'; ratio: number }
  | { type: 'set-charge-burst-edge-mode'; edgeMode: ChargeBurstEdgeMode }
  | { type: 'set-feed-food'; food: FeedFoodChoice }
  | { type: 'set-menu-macro'; macroId: string; enabled: boolean }
  | { type: 'set-combos'; combos: ComboAction[] }
  | { type: 'macro'; macroId: string; keepOpen?: boolean }
  | { type: 'set-lock-screen'; enabled: boolean }
  | { type: 'set-lock-screen-count'; count: number }
  | { type: 'open-duel'; tutorial?: 'basic' | 'advanced' }
  | { type: 'set-custom-title'; title: string }
  | { type: 'feed'; food: FeedFoodChoice }
  | { type: 'music-toggle' }
  | { type: 'music-play' }
  | { type: 'music-pause' }
  | { type: 'music-prev' }
  | { type: 'music-next' }
  | { type: 'music-select'; trackId: MusicTrackId }
  | { type: 'music-seek'; positionMs: number }
  | { type: 'music-volume'; volume: number }
  | { type: 'music-toggle-mute' }
  | { type: 'music-loop'; loop: MusicLoopMode }
  | { type: 'music-random-track'; trackId: MusicTrackId; enabled: boolean }
  | { type: 'set-music-notes'; enabled: boolean }
  | { type: 'set-music-quick-hover'; enabled: boolean }
  | { type: 'set-theme-preference'; preference: ThemePreference }
  | { type: 'set-quick-music-mode'; mode: QuickMusicMode }
  | { type: 'set-music-headphones'; mode: MusicHeadphonesMode }
  | { type: 'set-accessory'; id: AccessoryId; enabled: boolean }
  | { type: 'randomize-accessories' }
  | { type: 'randomize-expression' }
  | { type: 'randomize-style' }
  | { type: 'clear-accessories' }
  | { type: 'set-bubble-enabled'; enabled: boolean }
  | { type: 'set-bubble-chance'; chance: number }
  | { type: 'set-bubble-custom-lines'; lines: CustomBubbleLine[] }
  | { type: 'set-bubble-mix-builtin'; enabled: boolean }
  | { type: 'set-bubble-disabled-mounts'; mounts: BubbleMountId[] }
  | { type: 'set-bubble-disabled-lines'; keys: string[] }
  | { type: 'set-voice-enabled'; enabled: boolean }
  | { type: 'set-sfx-enabled'; enabled: boolean }
  | { type: 'set-voice-volume'; volume: number }
  | { type: 'set-voice-toggle-mute' }
  | { type: 'preview-voice'; clipId: AuditionItemId }
  | { type: 'preview-bubble'; mount?: BubbleMountId; text?: string }
  | { type: 'set-expression-enabled'; enabled: boolean }
  | { type: 'set-expression-duration'; durationMs: number | null }
  | { type: 'preview-expression'; expression: ExpressionId }
  | { type: 'save-switch'; slotId: SaveSlotId }
  | { type: 'save-fork'; targetSlotId: SaveSlotId; name?: string; switchTo?: boolean }
  | { type: 'save-rename'; slotId: SaveSlotId; name: string }
  | { type: 'save-delete'; slotId: SaveSlotId }
  | { type: 'set-level-xp'; xp: number }
  | { type: 'view'; view: PanelView }
  | { type: 'quit' }
  | { type: 'close' };

export interface UpdateAssetInfo {
  name: string;
  size: number;
}

export interface UpdateCheckResult {
  ok: boolean;
  current: string;
  latest: string | null;
  url: string | null;
  error?: string;
  asset?: UpdateAssetInfo | null;
}

export interface UpdateDownloadProgress {
  received: number;
  total: number;
}

export interface UpdateDownloadedInfo {
  latest: string;
  fileName: string;
}

export interface UpdateAvailableInfo {
  latest: string;
  hasAsset: boolean;
  url: string | null;
}

export type UpdateDownloadEvent = 'idle' | 'downloading' | 'downloaded' | 'cancelled' | 'error';

/** Main-process update state surfaced to newly opened settings panels. */
export interface UpdateStatus {
  downloading: boolean;
  latest: string | null;
  received: number;
  total: number;
  downloaded: UpdateDownloadedInfo | null;
  /** Newer release discovered by a manual or automatic check. */
  available?: UpdateAvailableInfo | null;
  /** Last failed download reason, if any (cleared when a new download starts). */
  error?: string | null;
  /** Release page URL when the latest release has no matching installer for this platform. */
  fallbackUrl?: string | null;
  /** Most recent update lifecycle event emitted by the main-process updater. */
  lastEvent?: UpdateDownloadEvent;
}

export interface UpdateDownloadResult {
  ok: boolean;
  /** True when the main process started the download in the background. */
  started?: boolean;
  latest?: string;
  fileName?: string;
  size?: number;
  error?: string;
  fallbackUrl?: string | null;
}

export interface UpdateInstallResult {
  ok: boolean;
  action?: 'launched' | 'opened' | 'revealed';
  error?: string;
}

export interface PanelApi {
  getModel(): Promise<PanelModel | null>;
  invoke(command: PanelCommand): Promise<PanelModel | null>;
  onModel(listener: (model: PanelModel) => void): () => void;
  /** Lightweight music-only push (progress/state) that never rebuilds other pages. */
  onMusic(listener: (music: MusicState) => void): () => void;
  /** Transient toast notification pushed from main (e.g. milestone track unlocked). */
  onToast(listener: (message: string) => void): () => void;
  viewReady(): void;
  /** Open a whitelisted project URL (GitHub repo / releases) in the system browser. */
  openExternal(url: string): Promise<boolean>;
  /** Query GitHub Releases for the latest version and compare against the app version. */
  checkUpdate(): Promise<UpdateCheckResult>;
  /** Progress notifications while a background update download is streaming. */
  onUpdateProgress(listener: (progress: UpdateDownloadProgress) => void): () => void;
  /** Status transition notifications (start, completion, failure, cancellation) from main. */
  onUpdateStatus(listener: (status: UpdateStatus) => void): () => void;
  /** Start downloading the latest release installer in the background; returns immediately. */
  downloadUpdate(): Promise<UpdateDownloadResult>;
  /** Current main-process download state (survives settings panel close/reopen). */
  getUpdateStatus(): Promise<UpdateStatus>;
  /** Cancel an in-flight update download, if any. */
  cancelUpdateDownload(): Promise<boolean>;
  /** Launch/install the previously downloaded update (Windows installer restarts the app). */
  installUpdate(): Promise<UpdateInstallResult>;
}

export type PetCommand =
  | { type: 'sleeping'; sleeping: boolean }
  | { type: 'drop-hover-end' }
  | { type: 'walk-start'; direction: WalkDirection }
  | { type: 'walk-end'; arrived?: boolean }
  | {
      type: 'config';
      autoWalk: boolean;
      mirror: boolean;
      followKeyboardStyle: FollowKeyboardStyle;
      petScale: number;
      peekScale: number;
      dockMotionEnabled: boolean;
      dockBubbleEnabled: boolean;
      heartStyle: HeartStyle;
      heartCount: number;
      actionRounds: ActionRounds;
      longPressMode: LongPressMode;
      longPressPool: LongPressEffectMode[];
      /** Tuned 旋转冲撞 flight duration so the dash + bounce WebAudio matches the loop. */
      sonicDurationMs: number;
      /** Tuned 镭射眼 beam duration so the synth tail matches the visual beam. */
      laserDurationMs: number;
      /** Tuned 猪叫 wave (and WebAudio squeal) duration so the synth matches the visual stream. */
      squealDurationMs: number;
      fireDurationMs: number;
      /** 喷火（龙息）total duration; 红蜡烛 uses fireDurationMs. */
      firebreathDurationMs: number;
      /** 超电磁炮 total effect duration (coin toss + electromagnetic blast + fade). */
      railgunDurationMs: number;
      /** 放烟花 total salvo duration and shell count. */
      fireworkDurationMs: number;
      fireworkCount: number;
      /** 斯安维斯坦 total effect duration (ignition + multi-blink blitz + freeze + cascade dissolve). */
      sandevistanDurationMs: number;
      /** 虚式「茈」 total execution duration. */
      purpleDurationMs: number;
      /** 虚式「茈」 mandatory incantation charge duration. */
      purpleChantMs: number;
      /** 群殴（米波）full-charge fight duration and clone count. */
      meepoDurationMs: number;
      meepoClones: number;
      /** 发射捕获网 total effect duration (throw + capture hold + cinch retract). */
      netDurationMs: number;
      chargeBurstMode: ChargeBurstMode;
      randomIdleEnabled: boolean;
      randomIdleActions: RandomIdleAction[];
      randomIdleMinSec: number;
      randomIdleMaxSec: number;
      petXp: number;
      customTitle: string;
      levelModifierUnlocked: boolean;
      bubbleEnabled: boolean;
      bubbleChance: number;
      bubbleCustomLines: CustomBubbleLine[];
      bubbleMixBuiltin: boolean;
      bubbleDisabledMounts: BubbleMountId[];
      bubbleDisabledLines: string[];
      voiceEnabled: boolean;
      sfxEnabled: boolean;
      voiceVolume: number;
      voiceMuted: boolean;
      /** Floating musical notes emitted while music plays (default off). */
      musicNotes: boolean;
      /** Whether hovering the pig reveals the quick random-music button (default on). */
      musicQuickHover: boolean;
      /** Top quick-music slot mode (effective; non-Windows is builtin). */
      quickMusicMode: QuickMusicMode;
      /** When the pig wears its headphones: playing | always | off. */
      musicHeadphones: MusicHeadphonesMode;
      /** Manually worn accessories (auto-wear follows the playing track in the renderer). */
      accessories: AccessoryId[];
      /** Auto facial expression reactions switch (default on). */
      expressionEnabled: boolean;
      /** Global expression duration override in ms (null = follow each expression's default). */
      expressionDurationMs: number | null;
      /** Absolute file:// URLs for the bundled voice clips, keyed by clip id. */
      voiceUrls: Record<string, string>;
    }
  | {
      /** Main-process blockers (panel open / lock-screen overlay / duel arena) for the idle scheduler. */
      type: 'idle-blockers';
      menuOpen: boolean;
      lockScreenActive: boolean;
      duelActive: boolean;
    }
  | { type: 'hover'; active: boolean; onPig?: boolean }
  | { type: 'action'; action: PetAction }
  | { type: 'follow-click' }
  | { type: 'follow-keyboard'; ctrlC?: boolean; key?: '6' | '7' }
  | { type: 'feed'; food: FeedFoodChoice }
  | { type: 'run-steps'; steps: ComboStep[] }
  | {
      type: 'edge-docked';
      side: EdgeDockSide | null;
      /** Expanding from a side peek: old peek window top-left in new-window CSS pixels. */
      from?: { x: number; y: number };
    }
  | {
      /** Start the mirrored dock-in ghost animation inside the full-size pet window. */
      type: 'edge-dock-start';
      side: EdgeDockSide;
    }
  | { type: 'edge-dock-cancel' }
  | {
      /** The real pet window is playing the sonic bounce / ram dash / meepo relay; toggle its flight pose. */
      type: 'long-press-flight';
      mode: 'sonic' | 'ram' | 'meepo' | null;
      /** Signed angular velocity (rad/s) for sonic flight spin. */
      omega?: number;
      /** 0..1 glow intensity proportional to live sonic speed. */
      glow?: number;
      /** Flight phase: meepo opening net cast, active dash/fly, meepo Poof/supervise, or upright return glide. */
      phase?: 'cast' | 'fly' | 'supervise' | 'return';
      /** Meepo relay timing parameters synced from main. */
      openingNetFlightMs?: number;
      approachMs?: number;
      fightMs?: number;
      cloneCount?: number;
      charge?: number;
      facing?: WalkDirection;
      /** Whether the real pig wears the Gopher face during meepo mode (default true). */
      gopher?: boolean;
    }
  | {
      /** Sonic Spin-Dash hit a wall/floor edge: play the impact SFX on the exact collision frame. */
      type: 'sonic-bounce';
      /** 0..1 impact speed intensity. */
      intensity: number;
    }
  | { type: 'music'; command: MusicAudioCommand }
  | { type: 'preview-voice'; clipId: AuditionItemId }
  | { type: 'preview-bubble'; mount?: BubbleMountId; text?: string }
  | { type: 'special-bubble'; text: string; holdMs?: number }
  | { type: 'preview-expression'; expression: ExpressionId; durationMs?: number }
  | { type: 'track-unlocked'; count: number }
  | { type: 'panel'; open: boolean; view?: PanelView | null }
  | { type: 'window-hidden'; hidden: boolean };

/** API exposed to the renderer through contextBridge as `window.pet`. */
export interface PetApi {
  setHitRegion(region: HitEllipse): void;
  hovered(): void;
  awardXp(source: XpSource): void;
  /** A drag hovers the pig's head: pin interactivity until cleared (leave/Esc/blur/drop). */
  dropHover(active: boolean): void;
  dragStart(x: number, y: number): void;
  dragMove(x: number, y: number): void;
  dragEnd(): Promise<{ docked: boolean }>;
  /** Read a bundled short voice/SFX asset by registry key for WebAudio pre-decoding. */
  readVoiceAsset(key: string): Promise<ArrayBuffer>;
  wake(): void;
  showMenu(): void;
  setDancing(dancing: boolean): void;
  requestWalk(): Promise<WalkResult>;
  cancelWalk(): void;
  chargeBurst(request: ChargeBurstRequest): void;
  chargeBurstPrewarm(): void;
  sunStart(durationMs: number): void;
  sunEnd(): void;
  longPressAim(request: LongPressAimRequest): void;
  longPressAimEnd(): void;
  longPressExecute(request: LongPressExecuteRequest): void;
  toggleLockScreen(): void;
  expandPet(): void;
  finishDock(side: EdgeDockSide): void;
  cancelDock(): void;
  musicEvent(event: MusicAudioEvent): void;
  /** Quick pet button: switch to a random track (different from current when possible) and play it. */
  musicRandom(): void;
  /** Quick pet capsule: forward one OS media key to the main process. */
  mediaKey(action: MediaKeyAction): void;
  unlockLevelModifier(): Promise<boolean>;
  onCommand(listener: (command: PetCommand) => void): () => void;
}
