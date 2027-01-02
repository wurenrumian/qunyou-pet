import {
  CHARGE_BURST_EDGE_DEFAULT,
  CHARGE_BURST_FOOD_RATIO_DEFAULT,
  CHARGE_BURST_FOODS_DEFAULT,
  DEFAULT_MENU_ACTIONS,
  DOCK_BUBBLE_ENABLED_DEFAULT,
  DOCK_MOTION_ENABLED_DEFAULT,
  EDGE_PEEK_SCALE_DEFAULT,
  FEED_FOOD_DEFAULT,
  FOLLOW_KEYBOARD_STYLE_DEFAULT,
  FOOD_IDS,
  HEART_COUNT_DEFAULT,
  LOCK_SCREEN_COUNT_DEFAULT,
  LONG_PRESS_MODE_DEFAULT,
  LONG_PRESS_POOL_DEFAULT,
  LONG_PRESS_TUNING_DEFAULTS,
  MENU_ACTION_LIMIT,
  PET_SCALE_DEFAULT,
  QUICK_MUSIC_MODE_DEFAULT,
  RANDOM_IDLE_ACTIONS_DEFAULT,
  RANDOM_IDLE_ENABLED_DEFAULT,
  RANDOM_IDLE_MAX_SEC_DEFAULT,
  RANDOM_IDLE_MIN_SEC_DEFAULT,
  THEME_PREFERENCE_DEFAULT,
  cloneCombos,
  normalizeLongPressPool,
  type ActionRounds,
  type BubbleMountId,
  type ChargeBurstEdgeMode,
  type ChargeBurstMode,
  type ComboAction,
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
  type RandomIdleAction,
  type ThemePreference,
} from '../shared/types';
import {
  MEEPO_GOPHER_ENABLED_DEFAULT,
  normalizeMeepoGopherEnabled,
} from '../shared/meepo';
import { levelForXp, localDateKey, type XpCooldowns } from '../shared/progression';
import { type AccessoryId } from '../shared/accessories';
import {
  EXPRESSION_ENABLED_DEFAULT,
  normalizeExpressionDuration,
} from '../shared/expressions';
import {
  MUSIC_HEADPHONES_DEFAULT,
  MUSIC_LOOP_DEFAULT,
  MUSIC_NOTES_DEFAULT,
  MUSIC_QUICK_HOVER_DEFAULT,
  MUSIC_RANDOM_POOL_DEFAULT,
  MUSIC_TRACK_DEFAULT,
  MUSIC_VOLUME_DEFAULT,
  syncUnlockedTracks,
  type MusicHeadphonesMode,
  type MusicLoopMode,
  type MusicTrackId,
} from '../shared/music';
import {
  BUBBLE_CHANCE_DEFAULT,
  BUBBLE_ENABLED_DEFAULT,
  BUBBLE_MIX_BUILTIN_DEFAULT,
  SFX_ENABLED_DEFAULT,
  VOICE_ENABLED_DEFAULT,
  VOICE_MUTED_DEFAULT,
  VOICE_VOLUME_DEFAULT,
  normalizeBubbleCustomLines,
  normalizeDisabledBuiltinLines,
  normalizeDisabledBubbleMounts,
} from '../shared/bubble';
import type { PetConfig } from './pet-window';
import {
  normalizeLongPressMode,
  normalizeMenuMacros,
  normalizeRandomIdleInterval,
  type PersistedState,
  type SaveableAppState,
} from './state';

/**
 * Pure persisted configuration domain owned by the main process.
 * Explicitly excludes runtime window handles, timers, playback positions, and temporary blockers.
 */
