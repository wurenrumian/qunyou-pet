/**
 * Pure progression logic shared by main, renderer and the settings panel:
 * growth XP -> level -> default title, custom-title validation, and the XP
 * earning rules (per-source cooldown + daily cap that resets at local midnight).
 *
 * Level table (owner-selected):
 *   1-4 小猪仔 / 5-9 小猪历 / 10-19 实习猪 / 20-34 打工猪 / 35-49 老猪历 /
 *   50-64 退休猪 / 65-79 猪管家 / 80-94 圈主 / 95+ 猪神
 *
 * XP curve (monotonic, reachable): reaching level L from level 1 costs
 *   xpForLevel(L) = (L - 1) * (L + 8)
 * which is the sum of xpToNextLevel(k) = 10 + 2 * (k - 1) for k = 1..L-1
 * (Lv.1->2: 10, Lv.2->3: 12, ..., Lv.94->95: 196; Lv.95 at 9682 XP total).
 */

export const XP_DAILY_CAP = 100;
export const XP_MAX = 1_000_000;
export const LEVEL_MOD_MIN_LEVEL = 1;
export const LEVEL_MOD_MAX_LEVEL = 999;
export const LEVEL_MOD_MAX_XP = 999_999;

export interface TitleTier {
  /** First level of this tier (inclusive). */
  minLevel: number;
  /** Last level of this tier (inclusive); null for the open-ended top tier. */
  maxLevel: number | null;
  title: string;
}

export const TITLE_TIERS: readonly TitleTier[] = [
  { minLevel: 1, maxLevel: 4, title: '小猪仔' },
  { minLevel: 5, maxLevel: 9, title: '小猪历' },
  { minLevel: 10, maxLevel: 19, title: '实习猪' },
  { minLevel: 20, maxLevel: 34, title: '打工猪' },
  { minLevel: 35, maxLevel: 49, title: '老猪历' },
  { minLevel: 50, maxLevel: 64, title: '退休猪' },
  { minLevel: 65, maxLevel: 79, title: '猪管家' },
  { minLevel: 80, maxLevel: 94, title: '圈主' },
  { minLevel: 95, maxLevel: null, title: '猪神' },
];

export const TITLE_MAX_LENGTH = 12;

/** Normalize a persisted/raw XP value: finite -> non-negative integer, else 0. */
export function normalizePetXp(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(XP_MAX, Math.max(0, Math.floor(value)));
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

/** XP needed to advance from `level` to `level + 1` (linear growth). */
export function xpToNextLevel(level: number): number {
  const l = clampLevel(level);
  return 10 + 2 * (l - 1);
}

/** Total XP required to reach `level` from 0 (level 1 starts at 0 XP). */
export function xpForLevel(level: number): number {
  const l = clampLevel(level);
  return (l - 1) * (l + 8);
}

/** Clamp a manual XP input to the supported modifier bounds (0..999999). */
export function clampLevelModifierXp(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(LEVEL_MOD_MAX_XP, Math.max(0, Math.floor(value)));
}

/** Convert a target level (clamped to 1..999) into its bounded XP (clamped to 0..999999). */
export function xpForModifierLevel(level: unknown): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) return 0;
  const clamped = Math.min(LEVEL_MOD_MAX_LEVEL, Math.max(LEVEL_MOD_MIN_LEVEL, Math.floor(level)));
  return Math.min(LEVEL_MOD_MAX_XP, xpForLevel(clamped));
}

/** Largest level whose cumulative requirement fits in `xp`. */
export function levelForXp(xp: number): number {
  const safe = normalizePetXp(xp);
  // Solve (L - 1)(L + 8) <= xp  ->  L <= (-7 + sqrt(81 + 4 * xp)) / 2.
  let level = Math.floor((Math.sqrt(81 + 4 * safe) - 7) / 2);
  if (!Number.isFinite(level) || level < 1) level = 1;
  while (xpForLevel(level + 1) <= safe) level += 1;
  while (level > 1 && xpForLevel(level) > safe) level -= 1;
  return level;
}

export function tierIndexForLevel(level: number): number {
  const l = clampLevel(level);
  const index = TITLE_TIERS.findIndex(
    (tier) => l >= tier.minLevel && (tier.maxLevel === null || l <= tier.maxLevel),
  );
  return index < 0 ? TITLE_TIERS.length - 1 : index;
}

