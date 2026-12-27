import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  CHARGE_BURST_EDGE_MODES,
  CHARGE_BURST_FOOD_RATIO_MAX,
  FOOD_IDS,
  IPC,
  type ChargeBurstEdgeMode,
  type FoodId,
  type ResolvedChargeBurstMode,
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

export interface EffectsApi {
  /** Subscribe to burst commands; returns an unsubscribe function. */
  onBurst(listener: (payload: EffectsBurstPayload) => void): () => void;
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
function parsePayload(value: unknown): EffectsBurstPayload | null {
  if (typeof value !== 'object' || value === null) return null;
  const { origin, mode, facing, foods, foodRatio, edgeMode, floorY, width, height } =
    value as Record<string, unknown>;
  if (typeof origin !== 'object' || origin === null) return null;
  const point = origin as Record<string, unknown>;
  if (mode !== 'all' && mode !== 'forward' && mode !== 'fountain') return null;
  if (facing !== 'left' && facing !== 'right') return null;
  if (typeof edgeMode !== 'string' || !(CHARGE_BURST_EDGE_MODES as readonly string[]).includes(edgeMode)) {
    return null;
  }
  if (!Array.isArray(foods)) return null;
  const picked = new Set(
    foods.filter((id): id is FoodId => typeof id === 'string' && (FOOD_IDS as readonly string[]).includes(id)),
  );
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
};

contextBridge.exposeInMainWorld('effects', api);
