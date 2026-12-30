import { BrowserWindow, screen, type Display, type Rectangle } from 'electron';
import {
  CHARGE_BURST_FOOD_RATIO_MAX,
  FOOD_IDS,
  IPC,
  isChargeBurstEdgeMode,
  isLongPressEffectMode,
  isResolvedChargeBurstMode,
  isResolvedLongPressMode,
  type ChargeBurstEdgeMode,
  type ChargeBurstRequest,
  type FoodId,
  type LongPressAimRequest,
  type LongPressExecuteRequest,
  type WalkDirection,
} from '../shared/types';
import type {
  EffectsAimPayload,
  EffectsBurstPayload,
  EffectsExecutePayload,
  EffectsSunPayload,
} from '../preload/effects';

/** Renderer particles/effects live at most ~3.4s; close the overlay slightly after the last effect. */
const IDLE_CLOSE_MS = 4100;
/** Upper bound on bursts queued while an overlay page is still loading. */
const MAX_QUEUED_BURSTS = 8;
/** Upper bound on all queued outbound commands while loading. */
const MAX_QUEUED_COMMANDS = 32;
/** Pointer this close to the pig centre aims along the facing direction instead. */
const AIM_MIN_DISTANCE = 26;
/** Default aim distance along the facing direction when the pointer is on the pig. */
const AIM_FALLBACK_DISTANCE = 260;
/** Keep the resolved aim point this far inside the display edge. */
const AIM_EDGE_MARGIN = 6;

export interface EffectsBurstRequest extends ChargeBurstRequest {
  foods: readonly FoodId[];
  foodRatio: number;
  edgeMode: ChargeBurstEdgeMode;
}

export interface EffectsExecuteSettings {
  durationMs: number;
  maxBounces: number;
  count: number;
  gopher?: boolean;
}

export interface EffectsController {
  /** Create/load the overlay for this display invisible so a full-charge burst appears instantly. */
  prewarmBurst(origin: { x: number; y: number }): void;
  burst(request: EffectsBurstRequest, origin: { x: number; y: number }): void;
  /** Show/update the dashed aim arrow; repeat calls while holding keep the overlay alive. */
  aim(request: LongPressAimRequest, origin: { x: number; y: number }, unit: number, count?: number): void;
  /** Remove the aim arrow and let the overlay idle out. */
  clearAim(): void;
  /** Cancel any running meepo gang overlay immediately. */
  clearMeepo(): void;
  /** Execute the released long-press mode; clears any aim arrow first. */
  execute(
    request: LongPressExecuteRequest,
    origin: { x: number; y: number },
    unit: number,
    settings: EffectsExecuteSettings,
  ): void;
  /** Golden-sun action: warm glow + gratitude emoji crowd on the pet's display. */
  sun(origin: { x: number; y: number }, unit: number, durationMs: number): void;
  /** Clear the golden-sun overlay early (interrupted action). */
  clearSun(): void;
  /** Enable or stop the festive red-envelope & gold-ingot rain overlay for 《恭喜发财》. */
  setNewYearRain(active: boolean, origin?: { x: number; y: number }): void;
  /** Re-raise any currently visible overlay above the pet window (layering coordinator). */
  raiseVisible(): void;
  close(): void;
}

export interface EffectsControllerOptions {
  /** dist/preload/effects.js */
  preloadPath: string;
  /** dist/overlay/overlay.html */
  htmlPath: string;
  iconPath: string;
  /** Called right before an overlay is moved to the top, so the pet can be lifted above the panel first. */
  beforeRaise?: () => void;
}

type Outbound =
  | { kind: 'burst'; payload: EffectsBurstPayload }
  | { kind: 'aim'; payload: EffectsAimPayload | null }
  | { kind: 'execute'; payload: EffectsExecutePayload }
  | { kind: 'sun'; payload: EffectsSunPayload | null }
  | { kind: 'clear-meepo' }
  | { kind: 'rain'; active: boolean };

interface OverlayEntry {
  readonly displayId: number;
  readonly win: BrowserWindow;
  loaded: boolean;
  shown: boolean;
  readonly queue: Outbound[];
  idleTimer: NodeJS.Timeout | null;
  aimActive: boolean;
  rainActive: boolean;
  /** Epoch ms until which a burst/execute animation may still be visible on this overlay. */
  effectUntil: number;
}

