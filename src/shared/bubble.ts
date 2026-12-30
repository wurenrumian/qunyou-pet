/** Speech bubbles, bubble mount registry, classic voice clips and shared audio helpers. */

export type BubbleMountId =
  | 'click'
  | 'feed'
  | 'action'
  | 'longPress'
  | 'drag'
  | 'walk'
  | 'idle'
  | 'keyboard'
  | 'wake'
  | 'accessory'
  | 'music'
  | 'roll'
  | 'levelUp'
  | 'sleep'
  | 'sun'
  | 'dock';

export interface BubbleMountSpec {
  id: BubbleMountId;
  label: string;
  /** Milestone mounts always show a bubble when bubbles are enabled, regardless of chance. */
  alwaysShow: boolean;
  /** Whether custom lines may target this mount (and inherit "all scenes" lines). */
  allowCustom: boolean;
  /** Optional per-mount throttle for chatty ambient events (does not affect milestones). */
  cooldownMs?: number;
  builtinLines: readonly string[];
  /** Sub-variant builtin sets (e.g. feed:text / feed:image for drag-fed text or images). */
  variants?: Readonly<Record<string, readonly string[]>>;
}

export const DRAG_FEED_BUBBLE_LINES: Record<'text' | 'image', readonly string[]> = {
  text: [
    '这段话我嚼碎啦，真香！',
    '文字配点心，味道不错~',
    '咕噜吞下去，长知识了！',
    '嗯……这文字带着一股 AI 味儿',
    '我们不生产垃圾，我们只是垃圾的翻译官',
  ],
  image: ['这张图好有嚼劲！', '啊呜吃掉一张好图！', '画风很下饭，再来一张~', '嘎嘣脆！'],
};

