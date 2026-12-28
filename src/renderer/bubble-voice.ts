import {
  BUBBLE_CHANCE_DEFAULT,
  BUBBLE_ENABLED_DEFAULT,
  BUBBLE_MIX_BUILTIN_DEFAULT,
  BUBBLE_MOUNTS,
  SFX_ENABLED_DEFAULT,
  VOICE_ENABLED_DEFAULT,
  VOICE_MUTED_DEFAULT,
  VOICE_VOLUME_DEFAULT,
  isAuditionItemId,
  isVoiceClipId,
  normalizeBubbleChance,
  normalizeBubbleCustomLines,
  normalizeDisabledBuiltinLines,
  normalizeDisabledBubbleMounts,
  normalizeVoiceVolume,
  pickBubbleLine,
  pickVoiceClipId,
  shouldShowBubble,
  volumeToGain,
  type AuditionItemId,
  type BubbleMountId,
  type CustomBubbleLine,
  type VoiceClipId,
  type VoiceClipKind,
} from '../shared/bubble';

/** Who currently owns the speech bubble; higher priority bubbles never get overwritten by lower ones. */
export type BubbleOwner = 'interaction' | 'lyric' | 'easterEgg' | 'milestone' | 'preview';

const OWNER_PRIORITY: Record<BubbleOwner, number> = {
  interaction: 1,
  lyric: 2,
  easterEgg: 2,
  milestone: 3,
  preview: 4,
};

type VoiceInterrupt = 'casual' | 'milestone' | 'preview';

export interface BubbleVoiceConfig {
  bubbleEnabled: boolean;
  bubbleChance: number;
  bubbleCustomLines: CustomBubbleLine[];
  bubbleMixBuiltin: boolean;
  bubbleDisabledMounts: BubbleMountId[];
  bubbleDisabledLines: string[];
  voiceEnabled: boolean;
  sfxEnabled: boolean;
  voiceVolume: number;
  voiceMuted: boolean;
  voiceUrls: Record<string, string>;
}

