import {
  musicTrackById,
  type MusicHoofDance,
  type MusicTrackId,
} from '../shared/music';

export type HoofTarget = 'a' | 'b' | 'both';
export type HoofStepKind = 'tap' | 'lift' | 'stomp' | 'double';

export interface HoofBeatStep {
  target: HoofTarget;
  kind: HoofStepKind;
  /** Fraction of the beat period spent animating this step (kept < 1 so consecutive beats never overlap). */
  durationRatio: number;
}

export interface HoofDanceGrid {
  trackId: MusicTrackId;
  style: MusicHoofDance;
  beatMs: number;
  beatOffsetMs: number;
}

export interface BeatSchedule {
  beatIndex: number;
  delayMs: number;
}

export interface MusicHoofControllerOptions {
  pet: HTMLElement;
  hoofA: Element | null;
  hoofB: Element | null;
  /** Actual audio playback position in ms (audio.currentTime * 1000). */
  getAudioTimeMs: () => number;
  /** True when the pig is allowed to play beat-locked hoof choreography (settings panel open is allowed). */
  isAllowed: () => boolean;
}

/** Beat-aligned trigger tolerance so slight timer jitter does not skip an imminent downbeat. */
const BEAT_FIRE_EARLY_MS = 18;
/** Minimum reschedule gap to avoid tight loops if the audio clock momentarily stalls. */
const MIN_DELAY_MS = 16;
const MIN_STEP_MS = 170;
const MAX_STEP_MS = 440;

/**
 * Resolve the choreographed step for a given beat index:
 * - `rickroll`: breezy Rick Astley alternating left-right light step/tap.
 * - `ymca`: playful Trump YMCA 8-beat phrase mixing alternating diagonal lift/stomp
 *   with synchronous double-hoof emphatic stomps on beats 4 and 7.
 */
export function hoofStepForBeat(style: MusicHoofDance, beatIndex: number): HoofBeatStep {
  const index = ((Math.trunc(beatIndex) % 8) + 8) % 8;
  if (style === 'rickroll') {
    return {
      target: index % 2 === 0 ? 'a' : 'b',
      kind: 'tap',
      durationRatio: 0.72,
    };
  }
  switch (index) {
    case 0:
      return { target: 'a', kind: 'lift', durationRatio: 0.78 };
    case 1:
      return { target: 'b', kind: 'lift', durationRatio: 0.78 };
    case 2:
      return { target: 'a', kind: 'lift', durationRatio: 0.78 };
    case 3:
      return { target: 'b', kind: 'lift', durationRatio: 0.78 };
    case 4:
      return { target: 'both', kind: 'double', durationRatio: 0.82 };
    case 5:
      return { target: 'a', kind: 'stomp', durationRatio: 0.76 };
    case 6:
      return { target: 'b', kind: 'stomp', durationRatio: 0.76 };
    default:
      return { target: 'both', kind: 'double', durationRatio: 0.82 };
  }
}

/** Compute the step duration in ms clamped to a crisp readable envelope. */
export function hoofStepDurationMs(beatMs: number, step: HoofBeatStep): number {
  const raw = Math.round(beatMs * step.durationRatio);
  return Math.max(MIN_STEP_MS, Math.min(MAX_STEP_MS, raw));
}

/**
 * Compositor-only WAAPI keyframes for a single front hoof (`.front-hoof` already pivots at 50% 6%).
 * Pure transform values keep the choreography crisp, clone-safe, and harmonious with RhythmBounce.
 */