function isFinitePoint(value: unknown): value is { x: number; y: number } {
  if (typeof value !== 'object' || value === null) return false;
  const point = value as Record<string, unknown>;
  return (
    typeof point.x === 'number' &&
    Number.isFinite(point.x) &&
    typeof point.y === 'number' &&
    Number.isFinite(point.y)
  );
}

function isValidRequest(request: ChargeBurstRequest): boolean {
  return (
    typeof request === 'object' &&
    request !== null &&
    isResolvedChargeBurstMode(request.mode) &&
    (request.facing === 'left' || request.facing === 'right')
  );
}

function isValidAimRequest(request: LongPressAimRequest): boolean {
  return (
    typeof request === 'object' &&
    request !== null &&
    isResolvedLongPressMode(request.mode) &&
    (request.facing === 'left' || request.facing === 'right') &&
    typeof request.charge === 'number' &&
    Number.isFinite(request.charge) &&
    isFinitePoint(request.target)
  );
}

function isValidExecuteRequest(request: LongPressExecuteRequest): boolean {
  return (
    typeof request === 'object' &&
    request !== null &&
    isLongPressEffectMode(request.mode) &&
    (request.facing === 'left' || request.facing === 'right') &&
    typeof request.charge === 'number' &&
    Number.isFinite(request.charge) &&
    isFinitePoint(request.target)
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
  return isChargeBurstEdgeMode(edgeMode) ? edgeMode : 'bounce';
}

function normalizeCharge(charge: number): number {
  if (!Number.isFinite(charge)) return 0;
  return Math.min(1, Math.max(0, charge));
}

function normalizeUnit(unit: number): number {
  if (!Number.isFinite(unit)) return 1;
  return Math.min(4, Math.max(0.2, unit));
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function sameRect(a: Rectangle, b: Rectangle): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/** Resolve the pointer target in screen px, with a facing-direction fallback near the pig. */
export function resolveAimTarget(
  originScreen: { x: number; y: number },
  targetScreen: { x: number; y: number },
  facing: WalkDirection,
  bounds: Rectangle,
): { x: number; y: number } {
  const dx = targetScreen.x - originScreen.x;
  const dy = targetScreen.y - originScreen.y;
  let tx = targetScreen.x;
  let ty = targetScreen.y;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < AIM_MIN_DISTANCE) {
    const direction = facing === 'left' ? -1 : 1;
    const distance = Math.max(80, Math.min(AIM_FALLBACK_DISTANCE, bounds.width * 0.42));
    tx = originScreen.x + direction * distance;
    ty = originScreen.y;
  }
  tx = clamp(tx, bounds.x + AIM_EDGE_MARGIN, bounds.x + bounds.width - AIM_EDGE_MARGIN);
  ty = clamp(ty, bounds.y + AIM_EDGE_MARGIN, bounds.y + bounds.height - AIM_EDGE_MARGIN);
  return { x: tx, y: ty };
}

/** Resolve the pointer target in display-local overlay px, with facing fallback near the pig. */
function resolveAim(
  originScreen: { x: number; y: number },
  targetScreen: { x: number; y: number },
  facing: WalkDirection,
  bounds: Rectangle,
): { origin: { x: number; y: number }; target: { x: number; y: number } } {
  const screenTarget = resolveAimTarget(originScreen, targetScreen, facing, bounds);
  return {
    origin: {
      x: clamp(originScreen.x - bounds.x, 0, bounds.width),
      y: clamp(originScreen.y - bounds.y, 0, bounds.height),
    },
    target: { x: screenTarget.x - bounds.x, y: screenTarget.y - bounds.y },
  };
}

/**
 * Owns the click-through effect overlay windows, one per display, created lazily on first
 * effect (burst, aim preview or executed long-press mode) and destroyed once the effects and
 * any aim preview have finished.
 */
export function createEffectsController(options: EffectsControllerOptions): EffectsController {
  const overlays = new Map<number, OverlayEntry>();
  let closed = false;
  let aimDisplayId: number | null = null;
  let sunDisplayId: number | null = null;
  let rainDisplayId: number | null = null;

  function disarmIdle(entry: OverlayEntry): void {
    if (!entry.idleTimer) return;
    clearTimeout(entry.idleTimer);
    entry.idleTimer = null;
  }

  function armIdle(entry: OverlayEntry, minDelayMs?: number): void {
    disarmIdle(entry);
    // Keep the overlay alive for the full duration of active 《恭喜发财》 rain playback.
    if (entry.rainActive) return;
    const baseDelay =
      typeof minDelayMs === 'number' && Number.isFinite(minDelayMs)
        ? Math.max(IDLE_CLOSE_MS, Math.round(minDelayMs))
        : IDLE_CLOSE_MS;
    const delayMs = Math.max(baseDelay, entry.effectUntil - Date.now() + 400);
    entry.idleTimer = setTimeout(() => {
      entry.idleTimer = null;
      destroyOverlay(entry.displayId);
    }, delayMs);
  }

  function destroyOverlay(displayId: number): void {
    const entry = overlays.get(displayId);
    if (!entry) return;
    overlays.delete(displayId);
    if (aimDisplayId === displayId) aimDisplayId = null;
    if (sunDisplayId === displayId) sunDisplayId = null;
    if (rainDisplayId === displayId) rainDisplayId = null;
    disarmIdle(entry);
    entry.queue.length = 0;
    if (!entry.win.isDestroyed()) entry.win.destroy();
  }

  /** Re-assert topmost above the pet window: screen-saver level + explicit z-order bump. */
  function raiseEntry(entry: OverlayEntry): void {
    if (closed || entry.win.isDestroyed()) return;
    entry.win.setAlwaysOnTop(true, 'screen-saver');
    if (!entry.win.isVisible()) entry.win.showInactive();
    options.beforeRaise?.();
    entry.win.moveTop();
  }

  function showEntry(entry: OverlayEntry): void {
    if (closed || entry.shown || entry.win.isDestroyed()) return;
    entry.shown = true;
    entry.win.showInactive();
    raiseEntry(entry);
  }

  function hideEntry(entry: OverlayEntry): void {
    if (!entry.shown || entry.win.isDestroyed()) return;
    entry.shown = false;
    entry.win.hide();
  }

  function sendNow(entry: OverlayEntry, outbound: Outbound): void {
    if (entry.win.isDestroyed()) return;
    const contents = entry.win.webContents;
    if (contents.isDestroyed()) return;
    if (outbound.kind === 'burst') {
      contents.send(IPC.effectsBurst, outbound.payload);
      showEntry(entry);
      raiseEntry(entry);
    } else if (outbound.kind === 'aim') {
      contents.send(IPC.effectsAim, outbound.payload);
      if (outbound.payload) showEntry(entry);
    } else if (outbound.kind === 'sun') {
      contents.send(IPC.effectsSun, outbound.payload);
      if (outbound.payload) {
        showEntry(entry);
        raiseEntry(entry);
      } else if (!entry.aimActive && !entry.rainActive && Date.now() >= entry.effectUntil) hideEntry(entry);
    } else if (outbound.kind === 'clear-meepo') {
      contents.send(IPC.effectsClearMeepo);
      if (!entry.aimActive && !entry.rainActive && Date.now() >= entry.effectUntil) hideEntry(entry);
    } else if (outbound.kind === 'rain') {
      contents.send(IPC.effectsNewYearRain, outbound.active);
      if (outbound.active) {
        showEntry(entry);
        raiseEntry(entry);
      } else if (!entry.aimActive && !entry.rainActive && Date.now() >= entry.effectUntil) {
        hideEntry(entry);
      }
    } else {
      contents.send(IPC.effectsExecute, outbound.payload);
      showEntry(entry);
      raiseEntry(entry);
    }
  }

  function deliverBurst(entry: OverlayEntry, payload: EffectsBurstPayload): void {
    if (entry.loaded) {
      sendNow(entry, { kind: 'burst', payload });
      return;
    }
    let bursts = 0;
    for (const item of entry.queue) if (item.kind === 'burst') bursts += 1;
    if (bursts >= MAX_QUEUED_BURSTS) {
      const index = entry.queue.findIndex((item) => item.kind === 'burst');
      if (index >= 0) entry.queue.splice(index, 1);
    }
    if (entry.queue.length >= MAX_QUEUED_COMMANDS) entry.queue.shift();
    entry.queue.push({ kind: 'burst', payload });
  }

  function deliverAim(entry: OverlayEntry, payload: EffectsAimPayload | null): void {
    if (entry.loaded) {
      sendNow(entry, { kind: 'aim', payload });
      return;
    }
    // Only the latest pending aim matters while the page is loading.
    for (let i = entry.queue.length - 1; i >= 0; i -= 1) {
      if (entry.queue[i].kind === 'aim') entry.queue.splice(i, 1);
    }
    if (payload) {
      if (entry.queue.length >= MAX_QUEUED_COMMANDS) entry.queue.shift();
      entry.queue.push({ kind: 'aim', payload });
    }
  }

  function deliverExecute(entry: OverlayEntry, payload: EffectsExecutePayload): void {
    if (entry.loaded) {
      sendNow(entry, { kind: 'execute', payload });
      return;
    }
    if (entry.queue.length >= MAX_QUEUED_COMMANDS) entry.queue.shift();
    entry.queue.push({ kind: 'execute', payload });
  }

  function deliverSun(entry: OverlayEntry, payload: EffectsSunPayload | null): void {
    if (entry.loaded) {
      sendNow(entry, { kind: 'sun', payload });
      return;
    }
    for (let i = entry.queue.length - 1; i >= 0; i -= 1) {
      if (entry.queue[i].kind === 'sun') entry.queue.splice(i, 1);
    }
    if (payload) {
      if (entry.queue.length >= MAX_QUEUED_COMMANDS) entry.queue.shift();
      entry.queue.push({ kind: 'sun', payload });
    }
  }

  function deliverRain(entry: OverlayEntry, active: boolean): void {
    if (entry.loaded) {
      sendNow(entry, { kind: 'rain', active });
      return;
    }
    for (let i = entry.queue.length - 1; i >= 0; i -= 1) {
      if (entry.queue[i].kind === 'rain') entry.queue.splice(i, 1);
    }
    if (entry.queue.length >= MAX_QUEUED_COMMANDS) entry.queue.shift();
    entry.queue.push({ kind: 'rain', active });
  }

  function flushQueue(entry: OverlayEntry): void {
    if (entry.queue.length === 0) return;
    const queued = entry.queue.splice(0, entry.queue.length);
    for (const outbound of queued) sendNow(entry, outbound);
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
      aimActive: false,
      rainActive: false,
      effectUntil: 0,
    };
    overlays.set(displayId, entry);

    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(true, 'screen-saver');
    // Normalize the initial 3px OS border inflation so the viewport matches the display bounds.
    win.setBounds(bounds, false);

    win.webContents.on('context-menu', (event) => event.preventDefault());
    win.webContents.on('did-finish-load', () => {
      if (entry.win.isDestroyed() || overlays.get(displayId) !== entry) return;
      entry.loaded = true;
      // Queued effects call showEntry from sendNow; a prewarmed overlay stays invisible.
      flushQueue(entry);
    });
    win.on('closed', () => {
      disarmIdle(entry);
      entry.queue.length = 0;
      if (aimDisplayId === displayId) aimDisplayId = null;
      if (sunDisplayId === displayId) sunDisplayId = null;
      if (rainDisplayId === displayId) rainDisplayId = null;
      if (overlays.get(displayId) === entry) overlays.delete(displayId);
    });

    // loadFile rejects if the window is destroyed mid-load; the entry is gone by then.
    void win.loadFile(options.htmlPath).catch(() => undefined);

    return entry;
  }

  function ensurePrewarmedOverlay(display: Display): OverlayEntry {
    const bounds = display.bounds;
    let entry = overlays.get(display.id);
    if (entry && entry.win.isDestroyed()) {
      destroyOverlay(display.id);
      entry = undefined;
    }
    if (!entry) return createOverlay(display.id, bounds);
    disarmIdle(entry);
    if (!sameRect(entry.win.getBounds(), bounds)) entry.win.setBounds(bounds, false);
    return entry;
  }

  function ensureOverlay(display: Display): OverlayEntry {
    const bounds = display.bounds;
    let entry = overlays.get(display.id);
    if (entry && entry.win.isDestroyed()) {
      destroyOverlay(display.id);
      entry = undefined;
    }
    if (!entry) return createOverlay(display.id, bounds);
    disarmIdle(entry);
    if (!sameRect(entry.win.getBounds(), bounds)) entry.win.setBounds(bounds, false);
    if (!entry.shown) showEntry(entry);
    return entry;
  }

  /** Stop any current aim preview on whichever overlay holds it. */
  function stopAim(arm: boolean): void {
    if (aimDisplayId === null) return;
    const entry = overlays.get(aimDisplayId);
    aimDisplayId = null;
    if (!entry) return;
    entry.aimActive = false;
    deliverAim(entry, null);
    // When no fullscreen effect is active (e.g. cancelled charge or "走过去" walk), hide the
    // transparent fullscreen overlay immediately so Win32 DWM stops compositing it while walking.
    if (!entry.rainActive && Date.now() >= entry.effectUntil) {
      hideEntry(entry);
    }
    if (arm) armIdle(entry);
  }

  const onDisplayRemoved = (_event: Electron.Event, display: Electron.Display): void => {
    destroyOverlay(display.id);
  };
  screen.on('display-removed', onDisplayRemoved);

  function displayFor(target: { x: number; y: number }, origin: { x: number; y: number }): Display {
    const hasTarget = Number.isFinite(target.x) && Number.isFinite(target.y);
    const point = hasTarget
      ? { x: Math.round(target.x), y: Math.round(target.y) }
      : { x: Math.round(origin.x), y: Math.round(origin.y) };
    return screen.getDisplayNearestPoint(point);
  }

  return {
    prewarmBurst(origin) {
      if (closed) return;
      if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return;
      const display = screen.getDisplayNearestPoint({
        x: Math.round(origin.x),
        y: Math.round(origin.y),
      });
      armIdle(ensurePrewarmedOverlay(display));
    },

    burst(request, origin) {
      if (closed) return;
      if (!isValidRequest(request)) return;
      if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return;

      // The display containing the origin (nearest point == containing display for in-bounds points).
      const point = { x: Math.round(origin.x), y: Math.round(origin.y) };
      const display = screen.getDisplayNearestPoint(point);
      const bounds = display.bounds;
      const workArea = display.workArea;
      const entry = ensureOverlay(display);
      if (aimDisplayId === display.id) stopAim(false);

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
      entry.effectUntil = Math.max(entry.effectUntil, Date.now() + IDLE_CLOSE_MS);
      deliverBurst(entry, payload);
      armIdle(entry);
    },

    aim(request, origin, unit, count) {
      if (closed) return;
      if (!isValidAimRequest(request) || !Number.isFinite(origin.x) || !Number.isFinite(origin.y)) {
        return;
      }
      // Aim preview follows the real pointer only, except Hollow Purple which always manifests
      // orbiting Blue & Red cursed orbs while chanting on the pig.
      const pointerDistance = Math.hypot(request.target.x - origin.x, request.target.y - origin.y);
      if (request.mode !== 'purple' && (!Number.isFinite(pointerDistance) || pointerDistance < AIM_MIN_DISTANCE)) {
        if (aimDisplayId !== null) stopAim(true);
        return;
      }
      const display = displayFor(request.target, origin);
      const entry = ensureOverlay(display);
      if (aimDisplayId !== null && aimDisplayId !== display.id) stopAim(true);
      aimDisplayId = display.id;
      disarmIdle(entry);
      const bounds = display.bounds;
      const targetScreen =
        request.mode === 'purple'
          ? resolveAimTarget(origin, request.target, request.facing, bounds)
          : {
              x: clamp(request.target.x, bounds.x + AIM_EDGE_MARGIN, bounds.x + bounds.width - AIM_EDGE_MARGIN),
              y: clamp(request.target.y, bounds.y + AIM_EDGE_MARGIN, bounds.y + bounds.height - AIM_EDGE_MARGIN),
            };
      const payload: EffectsAimPayload = {
        mode: request.mode,
        charge: normalizeCharge(request.charge),
        facing: request.facing,
        origin: {
          x: clamp(origin.x - bounds.x, 0, bounds.width),
          y: clamp(origin.y - bounds.y, 0, bounds.height),
        },
        target: { x: targetScreen.x - bounds.x, y: targetScreen.y - bounds.y },
        unit: normalizeUnit(unit),
        width: bounds.width,
        height: bounds.height,
        ...(typeof count === 'number' && Number.isFinite(count) && count >= 0
          ? { count: Math.round(count) }
          : {}),
      };
      entry.aimActive = true;
      deliverAim(entry, payload);
    },

    clearAim() {
      if (closed) return;
      stopAim(true);
    },

    clearMeepo() {
      if (closed) return;
      for (const entry of overlays.values()) {
        if (entry.win.isDestroyed()) continue;
        if (entry.loaded) {
          sendNow(entry, { kind: 'clear-meepo' });
        } else {
          for (let i = entry.queue.length - 1; i >= 0; i -= 1) {
            const item = entry.queue[i];
            if (item.kind === 'execute' && item.payload.mode === 'meepo') entry.queue.splice(i, 1);
          }
        }
      }
    },

    execute(request, origin, unit, settings) {
      if (closed) return;
      if (!isValidExecuteRequest(request) || !Number.isFinite(origin.x) || !Number.isFinite(origin.y)) {
        return;
      }
      const display = displayFor(request.target, origin);
      const entry = ensureOverlay(display);
      stopAim(true);
      const bounds = display.bounds;
      const workArea = display.workArea;
      const resolved = resolveAim(origin, request.target, request.facing, bounds);
      const payload: EffectsExecutePayload = {
        mode: request.mode,
        charge: normalizeCharge(request.charge),
        facing: request.facing,
        origin: resolved.origin,
        target: resolved.target,
        unit: normalizeUnit(unit),
        floorY: workArea.y + workArea.height - bounds.y,
        width: bounds.width,
        height: bounds.height,
        durationMs: Number.isFinite(settings.durationMs) ? Math.max(100, settings.durationMs) : 1700,
        maxBounces: Number.isFinite(settings.maxBounces) ? Math.max(0, Math.round(settings.maxBounces)) : 0,
        count: Number.isFinite(settings.count) ? Math.max(0, Math.round(settings.count)) : 0,
        ...(typeof settings.gopher === 'boolean' ? { gopher: settings.gopher } : {}),
      };
      const extraHeadroomMs = payload.mode === 'meepo' ? 1500 : 900;
      const effectMs = Math.max(1200, payload.durationMs + extraHeadroomMs);
      entry.effectUntil = Math.max(entry.effectUntil, Date.now() + effectMs);
      deliverExecute(entry, payload);
      armIdle(entry, payload.durationMs + (payload.mode === 'meepo' ? 1400 : 800));
    },

    sun(origin, unit, durationMs) {
      if (closed) return;
      if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return;
      const display = screen.getDisplayNearestPoint({
        x: Math.round(origin.x),
        y: Math.round(origin.y),
      });
      const entry = ensureOverlay(display);
      const bounds = display.bounds;
      const workArea = display.workArea;
      const duration = Number.isFinite(durationMs)
        ? Math.max(600, Math.min(12000, Math.round(durationMs)))
        : 3200;
      const payload: EffectsSunPayload = {
        origin: {
          x: clamp(origin.x - bounds.x, 0, bounds.width),
          y: clamp(origin.y - bounds.y, 0, bounds.height),
        },
        unit: normalizeUnit(unit),
        width: bounds.width,
        height: bounds.height,
        floorY: workArea.y + workArea.height - bounds.y,
        durationMs: duration,
      };
      sunDisplayId = display.id;
      entry.effectUntil = Math.max(entry.effectUntil, Date.now() + duration + 500);
      deliverSun(entry, payload);
      armIdle(entry);
    },

    raiseVisible() {
      if (closed) return;
      for (const entry of overlays.values()) {
        if (entry.shown && !entry.win.isDestroyed() && entry.win.isVisible()) raiseEntry(entry);
      }
    },

    clearSun() {
      if (closed || sunDisplayId === null) return;
      const entry = overlays.get(sunDisplayId);
      sunDisplayId = null;
      if (!entry) return;
      deliverSun(entry, null);
      if (!entry.aimActive && !entry.rainActive && Date.now() >= entry.effectUntil) hideEntry(entry);
      armIdle(entry);
    },

    setNewYearRain(active, origin) {
      if (closed) return;
      if (!active) {
        if (rainDisplayId === null) return;
        const entry = overlays.get(rainDisplayId);
        rainDisplayId = null;
        if (!entry) return;
        entry.rainActive = false;
        deliverRain(entry, false);
        if (!entry.aimActive && Date.now() >= entry.effectUntil) hideEntry(entry);
        armIdle(entry);
        return;
      }
      const point =
        origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)
          ? { x: Math.round(origin.x), y: Math.round(origin.y) }
          : { x: 0, y: 0 };
      const display = origin
        ? screen.getDisplayNearestPoint(point)
        : screen.getPrimaryDisplay();
      if (rainDisplayId !== null && rainDisplayId !== display.id) {
        const previous = overlays.get(rainDisplayId);
        rainDisplayId = null;
        if (previous) {
          previous.rainActive = false;
          deliverRain(previous, false);
          if (!previous.aimActive && Date.now() >= previous.effectUntil) hideEntry(previous);
          armIdle(previous);
        }
      }
      const entry = ensureOverlay(display);
      if (rainDisplayId === display.id && entry.rainActive) return;
      rainDisplayId = display.id;
      entry.rainActive = true;
      disarmIdle(entry);
      deliverRain(entry, true);
    },

    close() {
      if (closed) return;
      closed = true;
      screen.removeListener('display-removed', onDisplayRemoved);
      aimDisplayId = null;
      sunDisplayId = null;
      rainDisplayId = null;
      for (const displayId of [...overlays.keys()]) destroyOverlay(displayId);
      overlays.clear();
    },
  };
}