/** Single declarative registry: every bubble mount point and its built-in line collection. */
export const BUBBLE_MOUNTS: Record<BubbleMountId, BubbleMountSpec> = {
  click: {
    id: 'click',
    label: '点击',
    alwaysShow: false,
    allowCustom: true,
    builtinLines: [
      '别戳啦，再戳要生气了！',
      '群友你好呀！',
      '干嘛呀，群友？',
      '哼哼，摸鱼中~',
      'kskbl? zdjd?',
      '全民制作人们，大家好',
      '你和AI比起来，不也是猪吗',
      '猪的悲欢并不相通，我只觉得他们吵闹',
      '在呢在呢，怎么啦？',
      '戳一下收费一颗小零食哦',
      '(・ω・)?',
      '从未见过有如此厚颜无耻之猪！',
      '已自动为您路由到碳基小模型',
      '老实赚钱，很枯燥吧',
    ],
  },
  feed: {
    id: 'feed',
    label: '投喂',
    alwaysShow: false,
    allowCustom: true,
    builtinLines: [
      '谢谢投喂，真好吃！',
      '啊呜一口，好香！',
      '还有吗？再来点！',
      '没胖，真没胖',
      '再赏一点嘛',
      '六子到底吃了几碗粉？',
      '这一费奶五不对啊',
    ],
    variants: DRAG_FEED_BUBBLE_LINES,
  },
  action: {
    id: 'action',
    label: '动作',
    alwaysShow: false,
    allowCustom: true,
    builtinLines: [
      '看我给你表演一个！',
      '群友看好了！',
      '这波操作不错吧？',
      '这不是 Bug，这是涌现能力！',
      '厉不厉害，你猪哥',
    ],
  },
  longPress: {
    id: 'longPress',
    label: '长按',
    alwaysShow: false,
    allowCustom: true,
    builtinLines: [
      '蓄力中，别松手哦！',
      '准备放大招！',
      '再按一会儿……',
      '要爆啦要爆啦！',
      '你才是挑战者',
      '我还以为减速带呢',
      '警告：猪体核心温度正在上升',
      '唔……要被按扁啦！',
      '(>_<)',
      '南无加特林菩萨，一息三千六百转',
    ],
  },
  drag: {
    id: 'drag',
    label: '拖拽',
    alwaysShow: false,
    allowCustom: true,
    builtinLines: ['放我下来啦！', '别拽我，头晕！', '轻点轻点！', '正在进行空间跃迁……'],
  },
  walk: {
    id: 'walk',
    label: '跑动',
    alwaysShow: false,
    allowCustom: true,
    builtinLines: [
      "Let's GO",
      '今日微信步数已达标',
      '溜达溜达，消消食~',
      '换个角落吹吹风',
      '太阳当空照，小猪对你笑',
    ],
  },
  idle: {
    id: 'idle',
    label: '空闲',
    alwaysShow: false,
    allowCustom: true,
    cooldownMs: 90_000,
    builtinLines: [
      '好无聊呀，谁来陪陪我……',
      '摸鱼时间到~',
      '群友都去忙了吗？',
      '给岁月以文明，给小猪以饲料',
      '宇宙的答案是42，正如论文的种子也是42',
      '間違ってるんだよ わかってないよ、あんたら人間も',
      '我知道一个很强的蓝色角色',
      '我们猪圈，究竟会变成什么样子😭',
      '哦！对的对的对的。哦！不对！',
    ],
  },
  keyboard: {
    id: 'keyboard',
    label: '敲键',
    alwaysShow: false,
    allowCustom: true,
    cooldownMs: 180_000,
    builtinLines: [
      '打字这么快，在写什么呢？',
      '键盘要冒烟啦！',
      '带我一个，我也来敲两下~',
      '这手速，faker来了都得认真跟你对线',
      '加油！加油！',
      '太棒了，你比xQc还会用AI',
      'i自增有四样写法，你知道么？',
      '我有一个绝妙的想法，但是我额度不够，做不了',
    ],
  },
  wake: {
    id: 'wake',
    label: '起床',
    alwaysShow: true,
    allowCustom: true,
    builtinLines: ['唔……睡醒啦！', '伸个懒腰，继续摸鱼~', '刚才梦见自己中了五百万', '醒啦醒啦，现在几点了？'],
  },
  accessory: {
    id: 'accessory',
    label: '换装',
    alwaysShow: false,
    allowCustom: true,
    cooldownMs: 30_000,
    builtinLines: [
      '换好新装扮啦！',
      '这套好看吗？',
      '镜子镜子，谁是最可爱的猪？',
      '有人想要帽子吗？我这里可以批发哦',
      '猪靠衣装，佛靠金装',
    ],
  },
  music: {
    id: 'music',
    label: '切歌',
    alwaysShow: false,
    allowCustom: true,
    cooldownMs: 45_000,
    builtinLines: ['下一首！', '这首我喜欢~', '换台换台~', '🎵哈基猪喔南北绿豆🎶'],
  },
  roll: {
    id: 'roll',
    label: '翻身',
    alwaysShow: false,
    allowCustom: true,
    builtinLines: ['我从山中来', '滚一圈，把烦恼都甩掉！'],
  },
  levelUp: {
    id: 'levelUp',
    label: '升级',
    alwaysShow: true,
    allowCustom: true,
    builtinLines: [
      '升级啦！我又变强了！',
      '称号换了，看到没？',
      '感觉自己更有精神了！',
      '٩(ˊᗜˋ*)و',
      '我长得可没有轮子高哦',
    ],
  },
  sleep: {
    id: 'sleep',
    label: '睡觉',
    alwaysShow: true,
    allowCustom: true,
    builtinLines: [
      '好困呀，晚安……',
      '先睡一会儿，别吵我。',
      '梦中也要摸鱼……',
      '晚安，玛卡巴卡……',
      '猪脑过载，强制进入休眠模式',
      '先眯一会儿……',
      '电量见底……',
      'Sleeping is all you need',
    ],
  },
  sun: {
    id: 'sun',
    label: '太阳',
    alwaysShow: true,
    allowCustom: true,
    builtinLines: ['太阳升起来啦！', '赞美太阳！'],
  },
  dock: {
    id: 'dock',
    label: '停靠',
    alwaysShow: false,
    allowCustom: true,
    cooldownMs: 12_000,
    builtinLines: [
      '探头看看你在干嘛~',
      '贴着屏幕边，也能看见你',
      '我就安静地趴一会儿……',
      '有需要随时戳我出来',
      '躲在边上摸鱼，别告诉老板',
      '屏幕边上的风好大',
      '探个头，刷一下存在感',
      '这里视野不错，就是有点挤',
      '缩在这里省电，有事叫我',
      '安静趴着，也算陪着你',
    ],
  },
};

