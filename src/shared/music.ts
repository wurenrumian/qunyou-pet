/** Built-in music library, rhythm grids and playback IPC types shared across processes. */

import type { ExpressionId } from './expressions';
import { defaultTitleForLevel } from './progression';

export type MusicTrackId =
  | 'yun-genshin'
  | 'bangyou-de-jiu'
  | 'chopin-nocturne-op9-no2'
  | 'never-gonna-give-you-up'
  | 'see-you-again'
  | 'kuxing-dongnanshan-2x'
  | 'hengshan-wanping'
  | 'peterparker69-music'
  | 'queen-road-east-instrumental'
  | 'happy-landlord'
  | 'max-verstappen-33'
  | 'you-got-to-move'
  | 'freebird-solo'
  | 'umi-yuri-kaiteitan'
  | 'god-of-gamblers'
  | 'animal-deadmau5-remix'
  | 'ymca'
  | 'haruhikage'
  | 'only-my-railgun'
  | 'ni-cong-dan-dong-lai'
  | 'i-really-want-to-stay-at-your-house'
  | 'gongxi-facai'
  | 'queen-road-east'
  | 'chopin-fantaisie-impromptu'
  | 'chopin-minute-waltz';

/** 'bounce' = strong Q-bounce (邦友的酒); omitted = gentle natural sway. */
export type MusicRhythmStyle = 'bounce' | 'gentle';

export interface MusicRhythmSpec {
  bpm: number;
  /** Beat period in milliseconds. */
  beatMs: number;
  /** Time of the first kick/beat in the file, in milliseconds from track start. */
  beatOffsetMs: number;
  /** Sway character; defaults to 'gentle'. */
  sway?: MusicRhythmStyle;
}

/** Beat-locked front-hoof choreography style while a track plays. */
export type MusicHoofDance = 'rickroll' | 'ymca';

/** Ambient vector visual shown around/behind the pig while a track plays. */
export type MusicWhilePlayingVisual = 'cloud';

/** Per-track behavior metadata (accessory rendering lives in the accessories layer). */
export interface MusicTrackBehavior {
  /** Accessory auto-worn while this track plays. */
  accessory?: 'sunglasses' | 'guitar' | 'jersey24' | 'cards' | 'mic' | 'rbcap';
  /** Action played once when real playback starts from the beginning of the track. */
  introRounds?: { action: 'ram'; rounds: number; cuesMs?: readonly number[] };
  /**
   * Persistent action kept alive for the whole playback of this track.
   * `'sun'` = 金太阳 (golden pig + gratitude crowd + sunglasses + sun bubble),
   * ended automatically on pause / track switch / playback end.
   */
  whilePlayingAction?: 'sun';
  /** Ambient vector visual shown behind/beneath the pig while this track plays. */
  whilePlayingVisual?: MusicWhilePlayingVisual;
  /** Persistent facial expression held while this track plays (e.g. 云原神 smile, 2077 cry). */
  whilePlayingExpression?: ExpressionId;
  /** Beat-locked front-hoof choreography run while this track plays. */
  hoofDance?: MusicHoofDance;
  /** Timed speech-bubble cues (ms from track start) fired once while playing. */
  bubbleCues?: readonly MusicBubbleCue[];
  /** Timed windows (ms from track start) during which the pig keeps dancing (蹦迪). */
  danceSegments?: readonly MusicDanceSegment[];
}

/** One dance window (ms from the start of the shipped MP3). */
export interface MusicDanceSegment {
  startMs: number;
  endMs: number;
}

/** One timed speech-bubble cue for a track (ms from the start of the shipped MP3). */
export interface MusicBubbleCue {
  atMs: number;
  text: string;
  /** Optional hold duration override in ms. */
  holdMs?: number;
}

export type MusicUnlockMode = 'silent' | 'milestone';

export interface MusicTrackUnlock {
  /** Minimum real level (derived from XP, never custom title) required to unlock. */
  level: number;
  /** 'silent' hides the track completely until unlocked; 'milestone' shows a locked card. */
  mode: MusicUnlockMode;
}

export interface MusicTrack {
  id: MusicTrackId;
  title: string;
  artist: string;
  file: string;
  durationMs: number;
  rhythm: MusicRhythmSpec | null;
  behavior?: MusicTrackBehavior;
  /** Optional level unlock rule; omitted means unlocked from Lv.1. */
  unlock?: MusicTrackUnlock;
}

