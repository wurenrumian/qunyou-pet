import { BrowserWindow, ipcMain, screen, type Rectangle } from 'electron';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_FOOD_RATIO_MAX,
  CHARGE_BURST_FOOD_RATIO_MIN,
  EDGE_PEEK_SCALE_MAX,
  EDGE_PEEK_SCALE_MIN,
  HEART_COUNT_MAX,
  HEART_COUNT_MIN,
  IPC,
  isChargeBurstMode,
  isChargeBurstEdgeMode,
  isFeedFoodChoice,
  isFollowKeyboardStyle,
  isFoodId,
  isHeartStyle,
  isLongPressMode,
  isLongPressTuningKey,
  isMenuAction,
  isPetAction,
  isQuickMusicMode,
  isThemePreference,
  isRandomIdleAction,
  isRoundAction,
  isSaveSlotId,
  normalizeLongPressPool,
  normalizeLongPressTuningValue,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  RANDOM_IDLE_SEC_MAX,
  RANDOM_IDLE_SEC_MIN,
  type ComboAction,
  type PanelCommand,
  type PanelModel,
  type PanelView,
} from '../shared/types';
import { isMusicHeadphonesMode, isMusicLoopMode, isMusicTrackId } from '../shared/music';
import type { MusicState } from '../shared/music';
import {
  VOICE_VOLUME_MAX,
  VOICE_VOLUME_MIN,
  isAuditionItemId,
  isBubbleMountId,
  normalizeBubbleChance,
  normalizeBubbleCustomLines,
  normalizeDisabledBuiltinLines,
  normalizeDisabledBubbleMounts,
} from '../shared/bubble';
import { isAccessoryId } from '../shared/accessories';
import { isExpressionId, normalizeExpressionDuration } from '../shared/expressions';

const MENU_SIZE = { width: 380, height: 380 } as const;
const SETTINGS_SIZE = { width: 600, height: 720 } as const;
/** Reclaim the parked menu renderer process after long inactivity so idle RAM stays at 1 renderer.
 * 10 分钟：右击圆环是低频操作，60s 即销毁会导致几乎每次右击都现加载整页（面板 JS 188KB），体感明显变慢。 */
export const MENU_IDLE_DESTROY_MS = 600_000;
/** 应用启动后延迟预热菜单窗的时刻：让首次右击圆环不再现加载（隐藏窗不显示）。 */
export const MENU_PREWARM_DELAY_MS = 2500;

export interface PanelTimerAdapter {
  setTimeout(fn: () => void, ms: number): NodeJS.Timeout;
  clearTimeout(timer: NodeJS.Timeout): void;
}

export interface PanelCommandOutcome {
  close?: boolean;
  view?: PanelView;
}

export interface PanelControllerOptions {
  preloadPath: string;
  htmlPath: string;
  petWindow: BrowserWindow;
  buildModel: (view: PanelView) => PanelModel;
  onCommand: (command: PanelCommand, view: PanelView) => PanelCommandOutcome | void;
  onOpenChange: (open: boolean, view: PanelView | null) => void;
  /** Called after the panel is shown/focused so the pet and effect overlay can stay above it for preview. */
  onRaised?: () => void;
  /** Optional timer adapter for deterministic lifecycle tests (never alters production constants). */
  timers?: PanelTimerAdapter;
}

export interface PanelController {
  open(): void;
  /** Hide the open panel (destroying only settings/preload), keeping the preheated menu warm. */
  close(): void;
  /** Tear down every panel window (app quit). */
  destroy(): void;
  isOpen(): boolean;
  /** True only while a settings window is actively open (used to skip 5 Hz music ticks when closed). */
  isSettingsOpen(): boolean;
  refresh(): void;
  /** Push a music-only state update to every live panel window (no full re-render). */
  pushMusic(music: MusicState): void;
  /** Push a transient toast message to the active settings window. */
  pushToast(message: string): void;
}

interface PanelEntry {
  window: BrowserWindow;
  webContentsId: number;
  view: PanelView;
  ready: boolean;
  painted: boolean;
  flushing: boolean;
  blurTimer: NodeJS.Timeout | null;
  /** Monotonic token bumped on hide/reveal/flush so stale capturePage/timeouts never clobber new state. */
  parkToken: number;
  /** Last openSeq for which this menu window was revealed (ensures show-once per openSeq). */
  revealedSeq: number;
  /** openSeq active when this settings preload was created (prevents swapping stale preloads). */
  preloadOpenSeq: number;
}