export interface AppConfig {
  menuActions: MenuAction[];
  autoWalk: boolean;
  autoCheckUpdate: boolean;
  followClick: boolean;
  followKeyboard: boolean;
  followKeyboardStyle: FollowKeyboardStyle;
  mirror: boolean;
  petScale: number;
  heartStyle: HeartStyle;
  heartCount: number;
  actionRounds: ActionRounds;
  longPressMode: LongPressMode;
  longPressPool: LongPressEffectMode[];
  longPressTuning: LongPressTuning;
  meepoGopherEnabled: boolean;
  chargeBurstMode: ChargeBurstMode;
  chargeBurstFoods: FoodId[];
  chargeBurstFoodRatio: number;
  chargeBurstEdgeMode: ChargeBurstEdgeMode;
  feedFood: FeedFoodChoice;
  combos: ComboAction[];
  menuMacros: string[];
  edgePeekScale: number;
  dockMotionEnabled: boolean;
  dockBubbleEnabled: boolean;
  lockScreenCount: number;
  randomIdleEnabled: boolean;
  randomIdleActions: RandomIdleAction[];
  randomIdleMinSec: number;
  randomIdleMaxSec: number;
  petXp: number;
  customTitle: string;
  xpDailyDate: string;
  xpDailyGain: number;
  xpCooldowns: XpCooldowns;
  musicTrack: MusicTrackId;
  musicVolume: number;
  musicMuted: boolean;
  musicLoop: MusicLoopMode;
  musicNotes: boolean;
  musicQuickHover: boolean;
  themePreference: ThemePreference;
  quickMusicMode: QuickMusicMode;
  musicHeadphones: MusicHeadphonesMode;
  musicRandomPool: MusicTrackId[];
  unlockedTracks: MusicTrackId[];
  accessories: AccessoryId[];
  expressionEnabled: boolean;
  expressionDurationMs: number | null;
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
}

/** Produce a fresh independent default AppConfig with no shared mutable collections. */
export function createDefaultAppConfig(): AppConfig {
  return {
    menuActions: [...DEFAULT_MENU_ACTIONS],
    autoWalk: true,
    autoCheckUpdate: false,
    followClick: true,
    followKeyboard: true,
    followKeyboardStyle: FOLLOW_KEYBOARD_STYLE_DEFAULT,
    mirror: false,
    petScale: PET_SCALE_DEFAULT,
    heartStyle: 'eyes',
    heartCount: HEART_COUNT_DEFAULT,
    actionRounds: {},
    longPressMode: LONG_PRESS_MODE_DEFAULT,
    longPressPool: [...LONG_PRESS_POOL_DEFAULT],
    longPressTuning: { ...LONG_PRESS_TUNING_DEFAULTS },
    meepoGopherEnabled: MEEPO_GOPHER_ENABLED_DEFAULT,
    chargeBurstMode: 'random',
    chargeBurstFoods: [...CHARGE_BURST_FOODS_DEFAULT],
    chargeBurstFoodRatio: CHARGE_BURST_FOOD_RATIO_DEFAULT,
    chargeBurstEdgeMode: CHARGE_BURST_EDGE_DEFAULT,
    feedFood: FEED_FOOD_DEFAULT,
    combos: [],
    menuMacros: [],
    edgePeekScale: EDGE_PEEK_SCALE_DEFAULT,
    dockMotionEnabled: DOCK_MOTION_ENABLED_DEFAULT,
    dockBubbleEnabled: DOCK_BUBBLE_ENABLED_DEFAULT,
    lockScreenCount: LOCK_SCREEN_COUNT_DEFAULT,
    randomIdleEnabled: RANDOM_IDLE_ENABLED_DEFAULT,
    randomIdleActions: [...RANDOM_IDLE_ACTIONS_DEFAULT],
    randomIdleMinSec: RANDOM_IDLE_MIN_SEC_DEFAULT,
    randomIdleMaxSec: RANDOM_IDLE_MAX_SEC_DEFAULT,
    petXp: 0,
    customTitle: '',
    xpDailyDate: localDateKey(),
    xpDailyGain: 0,
    xpCooldowns: {},
    musicTrack: MUSIC_TRACK_DEFAULT,
    musicVolume: MUSIC_VOLUME_DEFAULT,
    musicMuted: false,
    musicLoop: MUSIC_LOOP_DEFAULT,
    musicNotes: MUSIC_NOTES_DEFAULT,
    musicQuickHover: MUSIC_QUICK_HOVER_DEFAULT,
    themePreference: THEME_PREFERENCE_DEFAULT,
    quickMusicMode: QUICK_MUSIC_MODE_DEFAULT,
    musicHeadphones: MUSIC_HEADPHONES_DEFAULT,
    musicRandomPool: [...MUSIC_RANDOM_POOL_DEFAULT],
    unlockedTracks: [],
    accessories: [],
    expressionEnabled: EXPRESSION_ENABLED_DEFAULT,
    expressionDurationMs: null,
    bubbleEnabled: BUBBLE_ENABLED_DEFAULT,
    bubbleChance: BUBBLE_CHANCE_DEFAULT,
    bubbleCustomLines: [],
    bubbleMixBuiltin: BUBBLE_MIX_BUILTIN_DEFAULT,
    bubbleDisabledMounts: [],
    bubbleDisabledLines: [],
    voiceEnabled: VOICE_ENABLED_DEFAULT,
    sfxEnabled: SFX_ENABLED_DEFAULT,
    voiceVolume: VOICE_VOLUME_DEFAULT,
    voiceMuted: VOICE_MUTED_DEFAULT,
  };
}

