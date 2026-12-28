/** Built-in music library, rhythm grids and playback IPC types shared across processes. */

export type MusicTrackId =
  | 'yun-genshin'
  | 'bangyou-de-jiu'
  | 'chopin-nocturne-op9-no2'
  | 'never-gonna-give-you-up'
  | 'see-you-again'
  | 'kuxing-dongnanshan-2x'
  | 'hengshan-wanping'
  | 'peterparker69-music'
  | 'queen-road-east-instrumental';

export interface MusicRhythmSpec {
  bpm: number;
  /** Beat period in milliseconds. */
  beatMs: number;
  /** Time of the first kick/beat in the file, in milliseconds from track start. */
  beatOffsetMs: number;
}

export interface MusicTrack {
  id: MusicTrackId;
  title: string;
  artist: string;
  file: string;
  durationMs: number;
  rhythm: MusicRhythmSpec | null;
}

/** Titles and artists follow assets/music/README.md. */
export const MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    id: 'yun-genshin',
    title: '云原神',
    artist: '鹿喑、多多poi',
    file: 'yun-genshin.mp3',
    durationMs: 47780,
    rhythm: null,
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
    rhythm: { bpm: 129.95, beatMs: 461.7, beatOffsetMs: 86 },
  },
  {
    id: 'chopin-nocturne-op9-no2',
    title: '降E大调夜曲 Op.9 No.2',
    artist: '肖邦 · Rousseau',
    file: 'chopin-nocturne-op9-no2.mp3',
    durationMs: 267840,
    rhythm: null,
  },
  {
    id: 'never-gonna-give-you-up',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    file: 'never-gonna-give-you-up.mp3',
    durationMs: 211020,
    rhythm: null,
  },
  {
    id: 'see-you-again',
    title: 'See You Again',
    artist: 'Wiz Khalifa、Charlie Puth',
    file: 'see-you-again.mp3',
    durationMs: 225800,
    rhythm: null,
  },
  {
    id: 'kuxing-dongnanshan-2x',
    title: '苦行东南山（2倍速版）',
    artist: '殷正洋',
    file: 'kuxing-dongnanshan-2x.mp3',
    durationMs: 105841,
    rhythm: null,
  },
  {
    id: 'hengshan-wanping',
    title: '衡山路宛平路',
    artist: 'ChiliChill',
    file: 'hengshan-wanping.mp3',
    durationMs: 234100,
    rhythm: null,
  },
  {
    id: 'peterparker69-music',
    title: 'music',
    artist: 'Peterparker69、Jeter',
    file: 'peterparker69-music.mp3',
    durationMs: 137002,
    rhythm: null,
  },
  {
    id: 'queen-road-east-instrumental',
    title: '皇后大道东（伴奏）',
    artist: '罗大佑',
    file: 'queen-road-east-instrumental.mp3',
    durationMs: 235300,
    rhythm: null,
  },
];

export const MUSIC_RHYTHM_TRACK_ID: MusicTrackId = 'bangyou-de-jiu';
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
export const MUSIC_RANDOM_POOL_DEFAULT: readonly MusicTrackId[] = MUSIC_TRACKS.map((track) => track.id);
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

export function isMusicStatus(value: unknown): value is MusicStatus {
  return (
    value === 'idle' ||
    value === 'loading' ||
    value === 'playing' ||
    value === 'paused' ||
    value === 'error'
  );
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
