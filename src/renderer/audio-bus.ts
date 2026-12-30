/**
 * Shared WebAudio safety bus, soft limiter, anti-click envelope helpers, and polyphony-capped
 * voice registry for synthesized SFX and voice clip playback. Zero external dependencies.
 *
 * Works identically on live `AudioContext` and `OfflineAudioContext` (`BaseAudioContext`).
 */

/** Target ceiling before soft-clipper saturation (~-1.51 dBFS) leaving margin for 2x oversampling. */
export const SAFETY_CEILING_LINEAR = 0.84;
/** Gentle linear knee below which quiet/normal audio passes with zero harmonic coloration. */
const SOFT_CLIP_KNEE_LINEAR = 0.48;
/** Curve table resolution for smooth C1 soft clipping. */
const SOFT_CLIP_CURVE_SIZE = 4096;

/** Shared master lowpass cutoff softening digital aliasing / sawtooth harshness. */
export const MASTER_DEHARSH_HZ = 9200;
/** Shared anti-click minimum attack ramp (seconds). */
export const MIN_ATTACK_SEC = 0.004;
/** Shared smooth stop fade-out duration (seconds) before scheduled sources actually stop. */
export const STOP_FADE_SEC = 0.012;
/** Extra buffer after fade-out before calling `source.stop()` so the waveform reaches silence first. */
const STOP_SOURCE_MARGIN_SEC = 0.004;
/** Delay after fade-out before disconnecting nodes from the graph. */
const DISCONNECT_MARGIN_MS = 40;

/** Global maximum concurrent active synth voice buses on one AudioContext. */
export const MAX_SYNTH_VOICES = 8;
/** Hard safety cap on total active scheduled source nodes tracked across synth voices. */
export const MAX_SYNTH_SOURCES = 72;

export interface SafetyBus {
  readonly context: BaseAudioContext;
  readonly input: GainNode;
  readonly lowpass: BiquadFilterNode;
  readonly compressor: DynamicsCompressorNode;
  readonly preTrim: GainNode;
  readonly limiter: WaveShaperNode;
  readonly output: GainNode;
}

const busCache = new WeakMap<BaseAudioContext, SafetyBus>();

/** Idle grace window before suspending the shared AudioContext so rapid SFX stay instant. */
const AUDIO_IDLE_SUSPEND_MS = 2500;
let sharedAudioContext: AudioContext | null = null;
let sharedExternalActivity = 0;
let sharedSuspendTimer: number | null = null;
let sharedBusyUntil = 0;

function cancelSharedSuspendTimer(): void {
  if (sharedSuspendTimer !== null) {
    window.clearTimeout(sharedSuspendTimer);
    sharedSuspendTimer = null;
  }
}

function hasActiveVoicesOn(context: BaseAudioContext): boolean {
  const set = activeVoicesByCtx.get(context);
  if (!set || set.size === 0) return false;
  for (const voice of set) {
    if (!voice.isStopped()) return true;
  }
  return false;
}

/**
 * Schedules the shared AudioContext to suspend once all synth voices and external voice sources
 * have gone quiet for `AUDIO_IDLE_SUSPEND_MS`. Prevents Chromium's audio render thread and
 * 2x-oversampled safety bus from burning idle CPU on silence.
 */
export function scheduleSharedAudioIdleSuspend(delayMs = AUDIO_IDLE_SUSPEND_MS): void {
  const ctx = sharedAudioContext;
  if (!ctx || ctx.state !== 'running') return;
  if (sharedExternalActivity > 0 || hasActiveVoicesOn(ctx)) {
    cancelSharedSuspendTimer();
    return;
  }
  const waitMs = Math.max(delayMs, Math.ceil(sharedBusyUntil - performance.now()) + 200);
  cancelSharedSuspendTimer();
  sharedSuspendTimer = window.setTimeout(() => {
    sharedSuspendTimer = null;
    const current = sharedAudioContext;
    if (!current || current.state !== 'running') return;
    if (sharedExternalActivity > 0 || hasActiveVoicesOn(current)) return;
    if (performance.now() < sharedBusyUntil) {
      scheduleSharedAudioIdleSuspend(AUDIO_IDLE_SUSPEND_MS);
      return;
    }
    void current.suspend().catch(() => undefined);
  }, Math.max(200, waitMs));
}

/**
 * Returns the single shared AudioContext for both synthesized SFX and pre-decoded voice clips.
 * Lazily created on first need; pass `resume = false` for background decoding without waking output.
 */
