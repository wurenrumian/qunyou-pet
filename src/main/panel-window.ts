import { BrowserWindow, ipcMain, screen, type Rectangle } from 'electron';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_EDGE_MODES,
  CHARGE_BURST_FOOD_RATIO_MAX,
  CHARGE_BURST_FOOD_RATIO_MIN,
  CHARGE_BURST_MODES,
  EDGE_PEEK_SCALE_MAX,
  EDGE_PEEK_SCALE_MIN,
  FOOD_IDS,
  HEART_COUNT_MAX,
  HEART_COUNT_MIN,
  HEART_STYLES,
  IPC,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_SELECTABLE_ACTIONS,
  PET_ACTIONS,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  ROUND_ACTION_IDS,
  type ChargeBurstEdgeMode,
  type ChargeBurstMode,
  type ComboAction,
  type FoodId,
  type HeartStyle,
  type MenuAction,
  type PanelCommand,
  type PanelModel,
  type PanelView,
  type PetAction,
  type RoundAction,
} from '../shared/types';

const MENU_SIZE = { width: 380, height: 380 } as const;
const SETTINGS_SIZE = { width: 600, height: 720 } as const;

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
  onOpenChange: (open: boolean) => void;
}

export interface PanelController {
  open(): void;
  close(): void;
  isOpen(): boolean;
  refresh(): void;
}

interface PanelEntry {
  window: BrowserWindow;
  webContentsId: number;
  view: PanelView;
  ready: boolean;
  painted: boolean;
  flushing: boolean;
  blurTimer: NodeJS.Timeout | null;
}

