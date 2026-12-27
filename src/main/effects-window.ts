import { BrowserWindow, screen, type Rectangle } from 'electron';
import {
  CHARGE_BURST_EDGE_MODES,
  CHARGE_BURST_FOOD_RATIO_MAX,
  FOOD_IDS,
  IPC,
  type ChargeBurstEdgeMode,
  type ChargeBurstRequest,
  type FoodId,
  type ResolvedChargeBurstMode,
} from '../shared/types';
import type { EffectsBurstPayload } from '../preload/effects';

/** Renderer particles live at most ~3.8s; close the overlay slightly after the last burst. */
const IDLE_CLOSE_MS = 4100;
/** Upper bound on bursts queued while an overlay page is still loading. */
const MAX_QUEUED_BURSTS = 8;

export interface EffectsBurstRequest extends ChargeBurstRequest {
  foods: readonly FoodId[];
  foodRatio: number;
  edgeMode: ChargeBurstEdgeMode;
}

export interface EffectsController {
  burst(request: EffectsBurstRequest, origin: { x: number; y: number }): void;
  close(): void;
}

export interface EffectsControllerOptions {
  /** dist/preload/effects.js */
  preloadPath: string;
  /** dist/overlay/overlay.html */
  htmlPath: string;
  iconPath: string;
}

interface OverlayEntry {
  readonly displayId: number;
  readonly win: BrowserWindow;
  loaded: boolean;
  shown: boolean;
  readonly queue: EffectsBurstPayload[];
  idleTimer: ReturnType<typeof setTimeout> | null;
}

function isResolvedMode(value: unknown): value is ResolvedChargeBurstMode {
  return value === 'all' || value === 'forward' || value === 'fountain';
}

function isValidRequest(request: ChargeBurstRequest): boolean {
  return (
    typeof request === 'object' &&
    request !== null &&
    isResolvedMode(request.mode) &&
    (request.facing === 'left' || request.facing === 'right')
  );
}

function normalizeFoods(foods: readonly FoodId[]): FoodId[] {
  const picked = new Set(foods);
  return FOOD_IDS.filter((food) => picked.has(food));
}

function normalizeFoodRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0;
  return Math.min(CHARGE_BURST_FOOD_RATIO_MAX, Math.max(0, Math.round(ratio)));
}

function normalizeEdgeMode(edgeMode: ChargeBurstEdgeMode): ChargeBurstEdgeMode {
  return (CHARGE_BURST_EDGE_MODES as readonly string[]).includes(edgeMode) ? edgeMode : 'bounce';
}

function sameRect(a: Rectangle, b: Rectangle): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * Owns the click-through particle overlay windows, one per display, created lazily on burst
 * and destroyed once the burst's particles have had time to finish.
 */
