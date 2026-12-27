import {
  RANDOM_IDLE_ACTIONS,
  RANDOM_IDLE_ACTIONS_DEFAULT,
  RANDOM_IDLE_ENABLED_DEFAULT,
  RANDOM_IDLE_MAX_SEC_DEFAULT,
  RANDOM_IDLE_MIN_SEC_DEFAULT,
  RANDOM_IDLE_SEC_MAX,
  RANDOM_IDLE_SEC_MIN,
  type RandomIdleAction,
} from '../shared/types';

export interface RandomIdleConfig {
  enabled: boolean;
  actions: RandomIdleAction[];
  minSec: number;
  maxSec: number;
}

export const DEFAULT_RANDOM_IDLE_CONFIG: RandomIdleConfig = {
  enabled: RANDOM_IDLE_ENABLED_DEFAULT,
  actions: [...RANDOM_IDLE_ACTIONS_DEFAULT],
  minSec: RANDOM_IDLE_MIN_SEC_DEFAULT,
  maxSec: RANDOM_IDLE_MAX_SEC_DEFAULT,
};

function clampSeconds(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(RANDOM_IDLE_SEC_MAX, Math.max(RANDOM_IDLE_SEC_MIN, Math.round(value)));
}

/** Defensive normalization of the config pushed from main. */
export function normalizeRandomIdleConfig(raw: Partial<RandomIdleConfig>): RandomIdleConfig {
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_RANDOM_IDLE_CONFIG.enabled;
  const picked = new Set(
    Array.isArray(raw.actions)
      ? raw.actions.filter(
          (action): action is RandomIdleAction =>
            typeof action === 'string' && (RANDOM_IDLE_ACTIONS as readonly string[]).includes(action),
        )
      : [],
  );
  const actions = RANDOM_IDLE_ACTIONS.filter((action) => picked.has(action));
  let minSec = clampSeconds(raw.minSec, DEFAULT_RANDOM_IDLE_CONFIG.minSec);
  let maxSec = clampSeconds(raw.maxSec, DEFAULT_RANDOM_IDLE_CONFIG.maxSec);
  if (minSec > maxSec) [minSec, maxSec] = [maxSec, minSec];
  return { enabled, actions, minSec, maxSec };
}

function sameConfig(a: RandomIdleConfig, b: RandomIdleConfig): boolean {
  return (
    a.enabled === b.enabled &&
    a.minSec === b.minSec &&
    a.maxSec === b.maxSec &&
    a.actions.length === b.actions.length &&
    a.actions.every((action, index) => action === b.actions[index])
  );
}

/** Uniform random delay in [minSec, maxSec], in milliseconds. */
export function randomIdleDelayMs(
  config: Pick<RandomIdleConfig, 'minSec' | 'maxSec'>,
  random: () => number = Math.random,
): number {
  const minMs = Math.max(0, config.minSec) * 1000;
  const maxMs = Math.max(0, config.maxSec) * 1000;
  if (maxMs <= minMs) return Math.round(minMs);
  const r = Math.min(0.999999999, Math.max(0, random()));
  return Math.round(minMs + (maxMs - minMs) * r);
}

/** Pick one action from the configured pool; null for an empty pool. */
export function pickRandomIdleAction(
  actions: readonly RandomIdleAction[],
  random: () => number = Math.random,
): RandomIdleAction | null {
  if (actions.length === 0) return null;
  const r = Math.min(0.999999999, Math.max(0, random()));
  return actions[Math.floor(r * actions.length)] ?? null;
}

/**
 * One-shot idle-action timer. `sync()` is idempotent while idle: it keeps an already pending
 * timer, clears it whenever scheduling is no longer allowed, and arms a fresh random interval
 * once the pet returns to a fully idle state. Config changes clear the timer so the new
 * interval/pool takes effect on the next `sync()`.
 */
export class RandomIdleScheduler {
  private timer: number | null = null;
  private config: RandomIdleConfig = normalizeRandomIdleConfig(DEFAULT_RANDOM_IDLE_CONFIG);

  constructor(
    private readonly canSchedule: () => boolean,
    private readonly runAction: (action: RandomIdleAction) => void,
    private readonly random: () => number = Math.random,
  ) {}

  getConfig(): RandomIdleConfig {
    return {
      enabled: this.config.enabled,
      actions: [...this.config.actions],
      minSec: this.config.minSec,
      maxSec: this.config.maxSec,
    };
  }

  setConfig(next: Partial<RandomIdleConfig>): void {
    const normalized = normalizeRandomIdleConfig(next);
    if (sameConfig(this.config, normalized)) return;
    this.config = normalized;
    this.clear();
  }

  isScheduled(): boolean {
    return this.timer !== null;
  }

  sync(): void {
    if (!this.canRun()) {
      this.clear();
      return;
    }
    if (this.timer !== null) return;
    const delay = randomIdleDelayMs(this.config, this.random);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.fire();
    }, delay);
  }

  clear(): void {
    if (this.timer === null) return;
    window.clearTimeout(this.timer);
    this.timer = null;
  }

  dispose(): void {
    this.clear();
  }

  private canRun(): boolean {
    return this.config.enabled && this.config.actions.length > 0 && this.canSchedule();
  }

  private fire(): void {
    if (!this.canRun()) {
      this.sync();
      return;
    }
    const action = pickRandomIdleAction(this.config.actions, this.random);
    if (!action) {
      this.sync();
      return;
    }
    this.runAction(action);
    this.sync();
  }
}
