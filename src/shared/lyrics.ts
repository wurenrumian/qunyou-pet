import type { MusicTrackId } from './music';

export interface LyricLine {
  atMs: number;
  text: string;
  /** Optional per-line bubble hold override in ms (clamped 900..4600 by the renderer). */
  holdMs?: number;
}

/**
 * Timestamped lyrics for bundled tracks, in ms from the start of the shipped MP3.
 * `queen-road-east-instrumental`: 罗大佑《皇后大道东》繁体歌词（1ting LRC 原文，错字按官方歌词页校正），
 * 按伴奏实测速度 0.974×、-0.6s 线性映射到随包伴奏（逐句色度对齐验证，误差约 ±0.1s）；
 * 原文合在一行的两句按原曲节奏拆开。
 * `queen-road-east`: 复用同一 52 句繁体歌词，按 18 个色度锚点实测线性映射
 * `t_orig = 1.026638 × t_inst + 0.0905s`（RMSE 34 ms，最大误差 85 ms）对齐至原版人声音频。
 * `umi-yuri-kaiteitan`: 《海百合海底譚》仅取副歌句「僕の歌を笑わないで」两处
 * （LRCLIB 同步歌词共识 04.35s / 01:02.47；随包 MP3 已裁掉源视频 2.15s 前置静音，
 * 时间轴与原曲一致，不能再减 2.12s），播放到对应歌词时弹出日语气泡。
 */
