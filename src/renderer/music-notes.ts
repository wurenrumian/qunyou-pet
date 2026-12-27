import { musicTrackById, type MusicTrackId } from '../shared/music';

export interface MusicNotesOptions {
  /** FX container (#fx) inside the scaled 220x220 stage. */
  container: HTMLElement;
  /** True when the pig is currently mirrored (facing right). */
  isMirrored: () => boolean;
  /** True when the pig is sleeping (gentler cadence, avoids the top-right zzz zone). */
  isSleeping: () => boolean;
  /** True when notes should be paused and cleared (panel open, docked, dragging, charging, flight). */
  isBlocked: () => boolean;
  /** Current audio playback position in ms, used to align rhythmic note spawns to the beat grid. */
  getAudioTimeMs: () => number;
}

interface NotePalette {
  top: string;
  bottom: string;
  highlight: string;
}

/** Refined warm-pastoral & studio palettes harmonizing with the Noto pig on light & dark wallpapers. */
const NOTE_PALETTES: readonly NotePalette[] = [
  { top: '#ff8788', bottom: '#e0485e', highlight: '#ffe0e0' }, // coral rose (snout echo)
  { top: '#f983b2', bottom: '#d4427c', highlight: '#ffe0ec' }, // berry pink (ear echo)
  { top: '#ffc65c', bottom: '#e48322', highlight: '#fff1cc' }, // honey apricot
  { top: '#74ce90', bottom: '#379760', highlight: '#d6f7df' }, // meadow mint
  { top: '#6fc0fa', bottom: '#367cd4', highlight: '#d6eeff' }, // clear sky
  { top: '#b197fc', bottom: '#7150d4', highlight: '#ebe4ff' }, // soft lavender
];

interface NoteGlyph {
  /** Unified filled silhouette path(s) in a 48x48 viewBox with clean open negative space. */
  body: string;
  /** Subtle tapered crescent/bevel sheen paths (tinted with palette.highlight, never milky white ovals). */
  sheen: (highlight: string) => string;
  /** Optional sparkle accent shapes (tinted with palette.top). */
  accent?: (color: string) => string;
}

/** Tapered soft crescent sheen tucked onto a notehead's upper-left shoulder. */
function noteheadCrescent(cx: number, cy: number, scale: number, highlight: string): string {
  const x0 = (cx - 4.1 * scale).toFixed(1);
  const y0 = (cy + 1.4 * scale).toFixed(1);
  const c1x = (cx - 3.6 * scale).toFixed(1);
  const c1y = (cy - 1.4 * scale).toFixed(1);
  const c2x = (cx - 0.6 * scale).toFixed(1);
  const c2y = (cy - 2.9 * scale).toFixed(1);
  const x1 = (cx + 2.6 * scale).toFixed(1);
  const y1 = (cy - 2.3 * scale).toFixed(1);
  const c3x = cx.toFixed(1);
  const c3y = (cy - 1.6 * scale).toFixed(1);
  const c4x = (cx - 2.2 * scale).toFixed(1);
  const c4y = (cy - 0.2 * scale).toFixed(1);
  const x2 = (cx - 3.1 * scale).toFixed(1);
  const y2 = (cy + 1.8 * scale).toFixed(1);
  const c5x = (cx - 3.5 * scale).toFixed(1);
  const c5y = (cy + 2.3 * scale).toFixed(1);
  const c6x = (cx - 4.2 * scale).toFixed(1);
  const c6y = (cy + 2.0 * scale).toFixed(1);
  return (
    `<path d="M${x0} ${y0}C${c1x} ${c1y} ${c2x} ${c2y} ${x1} ${y1}` +
    `C${c3x} ${c3y} ${c4x} ${c4y} ${x2} ${y2}` +
    `C${c5x} ${c5y} ${c6x} ${c6y} ${x0} ${y0}Z" fill="${highlight}" opacity="0.46"/>`
  );
}

/**
 * Hand-crafted calligraphic musical note glyphs (48x48 viewBox): crisp tilted oval noteheads,
 * slender balanced stems, open breathing windows that stay sharp even at 22-34px, and gentle
 * Noto-harmonized tonal depth. Uses unique per-instance gradient IDs so mounted SVGs never collide.
 */
