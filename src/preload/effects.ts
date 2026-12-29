import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  CHARGE_BURST_FOOD_RATIO_MAX,
  FOOD_IDS,
  IPC,
  isChargeBurstEdgeMode,
  isFoodId,
  isLongPressEffectMode,
  isResolvedChargeBurstMode,
  isResolvedLongPressMode,
  type ChargeBurstEdgeMode,
  type FoodId,
  type LongPressEffectMode,
  type ResolvedChargeBurstMode,
  type ResolvedLongPressMode,
  type WalkDirection,
} from '../shared/types';

/** One burst command sent from main to a display's particle overlay, in overlay CSS px. */
export interface EffectsBurstPayload {
  /** Burst origin (pet body center) relative to the overlay content. */
  origin: { x: number; y: number };
  mode: ResolvedChargeBurstMode;
  facing: WalkDirection;
  /** Food types mixed into this burst. */
  foods: FoodId[];
  /** Mixed-in food share relative to the piglet count, 0..100%. */
  foodRatio: number;
  /** `fall` lets particles leave the frame, `bounce` bounces inside it. */
  edgeMode: ChargeBurstEdgeMode;
  /** Work-area bottom relative to the overlay top; piglets bounce here. */
  floorY: number;
  /** Overlay content size in CSS px. */
  width: number;
  height: number;
}

/** Long-press aim preview sent to a display's overlay; `null` clears the arrow. */
export interface EffectsAimPayload {
  mode: ResolvedLongPressMode;
  charge: number;
  facing: WalkDirection;
  /** Pet body centre in overlay CSS px. */
  origin: { x: number; y: number };
  /** Resolved aim point in overlay CSS px. */
  target: { x: number; y: number };
  /** Current pet scale factor (1 at 100%) for eye/body offsets. */
  unit: number;
  width: number;
  height: number;
  /** Optional count hint for aim reticle indicators (e.g. meepo clone dots). */
  count?: number;
}

/** Long-press release effect executed in the overlay, in overlay CSS px. */
export interface EffectsExecutePayload {
  mode: LongPressEffectMode;
  charge: number;
  facing: WalkDirection;
  origin: { x: number; y: number };
  target: { x: number; y: number };
  unit: number;
  floorY: number;
  width: number;
  height: number;
  /** Tuned effect duration: sonic/laser/railgun life, ram crack stay, sticker hold, fire/squeal/railgun total, herd total. */
  durationMs: number;
  /** Sonic bounce cap; 0 for modes that do not bounce. */
  maxBounces: number;
  /** Herd pig count; 0 for other modes. */
  count: number;
  /** Optional meepo Gopher-face toggle (white eyes + buck teeth); defaults to true when omitted. */
  gopher?: boolean;
}

export interface EffectsSunPayload {
  /** Pet body centre in overlay CSS px (warm glow centre). */
  origin: { x: number; y: number };
  unit: number;
  width: number;
  height: number;
  /** Work-area bottom relative to the overlay top; the gratitude crowd stands here. */
  floorY: number;
  durationMs: number;
}

export interface EffectsApi {
  /** Subscribe to burst commands; returns an unsubscribe function. */
  onBurst(listener: (payload: EffectsBurstPayload) => void): () => void;
  /** Subscribe to long-press aim previews (`null` clears the arrow). */
  onAim(listener: (payload: EffectsAimPayload | null) => void): () => void;
  /** Subscribe to long-press release effects. */
  onExecute(listener: (payload: EffectsExecutePayload) => void): () => void;
  /** Subscribe to the golden-sun action overlay (`null` clears it). */
  onSun(listener: (payload: EffectsSunPayload | null) => void): () => void;
  /** Subscribe to explicit cancellation of an active meepo gang overlay. */
  onClearMeepo(listener: () => void): () => void;
  /** Subscribe to the festive red-envelope & gold-ingot rain toggle for 《恭喜发财》. */
  onNewYearRain(listener: (active: boolean) => void): () => void;
}