export const MUSIC_LYRICS: Partial<Record<MusicTrackId, readonly LyricLine[]>> = {
  'queen-road-east-instrumental': [
    { atMs: 20130, text: '皇后大道西又皇后大道東' },
    { atMs: 23520, text: '皇后大道東轉皇后大道中' },
    { atMs: 27410, text: '皇后大道東上為何無皇宮' },
    { atMs: 31310, text: '皇后大道中人民如潮湧' },
    { atMs: 35420, text: '有個貴族朋友在硬幣背後' },
    { atMs: 39360, text: '青春不變名字叫做皇后' },
    { atMs: 43310, text: '每次買賣隨我到處去奔走' },
    { atMs: 47180, text: '面上沒有表情卻匯聚成就' },
    { atMs: 51060, text: '知己一聲拜拜遠去這都市' },
    { atMs: 55060, text: '要靠偉大同志搞搞新意思' },
    { atMs: 59070, text: '照買照賣樓花處處有單位' },
    { atMs: 63090, text: '但是旺角可能要換換名字' },
    { atMs: 67120, text: '皇后大道西又皇后大道東' },
    { atMs: 70970, text: '皇后大道東轉皇后大道中' },
    { atMs: 75100, text: '皇后大道東上為何無皇宮' },
    { atMs: 79130, text: '皇后大道中人民如潮湧' },
    { atMs: 83700, text: '這個正義朋友面善又友善' },
    { atMs: 87290, text: '因此批准馬匹一週跑兩天' },
    { atMs: 90880, text: '百姓也自然要鬥快過終點' },
    { atMs: 94870, text: '若做大國公民只須身有錢' },
    { atMs: 98860, text: '知己一聲拜拜遠去這都市' },
    { atMs: 102780, text: '要靠偉大同志搞搞新意思' },
    { atMs: 106710, text: '冷暖氣候同樣影響這都市' },
    { atMs: 110680, text: '但是換季可能靠特異人士' },
    { atMs: 114660, text: '空即是色 色即是空 空即是色即是色即是空' },
    { atMs: 130870, text: '皇后大道西又皇后大道東' },
    { atMs: 134860, text: '皇后大道東轉皇后大道中' },
    { atMs: 138760, text: '皇后大道東上為何無皇宮' },
    { atMs: 142360, text: '皇后大道中人民如潮湧' },
    { atMs: 146400, text: '這個漂亮朋友道別亦漂亮' },
    { atMs: 150630, text: '夜夜電視螢幕繼續舊形象' },
    { atMs: 154870, text: '到了那日同慶個個要鼓掌' },
    { atMs: 158800, text: '硬幣上那尊容變烈士銅像' },
    { atMs: 162720, text: '知己一聲拜拜遠去這都市' },
    { atMs: 166690, text: '要靠偉大同志搞搞新意思' },
    { atMs: 170670, text: '會有鐵路城巴也會有的士' },
    { atMs: 174650, text: '但是路線可能要問問何事' },
    { atMs: 178640, text: '皇后大道西又皇后大道東' },
    { atMs: 182070, text: '皇后大道東轉皇后大道中' },
    { atMs: 185950, text: '皇后大道東上為何無皇宮' },
    { atMs: 190430, text: '皇后大道中人民如潮湧' },
    { atMs: 194450, text: '皇后大道西又皇后大道東' },
    { atMs: 198120, text: '皇后大道東轉皇后大道中' },
    { atMs: 202380, text: '皇后大道東上為何無皇宮' },
    { atMs: 206460, text: '皇后大道中人民如潮湧' },
    { atMs: 210200, text: '皇后大道西又皇后大道東' },
    { atMs: 214230, text: '皇后大道東轉皇后大道中' },
    { atMs: 217790, text: '皇后大道東上為何無皇宮' },
    { atMs: 222110, text: '皇后大道中人民如潮湧' },
    { atMs: 226160, text: '皇后大道西又皇后大道東' },
    { atMs: 229640, text: '皇后大道東轉皇后大道中' },
    { atMs: 233500, text: '皇后大道東上為何無皇宮' },
  ],
  'queen-road-east': [
    { atMs: 20760, text: '皇后大道西又皇后大道東' },
    { atMs: 24240, text: '皇后大道東轉皇后大道中' },
    { atMs: 28230, text: '皇后大道東上為何無皇宮' },
    { atMs: 32230, text: '皇后大道中人民如潮湧' },
    { atMs: 36450, text: '有個貴族朋友在硬幣背後' },
    { atMs: 40500, text: '青春不變名字叫做皇后' },
    { atMs: 44550, text: '每次買賣隨我到處去奔走' },
    { atMs: 48530, text: '面上沒有表情卻匯聚成就' },
    { atMs: 52510, text: '知己一聲拜拜遠去這都市' },
    { atMs: 56620, text: '要靠偉大同志搞搞新意思' },
    { atMs: 60730, text: '照買照賣樓花處處有單位' },
    { atMs: 64860, text: '但是旺角可能要換換名字' },
    { atMs: 69000, text: '皇后大道西又皇后大道東' },
    { atMs: 72950, text: '皇后大道東轉皇后大道中' },
    { atMs: 77190, text: '皇后大道東上為何無皇宮' },
    { atMs: 81330, text: '皇后大道中人民如潮湧' },
    { atMs: 86020, text: '這個正義朋友面善又友善' },
    { atMs: 89710, text: '因此批准馬匹一週跑兩天' },
    { atMs: 93390, text: '百姓也自然要鬥快過終點' },
    { atMs: 97490, text: '若做大國公民只須身有錢' },
    { atMs: 101580, text: '知己一聲拜拜遠去這都市' },
    { atMs: 105610, text: '要靠偉大同志搞搞新意思' },
    { atMs: 109640, text: '冷暖氣候同樣影響這都市' },
    { atMs: 113720, text: '但是換季可能靠特異人士' },
    { atMs: 117800, text: '空即是色 色即是空 空即是色即是色即是空' },
    { atMs: 134450, text: '皇后大道西又皇后大道東' },
    { atMs: 138540, text: '皇后大道東轉皇后大道中' },
    { atMs: 142550, text: '皇后大道東上為何無皇宮' },
    { atMs: 146240, text: '皇后大道中人民如潮湧' },
    { atMs: 150390, text: '這個漂亮朋友道別亦漂亮' },
    { atMs: 154730, text: '夜夜電視螢幕繼續舊形象' },
    { atMs: 159090, text: '到了那日同慶個個要鼓掌' },
    { atMs: 163120, text: '硬幣上那尊容變烈士銅像' },
    { atMs: 167150, text: '知己一聲拜拜遠去這都市' },
    { atMs: 171220, text: '要靠偉大同志搞搞新意思' },
    { atMs: 175310, text: '會有鐵路城巴也會有的士' },
    { atMs: 179390, text: '但是路線可能要問問何事' },
    { atMs: 183490, text: '皇后大道西又皇后大道東' },
    { atMs: 187010, text: '皇后大道東轉皇后大道中' },
    { atMs: 190990, text: '皇后大道東上為何無皇宮' },
    { atMs: 195590, text: '皇后大道中人民如潮湧' },
    { atMs: 199720, text: '皇后大道西又皇后大道東' },
    { atMs: 203490, text: '皇后大道東轉皇后大道中' },
    { atMs: 207860, text: '皇后大道東上為何無皇宮' },
    { atMs: 212050, text: '皇后大道中人民如潮湧' },
    { atMs: 215890, text: '皇后大道西又皇后大道東' },
    { atMs: 220030, text: '皇后大道東轉皇后大道中' },
    { atMs: 223680, text: '皇后大道東上為何無皇宮' },
    { atMs: 228120, text: '皇后大道中人民如潮湧' },
    { atMs: 232270, text: '皇后大道西又皇后大道東' },
    { atMs: 235850, text: '皇后大道東轉皇后大道中' },
    { atMs: 239810, text: '皇后大道東上為何無皇宮' },
  ],
  // 欢乐斗地主 BGM 仅 32.57s：按节奏铺开 6 句经典斗地主台词。
  'happy-landlord': [
    { atMs: 1400, text: '叫地主' },
    { atMs: 5000, text: '抢地主' },
    { atMs: 8600, text: '加倍' },
    { atMs: 12200, text: '超级加倍' },
    { atMs: 17200, text: '给阿姨倒一杯卡布奇诺' },
    { atMs: 23000, text: '十七张牌你能秒我？' },
  ],
  'umi-yuri-kaiteitan': [
    { atMs: 4350, text: '僕の歌を笑わないで', holdMs: 3200 },
    { atMs: 62470, text: '僕の歌を笑わないで', holdMs: 3200 },
  ],
};