/** Conditional built-in lines that only join the pool on a given weekday (0=Sun .. 6=Sat). */
export const BUBBLE_WEEKDAY_LINES: Partial<Record<number, Partial<Record<BubbleMountId, readonly string[]>>>> = {
  // 疯狂星期四
  4: {
    click: ['我证明了 P=NP，V 我 50 看证明过程'],
    wake: ['垂死病中惊坐起，今天周四 V 50'],
  },
};

export const BUBBLE_MOUNT_IDS = Object.keys(BUBBLE_MOUNTS) as BubbleMountId[];

export function isBubbleMountId(value: unknown): value is BubbleMountId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BUBBLE_MOUNTS, value);
}

/** Mounts that accept custom lines (scenes + milestones; all 16 mounts). */
export const CUSTOM_BUBBLE_TRIGGERS: readonly BubbleMountId[] = BUBBLE_MOUNT_IDS.filter(
  (id) => BUBBLE_MOUNTS[id].allowCustom,
);

/** Milestone mounts that always show a bubble when bubbles are enabled, regardless of chance. */
export const ALWAYS_BUBBLE_TRIGGERS: readonly BubbleMountId[] = BUBBLE_MOUNT_IDS.filter(
  (id) => BUBBLE_MOUNTS[id].alwaysShow,
);

/** Built-in pools: base lines plus feed drag-feed variants. */
export type BuiltinBubblePool = 'base' | 'text' | 'image';

export interface BuiltinBubbleLineEntry {
  key: string;
  mount: BubbleMountId;
  pool: BuiltinBubblePool;
  text: string;
}

export function builtinBubbleLineKey(
  mount: BubbleMountId,
  pool: BuiltinBubblePool,
  text: string,
): string {
  return `${mount}|${pool}|${text}`;
}

/** Every built-in line with a stable key (base pool + feed drag-feed variants). */
export const BUILTIN_BUBBLE_LINE_ENTRIES: readonly BuiltinBubbleLineEntry[] = BUBBLE_MOUNT_IDS.flatMap(
  (id) => {
    const spec = BUBBLE_MOUNTS[id];
    const entries: BuiltinBubbleLineEntry[] = spec.builtinLines.map((text) => ({
      key: builtinBubbleLineKey(id, 'base', text),
      mount: id,
      pool: 'base',
      text,
    }));
    for (const [pool, lines] of Object.entries(spec.variants ?? {})) {
      if (pool !== 'text' && pool !== 'image') continue;
      for (const text of lines) {
        entries.push({ key: builtinBubbleLineKey(id, pool, text), mount: id, pool, text });
      }
    }
    for (const dayLines of Object.values(BUBBLE_WEEKDAY_LINES)) {
      for (const text of dayLines?.[id] ?? []) {
        entries.push({ key: builtinBubbleLineKey(id, 'base', text), mount: id, pool: 'base', text });
      }
    }
    return entries;
  },
);

const BUILTIN_BUBBLE_LINE_KEY_SET = new Set(BUILTIN_BUBBLE_LINE_ENTRIES.map((entry) => entry.key));

export const BUILTIN_BUBBLE_LINE_COUNT = BUILTIN_BUBBLE_LINE_ENTRIES.length;

/** Keep only existing built-in line keys, deduped in input order. */
export function normalizeDisabledBuiltinLines(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string' || !BUILTIN_BUBBLE_LINE_KEY_SET.has(entry)) continue;
    if (!out.includes(entry)) out.push(entry);
  }
  return out;
}

/** Keep valid mount ids whose built-in pool can be turned off, deduped in canonical order. */
export function normalizeDisabledBubbleMounts(raw: unknown): BubbleMountId[] {
  if (!Array.isArray(raw)) return [];
  const wanted = new Set(raw.filter(isBubbleMountId));
  return BUBBLE_MOUNT_IDS.filter((id) => wanted.has(id));
}

export const BUBBLE_LINES_MAX = 24;
export const BUBBLE_LINE_MAX_LENGTH = 24;
export const BUBBLE_ENABLED_DEFAULT = true;
export const BUBBLE_MIX_BUILTIN_DEFAULT = true;
export const BUBBLE_CHANCE_MIN = 10;
export const BUBBLE_CHANCE_MAX = 100;
export const BUBBLE_CHANCE_STEP = 5;
export const BUBBLE_CHANCE_DEFAULT = 35;

export const VOICE_ENABLED_DEFAULT = false;
export const SFX_ENABLED_DEFAULT = true;
export const VOICE_MUTED_DEFAULT = false;
export const VOICE_VOLUME_MIN = 0;
export const VOICE_VOLUME_MAX = 100;
export const VOICE_VOLUME_DEFAULT = 75;

