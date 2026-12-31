import { app, ipcMain, nativeTheme, Notification, powerMonitor, screen, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  MEEPO_GOPHER_ENABLED_DEFAULT,
  meepoFightMs,
  normalizeMeepoGopherEnabled,
} from '../shared/meepo';
import { railgunDurationMsForCharge } from '../shared/sonic';
import {
  cancelUpdateDownload,
  checkForUpdate,
  compareUpdateVersions,
  downloadUpdate,
  getUpdateStatus,
  installDownloadedUpdate,
} from './update';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_EDGE_DEFAULT,
  CHARGE_BURST_FOOD_RATIO_DEFAULT,
  CHARGE_BURST_FOODS_DEFAULT,
  CHARGE_BURST_MODES,
  DEFAULT_MENU_ACTIONS,
  DOCK_BUBBLE_ENABLED_DEFAULT,
  DOCK_MOTION_ENABLED_DEFAULT,
  EDGE_PEEK_SCALE_DEFAULT,
  FEED_FOOD_DEFAULT,
  FOOD_IDS,
  HEART_COUNT_DEFAULT,
  IPC,
  LONG_PRESS_MODE_DEFAULT,
  LONG_PRESS_POOL_DEFAULT,
  LONG_PRESS_TUNING_DEFAULTS,
  normalizeLongPressPool,
  normalizeLongPressTuningValue,
  LOCK_SCREEN_COUNT_DEFAULT,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  MENU_SELECTABLE_ACTIONS,
  PET_SCALE_DEFAULT,
  FOLLOW_KEYBOARD_STYLE_DEFAULT,
  QUICK_MUSIC_MODE_DEFAULT,
  THEME_PREFERENCE_DEFAULT,
  RANDOM_IDLE_ACTIONS,
  RANDOM_IDLE_ACTIONS_DEFAULT,
  RANDOM_IDLE_ENABLED_DEFAULT,
  RANDOM_IDLE_MAX_SEC_DEFAULT,
  RANDOM_IDLE_MIN_SEC_DEFAULT,
  cloneComboStep,
  cloneCombos,
  comboMacroId,
  edgePeekLayout,
  isBuiltinMacroId,
  isFollowKeyboardStyle,
  isLongPressEffectMode,
  isMediaKeyAction,
  isMenuAction,
  isQuickMusicMode,
  isThemePreference,
  isResolvedChargeBurstMode,
  isResolvedLongPressMode,
  isRoundAction,
  isSaveSlotId,
  petWindowPixels,
  type ActionRounds,
  type BubbleMountId,
  type ChargeBurstEdgeMode,
  type ChargeBurstMode,
  type ChargeBurstRequest,
  type ComboAction,
  type ComboStep,
  type CustomBubbleLine,
  type EdgeDockSide,
  type FeedFoodChoice,
  type FollowKeyboardStyle,
  type FoodId,
  type HeartStyle,
  type HitEllipse,
  type LongPressAimRequest,
  type LongPressEffectMode,
  type LongPressExecuteRequest,
  type LongPressMode,
  type LongPressTuning,
  type MenuAction,
  type PanelCommand,
  type PanelItem,
  type PanelModel,
  type PanelView,
  type QuickMusicMode,
  type RandomIdleAction,
  type ThemePreference,
  type SaveSlotId,
} from '../shared/types';
import {
  XP_DAILY_CAP,
  applyXpAward,
  clampLevelModifierXp,
  isXpSource,
  levelForXp,
  localDateKey,
  validateCustomTitle,
  xpGainedToday,
  type XpCooldowns,
} from '../shared/progression';
import {
  isAccessoryId,
  normalizeAccessories,
  pickRandomAccessories,
  type AccessoryId,
} from '../shared/accessories';
import {
  EXPRESSION_ENABLED_DEFAULT,
  EXPRESSION_IDS,
  EXPRESSION_META,
  EXPRESSION_PREVIEW_MS,
  expressionIdFromMacroId,
  expressionMacroId,
  isExpressionId,
  normalizeExpressionDuration,
  pickRandomExpression,
  resolveExpressionDuration,
  type ExpressionId,
} from '../shared/expressions';
import {
  MUSIC_HEADPHONES_DEFAULT,
  MUSIC_LOOP_DEFAULT,
  MUSIC_NOTES_DEFAULT,
  MUSIC_QUICK_HOVER_DEFAULT,
  MUSIC_RANDOM_POOL_DEFAULT,
  MUSIC_TRACK_DEFAULT,
  MUSIC_VOLUME_DEFAULT,
  defaultMusicState,
  isMusicAudioEvent,
  isMusicHeadphonesMode,
  isMusicLoopMode,
  isMusicTrackId,
  isTrackUnlocked,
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
  VOICE_CLIPS,
  VOICE_ENABLED_DEFAULT,
  VOICE_MUTED_DEFAULT,
  VOICE_VOLUME_DEFAULT,
  isAuditionItemId,
  normalizeBubbleChance,
  normalizeBubbleCustomLines,
  normalizeBubbleMixBuiltin,
  normalizeDisabledBuiltinLines,
  normalizeDisabledBubbleMounts,
  normalizeSfxEnabled,
  normalizeVoiceVolume,
} from '../shared/bubble';
import { isAutoStartEnabled, setAutoStartEnabled } from './autostart';
import { createEffectsController, resolveAimTarget, type EffectsController } from './effects-window';
import { createLockScreenController, type LockScreenController } from './lockscreen-window';
import { createKeyboardPressWatcher, type KeyboardPressWatcher } from './keyboard-press-watcher';
import { createMouseClickWatcher, type MouseClickWatcher } from './mouse-click-watcher';
import { createMediaKeys, type MediaKeysController } from './media-keys';
import { createMusicController, type MusicController } from './music';
import { createPanelController, type PanelController } from './panel-window';
import { createPetWindow, type PetConfig, type PetWindowController } from './pet-window';
import { createSavesManager, type SavesManager } from './saves';
import {
  clampToDisplay,
  defaultPosition,
  isVisibleOnSomeDisplay,
  normalizeChargeBurstEdgeMode,
  normalizeChargeBurstFoodRatio,
  normalizeChargeBurstFoods,
  normalizeCombos,
  normalizeEdgeDocked,
  normalizeEdgePeekScale,
  normalizeFeedFood,
  normalizeHeartCount,
  normalizeHeartStyle,
  normalizeLongPressMode,
  normalizeMenuMacros,
  normalizePetScale,
  normalizeRandomIdleInterval,
  normalizeRandomIdleSeconds,
  type PersistedState,
  type SaveableAppState,
} from './state';
import { createTray, type TrayController } from './tray';

// Playback is started from tray/panel commands (not a DOM gesture inside the pet renderer).
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const gotSingleInstanceLock = app.requestSingleInstanceLock();
const MEDIA_KEYS_SUPPORTED = process.platform === 'win32';

let pet: PetWindowController | null = null;
let tray: TrayController | null = null;
let panel: PanelController | null = null;
let panelViewOpen: PanelView | null = null;
let effects: EffectsController | null = null;
let lockScreen: LockScreenController | null = null;
let mouseClickWatcher: MouseClickWatcher | null = null;
let keyboardPressWatcher: KeyboardPressWatcher | null = null;
let mediaKeys: MediaKeysController | null = null;
let music: MusicController | null = null;
let musicTrack: MusicTrackId = MUSIC_TRACK_DEFAULT;
let musicVolume = MUSIC_VOLUME_DEFAULT;
let musicMuted = false;
let musicLoop: MusicLoopMode = MUSIC_LOOP_DEFAULT;
let musicNotes = MUSIC_NOTES_DEFAULT;
let musicQuickHover = MUSIC_QUICK_HOVER_DEFAULT;
let themePreference: ThemePreference = THEME_PREFERENCE_DEFAULT;
let quickMusicMode: QuickMusicMode = QUICK_MUSIC_MODE_DEFAULT;
let musicHeadphones: MusicHeadphonesMode = MUSIC_HEADPHONES_DEFAULT;
let musicRandomPool: MusicTrackId[] = [...MUSIC_RANDOM_POOL_DEFAULT];
let unlockedTracks: MusicTrackId[] = [];
let accessories: AccessoryId[] = [];
let isQuitting = false;
let petWindowHidden = false;
let danceActive = false;
let saves: SavesManager | null = null;
let activeSlotId: SaveSlotId = 1;
let levelModifierUnlocked = false;
let currentPosition = { x: 0, y: 0 };
let menuActions: MenuAction[] = [...DEFAULT_MENU_ACTIONS];
let autoWalk = true;
let autoCheckUpdate = false;
let followClick = true;
let followKeyboard = true;
let followKeyboardStyle: FollowKeyboardStyle = FOLLOW_KEYBOARD_STYLE_DEFAULT;
let mirror = false;
let petScale = PET_SCALE_DEFAULT;
let heartStyle: HeartStyle = 'eyes';
let heartCount = HEART_COUNT_DEFAULT;
let actionRounds: ActionRounds = {};
let longPressMode: LongPressMode = LONG_PRESS_MODE_DEFAULT;
let longPressPool: LongPressEffectMode[] = [...LONG_PRESS_POOL_DEFAULT];
let longPressTuning: LongPressTuning = { ...LONG_PRESS_TUNING_DEFAULTS };
let meepoGopherEnabled: boolean = MEEPO_GOPHER_ENABLED_DEFAULT;
let chargeBurstMode: ChargeBurstMode = 'random';
let chargeBurstFoods: FoodId[] = [...CHARGE_BURST_FOODS_DEFAULT];
let chargeBurstFoodRatio = CHARGE_BURST_FOOD_RATIO_DEFAULT;
let chargeBurstEdgeMode: ChargeBurstEdgeMode = CHARGE_BURST_EDGE_DEFAULT;
let autoUpdateStartTimer: NodeJS.Timeout | null = null;
let autoUpdateInterval: NodeJS.Timeout | null = null;
let autoUpdateCheckInFlight = false;
let autoUpdateNotifiedVersion: string | null = null;
let feedFood: FeedFoodChoice = FEED_FOOD_DEFAULT;
let lastRandomFood: FoodId | null = null;

