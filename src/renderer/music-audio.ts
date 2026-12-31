import type {
  MusicAudioCommand,
  MusicAudioEventType,
  MusicTrackId,
  PetApi,
} from '../shared/types';

type PlaybackListener = (playing: boolean, trackId: MusicTrackId | null) => void;
type PlayCommand = Extract<MusicAudioCommand, { type: 'play' }>;

const REPORT_INTERVAL_MS = 200;

/**
 * Owns the pet renderer's single <audio> element. Main issues intent commands (play / pause /
 * seek / volume / stop); this class reports what the element is actually doing so main can tell
 * "playing" from paused/loading/switching and the rhythm bounce only runs on real playback.
 */
export class RendererMusicAudio {
  private readonly audio: HTMLAudioElement;
  private currentTrackId: MusicTrackId | null = null;
  private currentSrc = '';
  private playing = false;
  private pendingPlay = false;
  private pendingSeekMs: number | null = null;
  private loadToken = 0;
  private reportTimer: number | null = null;
  private disposed = false;
  private baseVolume = 1;
  private duckFactor = 1;
  private duckTimer: number | null = null;

  constructor(
    private readonly api: PetApi,
    private readonly onPlayback: PlaybackListener,
    private readonly onSeeked?: () => void,
    private readonly onError?: () => void,
  ) {
    const el = document.getElementById('music-audio');
    if (!(el instanceof HTMLAudioElement)) throw new Error('missing #music-audio');
    this.audio = el;
    this.audio.preload = 'auto';

    this.audio.addEventListener('loadstart', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.setPlaying(false);
      this.emit('loading');
    });
    this.audio.addEventListener('loadedmetadata', () => {
      if (!this.currentTrackId || this.disposed) return;
      if (this.pendingSeekMs !== null) {
        const targetMs = this.pendingSeekMs;
        this.pendingSeekMs = null;
        this.writeCurrentTime(targetMs);
      }
      this.emit('duration');
      if (this.pendingPlay) {
        this.pendingPlay = false;
        this.tryPlay();
      }
    });
    this.audio.addEventListener('playing', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.setPlaying(true);
      this.startReportTimer();
      this.emit('playing');
    });
    this.audio.addEventListener('waiting', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.setPlaying(false);
      this.emit('waiting');
    });
    this.audio.addEventListener('stalled', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.setPlaying(false);
      this.emit('waiting');
    });
    this.audio.addEventListener('pause', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.setPlaying(false);
      this.stopReportTimer();
      this.emit('paused');
    });
    this.audio.addEventListener('ended', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.setPlaying(false);
      this.stopReportTimer();
      this.emit('ended');
    });
    this.audio.addEventListener('error', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.pendingPlay = false;
      this.setPlaying(false);
      this.stopReportTimer();
      this.emit('error', this.audio.error?.code ?? 0);
    });
    this.audio.addEventListener('seeked', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.onSeeked?.();
      this.emit('seeked');
    });
    this.audio.addEventListener('durationchange', () => {
      if (!this.currentTrackId || this.disposed) return;
      this.emit('duration');
    });
  }

  handleCommand(command: MusicAudioCommand): void {
    if (this.disposed) return;
    switch (command.type) {
      case 'play':
        this.play(command);
        break;
      case 'pause':
        this.pause();
        break;
      case 'seek':
        this.seek(command.positionMs);
        break;
      case 'volume':
        this.applyVolume(command.volume, command.muted);
        break;
      case 'stop':
        this.stop();
        break;
    }
  }

  /** Current playback position in ms, used by the rhythm bounce to lock its beat phase. */
  getPositionMs(): number {
    const time = this.audio.currentTime;
    return Number.isFinite(time) ? Math.max(0, time * 1000) : 0;
  }

  /** Briefly soften BGM while a short pig voice clip plays, then restore cleanly. */
  duck(factor = 0.62, durationMs = 900): void {
    if (this.disposed || !this.playing) return;
    const clamped = Math.min(1, Math.max(0.2, factor));
    this.duckFactor = clamped;
    this.syncAudioVolume();
    if (this.duckTimer !== null) window.clearTimeout(this.duckTimer);
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = null;
      this.duckFactor = 1;
      this.syncAudioVolume();
    }, Math.max(250, Math.min(3000, durationMs)));
  }

  /** Restore full BGM volume immediately (e.g. when the voice clip ends). */
  unduck(): void {
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    if (this.duckFactor === 1) return;
    this.duckFactor = 1;
    this.syncAudioVolume();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unduck();
    this.loadToken += 1;
    this.pendingPlay = false;
    this.pendingSeekMs = null;
    this.currentTrackId = null;
    this.currentSrc = '';
    this.playing = false;
    this.stopReportTimer();
    try {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    } catch {
      // Window tearing down.
    }
    this.onPlayback(false, null);
  }

  private play(command: PlayCommand): void {
    this.applyVolume(command.volume, command.muted);
    const targetMs = Number.isFinite(command.startMs) ? Math.max(0, command.startMs) : 0;
    const sameSource =
      this.currentTrackId === command.trackId &&
      this.currentSrc === command.src &&
      this.audio.readyState >= 1 &&
      !this.audio.error;
    if (!sameSource) {
      this.loadToken += 1;
      this.currentTrackId = command.trackId;
      this.currentSrc = command.src;
      this.pendingSeekMs = targetMs > 0 ? targetMs : null;
      this.pendingPlay = true;
      this.setPlaying(false);
      this.stopReportTimer();
      this.onPlayback(this.playing, this.currentTrackId);
      this.emit('loading');
      this.audio.src = command.src;
      this.audio.load();
      return;
    }
    const currentMs = this.getPositionMs();
    if (this.audio.ended || Math.abs(currentMs - targetMs) > 400) {
      this.writeCurrentTime(targetMs);
    }
    this.tryPlay();
  }

  private pause(): void {
    this.pendingPlay = false;
    if (!this.audio.paused) this.audio.pause();
  }

  private seek(positionMs: number): void {
    if (!this.currentTrackId) return;
    const target = Number.isFinite(positionMs) ? Math.max(0, positionMs) : 0;
    if (this.audio.readyState < 1) {
      this.pendingSeekMs = target;
      return;
    }
    this.writeCurrentTime(target);
  }

  private writeCurrentTime(targetMs: number): void {
    try {
      const duration = this.audio.duration;
      const maxSeconds = Number.isFinite(duration) && duration > 0 ? duration : targetMs / 1000;
      this.audio.currentTime = Math.min(Math.max(0, targetMs / 1000), maxSeconds);
    } catch {
      this.pendingSeekMs = targetMs;
    }
  }

  private syncAudioVolume(): void {
    this.audio.volume = Math.min(1, Math.max(0, this.baseVolume * this.duckFactor));
  }

  private applyVolume(volume: number, muted: boolean): void {
    const normalized = Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) / 100 : 1;
    this.baseVolume = normalized;
    this.syncAudioVolume();
    this.audio.muted = !!muted;
  }

  private tryPlay(): void {
    if (this.disposed || !this.currentTrackId) return;
    const token = this.loadToken;
    let result: Promise<void> | undefined;
    try {
      result = this.audio.play();
    } catch (error) {
      this.handlePlayFailure(error, token);
      return;
    }
    if (result) {
      result.catch((error: unknown) => this.handlePlayFailure(error, token));
    }
  }

  private handlePlayFailure(error: unknown, token: number): void {
    if (this.disposed || token !== this.loadToken) return;
    const name = (error as { name?: string } | null)?.name ?? '';
    // A pause / newer load interrupts play() with AbortError: that is not a failure.
    if (name === 'AbortError') return;
    this.pendingPlay = false;
    this.setPlaying(false);
    this.stopReportTimer();
    this.emit('error', name === 'NotAllowedError' ? 1 : 4);
    this.onError?.();
  }

  private stop(): void {
    this.loadToken += 1;
    this.pendingPlay = false;
    this.pendingSeekMs = null;
    this.currentTrackId = null;
    this.currentSrc = '';
    this.playing = false;
    this.stopReportTimer();
    try {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    } catch {
      // Ignore teardown errors.
    }
    this.onPlayback(false, null);
  }

  private startReportTimer(): void {
    this.stopReportTimer();
    this.reportTimer = window.setInterval(() => {
      if (!this.playing || !this.currentTrackId) return;
      this.emit('timeupdate');
    }, REPORT_INTERVAL_MS);
  }

  private stopReportTimer(): void {
    if (this.reportTimer === null) return;
    window.clearInterval(this.reportTimer);
    this.reportTimer = null;
  }

  private setPlaying(next: boolean): void {
    if (this.playing === next) return;
    this.playing = next;
    this.onPlayback(next, this.currentTrackId);
  }

  private emit(type: MusicAudioEventType, errorCode?: number): void {
    if (!this.currentTrackId || this.disposed) return;
    const duration = this.audio.duration;
    this.api.musicEvent({
      type,
      trackId: this.currentTrackId,
      positionMs: Math.max(0, Math.round(this.getPositionMs())),
      durationMs:
        Number.isFinite(duration) && duration > 0 ? Math.round(duration * 1000) : 0,
      ...(errorCode !== undefined ? { errorCode } : {}),
    });
  }
}