/** Soft power curve shared by voice clips and synthesized sound effects: (v/100)^1.7. */
export function volumeToGain(percent: number): number {
  const safe = Number.isFinite(percent) ? percent : 0;
  const clamped = Math.min(VOICE_VOLUME_MAX, Math.max(VOICE_VOLUME_MIN, safe));
  return Math.pow(clamped / 100, 1.7);
}

export interface VoiceClip {
  id: string;
  /** Short label shown in settings. */
  label: string;
  /** Onomatopoeia shown under the label in settings. */
  text: string;
  file: string;
  triggers: readonly BubbleMountId[];
}

/** Bundled synthesized pig sounds (no spoken TTS lines; see assets/voice/README.md). */
export const VOICE_CLIPS = [
  { id: 'oink', label: '哼唧', text: '哼哼唧唧～', file: 'oink.mp3', triggers: ['click'] },
  { id: 'oink-soft', label: '小声哼唧', text: '哼…哼…', file: 'oink-soft.mp3', triggers: ['click'] },
  { id: 'munch', label: '吧唧吧唧', text: '吧唧吧唧', file: 'munch.mp3', triggers: ['feed'] },
  { id: 'grunt', label: '得意哼哼', text: '哼嗒！', file: 'grunt.mp3', triggers: ['action'] },
  { id: 'effort', label: '使劲哼', text: '嗯——哼！', file: 'effort.mp3', triggers: ['longPress'] },
  { id: 'squeal', label: '开心尖叫', text: '咿呀——', file: 'squeal.mp3', triggers: ['levelUp'] },
  { id: 'snore', label: '呼噜', text: '呼噜呼噜…', file: 'snore.mp3', triggers: ['sleep'] },
  { id: 'squeak', label: '受惊吱哼', text: '吱——哼！', file: 'squeak.mp3', triggers: ['drag'] },
] as const satisfies readonly VoiceClip[];

export type VoiceClipId = (typeof VOICE_CLIPS)[number]['id'];
export type VoiceClipKind = 'voice' | 'sfx';
export type AuditionItemId = VoiceClipId | 'burp' | 'long-squeal';
/** One-shot sounds allowed inside combo steps (excludes the continuous long-press squeal stream). */
export type ComboSoundId = Exclude<AuditionItemId, 'long-squeal'>;

export interface AuditionItem {
  id: AuditionItemId;
  kind: VoiceClipKind;
  label: string;
  text: string;
  triggers: readonly BubbleMountId[];
}

/** 2×5 settings audition grid: 8 ambient voice clips + 2 sound effects. */
export const AUDITION_ITEMS: readonly AuditionItem[] = [
  ...VOICE_CLIPS.map(
    (clip): AuditionItem => ({
      id: clip.id,
      kind: 'voice',
      label: clip.label,
      text: clip.text,
      triggers: clip.triggers,
    }),
  ),
  { id: 'burp', kind: 'sfx', label: '吃完小嗝', text: '呃——嗝~', triggers: ['feed'] },
  { id: 'long-squeal', kind: 'sfx', label: '猪叫声波', text: '长按猪叫声波特效', triggers: ['longPress'] },
];

/** Single source of truth for one-shot combo sounds (shared by validation and combo UI). */
export const COMBO_SOUND_ITEMS: readonly (AuditionItem & { id: ComboSoundId })[] =
  AUDITION_ITEMS.filter(
    (item): item is AuditionItem & { id: ComboSoundId } => item.id !== 'long-squeal',
  );

export const COMBO_SOUND_IDS: readonly ComboSoundId[] = COMBO_SOUND_ITEMS.map((item) => item.id);

export function isVoiceClipId(value: unknown): value is VoiceClipId {
  return typeof value === 'string' && VOICE_CLIPS.some((clip) => clip.id === value);
}

export function isAuditionItemId(value: unknown): value is AuditionItemId {
  return typeof value === 'string' && AUDITION_ITEMS.some((item) => item.id === value);
}

export function isComboSoundId(value: unknown): value is ComboSoundId {
  return typeof value === 'string' && (COMBO_SOUND_IDS as readonly string[]).includes(value);
}

