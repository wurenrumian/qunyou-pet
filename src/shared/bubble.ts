/** Speech bubbles and built-in classic voice clips shared by main, renderer and panel. */

export const BUBBLE_TRIGGERS = [
  'click',
  'feed',
  'action',
  'longPress',
  'levelUp',
  'sleep',
  'drag',
  'walk',
  'roll',
  'sun',
] as const;
export type BubbleTrigger = (typeof BUBBLE_TRIGGERS)[number];

export const BUBBLE_TRIGGER_LABELS: Record<BubbleTrigger, string> = {
  click: '点击',
  feed: '投喂',
  action: '动作',
  longPress: '长按',
  levelUp: '升级',
  sleep: '睡觉',
  drag: '拖拽',
  walk: '跑动',
  roll: '翻身',
  sun: '太阳',
};

/** Custom lines replace built-in small-talk triggers; milestone lines stay specific. */
export const CUSTOM_BUBBLE_TRIGGERS: readonly BubbleTrigger[] = [
  'click',
  'feed',
  'action',
  'longPress',
  'drag',
  'walk',
];

export const BUBBLE_LINES_MAX = 12;
export const BUBBLE_LINE_MAX_LENGTH = 24;
export const BUBBLE_ENABLED_DEFAULT = true;
export const BUBBLE_CHANCE_MIN = 10;
export const BUBBLE_CHANCE_MAX = 100;
export const BUBBLE_CHANCE_STEP = 5;
export const BUBBLE_CHANCE_DEFAULT = 35;

/** Milestone triggers always show a bubble when bubbles are enabled, regardless of chance. */
export const ALWAYS_BUBBLE_TRIGGERS: readonly BubbleTrigger[] = ['levelUp', 'sleep', 'sun'];

export const VOICE_ENABLED_DEFAULT = false;
export const VOICE_MUTED_DEFAULT = false;
export const VOICE_VOLUME_MIN = 0;
export const VOICE_VOLUME_MAX = 100;
export const VOICE_VOLUME_DEFAULT = 75;