/**
 * Titles and artists follow assets/music/README.md.
 * Rhythm grids were measured from each shipped MP3: ffmpeg-decoded mono 22.05 kHz PCM, spectral-flux
 * onset envelope (40-6000 Hz), autocorrelation tempo candidates (55-200 BPM) and a comb search over
 * the listed stable section for exact beat period + first-beat phase; see assets/music/README.md.
 */
export const MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    id: 'yun-genshin',
    title: '云原神',
    artist: '鹿喑、多多poi',
    file: 'yun-genshin.mp3',
    durationMs: 47780,
    // 10-45s stable section: 114.90 BPM / 522.19 ms / first beat 18.1 ms.
    rhythm: { bpm: 114.9, beatMs: 522.2, beatOffsetMs: 18 },
    behavior: { whilePlayingVisual: 'cloud', whilePlayingExpression: 'happy' },
  },
  {
    id: 'bangyou-de-jiu',
    title: '邦友的酒',
    artist: '活跃黑江乐、弦卷心',
    file: 'bangyou-de-jiu.mp3',
    durationMs: 163120,
    // Measured from the shipped MP3 (decoded to 22.05 kHz mono, low-band <160 Hz onset comb over
    // 0-130s): steady beat period 461.7ms (129.95 BPM), first kick grid offset 86ms. The early
    // 129.2 BPM estimate drifts ~0.9s by the end of the track, so the measured grid is used.
    rhythm: { bpm: 129.95, beatMs: 461.7, beatOffsetMs: 86, sway: 'bounce' },
  },
  {
    id: 'chopin-nocturne-op9-no2',
    title: '降E大调夜曲 Op.9 No.2',
    artist: '肖邦 · Rousseau',
    file: 'chopin-nocturne-op9-no2.mp3',
    durationMs: 267840,
    // Free rubato; representative 50-170s left-hand flow: 101.34 BPM / 592.07 ms / 135.6 ms.
    rhythm: { bpm: 101.3, beatMs: 592.1, beatOffsetMs: 136 },
  },
  {
    id: 'never-gonna-give-you-up',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    file: 'never-gonna-give-you-up.mp3',
    durationMs: 211020,
    // 15-125s: 113.46 BPM / 528.82 ms / 363.0 ms (100-200s repeats 113.48 BPM, +27 ms phase drift).
    rhythm: { bpm: 113.46, beatMs: 528.8, beatOffsetMs: 363 },
    behavior: { accessory: 'mic', hoofDance: 'rickroll' },
  },
  {
    id: 'see-you-again',
    title: 'See You Again',
    artist: 'Wiz Khalifa、Charlie Puth',
    file: 'see-you-again.mp3',
    durationMs: 225800,
    // Half-time feel, 15-210s: 80.0 BPM / 750.0 ms / ~190 ms (halves 198.8/184.0 ms).
    rhythm: { bpm: 80, beatMs: 750, beatOffsetMs: 190 },
    behavior: { accessory: 'jersey24' },
  },
  {
    id: 'kuxing-dongnanshan-2x',
    title: '苦行东南山（2倍速版）',
    artist: '殷正洋',
    file: 'kuxing-dongnanshan-2x.mp3',
    durationMs: 105841,
    // 5-100s: 100.28 BPM / 598.32 ms / 124.5 ms.
    rhythm: { bpm: 100.28, beatMs: 598.3, beatOffsetMs: 125 },
  },
  {
    id: 'hengshan-wanping',
    title: '衡山路宛平路',
    artist: 'ChiliChill',
    file: 'hengshan-wanping.mp3',
    durationMs: 234100,
    // 15-125s: 98.00 BPM / 612.24 ms / 29.7 ms (100-200s same 97.98 BPM, phase within ~33 ms).
    rhythm: { bpm: 98, beatMs: 612.2, beatOffsetMs: 30 },
  },
  {
    id: 'peterparker69-music',
    title: 'music',
    artist: 'Peterparker69、Jeter',
    file: 'peterparker69-music.mp3',
    durationMs: 137002,
    // 10-130s: 70.00 BPM / 857.14 ms / 3.7 ms (double-time 140.01 BPM candidate also present).
    rhythm: { bpm: 70, beatMs: 857.1, beatOffsetMs: 4 },
  },
  {
    id: 'queen-road-east-instrumental',
    title: '皇后大道东（伴奏）',
    artist: '罗大佑',
    file: 'queen-road-east-instrumental.mp3',
    durationMs: 235300,
    // 15-220s: 121.06 BPM / 495.62 ms / ~192 ms.
    rhythm: { bpm: 121.06, beatMs: 495.6, beatOffsetMs: 192 },
  },
  {
    id: 'happy-landlord',
    title: '欢乐斗地主',
    artist: '腾讯游戏',
    file: 'happy-landlord.mp3',
    durationMs: 32570,
    // Classic 欢乐斗地主 BGM, 1-31s: 129.98 BPM / 461.61 ms / 365.9 ms.
    rhythm: { bpm: 129.98, beatMs: 461.6, beatOffsetMs: 366 },
    behavior: { accessory: 'cards' },
  },
  {
    id: 'max-verstappen-33',
    title: '33 Max Verstappen',
    artist: 'Carte Blanq, Nils Van Zandt, Maxx Power',
    file: 'max-verstappen-33.mp3',
    durationMs: 155200,
    // 10-150s: steady 128.00 BPM / 468.75 ms / first beat 81.6 ms.
    // Measured opening "Tu-tu-du-du" onsets (ffmpeg 22.05 kHz mono RMS/spectral-flux): 60 / 419 / 768 / 1018 ms.
    // Visual 4-ram intro compressed to an even 230 ms cadence (first hit still on the 60 ms onset) for a tighter burst.
    rhythm: { bpm: 128, beatMs: 468.75, beatOffsetMs: 82 },
    behavior: {
      accessory: 'rbcap',
      introRounds: { action: 'ram', rounds: 4, cuesMs: [60, 290, 520, 750] },
    },
  },
  {
    id: 'you-got-to-move',
    title: 'You Got to Move',
    artist: 'Mississippi Fred McDowell',
    file: 'you-got-to-move.mp3',
    durationMs: 198850,
    // Loose blues feel; 15-135s: 73.84 BPM / 812.57 ms / 235.2 ms.
    rhythm: { bpm: 73.84, beatMs: 812.6, beatOffsetMs: 235 },
  },
  {
    id: 'freebird-solo',
    title: 'Freebird (Solo)',
    artist: 'Lynyrd Skynyrd',
    file: 'freebird-solo.mp3',
    durationMs: 257300,
    // Free-tempo solo; representative full-band 100-190s: 151.94 BPM / 394.89 ms / 379.0 ms
    // (local estimates drift 148.8-152.2 BPM across the solo).
    rhythm: { bpm: 151.9, beatMs: 394.9, beatOffsetMs: 379 },
    behavior: { accessory: 'guitar' },
  },
  {
    id: 'umi-yuri-kaiteitan',
    title: '海百合海底谭',
    artist: 'n-buna feat. 初音ミク',
    file: 'umi-yuri-kaiteitan.mp3',
    durationMs: 234180,
    // 10-120s: 120.00 BPM / 500.00 ms / 35.4 ms.
    rhythm: { bpm: 120, beatMs: 500, beatOffsetMs: 35 },
  },
  {
    id: 'god-of-gamblers',
    title: '赌神',
    artist: '卢冠廷',
    file: 'god-of-gamblers.mp3',
    durationMs: 86120,
    // 5-83s: 72.78 BPM / 824.40 ms / 644.3 ms (double-time 145.86 BPM candidate weaker).
    rhythm: { bpm: 72.78, beatMs: 824.4, beatOffsetMs: 644 },
    behavior: { accessory: 'sunglasses' },
  },
  {
    id: 'animal-deadmau5-remix',
    title: 'Animal (deadmau5 Remix)',
    artist: 'Martin Garrix · deadmau5',
    file: 'animal-deadmau5-remix.mp3',
    durationMs: 286040,
    // 10-270s: 128.00 BPM / 468.75 ms / ~46 ms (47.7/44.0 ms across halves).
    rhythm: { bpm: 128, beatMs: 468.75, beatOffsetMs: 46 },
    // Beat-aligned drop entries (128 BPM grid from 46 ms): first 30.05s, second 112.55s.
    behavior: {
      bubbleCues: [
        { atMs: 30046, text: 'put your hands up!' },
        { atMs: 112546, text: 'put your hands up!' },
      ],
      // Drop sections (beat-aligned): 30.046–60.046s, 112.546–142.546s, 195.046–268.171s.
      danceSegments: [
        { startMs: 30046, endMs: 60046 },
        { startMs: 112546, endMs: 142546 },
        { startMs: 195046, endMs: 268171 },
      ],
    },
  },
  {
    id: 'ymca',
    title: 'YMCA',
    artist: 'Village People',
    file: 'ymca.mp3',
    durationMs: 282630,
    // Live-band tempo drifts; representative 20-110s: 127.60 BPM / 470.22 ms / 90.1 ms.
    rhythm: { bpm: 127.6, beatMs: 470.2, beatOffsetMs: 90 },
    behavior: { hoofDance: 'ymca' },
  },
  {
    id: 'haruhikage',
    title: '春日影',
    artist: 'MyGO!!!!!（原曲 CRYCHIC）',
    file: 'haruhikage.mp3',
    durationMs: 253940,
    // 10-210s: 194.00 BPM / 309.28 ms / ~84 ms (half-time feel 97.00 BPM also fits).
    rhythm: { bpm: 194, beatMs: 309.28, beatOffsetMs: 84 },
    behavior: { accessory: 'guitar' },
  },
  {
    id: 'only-my-railgun',
    title: 'only my railgun',
    artist: 'fripSide',
    file: 'only-my-railgun.mp3',
    durationMs: 250270,
    // 15-200s: steady 143.00 BPM / 419.58 ms / first beat ~154 ms.
    rhythm: { bpm: 143, beatMs: 419.6, beatOffsetMs: 154 },
  },
  {
    id: 'ni-cong-dan-dong-lai',
    title: '你从丹东来',
    artist: '将军の交响曲',
    file: 'ni-cong-dan-dong-lai.mp3',
    durationMs: 258871,
    // 40-180s: 124.14 BPM / 483.3 ms / first beat ~186 ms.
    rhythm: { bpm: 124.14, beatMs: 483.3, beatOffsetMs: 186 },
    behavior: { whilePlayingAction: 'sun' },
  },
  {
    id: 'i-really-want-to-stay-at-your-house',
    title: 'I Really Want to Stay at Your House',
    artist: 'Rosa Walton & Hallie Coggins',
    file: 'i-really-want-to-stay-at-your-house.mp3',
    durationMs: 244820,
    // 30-180s: steady 125.00 BPM / 480.00 ms / first beat 448.2 ms.
    rhythm: { bpm: 125.0, beatMs: 480.0, beatOffsetMs: 448 },
    // Final chorus entry (full band kicks in at ~211.2s, beat 439 of the 125 BPM grid).
    behavior: {
      whilePlayingExpression: 'cry',
      bubbleCues: [{ atMs: 211168, text: '我们去月球吧' }],
    },
  },
  {
    id: 'gongxi-facai',
    title: '恭喜发财',
    artist: '刘德华',
    file: 'gongxi-facai.mp3',
    durationMs: 199830,
    // 10-190s: steady 132.00 BPM / 454.55 ms / first beat ~350 ms (half-time 66.00 BPM also fits).
    rhythm: { bpm: 132, beatMs: 454.55, beatOffsetMs: 350 },
  },
  {
    id: 'queen-road-east',
    title: '皇后大道东',
    artist: '罗大佑、蒋志光',
    file: 'queen-road-east.mp3',
    durationMs: 248040,
    // 15-220s: steady 117.89 BPM / 508.93 ms / first beat ~180 ms.
    rhythm: { bpm: 117.89, beatMs: 508.9, beatOffsetMs: 180 },
    unlock: { level: 10, mode: 'silent' },
  },
  {
    id: 'chopin-fantaisie-impromptu',
    title: '幻想即兴曲 Op.66（英雄）',
    artist: '肖邦 · Rousseau',
    file: 'chopin-fantaisie-impromptu.mp3',
    durationMs: 333250,
    // Free rubato; representative 20-90s Allegro agitato pulse: 148.81 BPM / 403.2 ms / ~323 ms.
    rhythm: { bpm: 148.8, beatMs: 403.2, beatOffsetMs: 323 },
    unlock: { level: 35, mode: 'silent' },
  },
  {
    id: 'chopin-minute-waltz',
    title: '小狗圆舞曲 Op.64 No.1',
    artist: '肖邦 · Rousseau',
    file: 'chopin-minute-waltz.mp3',
    durationMs: 108520,
    // Free rubato 3/4 waltz; representative 5-45s A-section pulse: 140.06 BPM / 428.4 ms / ~87 ms.
    rhythm: { bpm: 140.1, beatMs: 428.4, beatOffsetMs: 87 },
    unlock: { level: 95, mode: 'silent' },
  },
];