export function voiceClipsForTrigger(mount: BubbleMountId): Array<(typeof VOICE_CLIPS)[number]> {
  const out: Array<(typeof VOICE_CLIPS)[number]> = [];
  for (const clip of VOICE_CLIPS) {
    if (clip.triggers.some((value) => value === mount)) out.push(clip);
  }
  return out;
}

/** Custom speech line: text plus optional mount tags (empty/missing = every customisable scene). */
export interface CustomBubbleLine {
  text: string;
  mounts?: BubbleMountId[];
}

export function normalizeBubbleEnabled(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeBubbleMixBuiltin(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeBubbleChance(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const stepped = Math.round(value / BUBBLE_CHANCE_STEP) * BUBBLE_CHANCE_STEP;
  if (stepped < BUBBLE_CHANCE_MIN || stepped > BUBBLE_CHANCE_MAX) return null;
  return stepped;
}

/** Decide whether a mount should pop a speech bubble given the configured 10..100% chance. */
export function shouldShowBubble(
  mount: BubbleMountId,
  chance: number,
  rng: () => number = Math.random,
): boolean {
  if (BUBBLE_MOUNTS[mount].alwaysShow) return true;
  const safeChance = normalizeBubbleChance(chance) ?? BUBBLE_CHANCE_DEFAULT;
  if (safeChance >= 100) return true;
  return rng() * 100 < safeChance;
}

export function normalizeVoiceEnabled(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeSfxEnabled(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeVoiceMuted(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeVoiceVolume(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < VOICE_VOLUME_MIN ||
    value > VOICE_VOLUME_MAX
  ) {
    return null;
  }
  return value;
}

export type BubbleLineError = 'empty' | 'invalid' | 'control' | 'too-long';
export type BubbleLineResult =
  | { ok: true; value: string }
  | { ok: false; reason: BubbleLineError };

const DISALLOWED_BUBBLE_CHARS = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u;
const FORMAT_CHAR = /\p{Cf}/u;
const ZERO_WIDTH_JOINER = '\u200d';

const graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh', { granularity: 'grapheme' })
    : null;

/** Count user-perceived characters so ZWJ emoji / flags count as 1 (not UTF-16 units). */
export function bubbleLineLength(text: string): number {
  if (!graphemeSegmenter) return Array.from(text).length;
  let count = 0;
  for (const _ of graphemeSegmenter.segment(text)) count += 1;
  return count;
}

/** Validate one user-entered bubble line: trimmed, 1-24 graphemes, no control/format chars (ZWJ allowed). */
export function validateBubbleLine(raw: unknown): BubbleLineResult {
  if (typeof raw !== 'string') return { ok: false, reason: 'invalid' };
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  if (
    DISALLOWED_BUBBLE_CHARS.test(trimmed) ||
    FORMAT_CHAR.test(trimmed.replaceAll(ZERO_WIDTH_JOINER, ''))
  ) {
    return { ok: false, reason: 'control' };
  }
  if (bubbleLineLength(trimmed) > BUBBLE_LINE_MAX_LENGTH) {
    return { ok: false, reason: 'too-long' };
  }
  return { ok: true, value: trimmed };
}

/** Keep only customisable mount ids, deduped in canonical order; empty means "all scenes". */
export function normalizeBubbleLineMounts(raw: unknown): BubbleMountId[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const wanted = new Set(raw.filter(isBubbleMountId));
  const out = BUBBLE_MOUNT_IDS.filter((id) => wanted.has(id) && BUBBLE_MOUNTS[id].allowCustom);
  return out.length > 0 ? out : undefined;
}

/**
 * Normalize persisted custom lines: accepts legacy `string[]` and `{ text, mounts }[]`,
 * drops bad entries, dedupes by text, caps at 24.
 */
export function normalizeBubbleCustomLines(raw: unknown): CustomBubbleLine[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomBubbleLine[] = [];
  for (const entry of raw) {
    const source: unknown =
      typeof entry === 'string' ? { text: entry } : entry;
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    const record = source as { text?: unknown; mounts?: unknown };
    const result = validateBubbleLine(record.text);
    if (!result.ok) continue;
    if (out.some((line) => line.text === result.value)) continue;
    const mounts = normalizeBubbleLineMounts(record.mounts);
    out.push(mounts ? { text: result.value, mounts } : { text: result.value });
    if (out.length >= BUBBLE_LINES_MAX) break;
  }
  return out;
}

/** Whether a custom line is a candidate for the given mount. */
export function customBubbleLineApplies(line: CustomBubbleLine, mount: BubbleMountId): boolean {
  if (!BUBBLE_MOUNTS[mount].allowCustom) return false;
  if (!line.mounts || line.mounts.length === 0) return true;
  return line.mounts.includes(mount);
}

function pickNonRepeating<T>(items: readonly T[], last: T | null, rng: () => number): T | null {
  if (items.length === 0) return null;
  let pool = items;
  if (items.length > 1 && last !== null) {
    const filtered = items.filter((item) => item !== last);
    if (filtered.length > 0) pool = filtered;
  }
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[index];
}

/** Built-in pool for a mount, optionally a sub-variant (feed:text / feed:image). */
export function builtinBubbleLines(
  mount: BubbleMountId,
  dragFeedKind?: 'text' | 'image',
): readonly string[] {
  const spec = BUBBLE_MOUNTS[mount] as BubbleMountSpec;
  if (mount === 'feed' && dragFeedKind) {
    return spec.variants?.[dragFeedKind] ?? spec.builtinLines;
  }
  return spec.builtinLines;
}

export interface PickBubbleLineOptions {
  customLines?: readonly CustomBubbleLine[];
  /** When false, custom lines replace built-ins; when true, pools mix by weight. */
  mixBuiltin?: boolean;
  lastLine?: string | null;
  dragFeedKind?: 'text' | 'image';
  /** Mounts whose entire built-in pool is disabled. */
  disabledMounts?: readonly BubbleMountId[];
  /** Built-in line keys (`builtinBubbleLineKey`) excluded from the pool. */
  disabledLines?: readonly string[];
  /** Weekday override (0=Sun .. 6=Sat) for weekday-only lines; defaults to the local date. */
  weekday?: number;
  rng?: () => number;
}

/**
 * Pick a bubble line for a mount. Custom lines tagged to this mount take priority over
 * all-scene lines. With mixing enabled, applicable custom lines and built-in lines are
 * merged into one uniform pool (no weighting); otherwise only custom lines are used.
 * Never repeats the previous line when another candidate exists.
 */
export function pickBubbleLine(
  mount: BubbleMountId,
  options: PickBubbleLineOptions = {},
): string {
  const rng = options.rng ?? Math.random;
  const lastLine = options.lastLine ?? null;
  const mixBuiltin = options.mixBuiltin ?? BUBBLE_MIX_BUILTIN_DEFAULT;
  const poolKind: BuiltinBubblePool =
    mount === 'feed' && options.dragFeedKind ? options.dragFeedKind : 'base';
  const mountDisabled = (options.disabledMounts ?? []).includes(mount);
  const disabledKeys = new Set(options.disabledLines ?? []);
  const weekday = options.weekday ?? new Date().getDay();
  const weekly =
    mount === 'feed' && options.dragFeedKind ? [] : BUBBLE_WEEKDAY_LINES[weekday]?.[mount] ?? [];
  const builtin = mountDisabled
    ? []
    : [...builtinBubbleLines(mount, options.dragFeedKind), ...weekly].filter(
        (line) => !disabledKeys.has(builtinBubbleLineKey(mount, poolKind, line)),
      );
  const spec = BUBBLE_MOUNTS[mount];
  const lines = spec.allowCustom ? (options.customLines ?? []) : [];
  const specific = lines.filter(
    (line) => line.mounts && line.mounts.length > 0 && line.mounts.includes(mount),
  );
  const general = lines.filter((line) => !line.mounts || line.mounts.length === 0);
  const customPool = (specific.length > 0 ? specific : general).map((line) => line.text);
  let pool: readonly string[] = builtin;
  if (customPool.length > 0) {
    pool =
      !mixBuiltin || builtin.length === 0
        ? customPool
        : [...new Set([...customPool, ...builtin])];
  }
  return pickNonRepeating(pool, lastLine, rng) ?? pool[0] ?? '';
}

/** Pick a voice clip for a mount, avoiding immediate repeats when there is a choice. */
export function pickVoiceClipId(
  mount: BubbleMountId,
  lastClipId: VoiceClipId | null,
  rng: () => number = Math.random,
): VoiceClipId | null {
  const candidates = voiceClipsForTrigger(mount).map((clip) => clip.id);
  return pickNonRepeating(candidates, lastClipId, rng);
}