export function getSharedAudioContext(resume = true): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  try {
    if (!sharedAudioContext) {
      sharedAudioContext = new AudioContext();
      if (!resume && sharedAudioContext.state === 'running') {
        void sharedAudioContext.suspend().catch(() => undefined);
      }
    }
    if (resume) {
      cancelSharedSuspendTimer();
      if (sharedAudioContext.state === 'suspended') {
        void sharedAudioContext.resume().catch(() => undefined);
      }
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

/** Marks an external WebAudio source (e.g. voice clip) active so the shared context stays awake. */
export function acquireSharedAudioActivity(): void {
  sharedExternalActivity += 1;
  cancelSharedSuspendTimer();
}

/** Releases an external WebAudio source and schedules auto-suspend when everything is silent. */
export function releaseSharedAudioActivity(): void {
  sharedExternalActivity = Math.max(0, sharedExternalActivity - 1);
  if (sharedExternalActivity === 0) scheduleSharedAudioIdleSuspend();
}

/** Keeps the shared AudioContext awake for at least `durationMs` (for fire-and-forget nodes). */
export function noteSharedAudioActivity(durationMs: number): void {
  if (Number.isFinite(durationMs) && durationMs > 0) {
    sharedBusyUntil = Math.max(sharedBusyUntil, performance.now() + durationMs);
  }
  cancelSharedSuspendTimer();
  scheduleSharedAudioIdleSuspend();
}

/** Returns the shared AudioContext if already created, without creating or resuming it. */
export function peekSharedAudioContext(): AudioContext | null {
  return sharedAudioContext;
}

/** Diagnostic helper returning current shared AudioContext state ('none' | AudioContextState). */
export function getSharedAudioContextState(): AudioContextState | 'none' {
  return sharedAudioContext ? sharedAudioContext.state : 'none';
}

/**
 * Builds a C1-continuous soft-knee limiter transfer curve:
 * - Strictly linear (`y = x`) for `|x| <= knee`, preserving dynamics and purity.
 * - Smooth `tanh` saturation above `knee`, asymptotically bounded inside `(-ceiling, +ceiling)`.
 */
function buildSoftClipCurve(
  size = SOFT_CLIP_CURVE_SIZE,
  knee = SOFT_CLIP_KNEE_LINEAR,
  ceiling = SAFETY_CEILING_LINEAR,
): Float32Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(size * 4);
  const curve = new Float32Array(buffer);
  const span = Math.max(0.05, ceiling - knee);
  for (let i = 0; i < size; i += 1) {
    // Cover [-2.5, +2.5] input headroom? Wait: WebAudio WaveShaper maps [-1, +1] to curve indices.
    // Input > +1 clamps to curve[size-1] and < -1 clamps to curve[0].
    // Map cleanly across [-1, +1] with slope-matched saturation reaching ceiling smoothly at ±1.
    const x = (i * 2) / (size - 1) - 1;
    const ax = Math.abs(x);
    if (ax <= knee) {
      curve[i] = x;
    } else {
      const shaped = knee + span * Math.tanh((ax - knee) / span);
      curve[i] = x < 0 ? -Math.min(ceiling, shaped) : Math.min(ceiling, shaped);
    }
  }
  return curve;
}

/**
 * Returns the cached shared safety bus for `context`, creating it once per AudioContext.
 *
 * Signal flow:
 *   voice -> input -> lowpass (9.2 kHz) -> glue compressor -> preTrim -> softClipper (C1 tanh) -> output -> destination
 */
export function getSafetyBus(context: BaseAudioContext): SafetyBus {
  const existing = busCache.get(context);
  if (existing) return existing;

  const input = context.createGain();
  input.gain.value = 1;

  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = MASTER_DEHARSH_HZ;
  lowpass.Q.value = 0.707;

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 14;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.14;

  // Slightly trims WebAudio DynamicsCompressorNode auto-makeup gain before the soft clipper
  // so peaks rarely need heavy saturation and normal hits sit cleanly below -1 dBFS.
  const preTrim = context.createGain();
  preTrim.gain.value = 0.88;

  const limiter = context.createWaveShaper();
  limiter.curve = buildSoftClipCurve();
  limiter.oversample = '2x';

  const output = context.createGain();
  output.gain.value = 1;

  input.connect(lowpass);
  lowpass.connect(compressor);
  compressor.connect(preTrim);
  preTrim.connect(limiter);
  limiter.connect(output);
  output.connect(context.destination);

  const bus: SafetyBus = {
    context,
    input,
    lowpass,
    compressor,
    preTrim,
    limiter,
    output,
  };
  busCache.set(context, bus);
  return bus;
}

export function safeDisconnect(nodes: readonly (AudioNode | null | undefined)[]): void {
  for (const node of nodes) {
    if (!node) continue;
    try {
      node.disconnect();
    } catch {
      // Already disconnected.
    }
  }
}

/** Schedules a click-free gain ramp from near-zero to `peak` starting at `startTime`. */
export function scheduleAttack(
  param: AudioParam,
  peak: number,
  startTime: number,
  attackSec = MIN_ATTACK_SEC,
): void {
  const safePeak = Math.max(0.0002, peak);
  const safeAttack = Math.max(MIN_ATTACK_SEC, attackSec);
  param.setValueAtTime(0.0001, startTime);
  param.exponentialRampToValueAtTime(safePeak, startTime + safeAttack);
}

/** Schedules a click-free smooth release ending at `endTime` (or `startTime + releaseSec`). */
export function scheduleLinearFadeOut(
  param: AudioParam,
  currentValue: number,
  now: number,
  fadeSec = STOP_FADE_SEC,
): number {
  const safeFade = Math.max(0.006, fadeSec);
  const startVal = Number.isFinite(currentValue) && currentValue > 0.0001 ? currentValue : 0.0001;
  param.cancelScheduledValues(now);
  param.setValueAtTime(startVal, now);
  param.linearRampToValueAtTime(0.0001, now + safeFade);
  return now + safeFade;
}

/** Safely schedules node disconnection after a delay in browser/Electron renderer timers. */
export function disconnectLater(nodes: readonly AudioNode[], afterMs: number): void {
  window.setTimeout(() => safeDisconnect(nodes), Math.max(30, Math.round(afterMs)));
}

export interface SynthVoiceOptions {
  tag: string;
  gain: number;
  /** Maximum concurrent voices allowed with the same `tag` (default 1 = replace previous smoothly). */
  maxPerTag?: number;
  /** Optional smooth attack ramp-in on the voice master gain (default 0.004s). */
  attackSec?: number;
  /** Optional start time on the audio timeline for attack ramp (default `context.currentTime`). */
  startTime?: number;
  /** Expected total lifetime (ms) after which nodes are automatically disconnected. */
  autoCleanupMs?: number;
}

export interface SynthVoice {
  readonly context: BaseAudioContext;
  readonly tag: string;
  readonly master: GainNode;
  readonly startedAt: number;
  track<T extends AudioScheduledSourceNode>(source: T, extraNodes?: AudioNode[]): T;
  setAutoCleanupMs(ms: number): void;
  stop(fadeSec?: number): void;
  isStopped(): boolean;
  sourceCount(): number;
}

interface InternalVoice extends SynthVoice {
  readonly createdOrder: number;
  readonly cleanup: () => void;
}

const activeVoicesByCtx = new WeakMap<BaseAudioContext, Set<InternalVoice>>();
let voiceSeq = 0;

function getVoiceSet(context: BaseAudioContext): Set<InternalVoice> {
  let set = activeVoicesByCtx.get(context);
  if (!set) {
    set = new Set();
    activeVoicesByCtx.set(context, set);
  }
  return set;
}

function countTotalSources(set: Set<InternalVoice>): number {
  let total = 0;
  for (const v of set) total += v.sourceCount();
  return total;
}

function evictOldest(
  set: Set<InternalVoice>,
  predicate: (v: InternalVoice) => boolean,
  maxAllowed: number,
): void {
  const matches = [...set]
    .filter((v) => !v.isStopped() && predicate(v))
    .sort((a, b) => a.createdOrder - b.createdOrder);
  const excess = matches.length - maxAllowed;
  for (let i = 0; i < excess; i += 1) {
    matches[i].stop(STOP_FADE_SEC);
  }
}

/**
 * Creates a polyphony-managed voice bus connected to the shared Master Safety Bus.
 * Automatically enforces per-tag replacement, global voice count cap, source count cap,
 * click-free fade-in/out, and leak-free cleanup.
 */
export function createSynthVoice(
  context: BaseAudioContext,
  options: SynthVoiceOptions,
): SynthVoice {
  if (context === sharedAudioContext) cancelSharedSuspendTimer();
  const bus = getSafetyBus(context);
  const set = getVoiceSet(context);
  const maxPerTag = Math.max(1, options.maxPerTag ?? 1);

  // Gracefully fade out older voices matching this tag if exceeding maxPerTag.
  evictOldest(set, (v) => v.tag === options.tag, maxPerTag - 1);
  // Enforce global synth voice cap.
  evictOldest(set, () => true, MAX_SYNTH_VOICES - 1);
  // Enforce hard source count cap by fading out oldest active voices until under budget.
  if (countTotalSources(set) >= MAX_SYNTH_SOURCES) {
    const sorted = [...set]
      .filter((v) => !v.isStopped())
      .sort((a, b) => a.createdOrder - b.createdOrder);
    for (const old of sorted) {
      old.stop(STOP_FADE_SEC);
      if (countTotalSources(set) < MAX_SYNTH_SOURCES * 0.75) break;
    }
  }

  const nominalGain = Math.max(0.0001, options.gain);
  const master = context.createGain();
  const startAt = Math.max(context.currentTime, options.startTime ?? context.currentTime);
  const attackSec = Math.max(MIN_ATTACK_SEC, options.attackSec ?? MIN_ATTACK_SEC);
  master.gain.setValueAtTime(0.0001, startAt);
  master.gain.linearRampToValueAtTime(nominalGain, startAt + attackSec);
  master.connect(bus.input);

  const sources = new Set<AudioScheduledSourceNode>();
  const allNodes = new Set<AudioNode>([master]);
  let stopped = false;
  let cleaned = false;
  let cleanupTimer: number | null = null;
  const createdOrder = ++voiceSeq;

  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    stopped = true;
    if (cleanupTimer !== null) {
      window.clearTimeout(cleanupTimer);
      cleanupTimer = null;
    }
    set.delete(voice);
    safeDisconnect([...allNodes]);
    sources.clear();
    allNodes.clear();
    if (context === sharedAudioContext) scheduleSharedAudioIdleSuspend();
  };

  const setAutoCleanupMs = (ms: number): void => {
    if (cleaned) return;
    if (cleanupTimer !== null) {
      window.clearTimeout(cleanupTimer);
      cleanupTimer = null;
    }
    cleanupTimer = window.setTimeout(
      () => {
        cleanupTimer = null;
        cleanup();
      },
      Math.max(80, Math.ceil(ms)),
    );
  };

  const stop = (fadeSec = STOP_FADE_SEC): void => {
    if (stopped) return;
    stopped = true;
    set.delete(voice);
    if (cleanupTimer !== null) {
      window.clearTimeout(cleanupTimer);
      cleanupTimer = null;
    }
    const now = context.currentTime;
    let stopAt = now + Math.max(0.006, fadeSec) + STOP_SOURCE_MARGIN_SEC;
    try {
      const fadeEnd = scheduleLinearFadeOut(master.gain, master.gain.value, now, fadeSec);
      stopAt = fadeEnd + STOP_SOURCE_MARGIN_SEC;
    } catch {
      // Master already torn down.
    }
    for (const source of sources) {
      try {
        source.stop(stopAt);
      } catch {
        // Already stopped or never started.
      }
    }
    cleanupTimer = window.setTimeout(
      () => {
        cleanupTimer = null;
        cleanup();
      },
      Math.max(35, Math.ceil((stopAt - now) * 1000) + DISCONNECT_MARGIN_MS),
    );
  };

  const track = <T extends AudioScheduledSourceNode>(source: T, extraNodes?: AudioNode[]): T => {
    sources.add(source);
    allNodes.add(source);
    if (extraNodes) {
      for (const node of extraNodes) allNodes.add(node);
    }
    return source;
  };

  const voice: InternalVoice = {
    context,
    tag: options.tag,
    master,
    startedAt: startAt,
    createdOrder,
    track,
    setAutoCleanupMs,
    stop,
    cleanup,
    isStopped: () => stopped,
    sourceCount: () => sources.size,
  };

  set.add(voice);
  if (typeof options.autoCleanupMs === 'number' && Number.isFinite(options.autoCleanupMs)) {
    setAutoCleanupMs(options.autoCleanupMs);
  }
  return voice;
}

