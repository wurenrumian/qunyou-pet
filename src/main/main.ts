import { app, ipcMain, nativeTheme, Notification, powerMonitor, screen, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { meepoFightMs } from '../shared/meepo';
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
  IPC,
  edgePeekLayout,
  isLongPressEffectMode,
  isMediaKeyAction,
  isResolvedChargeBurstMode,
  isResolvedLongPressMode,
  isSaveSlotId,
  petWindowPixels,
  type ChargeBurstRequest,
  type EdgeDockSide,
  type FeedFoodChoice,
  type FoodId,
  type HitEllipse,
  type LongPressAimRequest,
  type LongPressEffectMode,
  type LongPressExecuteRequest,
  type PanelCommand,
  type PanelModel,
  type PanelView,
  type QuickMusicMode,
  type SaveSlotId,
} from '../shared/types';
import { applyXpAward, isXpSource, levelForXp } from '../shared/progression';
import { pickRandomAccessories, type AccessoryId } from '../shared/accessories';
import {
  EXPRESSION_PREVIEW_MS,
  pickRandomExpression,
  resolveExpressionDuration,
  type ExpressionId,
} from '../shared/expressions';
import { defaultMusicState, isMusicAudioEvent, syncUnlockedTracks } from '../shared/music';
import { VOICE_CLIPS } from '../shared/bubble';
import {
  applyPersistedToConfig,
  buildDefaultSaveableState,
  createDefaultAppConfig,
  pickFoodWithoutRepeat,
  projectPetConfig,
  snapshotAppConfig,
  type AppConfig,
} from './app-config';
import { isAutoStartEnabled, setAutoStartEnabled } from './autostart';
import { createDuelController, type DuelController } from './duel-window';
import { createEffectsController, resolveAimTarget, type EffectsController } from './effects-window';
import { createKeyboardPressWatcher, type KeyboardPressWatcher } from './keyboard-press-watcher';
import { createLockScreenController, type LockScreenController } from './lockscreen-window';
import { createMediaKeys, type MediaKeysController } from './media-keys';
import { createMouseClickWatcher, type MouseClickWatcher } from './mouse-click-watcher';
import { createMusicController, type MusicController } from './music';
import { dispatchPanelCommand, type PanelCommandPorts } from './panel-commands';
import { buildPanelModel as projectPanelModel, type PanelModelRuntime } from './panel-model';
import { createPanelController, type PanelCommandOutcome, type PanelController } from './panel-window';
import { createPetWindow, type PetWindowController } from './pet-window';
import { createSavesManager, type SavesManager } from './saves';
import {
  clampToDisplay,
  defaultPosition,
  isVisibleOnSomeDisplay,
  normalizeEdgeDocked,
  type PersistedState,
  type SaveableAppState,
} from './state';
import { createTray, type TrayController } from './tray';

// Playback is started from tray/panel commands (not a DOM gesture inside the pet renderer).
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const gotSingleInstanceLock = app.requestSingleInstanceLock();
const MEDIA_KEYS_SUPPORTED = process.platform === 'win32';
const AUTO_CHECK_START_DELAY_MS = 4000;
const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const LOCK_SCREEN_BUBBLE_LINE = '坏了，我成替身了';

const config: AppConfig = createDefaultAppConfig();

let pet: PetWindowController | null = null;
let tray: TrayController | null = null;
let panel: PanelController | null = null;
let panelViewOpen: PanelView | null = null;
let effects: EffectsController | null = null;
let lockScreen: LockScreenController | null = null;
let duel: DuelController | null = null;
let mouseClickWatcher: MouseClickWatcher | null = null;
let keyboardPressWatcher: KeyboardPressWatcher | null = null;
let mediaKeys: MediaKeysController | null = null;
let music: MusicController | null = null;
let saves: SavesManager | null = null;

let isQuitting = false;
let petWindowHidden = false;
let danceActive = false;
let lockScreenActive = false;
let activeSlotId: SaveSlotId = 1;
let levelModifierUnlocked = false;
let currentPosition = { x: 0, y: 0 };
let edgeDocked: EdgeDockSide | null = null;
let lastRandomFood: FoodId | null = null;
let lastPreviewExpressionAt = 0;
let previewExpressionTimer: NodeJS.Timeout | null = null;
let pendingPreviewExpression: { expression: ExpressionId; durationMs: number } | null = null;
let lastRandomExpression: ExpressionId | null = null;
let autoUpdateStartTimer: NodeJS.Timeout | null = null;
let autoUpdateInterval: NodeJS.Timeout | null = null;
let autoUpdateCheckInFlight = false;
let autoUpdateNotifiedVersion: string | null = null;
let voiceUrls: Record<string, string> = {};