export const MUSIC_TRACK_DEFAULT: MusicTrackId = 'yun-genshin';

export const MUSIC_VOLUME_MIN = 0;
export const MUSIC_VOLUME_MAX = 100;
export const MUSIC_VOLUME_DEFAULT = 70;

export const MUSIC_LOOP_MODES = ['list', 'one', 'shuffle'] as const;
export type MusicLoopMode = (typeof MUSIC_LOOP_MODES)[number];
export const MUSIC_LOOP_DEFAULT: MusicLoopMode = 'list';
export const MUSIC_NOTES_DEFAULT = false;
export const MUSIC_QUICK_HOVER_DEFAULT = true;
export const MUSIC_HEADPHONES_MODES = ['playing', 'always', 'off'] as const;
export type MusicHeadphonesMode = (typeof MUSIC_HEADPHONES_MODES)[number];
export const MUSIC_HEADPHONES_DEFAULT: MusicHeadphonesMode = 'playing';
export const MUSIC_HEADPHONES_LABELS: Record<MusicHeadphonesMode, string> = {
  playing: '播放时',
  always: '常戴',
  off: '关闭',
};
export const MUSIC_RANDOM_POOL_DEFAULT: readonly MusicTrackId[] = [
  'yun-genshin',
  'chopin-nocturne-op9-no2',
  'bangyou-de-jiu',
  'kuxing-dongnanshan-2x',
];