export function hoofKeyframesForStep(
  style: MusicHoofDance,
  step: HoofBeatStep,
  hoof: 'a' | 'b',
): Keyframe[] {
  const side = hoof === 'a' ? -1 : 1;
  if (style === 'rickroll') {
    // Classic light Rick Astley side-step tap: quick buoyant lift, jaunty tilt, soft toe-point landing.
    return [
      {
        offset: 0,
        transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)',
        easing: 'cubic-bezier(0.22, 0.72, 0.35, 1)',
      },
      {
        offset: 0.28,
        transform: `translate(${(side * 1.6).toFixed(1)}px, -6px) rotate(${side * 14}deg) scaleY(0.96)`,
        easing: 'cubic-bezier(0.55, 0, 0.85, 0.35)',
      },
      {
        offset: 0.56,
        transform: `translate(${(side * 0.4).toFixed(1)}px, 1.5px) rotate(${-side * 3}deg) scaleY(0.93)`,
        easing: 'cubic-bezier(0.22, 0.8, 0.35, 1)',
      },
      {
        offset: 0.76,
        transform: `translate(0px, -1.2px) rotate(${side * 2.5}deg) scaleY(1.01)`,
        easing: 'ease-out',
      },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)' },
    ];
  }

  if (step.kind === 'double') {
    // Synchronous double-hoof Trump YMCA punch-stomp: higher symmetric lift + firm rhythmic thud.
    return [
      {
        offset: 0,
        transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)',
        easing: 'cubic-bezier(0.22, 0.72, 0.35, 1)',
      },
      {
        offset: 0.26,
        transform: `translate(${(side * 1.4).toFixed(1)}px, -9.2px) rotate(${side * 10}deg) scaleY(0.96)`,
        easing: 'cubic-bezier(0.55, 0, 0.85, 0.35)',
      },
      {
        offset: 0.52,
        transform: `translate(0px, 3px) rotate(${-side * 2}deg) scaleY(0.87)`,
        easing: 'cubic-bezier(0.22, 0.8, 0.35, 1)',
      },
      {
        offset: 0.72,
        transform: `translate(0px, -1.8px) rotate(${side * 2}deg) scaleY(1.02)`,
        easing: 'ease-out',
      },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)' },
    ];
  }

  if (step.kind === 'lift') {
    // Exaggerated diagonal lift-and-stomp alternating left/right.
    return [
      {
        offset: 0,
        transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)',
        easing: 'cubic-bezier(0.22, 0.72, 0.35, 1)',
      },
      {
        offset: 0.3,
        transform: `translate(${(side * 2.4).toFixed(1)}px, -8.8px) rotate(${side * 19}deg) scaleY(0.95)`,
        easing: 'cubic-bezier(0.55, 0, 0.85, 0.35)',
      },
      {
        offset: 0.58,
        transform: `translate(${(side * 0.2).toFixed(1)}px, 2.5px) rotate(${-side * 3.5}deg) scaleY(0.9)`,
        easing: 'cubic-bezier(0.22, 0.8, 0.35, 1)',
      },
      {
        offset: 0.78,
        transform: `translate(0px, -1.4px) rotate(${side * 2}deg) scaleY(1.01)`,
        easing: 'ease-out',
      },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)' },
    ];
  }

  // Snappy stomp beat.
  return [
    {
      offset: 0,
      transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)',
      easing: 'cubic-bezier(0.22, 0.72, 0.35, 1)',
    },
    {
      offset: 0.28,
      transform: `translate(${(side * 0.8).toFixed(1)}px, -7.2px) rotate(${side * 7}deg) scaleY(0.97)`,
      easing: 'cubic-bezier(0.55, 0, 0.85, 0.35)',
    },
    {
      offset: 0.54,
      transform: 'translate(0px, 2.8px) rotate(0deg) scaleY(0.89)',
      easing: 'cubic-bezier(0.22, 0.8, 0.35, 1)',
    },
    {
      offset: 0.76,
      transform: 'translate(0px, -1.1px) rotate(0deg) scaleY(1.01)',
      easing: 'ease-out',
    },
    { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scaleY(1)' },
  ];
}

/**
 * Given the live audio position (ms) and track beat grid, return the next beat index and delay (ms).
 * Uses `lastFiredBeatIndex` so a beat that already fired is never re-triggered when waking early.
 */
export function computeNextBeatSchedule(
  audioTimeMs: number,
  beatMs: number,
  beatOffsetMs: number,
  lastFiredBeatIndex: number | null,
): BeatSchedule {
  const rel = audioTimeMs - beatOffsetMs;
  const floorIndex = Math.floor(rel / beatMs);
  let targetIndex = floorIndex + 1;

  // On initial start / after seek, if we just crossed a beat recently, let the very next upcoming
  // beat fire cleanly; if we are within BEAT_FIRE_EARLY_MS before the next beat, fire immediately.
  if (lastFiredBeatIndex !== null && targetIndex <= lastFiredBeatIndex) {
    targetIndex = lastFiredBeatIndex + 1;
  }

  const targetTimeMs = beatOffsetMs + targetIndex * beatMs;
  const rawDelay = targetTimeMs - audioTimeMs;
  if (rawDelay <= BEAT_FIRE_EARLY_MS && lastFiredBeatIndex !== targetIndex) {
    return { beatIndex: targetIndex, delayMs: 0 };
  }
  return {
    beatIndex: targetIndex,
    delayMs: Math.max(MIN_DELAY_MS, Math.round(rawDelay)),
  };
}