/** Non-Windows always behaves as the built-in random button even if state.json says media. */
function effectiveQuickMusicMode(): QuickMusicMode {
  return MEDIA_KEYS_SUPPORTED ? config.quickMusicMode : 'builtin';
}

function pickConcreteFood(choice: FeedFoodChoice): FoodId {
  const result = pickFoodWithoutRepeat(choice, lastRandomFood);
  lastRandomFood = result.nextLastRandomFood;
  return result.food;
}

function runAutoUpdateCheck(): void {
  if (!config.autoCheckUpdate || autoUpdateCheckInFlight) return;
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

function scheduleAutoUpdateCheck(): void {
  if (autoUpdateStartTimer !== null) {
    clearTimeout(autoUpdateStartTimer);
    autoUpdateStartTimer = null;
  }
  if (autoUpdateInterval !== null) {
    clearInterval(autoUpdateInterval);
    autoUpdateInterval = null;
  }
  if (!config.autoCheckUpdate) return;
  autoUpdateStartTimer = setTimeout(() => {
    autoUpdateStartTimer = null;
    runAutoUpdateCheck();
  }, AUTO_CHECK_START_DELAY_MS);
  autoUpdateInterval = setInterval(runAutoUpdateCheck, AUTO_CHECK_INTERVAL_MS);
}

function buildDefaultSaveState(): SaveableAppState {
  return buildDefaultSaveableState(currentPosition, levelModifierUnlocked);
}

function snapshotSaveableState(): SaveableAppState {
  return snapshotAppConfig(
    config,
    currentPosition,
    edgeDocked,
    levelModifierUnlocked,
    music?.getPersisted(),
  );
}

function persistAppState(sync = false): void {
  if (!saves) return;
  saves.saveActive(snapshotSaveableState(), sync);
}

function clearPendingPreviewExpression(): void {
  if (previewExpressionTimer) {
    clearTimeout(previewExpressionTimer);
    previewExpressionTimer = null;
  }
  pendingPreviewExpression = null;
}

/** Stop active ephemeral tasks before replacing config on save-slot switch. */
function stopRunningTasksForSlotSwitch(): void {
  clearPendingPreviewExpression();
  pet?.cancelFlight();
  pet?.cancelWalk();
  effects?.clearMeepo();
  effects?.clearAim();
  effects?.clearSun();
}

function applyPersistedState(savedState: PersistedState, hotReload: boolean): void {
  levelModifierUnlocked = levelModifierUnlocked || savedState.levelModifierUnlocked === true;
  const { unlocksBackfilled } = applyPersistedToConfig(config, savedState);
  nativeTheme.themeSource = config.themePreference;

  if (!hotReload) {
    if (unlocksBackfilled) persistAppState();
    return;
  }
  mouseClickWatcher?.setEnabled(config.followClick);
  keyboardPressWatcher?.setEnabled(config.followKeyboard);
  pet?.setScale(config.petScale);
  pet?.setPeekScale(config.edgePeekScale);
  lockScreen?.setCount(config.lockScreenCount);
  lockScreen?.setPetScale(config.petScale);
  if (effectiveQuickMusicMode() === 'media') mediaKeys?.warmUp();
  scheduleAutoUpdateCheck();
  music?.reload({
    musicTrack: config.musicTrack,
    musicVolume: config.musicVolume,
    musicMuted: config.musicMuted,
    musicLoop: config.musicLoop,
    musicRandomPool: [...config.musicRandomPool],
    unlockedTracks: [...config.unlockedTracks],
  });
  if (unlocksBackfilled) persistAppState();
  pushPetConfig();
  pushIdleBlockers();
}

function switchSaveSlot(slotId: SaveSlotId): boolean {
  if (!saves || !isSaveSlotId(slotId)) return false;
  // Save current slot + load & validate target first; failure stays on original slot untouched.
  const result = saves.switchSlot(slotId, snapshotSaveableState(), buildDefaultSaveState);
  if (!result.ok) {
    panel?.refresh();
    return false;
  }
  stopRunningTasksForSlotSwitch();
  activeSlotId = result.activeSlotId;
  levelModifierUnlocked = result.levelModifierUnlocked;
  applyPersistedState(result.state, true);
  panel?.refresh();
  tray?.refresh();
  return true;
}

function pushPetConfig(): void {
  pet?.sendConfig(
    projectPetConfig(config, {
      effectiveQuickMusicMode: effectiveQuickMusicMode(),
      levelModifierUnlocked,
      voiceUrls,
    }),
  );
}

/**
 * Sync `unlockedTracks` against current real level; notify only for milestone tracks.
 * `playUnlockSfx` is reserved for unlocks earned by an XP interaction (never backfill / modifier jumps).
 */
function syncTracksForCurrentLevel(notify: boolean, playUnlockSfx = false): boolean {
  const synced = syncUnlockedTracks(config.unlockedTracks, levelForXp(config.petXp));
  if (synced.newlyUnlocked.length === 0 && synced.removed.length === 0) return false;
  config.unlockedTracks = synced.next;
  music?.setUnlockedTracks(config.unlockedTracks);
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
    {
      xp: config.petXp,
      dailyDate: config.xpDailyDate,
      dailyGain: config.xpDailyGain,
      cooldowns: config.xpCooldowns,
    },
    source,
    now,
  );
  const changed =
    result.xp !== config.petXp ||
    result.dailyDate !== config.xpDailyDate ||
    result.dailyGain !== config.xpDailyGain ||
    JSON.stringify(result.cooldowns) !== JSON.stringify(config.xpCooldowns);
  if (!changed) return;
  config.petXp = result.xp;
  config.xpDailyDate = result.dailyDate;
  config.xpDailyGain = result.dailyGain;
  config.xpCooldowns = { ...result.cooldowns };
  const unlockedAny = result.awarded ? syncTracksForCurrentLevel(true, true) : false;
  persistAppState();
  if (result.awarded || unlockedAny) {
    pushPetConfig();
    panel?.refresh();
    if (unlockedAny) tray?.refresh();
  }
}

