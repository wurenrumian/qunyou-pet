import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  MUSIC_ERROR_TEXT,
  MUSIC_LOOP_DEFAULT,
  MUSIC_RANDOM_POOL_DEFAULT,
  MUSIC_TRACKS,
  MUSIC_TRACK_DEFAULT,
  MUSIC_VOLUME_DEFAULT,
  isMusicLoopMode,
  isMusicTrackId,
  musicTrackById,
  musicTrackIndex,
  normalizeMusicRandomPool,
  normalizeMusicVolume,
  type MusicAudioCommand,
  type MusicAudioEvent,
  type MusicLoopMode,
  type MusicState,
  type MusicStatus,
  type MusicTrackId,
} from '../shared/music';

export interface MusicPersisted {
  musicTrack: MusicTrackId;
  musicVolume: number;
  musicMuted: boolean;
  musicLoop: MusicLoopMode;
  musicRandomPool: MusicTrackId[];
}

export interface MusicControllerOptions {
  assetsDir: string;
  initial: MusicPersisted;
  /** Deliver a playback command to the pet renderer's <audio> element. */
  send: (command: MusicAudioCommand) => void;
  /** Push the latest music state to open panels (throttled for progress ticks). */
  onPanel: (state: MusicState) => void;
  /** Tray menu depends on track/status/loop; never call this for progress ticks. */
  onTray?: () => void;
  onPersist: () => void;
  onError?: (message: string) => void;
}

export interface MusicController {
  getState(): MusicState;
  getPersisted(): MusicPersisted;
  play(): void;
  pause(): void;
  toggle(): void;
  next(): void;
  prev(): void;
  /** Quick note button: pause while playing, otherwise pick a random track and play. */
  toggleRandom(): void;
  select(trackId: MusicTrackId): void;
  seek(positionMs: number): void;
  setVolume(volume: number): void;
  toggleMute(): void;
  setLoop(loop: MusicLoopMode): void;
  setRandomTrack(trackId: MusicTrackId, enabled: boolean): void;
  handleEvent(event: MusicAudioEvent): void;
  /** Re-send the pending play intent after the pet renderer finishes loading. */
  resyncRenderer(): void;
  /** Replace persisted music preferences on save-slot switch and stop active playback. */
  reload(next: MusicPersisted): void;
  dispose(): void;
}

const PROGRESS_PUSH_MS = 200;
const MAX_SEEK_MS = 24 * 60 * 60 * 1000;