/** Older saves persisted the full library as the initial random pool; treat it as untouched so it migrates. */
export function isLegacyDefaultMusicRandomPool(pool: readonly MusicTrackId[]): boolean {
  // Older builds persisted the whole library (9 tracks, then 18/19/20 as tracks were appended)
  // as the initial random pool. Treat any full-library prefix (>=9) as untouched legacy default
  // so it migrates to MUSIC_RANDOM_POOL_DEFAULT instead of freezing in newly appended tracks.
  if (pool.length < 9 || pool.length > MUSIC_TRACKS.length) return false;
  const prefix = MUSIC_TRACKS.slice(0, pool.length).map((track) => track.id);
  return pool.every((id, index) => id === prefix[index]);
}
export const MUSIC_LOOP_LABELS: Record<MusicLoopMode, string> = {
  list: '列表循环',
  one: '单曲循环',
  shuffle: '随机播放',
};

export const MUSIC_STATUS_LABELS: Record<MusicStatus, string> = {
  idle: '未播放',
  loading: '加载中…',
  playing: '播放中',
  paused: '已暂停',
  error: '加载失败',
};

export type MusicStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

/** Gentle fallback text when an audio file is missing or fails to decode. */
export const MUSIC_ERROR_TEXT = '音频加载失败，可切换其它曲目';