const NOTE_GLYPHS: readonly NoteGlyph[] = [
  // 0: Graceful single eighth note (♪) with a flowing tapered S-curve flag
  {
    body:
      'M24.2 6.8' +
      'C24.2 5.4 25.5 4.5 26.8 5.2' +
      'C30.8 7.1 35.0 10.2 37.0 14.4' +
      'C38.8 18.2 38.0 22.6 35.2 25.5' +
      'C34.4 26.4 33.0 25.6 33.4 24.4' +
      'C34.4 21.4 33.8 18.4 31.2 16.0' +
      'C29.8 14.7 28.4 13.8 27.4 13.3' +
      'L27.4 33.4' +
      'C27.4 38.0 23.0 41.6 17.6 41.6' +
      'C12.7 41.6 9.3 38.6 9.6 34.7' +
      'C9.9 30.3 14.3 27.2 19.6 27.6' +
      'C21.4 27.7 23.0 28.3 24.2 29.2' +
      'Z',
    sheen: (hi) =>
      noteheadCrescent(16.6, 33.2, 1.05, hi) +
      `<path d="M27.4 7.3C30.8 9.0 34.0 11.6 35.6 15.0C33.6 12.2 30.6 10.2 27.4 9.0Z" fill="${hi}" opacity="0.34"/>`,
  },
  // 1: Lively rising beamed eighth pair (♫) with generous open center window
  {
    body:
      'M16.2 13.8' +
      'C16.2 12.1 17.4 10.6 19.1 10.2' +
      'L37.4 5.8' +
      'C39.6 5.3 41.6 7.0 41.6 9.2' +
      'L41.6 29.2' +
      'C41.6 33.2 37.8 36.2 33.2 36.2' +
      'C29.0 36.2 26.1 33.6 26.4 30.2' +
      'C26.7 26.4 30.5 23.8 35.1 24.2' +
      'C36.4 24.3 37.5 24.7 38.4 25.3' +
      'L38.4 12.4' +
      'L19.4 16.9' +
      'L19.4 34.2' +
      'C19.4 38.2 15.6 41.2 11.0 41.2' +
      'C6.8 41.2 3.9 38.6 4.2 35.2' +
      'C4.5 31.4 8.3 28.8 12.9 29.2' +
      'C14.2 29.3 15.3 29.7 16.2 30.3' +
      'Z',
    sheen: (hi) =>
      noteheadCrescent(10.4, 33.8, 0.92, hi) +
      noteheadCrescent(32.6, 28.8, 0.92, hi) +
      `<path d="M19.4 11.8L38.2 7.3L38.4 8.9L19.4 13.4Z" fill="${hi}" opacity="0.28"/>`,
  },
  // 2: Crisp beamed sixteenth pair (♬) with wide, cleanly separated twin beams
  {
    body:
      'M16.2 13.2' +
      'C16.2 11.6 17.3 10.2 18.9 9.8' +
      'L37.4 5.4' +
      'C39.6 4.9 41.6 6.6 41.6 8.8' +
      'L41.6 29.4' +
      'C41.6 33.4 37.8 36.4 33.2 36.4' +
      'C29.0 36.4 26.1 33.8 26.4 30.4' +
      'C26.7 26.6 30.5 24.0 35.1 24.4' +
      'C36.4 24.5 37.5 24.9 38.4 25.5' +
      'L38.4 18.5' +
      'L19.4 23.0' +
      'L19.4 34.2' +
      'C19.4 38.2 15.6 41.2 11.0 41.2' +
      'C6.8 41.2 3.9 38.6 4.2 35.2' +
      'C4.5 31.4 8.3 28.8 12.9 29.2' +
      'C14.2 29.3 15.3 29.7 16.2 30.3' +
      'Z' +
      'M19.4 19.2L38.4 14.7L38.4 10.8L19.4 15.3Z',
    sheen: (hi) =>
      noteheadCrescent(10.4, 33.8, 0.92, hi) +
      noteheadCrescent(32.6, 29.0, 0.92, hi) +
      `<path d="M19.4 11.3L38.2 6.8L38.4 8.2L19.4 12.7Z" fill="${hi}" opacity="0.28"/>`,
  },
  // 3: Jaunty eighth note paired with a crisp twin sparkle (♪✦)
  {
    body:
      'M20.2 9.4' +
      'C20.2 8.0 21.4 7.2 22.7 7.8' +
      'C26.2 9.5 29.9 12.3 31.6 16.2' +
      'C33.1 19.6 32.4 23.5 29.9 26.0' +
      'C29.1 26.9 27.8 26.1 28.2 24.9' +
      'C29.0 22.2 28.3 19.6 26.0 17.6' +
      'C24.9 16.6 23.9 15.9 23.2 15.5' +
      'L23.2 33.8' +
      'C23.2 38.0 19.1 41.2 14.2 41.2' +
      'C9.6 41.2 6.5 38.4 6.8 34.8' +
      'C7.1 30.7 11.2 27.9 16.1 28.3' +
      'C17.8 28.4 19.1 28.9 20.2 29.7' +
      'Z',
    sheen: (hi) =>
      noteheadCrescent(13.2, 33.5, 0.96, hi) +
      `<path d="M23.2 9.9C26.3 11.4 29.1 13.7 30.5 16.8C28.7 14.4 26.1 12.6 23.2 11.5Z" fill="${hi}" opacity="0.32"/>`,
    accent: (color) =>
      `<path d="M38.2 6.2C38.7 9.6 39.8 10.7 43.2 11.2C39.8 11.7 38.7 12.8 38.2 16.2C37.7 12.8 36.6 11.7 33.2 11.2C36.6 10.7 37.7 9.6 38.2 6.2Z" fill="${color}"/>` +
      `<circle cx="40.8" cy="20.4" r="1.9" fill="${color}" opacity="0.88"/>`,
  },
  // 4: Playful arched-beam upbeat double note (♫⌒) for melodic variety
  {
    body:
      'M15.2 14.0' +
      'C15.2 11.8 16.9 9.8 19.2 9.4' +
      'C25.8 8.0 32.0 8.2 37.8 10.8' +
      'C39.6 11.6 40.6 13.4 40.6 15.4' +
      'L40.6 32.2' +
      'C40.6 36.1 36.9 39.0 32.4 39.0' +
      'C28.3 39.0 25.5 36.5 25.8 33.2' +
      'C26.1 29.6 29.8 27.1 34.2 27.4' +
      'C35.5 27.5 36.5 27.9 37.4 28.4' +
      'L37.4 16.2' +
      'C31.8 13.9 25.8 13.8 18.4 15.3' +
      'L18.4 33.4' +
      'C18.4 37.3 14.7 40.2 10.2 40.2' +
      'C6.1 40.2 3.3 37.7 3.6 34.4' +
      'C3.9 30.8 7.6 28.3 12.0 28.6' +
      'C13.3 28.7 14.3 29.1 15.2 29.6' +
      'Z',
    sheen: (hi) =>
      noteheadCrescent(9.7, 33.1, 0.9, hi) +
      noteheadCrescent(31.9, 31.9, 0.9, hi) +
      `<path d="M19.2 10.9C25.6 9.6 31.6 9.8 37.2 12.2L37.2 13.6C31.6 11.4 25.6 11.2 19.2 12.4Z" fill="${hi}" opacity="0.28"/>`,
  },
];

