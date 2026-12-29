import type { MusicTrackId } from './music';

export interface LyricLine {
  atMs: number;
  text: string;
}

/**
 * Timestamped lyrics for bundled tracks, in ms from the start of the shipped MP3.
 * `queen-road-east-instrumental`: 罗大佑《皇后大道东》歌词（1ting LRC 原文，错字按官方歌词页校正），
 * 按伴奏实测速度 0.974×、-0.6s 线性映射到随包伴奏（逐句色度对齐验证，误差约 ±0.1s）；
 * 原文合在一行的两句按原曲节奏拆开。
 */
export const MUSIC_LYRICS: Partial<Record<MusicTrackId, readonly LyricLine[]>> = {
  'queen-road-east-instrumental': [
    { atMs: 20130, text: '皇后大道西又皇后大道东' },
    { atMs: 23520, text: '皇后大道东转皇后大道中' },
    { atMs: 27410, text: '皇后大道东上为何无皇宫' },
    { atMs: 31310, text: '皇后大道中人民如潮涌' },
    { atMs: 35420, text: '有个贵族朋友在硬币背后' },
    { atMs: 39360, text: '青春不变名字叫做皇后' },
    { atMs: 43310, text: '每次买卖随我到处去奔走' },
    { atMs: 47180, text: '面上没有表情却汇聚成就' },
    { atMs: 51060, text: '知己一声拜拜远去这都市' },
    { atMs: 55060, text: '要靠伟大同志搞搞新意思' },
    { atMs: 59070, text: '照买照卖楼花处处有单位' },
    { atMs: 63090, text: '但是旺角可能要换换名字' },
    { atMs: 67120, text: '皇后大道西又皇后大道东' },
    { atMs: 70970, text: '皇后大道东转皇后大道中' },
    { atMs: 75100, text: '皇后大道东上为何无皇宫' },
    { atMs: 79130, text: '皇后大道中人民如潮涌' },
    { atMs: 83700, text: '这个正义朋友面善又友善' },
    { atMs: 87290, text: '因此批准马匹一周跑两天' },
    { atMs: 90880, text: '百姓也自然要斗快过终点' },
    { atMs: 94870, text: '若做大国公民只须身有钱' },
    { atMs: 98860, text: '知己一声拜拜远去这都市' },
    { atMs: 102780, text: '要靠伟大同志搞搞新意思' },
    { atMs: 106710, text: '冷暖气候同样影响这都市' },
    { atMs: 110680, text: '但是换季可能靠特异人士' },
    { atMs: 114660, text: '空即是色 色即是空 空即是色即是色即是空' },
    { atMs: 130870, text: '皇后大道西又皇后大道东' },
    { atMs: 134860, text: '皇后大道东转皇后大道中' },
    { atMs: 138760, text: '皇后大道东上为何无皇宫' },
    { atMs: 142360, text: '皇后大道中人民如潮涌' },
    { atMs: 146400, text: '这个漂亮朋友道别亦漂亮' },
    { atMs: 150630, text: '夜夜电视荧幕继续旧形象' },
    { atMs: 154870, text: '到了那日同庆个个要鼓掌' },
    { atMs: 158800, text: '硬币上那尊容变烈士铜像' },
    { atMs: 162720, text: '知己一声拜拜远去这都市' },
    { atMs: 166690, text: '要靠伟大同志搞搞新意思' },
    { atMs: 170670, text: '会有铁路城巴也会有的士' },
    { atMs: 174650, text: '但是路线可能要问问何事' },
    { atMs: 178640, text: '皇后大道西又皇后大道东' },
    { atMs: 182070, text: '皇后大道东转皇后大道中' },
    { atMs: 185950, text: '皇后大道东上为何无皇宫' },
    { atMs: 190430, text: '皇后大道中人民如潮涌' },
    { atMs: 194450, text: '皇后大道西又皇后大道东' },
    { atMs: 198120, text: '皇后大道东转皇后大道中' },
    { atMs: 202380, text: '皇后大道东上为何无皇宫' },
    { atMs: 206460, text: '皇后大道中人民如潮涌' },
    { atMs: 210200, text: '皇后大道西又皇后大道东' },
    { atMs: 214230, text: '皇后大道东转皇后大道中' },
    { atMs: 217790, text: '皇后大道东上为何无皇宫' },
    { atMs: 222110, text: '皇后大道中人民如潮涌' },
    { atMs: 226160, text: '皇后大道西又皇后大道东' },
    { atMs: 229640, text: '皇后大道东转皇后大道中' },
    { atMs: 233500, text: '皇后大道东上为何无皇宫' },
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