export function defaultTitleForLevel(level: number): string {
  return TITLE_TIERS[tierIndexForLevel(level)].title;
}

export type CustomTitleError = 'empty' | 'invalid' | 'control' | 'too-long';
export type CustomTitleResult =
  | { ok: true; value: string }
  | { ok: false; reason: CustomTitleError };

// Control, format (zero-width/BOM), lone surrogates and line/paragraph separators.
const DISALLOWED_TITLE_CHARS = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;

/**
 * Validate a user-entered title: trim, reject blank/control/format chars,
 * cap at 12 Unicode characters (code points, so an emoji counts as 1).
 */
export function validateCustomTitle(raw: unknown): CustomTitleResult {
  if (typeof raw !== 'string') return { ok: false, reason: 'invalid' };
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  if (DISALLOWED_TITLE_CHARS.test(trimmed)) return { ok: false, reason: 'control' };
  if (Array.from(trimmed).length > TITLE_MAX_LENGTH) return { ok: false, reason: 'too-long' };
  return { ok: true, value: trimmed };
}

/** Persisted custom title: valid trimmed text, or '' (use the default tier title). */
export function normalizeCustomTitle(raw: unknown): string {
  const result = validateCustomTitle(raw);
  return result.ok ? result.value : '';
}

export interface ProgressionInfo {
  xp: number;
  level: number;
  defaultTitle: string;
  title: string;
  customTitle: string;
  isCustom: boolean;
  tierIndex: number;
  tier: TitleTier;
  levelStartXp: number;
  nextLevel: number;
  levelSpan: number;
  xpIntoLevel: number;
  xpToNext: number;
  /** 0..1 progress inside the current level. */
  progress: number;
  nextLevelTitle: string;
  /** Next tier above the current level, or null when already at the top tier. */
  nextTier: { level: number; title: string } | null;
}

/** Derive every display value used by the tooltip and the settings panel. */
export function progressionFor(xp: unknown, customTitle?: unknown): ProgressionInfo {
  const safeXp = normalizePetXp(xp);
  const level = levelForXp(safeXp);
  const tierIndex = tierIndexForLevel(level);
  const tier = TITLE_TIERS[tierIndex];
  const defaultTitle = tier.title;
  const cleanCustom = normalizeCustomTitle(customTitle);
  const levelStartXp = xpForLevel(level);
  const levelSpan = xpToNextLevel(level);
  // At the XP ceiling the bar stays full and the remaining bar reads 0 instead of wrapping.
  const capped = safeXp >= XP_MAX;
  const xpIntoLevel = capped
    ? levelSpan
    : Math.max(0, Math.min(levelSpan, safeXp - levelStartXp));
  const progress = capped ? 1 : Math.min(1, Math.max(0, xpIntoLevel / levelSpan));
  const nextTierDef = TITLE_TIERS.slice(tierIndex + 1).find((entry) => entry.minLevel > level);
  return {
    xp: safeXp,
    level,
    defaultTitle,
    title: cleanCustom || defaultTitle,
    customTitle: cleanCustom,
    isCustom: cleanCustom !== '',
    tierIndex,
    tier,
    levelStartXp,
    nextLevel: level + 1,
    levelSpan,
    xpIntoLevel,
    xpToNext: Math.max(0, levelSpan - xpIntoLevel),
    progress,
    nextLevelTitle: defaultTitleForLevel(level + 1),
    nextTier: nextTierDef ? { level: nextTierDef.minLevel, title: nextTierDef.title } : null,
  };
}

/* ---------- XP earning rules ---------- */

export const XP_SOURCES = ['click', 'feed', 'action', 'longPress'] as const;
export type XpSource = (typeof XP_SOURCES)[number];

export interface XpRule {
  gain: number;
  cooldownMs: number;
}

/** Per-interaction XP reward and the single-source cooldown that blocks repeats. */
export const XP_RULES: Record<XpSource, XpRule> = {
  click: { gain: 2, cooldownMs: 3000 },
  action: { gain: 3, cooldownMs: 5000 },
  longPress: { gain: 6, cooldownMs: 12000 },
  feed: { gain: 8, cooldownMs: 10000 },
};

export function isXpSource(value: unknown): value is XpSource {
  return typeof value === 'string' && (XP_SOURCES as readonly string[]).includes(value);
}

