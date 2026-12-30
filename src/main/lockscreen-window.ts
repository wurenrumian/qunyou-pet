import { BrowserWindow, screen, type Display, type Rectangle } from 'electron';
import {
  IPC,
  LOCK_SCREEN_COUNT_DEFAULT,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  PET_SCALE_DEFAULT,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  PET_SCALE_STEP,
} from '../shared/types';
import type { LockScreenMode, LockScreenState } from '../preload/lockscreen';

export interface LockScreenController {
  setActive(active: boolean): void;
  setCount(count: number): void;
  setPetScale(percent: number): void;

  isActive(): boolean;
  close(): void;
}

export interface LockScreenControllerOptions {
  preloadPath: string;
  htmlPath: string;
  iconPath: string;
  /** Overlay scene: 'roam' (default, pet-sized pigs roaming in 2D) or the earlier 'rain' stroll. */
  mode?: LockScreenMode;
  /** Initial roam-mode pig count (clamped to LOCK_SCREEN_COUNT_MIN..MAX). */
  count?: number;
  /** Initial main pet size percentage (60..120) so roam pigs match the main pet. */
  petScale?: number;
}

interface OverlayEntry {
  displayId: number;
  window: BrowserWindow;
  bounds: Rectangle;
  loaded: boolean;
  readyToShow: boolean;
  shown: boolean;
  revealTimer: NodeJS.Timeout | null;
}

/** Fallback so an overlay still appears if `ready-to-show` never fires for a transparent window. */
const REVEAL_FALLBACK_MS = 900;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeScale(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return PET_SCALE_DEFAULT;
  const stepped = Math.round(value / PET_SCALE_STEP) * PET_SCALE_STEP;
  return clamp(stepped, PET_SCALE_MIN, PET_SCALE_MAX);
}

/** Overlay state for one display, in DIP == CSS px relative to the window's top-left. */
function stateForDisplay(
  display: Display,
  mode: LockScreenMode,
  pigCount: number,
  petScale: number,
): LockScreenState {
  const { bounds, workArea } = display;
  const width = Math.max(1, Math.round(bounds.width));
  const height = Math.max(1, Math.round(bounds.height));
  const workLeft = clamp(Math.round(workArea.x - bounds.x), 0, width);
  const workRight = clamp(Math.round(workArea.x + workArea.width - bounds.x), workLeft, width);
  const groundY = clamp(Math.round(workArea.y + workArea.height - bounds.y), 0, height);
  return { active: true, mode, width, height, groundY, workLeft, workRight, pigCount, petScale };
}

/**
 * Runtime-only "猪猪锁屏" desktop overlay: one transparent, frameless, click-through
 * always-on-top window per connected display. No windows exist until setActive(true).
 */
