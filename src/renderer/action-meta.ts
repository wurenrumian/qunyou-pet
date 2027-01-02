import { ACTION_ROUND_MAX, ACTION_ROUND_MIN, type ActionRounds, type PetAction } from '../shared/types';

export const DANCE_DURATION_MS = 6500;
export const TAP_MS = 400;
export const SPIN_CYCLE_MS = 780;
export const HOP_CYCLE_MS = 900;
export const TOSS_CYCLE_MS = 1400;
export const HANG_CYCLE_MS = 3000;
export const STROLL_CYCLE_MS = 1580;
export const SUN_CYCLE_MS = 3200;
export const HEART_CYCLE_MS = 2000;
export const CYCLE_TAIL_TRIM_MS = 100;
/** Extra slack on `ram` so frame timing jitter never clips the 4th lunge (f0 and f14 are identical rest). */
export const RAM_TAIL_BUFFER_MS = 45;
export const INTRO_RAM_REST_GAP_MS = 20;
export const INTRO_RAM_MIN_GAP_MS = 230;

export type TransientAction = Exclude<PetAction, 'dance'>;
export type OverlayAction = Exclude<
  TransientAction,
  'bounce' | 'hop' | 'heart' | 'sun' | 'spin' | 'spinReverse' | 'shake' | 'tap' | 'tremble'
>;

export interface TransientActionMeta {
  /** Single-round duration in ms (0 for persistent poses like `dead`). */
  readonly cycleMs: number;
  /** Trim ms off the final round to stop on a known good frame before loop wrap (R-05). */
  readonly tailTrimMs?: number;
  /** Raster overlay asset metadata (omitted for procedural SVG/WAAPI actions). */
  readonly overlay?: {
    readonly file: string;
    readonly wide: boolean;
  };
}

/**
 * Single validated table of transient action durations and raster overlay metadata.
 * Non-asset procedural actions intentionally omit `overlay`.
 */
export const TRANSIENT_ACTION_META: Record<TransientAction, TransientActionMeta> = {
  bounce: { cycleMs: 640 },
  hop: { cycleMs: HOP_CYCLE_MS },
  heart: { cycleMs: HEART_CYCLE_MS },
  sun: { cycleMs: SUN_CYCLE_MS },
  shake: { cycleMs: 900 },
  tap: { cycleMs: TAP_MS },
  tremble: { cycleMs: 1100 },
  spin: { cycleMs: 800 },
  spinReverse: { cycleMs: 800 },
  ram: { cycleMs: 300, overlay: { file: 'ram-pig.webp', wide: true } },
  toss: {
    cycleMs: TOSS_CYCLE_MS,
    tailTrimMs: CYCLE_TAIL_TRIM_MS,
    overlay: { file: 'toss-pig.webp', wide: true },
  },
  hang: {
    cycleMs: HANG_CYCLE_MS,
    tailTrimMs: CYCLE_TAIL_TRIM_MS,
    overlay: { file: 'hang-pig.webp', wide: true },
  },
  roll: { cycleMs: 3300, overlay: { file: 'roll-pig.gif', wide: false } },
  dance2: { cycleMs: 2600, overlay: { file: 'dance-pig.webp', wide: true } },
  revive: { cycleMs: 1080, overlay: { file: 'revive-pig.webp', wide: true } },
  fall: { cycleMs: 700, overlay: { file: 'fall-pig.webp', wide: true } },
  wiggle: { cycleMs: 1250, overlay: { file: 'wiggle-pig.webp', wide: true } },
  stroll: {
    cycleMs: STROLL_CYCLE_MS,
    tailTrimMs: CYCLE_TAIL_TRIM_MS,
    overlay: { file: 'stroll-pig.webp', wide: true },
  },
  side: { cycleMs: 510, overlay: { file: 'side-pig.webp', wide: true } },
  dead: { cycleMs: 0, overlay: { file: 'dead-pig.webp', wide: true } },
};

/** Lively self-contained actions picked at random on double-click (never leaves the pig dead). */
export const DOUBLE_CLICK_ACTIONS: readonly PetAction[] = [
  'dance',
  'dance2',
  'hop',
  'heart',
  'shake',
  'tap',
  'tremble',
  'roll',
  'spin',
  'spinReverse',
  'wiggle',
  'stroll',
  'side',
  'revive',
];

export function assetUrl(file: string): string {
  return new URL(`../../assets/${file}`, window.location.href).href;
}

/**
 * Append a per-run token so repeated finite-loop animated WebPs never freeze on a cached last frame (R-11).
 */
export function freshOverlaySrc(src: string, token: string | number): string {
  return `${src}${src.includes('?') ? '&' : '?'}play=${token}`;
}

export function isOverlayAction(action: TransientAction): action is OverlayAction {
  return TRANSIENT_ACTION_META[action].overlay !== undefined;
}

export function overlayActionSrc(action: OverlayAction): string {
  const overlay = TRANSIENT_ACTION_META[action].overlay!;
  return assetUrl(overlay.file);
}

export function isWideOverlayAction(action: OverlayAction): boolean {
  return TRANSIENT_ACTION_META[action].overlay!.wide;
}

export function roundsForAction(actionRounds: ActionRounds, action: string): number {
  const raw = (actionRounds as Record<string, number | undefined>)[action] ?? 1;
  if (!Number.isFinite(raw)) return 1;
  return Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, Math.round(raw)));
}

export function actionDurationMs(
  name: TransientAction,
  actionRounds: ActionRounds,
  roundsOverride?: number,
): number {
  const meta = TRANSIENT_ACTION_META[name];
  if (meta.cycleMs <= 0) return 0;
  const rounds = roundsOverride ?? roundsForAction(actionRounds, name);
  return meta.cycleMs * rounds - (meta.tailTrimMs ?? 0);
}

/** Shared tap/lunge keyframes: full mode animates #sway; docked mode animates the peek clone itself. */
export const TAP_POSES = [
  [0, 0, 0, 0, 1, 1, 'cubic-bezier(0.3, 0, 0.5, 1)'],
  [0.15, -2.2, 2, -1.5, 1.025, 0.972, 'cubic-bezier(0.15, 0.85, 0.3, 1)'],
  [0.35, 10.5, 2.6, 3.2, 1.02, 0.958, 'ease-in'],
  [0.46, 9.8, 3.2, 2.8, 1.032, 0.94, 'cubic-bezier(0.25, 0.6, 0.4, 1)'],
  [0.62, -2.8, -0.8, -1.7, 0.982, 1.015, 'ease-in-out'],
  [0.78, 1.2, 0.5, 0.6, 1.008, 0.995, 'ease-in-out'],
  [0.89, -0.4, 0, -0.2, 0.998, 1.001, 'ease-out'],
  [1, 0, 0, 0, 1, 1, 'linear'],
] as const;

export function buildTapFrames(dir: number, flip: number | null): Keyframe[] {
  const suffix = flip === null ? '' : ` scaleX(${flip})`;
  return TAP_POSES.map(([offset, forward, sink, lean, scaleX, scaleY, easing]) => ({
    offset,
    easing,
    transform: `translate(${(dir * forward).toFixed(2)}px, ${sink.toFixed(2)}px) rotate(${(dir * lean).toFixed(2)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})${suffix}`,
  }));
}
