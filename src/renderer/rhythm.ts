import { musicTrackById, type MusicRhythmSpec, type MusicTrackId } from '../shared/music';

export interface RhythmBounceOptions {
  pet: HTMLElement;
  sway: HTMLElement;
  shadow: HTMLElement;
  /** Actual audio playback position in ms (audio.currentTime * 1000). */
  getAudioTimeMs: () => number;
  /** True only while the pet is truly idle (no drag/charge/sleep/action/menu/dock...). */
  isIdle: () => boolean;
}

interface ActiveGrid {
  trackId: MusicTrackId;
  style: 'bounce' | 'gentle';
  periodMs: number;
  beatMs: number;
  beatOffsetMs: number;
}

/** Periodic drift audit (audio clock vs document timeline) while the compositor animation runs. */
const SYNC_CHECK_INTERVAL_MS = 650;
const SYNC_TOLERANCE_MS = 35;
/** Drift beyond this is treated as a real discontinuity (seek/stall) and re-anchored immediately. */
const SYNC_HARD_RESYNC_MS = 180;
/** Moderate drift is corrected in small startTime nudges per audit tick so no pose ever snaps. */
const SYNC_MAX_STEP_MS = 10;
/** When resuming from an action, start immediately if already this close to a neutral beat point. */
const RESUME_SNAP_EPSILON_MS = 55;

// "邦友的酒" Q-bounce: starts & ends cleanly at neutral rest (0, 0, scale 1) so the loop wraps
// with zero beat-boundary twitch and resumes seamlessly after hop/actions.
const SWAY_FRAMES: Keyframe[] = [
  {
    offset: 0,
    transform: 'translate(0px, 0px) scale(1, 1)',
    easing: 'cubic-bezier(0.22, 0.72, 0.38, 1)',
  },
  {
    offset: 0.08,
    transform: 'translate(0px, 1.5px) scale(1.085, 0.895)',
    easing: 'cubic-bezier(0.18, 0.72, 0.36, 1)',
  },
  {
    offset: 0.2,
    transform: 'translate(0px, -4.5px) scale(0.965, 1.06)',
    easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  },
  {
    offset: 0.46,
    transform: 'translate(0px, -13px) scale(0.94, 1.075)',
    easing: 'cubic-bezier(0.42, 0, 0.68, 0.62)',
  },
  {
    offset: 0.76,
    transform: 'translate(0px, 0.5px) scale(1.03, 0.965)',
    easing: 'ease-out',
  },
  {
    offset: 0.88,
    transform: 'translate(0px, 1.4px) scale(1.07, 0.91)',
    easing: 'cubic-bezier(0.25, 0.6, 0.35, 1)',
  },
  { offset: 1, transform: 'translate(0px, 0px) scale(1, 1)' },
];

// Ground shadow stays anchored and echoes the body's lift/squash on the exact same beat phase.
const SHADOW_FRAMES: Keyframe[] = [
  {
    offset: 0,
    transform: 'translate(0px, 0px) scale(1, 1)',
    opacity: 1,
    easing: 'cubic-bezier(0.22, 0.72, 0.38, 1)',
  },
  {
    offset: 0.08,
    transform: 'translate(0px, 0px) scale(1.13, 1.02)',
    opacity: 1,
    easing: 'cubic-bezier(0.18, 0.72, 0.36, 1)',
  },
  {
    offset: 0.2,
    transform: 'translate(0px, 0px) scale(0.94, 0.99)',
    opacity: 0.9,
    easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  },
  {
    offset: 0.46,
    transform: 'translate(0px, 0px) scale(0.78, 0.94)',
    opacity: 0.62,
    easing: 'cubic-bezier(0.42, 0, 0.68, 0.62)',
  },
  {
    offset: 0.76,
    transform: 'translate(0px, 0px) scale(1.02, 1)',
    opacity: 0.96,
    easing: 'ease-out',
  },
  {
    offset: 0.88,
    transform: 'translate(0px, 0px) scale(1.11, 1.015)',
    opacity: 1,
    easing: 'cubic-bezier(0.25, 0.6, 0.35, 1)',
  },
  { offset: 1, transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 },
];

// Gentle natural sway for every other track: starts, mid-crosses (0.5), and ends at exact
// neutral rest (0, 0, 0deg, scale 1) with a soft right/left lean over two beats.
const GENTLE_SWAY_FRAMES: Keyframe[] = [
  {
    offset: 0,
    transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)',
    easing: 'ease-in-out',
  },
  {
    offset: 0.25,
    transform: 'translate(0px, -1.6px) rotate(2.2deg) scale(0.994, 1.012)',
    easing: 'ease-in-out',
  },
  {
    offset: 0.5,
    transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)',
    easing: 'ease-in-out',
  },
  {
    offset: 0.75,
    transform: 'translate(0px, -1.6px) rotate(-2.2deg) scale(0.994, 1.012)',
    easing: 'ease-in-out',
  },
  { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
];

