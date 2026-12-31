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
  'sweat',
  'dizzy',
  'blush',
  'starry',
  'shiny',
  'blue',
  'glitch-noise',
  'glitch-rgb',
] as const;

export type ExpressionId = (typeof EXPRESSION_IDS)[number];

export const EXPRESSION_ENABLED_DEFAULT = true;
export const EXPRESSION_DURATION_MIN_MS = 400;
export const EXPRESSION_DURATION_MAX_MS = 5000;
export const EXPRESSION_DURATION_STEP_MS = 100;
/** Entry value used when the user starts adjusting the duration from "默认". */
export const EXPRESSION_DURATION_DEFAULT_MS = 1500;
export const EXPRESSION_PREVIEW_MS = 1200;
export const EXPRESSION_MACRO_PREFIX = 'expr:';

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

/** Persisted "表情持续时间" override: null = follow each expression's default; numbers are rounded/clamped. */
export function normalizeExpressionDuration(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return clampExpressionDuration(value, EXPRESSION_DURATION_DEFAULT_MS);
}

/** Effective duration for an expression: explicit user override wins, else the supplied fallback. */
export function resolveExpressionDuration(
  override: number | null,
  id: ExpressionId,
  fallbackMs: number = EXPRESSION_META[id].defaultDurationMs,
): number {
  return normalizeExpressionDuration(override ?? fallbackMs) ?? EXPRESSION_META[id].defaultDurationMs;
}

/** Ring macro id for an expression preset (e.g. `expr:happy`). */
export function expressionMacroId(id: ExpressionId): string {
  return `${EXPRESSION_MACRO_PREFIX}${id}`;
}

/** Parse `expr:<ExpressionId>` ring macro ids; returns null for any other string. */
export function expressionIdFromMacroId(value: unknown): ExpressionId | null {
  if (typeof value !== 'string' || !value.startsWith(EXPRESSION_MACRO_PREFIX)) return null;
  const id = value.slice(EXPRESSION_MACRO_PREFIX.length);
  return isExpressionId(id) ? id : null;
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
  /** True when the preset recolors the whole body surface, so skin-colored blink lids must not flash over it. */
  coversBody?: boolean;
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
    coversBody: true,
  },
  gopher: {
    id: 'gopher',
    label: 'Gopher',
    triggerSummary: '空闲发呆时 if err != nil',
    defaultDurationMs: 1800,
    glyph: 'Go',
    replacesEyes: true,
  },
  sweat: {
    id: 'sweat',
    label: '汗颜',
    triggerSummary: '拖入超大文件、等级被降级',
    defaultDurationMs: 1500,
    glyph: '💧',
    replacesEyes: false,
  },
  dizzy: {
    id: 'dizzy',
    label: '晕',
    triggerSummary: '旋转或吊着动作结束后',
    defaultDurationMs: 1600,
    glyph: '@_@',
    replacesEyes: true,
  },
  blush: {
    id: 'blush',
    label: '害羞',
    triggerSummary: '悬停猪身一会儿',
    defaultDurationMs: 1500,
    glyph: '///',
    replacesEyes: false,
  },
  starry: {
    id: 'starry',
    label: '星星眼',
    triggerSummary: '升级、新称号、《恭喜发财》时',
    defaultDurationMs: 1500,
    glyph: '⭐⭐',
    replacesEyes: true,
  },
  shiny: {
    id: 'shiny',
    label: '水灵灵',
    triggerSummary: '空闲发呆时水汪汪盯着你',
    defaultDurationMs: 1600,
    glyph: '✨',
    replacesEyes: true,
  },
  blue: {
    id: 'blue',
    label: '蓝屏',
    triggerSummary: '音乐播放失败、连续投喂被拒',
    defaultDurationMs: 1600,
    glyph: '🔵',
    replacesEyes: false,
    coversBody: true,
  },
  'glitch-noise': {
    id: 'glitch-noise',
    label: '故障·噪点',
    triggerSummary: '空闲发呆时变成灰白噪点猪',
    defaultDurationMs: 1600,
    glyph: '▒',
    replacesEyes: false,
    coversBody: true,
  },
  'glitch-rgb': {
    id: 'glitch-rgb',
    label: '故障·三色',
    triggerSummary: '空闲发呆时变成三色错位猪',
    defaultDurationMs: 1600,
    glyph: '▚',
    replacesEyes: false,
    coversBody: true,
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
  /** Persistent hover-blush derived from dwelling over the pig body. */
  hoverBlush?: boolean;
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
 * 5. Persistent hover-blush applies while auto reactions are enabled.
 * 6. Automatic timed expression applies while auto reactions are enabled.
 * 7. Persistent track-driven ambient expression (e.g. 云原神 smile) applies while enabled.
 */
export function resolveExpression(input: ResolveExpressionInput): ExpressionId | null {
  const { enabled, blockers, hoverDrool, hoverBlush, timed, ambient } = input;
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
  if (hoverBlush && enabled) return 'blush';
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