function sendExpressionPreview(
  expression: ExpressionId,
  durationMs = resolveExpressionDuration(
    config.expressionDurationMs,
    expression,
    EXPRESSION_PREVIEW_MS,
  ),
): void {
  lastRandomExpression = expression;
  const now = Date.now();
  const elapsed = now - lastPreviewExpressionAt;
  if (elapsed >= 120) {
    clearPendingPreviewExpression();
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
    next.length === config.accessories.length &&
    next.every((id, index) => id === config.accessories[index]);
  if (unchanged) return;
  config.accessories = next;
  persistAppState();
  pushPetConfig();
  panel?.refresh();
  tray?.refresh();
}

function randomizeAccessories(): AccessoryId[] {
  const next = pickRandomAccessories(config.accessories);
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
    duelActive: duel?.isActive() ?? false,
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
    duel?.destroy();
    duel = null;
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
  clearPendingPreviewExpression();
  mouseClickWatcher?.dispose();
  keyboardPressWatcher?.dispose();
  music?.dispose();
  effects?.setNewYearRain(false);
  effects?.close();
  lockScreen?.close();
  lockScreenActive = false;
  duel?.destroy();
  duel = null;
  panel?.destroy();
  app.quit();
}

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

function buildPanelModel(view: PanelView): PanelModel {
  const runtime: PanelModelRuntime = {
    version: app.getVersion(),
    autoStart: isAutoStartEnabled(),
    sleeping: pet?.isSleeping() ?? false,
    danceActive,
    lockScreenActive,
    edgeDocked,
    activeSlotId,
    savesSnapshot: saves?.list() ?? null,
    levelModifierUnlocked,
    music: music?.getState() ?? defaultMusicState(),
    effectiveQuickMusicMode: effectiveQuickMusicMode(),
    mediaKeysSupported: MEDIA_KEYS_SUPPORTED,
  };
  return projectPanelModel(view, config, runtime);
}

function createPanelCommandPorts(): PanelCommandPorts {
  return {
    config,
    mediaKeysSupported: MEDIA_KEYS_SUPPORTED,
    isLevelModifierUnlocked: () => levelModifierUnlocked,
    isSleeping: () => pet?.isSleeping() ?? false,
    persist: (sync = false) => persistAppState(sync),
    pushPetConfig,
    refreshPanel: () => panel?.refresh(),
    refreshTray: () => tray?.refresh(),
    syncTracksForCurrentLevel,
    sendAction: (action) => pet?.sendAction(action),
    setSleeping: (sleeping) => pet?.setSleeping(sleeping),
    sendFeed: (food) => pet?.sendFeed(food),
    sendSteps: (steps) => pet?.sendSteps(steps),
    sendPreviewVoice: (clipId) => pet?.sendPreviewVoice(clipId),
    sendPreviewBubble: (mount, text) => pet?.sendPreviewBubble(mount, text),
    sendExpressionPreview,
    pickConcreteFood,
    setAutoStartEnabled: (enabled) => setAutoStartEnabled(enabled),
    setFollowClickEnabled: (enabled) => mouseClickWatcher?.setEnabled(enabled),
    setFollowKeyboardEnabled: (enabled) => keyboardPressWatcher?.setEnabled(enabled),
    setPetScale: (scale) => {
      pet?.setScale(scale);
      lockScreen?.setPetScale(scale);
    },
    setEdgePeekScale: (scale) => pet?.setPeekScale(scale),
    setLockScreenActive,
    setLockScreenCount: (count) => lockScreen?.setCount(count),
    openDuel: (tutorial) => duel?.open(tutorial),
    setThemePreference: (preference) => {
      nativeTheme.themeSource = preference;
    },
    onQuickMusicModeChanged: () => {
      if (effectiveQuickMusicMode() === 'media') mediaKeys?.warmUp();
    },
    scheduleAutoUpdateCheck,
    cancelActiveFlightAndMeepo: () => {
      pet?.cancelFlight();
      effects?.clearMeepo();
    },
    applyAccessories,
    randomizeAccessories: () => {
      randomizeAccessories();
    },
    randomizeExpression: () => {
      randomizeExpression();
    },
    randomizeStyle,
    clearAccessories,
    music: {
      toggle: () => music?.toggle(),
      play: () => music?.play(),
      pause: () => music?.pause(),
      prev: () => music?.prev(),
      next: () => music?.next(),
      select: (trackId) => music?.select(trackId),
      seek: (positionMs) => music?.seek(positionMs),
      setVolume: (volume) => music?.setVolume(volume),
      toggleMute: () => music?.toggleMute(),
      setLoop: (loop) => music?.setLoop(loop),
      setRandomTrack: (trackId, enabled) => music?.setRandomTrack(trackId, enabled),
    },
    saves: {
      switchSlot: switchSaveSlot,
      forkCurrent: (targetSlotId, opts) => {
        if (!saves) return { ok: false };
        const result = saves.forkCurrent(targetSlotId, snapshotSaveableState(), opts);
        if (result.ok && result.state) {
          stopRunningTasksForSlotSwitch();
          activeSlotId = result.activeSlotId;
          levelModifierUnlocked = result.levelModifierUnlocked;
          applyPersistedState(result.state, true);
        }
        return result;
      },
      renameSlot: (slotId, name) => saves?.renameSlot(slotId, name),
      deleteSlot: (slotId) => saves?.deleteSlot(slotId),
    },
    quit,
  };
}

function handlePanelCommand(command: PanelCommand, view: PanelView): PanelCommandOutcome {
  return dispatchPanelCommand(command, view, createPanelCommandPorts());
}

function start(): void {
  const appRoot = app.getAppPath();
  const assetsDir = path.join(appRoot, 'assets');
  voiceUrls = {
    ...Object.fromEntries(
      VOICE_CLIPS.map((clip) => [
        clip.id,
        pathToFileURL(path.join(assetsDir, 'voice', clip.file)).href,
      ]),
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
  const petPixels = petWindowPixels(config.petScale);
  edgeDocked = savedState.edgeDocked ? normalizeEdgeDocked(savedState.edgeDocked) : null;
  const fullSize = { width: petPixels, height: petPixels };
  const peekLayout = edgePeekLayout(config.petScale, config.edgePeekScale, edgeDocked ?? 'left');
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
    initialScalePercent: config.petScale,
    initialPeekScale: config.edgePeekScale,
    initialDocked: edgeDocked,
    onPositionCommit: (position, docked) => {
      currentPosition = position;
      edgeDocked = docked;
      persistAppState();
      syncNewYearRain();
    },
  });
  pet.window.webContents.on('did-finish-load', () => {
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
    count: config.lockScreenCount,
    petScale: config.petScale,
  });
  duel = createDuelController({
    htmlPath: path.join(__dirname, '../duel/duel.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
    onOpenChange: () => {
      pushIdleBlockers();
      panel?.refresh();
    },
    onActiveChange: () => {
      pushIdleBlockers();
    },
  });

  mouseClickWatcher = createMouseClickWatcher({
    cacheDir: path.join(app.getPath('userData'), 'cache'),
    onClick: () => {
      if (
        !config.followClick ||
        lockScreenActive ||
        (duel?.isActive() ?? false) ||
        (panel?.isOpen() ?? false)
      ) {
        return;
      }
      pet?.sendFollowClick();
    },
  });
  mouseClickWatcher.setEnabled(config.followClick);
  keyboardPressWatcher = createKeyboardPressWatcher({
    cacheDir: path.join(app.getPath('userData'), 'cache'),
    onKeyPress: (key) => {
      if (
        !config.followKeyboard ||
        lockScreenActive ||
        (duel?.isActive() ?? false) ||
        (panel?.isOpen() ?? false)
      ) {
        return;
      }
      pet?.sendFollowKeyboard(false, key);
    },
    onCtrlC: () => {
      if (
        !config.followKeyboard ||
        lockScreenActive ||
        (duel?.isActive() ?? false) ||
        (panel?.isOpen() ?? false)
      ) {
        return;
      }
      pet?.sendFollowKeyboard(true);
    },
  });
  keyboardPressWatcher.setEnabled(config.followKeyboard);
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
      musicTrack: config.musicTrack,
      musicVolume: config.musicVolume,
      musicMuted: config.musicMuted,
      musicLoop: config.musicLoop,
      musicRandomPool: config.musicRandomPool,
      unlockedTracks: [...config.unlockedTracks],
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
    getAccessoryCount: () => config.accessories.length,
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
  const fromPet = (sender: Electron.WebContents): boolean =>
    sender === petController.window.webContents;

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
    if (fromPet(event.sender) && isFiniteNumber(x) && isFiniteNumber(y)) {
      petController.dragStart(x, y);
    }
  });
  ipcMain.on(IPC.dragMove, (event, x: unknown, y: unknown) => {
    if (fromPet(event.sender) && isFiniteNumber(x) && isFiniteNumber(y)) {
      petController.dragMove(x, y);
    }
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
      config.petScale / 100,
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
        foods: [...config.chargeBurstFoods],
        foodRatio: config.chargeBurstFoodRatio,
        edgeMode: config.chargeBurstEdgeMode,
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
      config.petScale / 100,
      request.mode === 'meepo' ? config.longPressTuning.meepoClones : undefined,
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
      sonic: config.longPressTuning.sonicDurationMs,
      laser: config.longPressTuning.laserDurationMs,
      ram: config.longPressTuning.ramCrackMs,
      blessing: config.longPressTuning.blessingHoldMs,
      herd: config.longPressTuning.herdDurationMs,
      walk: 0,
      fire: config.longPressTuning.fireDurationMs,
      firebreath: config.longPressTuning.firebreathDurationMs,
      squeal: config.longPressTuning.squealDurationMs,
      railgun: config.longPressTuning.railgunDurationMs,
      firework: config.longPressTuning.fireworkDurationMs,
      sandevistan: config.longPressTuning.sandevistanDurationMs,
      purple: config.longPressTuning.purpleDurationMs,
      meepo: config.longPressTuning.meepoDurationMs,
      net: config.longPressTuning.netDurationMs,
    };
    const durationMs =
      request.mode === 'railgun'
        ? railgunDurationMsForCharge(durationByMode.railgun, request.charge)
        : request.mode === 'meepo'
          ? meepoFightMs(durationByMode.meepo, request.charge)
          : durationByMode[request.mode];
    if (request.mode === 'meepo') {
      effects?.clearAim();
      const cloneCount = config.longPressTuning.meepoClones;
      const gopher = config.meepoGopherEnabled;
      petController.playMeepoApproach({
        target,
        facing: request.facing,
        unit: config.petScale / 100,
        fightMs: durationMs,
        cloneCount,
        charge: request.charge,
        gopher,
        onCast: (safeTarget) => {
          effects?.execute(
            { ...request, target: safeTarget },
            origin,
            config.petScale / 100,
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
      effects?.clearAim();
      petController.playSonicFlight({
        target,
        charge: request.charge,
        facing: request.facing,
        durationMs,
        maxBounces: config.longPressTuning.sonicMaxBounces,
        gravity: config.longPressTuning.sonicGravity,
        onLaunch: (intensity) => {
          effects?.execute(
            { ...request, charge: intensity, target },
            origin,
            config.petScale / 100,
            {
              durationMs: 420,
              maxBounces: 0,
              count: 0,
            },
          );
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
            config.petScale / 100,
            { durationMs: 420, maxBounces: 1, count: 0 },
          );
        },
      });
      return;
    }
    if (request.mode === 'ram') {
      effects?.clearAim();
      petController.playRamDash(target, () => {
        effects?.execute({ ...request, target }, origin, config.petScale / 100, {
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
    effects?.execute(request, origin, config.petScale / 100, {
      durationMs,
      maxBounces: 0,
      count:
        request.mode === 'herd'
          ? config.longPressTuning.herdCount
          : request.mode === 'firework'
            ? config.longPressTuning.fireworkCount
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