// --- Halo headroom clamp -------------------------------------------------------
// The halo accessory sits near the top of the 220px stage. Vertical hop/bounce frames
// scale about the ground pivot, which pushes the halo above the window top and clips it.
// When the halo is worn we damp the upward half of each frame just enough to keep the
// halo's top edge (including the headphones lift and float bob) inside the stage.
const HALO_TOP_REST_PX = 23.16;
const SWAY_PIVOT_Y_PX = 185;
const HALO_FLOAT_PX = 2.5;
const HALO_HEADPHONES_SHIFT_PX = 7.64;
const HALO_SAFE_TOP_PX = 4;

export function dampFramesForHalo(
  frames: readonly Keyframe[],
  headphonesOn: boolean,
): Keyframe[] {
  const restTop =
    HALO_TOP_REST_PX - HALO_FLOAT_PX - (headphonesOn ? HALO_HEADPHONES_SHIFT_PX : 0);
  const arm = SWAY_PIVOT_Y_PX - restTop;
  const fmt = (value: number): string => Number(value.toFixed(4)).toString();
  return frames.map((frame) => {
    const transform = typeof frame.transform === 'string' ? frame.transform : null;
    if (!transform) return { ...frame };
    const match =
      /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)(?:\s+rotate\((-?[\d.]+)deg\))?\s+scale\((-?[\d.]+),\s*(-?[\d.]+)\)/.exec(
        transform,
      );
    if (!match) return { ...frame };
    const [, tx, tyRaw, rotate, sx, syRaw] = match;
    const ty = Number(tyRaw);
    const sy = Number(syRaw);
    const delta = ty - arm * (sy - 1);
    const top = restTop + delta;
    if (top >= HALO_SAFE_TOP_PX) return { ...frame };
    const k = Math.max(0, Math.min(1, (HALO_SAFE_TOP_PX - restTop) / delta));
    const nextTy = ty * k;
    const nextSy = 1 + (sy - 1) * k;
    const rotation = rotate === undefined ? '' : ` rotate(${rotate}deg)`;
    return {
      ...frame,
      transform: `translate(${tx}px, ${fmt(nextTy)}px)${rotation} scale(${sx}, ${fmt(nextSy)})`,
    };
  });
}

const GENTLE_SHADOW_FRAMES: Keyframe[] = [
  { offset: 0, transform: 'scale(1, 1)', opacity: 1, easing: 'ease-in-out' },
  { offset: 0.25, transform: 'scale(0.955, 0.985)', opacity: 0.93, easing: 'ease-in-out' },
  { offset: 0.5, transform: 'scale(1, 1)', opacity: 1, easing: 'ease-in-out' },
  { offset: 0.75, transform: 'scale(0.955, 0.985)', opacity: 0.93, easing: 'ease-in-out' },
  { offset: 1, transform: 'scale(1, 1)', opacity: 1 },
];

/**
 * Beat-locked sway/bounce for the built-in library.
 *
 * Purely compositor-driven and event-scheduled:
 * - Zero idle rAF loop and zero 60ms busy polling (eliminates main-thread churn & resume dead-gaps).
 * - Both bounce and gentle keyframes start/end cleanly at neutral rest (0, 0, scale 1).
 * - On `suspend()`, captures any mid-air residual transform so an incoming action (like `hop`)
 *   can blend smoothly with a short compositor `composite: 'add'` decay instead of snapping 12px.
 * - On resume after an action, aligns `startTime` to the next upcoming neutral beat crossing so
 *   the pig never teleports mid-air on frame 1 while staying locked to the exact audio beat.
 */