let nextNoteSvgId = 0;

function buildNoteSvg(glyph: NoteGlyph, palette: NotePalette): string {
  const id = `mn-${nextNoteSvgId++}`;
  const gradId = `${id}-g`;
  const sheen = glyph.sheen(palette.highlight);
  const accent = glyph.accent ? glyph.accent(palette.top) : '';
  return (
    `<svg viewBox="0 0 48 48" aria-hidden="true">` +
    `<defs>` +
    `<linearGradient id="${gradId}" x1="0.15" y1="0" x2="0.65" y2="1">` +
    `<stop offset="0%" stop-color="${palette.top}"/>` +
    `<stop offset="100%" stop-color="${palette.bottom}"/>` +
    `</linearGradient>` +
    `</defs>` +
    `<path d="${glyph.body}" fill-rule="evenodd" fill="url(#${gradId})"/>` +
    `${sheen}` +
    `${accent}` +
    `</svg>`
  );
}

const MAX_ACTIVE_NOTES = 10;
const OPENING_DELAY_MS = 150;
const CALM_INTERVAL_MIN_MS = 1050;
const CALM_INTERVAL_JITTER_MS = 380;
const CALM_SLEEP_MIN_MS = 1900;
const CALM_SLEEP_JITTER_MS = 550;
/** Mouth/snout contact point in the 220x220 unmirrored stage (pig facing left). */
const MOUTH_ORIGIN_X = 46;
const MOUTH_ORIGIN_Y = 136;