export function createEffectsController(options: EffectsControllerOptions): EffectsController {
  const overlays = new Map<number, OverlayEntry>();
  let closed = false;

  function destroyOverlay(displayId: number): void {
    const entry = overlays.get(displayId);
    if (!entry) return;
    overlays.delete(displayId);
    if (entry.idleTimer) {
      clearTimeout(entry.idleTimer);
      entry.idleTimer = null;
    }
    entry.queue.length = 0;
    if (!entry.win.isDestroyed()) entry.win.destroy();
  }

  function showEntry(entry: OverlayEntry): void {
    if (closed || entry.shown || entry.win.isDestroyed()) return;
    entry.shown = true;
    entry.win.showInactive();
  }

  function sendPayload(entry: OverlayEntry, payload: EffectsBurstPayload): void {
    if (entry.win.isDestroyed()) return;
    const contents = entry.win.webContents;
    if (contents.isDestroyed()) return;
    contents.send(IPC.effectsBurst, payload);
    showEntry(entry);
  }

  function deliver(entry: OverlayEntry, payload: EffectsBurstPayload): void {
    if (entry.loaded) {
      sendPayload(entry, payload);
      return;
    }
    entry.queue.push(payload);
    if (entry.queue.length > MAX_QUEUED_BURSTS) entry.queue.shift();
  }

  function flushQueue(entry: OverlayEntry): void {
    if (entry.queue.length === 0) return;
    const queued = entry.queue.splice(0, entry.queue.length);
    for (const payload of queued) sendPayload(entry, payload);
  }

  function createOverlay(displayId: number, bounds: Rectangle): OverlayEntry {
    const win = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      show: false,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      hasShadow: false,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      alwaysOnTop: true,
      title: '群友特效',
      icon: options.iconPath,
      webPreferences: {
        preload: options.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        spellcheck: false,
      },
    });

    const entry: OverlayEntry = {
      displayId,
      win,
      loaded: false,
      shown: false,
      queue: [],
      idleTimer: null,
    };
    overlays.set(displayId, entry);

    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(true, 'screen-saver');
    // Normalize the initial 3px OS border inflation so the viewport matches the display bounds.
    win.setBounds(bounds, false);

    win.once('ready-to-show', () => showEntry(entry));
    win.webContents.on('context-menu', (event) => event.preventDefault());
    win.webContents.on('did-finish-load', () => {
      if (entry.win.isDestroyed() || overlays.get(displayId) !== entry) return;
      entry.loaded = true;
      flushQueue(entry);
      showEntry(entry);
    });
    win.on('closed', () => {
      if (entry.idleTimer) {
        clearTimeout(entry.idleTimer);
        entry.idleTimer = null;
      }
      entry.queue.length = 0;
      if (overlays.get(displayId) === entry) overlays.delete(displayId);
    });

    // loadFile rejects if the window is destroyed mid-load; the entry is gone by then.
    void win.loadFile(options.htmlPath).catch(() => undefined);

    return entry;
  }

  const onDisplayRemoved = (_event: Electron.Event, display: Electron.Display): void => {
    destroyOverlay(display.id);
  };
  screen.on('display-removed', onDisplayRemoved);

  return {
    burst(request, origin) {
      if (closed) return;
      if (!isValidRequest(request)) return;
      if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return;

      // The display containing the origin (nearest point == containing display for in-bounds points).
      const point = { x: Math.round(origin.x), y: Math.round(origin.y) };
      const display = screen.getDisplayNearestPoint(point);
      const bounds = display.bounds;
      const workArea = display.workArea;

      let entry = overlays.get(display.id);
      if (entry && entry.win.isDestroyed()) {
        destroyOverlay(display.id);
        entry = undefined;
      }
      if (!entry) {
        entry = createOverlay(display.id, bounds);
      } else {
        if (entry.idleTimer) {
          clearTimeout(entry.idleTimer);
          entry.idleTimer = null;
        }
        if (!sameRect(entry.win.getBounds(), bounds)) entry.win.setBounds(bounds, false);
        if (!entry.shown) showEntry(entry);
      }

      // Overlay covers the full display bounds; the pet sits inside the work area, so the floor
      // is the work-area bottom and particles never draw over the taskbar below it.
      const payload: EffectsBurstPayload = {
        origin: { x: origin.x - bounds.x, y: origin.y - bounds.y },
        mode: request.mode,
        facing: request.facing,
        foods: normalizeFoods(request.foods),
        foodRatio: normalizeFoodRatio(request.foodRatio),
        edgeMode: normalizeEdgeMode(request.edgeMode),
        floorY: workArea.y + workArea.height - bounds.y,
        width: bounds.width,
        height: bounds.height,
      };
      deliver(entry, payload);

      const overlay = entry;
      overlay.idleTimer = setTimeout(() => {
        overlay.idleTimer = null;
        destroyOverlay(display.id);
      }, IDLE_CLOSE_MS);
    },

    close() {
      if (closed) return;
      closed = true;
      screen.removeListener('display-removed', onDisplayRemoved);
      for (const displayId of [...overlays.keys()]) destroyOverlay(displayId);
      overlays.clear();
    },
  };
}