/** Build a fresh default SaveableAppState (independent collections per call). */
export function buildDefaultSaveableState(
  position: { x: number; y: number },
  levelModifierUnlocked: boolean,
): SaveableAppState {
  const defaults = createDefaultAppConfig();
  return snapshotAppConfig(defaults, position, null, levelModifierUnlocked);
}

/**
 * Single normalization path shared by initial startup and hot save-slot switching.
 * Produces deep copies so mutating one slot never leaks into another.
 */
export function applyPersistedToConfig(
  config: AppConfig,
  savedState: PersistedState,
): { unlocksBackfilled: boolean } {
  config.menuActions = savedState.menuActions
    ? [...savedState.menuActions]
    : [...DEFAULT_MENU_ACTIONS];
  config.autoWalk = savedState.autoWalk ?? true;
  config.autoCheckUpdate = savedState.autoCheckUpdate ?? false;
  config.followClick = savedState.followClick ?? true;
  config.followKeyboard = savedState.followKeyboard ?? true;
  config.followKeyboardStyle = savedState.followKeyboardStyle ?? FOLLOW_KEYBOARD_STYLE_DEFAULT;
  config.mirror = savedState.mirror ?? false;
  config.petScale = savedState.petScale ?? PET_SCALE_DEFAULT;
  config.heartStyle = savedState.heartStyle ?? 'eyes';
  config.heartCount = savedState.heartCount ?? HEART_COUNT_DEFAULT;
  config.actionRounds = savedState.actionRounds ? { ...savedState.actionRounds } : {};
  config.longPressMode =
    normalizeLongPressMode(savedState.longPressMode) ?? LONG_PRESS_MODE_DEFAULT;
  config.longPressPool = normalizeLongPressPool(savedState.longPressPool);
  config.longPressTuning = savedState.longPressTuning
    ? { ...savedState.longPressTuning }
    : { ...LONG_PRESS_TUNING_DEFAULTS };
  config.meepoGopherEnabled =
    normalizeMeepoGopherEnabled(savedState.meepoGopherEnabled) ?? MEEPO_GOPHER_ENABLED_DEFAULT;
  config.chargeBurstMode = savedState.chargeBurstMode ?? 'random';
  config.chargeBurstFoods = savedState.chargeBurstFoods
    ? [...savedState.chargeBurstFoods]
    : [...CHARGE_BURST_FOODS_DEFAULT];
  config.chargeBurstFoodRatio =
    savedState.chargeBurstFoodRatio ?? CHARGE_BURST_FOOD_RATIO_DEFAULT;
  config.chargeBurstEdgeMode = savedState.chargeBurstEdgeMode ?? CHARGE_BURST_EDGE_DEFAULT;
  config.feedFood = savedState.feedFood ?? FEED_FOOD_DEFAULT;
  config.petXp = savedState.petXp;
  config.customTitle = savedState.customTitle;
  config.xpDailyDate = savedState.xpDailyDate ?? localDateKey();
  config.xpDailyGain = savedState.xpDailyGain ?? 0;
  config.xpCooldowns = savedState.xpCooldowns ? { ...savedState.xpCooldowns } : {};
  config.combos = cloneCombos(savedState.combos ?? []);
  const macroSlots = Math.max(0, MENU_ACTION_LIMIT - config.menuActions.length);
  config.menuMacros = (normalizeMenuMacros(savedState.menuMacros ?? [], config.combos) ?? []).slice(
    0,
    macroSlots,
  );
  config.lockScreenCount = savedState.lockScreenCount ?? LOCK_SCREEN_COUNT_DEFAULT;
  config.randomIdleEnabled = savedState.randomIdleEnabled ?? RANDOM_IDLE_ENABLED_DEFAULT;
  config.randomIdleActions = savedState.randomIdleActions
    ? [...savedState.randomIdleActions]
    : [...RANDOM_IDLE_ACTIONS_DEFAULT];
  const savedIdleInterval = normalizeRandomIdleInterval(
    savedState.randomIdleMinSec,
    savedState.randomIdleMaxSec,
  );
  config.randomIdleMinSec = savedIdleInterval.min;
  config.randomIdleMaxSec = savedIdleInterval.max;
  config.musicTrack = savedState.musicTrack ?? MUSIC_TRACK_DEFAULT;
  config.musicVolume = savedState.musicVolume ?? MUSIC_VOLUME_DEFAULT;
  config.musicMuted = savedState.musicMuted ?? false;
  config.musicLoop = savedState.musicLoop ?? MUSIC_LOOP_DEFAULT;
  config.musicNotes = savedState.musicNotes ?? MUSIC_NOTES_DEFAULT;
  config.musicQuickHover = savedState.musicQuickHover ?? MUSIC_QUICK_HOVER_DEFAULT;
  config.themePreference = savedState.themePreference ?? THEME_PREFERENCE_DEFAULT;
  config.quickMusicMode = savedState.quickMusicMode ?? QUICK_MUSIC_MODE_DEFAULT;
  config.musicHeadphones = savedState.musicHeadphones ?? MUSIC_HEADPHONES_DEFAULT;
  config.musicRandomPool = savedState.musicRandomPool
    ? [...savedState.musicRandomPool]
    : [...MUSIC_RANDOM_POOL_DEFAULT];
  const syncedUnlocks = syncUnlockedTracks(savedState.unlockedTracks, levelForXp(config.petXp));
  config.unlockedTracks = syncedUnlocks.next;
  const unlocksBackfilled =
    syncedUnlocks.newlyUnlocked.length > 0 || syncedUnlocks.removed.length > 0;
  config.accessories = savedState.accessories ? [...savedState.accessories] : [];
  config.expressionEnabled = savedState.expressionEnabled ?? EXPRESSION_ENABLED_DEFAULT;
  config.expressionDurationMs = normalizeExpressionDuration(savedState.expressionDurationMs);
  config.bubbleEnabled = savedState.bubbleEnabled ?? BUBBLE_ENABLED_DEFAULT;
  config.bubbleChance = savedState.bubbleChance ?? BUBBLE_CHANCE_DEFAULT;
  config.bubbleCustomLines = normalizeBubbleCustomLines(savedState.bubbleCustomLines ?? []);
  config.bubbleMixBuiltin = savedState.bubbleMixBuiltin ?? BUBBLE_MIX_BUILTIN_DEFAULT;
  config.bubbleDisabledMounts = normalizeDisabledBubbleMounts(
    savedState.bubbleDisabledMounts ?? [],
  );
  config.bubbleDisabledLines = normalizeDisabledBuiltinLines(savedState.bubbleDisabledLines ?? []);
  config.voiceEnabled = savedState.voiceEnabled ?? VOICE_ENABLED_DEFAULT;
  config.sfxEnabled = savedState.sfxEnabled ?? SFX_ENABLED_DEFAULT;
  config.voiceVolume = savedState.voiceVolume ?? VOICE_VOLUME_DEFAULT;
  config.voiceMuted = savedState.voiceMuted ?? VOICE_MUTED_DEFAULT;
  config.edgePeekScale = savedState.edgePeekScale ?? EDGE_PEEK_SCALE_DEFAULT;
  config.dockMotionEnabled = savedState.dockMotionEnabled ?? DOCK_MOTION_ENABLED_DEFAULT;
  config.dockBubbleEnabled = savedState.dockBubbleEnabled ?? DOCK_BUBBLE_ENABLED_DEFAULT;
  return { unlocksBackfilled };
}