export class RhythmBounce {
  private audioPlaying = false;
  private trackId: MusicTrackId | null = null;
  private auditTimer: number | null = null;
  private swayAnim: Animation | null = null;
  private activeHaloDamp: 'none' | 'halo' | 'headphones' = 'none';
  private shadowAnim: Animation | null = null;
  private activeGrid: ActiveGrid | null = null;
  private disposed = false;
  private windowHidden = false;
  private reducedMotion = false;
  private smoothEntry = false;
  private refreshQueued = false;
  private suspendedTransform: string | null = null;
  private suspendedAt = 0;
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
    const trackChanged = this.trackId !== trackId;
    this.audioPlaying = playing;
    this.trackId = trackId;
    if (!playing || trackId === null || trackChanged) {
      this.stopAnimation();
      this.smoothEntry = true;
    }
    this.refresh();
  }

  /** Electron keeps document.hidden false for hidden BrowserWindows; main reports hide/show. */
  setWindowHidden(hidden: boolean): void {
    if (this.windowHidden === hidden) return;
    this.windowHidden = hidden;
    if (hidden) this.stopAnimation();
    this.refresh();
  }

  /** Re-evaluate playback/visibility/idle state (coalesced in a microtask to avoid transient thrash). */
  refresh(): void {
    if (this.disposed) {
      this.stopEverything();
      return;
    }
    if (this.refreshQueued) return;
    this.refreshQueued = true;
    queueMicrotask(() => {
      this.refreshQueued = false;
      this.syncNow();
    });
  }

  private syncNow(): void {
    if (this.disposed) {
      this.stopEverything();
      return;
    }
    if (!this.shouldTrack() || !this.options.isIdle()) {
      this.stopAnimation();
      this.clearAuditTimer();
      return;
    }
    const grid = this.grid();
    if (!grid) {
      this.stopAnimation();
      this.clearAuditTimer();
      return;
    }
    if (this.ensureAnimation(grid)) {
      this.ensureAuditTimer();
    }
  }

  /**
   * Synchronously drop the sway animations before an action/drag/charge poses `#sway`, so two
   * transform animations never compete on the element. Captures any mid-air offset once so the
   * incoming action (e.g. `hop`) can smoothly absorb it without a 12px snap.
   */
  suspend(): void {
    this.refreshQueued = false;
    if (this.swayAnim || this.shadowAnim) {
      this.captureSuspendTransform();
      this.stopAnimation();
      this.smoothEntry = true;
    }
    this.clearAuditTimer();
  }

  /**
   * Consume the one-shot residual transform captured right before `suspend()` (within `maxAgeMs`),
   * or `null` if the pig was already at rest or not rhythm-bouncing.
   */
  consumeSuspendTransform(maxAgeMs = 80): string | null {
    const tr = this.suspendedTransform;
    const at = this.suspendedAt;
    this.suspendedTransform = null;
    this.suspendedAt = 0;
    if (!tr || performance.now() - at > maxAgeMs) return null;
    return tr;
  }

  /** Immediately re-lock the phase after a seek or fresh start. */
  resync(): void {
    if (!this.audioPlaying || this.trackId === null) return;
    if (!this.options.isIdle()) return;
    if (this.swayAnim && this.shadowAnim && this.activeGrid) {
      this.applyPhase(this.activeGrid, false);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.audioPlaying = false;
    this.trackId = null;
    this.suspendedTransform = null;
    this.stopEverything();
    this.reducedMotionQuery.removeEventListener('change', this.onReducedMotionChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    if (this.reducedMotion) this.stopAnimation();
    this.refresh();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.stopAnimation();
    this.refresh();
  };

  private captureSuspendTransform(): void {
    try {
      const tr = window.getComputedStyle(this.options.sway).transform;
      if (!tr || tr === 'none' || tr === 'matrix(1, 0, 0, 1, 0, 0)') {
        this.suspendedTransform = null;
        return;
      }
      this.suspendedTransform = tr;
      this.suspendedAt = performance.now();
    } catch {
      this.suspendedTransform = null;
    }
  }

  private grid(): ActiveGrid | null {
    if (this.trackId === null) return null;
    const track = musicTrackById(this.trackId);
    const rhythm: MusicRhythmSpec | null = track.rhythm;
    if (!rhythm || !Number.isFinite(rhythm.beatMs) || rhythm.beatMs <= 0) return null;
    const style: 'bounce' | 'gentle' = rhythm.sway === 'bounce' ? 'bounce' : 'gentle';
    return {
      trackId: this.trackId,
      style,
      beatMs: rhythm.beatMs,
      beatOffsetMs: rhythm.beatOffsetMs,
      periodMs: style === 'bounce' ? rhythm.beatMs : rhythm.beatMs * 2,
    };
  }

  private shouldTrack(): boolean {
    return (
      !this.disposed &&
      this.audioPlaying &&
      !this.reducedMotion &&
      !this.windowHidden &&
      !document.hidden &&
      this.grid() !== null
    );
  }

  private ensureAuditTimer(): void {
    if (this.auditTimer !== null || this.disposed) return;
    this.auditTimer = window.setInterval(() => {
      if (!this.shouldTrack() || !this.options.isIdle()) {
        this.stopAnimation();
        this.clearAuditTimer();
        return;
      }
      if (this.activeGrid) this.syncIfDrifted(this.activeGrid);
    }, SYNC_CHECK_INTERVAL_MS);
  }

  private clearAuditTimer(): void {
    if (this.auditTimer !== null) {
      window.clearInterval(this.auditTimer);
      this.auditTimer = null;
    }
  }

  private phaseMs(grid: ActiveGrid): number {
    const raw = this.options.getAudioTimeMs() - grid.beatOffsetMs;
    return ((raw % grid.periodMs) + grid.periodMs) % grid.periodMs;
  }

  /**
   * Anchor both compositor animations to the audio beat phase.
   * When `waitForNeutral` is true (resuming after hop/action), schedule `startTime` at the next
   * upcoming neutral crossing (beat 0 for bounce; beat 0 or half-period for gentle sway) so the
   * pig never teleports mid-air on frame 1 while staying 100% phase-locked to the beat.
   */
  private applyPhase(grid: ActiveGrid, waitForNeutral: boolean): void {
    const phase = this.phaseMs(grid);
    const timelineNow = document.timeline.currentTime;
    const now = typeof timelineNow === 'number' ? timelineNow : performance.now();
    let anchor = now - phase;
    if (waitForNeutral) {
      const step = grid.style === 'gentle' ? grid.periodMs / 2 : grid.periodMs;
      const intoStep = phase % step;
      const toNext = step - intoStep;
      if (intoStep > RESUME_SNAP_EPSILON_MS && toNext > 32) {
        // Defer start onto the exact upcoming neutral beat crossing (<= 1 beat away).
        anchor = now + toNext;
      }
    }
    try {
      if (this.swayAnim) this.swayAnim.startTime = anchor;
      if (this.shadowAnim) this.shadowAnim.startTime = anchor;
    } catch {
      // Animation already cancelled.
    }
  }

  private ensureAnimation(grid: ActiveGrid): boolean {
    const haloDamp: 'none' | 'halo' | 'headphones' = this.options.pet.classList.contains('acc-on-halo')
      ? this.options.pet.classList.contains('headphones-on')
        ? 'headphones'
        : 'halo'
      : 'none';
    if (
      this.swayAnim &&
      this.shadowAnim &&
      this.activeGrid &&
      this.activeGrid.trackId === grid.trackId &&
      this.activeGrid.style === grid.style &&
      this.activeGrid.periodMs === grid.periodMs &&
      this.activeGrid.beatOffsetMs === grid.beatOffsetMs &&
      this.activeHaloDamp === haloDamp
    ) {
      return true;
    }
    this.stopAnimation();
    try {
      const bounce = grid.style === 'bounce';
      const options: KeyframeAnimationOptions = {
        duration: grid.periodMs,
        iterations: Infinity,
        easing: 'linear',
        fill: 'none',
      };
      const baseSwayFrames = bounce ? SWAY_FRAMES : GENTLE_SWAY_FRAMES;
      const swayFrames =
        haloDamp === 'none' ? baseSwayFrames : dampFramesForHalo(baseSwayFrames, haloDamp === 'headphones');
      const sway = this.options.sway.animate(swayFrames, options);
      sway.id = 'rhythm-sway';
      const shadow = this.options.shadow.animate(bounce ? SHADOW_FRAMES : GENTLE_SHADOW_FRAMES, options);
      shadow.id = 'rhythm-shadow';
      this.swayAnim = sway;
      this.shadowAnim = shadow;
      this.activeGrid = grid;
      this.activeHaloDamp = haloDamp;
      this.applyPhase(grid, this.smoothEntry);
      this.smoothEntry = false;
      this.options.pet.classList.add('rhythm-bouncing');
      return true;
    } catch {
      this.swayAnim = null;
      this.shadowAnim = null;
      this.activeGrid = null;
      return false;
    }
  }

  private syncIfDrifted(grid: ActiveGrid): void {
    if (!this.swayAnim || !this.shadowAnim) return;
    const current = Number(this.swayAnim.currentTime);
    // Negative currentTime means we're waiting for the scheduled smooth-entry downbeat; don't disturb it.
    if (!Number.isFinite(current) || current < 0) return;
    const target = this.phaseMs(grid);
    const period = grid.periodMs;
    let delta = target - (current % period);
    delta = (((delta + period / 2) % period) + period) % period - period / 2;
    if (Math.abs(delta) <= SYNC_TOLERANCE_MS) return;
    if (Math.abs(delta) > SYNC_HARD_RESYNC_MS) {
      this.applyPhase(grid, false);
      return;
    }
    // Advance both animations by at most SYNC_MAX_STEP_MS per tick toward the audio phase.
    // A hard re-anchor here rewinds the pose mid-bounce and shows up as one flattened frame.
    const step = Math.max(-SYNC_MAX_STEP_MS, Math.min(SYNC_MAX_STEP_MS, delta));
    try {
      for (const anim of [this.swayAnim, this.shadowAnim]) {
        const startTime = anim.startTime;
        if (typeof startTime === 'number') anim.startTime = startTime - step;
      }
    } catch {
      // Animations cancelled while nudging.
    }
  }

  private stopAnimation(): void {
    if (!this.swayAnim && !this.shadowAnim) return;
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
    this.activeGrid = null;
    this.options.pet.classList.remove('rhythm-bouncing');
  }

  private stopEverything(): void {
    this.clearAuditTimer();
    this.stopAnimation();
  }
}