function parseCommand(raw: unknown): PanelCommand | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const command = raw as Record<string, unknown>;
  if (typeof command.type !== 'string') return null;
  const keepOpen = command.keepOpen === true;
  switch (command.type) {
    case 'action':
      if (!isPetAction(command.action)) return null;
      return { type: 'action', action: command.action, keepOpen };
    case 'sleep':
      return { type: 'sleep', keepOpen };
    case 'set-autostart':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-autostart', enabled: command.enabled };
    case 'set-menu-action':
      if (!isMenuAction(command.action) || typeof command.enabled !== 'boolean') return null;
      return { type: 'set-menu-action', action: command.action, enabled: command.enabled };
    case 'set-auto-walk':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-auto-walk', enabled: command.enabled };
    case 'set-auto-check-update':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-auto-check-update', enabled: command.enabled };
    case 'set-follow-click':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-follow-click', enabled: command.enabled };
    case 'set-follow-keyboard':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-follow-keyboard', enabled: command.enabled };
    case 'set-follow-keyboard-style':
      if (!isFollowKeyboardStyle(command.style)) return null;
      return { type: 'set-follow-keyboard-style', style: command.style };
    case 'set-random-idle-enabled':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-random-idle-enabled', enabled: command.enabled };
    case 'set-random-idle-action':
      if (!isRandomIdleAction(command.action) || typeof command.enabled !== 'boolean') return null;
      return { type: 'set-random-idle-action', action: command.action, enabled: command.enabled };
    case 'set-random-idle-interval':
      if (
        (command.bound !== 'min' && command.bound !== 'max') ||
        typeof command.seconds !== 'number' ||
        !Number.isInteger(command.seconds) ||
        command.seconds < RANDOM_IDLE_SEC_MIN ||
        command.seconds > RANDOM_IDLE_SEC_MAX
      ) {
        return null;
      }
      return { type: 'set-random-idle-interval', bound: command.bound, seconds: command.seconds };
    case 'set-mirror':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-mirror', enabled: command.enabled };
    case 'set-pet-scale':
      if (
        typeof command.scale !== 'number' ||
        !Number.isInteger(command.scale) ||
        command.scale < PET_SCALE_MIN ||
        command.scale > PET_SCALE_MAX
      ) {
        return null;
      }
      return { type: 'set-pet-scale', scale: command.scale };
    case 'set-edge-peek-scale':
      if (
        typeof command.scale !== 'number' ||
        !Number.isInteger(command.scale) ||
        command.scale < EDGE_PEEK_SCALE_MIN ||
        command.scale > EDGE_PEEK_SCALE_MAX
      ) {
        return null;
      }
      return { type: 'set-edge-peek-scale', scale: command.scale };
    case 'set-dock-motion':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-dock-motion', enabled: command.enabled };
    case 'set-dock-bubble':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-dock-bubble', enabled: command.enabled };
    case 'set-heart-style':
      if (!isHeartStyle(command.style)) return null;
      return { type: 'set-heart-style', style: command.style };
    case 'set-heart-count':
      if (
        typeof command.count !== 'number' ||
        !Number.isInteger(command.count) ||
        command.count < HEART_COUNT_MIN ||
        command.count > HEART_COUNT_MAX
      ) {
        return null;
      }
      return { type: 'set-heart-count', count: command.count };
    case 'set-action-round':
      if (
        !isRoundAction(command.action) ||
        typeof command.rounds !== 'number' ||
        !Number.isInteger(command.rounds) ||
        command.rounds < ACTION_ROUND_MIN ||
        command.rounds > ACTION_ROUND_MAX
      ) {
        return null;
      }
      return { type: 'set-action-round', action: command.action, rounds: command.rounds };
    case 'reset-action-rounds':
      return { type: 'reset-action-rounds' };
    case 'set-long-press-mode':
      if (!isLongPressMode(command.mode)) return null;
      return { type: 'set-long-press-mode', mode: command.mode };
    case 'set-long-press-pool':
      if (!Array.isArray(command.pool)) return null;
      return { type: 'set-long-press-pool', pool: normalizeLongPressPool(command.pool) };
    case 'set-long-press-tuning': {
      if (!isLongPressTuningKey(command.key)) return null;
      const value = normalizeLongPressTuningValue(command.key, command.value);
      if (value === null) return null;
      return { type: 'set-long-press-tuning', key: command.key, value };
    }
    case 'set-meepo-gopher':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-meepo-gopher', enabled: command.enabled };
    case 'set-charge-burst-mode':
      if (!isChargeBurstMode(command.mode)) return null;
      return { type: 'set-charge-burst-mode', mode: command.mode };
    case 'set-charge-burst-food':
      if (!isFoodId(command.food) || typeof command.enabled !== 'boolean') return null;
      return { type: 'set-charge-burst-food', food: command.food, enabled: command.enabled };
    case 'set-charge-burst-food-ratio':
      if (
        typeof command.ratio !== 'number' ||
        !Number.isInteger(command.ratio) ||
        command.ratio < CHARGE_BURST_FOOD_RATIO_MIN ||
        command.ratio > CHARGE_BURST_FOOD_RATIO_MAX
      ) {
        return null;
      }
      return { type: 'set-charge-burst-food-ratio', ratio: command.ratio };
    case 'set-feed-food':
      if (!isFeedFoodChoice(command.food)) return null;
      return { type: 'set-feed-food', food: command.food };
    case 'set-menu-macro':
      if (typeof command.macroId !== 'string' || typeof command.enabled !== 'boolean') return null;
      return { type: 'set-menu-macro', macroId: command.macroId, enabled: command.enabled };
    case 'set-combos':
      if (!Array.isArray(command.combos)) return null;
      return { type: 'set-combos', combos: command.combos as ComboAction[] };
    case 'macro':
      if (typeof command.macroId !== 'string') return null;
      return { type: 'macro', macroId: command.macroId, keepOpen };
    case 'set-charge-burst-edge-mode':
      if (!isChargeBurstEdgeMode(command.edgeMode)) return null;
      return { type: 'set-charge-burst-edge-mode', edgeMode: command.edgeMode };
    case 'set-lock-screen':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-lock-screen', enabled: command.enabled };
    case 'open-duel': {
      const tutorial =
        command.tutorial === 'basic' || command.tutorial === 'advanced' ? command.tutorial : undefined;
      return tutorial ? { type: 'open-duel', tutorial } : { type: 'open-duel' };
    }
    case 'set-lock-screen-count':
      if (
        typeof command.count !== 'number' ||
        !Number.isInteger(command.count) ||
        command.count < LOCK_SCREEN_COUNT_MIN ||
        command.count > LOCK_SCREEN_COUNT_MAX
      ) {
        return null;
      }
      return { type: 'set-lock-screen-count', count: command.count };
    case 'set-custom-title':
      // Main validates trim / 1-12 chars / control chars; guard only the raw size here.
      if (typeof command.title !== 'string' || command.title.length > 128) return null;
      return { type: 'set-custom-title', title: command.title };
    case 'feed':
      if (!isFeedFoodChoice(command.food)) return null;
      return { type: 'feed', food: command.food };
    case 'music-toggle':
      return { type: 'music-toggle' };
    case 'music-play':
      return { type: 'music-play' };
    case 'music-pause':
      return { type: 'music-pause' };
    case 'music-prev':
      return { type: 'music-prev' };
    case 'music-next':
      return { type: 'music-next' };
    case 'music-select':
      if (!isMusicTrackId(command.trackId)) return null;
      return { type: 'music-select', trackId: command.trackId };
    case 'music-seek':
      if (
        typeof command.positionMs !== 'number' ||
        !Number.isFinite(command.positionMs) ||
        command.positionMs < 0 ||
        command.positionMs > 24 * 60 * 60 * 1000
      ) {
        return null;
      }
      return { type: 'music-seek', positionMs: Math.round(command.positionMs) };
    case 'music-volume':
      if (
        typeof command.volume !== 'number' ||
        !Number.isInteger(command.volume) ||
        command.volume < 0 ||
        command.volume > 100
      ) {
        return null;
      }
      return { type: 'music-volume', volume: command.volume };
    case 'music-toggle-mute':
      return { type: 'music-toggle-mute' };
    case 'music-loop':
      if (!isMusicLoopMode(command.loop)) return null;
      return { type: 'music-loop', loop: command.loop };
    case 'music-random-track':
      if (!isMusicTrackId(command.trackId) || typeof command.enabled !== 'boolean') return null;
      return { type: 'music-random-track', trackId: command.trackId, enabled: command.enabled };
    case 'set-music-notes':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-music-notes', enabled: command.enabled };
    case 'set-music-quick-hover':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-music-quick-hover', enabled: command.enabled };
    case 'set-theme-preference':
      if (!isThemePreference(command.preference)) return null;
      return { type: 'set-theme-preference', preference: command.preference };
    case 'set-quick-music-mode':
      if (!isQuickMusicMode(command.mode)) return null;
      return { type: 'set-quick-music-mode', mode: command.mode };
    case 'set-music-headphones':
      if (!isMusicHeadphonesMode(command.mode)) return null;
      return { type: 'set-music-headphones', mode: command.mode };
    case 'set-accessory':
      if (!isAccessoryId(command.id) || typeof command.enabled !== 'boolean') return null;
      return { type: 'set-accessory', id: command.id, enabled: command.enabled };
    case 'randomize-accessories':
      return { type: 'randomize-accessories' };
    case 'randomize-expression':
      return { type: 'randomize-expression' };
    case 'randomize-style':
      return { type: 'randomize-style' };
    case 'clear-accessories':
      return { type: 'clear-accessories' };
    case 'set-bubble-enabled':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-bubble-enabled', enabled: command.enabled };
    case 'set-bubble-chance': {
      const chance = normalizeBubbleChance(command.chance);
      if (chance === null) return null;
      return { type: 'set-bubble-chance', chance };
    }
    case 'set-bubble-custom-lines': {
      if (!Array.isArray(command.lines) || command.lines.length > 64) return null;
      const valid = command.lines.every((line) => {
        if (typeof line === 'string') return true;
        if (!line || typeof line !== 'object') return false;
        const record = line as { text?: unknown; mounts?: unknown };
        if (typeof record.text !== 'string') return false;
        return record.mounts === undefined || Array.isArray(record.mounts);
      });
      if (!valid) return null;
      return { type: 'set-bubble-custom-lines', lines: normalizeBubbleCustomLines(command.lines) };
    }
    case 'set-bubble-mix-builtin':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-bubble-mix-builtin', enabled: command.enabled };
    case 'set-bubble-disabled-mounts':
      if (!Array.isArray(command.mounts)) return null;
      return { type: 'set-bubble-disabled-mounts', mounts: normalizeDisabledBubbleMounts(command.mounts) };
    case 'set-bubble-disabled-lines':
      if (!Array.isArray(command.keys)) return null;
      return { type: 'set-bubble-disabled-lines', keys: normalizeDisabledBuiltinLines(command.keys) };
    case 'set-voice-enabled':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-voice-enabled', enabled: command.enabled };
    case 'set-sfx-enabled':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-sfx-enabled', enabled: command.enabled };
    case 'set-voice-volume':
      if (
        typeof command.volume !== 'number' ||
        !Number.isInteger(command.volume) ||
        command.volume < VOICE_VOLUME_MIN ||
        command.volume > VOICE_VOLUME_MAX
      ) {
        return null;
      }
      return { type: 'set-voice-volume', volume: command.volume };
    case 'set-voice-toggle-mute':
      return { type: 'set-voice-toggle-mute' };
    case 'preview-voice':
      if (!isAuditionItemId(command.clipId)) return null;
      return { type: 'preview-voice', clipId: command.clipId };
    case 'preview-bubble': {
      const mount = command.mount === undefined ? undefined : isBubbleMountId(command.mount) ? command.mount : null;
      if (mount === null) return null;
      const text =
        command.text === undefined ? undefined : typeof command.text === 'string' ? command.text : null;
      if (text === null) return null;
      return { type: 'preview-bubble', mount, text };
    }
    case 'set-expression-enabled':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-expression-enabled', enabled: command.enabled };
    case 'set-expression-duration': {
      if (command.durationMs === null) return { type: 'set-expression-duration', durationMs: null };
      const durationMs = normalizeExpressionDuration(command.durationMs);
      if (durationMs === null) return null;
      return { type: 'set-expression-duration', durationMs };
    }
    case 'preview-expression':
      if (!isExpressionId(command.expression)) return null;
      return { type: 'preview-expression', expression: command.expression };
    case 'save-switch':
      if (!isSaveSlotId(command.slotId)) return null;
      return { type: 'save-switch', slotId: command.slotId };
    case 'save-fork': {
      if (!isSaveSlotId(command.targetSlotId)) return null;
      if (command.name !== undefined && (typeof command.name !== 'string' || command.name.length > 128)) {
        return null;
      }
      if (command.switchTo !== undefined && typeof command.switchTo !== 'boolean') return null;
      return {
        type: 'save-fork',
        targetSlotId: command.targetSlotId,
        name: command.name,
        switchTo: command.switchTo,
      };
    }
    case 'save-rename':
      if (!isSaveSlotId(command.slotId) || typeof command.name !== 'string' || command.name.length > 128) {
        return null;
      }
      return { type: 'save-rename', slotId: command.slotId, name: command.name };
    case 'save-delete':
      if (!isSaveSlotId(command.slotId)) return null;
      return { type: 'save-delete', slotId: command.slotId };
    case 'set-level-xp':
      if (typeof command.xp !== 'number' || !Number.isFinite(command.xp)) return null;
      return { type: 'set-level-xp', xp: Math.round(command.xp) };
    case 'view':
      if (command.view !== 'menu' && command.view !== 'settings') return null;
      return { type: 'view', view: command.view };
    case 'quit':
      return { type: 'quit' };
    case 'close':
      return { type: 'close' };
    default:
      return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

export function createPanelController(options: PanelControllerOptions): PanelController {
  // Menu (380x380) and settings (600x720) are separate windows with fixed bounds.
  // The menu is preheated hidden once and reused: opening only updates bounds/model and
  // shows it; closing hides it and destroys the settings preload/active settings window.
  const timerApi: PanelTimerAdapter = options.timers ?? {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (timer) => clearTimeout(timer),
  };
  const entries = new Map<number, PanelEntry>();
  let menuEntry: PanelEntry | null = null;
  let menuIdleTimer: NodeJS.Timeout | null = null;
  let menuPrewarmTimer: NodeJS.Timeout | null = null;
  let active: PanelEntry | null = null;
  let settingsPreload: PanelEntry | null = null;
  let pendingSettings = false;
  let pendingResolvers: (() => void)[] = [];
  let destroying = false;
  let openSeq = 0;

  function petBounds(): Rectangle {
    if (options.petWindow.isDestroyed()) return { x: 0, y: 0, width: 220, height: 220 };
    return options.petWindow.getBounds();
  }

  function boundsFor(nextView: PanelView): Rectangle {
    const pet = petBounds();
    const centerX = pet.x + pet.width / 2;
    const centerY = pet.y + pet.height / 2;
    const display = screen.getDisplayNearestPoint({
      x: Math.round(centerX),
      y: Math.round(centerY),
    });
    const wa = display.workArea;
    const size = nextView === 'menu' ? MENU_SIZE : SETTINGS_SIZE;
    const gap = nextView === 'menu' ? 4 : 16;

    let x: number;
    let y: number;
    if (nextView === 'menu') {
      // Keep the pet where the owner put it; clamp the 380x380 ring window into the work area
      // so edge/corner positions never clip radial buttons off-screen.
      x = Math.round(centerX - size.width / 2);
      y = Math.round(centerY - size.height / 2);
    } else {
      const rightX = pet.x + pet.width - 24;
      const leftX = pet.x - size.width + 24;
      if (rightX + size.width <= wa.x + wa.width - gap) x = rightX;
      else if (leftX >= wa.x + gap) x = leftX;
      else x = Math.round(centerX - size.width / 2);
      y = Math.round(centerY - size.height / 2);
    }
    const minX = wa.x + gap;
    const maxX = Math.max(minX, wa.x + wa.width - size.width - gap);
    const minY = wa.y + gap;
    const maxY = Math.max(minY, wa.y + wa.height - size.height - gap);
    x = clamp(x, minX, maxX);
    y = clamp(y, minY, maxY);
    return { x, y, width: size.width, height: size.height };
  }

  function menuPetCenterFor(menuBounds: Rectangle): { x: number; y: number } {
    const pet = petBounds();
    return {
      x: Math.round(pet.x + pet.width / 2 - menuBounds.x),
      y: Math.round(pet.y + pet.height / 2 - menuBounds.y),
    };
  }

  function clearBlurTimer(entry: PanelEntry): void {
    if (entry.blurTimer === null) return;
    timerApi.clearTimeout(entry.blurTimer);
    entry.blurTimer = null;
  }

  function resolvePending(): void {
    const resolvers = pendingResolvers;
    pendingResolvers = [];
    for (const resolve of resolvers) resolve();
  }

  function clearMenuIdleTimer(): void {
    if (menuIdleTimer === null) return;
    timerApi.clearTimeout(menuIdleTimer);
    menuIdleTimer = null;
  }

  function scheduleMenuIdleEviction(entry: PanelEntry): void {
    clearMenuIdleTimer();
    menuIdleTimer = timerApi.setTimeout(() => {
      menuIdleTimer = null;
      if (destroying || active === entry || entry !== menuEntry || entry.window.isDestroyed()) {
        return;
      }
      if (!entry.window.isVisible()) destroyEntry(entry);
    }, MENU_IDLE_DESTROY_MS);
  }

  function sendToEntry(entry: PanelEntry, channel: string, payload: unknown): void {
    if (entry.window.isDestroyed() || entry.window.webContents.isDestroyed()) return;
    try {
      entry.window.webContents.send(channel, payload);
    } catch {
      // Window may have been destroyed between the check and send.
    }
  }

  function flushHiddenMenuAndThrottle(entry: PanelEntry, token: number): void {
    if (
      destroying ||
      entry !== menuEntry ||
      active === entry ||
      entry.parkToken !== token ||
      entry.window.isDestroyed() ||
      entry.window.isVisible() ||
      entry.window.webContents.isDestroyed()
    ) {
      return;
    }
    void entry.window.webContents
      .capturePage()
      .catch(() => {})
      .finally(() => {
        if (
          destroying ||
          entry !== menuEntry ||
          active === entry ||
          entry.parkToken !== token ||
          entry.window.isDestroyed() ||
          entry.window.isVisible() ||
          entry.window.webContents.isDestroyed()
        ) {
          return;
        }
        try {
          entry.window.webContents.setBackgroundThrottling(true);
        } catch {
          // Target webContents closed right before throttling toggle.
        }
      });
  }

  function hideEntry(entry: PanelEntry): void {
    clearBlurTimer(entry);
    if (!entry.window.isDestroyed()) {
      entry.window.hide();
      if (entry.view === 'menu' && !entry.window.webContents.isDestroyed()) {
        const token = ++entry.parkToken;
        // Park the hidden reused menu at opacity 0 and flush one off-screen frame so
        // DWM never shows the previous resting ring on the next show().
        sendToEntry(entry, IPC.panelModelChanged, {
          ...options.buildModel('menu'),
          menuParked: true,
        });
        timerApi.setTimeout(() => {
          flushHiddenMenuAndThrottle(entry, token);
        }, 25);
        scheduleMenuIdleEviction(entry);
      }
    }
  }

  function destroyEntry(entry: PanelEntry): void {
    clearBlurTimer(entry);
    entries.delete(entry.webContentsId);
    if (entry === menuEntry) {
      clearMenuIdleTimer();
      menuEntry = null;
    }
    if (entry === settingsPreload) settingsPreload = null;
    if (entry === active) active = null;
    if (!entry.window.isDestroyed()) entry.window.destroy();
  }

  function destroyAll(): void {
    destroying = true;
    clearMenuIdleTimer();
    if (menuPrewarmTimer !== null) {
      timerApi.clearTimeout(menuPrewarmTimer);
      menuPrewarmTimer = null;
    }
    const all = [...entries.values()];
    for (const entry of all) clearBlurTimer(entry);
    entries.clear();
    menuEntry = null;
    active = null;
    settingsPreload = null;
    pendingSettings = false;
    resolvePending();
    for (const entry of all) {
      if (!entry.window.isDestroyed()) entry.window.destroy();
    }
    destroying = false;
  }

  let petBlurHandler: (() => void) | null = null;

  /** Close everything for app quit. */
  function destroy(): void {
    if (petBlurHandler) {
      options.petWindow.removeListener('blur', petBlurHandler);
      petBlurHandler = null;
    }
    destroyAll();
    options.onOpenChange(false, null);
  }

  /** Hide the menu (keep it warm) and destroy settings windows; still notifies open-change. */
  function close(): void {
    if (destroying) return;
    const wasOpen = active !== null || settingsPreload !== null;
    const settingsToDestroy: PanelEntry[] = [];
    for (const entry of entries.values()) {
      if (entry !== menuEntry) settingsToDestroy.push(entry);
    }
    if (menuEntry) hideEntry(menuEntry);
    active = null;
    settingsPreload = null;
    pendingSettings = false;
    resolvePending();
    for (const entry of settingsToDestroy) destroyEntry(entry);
    if (wasOpen) options.onOpenChange(false, null);
  }

  function ensureMenuEntry(): PanelEntry {
    if (menuEntry && !menuEntry.window.isDestroyed()) return menuEntry;
    const entry = createWindow('menu');
    menuEntry = entry;
    loadWindow(entry);
    // 新建且尚未激活（如启动预热）即进入同一 600s 闲置回收周期，避免从未点开菜单时永久驻留。
    if (active !== entry) scheduleMenuIdleEviction(entry);
    return entry;
  }

  function ensureSettingsPreload(): PanelEntry {
    if (settingsPreload && !settingsPreload.window.isDestroyed()) return settingsPreload;
    const entry = createWindow('settings');
    entry.preloadOpenSeq = openSeq;
    settingsPreload = entry;
    // 预载窗首次准备阶段取消后台节流：隐藏窗的定时器/rAF 被节流会让整页初始化与绘制迟迟不完成，
    // 点「设置」时只能干等它画完（体感卡顿的主因之一）。
    try {
      entry.window.webContents.setBackgroundThrottling(false);
    } catch {
      // 窗口可能正在销毁，忽略
    }
    loadWindow(entry);
    return entry;
  }

  function loadWindow(entry: PanelEntry): void {
    void entry.window.loadFile(options.htmlPath).catch((error) => {
      console.error('[qunyou-pet] failed to load panel:', error);
      if (destroying || entry.window.isDestroyed()) return;
      if (active === entry) {
        close();
      } else if (entry === settingsPreload) {
        if (pendingSettings) {
          pendingSettings = false;
          resolvePending();
        }
        destroyEntry(entry);
      } else if (entry === menuEntry) {
        destroyEntry(entry);
      }
    });
  }

  function revealMenu(entry: PanelEntry): void {
    if (
      destroying ||
      active !== entry ||
      entry.window.isDestroyed() ||
      entry.window.webContents.isDestroyed() ||
      !entry.ready ||
      entry.revealedSeq === openSeq
    ) {
      return;
    }
    entry.revealedSeq = openSeq;
    entry.parkToken += 1;
    clearMenuIdleTimer();
    // 圆环一显示就开始预热设置窗：用户读菜单的这段时间正好把它加载+绘制完，
    // 点击「设置」时直接交换显示，不再现加载第二份完整面板页等待。
    ensureSettingsPreload();
    try {
      entry.window.webContents.setBackgroundThrottling(false);
    } catch {
      return;
    }
    const bounds = boundsFor('menu');
    entry.window.setBounds(bounds, false);
    sendToEntry(entry, IPC.panelModelChanged, {
      ...options.buildModel('menu'),
      openSeq,
      menuParked: false,
      menuPetCenter: menuPetCenterFor(bounds),
    });
    if (!entry.window.isVisible()) {
      entry.window.show();
    }
    entry.window.moveTop();
    entry.window.focus();
    options.onRaised?.();
  }

  function maybeSwapSettings(): void {
    if (!pendingSettings || !active || active.view !== 'menu') return;
    const to = settingsPreload;
    if (
      !to ||
      to.window.isDestroyed() ||
      !to.ready ||
      !to.painted ||
      to.preloadOpenSeq !== openSeq
    ) {
      return;
    }
    const from = active;
    pendingSettings = false;
    settingsPreload = null;
    active = to;
    if (from === menuEntry) hideEntry(from);
    else if (!from.window.isDestroyed()) from.window.destroy();
    if (!to.window.isDestroyed()) {
      try {
        to.window.webContents.setBackgroundThrottling(false);
      } catch {
        // Ignore if destroyed during swap.
      }
      to.window.setBounds(boundsFor('settings'), false);
      to.window.show();
      to.window.moveTop();
      to.window.focus();
      options.onRaised?.();
      sendToEntry(to, IPC.panelModelChanged, options.buildModel('settings'));
    }
    options.onOpenChange(true, 'settings');
    resolvePending();
  }

  function createWindow(view: PanelView): PanelEntry {
    const bounds = boundsFor(view);
    const panel = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      show: false,
      title: '群友',
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      focusable: true,
      webPreferences: {
        preload: options.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        // 首次准备阶段不节流；预热未展示的菜单或停泊菜单在首帧冲刷后再开启节流。
        backgroundThrottling: false,
      },
    });
    panel.setAlwaysOnTop(true, 'screen-saver');
    panel.setSkipTaskbar(true);
    // Normalize the 3px OS border inflation so the viewport matches the view size exactly.
    panel.setBounds(bounds, false);
    panel.webContents.on('context-menu', (event) => event.preventDefault());
    const entry: PanelEntry = {
      window: panel,
      webContentsId: panel.webContents.id,
      view,
      ready: false,
      painted: false,
      flushing: false,
      blurTimer: null,
      parkToken: 0,
      revealedSeq: -1,
      preloadOpenSeq: openSeq,
    };
    entries.set(entry.webContentsId, entry);

    if (view === 'menu') {
      panel.once('ready-to-show', () => {
        if (destroying || panel.isDestroyed()) return;
        if (!entry.ready) entry.ready = true;
        if (active === entry) revealMenu(entry);
      });
      // If the renderer reported ready ahead of the event, revealMenu shows it; otherwise the
      // viewReady IPC reveals it. This 120ms fallback covers a missed did-finish handshake.
      panel.webContents.once('did-finish-load', () => {
        timerApi.setTimeout(() => {
          if (destroying || panel.isDestroyed()) return;
          // Fallback if the viewReady IPC was missed: the page is loaded, so mark it usable.
          if (!entry.ready) entry.ready = true;
          if (active === entry) {
            revealMenu(entry);
          } else if (!entry.painted && entry === menuEntry && !panel.isVisible()) {
            entry.painted = true;
            flushHiddenMenuAndThrottle(entry, ++entry.parkToken);
          }
        }, 120);
      });
    }
    panel.on('focus', () => {
      clearBlurTimer(entry);
      if (!destroying && active === entry) options.onRaised?.();
    });
    panel.on('blur', () => {
      if (destroying || active !== entry) return;
      clearBlurTimer(entry);
      const cursor = screen.getCursorScreenPoint();
      const pet = petBounds();
      const pointInRect = (p: { x: number; y: number }, r: Rectangle): boolean =>
        p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
      const cursorOnPet = pointInRect(cursor, pet);
      if (entry.view === 'settings') {
        // Keep settings open while the user tests settings directly on the pet; close only
        // when focus moves to another app/window. A nativeTheme switch (界面主题) can briefly
        // blur the window while the cursor is still inside the panel, so never close then.
        entry.blurTimer = timerApi.setTimeout(() => {
          entry.blurTimer = null;
          if (destroying || active !== entry || panel.isDestroyed()) return;
          if (panel.isFocused()) return;
          const nowCursor = screen.getCursorScreenPoint();
          if (options.petWindow.isFocused() || pointInRect(nowCursor, petBounds())) return;
          if (pointInRect(nowCursor, panel.getBounds())) return;
          close();
        }, cursorOnPet ? 120 : 90);
        return;
      }
      // A right-click on the pet (when the ring is clamped away from it) blurs the
      // panel just before the pet's contextmenu arrives. Give that toggle IPC time
      // to close the ring instead of closing on blur and letting the IPC reopen it.
      const delay = cursorOnPet ? 320 : 120;
      entry.blurTimer = timerApi.setTimeout(() => {
        entry.blurTimer = null;
        if (destroying || active !== entry || panel.isDestroyed()) return;
        if (panel.isFocused()) return;
        if (pointInRect(screen.getCursorScreenPoint(), panel.getBounds())) return;
        close();
      }, delay);
    });
    panel.on('closed', () => {
      clearBlurTimer(entry);
      if (entries.get(entry.webContentsId) === entry) entries.delete(entry.webContentsId);
      if (destroying) return;
      const wasMenu = entry === menuEntry;
      const wasSettingsPreload = entry === settingsPreload;
      const wasActive = active === entry;
      if (wasMenu) {
        clearMenuIdleTimer();
        menuEntry = null;
      }
      if (wasSettingsPreload) settingsPreload = null;
      if (wasActive) {
        active = null;
        pendingSettings = false;
        settingsPreload = null;
        resolvePending();
        // Unexpected menu/settings window loss: drop any other panel windows cleanly.
        for (const other of [...entries.values()]) destroyEntry(other);
        options.onOpenChange(false, null);
      } else if (wasSettingsPreload && pendingSettings) {
        pendingSettings = false;
        resolvePending();
      }
    });
    return entry;
  }

  // 启动预热：控制器创建后短延迟在隐藏状态建好菜单窗并加载整页，首次右击直接显示。
  menuPrewarmTimer = timerApi.setTimeout(() => {
    menuPrewarmTimer = null;
    if (!destroying) ensureMenuEntry();
  }, MENU_PREWARM_DELAY_MS);
  menuPrewarmTimer.unref?.();

  function open(): void {
    if (destroying) return;
    if (active && !active.window.isDestroyed()) {
      active.window.focus();
      return;
    }
    pendingSettings = false;
    resolvePending();
    openSeq += 1;
    const menu = ensureMenuEntry();
    active = menu;
    clearMenuIdleTimer();
    options.onOpenChange(true, 'menu');
    if (menu.ready) {
      // Preheated: update bounds + model and show immediately.
      revealMenu(menu);
      return;
    }
    // Not ready yet: revealMenu runs from panelViewReady / ready-to-show.
  }

  let inCommandInvoke = false;

  function refresh(): void {
    if (inCommandInvoke || !active || active.window.isDestroyed() || destroying) return;
    sendToEntry(active, IPC.panelModelChanged, options.buildModel(active.view));
  }

  function pushMusic(music: MusicState): void {
    if (destroying) return;
    if (active && active.view === 'settings' && !active.window.isDestroyed()) {
      sendToEntry(active, IPC.panelMusic, music);
    }
  }

  function pushToast(message: string): void {
    if (destroying || !message) return;
    if (active && active.view === 'settings' && !active.window.isDestroyed()) {
      sendToEntry(active, IPC.panelToast, message);
    }
  }

  ipcMain.handle(IPC.panelModel, (event) => {
    const entry = entries.get(event.sender.id);
    if (!entry || entry.window.isDestroyed()) return null;
    const base = options.buildModel(entry.view);
    if (entry.view === 'menu') {
      const parked = entry !== active || !entry.window.isVisible();
      const bounds = entry.window.getBounds();
      return { ...base, openSeq, menuParked: parked, menuPetCenter: menuPetCenterFor(bounds) };
    }
    return base;
  });

  ipcMain.on(IPC.panelViewReady, (event) => {
    const entry = entries.get(event.sender.id);
    if (!entry || destroying || entry.window.isDestroyed()) return;
    entry.ready = true;
    if (entry.view === 'menu') {
      entry.painted = true;
      if (active === entry) {
        revealMenu(entry);
      } else if (!entry.window.isVisible() && !entry.window.webContents.isDestroyed()) {
        // 预热且从未展示过的菜单窗，在首帧冲刷完成后重新开启后台节流。
        flushHiddenMenuAndThrottle(entry, ++entry.parkToken);
      }
      return;
    }
    if (entry.painted || entry.flushing) return;
    entry.flushing = true;
    const preloadSeq = entry.preloadOpenSeq;
    // Capture once while hidden so the preloaded settings window has a painted
    // settings frame before it is ever shown.
    const finishPaint = (): void => {
      entry.flushing = false;
      if (destroying || entry.window.isDestroyed() || entry !== settingsPreload || preloadSeq !== openSeq) {
        return;
      }
      entry.painted = true;
      if (pendingSettings) {
        maybeSwapSettings();
      } else if (!entry.window.isVisible() && !entry.window.webContents.isDestroyed()) {
        try {
          entry.window.webContents.setBackgroundThrottling(true);
        } catch {
          // Ignore if destroyed right before throttling toggle.
        }
      }
    };
    void entry.window.webContents.capturePage().then(finishPaint, finishPaint);
  });

  ipcMain.handle(IPC.panelInvoke, (event, raw: unknown) => {
    const entry = entries.get(event.sender.id);
    if (!entry || entry.window.isDestroyed()) return null;
    // Only the visible active panel may run commands; hidden warm menu / preloaded settings stay inert.
    if (entry !== active || destroying || !entry.window.isVisible()) return null;
    const command = parseCommand(raw);
    if (!command) return options.buildModel(entry.view);
    if (command.type === 'close') {
      close();
      return null;
    }
    if (pendingSettings && entry.view === 'menu' && command.type === 'view' && command.view === 'settings') {
      const { promise, resolve } = Promise.withResolvers<PanelModel | null>();
      pendingResolvers.push(() => resolve(null));
      maybeSwapSettings();
      return promise;
    }
    inCommandInvoke = true;
    let outcome: PanelCommandOutcome = {};
    try {
      outcome = options.onCommand(command, entry.view) ?? {};
    } finally {
      inCommandInvoke = false;
    }
    if (outcome.close) {
      close();
      return null;
    }
    if (outcome.view && outcome.view !== entry.view) {
      if (outcome.view === 'settings' && entry.view === 'menu') {
        pendingSettings = true;
        ensureSettingsPreload();
        const { promise, resolve } = Promise.withResolvers<PanelModel | null>();
        // Keep the menu renderer busy until the preloaded settings window is
        // painted and swapped in, so double clicks cannot queue another switch.
        pendingResolvers.push(() => resolve(null));
        maybeSwapSettings();
        return promise;
      }
      return options.buildModel(entry.view);
    }
    return options.buildModel(entry.view);
  });

  // Closing settings must still work after focus bounced to the pet for testing and then
  // moved to another app: the settings window itself is already blurred by then.
  petBlurHandler = (): void => {
    if (destroying) return;
    const entry = active;
    if (!entry || entry.view !== 'settings' || entry.window.isDestroyed()) return;
    setTimeout(() => {
      if (destroying) return;
      const cur = active;
      if (!cur || cur.view !== 'settings' || cur.window.isDestroyed()) return;
      if (cur.window.isFocused() || options.petWindow.isFocused()) return;
      const cursor = screen.getCursorScreenPoint();
      const inRect = (r: Rectangle): boolean =>
        cursor.x >= r.x && cursor.x <= r.x + r.width && cursor.y >= r.y && cursor.y <= r.y + r.height;
      if (inRect(petBounds()) || inRect(cur.window.getBounds())) return;
      close();
    }, 160);
  };
  options.petWindow.on('blur', petBlurHandler);

  // Create the menu lazily on first right-click and evict it after MENU_IDLE_DESTROY_MS
  // of inactivity, keeping idle memory to a single renderer process.
  return {
    open,
    close,
    destroy,
    isOpen: () => active !== null && !active.window.isDestroyed(),
    isSettingsOpen: () => active !== null && active.view === 'settings' && !active.window.isDestroyed(),
    refresh,
    pushMusic,
    pushToast,
  };
}
