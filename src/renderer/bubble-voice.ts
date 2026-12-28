import {
  ALWAYS_BUBBLE_TRIGGERS,
  BUBBLE_CHANCE_DEFAULT,
  BUBBLE_ENABLED_DEFAULT,
  VOICE_ENABLED_DEFAULT,
  VOICE_MUTED_DEFAULT,
  VOICE_VOLUME_DEFAULT,
  isVoiceClipId,
  normalizeBubbleChance,
  normalizeBubbleCustomLines,
  normalizeVoiceVolume,
  pickBubbleLine,
  pickVoiceClipId,
  shouldShowBubble,
  type BubbleTrigger,
  type VoiceClipId,
} from '../shared/bubble';

export interface BubbleVoiceConfig {
  bubbleEnabled: boolean;
  bubbleChance: number;
  bubbleCustomLines: string[];
  voiceEnabled: boolean;
  voiceVolume: number;
  voiceMuted: boolean;
  voiceUrls: Record<string, string>;
}

const DEFAULT_CONFIG: BubbleVoiceConfig = {
  bubbleEnabled: BUBBLE_ENABLED_DEFAULT,
  bubbleChance: BUBBLE_CHANCE_DEFAULT,
  bubbleCustomLines: [],
  voiceEnabled: VOICE_ENABLED_DEFAULT,
  voiceVolume: VOICE_VOLUME_DEFAULT,
  voiceMuted: VOICE_MUTED_DEFAULT,
  voiceUrls: {},
};

export interface BubbleVoiceHooks {
  onBubbleVisibilityChange?: (visible: boolean) => void;
  onVoiceStart?: () => void;
  onVoiceEnd?: () => void;
}

const VOICE_TRIGGER_COOLDOWN_MS = 450;
const BUBBLE_REPLACE_COOLDOWN_MS = 1600;
const BUBBLE_FADE_MS = 150;

/**
 * Owns the speech bubble above the pig and one short voice <audio> element.
 * Text comes from shared/bubble.ts (built-in lines rotated with no immediate repeat,
 * custom lines replacing gameplay small talk). Voice clips are keyed by trigger.
 */
export class BubbleVoiceController {
  private readonly bubbleEl: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly voice: HTMLAudioElement;
  private readonly hooks: BubbleVoiceHooks;
  private config: BubbleVoiceConfig = { ...DEFAULT_CONFIG };
  private hideTimer: number | null = null;
  private fadeTimer: number | null = null;
  private lastText: string | null = null;
  private lastClipId: VoiceClipId | null = null;
  private lastVoiceAt = 0;
  private lastBubbleAt = 0;
  private disposed = false;

  constructor(hooks: BubbleVoiceHooks = {}) {
    this.hooks = hooks;
    const bubble = document.getElementById('speechBubble');
    const text = document.getElementById('speechBubbleText');
    if (!(bubble instanceof HTMLElement) || !(text instanceof HTMLElement)) {
      throw new Error('missing #speechBubble');
    }
    this.bubbleEl = bubble;
    this.textEl = text;
    this.voice = new Audio();
    this.voice.preload = 'auto';
    this.voice.addEventListener('error', () => {
      this.hooks.onVoiceEnd?.();
    });
    this.voice.addEventListener('ended', () => {
      this.hooks.onVoiceEnd?.();
    });
    this.voice.addEventListener('pause', () => {
      this.hooks.onVoiceEnd?.();
    });
    // Start with defensive defaults in case a stale bundle renders before config arrives.
    this.bubbleEl.hidden = true;
  }