export function createMusicController(options: MusicControllerOptions): MusicController {
  const musicDir = path.join(options.assetsDir, 'music');
  let trackId: MusicTrackId = MUSIC_TRACK_DEFAULT;
  let status: MusicStatus = 'idle';
  let positionMs = 0;
  let durationMs = musicTrackById(trackId).durationMs;
  let volume = MUSIC_VOLUME_DEFAULT;
  let muted = false;
  let loop: MusicLoopMode = MUSIC_LOOP_DEFAULT;
  let randomPool: MusicTrackId[] = [...MUSIC_RANDOM_POOL_DEFAULT];
  let error: string | null = null;
  let desiredPlaying = false;
  let disposed = false;
  let progressTimer: NodeJS.Timeout | null = null;
  let lastProgressPushAt = 0;

  function loadInitial(): void {
    trackId = isMusicTrackId(options.initial.musicTrack)
      ? options.initial.musicTrack
      : MUSIC_TRACK_DEFAULT;
    volume = normalizeMusicVolume(options.initial.musicVolume) ?? MUSIC_VOLUME_DEFAULT;
    muted = options.initial.musicMuted === true;
    loop = isMusicLoopMode(options.initial.musicLoop) ? options.initial.musicLoop : MUSIC_LOOP_DEFAULT;
    randomPool = normalizeMusicRandomPool(options.initial.musicRandomPool) ?? [
      ...MUSIC_RANDOM_POOL_DEFAULT,
    ];
    positionMs = 0;
    durationMs = musicTrackById(trackId).durationMs;
  }
  loadInitial();

  function srcFor(id: MusicTrackId): string {
    return pathToFileURL(path.join(musicDir, musicTrackById(id).file)).href;
  }

  function snapshot(): MusicState {
    return {
      trackId,
      status,
      positionMs: Math.max(0, Math.round(positionMs)),
      durationMs: Math.max(0, Math.round(durationMs)),
      volume,
      muted,
      loop,
      randomPool: [...randomPool],
      error,
    };
  }

  function pushPanel(): void {
    if (disposed) return;
    options.onPanel(snapshot());
  }

  function refreshTray(): void {
    if (disposed) return;
    options.onTray?.();
  }

  function clearProgressTimer(): void {
    if (progressTimer === null) return;
    clearTimeout(progressTimer);
    progressTimer = null;
  }

  function scheduleProgressPush(): void {
    if (disposed) return;
    const now = Date.now();
    const elapsed = now - lastProgressPushAt;
    if (elapsed >= PROGRESS_PUSH_MS) {
      lastProgressPushAt = now;
      pushPanel();
      return;
    }
    if (progressTimer !== null) return;
    progressTimer = setTimeout(() => {
      progressTimer = null;
      if (disposed) return;
      lastProgressPushAt = Date.now();
      pushPanel();
    }, PROGRESS_PUSH_MS - elapsed);
  }

  function sendPlay(startMs: number): void {
    options.send({
      type: 'play',
      trackId,
      src: srcFor(trackId),
      startMs: Math.max(0, Math.round(startMs)),
      volume,
      muted,
    });
  }

  function notifyTrayState(): void {
    pushPanel();
    refreshTray();
  }

  function switchTrack(nextId: MusicTrackId, autoplay: boolean): void {
    clearProgressTimer();
    lastProgressPushAt = 0;
    trackId = nextId;
    positionMs = 0;
    durationMs = musicTrackById(nextId).durationMs;
    error = null;
    if (autoplay) {
      desiredPlaying = true;
      status = 'loading';
      sendPlay(0);
      notifyTrayState();
    } else {
      desiredPlaying = false;
      options.send({ type: 'stop' });
      if (status === 'playing' || status === 'loading' || status === 'error') status = 'paused';
      notifyTrayState();
    }
    options.onPersist();
  }

  function play(): void {
    if (disposed) return;
    if (status === 'playing' || status === 'loading') return;
    desiredPlaying = true;
    const retry = status === 'error';
    if (retry) {
      positionMs = 0;
      error = null;
    }
    status = 'loading';
    sendPlay(positionMs);
    notifyTrayState();
  }

  function pause(): void {
    if (disposed) return;
    if (status === 'idle' || status === 'paused' || status === 'error') return;
    desiredPlaying = false;
    clearProgressTimer();
    options.send({ type: 'pause' });
    status = 'paused';
    notifyTrayState();
  }

  function toggle(): void {
    if (status === 'playing' || status === 'loading') pause();
    else play();
  }

  function step(delta: number): void {
    if (disposed) return;
    // From a failed track, skipping tries playback on the next one instead of going silent.
    const keepPlaying = status === 'playing' || status === 'loading' || status === 'error';
    const index = musicTrackIndex(trackId);
    const nextIndex = (index + delta + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    switchTrack(MUSIC_TRACKS[nextIndex].id, keepPlaying);
  }

  function toggleRandom(): void {
    if (disposed) return;
    if (status === 'playing' || status === 'loading') {
      pause();
      return;
    }
    const allowed = MUSIC_TRACKS.filter((track) => randomPool.includes(track.id));
    const candidates = allowed.length > 0 ? allowed : MUSIC_TRACKS;
    const others = candidates.filter((track) => track.id !== trackId);
    const pool = others.length > 0 ? others : candidates;
    const next = pool[Math.min(pool.length - 1, Math.floor(Math.random() * pool.length))];
    switchTrack(next.id, true);
  }

  function select(nextId: MusicTrackId): void {
    if (disposed || !isMusicTrackId(nextId)) return;
    if (nextId === trackId) {
      if (status !== 'playing' && status !== 'loading') play();
      return;
    }
    switchTrack(nextId, true);
  }

  function seek(ms: number): void {
    if (disposed || !Number.isFinite(ms)) return;
    const max = Math.min(MAX_SEEK_MS, durationMs > 0 ? durationMs : musicTrackById(trackId).durationMs);
    const next = Math.min(max, Math.max(0, Math.round(ms)));
    positionMs = next;
    if (status === 'playing' || status === 'paused' || status === 'loading') {
      options.send({ type: 'seek', positionMs: next });
    }
    pushPanel();
  }

  function setVolume(value: number): void {
    const next = normalizeMusicVolume(value);
    if (disposed || next === null) return;
    volume = next;
    if (volume > 0 && muted) muted = false;
    options.send({ type: 'volume', volume, muted });
    pushPanel();
    options.onPersist();
  }

  function toggleMute(): void {
    if (disposed) return;
    muted = !muted;
    options.send({ type: 'volume', volume, muted });
    pushPanel();
    options.onPersist();
  }

  function setLoop(next: MusicLoopMode): void {
    if (disposed || !isMusicLoopMode(next) || next === loop) return;
    loop = next;
    notifyTrayState();
    options.onPersist();
  }

  function setRandomTrack(targetId: MusicTrackId, enabled: boolean): void {
    if (disposed || !isMusicTrackId(targetId)) return;
    const nextSet = new Set<MusicTrackId>(randomPool);
    if (enabled) {
      if (nextSet.has(targetId)) return;
      nextSet.add(targetId);
    } else {
      if (!nextSet.has(targetId) || nextSet.size <= 1) return;
      nextSet.delete(targetId);
    }
    randomPool = MUSIC_TRACKS.map((track) => track.id).filter((id) => nextSet.has(id));
    pushPanel();
    options.onPersist();
  }

  function handleEnded(): void {
    clearProgressTimer();
    if (loop === 'one') {
      desiredPlaying = true;
      status = 'loading';
      positionMs = 0;
      error = null;
      sendPlay(0);
      notifyTrayState();
      return;
    }
    let nextId = trackId;
    if (loop === 'shuffle') {
      const others = MUSIC_TRACKS.filter((track) => track.id !== trackId);
      nextId = others.length > 0 ? others[Math.floor(Math.random() * others.length)].id : trackId;
    } else {
      const index = musicTrackIndex(trackId);
      nextId = MUSIC_TRACKS[(index + 1) % MUSIC_TRACKS.length].id;
    }
    switchTrack(nextId, true);
  }

  function handleEvent(event: MusicAudioEvent): void {
    if (disposed || event.trackId !== trackId) return;
    const duration = Number.isFinite(event.durationMs) && event.durationMs > 0
      ? event.durationMs
      : durationMs;
    const position = Number.isFinite(event.positionMs) ? Math.max(0, event.positionMs) : 0;
    switch (event.type) {
      case 'loading':
        // Main already knows; the actual 'playing' event confirms audio output.
        return;
      case 'playing': {
        if (!desiredPlaying) return;
        const changed = status !== 'playing';
        status = 'playing';
        error = null;
        positionMs = position;
        durationMs = duration;
        if (changed) notifyTrayState();
        else scheduleProgressPush();
        return;
      }
      case 'paused':
        if (desiredPlaying) return;
        positionMs = position;
        durationMs = duration;
        if (status === 'playing' || status === 'loading') {
          status = 'paused';
          notifyTrayState();
        } else {
          pushPanel();
        }
        return;
      case 'waiting':
        if (!desiredPlaying) return;
        if (status === 'playing') {
          status = 'loading';
          notifyTrayState();
        }
        return;
      case 'timeupdate':
      case 'duration':
        positionMs = position;
        durationMs = duration;
        scheduleProgressPush();
        return;
      case 'seeked':
        positionMs = position;
        durationMs = duration;
        pushPanel();
        return;
      case 'ended':
        if (!desiredPlaying) return;
        handleEnded();
        return;
      case 'error':
        if (!desiredPlaying && status !== 'loading') return;
        desiredPlaying = false;
        clearProgressTimer();
        status = 'error';
        error = MUSIC_ERROR_TEXT;
        positionMs = 0;
        notifyTrayState();
        options.onError?.(`track ${trackId} failed to load (${event.errorCode ?? 'unknown'})`);
        return;
    }
  }

  return {
    getState: snapshot,
    getPersisted: () => ({
      musicTrack: trackId,
      musicVolume: volume,
      musicMuted: muted,
      musicLoop: loop,
      musicRandomPool: [...randomPool],
    }),
    play,
    pause,
    toggle,
    next: () => step(1),
    prev: () => step(-1),
    toggleRandom,
    select,
    seek,
    setVolume,
    toggleMute,
    setLoop,
    setRandomTrack,
    handleEvent,
    resyncRenderer: () => {
      if (disposed) return;
      if (status === 'loading' || status === 'playing') sendPlay(positionMs);
    },
    reload: (next: MusicPersisted) => {
      if (disposed) return;
      desiredPlaying = false;
      clearProgressTimer();
      lastProgressPushAt = 0;
      options.send({ type: 'stop' });
      trackId = isMusicTrackId(next.musicTrack) ? next.musicTrack : MUSIC_TRACK_DEFAULT;
      volume = normalizeMusicVolume(next.musicVolume) ?? MUSIC_VOLUME_DEFAULT;
      muted = next.musicMuted === true;
      loop = isMusicLoopMode(next.musicLoop) ? next.musicLoop : MUSIC_LOOP_DEFAULT;
      randomPool = normalizeMusicRandomPool(next.musicRandomPool) ?? [
        ...MUSIC_RANDOM_POOL_DEFAULT,
      ];
      status = 'idle';
      positionMs = 0;
      durationMs = musicTrackById(trackId).durationMs;
      error = null;
      options.send({ type: 'volume', volume, muted });
      notifyTrayState();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      desiredPlaying = false;
      clearProgressTimer();
      options.send({ type: 'stop' });
      status = 'idle';
    },
  };
}