export interface MusicState {
  trackId: MusicTrackId;
  status: MusicStatus;
  positionMs: number;
  durationMs: number;
  /** 0-100 integer. */
  volume: number;
  muted: boolean;
  loop: MusicLoopMode;
  /** Tracks eligible when clicking the quick music note button on the pet. */
  randomPool: MusicTrackId[];
  /** Persisted unlockable track IDs earned by this save slot. */
  unlockedTracks: MusicTrackId[];
  error: string | null;
}

/** Commands main sends to the pet renderer's single <audio> element. */
export type MusicAudioCommand =
  | {
      type: 'play';
      trackId: MusicTrackId;
      src: string;
      startMs: number;
      volume: number;
      muted: boolean;
    }
  | { type: 'pause' }
  | { type: 'seek'; positionMs: number }
  | { type: 'volume'; volume: number; muted: boolean }
  | { type: 'stop' };

export const MUSIC_AUDIO_EVENT_TYPES = [
  'loading',
  'playing',
  'paused',
  'waiting',
  'timeupdate',
  'duration',
  'seeked',
  'ended',
  'error',
] as const;
export type MusicAudioEventType = (typeof MUSIC_AUDIO_EVENT_TYPES)[number];

/** Actual playback reports sent from the renderer's <audio> element back to main. */
export interface MusicAudioEvent {
  type: MusicAudioEventType;
  trackId: MusicTrackId;
  positionMs: number;
  durationMs: number;
  errorCode?: number;
}