/**
 * Audio-clock-driven front-hoof choreography controller for tracks with `behavior.hoofDance`.
 *
 * Uses one event-scheduled `setTimeout` locked to the next beat from `audio.currentTime * 1000`
 * (zero idle rAF polling). Immediately cancels active hoof WAAPI animations on pause, track switch,
 * track end, sleep, drag, action overlay, dock, window hide, or reduced-motion.
 */
export class MusicHoofController {
  private audioPlaying = false;
  private trackId: MusicTrackId | null = null;
  private activeGrid: HoofDanceGrid | null = null;
  private nextTimer: number | null = null;
  private lastFiredBeatIndex: number | null = null;
  private animations = new Map<Element, Animation>();
  private running = false;
  private windowHidden = false;
  private reducedMotion = false;
  private disposed = false;
  private refreshQueued = false;
  private readonly reducedMotionQuery: MediaQueryList | null;

  constructor(private readonly options: MusicHoofControllerOptions) {
    const query =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotionQuery = query;
    this.reducedMotion = query?.matches ?? false;
    query?.addEventListener('change', this.onReducedMotionChange);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  /** True while this controller actively owns the front hooves (manual followKeyboard should skip them). */
  isActive(): boolean {
    return this.running && !this.disposed;
  }

  /** Update from the <audio> element's real playback state. */
  setAudio(playing: boolean, trackId: MusicTrackId | null): void {
    if (this.audioPlaying === playing && this.trackId === trackId) return;
    const trackChanged = this.trackId !== trackId;
    this.audioPlaying = playing;
    this.trackId = trackId;
    if (!playing || trackId === null || trackChanged) {
      this.stopChoreography();
    }
    this.refresh();
  }

  /** Electron reports window hide/show separately because document.hidden may remain false. */
  setWindowHidden(hidden: boolean): void {
    if (this.windowHidden === hidden) return;
    this.windowHidden = hidden;
    if (hidden) this.stopChoreography();
    this.refresh();
  }

  /** Coalesced state re-evaluation (safe to call from chrome/panel/idle transitions). */
  refresh(): void {
    if (this.disposed) {
      this.stopChoreography();
      return;
    }
    if (this.refreshQueued) return;
    this.refreshQueued = true;
    queueMicrotask(() => {
      this.refreshQueued = false;
      this.syncNow();
    });
  }

  /** Synchronously stop and cancel all running hoof WAAPI animations (before actions/drag/sleep). */
  suspend(): void {
    this.refreshQueued = false;
    this.stopChoreography();
  }

  /** Re-anchor scheduling immediately after an audio seek. */
  resync(): void {
    if (this.disposed || !this.audioPlaying || !this.trackId) return;
    this.lastFiredBeatIndex = null;
    this.clearTimer();
    this.cancelAnimations();
    this.syncNow();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.audioPlaying = false;
    this.trackId = null;
    this.stopChoreography();
    this.reducedMotionQuery?.removeEventListener('change', this.onReducedMotionChange);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  private onReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    if (this.reducedMotion) this.stopChoreography();
    this.refresh();
  };

  private onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.stopChoreography();
    }
    this.refresh();
  };

  private resolveGrid(): HoofDanceGrid | null {
    if (!this.trackId) return null;
    const track = musicTrackById(this.trackId);
    const style = track.behavior?.hoofDance;
    const rhythm = track.rhythm;
    if (!style || !rhythm || !Number.isFinite(rhythm.beatMs) || rhythm.beatMs <= 0) {
      return null;
    }
    return {
      trackId: this.trackId,
      style,
      beatMs: rhythm.beatMs,
      beatOffsetMs: rhythm.beatOffsetMs,
    };
  }

  private canRun(): boolean {
    const docHidden = typeof document !== 'undefined' && document.hidden;
    return (
      !this.disposed &&
      this.audioPlaying &&
      !this.reducedMotion &&
      !this.windowHidden &&
      !docHidden &&
      this.resolveGrid() !== null &&
      this.options.isAllowed()
    );
  }

  private syncNow(): void {
    if (!this.canRun()) {
      this.stopChoreography();
      return;
    }
    const grid = this.resolveGrid();
    if (!grid) {
      this.stopChoreography();
      return;
    }
    if (
      !this.activeGrid ||
      this.activeGrid.trackId !== grid.trackId ||
      this.activeGrid.style !== grid.style ||
      this.activeGrid.beatMs !== grid.beatMs ||
      this.activeGrid.beatOffsetMs !== grid.beatOffsetMs
    ) {
      this.stopChoreography();
      this.activeGrid = grid;
    }
    if (!this.running) {
      this.running = true;
      this.options.pet.classList.add('music-hooves-on');
    }
    if (this.nextTimer === null) {
      this.scheduleNext(grid);
    }
  }

  private scheduleNext(grid: HoofDanceGrid): void {
    this.clearTimer();
    const audioMs = this.options.getAudioTimeMs();
    const schedule = computeNextBeatSchedule(
      audioMs,
      grid.beatMs,
      grid.beatOffsetMs,
      this.lastFiredBeatIndex,
    );
    const win = typeof window !== 'undefined' ? window : globalThis;
    this.nextTimer = win.setTimeout(() => {
      this.nextTimer = null;
      this.onBeatTick(grid, schedule.beatIndex);
    }, schedule.delayMs) as unknown as number;
  }

  private onBeatTick(grid: HoofDanceGrid, scheduledIndex: number): void {
    if (!this.canRun()) {
      this.stopChoreography();
      return;
    }
    const currentGrid = this.resolveGrid();
    if (!currentGrid || currentGrid.trackId !== grid.trackId) {
      this.stopChoreography();
      return;
    }
    const audioMs = this.options.getAudioTimeMs();
    const expectedTimeMs = currentGrid.beatOffsetMs + scheduledIndex * currentGrid.beatMs;
    // If playback jumped forward (seek / stall) significantly, resync index directly to live audio.
    let beatIndex = scheduledIndex;
    const driftMs = audioMs - expectedTimeMs;
    if (driftMs < -currentGrid.beatMs * 0.45) {
      // Early wakeup (or seeked backward): wait cleanly for the exact beat time.
      this.lastFiredBeatIndex = Math.floor((audioMs - currentGrid.beatOffsetMs) / currentGrid.beatMs);
      this.scheduleNext(currentGrid);
      return;
    }
    if (driftMs > currentGrid.beatMs * 0.65) {
      beatIndex = Math.floor((audioMs - currentGrid.beatOffsetMs) / currentGrid.beatMs);
    }
    this.lastFiredBeatIndex = beatIndex;
    const step = hoofStepForBeat(currentGrid.style, beatIndex);
    this.playStep(currentGrid.style, step, hoofStepDurationMs(currentGrid.beatMs, step));
    this.scheduleNext(currentGrid);
  }

  private playStep(style: MusicHoofDance, step: HoofBeatStep, durationMs: number): void {
    const targets: Array<{ el: Element | null; hoof: 'a' | 'b' }> =
      step.target === 'both'
        ? [
            { el: this.options.hoofA, hoof: 'a' },
            { el: this.options.hoofB, hoof: 'b' },
          ]
        : step.target === 'a'
          ? [{ el: this.options.hoofA, hoof: 'a' }]
          : [{ el: this.options.hoofB, hoof: 'b' }];

    for (const { el, hoof } of targets) {
      if (!el || typeof el.animate !== 'function') continue;
      this.cancelHoofAnimation(el);
      try {
        const anim = el.animate(hoofKeyframesForStep(style, step, hoof), {
          duration: durationMs,
          easing: 'linear',
          fill: 'none',
        });
        anim.id = `music-hoof-${style}-${step.kind}-${hoof}`;
        this.animations.set(el, anim);
        anim.addEventListener('finish', () => {
          if (this.animations.get(el) === anim) this.animations.delete(el);
        });
      } catch {
        // Element detached or animation unsupported in test stub.
      }
    }
  }

  private cancelHoofAnimation(el: Element): void {
    const existing = this.animations.get(el);
    if (!existing) return;
    this.animations.delete(el);
    try {
      existing.cancel();
    } catch {
      // Already cancelled or finished.
    }
  }

  private cancelAnimations(): void {
    for (const anim of this.animations.values()) {
      try {
        anim.cancel();
      } catch {
        // Already cancelled or finished.
      }
    }
    this.animations.clear();
  }

  private clearTimer(): void {
    if (this.nextTimer === null) return;
    const win = typeof window !== 'undefined' ? window : globalThis;
    win.clearTimeout(this.nextTimer);
    this.nextTimer = null;
  }

  private stopChoreography(): void {
    this.clearTimer();
    this.cancelAnimations();
    this.activeGrid = null;
    this.lastFiredBeatIndex = null;
    if (this.running) {
      this.running = false;
      this.options.pet.classList.remove('music-hooves-on');
    }
  }
}
