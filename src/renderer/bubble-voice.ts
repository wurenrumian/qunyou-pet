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
  bubbleLineLength,
  pickVoiceClipId,
  shouldShowBubble,
  volumeToGain,
  type AuditionItemId,
  type BubbleMountId,
  type CustomBubbleLine,
  type VoiceClipId,
  type VoiceClipKind,
} from '../shared/bubble';
import { DOCK_BUBBLE_ENABLED_DEFAULT } from '../shared/types';
import {
  MIN_ATTACK_SEC,
  STOP_FADE_SEC,
  acquireSharedAudioActivity,
  disconnectLater,
  getSafetyBus,
  getSharedAudioContext,
  releaseSharedAudioActivity,
  safeDisconnect,
  scheduleAttack,
  scheduleLinearFadeOut,
  scheduleSharedAudioIdleSuspend,
} from './audio-bus';

/** Who currently owns the speech bubble; higher priority bubbles never get overwritten by lower ones. */
export type BubbleOwner = 'interaction' | 'lyric' | 'easterEgg' | 'milestone' | 'preview' | 'dock';

const OWNER_PRIORITY: Record<BubbleOwner, number> = {
  interaction: 1,
  lyric: 2,
  easterEgg: 2,
  dock: 2,
  milestone: 3,
  preview: 4,
};

type VoiceInterrupt = 'casual' | 'milestone' | 'preview';

export interface BubbleVoiceConfig {
  bubbleEnabled: boolean;
  /** Side-docked bubble gate for all docked triggers (click/keyboard/idle/dock). */
  dockBubbleEnabled: boolean;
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
  dockBubbleEnabled: DOCK_BUBBLE_ENABLED_DEFAULT,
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
  /** Reads a bundled short clip by registry key for WebAudio pre-decoding (fallback: HTMLAudio). */
  readVoiceAsset?: (key: string) => Promise<ArrayBuffer>;
}

const VOICE_TRIGGER_COOLDOWN_MS = 450;
const BUBBLE_REPLACE_COOLDOWN_MS = 1600;
const BUBBLE_FADE_MS = 150;
const MILESTONE_FALLBACK_MS = 1200;
/** Hard cap on concurrent decoded WebAudio voice/aux SFX buffer sources. */
const MAX_CONCURRENT_VOICE_SOURCES = 4;