export function lyricLinesForTrack(trackId: string | null | undefined): readonly LyricLine[] | null {
  if (!trackId) return null;
  return (MUSIC_LYRICS as Record<string, readonly LyricLine[] | undefined>)[trackId] ?? null;
}

/** Index of the last line starting at or before positionMs; -1 before the first line. */
export function activeLyricIndex(lines: readonly LyricLine[], positionMs: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].atMs <= positionMs) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

export interface LyricBurst {
  atMs: number;
  text: string;
  /** Optional per-burst lifetime override in ms (defaults to LYRIC_BURST_TTL_MS). */
  ttlMs?: number;
}

export const LYRIC_BURST_TTL_MS = 1400;
export const LYRIC_BURST_FADE_MS = 200;
export const LYRIC_BURST_MAX_VISIBLE = 4;
export const LYRIC_BURST_STEP_PX = 18;
/** Maximum forward poll jump (ms) across which crossed bursts still fire. */
export const LYRIC_BURST_CATCHUP_MS = 350;
/** Grace window (ms) when starting or seeking right onto a burst timestamp. */
export const LYRIC_BURST_SEEK_WINDOW_MS = 150;
/** Ignore tiny backward audio jitter (ms) so the same burst never re-triggers. */
const LYRIC_BURST_JITTER_BACK_MS = 50;

/**
 * Rapid-fire lyric callouts (independent of the main `#speechBubble`),
 * in ms from the start of the shipped MP3.
 * `umi-yuri-kaiteitan`: 「僕は 僕は 僕は」三处连声 → `bokufa`，按 LRCLIB 同步歌词共识行首
 * （08.11 / 01:14.23 / 03:24.17，与随包 MP3 时间轴一致）+ 120 BPM 每拍 500ms 排列；
 * 末段「僕は 君は 僕は」跳过中间 204.67s 的「君は」。
 */
