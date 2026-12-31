import { EXPRESSION_META, type ExpressionId, type ExpressionSource } from '../shared/expressions';
import type { PetEventBus } from './pet-events';

/** Narrow controller interface so reactions remain testable without DOM. */
export interface ExpressionSink {
  readonly active: ExpressionId | null;
  isEnabled(): boolean;
  show(
    id: ExpressionId,
    options?: { durationMs?: number; source?: ExpressionSource },
  ): boolean;
}

export interface ClickBurstVerdict {
  /** True on burst clicks 3–5: suppress random double-click raster actions so expressions stay visible. */
  protect: boolean;
  expression?: 'angry' | 'cry';
  durationMs?: number;
}

export interface ExpressionReactionsOptions {
  now?: () => number;
  random?: () => number;
  idleChance?: number;
}

export interface ExpressionReactions {
  /** Record one genuine click and return whether burst protection applies. */
  recordClick(now?: number): ClickBurstVerdict;
  /** Reset burst window & cooldown timers (e.g. on hide or tests). */
  reset(): void;
  dispose(): void;
}

export const CLICK_BURST_WINDOW_MS = 2000;
export const CLICK_CRY_COOLDOWN_MS = 2500;
export const FEED_HAPPY_COOLDOWN_MS = 600;
export const REJECT_TEARFUL_COOLDOWN_MS = 800;
export const REJECT_BURST_WINDOW_MS = 10_000;
export const REJECT_BLUE_THRESHOLD = 3;
export const HOVER_LEAVE_TEARFUL_COOLDOWN_MS = 800;
export const WAKE_SURPRISED_COOLDOWN_MS = 800;
export const IDLE_CURIOUS_COOLDOWN_MS = 15_000;
export const IDLE_CURIOUS_CHANCE_DEFAULT = 0.18;
/** Idle-fidget expressions picked at random when the idle roll succeeds. */
const IDLE_EXPRESSION_CHOICES: readonly ExpressionId[] = [
  'curious',
  'whiskers',
  'shiny',
  'pixel',
  'gopher',
  'glitch-noise',
  'glitch-rgb',
];

/**
 * Declarative automatic expression reactions bound to `PetEventBus`.
 * Persistent `drool` on drag-hover is derived directly in `ExpressionController`, not here.
 */
export function createExpressionReactions(
  events: PetEventBus,
  sink: ExpressionSink,
  options: ExpressionReactionsOptions = {},
): ExpressionReactions {
  const now = options.now ?? (() => performance.now());
  const random = options.random ?? Math.random;
  const idleChance = options.idleChance ?? IDLE_CURIOUS_CHANCE_DEFAULT;

  let clickTimes: number[] = [];
  let rejectTimes: number[] = [];
  let cryCooldownUntil = Number.NEGATIVE_INFINITY;
  let lastFeedAt = Number.NEGATIVE_INFINITY;
  let lastRejectAt = Number.NEGATIVE_INFINITY;
  let lastHoverLeaveAt = Number.NEGATIVE_INFINITY;
  let lastWakeAt = Number.NEGATIVE_INFINITY;
  let lastIdleAt = Number.NEGATIVE_INFINITY;

  const unsubs: Array<() => void> = [];

  unsubs.push(
    events.on('feedComplete', () => {
      const ts = now();
      if (ts - lastFeedAt < FEED_HAPPY_COOLDOWN_MS) return;
      if (sink.show('happy', { source: 'auto', durationMs: 1400 })) {
        lastFeedAt = ts;
      }
    }),
  );

  unsubs.push(
    events.on('levelUp', () => {
      sink.show('starry', { source: 'auto', durationMs: 1600 });
    }),
  );

  unsubs.push(
    events.on('feedRejected', ({ reason }) => {
      const ts = now();
      rejectTimes = rejectTimes.filter((t) => ts - t <= REJECT_BURST_WINDOW_MS);
      rejectTimes.push(ts);
      if (rejectTimes.length >= REJECT_BLUE_THRESHOLD) {
        rejectTimes = [];
        if (sink.show('blue', { source: 'auto', durationMs: 1600 })) {
          lastRejectAt = ts;
        }
        return;
      }
      if (ts - lastRejectAt < REJECT_TEARFUL_COOLDOWN_MS) return;
      const id: ExpressionId = reason === 'too-large' ? 'sweat' : 'tearful';
      if (sink.show(id, { source: 'auto', durationMs: 1600 })) {
        lastRejectAt = ts;
      }
    }),
  );

  unsubs.push(
    events.on('dragHoverLeave', () => {
      const ts = now();
      if (ts - lastHoverLeaveAt < HOVER_LEAVE_TEARFUL_COOLDOWN_MS) return;
      if (sink.show('tearful', { source: 'auto', durationMs: 1600 })) {
        lastHoverLeaveAt = ts;
      }
    }),
  );

  unsubs.push(
    events.on('wake', () => {
      const ts = now();
      if (ts - lastWakeAt < WAKE_SURPRISED_COOLDOWN_MS) return;
      if (sink.show('surprised', { source: 'auto', durationMs: 900 })) {
        lastWakeAt = ts;
      }
    }),
  );

  unsubs.push(
    events.on('petDragStart', () => {
      if (sink.active === 'surprised') return;
      sink.show('surprised', { source: 'auto', durationMs: 700 });
    }),
  );

  unsubs.push(
    events.on('idleTick', () => {
      if (!sink.isEnabled() || sink.active !== null) return;
      const ts = now();
      if (ts - lastIdleAt < IDLE_CURIOUS_COOLDOWN_MS) return;
      if (random() >= idleChance) return;
      const pick =
        IDLE_EXPRESSION_CHOICES[Math.floor(random() * IDLE_EXPRESSION_CHOICES.length)] ?? 'curious';
      if (sink.show(pick, { source: 'auto', durationMs: EXPRESSION_META[pick].defaultDurationMs })) {
        lastIdleAt = ts;
      }
    }),
  );

  function recordClick(timestamp = now()): ClickBurstVerdict {
    if (!sink.isEnabled()) {
      clickTimes = [];
      return { protect: false };
    }
    if (timestamp < cryCooldownUntil) {
      clickTimes = [];
      return { protect: false };
    }
    clickTimes = clickTimes.filter((t) => timestamp - t <= CLICK_BURST_WINDOW_MS);
    clickTimes.push(timestamp);
    const count = clickTimes.length;
    if (count <= 2) return { protect: false };
    if (count === 3) {
      return { protect: true, expression: 'angry', durationMs: 1300 };
    }
    if (count === 4) {
      // Keep the 3rd-click angry face visible without refreshing or falling into double-click overlays.
      return { protect: true };
    }
    clickTimes = [];
    cryCooldownUntil = timestamp + CLICK_CRY_COOLDOWN_MS;
    return { protect: true, expression: 'cry', durationMs: 1900 };
  }

  function reset(): void {
    clickTimes = [];
    rejectTimes = [];
    cryCooldownUntil = Number.NEGATIVE_INFINITY;
    lastFeedAt = Number.NEGATIVE_INFINITY;
    lastRejectAt = Number.NEGATIVE_INFINITY;
    lastHoverLeaveAt = Number.NEGATIVE_INFINITY;
    lastWakeAt = Number.NEGATIVE_INFINITY;
    lastIdleAt = Number.NEGATIVE_INFINITY;
  }

  function dispose(): void {
    for (const unsub of unsubs) unsub();
    unsubs.length = 0;
    reset();
  }

  return { recordClick, reset, dispose };
}
