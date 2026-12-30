/**
 * T-0082 accessories: small decorative vector layers worn by the pig.
 *
 * Manual selection lives in state.json (canonical order, deduped). Auto-wear is derived from
 * the currently playing built-in track; track ids stay plain strings so this module does not
 * depend on shared/music.ts.
 */
export const ACCESSORY_IDS = [
  'halo',
  'wings',
  'sunglasses',
  'scarf',
  'guitar',
  'jersey24',
  'cards',
  'mic',
  'rbcap',
  'caishenhat',
  'fusticker',
  'piggybank',
  'chefhat',
  'tophat',
] as const;
export type AccessoryId = (typeof ACCESSORY_IDS)[number];

export interface AccessoryMeta {
  id: AccessoryId;
  /** Chinese short label used on settings chips and tooltips. */
  label: string;
  /** Longer description shown as the button tooltip. */
  hint: string;
  /** Plain glyph hint for menus / text surfaces that do not render custom SVG icons. */
  glyph: string;
}

export const ACCESSORY_META: Record<AccessoryId, AccessoryMeta> = {
  halo: { id: 'halo', label: '光环', hint: '头顶飘浮的金色光环', glyph: '◯' },
  wings: { id: 'wings', label: '小翅膀', hint: '背后展开的浅色小翅膀', glyph: '✦' },
  sunglasses: {
    id: 'sunglasses',
    label: '墨镜',
    hint: '酷黑墨镜 · 播放《赌神》或金太阳时自动戴上',
    glyph: '◑',
  },
  scarf: { id: 'scarf', label: '围巾', hint: '脖子上的暖色针织围巾', glyph: '≋' },
  guitar: {
    id: 'guitar',
    label: '电吉他',
    hint: '抱在身前的电吉他 · 播放 Freebird / 春日影时自动背上',
    glyph: '♪',
  },
  jersey24: {
    id: 'jersey24',
    label: '24号',
    hint: '黄紫 24 号数字印记 · 播放《See You Again》时自动印上',
    glyph: '24',
  },
  cards: {
    id: 'cards',
    label: '扑克牌',
    hint: '斗地主扇形手牌 · 播放《欢乐斗地主》时自动持牌',
    glyph: '♠',
  },
  mic: {
    id: 'mic',
    label: '麦克风',
    hint: '复古立式舞台麦克风 · 播放《Never Gonna Give You Up》时自动架麦',
    glyph: '♩',
  },
  rbcap: {
    id: 'rbcap',
    label: '红牛帽',
    hint: '红牛赛车车迷鸭舌帽 · 播放《33 Max Verstappen》时自动戴上',
    glyph: '◠',
  },
  caishenhat: {
    id: 'caishenhat',
    label: '财神帽',
    hint: '红金财神乌纱帽 · 播放《恭喜发财》时自动戴上',
    glyph: '♛',
  },
  fusticker: {
    id: 'fusticker',
    label: '福字贴',
    hint: '红底金边菱形福字贴 · 播放《恭喜发财》时自动贴上',
    glyph: '福',
  },
  piggybank: {
    id: 'piggybank',
    label: '存钱缝',
    hint: '猪背上的投币口 · cosplay 存钱罐',
    glyph: '▭',
  },
  chefhat: {
    id: 'chefhat',
    label: '厨师帽',
    hint: '白色高筒厨师帽，蓬松云朵褶皱',
    glyph: '厨',
  },
  tophat: {
    id: 'tophat',
    label: '黑色高礼帽',
    hint: '黑色高礼帽配深红缎带与金扣',
    glyph: '礼',
  },
};

/** Track id → accessories worn automatically while that track is playing. */
export const ACCESSORY_AUTO_TRACKS: Readonly<Record<string, readonly AccessoryId[]>> = {
  'god-of-gamblers': ['sunglasses'],
  'freebird-solo': ['guitar'],
  haruhikage: ['guitar'],
  'see-you-again': ['jersey24'],
  'happy-landlord': ['cards'],
  'never-gonna-give-you-up': ['mic'],
  'max-verstappen-33': ['rbcap'],
  'gongxi-facai': ['caishenhat', 'fusticker'],
};

export function isAccessoryId(value: unknown): value is AccessoryId {
  return typeof value === 'string' && (ACCESSORY_IDS as readonly string[]).includes(value);
}

/**
 * Keep valid, unique accessory ids in canonical order.
 * Non-array values are rejected with `null`; an empty or all-invalid array means "none worn".
 */
export function normalizeAccessories(value: unknown): AccessoryId[] | null {
  if (!Array.isArray(value)) return null;
  const picked = new Set<AccessoryId>();
  for (const entry of value) {
    if (isAccessoryId(entry)) picked.add(entry);
  }
  return ACCESSORY_IDS.filter((id) => picked.has(id));
}

/** Accessories that a track auto-equips, in canonical order (empty when none). */
export function autoAccessoriesForTrack(trackId: string | null): AccessoryId[] {
  if (typeof trackId !== 'string' || trackId.length === 0) return [];
  if (!Object.hasOwn(ACCESSORY_AUTO_TRACKS, trackId)) return [];
  const picked = new Set(ACCESSORY_AUTO_TRACKS[trackId]);
  return ACCESSORY_IDS.filter((id) => picked.has(id));
}

/**
 * Active set = manual selection ∪ auto accessory of the currently playing track.
 * Manual picks are never removed by the auto rule; pausing or switching tracks drops only auto wear.
 */
export function resolveActiveAccessories(
  manual: readonly AccessoryId[],
  musicPlaying: boolean,
  trackId: string | null,
  sunActive = false,
): AccessoryId[] {
  const picked = new Set<AccessoryId>();
  for (const id of manual) {
    if (isAccessoryId(id)) picked.add(id);
  }
  if (musicPlaying) {
    for (const auto of autoAccessoriesForTrack(trackId)) picked.add(auto);
  }
  if (sunActive) picked.add('sunglasses');
  return ACCESSORY_IDS.filter((id) => picked.has(id));
}

function clampUnitRandom(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 0.999999999999;
  return value;
}

/**
 * Pick 1–3 random accessories in canonical order (weighted: 35% 1, 45% 2, 20% 3).
 * Retries a few times to avoid returning the exact same normalized set as `current`.
 */
export function pickRandomAccessories(
  current: readonly AccessoryId[],
  rng: () => number = Math.random,
): AccessoryId[] {
  const normalizedCurrent = normalizeAccessories(current) ?? [];
  const currentKey = normalizedCurrent.join(',');

  const draw = (): AccessoryId[] => {
    const weight = clampUnitRandom(rng());
    const count = weight < 0.35 ? 1 : weight < 0.8 ? 2 : 3;
    const pool = [...ACCESSORY_IDS];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(clampUnitRandom(rng()) * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return normalizeAccessories(pool.slice(0, count)) ?? [];
  };

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = draw();
    if (candidate.join(',') !== currentKey) return candidate;
  }

  // Deterministic fallback if a degenerate RNG kept colliding with `current`.
  const currentSet = new Set<AccessoryId>(normalizedCurrent);
  const replacement = ACCESSORY_IDS.find((id) => !currentSet.has(id));
  if (replacement) return [replacement];
  return normalizedCurrent.length === 1 ? [...ACCESSORY_IDS.slice(0, 2)] : [ACCESSORY_IDS[0]];
}