interface ActiveVoiceEntry {
  kind: VoiceClipKind;
  interrupt: VoiceInterrupt;
  gainNode: GainNode;
  startedAt: number;
}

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
  private readonly lastMountAt: Partial<Record<BubbleMountId, number>> = {};
  private currentOwner: BubbleOwner | null = null;
  private playingKind: VoiceClipKind | null = null;
  private htmlAudioPlaying = false;
  private htmlPlayToken = 0;
  private voiceActive = false;
  private milestonePlayingUntil = 0;
  private dockActive = false;
  private disposed = false;
  private audioContext: AudioContext | null = null;
  private readonly voiceBuffers = new Map<string, AudioBuffer>();
  private readonly voiceBufferLoads = new Map<string, Promise<AudioBuffer | null>>();
  private readonly activeSources = new Map<AudioBufferSourceNode, ActiveVoiceEntry>();
  private sourceOrder = 0;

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
    this.voice.addEventListener('error', this.handleHtmlVoiceEnd);
    this.voice.addEventListener('ended', this.handleHtmlVoiceEnd);
    this.voice.addEventListener('pause', this.handleHtmlVoiceEnd);
    // Start with defensive defaults in case a stale bundle renders before config arrives.
    this.bubbleEl.hidden = true;
  }

  setConfig(next: Partial<BubbleVoiceConfig>): void {
    this.config = {
      bubbleEnabled: next.bubbleEnabled ?? this.config.bubbleEnabled,
      dockBubbleEnabled: next.dockBubbleEnabled ?? this.config.dockBubbleEnabled,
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
    if (!this.config.bubbleEnabled || (this.dockActive && !this.config.dockBubbleEnabled)) {
      this.dismissBubble();
    }
    if (this.config.voiceEnabled && !this.config.voiceMuted) {
      this.preloadVoiceBuffers();
    }
    if (this.config.voiceMuted || !this.config.voiceEnabled) this.stopKind('voice');
    if (this.config.voiceMuted || !this.config.sfxEnabled) this.stopKind('sfx');
  }

  private readonly handleHtmlVoiceEnd = (): void => {
    if (!this.htmlAudioPlaying && this.playingKind === null) return;
    this.playingKind = null;
    this.htmlAudioPlaying = false;
    this.syncVoiceActive();
  };

  private syncVoiceActive(): void {
    const shouldBeActive = this.activeSources.size > 0 || this.htmlAudioPlaying;
    if (shouldBeActive && !this.voiceActive) {
      this.voiceActive = true;
      this.hooks.onVoiceStart?.();
    } else if (!shouldBeActive && this.voiceActive) {
      this.voiceActive = false;
      this.hooks.onVoiceEnd?.();
    }
  }

  isVisible(): boolean {
    return !this.bubbleEl.hidden;
  }

  currentBubbleOwner(): BubbleOwner | null {
    return this.bubbleEl.hidden ? null : this.currentOwner;
  }

  /** Side-docked mode: dock bubbles become the only bubble source; hidden ones never hold state. */
  setDockActive(active: boolean): void {
    if (this.dockActive === active) return;
    this.dockActive = active;
    if (active) {
      // Any bubble already on screen would be clipped/hidden at the screen edge; clear it so it
      // cannot block dock bubbles through owner priority or the replace cooldown.
      this.dismissBubble();
      return;
    }
    if (this.currentOwner === 'dock') this.dismissBubble('dock');
  }

  /** Close a visible dock bubble (e.g. when the pet window hides to tray). */
  dismissDockBubble(): void {
    this.dismissBubble('dock');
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
    if (mount === 'dock' && !this.dockActive) return;
    const now = performance.now();
    const spec = BUBBLE_MOUNTS[mount];
    const isMilestone = spec.alwaysShow;
    const cooldownMs = spec.cooldownMs ?? 0;
    const coolingDown =
      !isMilestone &&
      cooldownMs > 0 &&
      now - (this.lastMountAt[mount] ?? Number.NEGATIVE_INFINITY) < cooldownMs;
    if (
      this.config.bubbleEnabled &&
      (!this.dockActive || this.config.dockBubbleEnabled)
    ) {
      const owner: BubbleOwner = this.dockActive
        ? 'dock'
        : isMilestone
          ? 'milestone'
          : 'interaction';
      const busyReading =
        !this.bubbleEl.hidden && now - this.lastBubbleAt < BUBBLE_REPLACE_COOLDOWN_MS;
      const shouldShow =
        !coolingDown &&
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
          this.lastMountAt[mount] = now;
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

  /** Resume/warm the shared AudioContext ahead of scheduled sounds (e.g. feed chomps). */
  primeAudio(): void {
    if (this.disposed || this.config.voiceMuted) return;
    if (!this.config.voiceEnabled && !this.config.sfxEnabled) return;
    if (this.config.voiceVolume <= 0) return;
    this.ensureAudioContext(true);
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
    if (this.dockActive) {
      if (!this.config.dockBubbleEnabled || owner === 'lyric') return;
      const dockOwner: BubbleOwner = 'dock';
      if (!this.canDisplay(dockOwner)) return;
      this.lastText = text;
      this.lastBubbleAt = performance.now();
      const hold =
        typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0
          ? Math.round(durationMs)
          : undefined;
      this.showBubble(text, hold, dockOwner);
      return;
    }
    if (!this.canDisplay(owner)) return;
    this.lastText = text;
    this.lastBubbleAt = performance.now();
    const hold =
      typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0
        ? Math.round(durationMs)
        : undefined;
    this.showBubble(text, hold, owner);
  }

  /**
   * Show an explicit combo-step bubble: respects `bubbleEnabled` and owner priority
   * (`interaction`, so it never clobbers milestone/lyric/preview), while bypassing random
   * chance and cooldowns so user-authored steps respond predictably.
   */
  showComboBubble(
    spec: { mode: 'mount'; mount: BubbleMountId } | { mode: 'text'; text: string },
  ): void {
    if (this.disposed || !this.config.bubbleEnabled) return;
    if (this.dockActive) return;
    if (!this.canDisplay('interaction')) return;
    let text: string | null;
    if (spec.mode === 'text') {
      const trimmed = spec.text.trim();
      text = trimmed.length > 0 ? trimmed : null;
    } else {
      text = pickBubbleLine(spec.mount, {
        customLines: this.config.bubbleCustomLines,
        mixBuiltin: this.config.bubbleMixBuiltin,
        disabledMounts: this.config.bubbleDisabledMounts,
        disabledLines: this.config.bubbleDisabledLines,
        lastLine: this.lastText,
      });
    }
    if (!text) return;
    this.lastText = text;
    this.lastBubbleAt = performance.now();
    this.showBubble(text, undefined, 'interaction');
  }

  /** Settings preview: always shows a fresh line for the mount (or a specific text), even if disabled. */
  previewBubble(mount?: BubbleMountId, text?: string): void {
    if (this.disposed) return;
    // While docked, settings previews render as dock bubbles so the line stays visible at the edge.
    const previewOwner: BubbleOwner = this.dockActive ? 'dock' : 'preview';
    const fixed = typeof text === 'string' ? text.trim() : '';
    if (fixed) {
      this.lastText = fixed;
      this.showBubble(fixed, 3000, previewOwner);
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
    this.showBubble(picked, 3000, previewOwner);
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
    this.bubbleEl.classList.remove('is-leaving', 'is-pop', 'is-dock');
    const wasVisible = !this.bubbleEl.hidden;
    this.bubbleEl.hidden = true;
    this.currentOwner = null;
    if (wasVisible) this.hooks.onBubbleVisibilityChange?.(false);
  }

  stopVoice(): void {
    this.milestonePlayingUntil = 0;
    for (const source of [...this.activeSources.keys()]) {
      this.fadeOutAndStopSource(source);
    }
    this.htmlPlayToken += 1;
    this.playingKind = null;
    this.htmlAudioPlaying = false;
    try {
      this.voice.pause();
    } catch {
      // Element torn down.
    }
    this.syncVoiceActive();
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
    const context = this.audioContext;
    this.audioContext = null;
    if (context) void context.close().catch(() => undefined);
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
    this.bubbleEl.classList.toggle('is-dock', owner === 'dock');
    this.bubbleEl.hidden = false;
    this.currentOwner = owner;
    // Replay the subtle pop animation even when replacing an already-visible line.
    void this.bubbleEl.offsetWidth;
    this.bubbleEl.classList.add('is-pop');
    if (wasHidden) this.hooks.onBubbleVisibilityChange?.(true);
    const chars = bubbleLineLength(text);
    const duration = durationOverride ?? Math.min(4800, Math.max(1800, 1500 + chars * 170));
    this.hideTimer = window.setTimeout(() => {
      this.hideTimer = null;
      this.bubbleEl.classList.remove('is-pop');
      this.bubbleEl.classList.add('is-leaving');
      this.fadeTimer = window.setTimeout(() => {
        this.fadeTimer = null;
        this.bubbleEl.classList.remove('is-leaving', 'is-dock');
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
    const buffer = this.voiceBuffers.get(key);
    if (buffer) {
      this.playBuffer(key, buffer, preview, pitch, kind, interrupt);
      return;
    }
    if (this.hooks.readVoiceAsset) void this.loadVoiceBuffer(key);
    this.playHtmlAudio(key, url, preview, pitch, kind, interrupt);
  }

  private playBuffer(
    key: string,
    buffer: AudioBuffer,
    preview: boolean,
    pitch: [number, number] | boolean,
    kind: VoiceClipKind,
    interrupt: VoiceInterrupt,
  ): void {
    const context = this.ensureAudioContext(true);
    if (!context) {
      const url = this.config.voiceUrls[key];
      if (url) this.playHtmlAudio(key, url, preview, pitch, kind, interrupt);
      return;
    }
    const targetGain = volumeToGain(this.config.voiceVolume);
    if (!preview && targetGain <= 0) return;

    // Polyphony cap: gracefully fade out the oldest active source (preferring casual over milestone).
    while (this.activeSources.size >= MAX_CONCURRENT_VOICE_SOURCES) {
      const victim = this.pickPolyphonyVictim();
      if (!victim) break;
      this.fadeOutAndStopSource(victim);
    }

    const rate = this.resolvePitchRate(pitch);
    // After idle the shared context may still be resuming: leave headroom so the attack
    // envelope starts once audio time advances instead of being skipped (audible click).
    const now = context.currentTime + (context.state === 'running' ? 0 : 0.04);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gainNode = context.createGain();
    if (targetGain > 0) {
      scheduleAttack(gainNode.gain, targetGain, now, MIN_ATTACK_SEC);
    } else {
      gainNode.gain.setValueAtTime(0, now);
    }
    const bus = getSafetyBus(context);
    source.connect(gainNode);
    gainNode.connect(bus.input);
    const durationMs = (buffer.duration * 1000) / rate;
    if (interrupt === 'milestone') {
      this.milestonePlayingUntil = Math.max(this.milestonePlayingUntil, performance.now() + durationMs);
    }
    this.activeSources.set(source, {
      kind,
      interrupt,
      gainNode,
      startedAt: ++this.sourceOrder,
    });
    acquireSharedAudioActivity();
    source.onended = () => this.finishSource(source);
    try {
      source.start(now);
    } catch {
      this.finishSource(source);
      return;
    }
    this.syncVoiceActive();
  }

  private playHtmlAudio(
    _key: string,
    url: string,
    _preview: boolean,
    pitch: [number, number] | boolean,
    kind: VoiceClipKind,
    interrupt: VoiceInterrupt,
  ): void {
    const gain = volumeToGain(this.config.voiceVolume);
    const token = ++this.htmlPlayToken;
    try {
      // Suppress the synchronous/async 'pause' event caused by replacing an in-flight clip.
      this.htmlAudioPlaying = false;
      this.playingKind = null;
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
      if (interrupt === 'milestone') {
        this.milestonePlayingUntil = Math.max(this.milestonePlayingUntil, performance.now() + clipMs);
      }
      this.playingKind = kind;
      this.htmlAudioPlaying = true;
      this.syncVoiceActive();
      const play = this.voice.play();
      if (play && typeof play.catch === 'function') {
        void play.catch(() => {
          if (this.htmlPlayToken !== token) return;
          this.playingKind = null;
          this.htmlAudioPlaying = false;
          this.syncVoiceActive();
        });
      }
    } catch {
      if (this.htmlPlayToken !== token) return;
      this.playingKind = null;
      this.htmlAudioPlaying = false;
      this.syncVoiceActive();
    }
  }

  private resolvePitchRate(pitch: [number, number] | boolean): number {
    if (Array.isArray(pitch)) return pitch[0] + Math.random() * (pitch[1] - pitch[0]);
    if (pitch) return 0.96 + Math.random() * 0.09;
    return 1;
  }

  private ensureAudioContext(resume = true): AudioContext | null {
    const ctx = getSharedAudioContext(resume);
    this.audioContext = ctx;
    return ctx;
  }

  private loadVoiceBuffer(key: string): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.voiceBufferLoads.get(key);
    if (pending) return pending;
    const reader = this.hooks.readVoiceAsset;
    if (!reader || !this.config.voiceUrls[key]) return Promise.resolve(null);
    const context = this.ensureAudioContext(false);
    if (!context) return Promise.resolve(null);
    const promise = reader(key)
      .then((data) => {
        if (!data || data.byteLength === 0) return null;
        return context.decodeAudioData(data.slice(0));
      })
      .then((buffer) => {
        if (buffer) this.voiceBuffers.set(key, buffer);
        scheduleSharedAudioIdleSuspend(250);
        return buffer;
      })
      .catch(() => null)
      .finally(() => {
        this.voiceBufferLoads.delete(key);
      });
    this.voiceBufferLoads.set(key, promise);
    return promise;
  }

  private preloadVoiceBuffers(): void {
    if (!this.hooks.readVoiceAsset) return;
    for (const key of Object.keys(this.config.voiceUrls)) void this.loadVoiceBuffer(key);
  }

  private pickPolyphonyVictim(): AudioBufferSourceNode | null {
    let victim: AudioBufferSourceNode | null = null;
    let victimEntry: ActiveVoiceEntry | null = null;
    for (const [source, entry] of this.activeSources) {
      if (!victimEntry) {
        victim = source;
        victimEntry = entry;
        continue;
      }
      const currProtected = entry.interrupt === 'milestone';
      const bestProtected = victimEntry.interrupt === 'milestone';
      if (bestProtected && !currProtected) {
        victim = source;
        victimEntry = entry;
      } else if (bestProtected === currProtected && entry.startedAt < victimEntry.startedAt) {
        victim = source;
        victimEntry = entry;
      }
    }
    return victim;
  }

  private fadeOutAndStopSource(source: AudioBufferSourceNode): void {
    const entry = this.activeSources.get(source);
    if (!entry) return;
    this.activeSources.delete(source);
    source.onended = null;
    const context = this.audioContext;
    if (!context) {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
      safeDisconnect([source, entry.gainNode]);
      releaseSharedAudioActivity();
      return;
    }
    const now = context.currentTime;
    const fadeEnd = scheduleLinearFadeOut(
      entry.gainNode.gain,
      entry.gainNode.gain.value,
      now,
      STOP_FADE_SEC,
    );
    const stopAt = fadeEnd + 0.004;
    try {
      source.stop(stopAt);
    } catch {
      // Already stopped.
    }
    disconnectLater([source, entry.gainNode], Math.ceil((stopAt - now) * 1000) + 40);
    window.setTimeout(() => releaseSharedAudioActivity(), Math.ceil((stopAt - now) * 1000) + 60);
  }

  private finishSource(source: AudioBufferSourceNode): void {
    const entry = this.activeSources.get(source);
    if (!entry) return;
    this.activeSources.delete(source);
    source.onended = null;
    safeDisconnect([source, entry.gainNode]);
    releaseSharedAudioActivity();
    this.syncVoiceActive();
  }

  private stopKind(kind: VoiceClipKind): void {
    if (kind === 'voice') this.milestonePlayingUntil = 0;
    for (const [source, entry] of [...this.activeSources]) {
      if (entry.kind !== kind) continue;
      this.fadeOutAndStopSource(source);
    }
    if (this.playingKind === kind) {
      this.htmlPlayToken += 1;
      this.playingKind = null;
      this.htmlAudioPlaying = false;
      try {
        this.voice.pause();
      } catch {
        // Element torn down.
      }
    }
    this.syncVoiceActive();
  }
}