export function createLockScreenController(options: LockScreenControllerOptions): LockScreenController {
  const overlays = new Map<number, OverlayEntry>();
  const mode: LockScreenMode = options.mode === 'rain' ? 'rain' : 'roam';
  let pigCount = clamp(
    Math.round(typeof options.count === 'number' && Number.isFinite(options.count) ? options.count : LOCK_SCREEN_COUNT_DEFAULT),
    LOCK_SCREEN_COUNT_MIN,
    LOCK_SCREEN_COUNT_MAX,
  );
  let petScale = normalizeScale(options.petScale);
  let active = false;
  let displayListenersAttached = false;

  function clearRevealTimer(entry: OverlayEntry): void {
    if (entry.revealTimer === null) return;
    clearTimeout(entry.revealTimer);
    entry.revealTimer = null;
  }

  function sendState(entry: OverlayEntry): void {
    const win = entry.window;
    if (!entry.loaded || win.isDestroyed() || win.webContents.isDestroyed()) return;
    const display = screen.getAllDisplays().find((candidate) => candidate.id === entry.displayId);
    if (!display) return;
    win.webContents.send(IPC.lockScreenState, stateForDisplay(display, mode, pigCount, petScale));
  }

  function destroyEntry(entry: OverlayEntry): void {
    clearRevealTimer(entry);
    if (overlays.get(entry.displayId) === entry) overlays.delete(entry.displayId);
    if (!entry.window.isDestroyed()) entry.window.destroy();
  }

  function reveal(entry: OverlayEntry): void {
    clearRevealTimer(entry);
    const win = entry.window;
    if (!active || !entry.loaded || win.isDestroyed() || overlays.get(entry.displayId) !== entry) return;
    const display = screen.getAllDisplays().find((candidate) => candidate.id === entry.displayId);
    if (!display) {
      destroyEntry(entry);
      return;
    }
    // Normalize the 3px Windows border inflation right before showing, so the
    // viewport matches display.bounds and the overlay covers the full screen.
    entry.bounds = { ...display.bounds };
    win.setBounds(display.bounds, false);
    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setSkipTaskbar(true);
    sendState(entry);
    if (!win.isVisible()) win.showInactive();
    entry.shown = true;
  }

  function createOverlay(display: Display): void {
    const bounds = { ...display.bounds };
    const win = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      show: false,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      hasShadow: false,
      alwaysOnTop: true,
      thickFrame: false,
      title: '猪猪锁屏',
      icon: options.iconPath,
      webPreferences: {
        preload: options.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
      },
    });

    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    win.setSkipTaskbar(true);
    win.setBounds(bounds, false);
    win.webContents.on('context-menu', (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());

    const entry: OverlayEntry = {
      displayId: display.id,
      window: win,
      bounds,
      loaded: false,
      readyToShow: false,
      shown: false,
      revealTimer: null,
    };
    overlays.set(display.id, entry);

    win.once('ready-to-show', () => {
      entry.readyToShow = true;
      reveal(entry);
    });

    win.webContents.once('did-finish-load', () => {
      if (win.isDestroyed()) return;
      entry.loaded = true;
      sendState(entry);
      if (entry.shown) return;
      if (entry.readyToShow) {
        reveal(entry);
        return;
      }
      entry.revealTimer = setTimeout(() => {
        entry.revealTimer = null;
        entry.readyToShow = true;
        reveal(entry);
      }, REVEAL_FALLBACK_MS);
    });

    win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || !active || win.isDestroyed() || errorCode === -3) return;
      console.error(`[qunyou-pet] pig lock screen failed to load (${errorCode}): ${errorDescription} ${validatedURL}`);
      destroyEntry(entry);
    });

    win.on('closed', () => {
      clearRevealTimer(entry);
      if (overlays.get(entry.displayId) === entry) overlays.delete(entry.displayId);
    });

    void win.loadFile(options.htmlPath).catch((error) => {
      if (!active || win.isDestroyed()) return;
      console.error('[qunyou-pet] failed to load pig lock screen overlay:', error);
      destroyEntry(entry);
    });
  }

  /** Bring overlays in line with the currently connected displays; idempotent. */
  function syncOverlays(): void {
    if (!active) return;
    const displays = screen.getAllDisplays();
    const current = new Map(displays.map((display) => [display.id, display]));

    for (const entry of [...overlays.values()]) {
      if (!current.has(entry.displayId)) destroyEntry(entry);
    }

    for (const display of displays) {
      const existing = overlays.get(display.id);
      if (existing) {
        if (existing.window.isDestroyed()) {
          destroyEntry(existing);
        } else {
          const previous = existing.bounds;
          if (
            previous.x !== display.bounds.x ||
            previous.y !== display.bounds.y ||
            previous.width !== display.bounds.width ||
            previous.height !== display.bounds.height
          ) {
            existing.bounds = { ...display.bounds };
            existing.window.setBounds(display.bounds, false);
          }
          // Also covers work-area-only changes (taskbar moved / resized).
          sendState(existing);
          continue;
        }
      }
      createOverlay(display);
    }
  }

  const onDisplaysChanged = (): void => {
    syncOverlays();
  };

  function attachDisplayListeners(): void {
    if (displayListenersAttached) return;
    displayListenersAttached = true;
    screen.on('display-added', onDisplaysChanged);
    screen.on('display-removed', onDisplaysChanged);
    screen.on('display-metrics-changed', onDisplaysChanged);
  }

  function detachDisplayListeners(): void {
    if (!displayListenersAttached) return;
    displayListenersAttached = false;
    screen.removeListener('display-added', onDisplaysChanged);
    screen.removeListener('display-removed', onDisplaysChanged);
    screen.removeListener('display-metrics-changed', onDisplaysChanged);
  }

  function teardown(): void {
    detachDisplayListeners();
    for (const entry of [...overlays.values()]) destroyEntry(entry);
    overlays.clear();
  }

  function setActive(next: boolean): void {
    if (next) {
      active = true;
      attachDisplayListeners();
      syncOverlays();
      return;
    }
    if (!active && overlays.size === 0 && !displayListenersAttached) return;
    active = false;
    teardown();
  }

  function setCount(next: number): void {
    if (typeof next !== 'number' || !Number.isFinite(next)) return;
    const clamped = clamp(Math.round(next), LOCK_SCREEN_COUNT_MIN, LOCK_SCREEN_COUNT_MAX);
    if (clamped === pigCount) return;
    pigCount = clamped;
    if (!active) return;
    for (const entry of overlays.values()) sendState(entry);
  }

  function setPetScale(next: number): void {
    const normalized = normalizeScale(next);
    if (normalized === petScale) return;
    petScale = normalized;
    if (!active) return;
    for (const entry of overlays.values()) sendState(entry);
  }

  function close(): void {
    active = false;
    teardown();
  }

  return {
    setActive,
    setCount,
    setPetScale,
    isActive: () => active,
    close,
  };
}