function pickConcreteFood(choice: FeedFoodChoice): FoodId {
  if (choice !== 'random') return choice;
  const pool = lastRandomFood ? FOOD_IDS.filter((f) => f !== lastRandomFood) : FOOD_IDS;
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? FOOD_IDS[0];
  lastRandomFood = picked;
  return picked;
}
let combos: ComboAction[] = [];
let menuMacros: string[] = [];
let edgeDocked: EdgeDockSide | null = null;
let edgePeekScale = EDGE_PEEK_SCALE_DEFAULT;
let dockMotionEnabled = DOCK_MOTION_ENABLED_DEFAULT;
let dockBubbleEnabled = DOCK_BUBBLE_ENABLED_DEFAULT;
let lockScreenCount = LOCK_SCREEN_COUNT_DEFAULT;
let lockScreenActive = false;
let randomIdleEnabled = RANDOM_IDLE_ENABLED_DEFAULT;
let randomIdleActions: RandomIdleAction[] = [...RANDOM_IDLE_ACTIONS_DEFAULT];
let randomIdleMinSec = RANDOM_IDLE_MIN_SEC_DEFAULT;
let randomIdleMaxSec = RANDOM_IDLE_MAX_SEC_DEFAULT;
let petXp = 0;
let customTitle = '';
let xpDailyDate = localDateKey();
let xpDailyGain = 0;
let xpCooldowns: XpCooldowns = {};
let bubbleEnabled = BUBBLE_ENABLED_DEFAULT;
let expressionEnabled = EXPRESSION_ENABLED_DEFAULT;
let expressionDurationMs: number | null = null;
let lastPreviewExpressionAt = 0;
let previewExpressionTimer: NodeJS.Timeout | null = null;
let pendingPreviewExpression: { expression: ExpressionId; durationMs: number } | null = null;
let lastRandomExpression: ExpressionId | null = null;
let bubbleChance = BUBBLE_CHANCE_DEFAULT;
let bubbleCustomLines: CustomBubbleLine[] = [];
let bubbleMixBuiltin = BUBBLE_MIX_BUILTIN_DEFAULT;
let bubbleDisabledMounts: BubbleMountId[] = [];
let bubbleDisabledLines: string[] = [];
let voiceEnabled = VOICE_ENABLED_DEFAULT;
let sfxEnabled = SFX_ENABLED_DEFAULT;
let voiceVolume = VOICE_VOLUME_DEFAULT;
let voiceMuted = VOICE_MUTED_DEFAULT;
let voiceUrls: Record<string, string> = {};

/** Non-Windows always behaves as the built-in random button even if state.json says media. */
function effectiveQuickMusicMode(): QuickMusicMode {
  return MEDIA_KEYS_SUPPORTED ? quickMusicMode : 'builtin';
}

function runAutoUpdateCheck(): void {
  if (!autoCheckUpdate || autoUpdateCheckInFlight) return;
  autoUpdateCheckInFlight = true;
  void checkForUpdate(app.getVersion())
    .then((result) => {
      autoUpdateCheckInFlight = false;
      if (!result.ok || !result.latest) return;
      if (compareUpdateVersions(result.latest, result.current) <= 0) return;
      if (autoUpdateNotifiedVersion === result.latest) return;
      autoUpdateNotifiedVersion = result.latest;
      if (process.env.QUNYOU_NO_UPDATE_NOTIFICATION === '1' || !Notification.isSupported()) return;
      const notification = new Notification({
        title: '群友有新版本',
        body: `v${result.latest} 已发布，打开设置可下载安装`,
      });
      notification.on('click', () => {
        panel?.open();
      });
      notification.show();
    })
    .catch(() => {
      autoUpdateCheckInFlight = false;
    });
}

const AUTO_CHECK_START_DELAY_MS = 4000;
const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

function scheduleAutoUpdateCheck(): void {
  if (autoUpdateStartTimer !== null) {
    clearTimeout(autoUpdateStartTimer);
    autoUpdateStartTimer = null;
  }
  if (autoUpdateInterval !== null) {
    clearInterval(autoUpdateInterval);
    autoUpdateInterval = null;
  }
  if (!autoCheckUpdate) return;
  autoUpdateStartTimer = setTimeout(() => {
    autoUpdateStartTimer = null;
    runAutoUpdateCheck();
  }, AUTO_CHECK_START_DELAY_MS);
  autoUpdateInterval = setInterval(runAutoUpdateCheck, AUTO_CHECK_INTERVAL_MS);
}