export interface VoiceClip {
  id: string;
  /** Short label shown in settings. */
  label: string;
  /** Onomatopoeia shown under the label in settings. */
  text: string;
  file: string;
  triggers: readonly BubbleTrigger[];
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

export const VOICE_CLIP_IDS: readonly VoiceClipId[] = VOICE_CLIPS.map((clip) => clip.id);

export function isVoiceClipId(value: unknown): value is VoiceClipId {
  return typeof value === 'string' && VOICE_CLIPS.some((clip) => clip.id === value);
}

export function voiceClipById(id: VoiceClipId): VoiceClip {
  return VOICE_CLIPS.find((clip) => clip.id === id) ?? VOICE_CLIPS[0];
}

export function voiceClipsForTrigger(trigger: BubbleTrigger): Array<(typeof VOICE_CLIPS)[number]> {
  const out: Array<(typeof VOICE_CLIPS)[number]> = [];
  for (const clip of VOICE_CLIPS) {
    if (clip.triggers.some((value) => value === trigger)) out.push(clip);
  }
  return out;
}

export const BUILTIN_BUBBLE_LINES: Record<BubbleTrigger, readonly string[]> = {
  click: ['别戳啦，再戳要生气了！', '群友你好呀！', '干嘛呀，群友？', '哼哼，摸鱼中~', 'kskbl? zdjd?', '全民制作人们，大家好', '我证明了ABC猜想，只是这里地方太小，写不下', '你和AI比起来，不也是猪吗'],
  feed: ['谢谢投喂，真好吃！', '啊呜一口，好香！', '还有吗？再来点！', '没胖，真没胖'],
  action: ['看我给你表演一个！', '群友看好了！', '这波操作不错吧？'],
  longPress: ['蓄力中，别松手哦！', '准备放大招！', '再按一会儿……', '要爆啦要爆啦！', '你才是挑战者'],
  levelUp: ['升级啦！我又变强了！', '称号换了，看到没？'],
  sleep: ['好困呀，晚安……', '先睡一会儿，别吵我。', '梦中也要摸鱼……'],
  drag: ['放我下来啦！', '别拽我，头晕！', '轻点轻点！'],
  walk: ["Let's GO"],
  roll: ['我从山中来'],
  sun: ['太阳升起来啦！'],
};

export const DRAG_FEED_BUBBLE_LINES: Record<'text' | 'image', readonly string[]> = {
  text: ['这段话我嚼碎啦，真香！', '文字配点心，味道不错~', '咕噜吞下去，长知识了！'],
  image: ['这张图好有嚼劲！', '啊呜吃掉一张好图！', '画风很下饭，再来一张~'],
};

export interface BubbleVoiceSettings {
  bubbleEnabled: boolean;
  bubbleChance: number;
  bubbleCustomLines: string[];
  voiceEnabled: boolean;
  voiceVolume: number;
  voiceMuted: boolean;
}

export function defaultBubbleVoiceSettings(): BubbleVoiceSettings {
  return {
    bubbleEnabled: BUBBLE_ENABLED_DEFAULT,
    bubbleChance: BUBBLE_CHANCE_DEFAULT,
    bubbleCustomLines: [],
    voiceEnabled: VOICE_ENABLED_DEFAULT,
    voiceVolume: VOICE_VOLUME_DEFAULT,
    voiceMuted: VOICE_MUTED_DEFAULT,
  };
}

export function normalizeBubbleEnabled(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeBubbleChance(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const stepped = Math.round(value / BUBBLE_CHANCE_STEP) * BUBBLE_CHANCE_STEP;
  if (stepped < BUBBLE_CHANCE_MIN || stepped > BUBBLE_CHANCE_MAX) return null;
  return stepped;
}

/** Decide whether a trigger should pop a speech bubble given the configured 10..100% chance. */
export function shouldShowBubble(
  trigger: BubbleTrigger,
  chance: number,
  rng: () => number = Math.random,
): boolean {
  if (ALWAYS_BUBBLE_TRIGGERS.includes(trigger)) return true;
  const safeChance = normalizeBubbleChance(chance) ?? BUBBLE_CHANCE_DEFAULT;
  if (safeChance >= 100) return true;
  return rng() * 100 < safeChance;
}

export function normalizeVoiceEnabled(value: unknown): boolean | null {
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

const DISALLOWED_BUBBLE_CHARS = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;

/** Validate one user-entered bubble line: trimmed, 1-24 code points, no control/format chars. */
export function validateBubbleLine(raw: unknown): BubbleLineResult {
  if (typeof raw !== 'string') return { ok: false, reason: 'invalid' };
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  if (DISALLOWED_BUBBLE_CHARS.test(trimmed)) return { ok: false, reason: 'control' };
  if (Array.from(trimmed).length > BUBBLE_LINE_MAX_LENGTH) {
    return { ok: false, reason: 'too-long' };
  }
  return { ok: true, value: trimmed };
}

/** Normalize persisted custom lines: drop bad entries, dedupe, cap at 12. */
export function normalizeBubbleCustomLines(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    const result = validateBubbleLine(entry);
    if (!result.ok || out.includes(result.value)) continue;
    out.push(result.value);
    if (out.length >= BUBBLE_LINES_MAX) break;
  }
  return out;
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

/**
 * Pick a bubble line for a trigger. Custom lines replace the generic small-talk triggers
 * (click/feed/action/longPress/drag/walk) but keep level-up/sleep milestone lines. Never
 * repeats the previous line when another candidate exists.
 */
export function pickBubbleLine(
  trigger: BubbleTrigger,
  customLines: readonly string[],
  lastLine: string | null,
  rng: () => number = Math.random,
  dragFeedKind?: 'text' | 'image',
): string {
  const useCustom = customLines.length > 0 && CUSTOM_BUBBLE_TRIGGERS.includes(trigger);
  const candidates = useCustom
    ? customLines
    : trigger === 'feed' && dragFeedKind
      ? DRAG_FEED_BUBBLE_LINES[dragFeedKind]
      : BUILTIN_BUBBLE_LINES[trigger];
  return pickNonRepeating(candidates, lastLine, rng) ?? BUILTIN_BUBBLE_LINES[trigger][0];
}

/** Pick a voice clip for a trigger, avoiding immediate repeats when there is a choice. */
export function pickVoiceClipId(
  trigger: BubbleTrigger,
  lastClipId: VoiceClipId | null,
  rng: () => number = Math.random,
): VoiceClipId | null {
  const candidates = voiceClipsForTrigger(trigger).map((clip) => clip.id);
  return pickNonRepeating(candidates, lastClipId, rng);
}