export interface PersistedMusicPatch {
  musicTrack: MusicTrackId;
  musicVolume: number;
  musicMuted: boolean;
  musicLoop: MusicLoopMode;
  musicRandomPool: MusicTrackId[];
  unlockedTracks?: MusicTrackId[];
}

/** Snapshot AppConfig + window position/dock into the exact existing SaveableAppState wire format. */
export function snapshotAppConfig(
  config: AppConfig,
  position: { x: number; y: number },
  edgeDocked: EdgeDockSide | null,
  levelModifierUnlocked: boolean,
  savedMusic?: PersistedMusicPatch | null,
): SaveableAppState {
  if (savedMusic) {
    config.musicTrack = savedMusic.musicTrack;
    config.musicVolume = savedMusic.musicVolume;
    config.musicMuted = savedMusic.musicMuted;
    config.musicLoop = savedMusic.musicLoop;
    config.musicRandomPool = [...savedMusic.musicRandomPool];
    if (savedMusic.unlockedTracks) config.unlockedTracks = [...savedMusic.unlockedTracks];
  }
  return {
    position: { ...position },
    menuActions: [...config.menuActions],
    autoWalk: config.autoWalk,
    autoCheckUpdate: config.autoCheckUpdate,
    followClick: config.followClick,
    followKeyboard: config.followKeyboard,
    followKeyboardStyle: config.followKeyboardStyle,
    mirror: config.mirror,
    petScale: config.petScale,
    heartStyle: config.heartStyle,
    heartCount: config.heartCount,
    actionRounds: { ...config.actionRounds },
    longPressMode: config.longPressMode,
    longPressPool: [...config.longPressPool],
    longPressTuning: { ...config.longPressTuning },
    meepoGopherEnabled: config.meepoGopherEnabled,
    chargeBurstMode: config.chargeBurstMode,
    chargeBurstFoods: [...config.chargeBurstFoods],
    chargeBurstFoodRatio: config.chargeBurstFoodRatio,
    chargeBurstEdgeMode: config.chargeBurstEdgeMode,
    feedFood: config.feedFood,
    combos: cloneCombos(config.combos),
    menuMacros: [...config.menuMacros],
    edgeDocked,
    lockScreenCount: config.lockScreenCount,
    edgePeekScale: config.edgePeekScale,
    dockMotionEnabled: config.dockMotionEnabled,
    dockBubbleEnabled: config.dockBubbleEnabled,
    randomIdleEnabled: config.randomIdleEnabled,
    randomIdleActions: [...config.randomIdleActions],
    randomIdleMinSec: config.randomIdleMinSec,
    randomIdleMaxSec: config.randomIdleMaxSec,
    petXp: config.petXp,
    customTitle: config.customTitle,
    xpDailyDate: config.xpDailyDate,
    xpDailyGain: config.xpDailyGain,
    xpCooldowns: { ...config.xpCooldowns },
    levelModifierUnlocked,
    musicTrack: config.musicTrack,
    musicVolume: config.musicVolume,
    musicMuted: config.musicMuted,
    musicLoop: config.musicLoop,
    musicNotes: config.musicNotes,
    musicQuickHover: config.musicQuickHover,
    themePreference: config.themePreference,
    quickMusicMode: config.quickMusicMode,
    musicHeadphones: config.musicHeadphones,
    musicRandomPool: [...config.musicRandomPool],
    unlockedTracks: [...config.unlockedTracks],
    accessories: [...config.accessories],
    expressionEnabled: config.expressionEnabled,
    expressionDurationMs: config.expressionDurationMs,
    bubbleEnabled: config.bubbleEnabled,
    bubbleChance: config.bubbleChance,
    bubbleCustomLines: config.bubbleCustomLines.map((line) => ({
      ...line,
      ...(line.mounts ? { mounts: [...line.mounts] } : {}),
    })),
    bubbleMixBuiltin: config.bubbleMixBuiltin,
    bubbleDisabledMounts: [...config.bubbleDisabledMounts],
    bubbleDisabledLines: [...config.bubbleDisabledLines],
    voiceEnabled: config.voiceEnabled,
    sfxEnabled: config.sfxEnabled,
    voiceVolume: config.voiceVolume,
    voiceMuted: config.voiceMuted,
  };
}