function buildDefaultSaveState(): SaveableAppState {
  return {
    position: { ...currentPosition },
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
    edgeDocked: null,
    lockScreenCount: LOCK_SCREEN_COUNT_DEFAULT,
    edgePeekScale: EDGE_PEEK_SCALE_DEFAULT,
    dockMotionEnabled: DOCK_MOTION_ENABLED_DEFAULT,
    dockBubbleEnabled: DOCK_BUBBLE_ENABLED_DEFAULT,
    randomIdleEnabled: RANDOM_IDLE_ENABLED_DEFAULT,
    randomIdleActions: [...RANDOM_IDLE_ACTIONS_DEFAULT],
    randomIdleMinSec: RANDOM_IDLE_MIN_SEC_DEFAULT,
    randomIdleMaxSec: RANDOM_IDLE_MAX_SEC_DEFAULT,
    petXp: 0,
    customTitle: '',
    xpDailyDate: localDateKey(),
    xpDailyGain: 0,
    xpCooldowns: {},
    levelModifierUnlocked,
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

function snapshotSaveableState(): SaveableAppState {
  const savedMusic = music?.getPersisted();
  if (savedMusic) {
    musicTrack = savedMusic.musicTrack;
    musicVolume = savedMusic.musicVolume;
    musicMuted = savedMusic.musicMuted;
    musicLoop = savedMusic.musicLoop;
    musicRandomPool = [...savedMusic.musicRandomPool];
    if (savedMusic.unlockedTracks) unlockedTracks = [...savedMusic.unlockedTracks];
  }
  return {
    position: { ...currentPosition },
    menuActions: [...menuActions],
    autoWalk,
    autoCheckUpdate,
    followClick,
    followKeyboard,
    followKeyboardStyle,
    mirror,
    petScale,
    heartStyle,
    heartCount,
    actionRounds: { ...actionRounds },
    longPressMode,
    longPressPool: [...longPressPool],
    longPressTuning: { ...longPressTuning },
    meepoGopherEnabled,
    chargeBurstMode,
    chargeBurstFoods: [...chargeBurstFoods],
    chargeBurstFoodRatio,
    chargeBurstEdgeMode,
    feedFood,
    combos: cloneCombos(combos),
    menuMacros: [...menuMacros],
    edgeDocked,
    lockScreenCount,
    edgePeekScale,
    dockMotionEnabled,
    dockBubbleEnabled,
    randomIdleEnabled,
    randomIdleActions: [...randomIdleActions],
    randomIdleMinSec,
    randomIdleMaxSec,
    petXp,
    customTitle,
    xpDailyDate,
    xpDailyGain,
    xpCooldowns: { ...xpCooldowns },
    levelModifierUnlocked,
    musicTrack,
    musicVolume,
    musicMuted,
    musicLoop,
    musicNotes,
    musicQuickHover,
    themePreference,
    quickMusicMode,
    musicHeadphones,
    musicRandomPool: [...musicRandomPool],
    unlockedTracks: [...unlockedTracks],
    accessories: [...accessories],
    expressionEnabled,
    expressionDurationMs,
    bubbleEnabled,
    bubbleChance,
    bubbleCustomLines: bubbleCustomLines.map((line) => ({ ...line })),
    bubbleMixBuiltin,
    bubbleDisabledMounts: [...bubbleDisabledMounts],
    bubbleDisabledLines: [...bubbleDisabledLines],
    voiceEnabled,
    sfxEnabled,
    voiceVolume,
    voiceMuted,
  };
}

function persistAppState(sync = false): void {
  if (!saves) return;
  saves.saveActive(snapshotSaveableState(), sync);
}

function applyPersistedState(savedState: PersistedState, hotReload: boolean): void {
  menuActions = savedState.menuActions ? [...savedState.menuActions] : [...DEFAULT_MENU_ACTIONS];
  autoWalk = savedState.autoWalk ?? true;
  autoCheckUpdate = savedState.autoCheckUpdate ?? false;
  followClick = savedState.followClick ?? true;
  followKeyboard = savedState.followKeyboard ?? true;
  followKeyboardStyle = savedState.followKeyboardStyle ?? FOLLOW_KEYBOARD_STYLE_DEFAULT;
  mirror = savedState.mirror ?? false;
  petScale = savedState.petScale ?? PET_SCALE_DEFAULT;
  heartStyle = savedState.heartStyle ?? 'eyes';
  heartCount = savedState.heartCount ?? HEART_COUNT_DEFAULT;
  actionRounds = savedState.actionRounds ? { ...savedState.actionRounds } : {};
  longPressMode = normalizeLongPressMode(savedState.longPressMode) ?? LONG_PRESS_MODE_DEFAULT;
  longPressPool = normalizeLongPressPool(savedState.longPressPool);
  longPressTuning = savedState.longPressTuning
    ? { ...savedState.longPressTuning }
    : { ...LONG_PRESS_TUNING_DEFAULTS };
  meepoGopherEnabled =
    normalizeMeepoGopherEnabled(savedState.meepoGopherEnabled) ?? MEEPO_GOPHER_ENABLED_DEFAULT;
  chargeBurstMode = savedState.chargeBurstMode ?? 'random';
  chargeBurstFoods = savedState.chargeBurstFoods
    ? [...savedState.chargeBurstFoods]
    : [...CHARGE_BURST_FOODS_DEFAULT];
  chargeBurstFoodRatio = savedState.chargeBurstFoodRatio ?? CHARGE_BURST_FOOD_RATIO_DEFAULT;
  chargeBurstEdgeMode = savedState.chargeBurstEdgeMode ?? CHARGE_BURST_EDGE_DEFAULT;
  feedFood = savedState.feedFood ?? FEED_FOOD_DEFAULT;
  petXp = savedState.petXp;
  customTitle = savedState.customTitle;
  xpDailyDate = savedState.xpDailyDate ?? localDateKey();
  xpDailyGain = savedState.xpDailyGain ?? 0;
  xpCooldowns = savedState.xpCooldowns ? { ...savedState.xpCooldowns } : {};
  levelModifierUnlocked = levelModifierUnlocked || savedState.levelModifierUnlocked === true;
  combos = cloneCombos(savedState.combos ?? []);
  const macroSlots = Math.max(0, MENU_ACTION_LIMIT - menuActions.length);
  menuMacros = (normalizeMenuMacros(savedState.menuMacros ?? [], combos) ?? []).slice(0, macroSlots);
  lockScreenCount = savedState.lockScreenCount ?? LOCK_SCREEN_COUNT_DEFAULT;
  randomIdleEnabled = savedState.randomIdleEnabled ?? RANDOM_IDLE_ENABLED_DEFAULT;
  randomIdleActions = savedState.randomIdleActions
    ? [...savedState.randomIdleActions]
    : [...RANDOM_IDLE_ACTIONS_DEFAULT];
  const savedIdleInterval = normalizeRandomIdleInterval(
    savedState.randomIdleMinSec,
    savedState.randomIdleMaxSec,
  );
  randomIdleMinSec = savedIdleInterval.min;
  randomIdleMaxSec = savedIdleInterval.max;
  musicTrack = savedState.musicTrack ?? MUSIC_TRACK_DEFAULT;
  musicVolume = savedState.musicVolume ?? MUSIC_VOLUME_DEFAULT;
  musicMuted = savedState.musicMuted ?? false;
  musicLoop = savedState.musicLoop ?? MUSIC_LOOP_DEFAULT;
  musicNotes = savedState.musicNotes ?? MUSIC_NOTES_DEFAULT;
  musicQuickHover = savedState.musicQuickHover ?? MUSIC_QUICK_HOVER_DEFAULT;
  themePreference = savedState.themePreference ?? THEME_PREFERENCE_DEFAULT;
  nativeTheme.themeSource = themePreference;
  quickMusicMode = savedState.quickMusicMode ?? QUICK_MUSIC_MODE_DEFAULT;
  musicHeadphones = savedState.musicHeadphones ?? MUSIC_HEADPHONES_DEFAULT;
  musicRandomPool = savedState.musicRandomPool
    ? [...savedState.musicRandomPool]
    : [...MUSIC_RANDOM_POOL_DEFAULT];
  const syncedUnlocks = syncUnlockedTracks(savedState.unlockedTracks, levelForXp(petXp));
  unlockedTracks = syncedUnlocks.next;
  const unlocksBackfilled =
    syncedUnlocks.newlyUnlocked.length > 0 || syncedUnlocks.removed.length > 0;
  accessories = savedState.accessories ? [...savedState.accessories] : [];
  expressionEnabled = savedState.expressionEnabled ?? EXPRESSION_ENABLED_DEFAULT;
  expressionDurationMs = normalizeExpressionDuration(savedState.expressionDurationMs);
  bubbleEnabled = savedState.bubbleEnabled ?? BUBBLE_ENABLED_DEFAULT;
  bubbleChance = savedState.bubbleChance ?? BUBBLE_CHANCE_DEFAULT;
  bubbleCustomLines = normalizeBubbleCustomLines(savedState.bubbleCustomLines ?? []);
  bubbleMixBuiltin = savedState.bubbleMixBuiltin ?? BUBBLE_MIX_BUILTIN_DEFAULT;
  bubbleDisabledMounts = normalizeDisabledBubbleMounts(savedState.bubbleDisabledMounts ?? []);
  bubbleDisabledLines = normalizeDisabledBuiltinLines(savedState.bubbleDisabledLines ?? []);
  voiceEnabled = savedState.voiceEnabled ?? VOICE_ENABLED_DEFAULT;
  sfxEnabled = savedState.sfxEnabled ?? SFX_ENABLED_DEFAULT;
  voiceVolume = savedState.voiceVolume ?? VOICE_VOLUME_DEFAULT;
  voiceMuted = savedState.voiceMuted ?? VOICE_MUTED_DEFAULT;
  edgePeekScale = savedState.edgePeekScale ?? EDGE_PEEK_SCALE_DEFAULT;
  dockMotionEnabled = savedState.dockMotionEnabled ?? DOCK_MOTION_ENABLED_DEFAULT;
  dockBubbleEnabled = savedState.dockBubbleEnabled ?? DOCK_BUBBLE_ENABLED_DEFAULT;

  if (!hotReload) {
    if (unlocksBackfilled) persistAppState();
    return;
  }
  mouseClickWatcher?.setEnabled(followClick);
  keyboardPressWatcher?.setEnabled(followKeyboard);
  pet?.setScale(petScale);
  pet?.setPeekScale(edgePeekScale);
  lockScreen?.setCount(lockScreenCount);
  lockScreen?.setPetScale(petScale);
  if (effectiveQuickMusicMode() === 'media') mediaKeys?.warmUp();
  scheduleAutoUpdateCheck();
  music?.reload({
    musicTrack,
    musicVolume,
    musicMuted,
    musicLoop,
    musicRandomPool: [...musicRandomPool],
    unlockedTracks: [...unlockedTracks],
  });
  if (unlocksBackfilled) persistAppState();
  pushPetConfig();
  pushIdleBlockers();
}

function switchSaveSlot(slotId: SaveSlotId): boolean {
  if (!saves || !isSaveSlotId(slotId)) return false;
  const result = saves.switchSlot(slotId, snapshotSaveableState(), buildDefaultSaveState);
  if (!result.ok) {
    panel?.refresh();
    return false;
  }
  activeSlotId = result.activeSlotId;
  levelModifierUnlocked = result.levelModifierUnlocked;
  applyPersistedState(result.state, true);
  panel?.refresh();
  tray?.refresh();
  return true;
}

function currentPetConfig(): PetConfig {
  return {
    autoWalk,
    mirror,
    followKeyboardStyle,
    petScale,
    peekScale: edgePeekScale,
    dockMotionEnabled,
    dockBubbleEnabled,
    heartStyle,
    heartCount,
    actionRounds: { ...actionRounds },
    longPressMode,
    longPressPool: [...longPressPool],
    sonicDurationMs: longPressTuning.sonicDurationMs,
    laserDurationMs: longPressTuning.laserDurationMs,
    squealDurationMs: longPressTuning.squealDurationMs,
    fireDurationMs: longPressTuning.fireDurationMs,
    firebreathDurationMs: longPressTuning.firebreathDurationMs,
    railgunDurationMs: longPressTuning.railgunDurationMs,
    fireworkDurationMs: longPressTuning.fireworkDurationMs,
    fireworkCount: longPressTuning.fireworkCount,
    sandevistanDurationMs: longPressTuning.sandevistanDurationMs,
    purpleDurationMs: longPressTuning.purpleDurationMs,
    purpleChantMs: longPressTuning.purpleChantMs,
    meepoDurationMs: longPressTuning.meepoDurationMs,
    meepoClones: longPressTuning.meepoClones,
    netDurationMs: longPressTuning.netDurationMs,
    chargeBurstMode,
    randomIdleEnabled,
    randomIdleActions: [...randomIdleActions],
    randomIdleMinSec,
    randomIdleMaxSec,
    petXp,
    customTitle,
    levelModifierUnlocked,
    bubbleEnabled,
    bubbleChance,
    bubbleCustomLines: bubbleCustomLines.map((line) => ({ ...line })),
    bubbleMixBuiltin,
    bubbleDisabledMounts: [...bubbleDisabledMounts],
    bubbleDisabledLines: [...bubbleDisabledLines],
    voiceEnabled,
    sfxEnabled,
    voiceVolume,
    voiceMuted,
    musicNotes,
    musicQuickHover,
    quickMusicMode: effectiveQuickMusicMode(),
    musicHeadphones,
    accessories: [...accessories],
    expressionEnabled,
    expressionDurationMs,
    voiceUrls,
  };
}

/**
 * Sync `unlockedTracks` against current real level; notify only for milestone tracks.
 * `playUnlockSfx` is reserved for unlocks earned by an XP interaction (never backfill / modifier jumps).
 */
function syncTracksForCurrentLevel(notify: boolean, playUnlockSfx = false): boolean {
  const synced = syncUnlockedTracks(unlockedTracks, levelForXp(petXp));
  if (synced.newlyUnlocked.length === 0 && synced.removed.length === 0) return false;
  unlockedTracks = synced.next;
  music?.setUnlockedTracks(unlockedTracks);
  if (notify && synced.newlyUnlocked.length > 0) {
    const milestones = synced.newlyUnlocked.filter((track) => track.unlock?.mode === 'milestone');
    if (milestones.length > 0) {
      const names = milestones.map((track) => `《${track.title}》`).join('、');
      const message = `解锁新曲目：${names}！`;
      if (panel?.isOpen() && panelViewOpen === 'settings') {
        panel.pushToast(message);
      } else {
        pet?.sendPreviewBubble(undefined, message);
      }
      if (playUnlockSfx) pet?.sendTrackUnlocked(milestones.length);
    }
  }
  return true;
}

/** Award growth XP for one interaction; cooldown + daily cap live in shared/progression. */
function awardXp(source: unknown, now = Date.now()): void {
  if (!isXpSource(source)) return;
  const result = applyXpAward(
    { xp: petXp, dailyDate: xpDailyDate, dailyGain: xpDailyGain, cooldowns: xpCooldowns },
    source,
    now,
  );
  const changed =
    result.xp !== petXp ||
    result.dailyDate !== xpDailyDate ||
    result.dailyGain !== xpDailyGain ||
    JSON.stringify(result.cooldowns) !== JSON.stringify(xpCooldowns);
  if (!changed) return;
  petXp = result.xp;
  xpDailyDate = result.dailyDate;
  xpDailyGain = result.dailyGain;
  xpCooldowns = { ...result.cooldowns };
  const unlockedAny = result.awarded ? syncTracksForCurrentLevel(true, true) : false;
  persistAppState();
  if (result.awarded || unlockedAny) {
    pushPetConfig();
    panel?.refresh();
    if (unlockedAny) tray?.refresh();
  }
}

function pushPetConfig(): void {
  pet?.sendConfig(currentPetConfig());
}

function sendExpressionPreview(
  expression: ExpressionId,
  durationMs = resolveExpressionDuration(expressionDurationMs, expression, EXPRESSION_PREVIEW_MS),
): void {
  lastRandomExpression = expression;
  const now = Date.now();
  const elapsed = now - lastPreviewExpressionAt;
  if (elapsed >= 120) {
    if (previewExpressionTimer) {
      clearTimeout(previewExpressionTimer);
      previewExpressionTimer = null;
    }
    pendingPreviewExpression = null;
    lastPreviewExpressionAt = now;
    pet?.sendPreviewExpression(expression, durationMs);
  } else {
    pendingPreviewExpression = { expression, durationMs };
    if (!previewExpressionTimer) {
      previewExpressionTimer = setTimeout(() => {
        previewExpressionTimer = null;
        const queued = pendingPreviewExpression;
        pendingPreviewExpression = null;
        if (!queued) return;
        lastPreviewExpressionAt = Date.now();
        pet?.sendPreviewExpression(queued.expression, queued.durationMs);
      }, 120 - elapsed);
    }
  }
}

function applyAccessories(next: AccessoryId[]): void {
  const unchanged =
    next.length === accessories.length && next.every((id, index) => id === accessories[index]);
  if (unchanged) return;
  accessories = next;
  persistAppState();
  pushPetConfig();
  panel?.refresh();
  tray?.refresh();
}

function randomizeAccessories(): AccessoryId[] {
  const next = pickRandomAccessories(accessories);
  applyAccessories(next);
  return next;
}

function randomizeExpression(): ExpressionId {
  const nextExpr = pickRandomExpression(lastRandomExpression);
  lastRandomExpression = nextExpr;
  if (!(pet?.isSleeping() ?? false)) {
    sendExpressionPreview(nextExpr);
  }
  return nextExpr;
}

function randomizeStyle(): void {
  randomizeAccessories();
  randomizeExpression();
}

function clearAccessories(): void {
  applyAccessories([]);
}

function pushIdleBlockers(): void {
  pet?.sendIdleBlockers({
    menuOpen: panelViewOpen === 'menu',
    lockScreenActive,
  });
}

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  if (process.platform === 'win32') app.setAppUserModelId('top.qunyou.pet');
  if (process.platform === 'darwin') app.dock?.hide();

  app.on('activate', () => {
    pet?.show();
  });

  app.on('second-instance', () => {
    pet?.show();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    persistAppState(true);
    if (autoUpdateStartTimer !== null) clearTimeout(autoUpdateStartTimer);
    if (autoUpdateInterval !== null) clearInterval(autoUpdateInterval);
    mouseClickWatcher?.dispose();
    keyboardPressWatcher?.dispose();
    music?.dispose();
    effects?.setNewYearRain(false);
    effects?.close();
    lockScreen?.close();
    lockScreenActive = false;
  });

  // Tray app: hiding/closing the pet window must not quit the process.
  app.on('window-all-closed', () => {
    // Intentionally empty.
  });

  const cancelActiveMeepo = (): void => {
    pet?.cancelFlight();
    effects?.clearMeepo();
  };
  powerMonitor.on('suspend', cancelActiveMeepo);
  powerMonitor.on('lock-screen', cancelActiveMeepo);

  void app.whenReady().then(start);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isHitRegion(value: unknown): value is HitEllipse {
  if (typeof value !== 'object' || value === null) return false;
  const region = value as Record<string, unknown>;
  return (
    isFiniteNumber(region.cx) &&
    isFiniteNumber(region.cy) &&
    isFiniteNumber(region.rx) &&
    isFiniteNumber(region.ry) &&
    region.rx > 0 &&
    region.ry > 0
  );
}

function quit(): void {
  isQuitting = true;
  if (previewExpressionTimer) {
    clearTimeout(previewExpressionTimer);
    previewExpressionTimer = null;
  }
  pendingPreviewExpression = null;
  mouseClickWatcher?.dispose();
  keyboardPressWatcher?.dispose();
  music?.dispose();
  effects?.setNewYearRain(false);
  effects?.close();
  lockScreen?.close();
  lockScreenActive = false;
  panel?.destroy();
  app.quit();
}

const LOCK_SCREEN_BUBBLE_LINE = '坏了，我成替身了';

function setLockScreenActive(enabled: boolean): void {
  const next = !!enabled;
  const wasActive = lockScreenActive;
  if (next) {
    pet?.cancelFlight();
    effects?.clearMeepo();
  }
  lockScreenActive = next;
  lockScreen?.setActive(next);
  if (next && !wasActive) pet?.sendSpecialBubble(LOCK_SCREEN_BUBBLE_LINE, 3200);
  panel?.refresh();
  pushIdleBlockers();
}

function start(): void {
  const appRoot = app.getAppPath();
  const assetsDir = path.join(appRoot, 'assets');
  voiceUrls = {
    ...Object.fromEntries(
      VOICE_CLIPS.map((clip) => [clip.id, pathToFileURL(path.join(assetsDir, 'voice', clip.file)).href]),
    ),
    burp: pathToFileURL(path.join(assetsDir, 'voice', 'burp.mp3')).href,
  };
  saves = createSavesManager(app.getPath('userData'));
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const initResult = saves.init(buildDefaultSaveState);
  activeSlotId = initResult.activeSlotId;
  levelModifierUnlocked = initResult.levelModifierUnlocked;
  const savedState = initResult.activeState;
  const saved = savedState.position;
  applyPersistedState(savedState, false);
  lockScreenActive = false;
  const petPixels = petWindowPixels(petScale);
  edgeDocked = savedState.edgeDocked ? normalizeEdgeDocked(savedState.edgeDocked) : null;
  const fullSize = { width: petPixels, height: petPixels };
  const peekLayout = edgePeekLayout(petScale, edgePeekScale, edgeDocked ?? 'left');
  if (saved && isVisibleOnSomeDisplay(displays, saved, fullSize)) {
    const display = screen.getDisplayNearestPoint({
      x: Math.round(saved.x + (edgeDocked ? peekLayout.width : fullSize.width) / 2),
      y: Math.round(saved.y + (edgeDocked ? peekLayout.height : fullSize.height) / 2),
    });
    if (edgeDocked) {
      const wa = display.workArea;
      // Migrate legacy peek-sized saved bounds (whose x sat at wa.right - peekWidth).
      const isLegacyRight =
        edgeDocked === 'right' &&
        Math.abs(saved.x + peekLayout.width - (wa.x + wa.width)) <= 6;
      const rawX = edgeDocked === 'left' ? wa.x : wa.x + wa.width - fullSize.width;
      const rawY = isLegacyRight ? saved.y - peekLayout.boxY : saved.y;
      currentPosition = clampToDisplay(display, rawX, rawY, fullSize);
    } else {
      currentPosition = clampToDisplay(display, saved.x, saved.y, fullSize);
    }
  } else {
    edgeDocked = null;
    currentPosition = defaultPosition(primary.workArea, fullSize);
  }

  pet = createPetWindow({
    preloadPath: path.join(__dirname, '../preload/preload.js'),
    htmlPath: path.join(__dirname, '../renderer/index.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
    initialPosition: currentPosition,
    initialScalePercent: petScale,
    initialPeekScale: edgePeekScale,
    initialDocked: edgeDocked,
    onPositionCommit: (position, docked) => {
      currentPosition = position;
      edgeDocked = docked;
      persistAppState();
      syncNewYearRain();
    },
  });
  pet.window.webContents.once('did-finish-load', () => {
    pushPetConfig();
    pushIdleBlockers();
    music?.resyncRenderer();
  });

  pet.window.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    pet?.window.hide();
  });

  effects = createEffectsController({
    preloadPath: path.join(__dirname, '../preload/effects.js'),
    htmlPath: path.join(__dirname, '../overlay/overlay.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
    beforeRaise: () => {
      if (pet && !pet.window.isDestroyed()) pet.window.moveTop();
    },
  });
  lockScreen = createLockScreenController({
    preloadPath: path.join(__dirname, '../preload/lockscreen.js'),
    htmlPath: path.join(__dirname, '../lockscreen/lockscreen.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
    count: lockScreenCount,
    petScale,
  });

  mouseClickWatcher = createMouseClickWatcher({
    cacheDir: path.join(app.getPath('userData'), 'cache'),
    onClick: () => {
      if (!followClick || lockScreenActive || (panel?.isOpen() ?? false)) {
        return;
      }
      pet?.sendFollowClick();
    },
  });
  mouseClickWatcher.setEnabled(followClick);
  keyboardPressWatcher = createKeyboardPressWatcher({
    cacheDir: path.join(app.getPath('userData'), 'cache'),
    onKeyPress: (key) => {
      if (!followKeyboard || lockScreenActive || (panel?.isOpen() ?? false)) {
        return;
      }
      pet?.sendFollowKeyboard(false, key);
    },
    onCtrlC: () => {
      if (!followKeyboard || lockScreenActive || (panel?.isOpen() ?? false)) {
        return;
      }
      pet?.sendFollowKeyboard(true);
    },
  });
  keyboardPressWatcher.setEnabled(followKeyboard);
  mediaKeys = createMediaKeys({
    cacheDir: path.join(app.getPath('userData'), 'cache'),
  });
  if (effectiveQuickMusicMode() === 'media') mediaKeys.warmUp();

  function syncNewYearRain(): void {
    const musicState = music?.getState();
    const active =
      !isQuitting &&
      !petWindowHidden &&
      musicState?.trackId === 'gongxi-facai' &&
      musicState.status === 'playing' &&
      pet !== null &&
      !pet.window.isDestroyed() &&
      pet.window.isVisible();
    if (active && pet) {
      const bounds = pet.window.getBounds();
      effects?.setNewYearRain(true, {
        x: bounds.x + bounds.width / 2,
        y: bounds.y + bounds.height / 2,
      });
    } else {
      effects?.setNewYearRain(false);
    }
  }

  pet.window.on('hide', () => {
    petWindowHidden = true;
    syncNewYearRain();
  });

  music = createMusicController({
    assetsDir,
    initial: {
      musicTrack,
      musicVolume,
      musicMuted,
      musicLoop,
      musicRandomPool,
      unlockedTracks: [...unlockedTracks],
    },
    send: (command) => pet?.sendMusic(command),
    onPanel: (state) => panel?.pushMusic(state),
    hasPanelListener: () => panel?.isSettingsOpen() ?? false,
    onTray: () => {
      tray?.refresh();
      syncNewYearRain();
    },
    onPersist: () => persistAppState(),
    onError: (message) => console.warn('[qunyou-pet] music:', message),
  });

  tray = createTray({
    iconPath: path.join(assetsDir, 'tray.png'),
    onShow: () => pet?.show(),
    onQuit: quit,
    isAutoStartEnabled,
    setAutoStartEnabled,
    isLockScreenActive: () => lockScreenActive,
    setLockScreenActive,
    getMusicState: () => music?.getState() ?? defaultMusicState(),
    onMusicToggle: () => music?.toggle(),
    onMusicPrev: () => music?.prev(),
    onMusicNext: () => music?.next(),
    onMusicSelect: (trackId) => music?.select(trackId),
    onMusicLoop: (loop) => music?.setLoop(loop),
    getAccessoryCount: () => accessories.length,
    onRandomizeStyle: randomizeStyle,
    onRandomizeAccessories: () => {
      randomizeAccessories();
    },
    onRandomizeExpression: () => {
      randomizeExpression();
    },
    onClearAccessories: clearAccessories,
    getSaveSlots: () => saves?.list().slots ?? [],
    onSwitchSaveSlot: (slotId) => {
      switchSaveSlot(slotId);
    },
  });

  registerIpcHandlers(pet);
  panel = createPanelController({
    preloadPath: path.join(__dirname, '../preload/panel.js'),
    htmlPath: path.join(__dirname, '../panel/panel.html'),
    petWindow: pet.window,
    buildModel: buildPanelModel,
    onCommand: handlePanelCommand,
    onOpenChange: (open, view) => {
      if (open) {
        pet?.cancelFlight();
        effects?.clearMeepo();
      }
      panelViewOpen = open ? view : null;
      pet?.setMenuOpen(open, view);
      pushIdleBlockers();
    },
    onRaised: () => arrangeLayers(),
  });

  // Deterministic layer order: effect overlay (if visible) > pet window > settings/menu panel.
  // The panel sits at the bottom of the always-on-top stack so it never blocks previewing the pet/effects.
  function arrangeLayers(): void {
    if (pet && !pet.window.isDestroyed()) pet.window.moveTop();
    effects?.raiseVisible();
  }
  pet.window.on('focus', arrangeLayers);
  pet.window.on('show', () => {
    petWindowHidden = false;
    arrangeLayers();
    syncNewYearRain();
  });
  scheduleAutoUpdateCheck();
}

function registerIpcHandlers(petController: PetWindowController): void {
  const fromPet = (sender: Electron.WebContents): boolean => sender === petController.window.webContents;

  ipcMain.on(IPC.setHitRegion, (event, region: unknown) => {
    if (fromPet(event.sender) && isHitRegion(region)) petController.setHitRegion(region);
  });
  ipcMain.on(IPC.hovered, (event) => {
    if (fromPet(event.sender)) petController.hovered();
  });
  ipcMain.on(IPC.awardXp, (event, source: unknown) => {
    if (fromPet(event.sender)) awardXp(source);
  });
  ipcMain.on(IPC.dropHover, (event, active: unknown) => {
    if (fromPet(event.sender) && typeof active === 'boolean') petController.setDropHover(active);
  });
  ipcMain.on(IPC.dragStart, (event, x: unknown, y: unknown) => {
    if (fromPet(event.sender) && isFiniteNumber(x) && isFiniteNumber(y)) petController.dragStart(x, y);
  });
  ipcMain.on(IPC.dragMove, (event, x: unknown, y: unknown) => {
    if (fromPet(event.sender) && isFiniteNumber(x) && isFiniteNumber(y)) petController.dragMove(x, y);
  });
  ipcMain.handle(IPC.dragEnd, (event) => ({
    docked: fromPet(event.sender) ? petController.dragEnd() : false,
  }));
  const voiceAssetFiles = new Map<string, string>([
    ...VOICE_CLIPS.map((clip) => [clip.id, clip.file] as [string, string]),
    ['burp', 'burp.mp3'],
  ]);
  const voiceAssetCache = new Map<string, Uint8Array>();
  ipcMain.handle(IPC.voiceAsset, async (event, raw: unknown) => {
    if (!fromPet(event.sender) || typeof raw !== 'string') return new Uint8Array();
    const cached = voiceAssetCache.get(raw);
    if (cached) return cached;
    const file = voiceAssetFiles.get(raw);
    if (!file) return new Uint8Array();
    try {
      const buffer = await readFile(path.join(app.getAppPath(), 'assets', 'voice', file));
      const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      voiceAssetCache.set(raw, bytes);
      return bytes;
    } catch {
      return new Uint8Array();
    }
  });
  ipcMain.on(IPC.expandPet, (event) => {
    if (fromPet(event.sender)) petController.expand();
  });
  ipcMain.on(IPC.finishDock, (event, side: unknown) => {
    if (fromPet(event.sender) && (side === 'left' || side === 'right')) {
      petController.finishDock(side);
    }
  });
  ipcMain.on(IPC.cancelDock, (event) => {
    if (fromPet(event.sender)) petController.cancelDock();
  });
  ipcMain.on(IPC.wake, (event) => {
    if (fromPet(event.sender)) {
      petController.setSleeping(false);
      panel?.refresh();
    }
  });
  ipcMain.on(IPC.showMenu, (event) => {
    if (!fromPet(event.sender) || !panel) return;
    if (panel.isOpen()) panel.close();
    else panel.open();
  });
  ipcMain.on(IPC.setDancing, (event, dancing: unknown) => {
    if (fromPet(event.sender) && typeof dancing === 'boolean') {
      danceActive = dancing;
      panel?.refresh();
    }
  });
  ipcMain.on(IPC.cancelWalk, (event) => {
    if (fromPet(event.sender)) petController.cancelWalk();
  });
  ipcMain.on(IPC.toggleLockScreen, (event) => {
    if (!fromPet(event.sender)) return;
    setLockScreenActive(!lockScreenActive);
  });
  ipcMain.handle(IPC.panelOpenExternal, async (_event, raw: unknown) => {
    if (typeof raw !== 'string') return false;
    try {
      const url = new URL(raw);
      if (
        url.protocol !== 'https:' ||
        url.hostname !== 'github.com' ||
        !url.pathname.startsWith('/wurenrumian/qunyou-pet')
      ) {
        return false;
      }
      await shell.openExternal(url.toString());
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle(IPC.panelCheckUpdate, () => checkForUpdate(app.getVersion()));
  ipcMain.handle(IPC.panelDownloadUpdate, () => downloadUpdate());
  ipcMain.handle(IPC.panelInstallUpdate, () => installDownloadedUpdate());
  ipcMain.handle(IPC.panelUpdateStatus, () => getUpdateStatus());
  ipcMain.handle(IPC.panelCancelUpdate, () => cancelUpdateDownload());
  ipcMain.on(IPC.chargeBurstPrewarm, (event) => {
    if (!fromPet(event.sender)) return;
    const bounds = petController.window.getBounds();
    effects?.prewarmBurst({
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    });
  });
  ipcMain.on(IPC.sunStart, (event, durationMs: unknown) => {
    if (!fromPet(event.sender) || !isFiniteNumber(durationMs)) return;
    const bounds = petController.window.getBounds();
    effects?.sun(
      { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
      petScale / 100,
      durationMs,
    );
  });
  ipcMain.on(IPC.sunEnd, (event) => {
    if (fromPet(event.sender)) effects?.clearSun();
  });
  ipcMain.on(IPC.chargeBurst, (event, request: unknown) => {
    if (!fromPet(event.sender) || !isChargeBurstRequest(request)) return;
    const bounds = petController.window.getBounds();
    effects?.burst(
      {
        ...request,
        foods: [...chargeBurstFoods],
        foodRatio: chargeBurstFoodRatio,
        edgeMode: chargeBurstEdgeMode,
      },
      {
        x: bounds.x + bounds.width / 2,
        y: bounds.y + bounds.height / 2,
      },
    );
  });
  ipcMain.on(IPC.longPressAim, (event, request: unknown) => {
    if (!fromPet(event.sender) || !isLongPressAimRequest(request)) return;
    const bounds = petController.window.getBounds();
    petController.setAiming(true);
    effects?.aim(
      request,
      { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
      petScale / 100,
      request.mode === 'meepo' ? longPressTuning.meepoClones : undefined,
    );
  });
  ipcMain.on(IPC.longPressAimEnd, (event) => {
    if (!fromPet(event.sender)) return;
    petController.setAiming(false);
    effects?.clearAim();
  });
  ipcMain.on(IPC.longPressExecute, (event, request: unknown) => {
    if (!fromPet(event.sender) || !isLongPressExecuteRequest(request)) return;
    const bounds = petController.window.getBounds();
    const origin = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const display = screen.getDisplayNearestPoint({
      x: Math.round(origin.x),
      y: Math.round(origin.y),
    });
    const target = resolveAimTarget(origin, request.target, request.facing, display.bounds);
    petController.cancelFlight();
    effects?.clearMeepo();
    if (request.mode === 'walk') {
      // "走过去": walk the real pet window straight to the pointer; no overlay effect.
      effects?.clearAim();
      petController.walkTo(request.target, request.facing);
      return;
    }
    const durationByMode: Record<LongPressEffectMode, number> = {
      sonic: longPressTuning.sonicDurationMs,
      laser: longPressTuning.laserDurationMs,
      ram: longPressTuning.ramCrackMs,
      blessing: longPressTuning.blessingHoldMs,
      herd: longPressTuning.herdDurationMs,
      walk: 0,
      fire: longPressTuning.fireDurationMs,
      firebreath: longPressTuning.firebreathDurationMs,
      squeal: longPressTuning.squealDurationMs,
      railgun: longPressTuning.railgunDurationMs,
      firework: longPressTuning.fireworkDurationMs,
      sandevistan: longPressTuning.sandevistanDurationMs,
      purple: longPressTuning.purpleDurationMs,
      meepo: longPressTuning.meepoDurationMs,
      net: longPressTuning.netDurationMs,
    };
    const durationMs =
      request.mode === 'railgun'
        ? railgunDurationMsForCharge(durationByMode.railgun, request.charge)
        : request.mode === 'meepo'
          ? meepoFightMs(durationByMode.meepo, request.charge)
          : durationByMode[request.mode];
    if (request.mode === 'meepo') {
      effects?.clearAim();
      const cloneCount = longPressTuning.meepoClones;
      const gopher = meepoGopherEnabled;
      petController.playMeepoApproach({
        target,
        facing: request.facing,
        unit: petScale / 100,
        fightMs: durationMs,
        cloneCount,
        charge: request.charge,
        gopher,
        onCast: (safeTarget) => {
          effects?.execute(
            { ...request, target: safeTarget },
            origin,
            petScale / 100,
            { durationMs, maxBounces: 0, count: cloneCount, gopher },
          );
        },
        onCancel: () => {
          effects?.clearMeepo();
        },
      });
      return;
    }
    if (request.mode === 'sonic') {
      // The real pet window flies: spin + gravity + bounces, then returns home untouched;
      // emit a launch sonic ring and cyan bounce shockwaves scaled by actual launch/impact speed.
      effects?.clearAim();
      petController.playSonicFlight({
        target,
        charge: request.charge,
        facing: request.facing,
        durationMs,
        maxBounces: longPressTuning.sonicMaxBounces,
        gravity: longPressTuning.sonicGravity,
        onLaunch: (intensity) => {
          effects?.execute({ ...request, charge: intensity, target }, origin, petScale / 100, {
            durationMs: 420,
            maxBounces: 0,
            count: 0,
          });
        },
        onBounce: (point, intensity) => {
          petController.sendSonicBounce(intensity);
          effects?.execute(
            {
              mode: 'sonic',
              charge: intensity,
              facing: request.facing,
              target: point,
            },
            point,
            petScale / 100,
            { durationMs: 420, maxBounces: 1, count: 0 },
          );
        },
      });
      return;
    }
    if (request.mode === 'ram') {
      // The real pet window dashes to the target; the overlay only paints crisp impact cracks.
      effects?.clearAim();
      petController.playRamDash(target, () => {
        // Use the same pet-display-resolved target the real pig dashed to.
        effects?.execute({ ...request, target }, origin, petScale / 100, {
          durationMs,
          maxBounces: 0,
          count: 0,
        });
      });
      return;
    }
    if (
      request.mode === 'fire' ||
      request.mode === 'firebreath' ||
      request.mode === 'squeal' ||
      request.mode === 'railgun' ||
      request.mode === 'firework' ||
      request.mode === 'sandevistan' ||
      request.mode === 'purple' ||
      request.mode === 'net'
    ) {
      effects?.clearAim();
    }
    effects?.execute(request, origin, petScale / 100, {
      durationMs,
      maxBounces: 0,
      count:
        request.mode === 'herd'
          ? longPressTuning.herdCount
          : request.mode === 'firework'
            ? longPressTuning.fireworkCount
            : 0,
    });
  });
  ipcMain.handle(IPC.requestWalk, (event) => {
    if (!fromPet(event.sender)) return { walked: false };
    return petController.requestWalk();
  });
  ipcMain.on(IPC.musicEvent, (event, payload: unknown) => {
    if (!fromPet(event.sender) || !isMusicAudioEvent(payload)) return;
    music?.handleEvent(payload);
  });
  ipcMain.on(IPC.musicRandom, (event) => {
    if (!fromPet(event.sender)) return;
    music?.toggleRandom();
  });
  ipcMain.on(IPC.mediaKey, (event, action: unknown) => {
    if (!fromPet(event.sender) || !isMediaKeyAction(action)) return;
    mediaKeys?.sendMediaKey(action);
  });
  ipcMain.handle(IPC.unlockLevelModifier, (event) => {
    if (!fromPet(event.sender) || !saves) return false;
    const unlocked = saves.unlockLevelModifier(snapshotSaveableState());
    if (!unlocked) return false;
    levelModifierUnlocked = true;
    pushPetConfig();
    panel?.refresh();
    tray?.refresh();
    return true;
  });
}

function isChargeBurstRequest(value: unknown): value is ChargeBurstRequest {
  if (typeof value !== 'object' || value === null) return false;
  const request = value as Record<string, unknown>;
  return (
    isResolvedChargeBurstMode(request.mode) &&
    (request.facing === 'left' || request.facing === 'right')
  );
}

function isScreenPoint(value: unknown): value is { x: number; y: number } {
  if (typeof value !== 'object' || value === null) return false;
  const point = value as Record<string, unknown>;
  return isFiniteNumber(point.x) && isFiniteNumber(point.y);
}

function isLongPressAimRequest(value: unknown): value is LongPressAimRequest {
  if (typeof value !== 'object' || value === null) return false;
  const request = value as Record<string, unknown>;
  return (
    isResolvedLongPressMode(request.mode) &&
    (request.facing === 'left' || request.facing === 'right') &&
    isFiniteNumber(request.charge) &&
    isScreenPoint(request.target)
  );
}

function isLongPressExecuteRequest(value: unknown): value is LongPressExecuteRequest {
  if (typeof value !== 'object' || value === null) return false;
  const request = value as Record<string, unknown>;
  return (
    isLongPressEffectMode(request.mode) &&
    (request.facing === 'left' || request.facing === 'right') &&
    isFiniteNumber(request.charge) &&
    isScreenPoint(request.target)
  );
}

function buildPanelItems(): PanelItem[] {
  const sleeping = pet?.isSleeping() ?? false;
  const items: PanelItem[] = [
    {
      kind: 'sleep',
      id: 'sleep',
      label: sleeping ? '起床' : '睡觉',
      hint: sleeping ? '叫醒群友，伸个懒腰' : '拉上小被子，打个盹',
      icon: sleeping ? 'sun' : 'moon',
      tone: 'sky',
      active: sleeping,
    },
    {
      kind: 'action',
      id: 'dance1',
      action: 'dance',
      label: '蹦迪1',
      hint: danceActive ? '正在蹦迪1，再点一下停下' : '跟着节拍跳一段',
      icon: 'music',
      tone: 'rose',
      active: danceActive,
    },
    {
      kind: 'action',
      id: 'dance2',
      action: 'dance2',
      label: '蹦迪2',
      hint: '原版彩虹蹦迪，颜色闪得飞快',
      icon: 'music',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'hop',
      action: 'hop',
      label: '蹦跳',
      hint: '先蹲下蓄力，再高高弹起，落地回弹',
      icon: 'hop',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'heart',
      action: 'heart',
      label: '红心',
      hint: '眼冒红心或周身飘起红心，还会蹦跳两下',
      icon: 'heart',
      tone: 'rose',
    },
    {
      kind: 'action',
      id: 'sun',
      action: 'sun',
      label: '太阳',
      hint: '金光一闪，变成金太阳普照大地',
      icon: 'sun',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'shake',
      action: 'shake',
      label: '定向抖',
      hint: '沿着小猪面朝的方向前后抖动',
      icon: 'shake',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'tap',
      action: 'tap',
      label: '点击',
      hint: '朝面朝的方向快速前顶一下，再弹回来',
      icon: 'tap',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'ram',
      action: 'ram',
      label: '拱一下',
      hint: '生气地朝面朝方向拱出去，再收回来',
      icon: 'ram',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'toss',
      action: 'toss',
      label: '顶飞',
      hint: '一头把吊着的小猪顶飞出去',
      icon: 'toss',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'hang',
      action: 'hang',
      label: '吊着',
      hint: '被绳子吊起来晃来晃去',
      icon: 'hang',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'tremble',
      action: 'tremble',
      label: '蓄力抖',
      hint: '朝不规则方向越抖越厉害，像在蓄力',
      icon: 'charge',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'spin',
      action: 'spin',
      label: '旋转',
      hint: '绕着自己转一圈',
      icon: 'spin',
      tone: 'moss',
    },
    {
      kind: 'action',
      id: 'spinReverse',
      action: 'spinReverse',
      label: '反向旋转',
      hint: '反方向绕自己转一圈',
      icon: 'spinReverse',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'roll',
      action: 'roll',
      label: '翻身',
      hint: '骨碌碌翻个身',
      icon: 'roll',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'wiggle',
      action: 'wiggle',
      label: '奔跑',
      hint: '撒开腿原地小跑一阵',
      icon: 'wiggle',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'stroll',
      action: 'stroll',
      label: '溜达',
      hint: '慢悠悠地原地溜达一圈',
      icon: 'stroll',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'side',
      action: 'side',
      label: '畏缩',
      hint: '缩起身子，再慢慢爬起来',
      icon: 'blush',
      tone: 'rose',
    },
    {
      kind: 'action',
      id: 'revive',
      action: 'revive',
      label: '复活',
      hint: '灰猪翻起身，重新变回粉色',
      icon: 'revive',
      tone: 'sage',
    },
    {
      kind: 'action',
      id: 'fall',
      action: 'fall',
      label: '倒地',
      hint: '站着站着，一头栽倒',
      icon: 'fall',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'dead',
      action: 'dead',
      label: '阵亡',
      hint: '一动不动，躺平装死',
      icon: 'dead',
      tone: 'ink',
    },
    {
      kind: 'settings',
      id: 'settings',
      label: '设置',
      hint: '打开小院，调一调群友的日常',
      icon: 'settings',
      tone: 'sage',
    },
    {
      kind: 'quit',
      id: 'quit',
      label: '退出',
      hint: '让群友先回家休息',
      icon: 'exit',
      tone: 'ink',
    },
  ];
  const macroItems: PanelItem[] = [
    {
      kind: 'macro',
      id: 'macro-charge',
      macroId: 'charge',
      label: '蓄力爆猪',
      hint: '自动蓄力爆开，按当前爆猪设置喷出小猪和食物',
      icon: 'charge',
      tone: 'terracotta',
    },
    {
      kind: 'macro',
      id: 'macro-feed',
      macroId: 'feed',
      label: '投喂',
      hint: '喂给小猪在互动页选中的食物',
      icon: 'food',
      tone: 'gold',
    },
    {
      kind: 'macro',
      id: 'macro-lockScreen',
      macroId: 'lockScreen',
      label: '猪猪锁屏',
      hint: lockScreenActive ? '关闭桌面空降小猪' : '在桌面空降小猪',
      icon: 'screen',
      tone: 'sky',
      active: lockScreenActive,
    },
    ...combos.map((combo, index): PanelItem => ({
      kind: 'macro',
      id: `macro-${comboMacroId(combo.id)}`,
      macroId: comboMacroId(combo.id),
      label: combo.label,
      hint:
        combo.steps.length > 0
          ? `组合动作 · ${combo.steps.length} 步`
          : '组合动作（先在动作 → 组合编排添加步骤）',
      icon: 'combo',
      tone: index % 2 === 0 ? 'sage' : 'rose',
    })),
    ...EXPRESSION_IDS.map((exprId, index): PanelItem => ({
      kind: 'macro',
      id: `macro-${expressionMacroId(exprId)}`,
      macroId: expressionMacroId(exprId),
      label: EXPRESSION_META[exprId].label,
      hint: `表情 · ${EXPRESSION_META[exprId].triggerSummary}`,
      icon: 'face',
      tone: index % 2 === 0 ? 'rose' : 'sage',
    })),
  ];
  const withMacros: PanelItem[] = [...items.slice(0, -2), ...macroItems, ...items.slice(-2)];
  return withMacros.map((item) => {
    if (item.kind === 'action' && isMenuAction(item.action)) {
      return { ...item, selected: menuActions.includes(item.action) };
    }
    if (item.kind === 'macro') {
      return { ...item, selected: menuMacros.includes(item.macroId) };
    }
    return item;
  });
}

function buildPanelModel(view: PanelView): PanelModel {
  const savesSnap = saves?.list();
  return {
    view,
    version: app.getVersion(),
    autoStart: isAutoStartEnabled(),
    autoWalk,
    autoCheckUpdate,
    followClick,
    followKeyboard,
    followKeyboardStyle,
    mirror,
    petScale,
    heartStyle,
    heartCount,
    longPressMode,
    longPressPool: [...longPressPool],
    longPressTuning: { ...longPressTuning },
    meepoGopherEnabled,
    chargeBurstMode,
    chargeBurstFoods: [...chargeBurstFoods],
    chargeBurstFoodRatio,
    chargeBurstEdgeMode,
    feedFood,
    combos: cloneCombos(combos),
    menuMacros: [...menuMacros],
    lockScreen: lockScreenActive,
    lockScreenCount,
    edgePeekScale,
    dockMotionEnabled,
    dockBubbleEnabled,
    randomIdleEnabled,
    randomIdleActions: [...randomIdleActions],
    randomIdleMinSec,
    randomIdleMaxSec,
    petXp,
    customTitle,
    xpToday: xpGainedToday(xpDailyDate, xpDailyGain),
    xpDailyCap: XP_DAILY_CAP,
    activeSlotId: savesSnap?.activeSlotId ?? activeSlotId,
    saveSlots: savesSnap?.slots ?? [],
    savesError: savesSnap?.lastError ?? null,
    levelModifierUnlocked: savesSnap?.levelModifierUnlocked ?? levelModifierUnlocked,
    music: music?.getState() ?? defaultMusicState(),
    unlockedTracks: [...unlockedTracks],
    edgeDocked,
    bubbleEnabled,
    bubbleChance,
    bubbleCustomLines: bubbleCustomLines.map((line) => ({ ...line })),
    bubbleMixBuiltin,
    bubbleDisabledMounts: [...bubbleDisabledMounts],
    bubbleDisabledLines: [...bubbleDisabledLines],
    voiceEnabled,
    sfxEnabled,
    voiceVolume,
    voiceMuted,
    musicNotes,
    musicQuickHover,
    themePreference,
    quickMusicMode: effectiveQuickMusicMode(),
    mediaKeysSupported: MEDIA_KEYS_SUPPORTED,
    musicHeadphones,
    accessories: [...accessories],
    expressionEnabled,
    expressionDurationMs,
    items: buildPanelItems(),
    menuActions: [...menuActions],
    actionRounds: { ...actionRounds },
  };
}

function resolveMacroSteps(macroId: string): ComboStep[] | null {
  if (macroId === 'charge') return [{ id: 'macro-charge', type: 'charge' }];
  if (macroId === 'feed') return [{ id: 'macro-feed', type: 'feed', food: pickConcreteFood(feedFood) }];
  if (macroId === 'lockScreen') return [{ id: 'macro-lockScreen', type: 'lockScreen' }];
  if (!macroId.startsWith('combo:')) return null;
  const combo = combos.find((entry) => comboMacroId(entry.id) === macroId);
  if (!combo || combo.steps.length === 0) return null;
  return combo.steps.map((step) => {
    const cloned = cloneComboStep(step);
    return cloned.type === 'feed' ? { ...cloned, food: pickConcreteFood(cloned.food) } : cloned;
  });
}

function handlePanelCommand(
  command: PanelCommand,
  _view: PanelView,
): { close?: boolean; view?: PanelView } {
  switch (command.type) {
    case 'action':
      pet?.sendAction(command.action);
      return command.keepOpen ? {} : { close: true };
    case 'sleep':
      pet?.setSleeping(!pet.isSleeping());
      panel?.refresh();
      return command.keepOpen ? {} : { close: true };
    case 'set-autostart':
      setAutoStartEnabled(command.enabled);
      tray?.refresh();
      return {};
    case 'set-menu-action': {
      if (!isMenuAction(command.action)) return {};
      const already = menuActions.includes(command.action);
      if (command.enabled) {
        if (already) return {};
        if (menuActions.length + menuMacros.length >= MENU_ACTION_LIMIT) return {};
        menuActions = MENU_SELECTABLE_ACTIONS.filter(
          (action) => action === command.action || menuActions.includes(action),
        );
      } else {
        if (!already || menuActions.length <= 1) return {};
        menuActions = menuActions.filter((action) => action !== command.action);
      }
      persistAppState();
      return {};
    }
    case 'set-auto-walk':
      autoWalk = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-auto-check-update':
      autoCheckUpdate = command.enabled;
      persistAppState();
      scheduleAutoUpdateCheck();
      return {};
    case 'set-follow-click':
      followClick = command.enabled;
      mouseClickWatcher?.setEnabled(followClick);
      persistAppState();
      return {};
    case 'set-follow-keyboard':
      followKeyboard = command.enabled;
      keyboardPressWatcher?.setEnabled(followKeyboard);
      persistAppState();
      return {};
    case 'set-follow-keyboard-style': {
      if (!isFollowKeyboardStyle(command.style)) return {};
      if (followKeyboardStyle === command.style) return {};
      followKeyboardStyle = command.style;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-random-idle-enabled':
      if (typeof command.enabled !== 'boolean') return {};
      randomIdleEnabled = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-random-idle-action': {
      if (
        !(RANDOM_IDLE_ACTIONS as readonly string[]).includes(command.action) ||
        typeof command.enabled !== 'boolean'
      ) {
        return {};
      }
      const selected = new Set(randomIdleActions);
      if (command.enabled) selected.add(command.action);
      else selected.delete(command.action);
      // An empty pool is treated as corrupt state; keep at least one action and use the switch to disable.
      if (selected.size === 0) return {};
      randomIdleActions = RANDOM_IDLE_ACTIONS.filter((action) => selected.has(action));
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-random-idle-interval': {
      if (command.bound !== 'min' && command.bound !== 'max') return {};
      const next = normalizeRandomIdleSeconds(command.seconds);
      if (next === null) return {};
      if (command.bound === 'min') {
        if (next === randomIdleMinSec) return {};
        randomIdleMinSec = Math.min(next, randomIdleMaxSec);
      } else {
        if (next === randomIdleMaxSec) return {};
        randomIdleMaxSec = Math.max(next, randomIdleMinSec);
      }
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-mirror':
      mirror = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-pet-scale': {
      const next = normalizePetScale(command.scale);
      if (next === null || next === petScale) return {};
      petScale = next;
      pet?.setScale(petScale);
      lockScreen?.setPetScale(petScale);
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-edge-peek-scale': {
      const next = normalizeEdgePeekScale(command.scale);
      if (next === null || next === edgePeekScale) return {};
      edgePeekScale = next;
      pet?.setPeekScale(edgePeekScale);
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-dock-motion':
      if (typeof command.enabled !== 'boolean' || dockMotionEnabled === command.enabled) return {};
      dockMotionEnabled = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-dock-bubble':
      if (typeof command.enabled !== 'boolean' || dockBubbleEnabled === command.enabled) return {};
      dockBubbleEnabled = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-heart-style': {
      const next = normalizeHeartStyle(command.style);
      if (next === null) return {};
      heartStyle = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-heart-count': {
      const next = normalizeHeartCount(command.count);
      if (next === null) return {};
      heartCount = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-action-round': {
      if (!isRoundAction(command.action)) return {};
      if (!Number.isFinite(command.rounds)) return {};
      const rounds = Math.min(
        ACTION_ROUND_MAX,
        Math.max(ACTION_ROUND_MIN, Math.round(command.rounds)),
      );
      const next: ActionRounds = { ...actionRounds };
      if (rounds <= ACTION_ROUND_MIN) delete next[command.action];
      else next[command.action] = rounds;
      actionRounds = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'reset-action-rounds': {
      if (Object.keys(actionRounds).length === 0) return {};
      actionRounds = {};
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-long-press-mode': {
      const next = normalizeLongPressMode(command.mode);
      if (next === null) return {};
      if (next !== longPressMode) {
        pet?.cancelFlight();
        effects?.clearMeepo();
      }
      longPressMode = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-long-press-pool': {
      const next = normalizeLongPressPool(command.pool);
      if (
        next.length === longPressPool.length &&
        next.every((mode, index) => mode === longPressPool[index])
      ) {
        return {};
      }
      longPressPool = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-long-press-tuning': {
      const value = normalizeLongPressTuningValue(command.key, command.value);
      if (value === null) return {};
      longPressTuning = { ...longPressTuning, [command.key]: value };
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-meepo-gopher': {
      if (typeof command.enabled !== 'boolean') return {};
      if (meepoGopherEnabled === command.enabled) return {};
      meepoGopherEnabled = command.enabled;
      persistAppState();
      return {};
    }
    case 'set-charge-burst-mode':
      if (!(CHARGE_BURST_MODES as readonly string[]).includes(command.mode)) return {};
      chargeBurstMode = command.mode;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-charge-burst-food': {
      if (
        !(FOOD_IDS as readonly string[]).includes(command.food) ||
        typeof command.enabled !== 'boolean'
      ) {
        return {};
      }
      const selected = new Set(chargeBurstFoods);
      if (command.enabled) selected.add(command.food);
      else selected.delete(command.food);
      chargeBurstFoods = normalizeChargeBurstFoods([...selected]) ?? [];
      persistAppState();
      return {};
    }
    case 'set-charge-burst-food-ratio': {
      const next = normalizeChargeBurstFoodRatio(command.ratio);
      if (next === null) return {};
      chargeBurstFoodRatio = next;
      persistAppState();
      return {};
    }
    case 'set-charge-burst-edge-mode': {
      const next = normalizeChargeBurstEdgeMode(command.edgeMode);
      if (next === null) return {};
      chargeBurstEdgeMode = next;
      persistAppState();
      return {};
    }
    case 'set-feed-food': {
      const next = normalizeFeedFood(command.food);
      if (next === null) return {};
      feedFood = next;
      persistAppState();
      return {};
    }
    case 'set-menu-macro': {
      if (typeof command.macroId !== 'string' || typeof command.enabled !== 'boolean') return {};
      const macroId = command.macroId;
      const combo = macroId.startsWith('combo:')
        ? combos.find((entry) => comboMacroId(entry.id) === macroId)
        : undefined;
      if (!isBuiltinMacroId(macroId) && !combo && expressionIdFromMacroId(macroId) === null) return {};
      const already = menuMacros.includes(macroId);
      if (command.enabled) {
        if (already) return {};
        if (menuActions.length + menuMacros.length >= MENU_ACTION_LIMIT) return {};
        if (combo && combo.steps.length === 0) return {};
        menuMacros = [...menuMacros, macroId];
      } else {
        if (!already) return {};
        menuMacros = menuMacros.filter((id) => id !== macroId);
      }
      persistAppState();
      return {};
    }
    case 'set-combos': {
      const next = normalizeCombos(command.combos);
      if (next === null) return {};
      combos = next;
      menuMacros = normalizeMenuMacros(menuMacros, combos) ?? [];
      persistAppState();
      return {};
    }
    case 'macro': {
      if (typeof command.macroId !== 'string') return {};
      const expression = expressionIdFromMacroId(command.macroId);
      if (expression) {
        if (!(pet?.isSleeping() ?? false)) {
          sendExpressionPreview(expression, resolveExpressionDuration(expressionDurationMs, expression));
        }
        return command.keepOpen ? {} : { close: true };
      }
      const steps = resolveMacroSteps(command.macroId);
      if (!steps) return {};
      pet?.sendSteps(steps);
      return command.keepOpen ? {} : { close: true };
    }
    case 'set-lock-screen':
      if (typeof command.enabled !== 'boolean') return {};
      setLockScreenActive(command.enabled);
      return {};
    case 'set-lock-screen-count': {
      if (
        typeof command.count !== 'number' ||
        !Number.isInteger(command.count) ||
        command.count < LOCK_SCREEN_COUNT_MIN ||
        command.count > LOCK_SCREEN_COUNT_MAX
      ) {
        return {};
      }
      lockScreenCount = command.count;
      persistAppState();
      lockScreen?.setCount(lockScreenCount);
      return {};
    }
    case 'set-custom-title': {
      if (typeof command.title !== 'string') return {};
      // An explicit empty string restores the default tier title; anything else must
      // pass trim / 1-12 chars / no control characters.
      if (command.title === '') {
        if (customTitle === '') return {};
        customTitle = '';
      } else {
        const result = validateCustomTitle(command.title);
        if (!result.ok || customTitle === result.value) return {};
        customTitle = result.value;
      }
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'feed': {
      const normalized = normalizeFeedFood(command.food);
      if (normalized === null) return {};
      pet?.sendFeed(pickConcreteFood(normalized));
      return {};
    }
    case 'music-toggle':
      music?.toggle();
      return {};
    case 'music-play':
      music?.play();
      return {};
    case 'music-pause':
      music?.pause();
      return {};
    case 'music-prev':
      music?.prev();
      return {};
    case 'music-next':
      music?.next();
      return {};
    case 'music-select':
      if (!isMusicTrackId(command.trackId) || !isTrackUnlocked(command.trackId, unlockedTracks)) {
        return {};
      }
      music?.select(command.trackId);
      return {};
    case 'music-seek':
      if (!isFiniteNumber(command.positionMs)) return {};
      music?.seek(command.positionMs);
      return {};
    case 'music-volume':
      if (!isFiniteNumber(command.volume)) return {};
      music?.setVolume(command.volume);
      return {};
    case 'music-toggle-mute':
      music?.toggleMute();
      return {};
    case 'music-loop':
      if (!isMusicLoopMode(command.loop)) return {};
      music?.setLoop(command.loop);
      return {};
    case 'music-random-track':
      if (!isMusicTrackId(command.trackId) || typeof command.enabled !== 'boolean') return {};
      if (command.enabled && !isTrackUnlocked(command.trackId, unlockedTracks)) return {};
      music?.setRandomTrack(command.trackId, command.enabled);
      return {};
    case 'set-music-notes': {
      if (typeof command.enabled !== 'boolean') return {};
      if (musicNotes === command.enabled) return {};
      musicNotes = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-music-quick-hover': {
      if (typeof command.enabled !== 'boolean') return {};
      if (musicQuickHover === command.enabled) return {};
      musicQuickHover = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-theme-preference': {
      if (!isThemePreference(command.preference)) return {};
      if (themePreference === command.preference) return {};
      themePreference = command.preference;
      nativeTheme.themeSource = themePreference;
      persistAppState();
      panel?.refresh();
      return {};
    }
    case 'set-quick-music-mode': {
      if (!isQuickMusicMode(command.mode)) return {};
      if (!MEDIA_KEYS_SUPPORTED && command.mode === 'media') return {};
      if (quickMusicMode === command.mode) return {};
      quickMusicMode = command.mode;
      persistAppState();
      pushPetConfig();
      if (effectiveQuickMusicMode() === 'media') mediaKeys?.warmUp();
      return {};
    }
    case 'set-accessory': {
      if (!isAccessoryId(command.id)) return {};
      const next = normalizeAccessories(
        command.enabled
          ? [...accessories, command.id]
          : accessories.filter((id) => id !== command.id),
      );
      if (!next) return {};
      applyAccessories(next);
      return {};
    }
    case 'randomize-accessories':
      randomizeAccessories();
      return {};
    case 'randomize-expression':
      randomizeExpression();
      return {};
    case 'randomize-style':
      randomizeStyle();
      return {};
    case 'clear-accessories':
      clearAccessories();
      return {};
    case 'set-music-headphones': {
      if (!isMusicHeadphonesMode(command.mode)) return {};
      if (musicHeadphones === command.mode) return {};
      musicHeadphones = command.mode;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-bubble-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      if (bubbleEnabled === command.enabled) return {};
      bubbleEnabled = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-bubble-chance': {
      const next = normalizeBubbleChance(command.chance);
      if (next === null || next === bubbleChance) return {};
      bubbleChance = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-bubble-custom-lines': {
      if (!Array.isArray(command.lines)) return {};
      const next = normalizeBubbleCustomLines(command.lines);
      if (JSON.stringify(next) === JSON.stringify(bubbleCustomLines)) return {};
      bubbleCustomLines = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-bubble-mix-builtin': {
      if (typeof command.enabled !== 'boolean') return {};
      const next = normalizeBubbleMixBuiltin(command.enabled);
      if (next === null || next === bubbleMixBuiltin) return {};
      bubbleMixBuiltin = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-bubble-disabled-mounts': {
      if (!Array.isArray(command.mounts)) return {};
      const next = normalizeDisabledBubbleMounts(command.mounts);
      if (JSON.stringify(next) === JSON.stringify(bubbleDisabledMounts)) return {};
      bubbleDisabledMounts = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-bubble-disabled-lines': {
      if (!Array.isArray(command.keys)) return {};
      const next = normalizeDisabledBuiltinLines(command.keys);
      if (JSON.stringify(next) === JSON.stringify(bubbleDisabledLines)) return {};
      bubbleDisabledLines = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-voice-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      if (voiceEnabled === command.enabled) return {};
      voiceEnabled = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-sfx-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      const next = normalizeSfxEnabled(command.enabled);
      if (next === null || next === sfxEnabled) return {};
      sfxEnabled = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-voice-volume': {
      const next = normalizeVoiceVolume(command.volume);
      if (next === null || next === voiceVolume) return {};
      voiceVolume = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-voice-toggle-mute': {
      voiceMuted = !voiceMuted;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'preview-voice':
      if (!isAuditionItemId(command.clipId)) return {};
      pet?.sendPreviewVoice(command.clipId);
      return {};
    case 'preview-bubble':
      pet?.sendPreviewBubble(command.mount, command.text);
      return {};
    case 'set-expression-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      if (expressionEnabled === command.enabled) return {};
      expressionEnabled = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-expression-duration': {
      if (command.durationMs !== null && typeof command.durationMs !== 'number') return {};
      const next = normalizeExpressionDuration(command.durationMs);
      if (command.durationMs !== null && next === null) return {};
      if (expressionDurationMs === next) return {};
      expressionDurationMs = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'preview-expression': {
      if (!isExpressionId(command.expression)) return {};
      sendExpressionPreview(command.expression);
      return {};
    }
    case 'save-switch': {
      switchSaveSlot(command.slotId);
      return {};
    }
    case 'save-fork': {
      if (!saves || !isSaveSlotId(command.targetSlotId)) return {};
      const result = saves.forkCurrent(command.targetSlotId, snapshotSaveableState(), {
        name: command.name,
        switchTo: command.switchTo,
      });
      if (result.ok && result.state) {
        activeSlotId = result.activeSlotId;
        levelModifierUnlocked = result.levelModifierUnlocked;
        applyPersistedState(result.state, true);
      }
      tray?.refresh();
      return {};
    }
    case 'save-rename': {
      if (!saves || !isSaveSlotId(command.slotId)) return {};
      saves.renameSlot(command.slotId, command.name);
      tray?.refresh();
      return {};
    }
    case 'save-delete': {
      if (!saves || !isSaveSlotId(command.slotId)) return {};
      saves.deleteSlot(command.slotId);
      tray?.refresh();
      return {};
    }
    case 'set-level-xp': {
      if (!levelModifierUnlocked) return {};
      if (typeof command.xp !== 'number' || !Number.isFinite(command.xp)) return {};
      const nextXp = clampLevelModifierXp(command.xp);
      if (nextXp === petXp) return {};
      petXp = nextXp;
      syncTracksForCurrentLevel(true, false);
      persistAppState(true);
      pushPetConfig();
      tray?.refresh();
      return {};
    }
    case 'view':
      return { view: command.view };
    case 'quit':
      setImmediate(() => quit());
      return { close: true };
    case 'close':
      return { close: true };
  }
}