declare global {
  interface Window {
    effects: EffectsApi;
  }
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Runtime shape check so malformed IPC payloads never reach the renderer physics loop. */
function finitePoint(value: unknown): { x: number; y: number } | null {
  if (typeof value !== 'object' || value === null) return null;
  const point = value as Record<string, unknown>;
  return finite(point.x) && finite(point.y) ? { x: point.x, y: point.y } : null;
}

function parseViewport(value: Record<string, unknown>): { width: number; height: number } | null {
  const { width, height } = value;
  if (!finite(width) || !finite(height) || width <= 0 || height <= 0) return null;
  return { width, height };
}

function parseAimPayload(value: unknown): EffectsAimPayload | null {
  if (value === null) return null;
  if (typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (
    !isResolvedLongPressMode(raw.mode) ||
    !finite(raw.charge) ||
    (raw.facing !== 'left' && raw.facing !== 'right') ||
    !finite(raw.unit) ||
    raw.unit <= 0
  ) {
    return null;
  }
  const origin = finitePoint(raw.origin);
  const target = finitePoint(raw.target);
  const viewport = parseViewport(raw);
  if (!origin || !target || !viewport) return null;
  const count =
    typeof raw.count === 'number' && Number.isFinite(raw.count) && raw.count >= 0
      ? Math.round(raw.count)
      : undefined;
  return {
    mode: raw.mode,
    charge: Math.min(1, Math.max(0, raw.charge)),
    facing: raw.facing,
    origin,
    target,
    unit: raw.unit,
    width: viewport.width,
    height: viewport.height,
    ...(count !== undefined ? { count } : {}),
  };
}

function parseExecutePayload(value: unknown): EffectsExecutePayload | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (
    !isLongPressEffectMode(raw.mode) ||
    !finite(raw.charge) ||
    (raw.facing !== 'left' && raw.facing !== 'right') ||
    !finite(raw.unit) ||
    raw.unit <= 0 ||
    !finite(raw.floorY) ||
    !finite(raw.durationMs) ||
    raw.durationMs < 100 ||
    !finite(raw.maxBounces) ||
    raw.maxBounces < 0 ||
    !finite(raw.count) ||
    raw.count < 0
  ) {
    return null;
  }
  const origin = finitePoint(raw.origin);
  const target = finitePoint(raw.target);
  const viewport = parseViewport(raw);
  if (!origin || !target || !viewport) return null;
  return {
    mode: raw.mode,
    charge: Math.min(1, Math.max(0, raw.charge)),
    facing: raw.facing,
    origin,
    target,
    unit: raw.unit,
    floorY: raw.floorY,
    width: viewport.width,
    height: viewport.height,
    durationMs: raw.durationMs,
    maxBounces: Math.round(raw.maxBounces),
    count: Math.round(raw.count),
    ...(typeof raw.gopher === 'boolean' ? { gopher: raw.gopher } : {}),
  };
}

function parseSunPayload(value: unknown): EffectsSunPayload | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (
    !finite(raw.unit) ||
    raw.unit <= 0 ||
    !finite(raw.floorY) ||
    !finite(raw.durationMs) ||
    raw.durationMs < 300
  ) {
    return null;
  }
  const origin = finitePoint(raw.origin);
  const viewport = parseViewport(raw);
  if (!origin || !viewport) return null;
  return {
    origin,
    unit: raw.unit,
    width: viewport.width,
    height: viewport.height,
    floorY: raw.floorY,
    durationMs: raw.durationMs,
  };
}

function parsePayload(value: unknown): EffectsBurstPayload | null {
  if (typeof value !== 'object' || value === null) return null;
  const { origin, mode, facing, foods, foodRatio, edgeMode, floorY, width, height } =
    value as Record<string, unknown>;
  if (typeof origin !== 'object' || origin === null) return null;
  const point = origin as Record<string, unknown>;
  if (!isResolvedChargeBurstMode(mode)) return null;
  if (facing !== 'left' && facing !== 'right') return null;
  if (!isChargeBurstEdgeMode(edgeMode)) return null;
  if (!Array.isArray(foods)) return null;
  const picked = new Set(foods.filter(isFoodId));
  if (
    typeof foodRatio !== 'number' ||
    !Number.isInteger(foodRatio) ||
    foodRatio < 0 ||
    foodRatio > CHARGE_BURST_FOOD_RATIO_MAX
  ) {
    return null;
  }
  if (!finite(point.x) || !finite(point.y) || !finite(floorY)) return null;
  if (!finite(width) || !finite(height) || width <= 0 || height <= 0) return null;
  return {
    origin: { x: point.x, y: point.y },
    mode,
    facing,
    foods: FOOD_IDS.filter((food) => picked.has(food)),
    foodRatio,
    edgeMode: edgeMode as ChargeBurstEdgeMode,
    floorY,
    width,
    height,
  };
}

const api: EffectsApi = {
  onBurst(listener) {
    const wrapped = (_event: IpcRendererEvent, raw: unknown) => {
      const payload = parsePayload(raw);
      if (payload) listener(payload);
    };
    ipcRenderer.on(IPC.effectsBurst, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC.effectsBurst, wrapped);
    };
  },
  onAim(listener) {
    const wrapped = (_event: IpcRendererEvent, raw: unknown) => {
      // `null` is the explicit clear signal; malformed payloads are dropped instead.
      if (raw === null) {
        listener(null);
        return;
      }
      const payload = parseAimPayload(raw);
      if (payload) listener(payload);
    };
    ipcRenderer.on(IPC.effectsAim, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC.effectsAim, wrapped);
    };
  },
  onExecute(listener) {
    const wrapped = (_event: IpcRendererEvent, raw: unknown) => {
      const payload = parseExecutePayload(raw);
      if (payload) listener(payload);
    };
    ipcRenderer.on(IPC.effectsExecute, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC.effectsExecute, wrapped);
    };
  },
  onSun(listener) {
    const wrapped = (_event: IpcRendererEvent, raw: unknown) => {
      if (raw === null) {
        listener(null);
        return;
      }
      const payload = parseSunPayload(raw);
      if (payload) listener(payload);
    };
    ipcRenderer.on(IPC.effectsSun, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC.effectsSun, wrapped);
    };
  },
  onClearMeepo(listener) {
    const wrapped = () => listener();
    ipcRenderer.on(IPC.effectsClearMeepo, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC.effectsClearMeepo, wrapped);
    };
  },
  onNewYearRain(listener) {
    const wrapped = (_event: IpcRendererEvent, raw: unknown) => {
      if (typeof raw !== 'boolean') return;
      listener(raw);
    };
    ipcRenderer.on(IPC.effectsNewYearRain, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC.effectsNewYearRain, wrapped);
    };
  },
};

contextBridge.exposeInMainWorld('effects', api);