/** Project AppConfig + runtime inputs into the PetConfig payload sent to the pet renderer. */
export function projectPetConfig(
  config: AppConfig,
  runtime: {
    effectiveQuickMusicMode: QuickMusicMode;
    levelModifierUnlocked: boolean;
    voiceUrls: Record<string, string>;
  },
): PetConfig {
  return {
    autoWalk: config.autoWalk,
    mirror: config.mirror,
    followKeyboardStyle: config.followKeyboardStyle,
    petScale: config.petScale,
    peekScale: config.edgePeekScale,
    dockMotionEnabled: config.dockMotionEnabled,
    dockBubbleEnabled: config.dockBubbleEnabled,
    heartStyle: config.heartStyle,
    heartCount: config.heartCount,
    actionRounds: { ...config.actionRounds },
    longPressMode: config.longPressMode,
    longPressPool: [...config.longPressPool],
    sonicDurationMs: config.longPressTuning.sonicDurationMs,
    laserDurationMs: config.longPressTuning.laserDurationMs,
    squealDurationMs: config.longPressTuning.squealDurationMs,
    fireDurationMs: config.longPressTuning.fireDurationMs,
    firebreathDurationMs: config.longPressTuning.firebreathDurationMs,
    railgunDurationMs: config.longPressTuning.railgunDurationMs,
    fireworkDurationMs: config.longPressTuning.fireworkDurationMs,
    fireworkCount: config.longPressTuning.fireworkCount,
    sandevistanDurationMs: config.longPressTuning.sandevistanDurationMs,
    purpleDurationMs: config.longPressTuning.purpleDurationMs,
    purpleChantMs: config.longPressTuning.purpleChantMs,
    meepoDurationMs: config.longPressTuning.meepoDurationMs,
    meepoClones: config.longPressTuning.meepoClones,
    netDurationMs: config.longPressTuning.netDurationMs,
    chargeBurstMode: config.chargeBurstMode,
    randomIdleEnabled: config.randomIdleEnabled,
    randomIdleActions: [...config.randomIdleActions],
    randomIdleMinSec: config.randomIdleMinSec,
    randomIdleMaxSec: config.randomIdleMaxSec,
    petXp: config.petXp,
    customTitle: config.customTitle,
    levelModifierUnlocked: runtime.levelModifierUnlocked,
    bubbleEnabled: config.bubbleEnabled,
    bubbleChance: config.bubbleChance,
    bubbleCustomLines: config.bubbleCustomLines.map((line) => ({
      ...line,
      ...(line.mounts ? { mounts: [...line.mounts] } : {}),
    })),
    bubbleMixBuiltin: config.bubbleMixBuiltin,
    bubbleDisabledMounts: [...config.bubbleDisabledMounts],
    bubbleDisabledLines: [...config.bubbleDisabledLines],
    voiceEnabled: config.voiceEnabled,
    sfxEnabled: config.sfxEnabled,
    voiceVolume: config.voiceVolume,
    voiceMuted: config.voiceMuted,
    musicNotes: config.musicNotes,
    musicQuickHover: config.musicQuickHover,
    quickMusicMode: runtime.effectiveQuickMusicMode,
    musicHeadphones: config.musicHeadphones,
    accessories: [...config.accessories],
    expressionEnabled: config.expressionEnabled,
    expressionDurationMs: config.expressionDurationMs,
    voiceUrls: { ...runtime.voiceUrls },
  };
}

export function pickFoodWithoutRepeat(
  choice: FeedFoodChoice,
  lastRandomFood: FoodId | null,
): { food: FoodId; nextLastRandomFood: FoodId | null } {
  if (choice !== 'random') return { food: choice, nextLastRandomFood: lastRandomFood };
  const pool = lastRandomFood ? FOOD_IDS.filter((f) => f !== lastRandomFood) : FOOD_IDS;
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? FOOD_IDS[0];
  return { food: picked, nextLastRandomFood: picked };
}