export function isMusicTrackId(value: unknown): value is MusicTrackId {
  return typeof value === 'string' && MUSIC_TRACKS.some((track) => track.id === value);
}

export function isMusicLoopMode(value: unknown): value is MusicLoopMode {
  return typeof value === 'string' && (MUSIC_LOOP_MODES as readonly string[]).includes(value);
}

export function normalizeMusicTrackId(value: unknown): MusicTrackId | null {
  return isMusicTrackId(value) ? value : null;
}

export function normalizeMusicLoop(value: unknown): MusicLoopMode | null {
  return isMusicLoopMode(value) ? value : null;
}

export function normalizeMusicVolume(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < MUSIC_VOLUME_MIN ||
    value > MUSIC_VOLUME_MAX
  ) {
    return null;
  }
  return value;
}

export function normalizeMusicMuted(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeMusicNotes(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function normalizeMusicQuickHover(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function isMusicHeadphonesMode(value: unknown): value is MusicHeadphonesMode {
  return (
    typeof value === 'string' &&
    (MUSIC_HEADPHONES_MODES as readonly string[]).includes(value)
  );
}

export function normalizeMusicHeadphones(value: unknown): MusicHeadphonesMode | null {
  return isMusicHeadphonesMode(value) ? value : null;
}

export function nextHeadphonesMode(mode: MusicHeadphonesMode): MusicHeadphonesMode {
  const index = MUSIC_HEADPHONES_MODES.indexOf(mode);
  return MUSIC_HEADPHONES_MODES[(index + 1) % MUSIC_HEADPHONES_MODES.length];
}

/** Normalize the quick-button random track pool; keeps valid unique IDs, never empty when array given. */
export function normalizeMusicRandomPool(value: unknown): MusicTrackId[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<MusicTrackId>();
  const result: MusicTrackId[] = [];
  for (const item of value) {
    if (isMusicTrackId(item) && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result.length > 0 ? result : null;
}

/** Timed speech-bubble cues declared on a track's behavior, or null when it has none. */
export function musicBubbleCuesForTrack(
  trackId: string | null | undefined,
): readonly MusicBubbleCue[] | null {
  if (!trackId) return null;
  const track = MUSIC_TRACKS.find((entry) => entry.id === trackId);
  const cues = track?.behavior?.bubbleCues;
  return cues && cues.length > 0 ? cues : null;
}

/** Timed dance windows declared on a track's behavior, or null when it has none. */
export function musicDanceSegmentsForTrack(
  trackId: string | null | undefined,
): readonly MusicDanceSegment[] | null {
  if (!trackId) return null;
  const track = MUSIC_TRACKS.find((entry) => entry.id === trackId);
  const segments = track?.behavior?.danceSegments;
  return segments && segments.length > 0 ? segments : null;
}

export function musicTrackById(id: MusicTrackId): MusicTrack {
  return MUSIC_TRACKS.find((track) => track.id === id) ?? MUSIC_TRACKS[0];
}

export function musicTrackIndex(id: MusicTrackId): number {
  const index = MUSIC_TRACKS.findIndex((track) => track.id === id);
  return index < 0 ? 0 : index;
}

export function nextLoopMode(loop: MusicLoopMode): MusicLoopMode {
  const index = MUSIC_LOOP_MODES.indexOf(loop);
  return MUSIC_LOOP_MODES[(index + 1) % MUSIC_LOOP_MODES.length];
}

/** Keep only valid trackIds that have `unlock` metadata, deduplicated in order. */
export function normalizeUnlockedTracks(value: unknown): MusicTrackId[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<MusicTrackId>();
  const result: MusicTrackId[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !isMusicTrackId(item) || seen.has(item)) continue;
    const track = MUSIC_TRACKS.find((entry) => entry.id === item);
    if (!track?.unlock) continue;
    seen.add(item);
    result.push(track.id);
  }
  return result;
}

/** Whether a track is playable given the save slot's persisted `unlockedTracks`. */
export function isTrackUnlocked(
  trackId: MusicTrackId,
  unlockedTracks: readonly string[],
): boolean {
  const track = MUSIC_TRACKS.find((entry) => entry.id === trackId);
  if (!track) return false;
  if (!track.unlock) return true;
  return unlockedTracks.includes(track.id);
}

/**
 * Sync unlocked tracks against `level`: grants every track whose `unlock.level <= level`
 * and revokes tracks above the current level (e.g. after lowering the level via the
 * hidden modifier), so they disappear from the library again until re-earned.
 */
export function syncUnlockedTracks(
  currentUnlocked: readonly string[],
  level: number,
): { next: MusicTrackId[]; newlyUnlocked: MusicTrack[]; removed: MusicTrack[] } {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const currentSet = new Set(normalizeUnlockedTracks(currentUnlocked));
  const next: MusicTrackId[] = [];
  const newlyUnlocked: MusicTrack[] = [];
  const removed: MusicTrack[] = [];
  for (const track of MUSIC_TRACKS) {
    if (!track.unlock) continue;
    if (track.unlock.level <= safeLevel) {
      next.push(track.id);
      if (!currentSet.has(track.id)) newlyUnlocked.push(track);
    } else if (currentSet.has(track.id)) {
      removed.push(track);
    }
  }
  return { next, newlyUnlocked, removed };
}

/**
 * Tracks visible in UI lists/menus: hides locked `silent` easter-egg tracks while
 * keeping normal tracks, unlocked easter eggs, and all `milestone` tracks.
 */
export function visibleTracksFor(unlockedTracks: readonly string[]): MusicTrack[] {
  const unlockedSet = new Set(unlockedTracks);
  return MUSIC_TRACKS.filter((track) => {
    if (!track.unlock) return true;
    if (track.unlock.mode === 'milestone') return true;
    return unlockedSet.has(track.id);
  });
}

/** Number of playable tracks given the save slot's persisted `unlockedTracks`. */
export function unlockedTracksCount(unlockedTracks: readonly string[]): number {
  let count = 0;
  for (const track of MUSIC_TRACKS) {
    if (isTrackUnlocked(track.id, unlockedTracks)) count += 1;
  }
  return count;
}

/** First playable track id (prefers MUSIC_TRACK_DEFAULT when unlocked). */
export function firstUnlockedTrackId(unlockedTracks: readonly string[]): MusicTrackId {
  if (isTrackUnlocked(MUSIC_TRACK_DEFAULT, unlockedTracks)) return MUSIC_TRACK_DEFAULT;
  const first = MUSIC_TRACKS.find((track) => isTrackUnlocked(track.id, unlockedTracks));
  return first?.id ?? MUSIC_TRACKS[0].id;
}

/** Human-readable unlock condition derived dynamically from `TITLE_TIERS`. */
export function trackUnlockLabel(track: MusicTrack): string | null {
  if (!track.unlock) return null;
  const tierTitle = defaultTitleForLevel(track.unlock.level);
  return `${tierTitle}（Lv.${track.unlock.level}）解锁`;
}

export function defaultMusicState(): MusicState {
  return {
    trackId: MUSIC_TRACK_DEFAULT,
    status: 'idle',
    positionMs: 0,
    durationMs: musicTrackById(MUSIC_TRACK_DEFAULT).durationMs,
    volume: MUSIC_VOLUME_DEFAULT,
    muted: false,
    loop: MUSIC_LOOP_DEFAULT,
    randomPool: [...MUSIC_RANDOM_POOL_DEFAULT],
    unlockedTracks: [],
    error: null,
  };
}

export function isMusicAudioEvent(value: unknown): value is MusicAudioEvent {
  if (typeof value !== 'object' || value === null) return false;
  const event = value as Record<string, unknown>;
  return (
    isMusicTrackId(event.trackId) &&
    typeof event.type === 'string' &&
    (MUSIC_AUDIO_EVENT_TYPES as readonly string[]).includes(event.type) &&
    typeof event.positionMs === 'number' &&
    Number.isFinite(event.positionMs) &&
    typeof event.durationMs === 'number' &&
    Number.isFinite(event.durationMs)
  );
}