export const MUSIC_LYRIC_BURSTS: Partial<Record<MusicTrackId, readonly LyricBurst[]>> = {
  'umi-yuri-kaiteitan': [
    // 第一段副歌
    { atMs: 8110, text: 'bokufa' },
    { atMs: 8610, text: 'bokufa' },
    { atMs: 9110, text: 'bokufa' },
    // 第二段副歌
    { atMs: 74230, text: 'bokufa' },
    { atMs: 74730, text: 'bokufa' },
    { atMs: 75230, text: 'bokufa' },
    // 末段（204.67s 为「君は」，不发）
    { atMs: 204170, text: 'bokufa' },
    { atMs: 205170, text: 'bokufa' },
  ],
};

export function lyricBurstsForTrack(trackId: string | null | undefined): readonly LyricBurst[] | null {
  if (!trackId) return null;
  return (MUSIC_LYRIC_BURSTS as Record<string, readonly LyricBurst[] | undefined>)[trackId] ?? null;
}

export interface LyricBurstCursor {
  /** Index of the next burst eligible to fire (0..bursts.length). */
  nextIndex: number;
  /** Last observed playback position in ms, or null after reset/track start/seek. */
  lastPositionMs: number | null;
}

export interface LyricBurstStepResult<T extends { atMs: number } = LyricBurst> {
  cursor: LyricBurstCursor;
  fired: T[];
}

export function createLyricBurstCursor(): LyricBurstCursor {
  return { nextIndex: 0, lastPositionMs: null };
}

/**
 * Advance the lyric burst cursor to `positionMs` and return the bursts that should fire on this tick.
 * - Normal forward polling (delta <= `catchupMs`) fires every crossed burst exactly once.
 * - Large forward seeks skip historical bursts and only keep/fire a beat landing within `seekWindowMs`.
 * - Backward seeks / single-track loop wraps (backward delta > 50ms) reset the cursor to the new position.
 * - Tiny backward audio jitter (<= 50ms) keeps the cursor monotonic so a beat never double-fires.
 */
export function stepLyricBursts<T extends { atMs: number }>(
  bursts: readonly T[],
  cursor: LyricBurstCursor,
  positionMs: number,
  catchupMs = LYRIC_BURST_CATCHUP_MS,
  seekWindowMs = LYRIC_BURST_SEEK_WINDOW_MS,
): LyricBurstStepResult<T> {
  const pos = Number.isFinite(positionMs) ? Math.max(0, positionMs) : 0;
  if (bursts.length === 0) {
    return { cursor: { nextIndex: 0, lastPositionMs: pos }, fired: [] };
  }

  const effectiveSeekWindow = Math.max(0, Math.min(seekWindowMs, catchupMs));
  const seekFrom = (targetPos: number): LyricBurstStepResult<T> => {
    let idx = 0;
    while (idx < bursts.length && bursts[idx].atMs < targetPos - effectiveSeekWindow) {
      idx += 1;
    }
    const fired: T[] = [];
    while (idx < bursts.length && bursts[idx].atMs <= targetPos) {
      fired.push(bursts[idx]);
      idx += 1;
    }
    return { cursor: { nextIndex: idx, lastPositionMs: targetPos }, fired };
  };

  if (cursor.lastPositionMs === null) {
    return seekFrom(pos);
  }

  const delta = pos - cursor.lastPositionMs;
  if (delta < 0) {
    if (-delta > LYRIC_BURST_JITTER_BACK_MS) {
      return seekFrom(pos);
    }
    return { cursor, fired: [] };
  }

  if (delta > catchupMs) {
    return seekFrom(pos);
  }

  let idx = Math.max(0, Math.min(cursor.nextIndex, bursts.length));
  const fired: T[] = [];
  while (idx < bursts.length && bursts[idx].atMs <= pos) {
    fired.push(bursts[idx]);
    idx += 1;
  }
  return { cursor: { nextIndex: idx, lastPositionMs: pos }, fired };
}
