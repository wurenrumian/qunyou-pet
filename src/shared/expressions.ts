/**
 * Facial expression presets and pure visibility resolution.
 *
 * Shared between main (validation/state), panel (settings preview cards), and renderer
 * (ExpressionController). Zero DOM or Electron dependencies.
 */

export const EXPRESSION_IDS = [
  'happy',
  'angry',
  'surprised',
  'cry',
  'tearful',
  'drool',
  'curious',
  'whiskers',
  'pixel',
  'gopher',
] as const;

export type ExpressionId = (typeof EXPRESSION_IDS)[number];

export const EXPRESSION_ENABLED_DEFAULT = true;
export const EXPRESSION_DURATION_MIN_MS = 400;
export const EXPRESSION_DURATION_MAX_MS = 5000;
export const EXPRESSION_PREVIEW_MS = 1200;

export function isExpressionId(value: unknown): value is ExpressionId {
  return typeof value === 'string' && (EXPRESSION_IDS as readonly string[]).includes(value);
}

export function normalizeExpressionEnabled(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function clampExpressionDuration(ms: unknown, fallback: number): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return fallback;
  return Math.min(
    EXPRESSION_DURATION_MAX_MS,
    Math.max(EXPRESSION_DURATION_MIN_MS, Math.round(ms)),
  );
}

export interface ExpressionMeta {
  id: ExpressionId;
  label: string;
  /** Short cue shown on settings preview cards; single source of truth for UI copy. */
  triggerSummary: string;
  defaultDurationMs: number;
  /** Subtle text badge for the settings card. */
  glyph: string;
  /** True when the preset replaces the normal eye shapes and should pause idle blinking. */
  replacesEyes: boolean;
}

export const EXPRESSION_META: Record<ExpressionId, ExpressionMeta> = {
  happy: {
    id: 'happy',
    label: '开心',
    triggerSummary: '吃完投喂、升级时',
    defaultDurationMs: 1400,
    glyph: '^ ^',
    replacesEyes: true,
  },
  angry: {
    id: 'angry',
    label: '生气',
    triggerSummary: '2 秒内连戳 3 下',
    defaultDurationMs: 1300,
    glyph: '💢',
    replacesEyes: false,
  },
  surprised: {
    id: 'surprised',
    label: '惊讶',
    triggerSummary: '刚睡醒、被拎起时',
    defaultDurationMs: 900,
    glyph: 'O_O',
    replacesEyes: true,
  },
  cry: {
    id: 'cry',
    label: '流泪',
    triggerSummary: '2 秒内连戳 5 下',
    defaultDurationMs: 1900,
    glyph: 'T_T',
    replacesEyes: true,
  },
  tearful: {
    id: 'tearful',
    label: '委屈',
    triggerSummary: '拖入啃不动的内容',
    defaultDurationMs: 1600,
    glyph: '._.',
    replacesEyes: false,
  },
  drool: {
    id: 'drool',
    label: '流口水',
    triggerSummary: '拖食物靠近嘴边时',
    defaultDurationMs: 1400,
    glyph: '~',
    replacesEyes: false,
  },
  curious: {
    id: 'curious',
    label: '好奇',
    triggerSummary: '空闲发呆时偶发',
    defaultDurationMs: 1500,
    glyph: '❓',
    replacesEyes: false,
  },
  whiskers: {
    id: 'whiskers',
    label: '猪咪',
    triggerSummary: '空闲发呆时冒出猫胡须',
    defaultDurationMs: 1600,
    glyph: '〃',
    replacesEyes: false,
  },
  pixel: {
    id: 'pixel',
    label: '像素',
    triggerSummary: '空闲发呆时变成像素猪',
    defaultDurationMs: 1500,
    glyph: '▦',
    replacesEyes: false,
  },
  gopher: {
    id: 'gopher',
    label: 'Gopher',
    triggerSummary: '空闲发呆时 if err != nil',
    defaultDurationMs: 1800,
    glyph: 'Go',
    replacesEyes: true,
  },
};

export type ExpressionSource = 'auto' | 'combo' | 'preview';

export const EXPRESSION_SOURCE_PRIORITY: Record<ExpressionSource, number> = {
  auto: 1,
  combo: 2,
  preview: 3,
};

export interface ExpressionBlockers {
  sleeping: boolean;
  laserCharging: boolean;
  heartEyes: boolean;
  rasterOverlay: boolean;
  /** Track intro bare-look window (33 Max Verstappen opening rams hide expressions). */
  introBare: boolean;
}

export interface TimedExpressionState {
  id: ExpressionId;
  source: ExpressionSource;
}

export interface ResolveExpressionInput {
  enabled: boolean;
  blockers: ExpressionBlockers;
  hoverDrool: boolean;
  timed: TimedExpressionState | null;
  /** Persistent track-driven expression (e.g. 云原神 smile) while music plays. */
  ambient?: ExpressionId | null;
}

/**
 * Pure derivation of the currently visible expression:
 * 1. Visual conflict states (sleeping / laser charging / heart-eyes / raster overlay) always win.
 * 2. Explicit settings preview bypasses the auto-reaction switch.
 * 3. Explicit combo expression bypasses the auto-reaction switch.
 * 4. Persistent drag-hover drool applies while auto reactions are enabled.
 * 5. Automatic timed expression applies while auto reactions are enabled.
 * 6. Persistent track-driven ambient expression (e.g. 云原神 smile) applies while enabled.
 */
export function resolveExpression(input: ResolveExpressionInput): ExpressionId | null {
  const { enabled, blockers, hoverDrool, timed, ambient } = input;
  if (
    blockers.sleeping ||
    blockers.laserCharging ||
    blockers.heartEyes ||
    blockers.rasterOverlay ||
    blockers.introBare
  ) {
    return null;
  }
  if (timed?.source === 'preview') return timed.id;
  if (timed?.source === 'combo') return timed.id;
  if (hoverDrool && enabled) return 'drool';
  if (timed && enabled) return timed.id;
  if (ambient && enabled) return ambient;
  return null;
}

/**
 * Pick a random expression uniformly, excluding `current` when provided so back-to-back
 * clicks always show a fresh facial expression.
 */
export function pickRandomExpression(
  current?: ExpressionId | null,
  rng: () => number = Math.random,
): ExpressionId {
  const exclude = current && isExpressionId(current) ? current : null;
  const pool = exclude ? EXPRESSION_IDS.filter((id) => id !== exclude) : EXPRESSION_IDS;
  const raw = rng();
  const unit = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
  const index = Math.floor(unit * pool.length);
  return pool[index] ?? EXPRESSION_IDS[0];
}