/**
 * Floating musical note particles emitted around the pig while built-in music is actually
 * playing. Tracks with a measured rhythm spec emit in phase with the beat grid; gentler tracks
 * float out softly. Pauses cleanly when hidden, docked, blocked or reduced-motion is enabled.
 */
export class MusicNotes {
  private enabled = false;
  private audioPlaying = false;
  private trackId: MusicTrackId | null = null;
  private windowHidden = false;
  private reducedMotion = false;
  private disposed = false;
  private spawnTimer: number | null = null;
  private companionTimers: number[] = [];
  private activeEls: HTMLElement[] = [];
  private activeAnims: Animation[] = [];
  private emitCount = 0;
  private lastPaletteIndex = -1;
  private lastGlyphIndex = -1;
  private readonly reducedMotionQuery: MediaQueryList;

  constructor(private readonly options: MusicNotesOptions) {
    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.reducedMotionQuery.matches;
    this.reducedMotionQuery.addEventListener('change', this.onReducedMotionChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  /** Toggle floating note particles on/off from persisted user config (default off). */
  setEnabled(enabled: boolean): void {
    const next = enabled === true;
    if (this.enabled === next) return;
    this.enabled = next;
    this.stopTimer();
    if (!next) {
      this.clearNotes();
      return;
    }
    if (this.shouldEmit()) {
      this.scheduleNext(OPENING_DELAY_MS);
    }
  }

  /** Update from the <audio> element's real playback state. */
  setAudio(playing: boolean, trackId: MusicTrackId | null): void {
    const changed = this.audioPlaying !== playing || this.trackId !== trackId;
    this.audioPlaying = playing;
    this.trackId = trackId;
    if (!changed) return;
    this.stopTimer();
    if (this.shouldEmit()) {
      this.scheduleNext(OPENING_DELAY_MS);
    } else if (!this.canKeepExisting()) {
      this.clearNotes();
    }
  }

  setWindowHidden(hidden: boolean): void {
    if (this.windowHidden === hidden) return;
    this.windowHidden = hidden;
    this.refresh();
  }

  /** Re-evaluate emit/clear state after pet state transitions (panel, dock, sleep, flight, drag). */
  refresh(): void {
    if (this.disposed) {
      this.stopTimer();
      this.clearNotes();
      return;
    }
    if (!this.canKeepExisting()) {
      this.stopTimer();
      this.clearNotes();
      return;
    }
    if (!this.shouldEmit()) {
      this.stopTimer();
      return;
    }
    if (this.spawnTimer === null) {
      this.scheduleNext(this.nextDelayMs());
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.audioPlaying = false;
    this.trackId = null;
    this.stopTimer();
    this.clearNotes();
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

  private canKeepExisting(): boolean {
    return (
      !this.disposed &&
      this.enabled &&
      !this.reducedMotion &&
      !this.windowHidden &&
      !document.hidden &&
      !this.options.isBlocked()
    );
  }

  private shouldEmit(): boolean {
    return this.canKeepExisting() && this.audioPlaying && this.trackId !== null;
  }

  private nextDelayMs(): number {
    if (!this.trackId) return CALM_INTERVAL_MIN_MS;
    const track = musicTrackById(this.trackId);
    const sleeping = this.options.isSleeping();
    if (track.rhythm) {
      const { beatMs, beatOffsetMs } = track.rhythm;
      const groupBeats = sleeping ? 4 : 2;
      const periodMs = beatMs * groupBeats;
      const posMs = this.options.getAudioTimeMs();
      const phase = (((posMs - beatOffsetMs) % periodMs) + periodMs) % periodMs;
      let wait = periodMs - phase;
      if (wait < 110) wait += periodMs;
      return Math.round(wait);
    }
    if (sleeping) return Math.round(CALM_SLEEP_MIN_MS + Math.random() * CALM_SLEEP_JITTER_MS);
    return Math.round(CALM_INTERVAL_MIN_MS + Math.random() * CALM_INTERVAL_JITTER_MS);
  }

  private scheduleNext(delayMs: number): void {
    if (this.spawnTimer !== null) window.clearTimeout(this.spawnTimer);
    this.spawnTimer = window.setTimeout(() => {
      this.spawnTimer = null;
      if (!this.shouldEmit()) {
        if (!this.canKeepExisting()) this.clearNotes();
        return;
      }
      const track = this.trackId ? musicTrackById(this.trackId) : null;
      const rhythmic = Boolean(track?.rhythm);
      const sleeping = this.options.isSleeping();
      this.spawnNote(rhythmic, false);

      // Occasionally pair a smaller trailing grace note for a livelier melody feel.
      const pairChance = sleeping ? 0 : rhythmic ? 0.36 : 0.22;
      if (Math.random() < pairChance) {
        const companionDelay = rhythmic ? 145 : 195;
        const timer = window.setTimeout(() => {
          const idx = this.companionTimers.indexOf(timer);
          if (idx >= 0) this.companionTimers.splice(idx, 1);
          if (this.shouldEmit()) this.spawnNote(rhythmic, true);
        }, companionDelay);
        this.companionTimers.push(timer);
      }

      this.scheduleNext(this.nextDelayMs());
    }, Math.max(80, delayMs));
  }

  private spawnNote(rhythmic: boolean, companion: boolean): void {
    while (this.activeEls.length >= MAX_ACTIVE_NOTES) {
      const oldestEl = this.activeEls.shift();
      const oldestAnim = this.activeAnims.shift();
      if (oldestAnim) {
        try {
          oldestAnim.cancel();
        } catch {
          // Already finished.
        }
      }
      oldestEl?.remove();
    }

    const sleeping = this.options.isSleeping();
    const mirrored = this.options.isMirrored();
    const facingDir = mirrored ? 1 : -1;
    const alt = this.emitCount % 2 === 0 ? 1 : -1;
    this.emitCount += 1;

    let glyphIndex = Math.floor(Math.random() * NOTE_GLYPHS.length);
    if (glyphIndex === this.lastGlyphIndex) glyphIndex = (glyphIndex + 1) % NOTE_GLYPHS.length;
    this.lastGlyphIndex = glyphIndex;

    let paletteIndex = Math.floor(Math.random() * NOTE_PALETTES.length);
    if (paletteIndex === this.lastPaletteIndex) {
      paletteIndex = (paletteIndex + 1) % NOTE_PALETTES.length;
    }
    this.lastPaletteIndex = paletteIndex;

    const baseSize = sleeping
      ? 22 + Math.random() * 4
      : companion
        ? 21 + Math.random() * 4
        : rhythmic
          ? 27 + Math.random() * 7
          : 25 + Math.random() * 6;
    const half = baseSize / 2;

    // Emit straight from the pig's mouth/snout lip (mirrors cleanly with the pig).
    const x0 = (mirrored ? 220 - MOUTH_ORIGIN_X : MOUTH_ORIGIN_X) + (Math.random() * 5 - 2.5);
    const y0 = MOUTH_ORIGIN_Y + (Math.random() * 5 - 2.5);

    const el = document.createElement('span');
    el.className = 'music-note';
    if (rhythmic) el.classList.add('is-rhythmic');
    el.style.width = `${baseSize.toFixed(1)}px`;
    el.style.height = `${baseSize.toFixed(1)}px`;
    el.style.left = `${(x0 - half).toFixed(1)}px`;
    el.style.top = `${(y0 - half).toFixed(1)}px`;
    el.innerHTML = buildNoteSvg(NOTE_GLYPHS[glyphIndex], NOTE_PALETTES[paletteIndex]);
    this.options.container.appendChild(el);

    // Hum arc: puff forward out of the mouth into clear space, then curve smoothly upward
    // while swelling from a tiny breath-bubble to full size and swaying gently away.
    const maxForward = Math.max(
      14,
      facingDir < 0 ? x0 - half - 6 : 220 - x0 - half - 6,
    );
    const forwardDist = Math.min(
      maxForward,
      sleeping ? 18 + Math.random() * 10 : companion ? 16 + Math.random() * 12 : 20 + Math.random() * 14,
    );
    const maxSafeRise = Math.max(46, y0 - half - 8);
    const desiredRise = sleeping
      ? 58 + Math.random() * 20
      : rhythmic
        ? 82 + Math.random() * 26
        : 72 + Math.random() * 24;
    const rise = Math.min(desiredRise, maxSafeRise);

    // Alternate slight inner/outer curl above the snout so consecutive notes fan out gracefully.
    const curlDir = alt;
    const swayAmp = (sleeping ? 5 : rhythmic ? 9 : 7) * curlDir;
    const swayPhase = Math.random() * Math.PI * 1.4;
    const swayFreq = rhythmic ? 1.1 + Math.random() * 0.35 : 0.85 + Math.random() * 0.35;
    const startTilt = facingDir * -10 + (Math.random() * 8 - 4);
    const endTilt = facingDir * (6 + Math.random() * 10) + curlDir * 6;
    const peakOpacity = sleeping ? 0.82 : companion ? 0.92 : 1;
    const duration = sleeping
      ? 2100 + Math.random() * 350
      : rhythmic
        ? 1480 + Math.random() * 260
        : 1760 + Math.random() * 340;

    const frames: Keyframe[] = [];
    const steps = 22;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      // Quick outward puff right off the mouth, then ease gently while floating upward.
      const outEase = 1 - Math.pow(1 - t, 2.5);
      // Slight gentle inward drift near the top so notes arc gracefully past the ear.
      const curlBack = t > 0.55 ? ((t - 0.55) / 0.45) * (companion ? -3 : -6) * (t - 0.55) : 0;
      const wave = Math.sin(swayPhase + t * Math.PI * 2 * swayFreq) * Math.sin(Math.PI * Math.min(1, t));
      const x = facingDir * (forwardDist * outEase + curlBack) + wave * swayAmp;
      const y = -rise * Math.pow(t, 0.86);
      const scale =
        t < 0.22
          ? 0.16 + 0.92 * Math.sin((t / 0.22) * Math.PI * 0.5)
          : t < 0.36
            ? 1.08 - 0.08 * ((t - 0.22) / 0.14)
            : 1 - 0.08 * ((t - 0.36) / 0.64);
      const opacity =
        t < 0.12
          ? (t / 0.12) * peakOpacity
          : t > 0.68
            ? Math.max(0, (1 - (t - 0.68) / 0.32) * peakOpacity)
            : peakOpacity;
      const angle = startTilt + (endTilt - startTilt) * t + wave * (rhythmic ? 7 : 4.5);
      frames.push({
        offset: t,
        transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
        opacity: opacity.toFixed(3),
      });
    }

    const anim = el.animate(frames, { duration, easing: 'linear', fill: 'both' });
    this.activeEls.push(el);
    this.activeAnims.push(anim);
    anim.finished.then(
      () => this.removeNote(el, anim),
      () => this.removeNote(el, anim),
    );
  }

  private removeNote(el: HTMLElement, anim: Animation): void {
    el.remove();
    const elIdx = this.activeEls.indexOf(el);
    if (elIdx >= 0) this.activeEls.splice(elIdx, 1);
    const animIdx = this.activeAnims.indexOf(anim);
    if (animIdx >= 0) this.activeAnims.splice(animIdx, 1);
  }

  private stopTimer(): void {
    if (this.spawnTimer !== null) {
      window.clearTimeout(this.spawnTimer);
      this.spawnTimer = null;
    }
    for (const timer of this.companionTimers) window.clearTimeout(timer);
    this.companionTimers = [];
  }

  private clearNotes(): void {
    const anims = this.activeAnims.splice(0);
    const els = this.activeEls.splice(0);
    for (const anim of anims) {
      try {
        anim.cancel();
      } catch {
        // Already finished or cancelled.
      }
    }
    for (const el of els) el.remove();
  }
}
