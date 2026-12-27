import {
  MUSIC_RHYTHM_TRACK_ID,
  musicTrackById,
  type MusicTrackId,
} from '../shared/music';

export interface RhythmBounceOptions {
  pet: HTMLElement;
  sway: HTMLElement;
  shadow: HTMLElement;
  /** Actual audio playback position in ms (audio.currentTime * 1000). */
  getAudioTimeMs: () => number;
  /** True only while the pet is truly idle (no drag/charge/sleep/action/menu/dock...). */
  isIdle: () => boolean;
}

const rhythmTrack = musicTrackById(MUSIC_RHYTHM_TRACK_ID);
const BEAT_MS = rhythmTrack.rhythm?.beatMs ?? 461.7;
const BEAT_OFFSET_MS = rhythmTrack.rhythm?.beatOffsetMs ?? 86;

// One Q-bounce per measured kick: impact squash on the beat, spring up, land, settle.
const SWAY_FRAMES: Keyframe[] = [
  {
    offset: 0,
    transform: 'translate(0px, 1.5px) scale(1.09, 0.89)',
    easing: 'cubic-bezier(0.18, 0.72, 0.36, 1)',
  },
  {
    offset: 0.14,
    transform: 'translate(0px, -4px) scale(0.965, 1.06)',
    easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  },
  {
    offset: 0.42,
    transform: 'translate(0px, -13px) scale(0.94, 1.075)',
    easing: 'cubic-bezier(0.42, 0, 0.68, 0.62)',
  },
  {
    offset: 0.74,
    transform: 'translate(0px, 0px) scale(1.03, 0.965)',
    easing: 'ease-out',
  },
  {
    offset: 0.86,
    transform: 'translate(0px, 1.5px) scale(1.085, 0.895)',
    easing: 'cubic-bezier(0.25, 0.6, 0.35, 1)',
  },
  { offset: 1, transform: 'translate(0px, 0px) scale(1, 1)' },
];

// Ground shadow stays anchored and echoes the body's lift/squash on the same beat phase.
const SHADOW_FRAMES: Keyframe[] = [
  {
    offset: 0,
    transform: 'translate(0px, 0px) scale(1.14, 1.02)',
    opacity: 1,
    easing: 'cubic-bezier(0.18, 0.72, 0.36, 1)',
  },
  {
    offset: 0.14,
    transform: 'translate(0px, 0px) scale(0.94, 0.99)',
    opacity: 0.9,
    easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  },
  {
    offset: 0.42,
    transform: 'translate(0px, 0px) scale(0.78, 0.94)',
    opacity: 0.62,
    easing: 'cubic-bezier(0.42, 0, 0.68, 0.62)',
  },
  {
    offset: 0.74,
    transform: 'translate(0px, 0px) scale(1.02, 1)',
    opacity: 0.96,
    easing: 'ease-out',
  },
  {
    offset: 0.86,
    transform: 'translate(0px, 0px) scale(1.13, 1.02)',
    opacity: 1,
    easing: 'cubic-bezier(0.25, 0.6, 0.35, 1)',
  },
  { offset: 1, transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 },
];

/**
 * "邦友的酒" rhythm bounce. Runs two infinite WAAPI tracks (pig body + ground shadow) whose
 * local time is re-locked to audio.currentTime every animation frame, so the bounce follows the
 * real beat grid with no accumulated drift. Canceled immediately when audio is not actually
 * playing or the pet is busy; recreated at the current beat phase once idle again.
 * Respects prefers-reduced-motion (same intent as the panel's reduced-motion rule: no bounce).
 */
export class RhythmBounce {
  private audioPlaying = false;
  private trackId: MusicTrackId | null = null;
  private raf: number | null = null;
  private swayAnim: Animation | null = null;
  private shadowAnim: Animation | null = null;
  private disposed = false;
  private windowHidden = false;
  private reducedMotion = false;
  private readonly reducedMotionQuery: MediaQueryList;

  constructor(private readonly options: RhythmBounceOptions) {
    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.reducedMotionQuery.matches;
    this.reducedMotionQuery.addEventListener('change', this.onReducedMotionChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  /** Update from the <audio> element's real state (playing only after the 'playing' event). */
  setAudio(playing: boolean, trackId: MusicTrackId | null): void {
    if (this.audioPlaying === playing && this.trackId === trackId) return;
    this.audioPlaying = playing;
    this.trackId = trackId;
    this.refresh();
  }

  /** Electron keeps document.hidden false for hidden BrowserWindows; main reports hide/show. */
  setWindowHidden(hidden: boolean): void {
    if (this.windowHidden === hidden) return;
    this.windowHidden = hidden;
    this.refresh();
  }

  refresh(): void {
    if (this.disposed) {
      this.stopEverything();
      return;
    }
    if (this.shouldTrack()) {
      if (this.raf === null) this.raf = window.requestAnimationFrame(this.tick);
      return;
    }
    if (this.raf !== null) {
      window.cancelAnimationFrame(this.raf);
      this.raf = null;
    }
    this.stopAnimation();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.audioPlaying = false;
    this.trackId = null;
    this.stopEverything();
    this.reducedMotionQuery.removeEventListener('change', this.onReducedMotionChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    this.refresh();
  };

  private onVisibilityChange = (): void => {
    this.refresh();
  };

  private shouldTrack(): boolean {
    return (
      !this.disposed &&
      this.audioPlaying &&
      this.trackId === MUSIC_RHYTHM_TRACK_ID &&
      !this.reducedMotion &&
      !this.windowHidden &&
      !document.hidden
    );
  }

  private tick = (): void => {
    this.raf = null;
    if (!this.shouldTrack()) {
      this.stopAnimation();
      return;
    }
    if (this.options.isIdle()) this.ensureAnimation();
    else this.stopAnimation();
    if (this.swayAnim && this.shadowAnim) {
      const phaseMs = (((this.options.getAudioTimeMs() - BEAT_OFFSET_MS) % BEAT_MS) + BEAT_MS) % BEAT_MS;
      this.swayAnim.currentTime = phaseMs;
      this.shadowAnim.currentTime = phaseMs;
    }
    this.raf = window.requestAnimationFrame(this.tick);
  };

  private ensureAnimation(): void {
    if (this.swayAnim && this.shadowAnim) return;
    this.stopAnimation();
    try {
      const sway = this.options.sway.animate(SWAY_FRAMES, {
        duration: BEAT_MS,
        iterations: Infinity,
        easing: 'linear',
        fill: 'none',
      });
      sway.id = 'rhythm-sway';
      const shadow = this.options.shadow.animate(SHADOW_FRAMES, {
        duration: BEAT_MS,
        iterations: Infinity,
        easing: 'linear',
        fill: 'none',
      });
      shadow.id = 'rhythm-shadow';
      this.swayAnim = sway;
      this.shadowAnim = shadow;
      this.options.pet.classList.add('rhythm-bouncing');
    } catch {
      this.swayAnim = null;
      this.shadowAnim = null;
    }
  }

  private stopAnimation(): void {
    if (this.swayAnim) {
      try {
        this.swayAnim.cancel();
      } catch {
        // Already cancelled.
      }
      this.swayAnim = null;
    }
    if (this.shadowAnim) {
      try {
        this.shadowAnim.cancel();
      } catch {
        // Already cancelled.
      }
      this.shadowAnim = null;
    }
    this.options.pet.classList.remove('rhythm-bouncing');
  }

  private stopEverything(): void {
    if (this.raf !== null) {
      window.cancelAnimationFrame(this.raf);
      this.raf = null;
    }
    this.stopAnimation();
  }
}