const DEFAULT_CONFIG: BubbleVoiceConfig = {
  bubbleEnabled: BUBBLE_ENABLED_DEFAULT,
  bubbleChance: BUBBLE_CHANCE_DEFAULT,
  bubbleCustomLines: [],
  bubbleMixBuiltin: BUBBLE_MIX_BUILTIN_DEFAULT,
  bubbleDisabledMounts: [],
  bubbleDisabledLines: [],
  voiceEnabled: VOICE_ENABLED_DEFAULT,
  sfxEnabled: SFX_ENABLED_DEFAULT,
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
const MILESTONE_FALLBACK_MS = 1200;

/**
 * Owns the speech bubble above the pig and one short voice <audio> element.
 * Text comes from shared/bubble.ts (mount registry + custom line collections).
 * Voice clips are keyed by mount; sound effects (burp) share the element and volume curve.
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
  private currentOwner: BubbleOwner | null = null;
  private playingKind: VoiceClipKind | null = null;
  private milestonePlayingUntil = 0;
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
      this.playingKind = null;
      this.hooks.onVoiceEnd?.();
    });
    this.voice.addEventListener('ended', () => {
      this.playingKind = null;
      this.hooks.onVoiceEnd?.();
    });
    this.voice.addEventListener('pause', () => {
      this.playingKind = null;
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
      bubbleCustomLines:
        next.bubbleCustomLines !== undefined
          ? normalizeBubbleCustomLines(next.bubbleCustomLines)
          : this.config.bubbleCustomLines,
      bubbleMixBuiltin: next.bubbleMixBuiltin ?? this.config.bubbleMixBuiltin,
      bubbleDisabledMounts:
        next.bubbleDisabledMounts !== undefined
          ? normalizeDisabledBubbleMounts(next.bubbleDisabledMounts)
          : this.config.bubbleDisabledMounts,
      bubbleDisabledLines:
        next.bubbleDisabledLines !== undefined
          ? normalizeDisabledBuiltinLines(next.bubbleDisabledLines)
          : this.config.bubbleDisabledLines,
      voiceEnabled: next.voiceEnabled ?? this.config.voiceEnabled,
      sfxEnabled: next.sfxEnabled ?? this.config.sfxEnabled,
      voiceVolume:
        next.voiceVolume !== undefined
          ? (normalizeVoiceVolume(next.voiceVolume) ?? this.config.voiceVolume)
          : this.config.voiceVolume,
      voiceMuted: next.voiceMuted ?? this.config.voiceMuted,
      voiceUrls: next.voiceUrls ? { ...next.voiceUrls } : this.config.voiceUrls,
    };
    if (!this.config.bubbleEnabled) this.dismissBubble();
    const categoryOff =
      this.playingKind === 'voice'
        ? !this.config.voiceEnabled
        : this.playingKind === 'sfx'
          ? !this.config.sfxEnabled
          : false;
    if (this.config.voiceMuted || categoryOff) this.stopVoice();
  }

  isVisible(): boolean {
    return !this.bubbleEl.hidden;
  }

  currentBubbleOwner(): BubbleOwner | null {
    return this.bubbleEl.hidden ? null : this.currentOwner;
  }

  /**
   * Volume percent for explicit sound effects (猪叫 long-press stream): honours mute and
   * the sfx switch, but stays usable when only ambient voice clips are switched off.
   */
  effectGainPercent(): number {
    if (this.config.voiceMuted || !this.config.sfxEnabled) return 0;
    return this.config.voiceVolume;
  }

  /** Volume percent for settings previews: bypasses switches and mute, keeps the slider. */
  previewVolumePercent(): number {
    return this.config.voiceVolume;
  }

  private canDisplay(owner: BubbleOwner): boolean {
    if (this.bubbleEl.hidden || this.currentOwner === null) return true;
    return OWNER_PRIORITY[owner] >= OWNER_PRIORITY[this.currentOwner];
  }

  trigger(
    mount: BubbleMountId,
    dragFeedKind?: 'text' | 'image',
    options?: { skipVoice?: boolean },
  ): void {
    if (this.disposed) return;
    const now = performance.now();
    const isMilestone = BUBBLE_MOUNTS[mount].alwaysShow;
    if (this.config.bubbleEnabled) {
      const owner: BubbleOwner = isMilestone ? 'milestone' : 'interaction';
      const busyReading =
        !this.bubbleEl.hidden && now - this.lastBubbleAt < BUBBLE_REPLACE_COOLDOWN_MS;
      const shouldShow =
        this.canDisplay(owner) &&
        (isMilestone || (!busyReading && shouldShowBubble(mount, this.config.bubbleChance)));
      if (shouldShow) {
        const text = pickBubbleLine(mount, {
          customLines: this.config.bubbleCustomLines,
          mixBuiltin: this.config.bubbleMixBuiltin,
          disabledMounts: this.config.bubbleDisabledMounts,
          disabledLines: this.config.bubbleDisabledLines,
          lastLine: this.lastText,
          dragFeedKind,
        });
        if (text) {
          this.lastText = text;
          this.lastBubbleAt = now;
          this.showBubble(text, undefined, owner);
        }
      }
    }
    if (
      !options?.skipVoice &&
      this.config.voiceEnabled &&
      !this.config.voiceMuted &&
      this.config.voiceVolume > 0
    ) {
      if (!isMilestone && now - this.lastVoiceAt < VOICE_TRIGGER_COOLDOWN_MS) return;
      if (!isMilestone && now < this.milestonePlayingUntil) return;
      const clipId = pickVoiceClipId(mount, this.lastClipId);
      if (clipId) {
        this.lastClipId = clipId;
        this.lastVoiceAt = now;
        this.playClip(
          clipId,
          false,
          !isMilestone,
          isMilestone ? 'milestone' : 'casual',
        );
      }
    }
  }

  /** Play a voice clip directly without popping a speech bubble (e.g. synced feeding chomps). */
  playClipOnly(clipId: VoiceClipId, pitchRange?: [number, number] | boolean): void {
    if (this.disposed || !isVoiceClipId(clipId)) return;
    if (!this.config.voiceEnabled || this.config.voiceMuted || this.config.voiceVolume <= 0) return;
    this.lastClipId = clipId;
    this.lastVoiceAt = performance.now();
    this.playByKey(clipId, false, pitchRange ?? true, 'voice', 'casual');
  }

  /** Play an auxiliary bundled sound key (e.g. post-meal burp) as a sound effect. */
  playAuxSound(key: string, pitchRange: [number, number] | boolean = true): void {
    if (this.disposed || !this.config.voiceUrls[key]) return;
    if (!this.config.sfxEnabled || this.config.voiceMuted || this.config.voiceVolume <= 0) return;
    this.lastVoiceAt = performance.now();
    this.playByKey(key, false, pitchRange, 'sfx', 'casual');
  }

  /** Show a specific line (lyric / easter egg); respects the bubble switch and owner priority. */
  showSpecialLine(
    text: string,
    durationMs?: number,
    owner: BubbleOwner = 'easterEgg',
  ): void {
    if (this.disposed || !this.config.bubbleEnabled || !text) return;
    if (!this.canDisplay(owner)) return;
    this.lastText = text;
    this.lastBubbleAt = performance.now();
    const hold =
      typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0
        ? Math.round(durationMs)
        : undefined;
    this.showBubble(text, hold, owner);
  }

  /** Settings preview: always shows a fresh line for the mount (or a specific text), even if disabled. */
  previewBubble(mount?: BubbleMountId, text?: string): void {
    if (this.disposed) return;
    const fixed = typeof text === 'string' ? text.trim() : '';
    if (fixed) {
      this.lastText = fixed;
      this.showBubble(fixed, 3000, 'preview');
      return;
    }
    const target = mount ?? 'click';
    const picked = pickBubbleLine(target, {
      customLines: this.config.bubbleCustomLines,
      mixBuiltin: this.config.bubbleMixBuiltin,
      disabledMounts: this.config.bubbleDisabledMounts,
      disabledLines: this.config.bubbleDisabledLines,
      lastLine: this.lastText,
    });
    if (!picked) return;
    this.lastText = picked;
    this.showBubble(picked, 3000, 'preview');
  }

  /** Settings preview: plays the selected clip or effect regardless of switches (honours volume). */
  previewVoice(itemId: AuditionItemId): void {
    if (this.disposed || !isAuditionItemId(itemId)) return;
    if (itemId === 'burp') {
      this.playByKey('burp', true, false, 'sfx', 'preview');
      return;
    }
    if (itemId === 'long-squeal') return;
    if (isVoiceClipId(itemId)) this.playClip(itemId, true, false, 'preview');
  }

  /** Close the bubble; with `expectedOwner`, only close it when that source still owns it. */
  dismissBubble(expectedOwner?: BubbleOwner): void {
    if (expectedOwner && this.currentOwner !== expectedOwner) return;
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
    this.currentOwner = null;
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

  private showBubble(
    text: string,
    durationOverride: number | undefined,
    owner: BubbleOwner,
  ): void {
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
    this.currentOwner = owner;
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
        this.currentOwner = null;
        this.hooks.onBubbleVisibilityChange?.(false);
      }, BUBBLE_FADE_MS);
    }, duration);
  }

  private playClip(
    clipId: VoiceClipId,
    preview: boolean,
    jitterPitch: boolean,
    interrupt: VoiceInterrupt,
  ): void {
    this.playByKey(clipId, preview, jitterPitch, 'voice', interrupt);
  }

  private playByKey(
    key: string,
    preview: boolean,
    pitch: [number, number] | boolean,
    kind: VoiceClipKind,
    interrupt: VoiceInterrupt,
  ): void {
    const url = this.config.voiceUrls[key];
    if (!url) return;
    if (!preview) {
      if (this.config.voiceMuted) return;
      if (kind === 'voice' && (!this.config.voiceEnabled || this.config.voiceVolume <= 0)) return;
      if (kind === 'sfx' && (!this.config.sfxEnabled || this.config.voiceVolume <= 0)) return;
      if (interrupt === 'casual' && performance.now() < this.milestonePlayingUntil) return;
    }
    const gain = volumeToGain(this.config.voiceVolume);
    try {
      this.voice.pause();
      if (this.voice.getAttribute('src') !== url) {
        this.voice.src = url;
        this.voice.load();
      }
      this.voice.currentTime = 0;
      this.voice.volume = gain;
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
      const clipMs =
        Number.isFinite(this.voice.duration) && this.voice.duration > 0
          ? (this.voice.duration * 1000) / rate
          : MILESTONE_FALLBACK_MS;
      this.milestonePlayingUntil = interrupt === 'milestone' ? performance.now() + clipMs : 0;
      this.playingKind = kind;
      this.hooks.onVoiceStart?.();
      const play = this.voice.play();
      if (play && typeof play.catch === 'function') {
        void play.catch(() => {
          this.playingKind = null;
          this.hooks.onVoiceEnd?.();
        });
      }
    } catch {
      this.playingKind = null;
      this.hooks.onVoiceEnd?.();
    }
  }
}