function parseCommand(raw: unknown): PanelCommand | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const command = raw as Record<string, unknown>;
  if (typeof command.type !== 'string') return null;
  const keepOpen = command.keepOpen === true;
  switch (command.type) {
    case 'action':
      if (
        typeof command.action !== 'string' ||
        !(PET_ACTIONS as readonly string[]).includes(command.action)
      ) {
        return null;
      }
      return { type: 'action', action: command.action as PetAction, keepOpen };
    case 'sleep':
      return { type: 'sleep', keepOpen };
    case 'set-autostart':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-autostart', enabled: command.enabled };
    case 'set-menu-action':
      if (
        typeof command.action !== 'string' ||
        !(MENU_SELECTABLE_ACTIONS as readonly string[]).includes(command.action) ||
        typeof command.enabled !== 'boolean'
      ) {
        return null;
      }
      return {
        type: 'set-menu-action',
        action: command.action as MenuAction,
        enabled: command.enabled,
      };
    case 'set-auto-walk':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-auto-walk', enabled: command.enabled };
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
    case 'set-heart-style':
      if (
        typeof command.style !== 'string' ||
        !(HEART_STYLES as readonly string[]).includes(command.style)
      ) {
        return null;
      }
      return { type: 'set-heart-style', style: command.style as HeartStyle };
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
        typeof command.action !== 'string' ||
        !(ROUND_ACTION_IDS as readonly string[]).includes(command.action) ||
        typeof command.rounds !== 'number' ||
        !Number.isInteger(command.rounds) ||
        command.rounds < ACTION_ROUND_MIN ||
        command.rounds > ACTION_ROUND_MAX
      ) {
        return null;
      }
      return {
        type: 'set-action-round',
        action: command.action as RoundAction,
        rounds: command.rounds,
      };
    case 'set-charge-burst-mode':
      if (
        typeof command.mode !== 'string' ||
        !(CHARGE_BURST_MODES as readonly string[]).includes(command.mode)
      ) {
        return null;
      }
      return { type: 'set-charge-burst-mode', mode: command.mode as ChargeBurstMode };
    case 'set-charge-burst-food':
      if (
        typeof command.food !== 'string' ||
        !(FOOD_IDS as readonly string[]).includes(command.food) ||
        typeof command.enabled !== 'boolean'
      ) {
        return null;
      }
      return {
        type: 'set-charge-burst-food',
        food: command.food as FoodId,
        enabled: command.enabled,
      };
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
      if (typeof command.food !== 'string' || !(FOOD_IDS as readonly string[]).includes(command.food)) {
        return null;
      }
      return { type: 'set-feed-food', food: command.food as FoodId };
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
      if (
        typeof command.edgeMode !== 'string' ||
        !(CHARGE_BURST_EDGE_MODES as readonly string[]).includes(command.edgeMode)
      ) {
        return null;
      }
      return {
        type: 'set-charge-burst-edge-mode',
        edgeMode: command.edgeMode as ChargeBurstEdgeMode,
      };
    case 'set-lock-screen':
      if (typeof command.enabled !== 'boolean') return null;
      return { type: 'set-lock-screen', enabled: command.enabled };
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
    case 'feed':
      if (typeof command.food !== 'string' || !(FOOD_IDS as readonly string[]).includes(command.food)) {
        return null;
      }
      return { type: 'feed', food: command.food as FoodId };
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
  // Settings is preloaded hidden beside the menu; switching just swaps visible
  // windows, so the radial ring is never resized/repositioned into the settings
  // bounds and settings never flashes inside the old square.
  const entries = new Map<number, PanelEntry>();
  let active: PanelEntry | null = null;
  let settingsPreload: PanelEntry | null = null;
  let pendingSettings = false;
  let pendingResolvers: (() => void)[] = [];
  let closing = false;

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
    const gap = 16;

    let x: number;
    let y: number;
    if (nextView === 'menu') {
      // Keep the pet where the owner put it; only the panel is clamped to the work area.
      x = Math.round(centerX - size.width / 2);
      y = Math.round(centerY - size.height / 2);
    } else {
      const rightX = pet.x + pet.width - 24;
      const leftX = pet.x - size.width + 24;
      if (rightX + size.width <= wa.x + wa.width - gap) x = rightX;
      else if (leftX >= wa.x + gap) x = leftX;
      else x = Math.round(centerX - size.width / 2);
      y = Math.round(centerY - size.height / 2);
      x = clamp(x, wa.x + gap, wa.x + wa.width - size.width - gap);
      y = clamp(y, wa.y + gap, wa.y + wa.height - size.height - gap);
    }
    return { x, y, width: size.width, height: size.height };
  }

  function close(): void {
    if (closing) return;
    closing = true;
    const toDestroy = new Set<BrowserWindow>();
    if (active) toDestroy.add(active.window);
    if (settingsPreload) toDestroy.add(settingsPreload.window);
    for (const entry of entries.values()) {
      if (entry.blurTimer !== null) {
        clearTimeout(entry.blurTimer);
        entry.blurTimer = null;
      }
      toDestroy.add(entry.window);
    }
    entries.clear();
    active = null;
    settingsPreload = null;
    pendingSettings = false;
    const resolvers = pendingResolvers;
    pendingResolvers = [];
    options.onOpenChange(false);
    for (const panel of toDestroy) {
      if (!panel.isDestroyed()) panel.destroy();
    }
    closing = false;
    for (const resolve of resolvers) resolve();
  }

  function resolvePending(): void {
    const resolvers = pendingResolvers;
    pendingResolvers = [];
    for (const resolve of resolvers) resolve();
  }

  function maybeSwapSettings(): void {
    if (!pendingSettings || !active || active.view !== 'menu') return;
    const to = settingsPreload;
    if (!to || to.window.isDestroyed() || !to.ready || !to.painted) return;
    const from = active;
    pendingSettings = false;
    settingsPreload = null;
    active = to;
    from.window.destroy();
    if (!to.window.isDestroyed()) {
      to.window.show();
      to.window.focus();
      to.window.webContents.send(IPC.panelModelChanged, options.buildModel('settings'));
    }
    resolvePending();
  }

  function ensureSettingsPreload(): PanelEntry {
    if (settingsPreload && !settingsPreload.window.isDestroyed()) return settingsPreload;
    const entry = createWindow('settings');
    settingsPreload = entry;
    loadWindow(entry);
    return entry;
  }

  function loadWindow(entry: PanelEntry): void {
    void entry.window.loadFile(options.htmlPath).catch((error) => {
      console.error('[qunyou-pet] failed to load panel:', error);
      if (closing) return;
      if (active === entry || settingsPreload === entry) close();
    });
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
    };
    entries.set(entry.webContentsId, entry);

    if (view === 'menu') {
      const reveal = (): void => {
        if (closing || active !== entry || panel.isDestroyed()) return;
        if (!panel.isVisible()) {
          panel.show();
          panel.focus();
        }
        ensureSettingsPreload();
      };
      panel.once('ready-to-show', reveal);
      panel.webContents.once('did-finish-load', () => {
        setTimeout(() => {
          if (active === entry && !panel.isDestroyed() && !panel.isVisible()) reveal();
        }, 120);
      });
    }
    panel.on('focus', () => {
      if (entry.blurTimer !== null) {
        clearTimeout(entry.blurTimer);
        entry.blurTimer = null;
      }
    });
    panel.on('blur', () => {
      if (closing || active !== entry) return;
      if (entry.blurTimer !== null) clearTimeout(entry.blurTimer);
      // A right-click on the pet (when the ring is clamped away from it) blurs the
      // panel just before the pet's contextmenu arrives. Give that toggle IPC time
      // to close the ring instead of closing on blur and letting the IPC reopen it.
      const cursor = screen.getCursorScreenPoint();
      const pet = petBounds();
      const cursorOnPet =
        cursor.x >= pet.x && cursor.x <= pet.x + pet.width &&
        cursor.y >= pet.y && cursor.y <= pet.y + pet.height;
      const delay = cursorOnPet ? 320 : 120;
      entry.blurTimer = setTimeout(() => {
        entry.blurTimer = null;
        if (closing || active !== entry || panel.isDestroyed()) return;
        if (!panel.isFocused()) close();
      }, delay);
    });
    panel.on('closed', () => {
      if (entry.blurTimer !== null) {
        clearTimeout(entry.blurTimer);
        entry.blurTimer = null;
      }
      if (entries.get(entry.webContentsId) === entry) entries.delete(entry.webContentsId);
      if (closing) return;
      if (active === entry) {
        active = null;
        close();
      } else if (settingsPreload === entry) {
        settingsPreload = null;
        if (pendingSettings) close();
      }
    });
    return entry;
  }

  function open(): void {
    if (active && !active.window.isDestroyed()) {
      active.window.focus();
      return;
    }
    closing = false;
    pendingSettings = false;
    pendingResolvers = [];
    const menu = createWindow('menu');
    active = menu;
    options.onOpenChange(true);
    loadWindow(menu);
  }

  function refresh(): void {
    if (!active || active.window.isDestroyed() || closing) return;
    active.window.webContents.send(IPC.panelModelChanged, options.buildModel(active.view));
  }

  ipcMain.handle(IPC.panelModel, (event) => {
    const entry = entries.get(event.sender.id);
    if (!entry || entry.window.isDestroyed()) return null;
    return options.buildModel(entry.view);
  });

  ipcMain.on(IPC.panelViewReady, (event) => {
    const entry = entries.get(event.sender.id);
    if (!entry || closing || entry.window.isDestroyed()) return;
    entry.ready = true;
    if (entry.view === 'menu') {
      entry.painted = true;
      return;
    }
    if (entry.painted || entry.flushing) return;
    entry.flushing = true;
    // Capture once while hidden so the preloaded settings window has a painted
    // settings frame before it is ever shown.
    const finishPaint = (): void => {
      entry.flushing = false;
      entry.painted = true;
      maybeSwapSettings();
    };
    void entry.window.webContents.capturePage().then(finishPaint, finishPaint);
  });

  ipcMain.handle(IPC.panelInvoke, (event, raw: unknown) => {
    const entry = entries.get(event.sender.id);
    if (!entry || entry.window.isDestroyed()) return null;
    const command = parseCommand(raw);
    if (!command) return options.buildModel(entry.view);
    if (command.type === 'close') {
      close();
      return null;
    }
    const outcome = options.onCommand(command, entry.view) ?? {};
    if (outcome.close) {
      close();
      return null;
    }
    if (outcome.view && outcome.view !== entry.view) {
      if (outcome.view === 'settings' && entry === active && entry.view === 'menu') {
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

  return {
    open,
    close,
    isOpen: () => active !== null && !active.window.isDestroyed(),
    refresh,
  };
}