/** Smoothly fades out and stops all active voices matching `tag`. */
export function stopSynthVoicesByTag(
  context: BaseAudioContext | null,
  tag: string,
  fadeSec = STOP_FADE_SEC,
): void {
  if (!context) return;
  const set = activeVoicesByCtx.get(context);
  if (!set) return;
  for (const voice of [...set]) {
    if (voice.tag === tag) voice.stop(fadeSec);
  }
}

/** Smoothly fades out and stops every active voice on `context`. */
export function stopAllSynthVoices(
  context: BaseAudioContext | null,
  fadeSec = STOP_FADE_SEC,
): void {
  if (!context) return;
  const set = activeVoicesByCtx.get(context);
  if (!set) return;
  for (const voice of [...set]) {
    voice.stop(fadeSec);
  }
}

/** Returns live active voice/source counts on `context` (for diagnostics & leak checks). */
export function getActiveSynthVoiceStats(context: BaseAudioContext | null): {
  voices: number;
  sources: number;
  tags: Record<string, number>;
} {
  if (!context) return { voices: 0, sources: 0, tags: {} };
  const set = activeVoicesByCtx.get(context);
  if (!set) return { voices: 0, sources: 0, tags: {} };
  const tags: Record<string, number> = {};
  let sources = 0;
  let voices = 0;
  for (const v of set) {
    if (v.isStopped()) continue;
    voices += 1;
    sources += v.sourceCount();
    tags[v.tag] = (tags[v.tag] ?? 0) + 1;
  }
  return { voices, sources, tags };
}