  setConfig(next: Partial<BubbleVoiceConfig>): void {
    this.config = {
      bubbleEnabled: next.bubbleEnabled ?? this.config.bubbleEnabled,
      bubbleChance:
        next.bubbleChance !== undefined
          ? (normalizeBubbleChance(next.bubbleChance) ?? this.config.bubbleChance)
          : this.config.bubbleChance,
      bubbleCustomLines: next.bubbleCustomLines
        ? normalizeBubbleCustomLines(next.bubbleCustomLines)
        : this.config.bubbleCustomLines,
      voiceEnabled: next.voiceEnabled ?? this.config.voiceEnabled,
      voiceVolume:
        next.voiceVolume !== undefined
          ? (normalizeVoiceVolume(next.voiceVolume) ?? this.config.voiceVolume)
          : this.config.voiceVolume,
      voiceMuted: next.voiceMuted ?? this.config.voiceMuted,
      voiceUrls: next.voiceUrls ? { ...next.voiceUrls } : this.config.voiceUrls,
    };
    if (!this.config.bubbleEnabled) this.dismissBubble();
    if (!this.config.voiceEnabled || this.config.voiceMuted) this.stopVoice();
  }

  isVisible(): boolean {
    return !this.bubbleEl.hidden;
  }

  /**
   * Output gain for an explicit long-press sound effect (猪叫): honours mute and volume,
   * but stays audible when ambient voice clips are switched off.
   */
  effectGain(): number {
    if (this.config.voiceMuted) return 0;
    return Math.min(1, Math.max(0, this.config.voiceVolume / 100));
  }

  trigger(
    trigger: BubbleTrigger,
    dragFeedKind?: 'text' | 'image',
    options?: { skipVoice?: boolean },
  ): void {
    if (this.disposed) return;
    const now = performance.now();
    const isMilestone = ALWAYS_BUBBLE_TRIGGERS.includes(trigger);
    if (this.config.bubbleEnabled) {
      const busyReading = !this.bubbleEl.hidden && now - this.lastBubbleAt < BUBBLE_REPLACE_COOLDOWN_MS;
      const shouldShow =
        isMilestone || (!busyReading && shouldShowBubble(trigger, this.config.bubbleChance));
      if (shouldShow) {
        const text = pickBubbleLine(
          trigger,
          this.config.bubbleCustomLines,
          this.lastText,
          Math.random,
          dragFeedKind,
        );
        this.lastText = text;
        this.lastBubbleAt = now;
        this.showBubble(text);
      }
    }
    if (
      !options?.skipVoice &&
      this.config.voiceEnabled &&
      !this.config.voiceMuted &&
      this.config.voiceVolume > 0
    ) {
      if (!isMilestone && now - this.lastVoiceAt < VOICE_TRIGGER_COOLDOWN_MS) return;
      const clipId = pickVoiceClipId(trigger, this.lastClipId);
      if (clipId) {
        this.lastClipId = clipId;
        this.lastVoiceAt = now;
        this.playClip(clipId, false, !isMilestone);
      }
    }
  }

  /** Play a voice clip directly without popping a speech bubble (e.g. synced feeding chomps). */
  playClipOnly(clipId: VoiceClipId, pitchRange?: [number, number] | boolean): void {
    if (this.disposed || !isVoiceClipId(clipId)) return;
    if (!this.config.voiceEnabled || this.config.voiceMuted || this.config.voiceVolume <= 0) return;
    this.lastClipId = clipId;
    this.lastVoiceAt = performance.now();
    this.playByKey(clipId, false, pitchRange ?? true);
  }

  /** Play an auxiliary bundled sound key (e.g. post-meal burp) respecting voice switches/volume. */
  playAuxSound(key: string, pitchRange: [number, number] | boolean = true): void {
    if (this.disposed || !this.config.voiceUrls[key]) return;
    if (!this.config.voiceEnabled || this.config.voiceMuted || this.config.voiceVolume <= 0) return;
    this.lastVoiceAt = performance.now();
    this.playByKey(key, false, pitchRange);
  }

  /** Show a specific line (e.g. track-triggered easter egg / synced lyric); respects the bubble switch. */
  showSpecialLine(text: string, durationMs?: number): void {
    if (this.disposed || !this.config.bubbleEnabled || !text) return;
    this.lastText = text;
    this.lastBubbleAt = performance.now();
    const hold =
      typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0
        ? Math.round(durationMs)
        : undefined;
    this.showBubble(text, hold);
  }