export type XpCooldowns = Partial<Record<XpSource, number>>;

/** Local calendar date key (YYYY-MM-DD); the daily cap resets when this changes. */
export function localDateKey(now: number | Date = Date.now()): string {
  const date = now instanceof Date ? now : new Date(now);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeXpDailyDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return value;
}

export function normalizeXpDailyGain(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) return null;
  if (value < 0 || value > XP_DAILY_CAP) return null;
  return value;
}

/** Keep only plausible epoch-ms cooldown stamps; far-future garbage is dropped. */
export function normalizeXpCooldowns(raw: unknown, now: number = Date.now()): XpCooldowns | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const cooldowns: XpCooldowns = {};
  let found = false;
  for (const key of XP_SOURCES) {
    const value = source[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) continue;
    if (value <= 0 || value > now + XP_RULES[key].cooldownMs) continue;
    cooldowns[key] = value;
    found = true;
  }
  return found ? cooldowns : null;
}

/** XP already earned today for display; stale dates/invalid totals read as 0. */
export function xpGainedToday(
  dailyDate: unknown,
  dailyGain: unknown,
  now: number = Date.now(),
): number {
  if (normalizeXpDailyDate(dailyDate) !== localDateKey(now)) return 0;
  return normalizeXpDailyGain(dailyGain) ?? 0;
}

export interface XpAwardInput {
  xp: unknown;
  dailyDate?: unknown;
  dailyGain?: unknown;
  cooldowns?: unknown;
}

export type XpAwardReason = 'ok' | 'cooldown' | 'daily-cap' | 'max-xp';

export interface XpAwardResult {
  xp: number;
  dailyDate: string;
  dailyGain: number;
  cooldowns: XpCooldowns;
  awarded: boolean;
  gain: number;
  reason: XpAwardReason;
  xpBefore: number;
  xpAfter: number;
  levelBefore: number;
  levelAfter: number;
  leveledUp: boolean;
  remainingToday: number;
}

/**
 * Award XP for one interaction: enforces the per-source cooldown, the daily cap
 * (resetting the daily counter when the local date rolls over) and the XP ceiling.
 * Pure and deterministic for a given `now`.
 */
export function applyXpAward(
  input: XpAwardInput,
  source: XpSource,
  now: number = Date.now(),
): XpAwardResult {
  const xpBefore = normalizePetXp(input.xp);
  const dailyDate = localDateKey(now);
  let dailyGain = xpGainedToday(input.dailyDate, input.dailyGain, now);
  const cooldowns: XpCooldowns = { ...(normalizeXpCooldowns(input.cooldowns, now) ?? {}) };
  const levelBefore = levelForXp(xpBefore);
  const base = {
    xp: xpBefore,
    dailyDate,
    dailyGain,
    cooldowns,
    awarded: false,
    gain: 0,
    xpBefore,
    xpAfter: xpBefore,
    levelBefore,
    levelAfter: levelBefore,
    leveledUp: false,
    remainingToday: Math.max(0, XP_DAILY_CAP - dailyGain),
  };

  const rule = XP_RULES[source];
  const last = cooldowns[source];
  // A stamp slightly in the future (clock rollback) is treated as expired, never as a stuck lock.
  if (typeof last === 'number' && last <= now && now - last < rule.cooldownMs) {
    return { ...base, reason: 'cooldown' };
  }
  if (dailyGain >= XP_DAILY_CAP) {
    return { ...base, reason: 'daily-cap' };
  }
  if (xpBefore >= XP_MAX) {
    return { ...base, reason: 'max-xp' };
  }
  const gain = Math.min(rule.gain, XP_DAILY_CAP - dailyGain, XP_MAX - xpBefore);
  const xpAfter = xpBefore + gain;
  dailyGain += gain;
  cooldowns[source] = Math.round(now);
  const levelAfter = levelForXp(xpAfter);
  return {
    xp: xpAfter,
    dailyDate,
    dailyGain,
    cooldowns,
    awarded: true,
    gain,
    reason: 'ok',
    xpBefore,
    xpAfter,
    levelBefore,
    levelAfter,
    leveledUp: levelAfter > levelBefore,
    remainingToday: XP_DAILY_CAP - dailyGain,
  };
}
