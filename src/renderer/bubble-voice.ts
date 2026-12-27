import {
  BUBBLE_ENABLED_DEFAULT,
  VOICE_ENABLED_DEFAULT,
  VOICE_MUTED_DEFAULT,
  VOICE_VOLUME_DEFAULT,
  isVoiceClipId,
  normalizeBubbleCustomLines,
  normalizeVoiceVolume,
  pickBubbleLine,
  pickVoiceClipId,
  type BubbleTrigger,
  type VoiceClipId,
} from '../shared/bubble';

export interface BubbleVoiceConfig {
  bubbleEnabled: boolean;
  bubbleCustomLines: string[];
  voiceEnabled: boolean;
  voiceVolume: number;
  voiceMuted: boolean;
  voiceUrls: Record<string, string>;
}

const DEFAULT_CONFIG: BubbleVoiceConfig = {
  bubbleEnabled: BUBBLE_ENABLED_DEFAULT,
  bubbleCustomLines: [],
  voiceEnabled: VOICE_ENABLED_DEFAULT,
  voiceVolume: VOICE_VOLUME_DEFAULT,
  voiceMuted: VOICE_MUTED_DEFAULT,
  voiceUrls: {},
};

/**
 * Owns the speech bubble above the pig and one short voice <audio> element.
 * Text comes from shared/bubble.ts (built-in lines rotated with no immediate repeat,
 * custom lines replacing gameplay small talk). Voice clips are keyed by trigger.
 */
export class BubbleVoiceController {
  private readonly bubbleEl: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly voice: HTMLAudioElement;
  private config: BubbleVoiceConfig = { ...DEFAULT_CONFIG };
  private hideTimer: number | null = null;
  private lastText: string | null = null;
  private lastClipId: VoiceClipId | null = null;
  private disposed = false;

  constructor() {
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
      // A missing/corrupt clip must never break interaction; the bubble still shows.
    });
    // Start with defensive defaults in case a stale bundle renders before config arrives.
    this.bubbleEl.hidden = true;
  }

  setConfig(next: Partial<BubbleVoiceConfig>): void {
    this.config = {
      bubbleEnabled: next.bubbleEnabled ?? this.config.bubbleEnabled,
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

  trigger(trigger: BubbleTrigger): void {
    if (this.disposed) return;
    if (this.config.bubbleEnabled) {
      const text = pickBubbleLine(trigger, this.config.bubbleCustomLines, this.lastText);
      this.lastText = text;
      this.showBubble(text);
    }
    if (
      this.config.voiceEnabled &&
      !this.config.voiceMuted &&
      this.config.voiceVolume > 0
    ) {
      const clipId = pickVoiceClipId(trigger, this.lastClipId);
      if (clipId) {
        this.lastClipId = clipId;
        this.playClip(clipId, false);
      }
    }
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
    this.playClip(clipId, true);
  }

  dismissBubble(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    this.bubbleEl.hidden = true;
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
    this.textEl.textContent = text;
    this.bubbleEl.hidden = false;
    if (this.hideTimer !== null) window.clearTimeout(this.hideTimer);
    const chars = Array.from(text).length;
    const duration = durationOverride ?? Math.min(3400, Math.max(1900, 1500 + chars * 70));
    this.hideTimer = window.setTimeout(() => {
      this.hideTimer = null;
      this.bubbleEl.hidden = true;
    }, duration);
  }

  private playClip(clipId: VoiceClipId, preview: boolean): void {
    const url = this.config.voiceUrls[clipId];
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
      const play = this.voice.play();
      if (play && typeof play.catch === 'function') {
        void play.catch(() => {
          // Autoplay policy/missing asset: silently ignore.
        });
      }
    } catch {
      // Audio element unavailable.
    }
  }
}