  /** Settings preview: always shows a fresh click-style line, even if disabled. */
  previewBubble(): void {
    if (this.disposed) return;
    const text = pickBubbleLine('click', this.config.bubbleCustomLines, this.lastText);
    this.lastText = text;
    this.showBubble(text, 3000);
  }

  /** Settings preview: plays the selected clip regardless of the voice switch (honours volume). */
  previewVoice(clipId: VoiceClipId): void {
    if (this.disposed || !isVoiceClipId(clipId)) return;
    this.playClip(clipId, true, false);
  }

  dismissBubble(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.fadeTimer !== null) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.bubbleEl.classList.remove('is-leaving', 'is-pop');
    const wasVisible = !this.bubbleEl.hidden;
    this.bubbleEl.hidden = true;
    if (wasVisible) this.hooks.onBubbleVisibilityChange?.(false);
  }

  stopVoice(): void {
    try {
      this.voice.pause();
    } catch {
      // Element torn down.
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.dismissBubble();
    this.stopVoice();
    this.voice.removeAttribute('src');
    try {
      this.voice.load();
    } catch {
      // Element torn down.
    }
  }

  private showBubble(text: string, durationOverride?: number): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.fadeTimer !== null) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    const wasHidden = this.bubbleEl.hidden;
    this.textEl.textContent = text;
    this.bubbleEl.classList.remove('is-leaving', 'is-pop');
    this.bubbleEl.hidden = false;
    // Replay the subtle pop animation even when replacing an already-visible line.
    void this.bubbleEl.offsetWidth;
    this.bubbleEl.classList.add('is-pop');
    if (wasHidden) this.hooks.onBubbleVisibilityChange?.(true);
    const chars = Array.from(text).length;
    const duration = durationOverride ?? Math.min(3400, Math.max(1900, 1500 + chars * 70));
    this.hideTimer = window.setTimeout(() => {
      this.hideTimer = null;
      this.bubbleEl.classList.remove('is-pop');
      this.bubbleEl.classList.add('is-leaving');
      this.fadeTimer = window.setTimeout(() => {
        this.fadeTimer = null;
        this.bubbleEl.classList.remove('is-leaving');
        this.bubbleEl.hidden = true;
        this.hooks.onBubbleVisibilityChange?.(false);
      }, BUBBLE_FADE_MS);
    }, duration);
  }

  private playClip(clipId: VoiceClipId, preview: boolean, jitterPitch: boolean): void {
    this.playByKey(clipId, preview, jitterPitch);
  }

  private playByKey(
    key: string,
    preview: boolean,
    pitch: [number, number] | boolean,
  ): void {
    const url = this.config.voiceUrls[key];
    if (!url) return;
    if (!preview && (!this.config.voiceEnabled || this.config.voiceMuted)) return;
    const volume = Math.min(1, Math.max(0, this.config.voiceVolume / 100));
    try {
      this.voice.pause();
      if (this.voice.getAttribute('src') !== url) {
        this.voice.src = url;
        this.voice.load();
      }
      this.voice.currentTime = 0;
      this.voice.volume = volume;
      this.voice.muted = false;
      // Subtle organic pitch variation on casual triggers; keep milestone/preview clips true to pitch.
      let rate = 1;
      if (Array.isArray(pitch)) {
        rate = pitch[0] + Math.random() * (pitch[1] - pitch[0]);
      } else if (pitch) {
        rate = 0.96 + Math.random() * 0.09;
      }
      this.voice.playbackRate = rate;
      if ('preservesPitch' in this.voice) {
        (this.voice as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = false;
      }
      this.hooks.onVoiceStart?.();
      const play = this.voice.play();
      if (play && typeof play.catch === 'function') {
        void play.catch(() => {
          this.hooks.onVoiceEnd?.();
        });
      }
    } catch {
      this.hooks.onVoiceEnd?.();
    }
  }
}
