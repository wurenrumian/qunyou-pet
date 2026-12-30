/**
 * Lightweight synthesized SFX (no audio assets): level-up chime, fire-breath, long-press
 * ultimates, Meepo gang fight, and capture net.
 *
 * All voices route through the shared Master Safety Bus (`audio-bus.ts`) for:
 * - anti-clipping protection (peak <= -1 dBFS even under concurrent stacking),
 * - gentle high-frequency softening (9.2 kHz Butterworth lowpass),
 * - click-free attack ramps (>= 4 ms) and stop fade-outs (12 ms before source stop),
 * - polyphony capping & leak-free node cleanup.
 *
 * Shares the settings volume curve with voice clips via `volumeToGain`.
 */

import { volumeToGain } from '../shared/bubble';
import type { MeepoSchedule } from '../shared/meepo';
import {
  RAILGUN_COIN_TOSS_RATIO,
  RAILGUN_IGNITE_FREEZE_MS,
  railgunCoinMs,
  type FireworkShellTiming,
} from '../shared/sonic';
import {
  createSynthVoice,
  disconnectLater,
  getSharedAudioContext,
  peekSharedAudioContext,
  scheduleAttack,
  stopSynthVoicesByTag,
  type SynthVoice,
} from './audio-bus';

function getContext(): AudioContext | null {
  return getSharedAudioContext(true);
}

/** Attaches a gentle lowpass softener to harsh noise/sawtooth sub-paths. */
function createSoftLowpass(context: AudioContext, cutoffHz: number): BiquadFilterNode {
  const lp = context.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoffHz;
  lp.Q.value = 0.707;
  return lp;
}

type SpecialCueTag =
  | 'event-level-up'
  | 'event-tier-up'
  | 'event-track-unlock'
  | 'event-hidden-unlock';

/** Same-cue retriggers within this window are dropped; later ones replace the active voice. */
const SPECIAL_CUE_THROTTLE_MS = 140;
const specialCueLastAt: Record<SpecialCueTag, number> = {
  'event-level-up': -Infinity,
  'event-tier-up': -Infinity,
  'event-track-unlock': -Infinity,
  'event-hidden-unlock': -Infinity,
};

function claimSpecialCue(tag: SpecialCueTag): boolean {
  const now = performance.now();
  if (now - specialCueLastAt[tag] < SPECIAL_CUE_THROTTLE_MS) return false;
  specialCueLastAt[tag] = now;
  return true;
}

interface CueToneOptions {
  freq: number;
  start: number;
  /** Envelope length from `start` to silence (includes attack + optional hold). */
  duration: number;
  gain: number;
  attack?: number;
  type?: OscillatorType;
  detune?: number;
  lowpassHz?: number;
  /** Extra sustain before the exponential decay begins. */
  holdSec?: number;
}

/** One click-free synthesized note routed through the voice master (cleaned on ended). */
function addCueTone(context: AudioContext, voice: SynthVoice, options: CueToneOptions): void {
  const attack = Math.max(0.004, options.attack ?? 0.006);
  const hold = Math.max(0, options.holdSec ?? 0);
  const decayStart = options.start + attack + hold;
  const decayEnd = Math.max(
    decayStart + 0.03,
    options.start + Math.max(options.duration, attack + hold + 0.03),
  );

  const osc = context.createOscillator();
  osc.type = options.type ?? 'triangle';
  osc.frequency.value = options.freq;
  if (options.detune) osc.detune.value = options.detune;

  const env = context.createGain();
  const nodes: AudioNode[] = [env];
  if (options.lowpassHz) {
    const lp = createSoftLowpass(context, options.lowpassHz);
    osc.connect(lp);
    lp.connect(env);
    nodes.push(lp);
  } else {
    osc.connect(env);
  }
  env.connect(voice.master);

  scheduleAttack(env.gain, options.gain, options.start, attack);
  if (hold > 0) env.gain.setValueAtTime(options.gain, decayStart);
  env.gain.exponentialRampToValueAtTime(0.0001, decayEnd);

  voice.track(osc, nodes);
  osc.start(options.start);
  osc.stop(decayEnd + 0.03);
  osc.onended = () => disconnectLater([osc, ...nodes], 25);
}

/**
 * Level-up fanfare: one clean rising D-major line (D5 F#5 A5 D6) on triangle,
 * plus two tiny high shimmer pings (~1.0s). Caller applies sfxEnabled/voiceMuted.
 */
export function playLevelUpFanfare(volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0 || !claimSpecialCue('event-level-up')) return;
  const context = getContext();
  if (!context) return;
  const now = context.currentTime + 0.012;
  const voice = createSynthVoice(context, {
    tag: 'event-level-up',
    gain: 0.5 * level,
    maxPerTag: 1,
    startTime: now,
    attackSec: 0.004,
    autoCleanupMs: 1400,
  });

  const melody = [587.33, 739.99, 880.0, 1174.66];
  const offsets = [0, 0.085, 0.17, 0.265];
  const durations = [0.36, 0.36, 0.4, 0.7];
  const gains = [0.5, 0.54, 0.58, 0.68];
  melody.forEach((freq, index) => {
    addCueTone(context, voice, {
      freq,
      start: now + offsets[index],
      duration: durations[index],
      gain: gains[index],
      attack: 0.006,
      type: 'triangle',
      lowpassHz: 5200,
    });
  });
  // Very light sequential shimmer tail (not a chord).
  addCueTone(context, voice, {
    freq: 1479.98,
    start: now + 0.44,
    duration: 0.68,
    gain: 0.09,
    attack: 0.03,
    type: 'sine',
  });
  addCueTone(context, voice, {
    freq: 1760.0,
    start: now + 0.56,
    duration: 0.64,
    gain: 0.06,
    attack: 0.03,
    type: 'sine',
  });
}

/**
 * Tier-up fanfare: same D-major line played broader over one soft low D3 note,
 * with a two-note bell echo tail (~1.4s). No chords or pad.
 */
export function playTierUpFanfare(volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0 || !claimSpecialCue('event-tier-up')) return;
  const context = getContext();
  if (!context) return;
  const now = context.currentTime + 0.012;
  stopSynthVoicesByTag(context, 'event-level-up');
  const voice = createSynthVoice(context, {
    tag: 'event-tier-up',
    gain: 0.52 * level,
    maxPerTag: 1,
    startTime: now,
    attackSec: 0.004,
    autoCleanupMs: 2000,
  });

  // One soft low foundation note.
  addCueTone(context, voice, {
    freq: 146.83,
    start: now + 0.01,
    duration: 1.22,
    gain: 0.34,
    attack: 0.04,
    type: 'triangle',
    lowpassHz: 520,
    holdSec: 0.16,
  });
  // Same rising motif, slower and with a longer final decay.
  const melody = [587.33, 739.99, 880.0, 1174.66];
  const offsets = [0.03, 0.145, 0.26, 0.39];
  const durations = [0.4, 0.4, 0.44, 0.74];
  const gains = [0.52, 0.56, 0.6, 0.7];
  melody.forEach((freq, index) => {
    addCueTone(context, voice, {
      freq,
      start: now + offsets[index],
      duration: durations[index],
      gain: gains[index],
      attack: 0.006,
      type: 'triangle',
      lowpassHz: 5400,
    });
  });
  // Light bell echo tail, sequential single notes.
  addCueTone(context, voice, {
    freq: 1479.98,
    start: now + 0.68,
    duration: 0.82,
    gain: 0.1,
    attack: 0.01,
    type: 'sine',
  });
  addCueTone(context, voice, {
    freq: 1760.0,
    start: now + 0.84,
    duration: 0.8,
    gain: 0.075,
    attack: 0.01,
    type: 'sine',
  });
}

/**
 * Milestone track-unlock sting: original B-minor music-box line
 * B4-D5-F#5-B5-D6 over one soft low B3 note (~1.35s). No licensed melody quoted.
 */
export function playTrackUnlockSting(volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0 || !claimSpecialCue('event-track-unlock')) return;
  const context = getContext();
  if (!context) return;
  const now = context.currentTime + 0.012;
  const voice = createSynthVoice(context, {
    tag: 'event-track-unlock',
    gain: 0.5 * level,
    maxPerTag: 1,
    startTime: now,
    attackSec: 0.004,
    autoCleanupMs: 1750,
  });

  // One soft low foundation note.
  addCueTone(context, voice, {
    freq: 246.94,
    start: now + 0.015,
    duration: 1.08,
    gain: 0.28,
    attack: 0.035,
    type: 'triangle',
    lowpassHz: 820,
    holdSec: 0.14,
  });
  // Music-box single line: pickup triplet into a held high B5, then D6 echo.
  const box: Array<[number, number, number, number]> = [
    [493.88, 0.02, 0.5, 0.5],
    [587.33, 0.13, 0.5, 0.52],
    [739.99, 0.24, 0.56, 0.58],
    [987.77, 0.37, 0.96, 0.68],
    [1174.66, 0.6, 0.9, 0.42],
  ];
  box.forEach(([freq, offset, duration, gain]) => {
    addCueTone(context, voice, {
      freq,
      start: now + offset,
      duration,
      gain,
      attack: 0.005,
      type: 'triangle',
      lowpassHz: 6200,
    });
  });
}

/**
 * Hidden-unlock discovery sting: one soft low D3 drone with a sparse D-Lydian
 * three-note line (A4-C#5-G#5) and a tiny high wisp (~1.0s). Fades any active
 * level/tier fanfare first so a simultaneous Lv jump never stacks two cues.
 */
export function playHiddenUnlockSting(volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0 || !claimSpecialCue('event-hidden-unlock')) return;
  const context = getContext();
  if (!context) return;
  const now = context.currentTime + 0.012;
  stopSynthVoicesByTag(context, 'event-level-up');
  stopSynthVoicesByTag(context, 'event-tier-up');
  const voice = createSynthVoice(context, {
    tag: 'event-hidden-unlock',
    gain: 0.54 * level,
    maxPerTag: 1,
    startTime: now,
    attackSec: 0.004,
    autoCleanupMs: 1400,
  });

  addCueTone(context, voice, {
    freq: 146.83,
    start: now + 0.01,
    duration: 1.0,
    gain: 0.32,
    attack: 0.08,
    type: 'sine',
    holdSec: 0.05,
  });
  const motif: Array<[number, number, number, number]> = [
    [440.0, 0.03, 0.48, 0.46],
    [554.37, 0.16, 0.52, 0.5],
    [830.61, 0.33, 0.76, 0.46],
  ];
  motif.forEach(([freq, offset, duration, gain]) => {
    addCueTone(context, voice, {
      freq,
      start: now + offset,
      duration,
      gain,
      attack: 0.01,
      type: 'triangle',
      lowpassHz: 4400,
    });
  });
  // Tiny high discovery wisp.
  addCueTone(context, voice, {
    freq: 1479.98,
    start: now + 0.55,
    duration: 0.62,
    gain: 0.065,
    attack: 0.035,
    type: 'sine',
  });
}

/** Smoothly stops every progression / unlock cue (mute, sfx off, page hide). */
export function stopSpecialEventSounds(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'event-level-up');
  stopSynthVoicesByTag(peekSharedAudioContext(), 'event-tier-up');
  stopSynthVoicesByTag(peekSharedAudioContext(), 'event-track-unlock');
  stopSynthVoicesByTag(peekSharedAudioContext(), 'event-hidden-unlock');
}

/** Silences a running fire breath smoothly (new cast, mute, sfx off). */
export function stopFireSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'fire');
}

/**
 * Breathy band-passed noise with flicker and a few crackle pops, lasting `durationMs`.
 * `volumePercent` is the 0..100 settings volume; caller applies sfxEnabled/voiceMuted.
 */
export function playFireSound(durationMs: number, volumePercent: number): void {
  stopFireSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const duration = Math.min(3.6, Math.max(0.4, durationMs / 1000));
  const now = context.currentTime + 0.015;
  const voice = createSynthVoice(context, {
    tag: 'fire',
    gain: 0.44 * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (duration + 0.35) * 1000,
  });

  const length = Math.max(1, Math.floor(context.sampleRate * duration));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let lowPassed = 0;
  for (let i = 0; i < length; i += 1) {
    const t = i / context.sampleRate;
    const white = Math.random() * 2 - 1;
    lowPassed = lowPassed * 0.9 + white * 0.1;
    const attack = Math.min(1, t / 0.08);
    const decay = Math.min(1, (duration - t) / 0.25);
    const flicker = 0.7 + Math.sin(t * 31) * 0.12 + Math.sin(t * 17.3) * 0.08;
    data[i] = lowPassed * attack * decay * flicker * 2.2;
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.7;
  const gain = context.createGain();
  scheduleAttack(gain.gain, 0.95, now, 0.012);
  gain.gain.setValueAtTime(0.95, now + Math.max(0.02, duration - 0.08));
  gain.gain.linearRampToValueAtTime(0.0001, now + duration + 0.02);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(voice.master);
  voice.track(source, [filter, gain]);
  source.start(now);
  source.stop(now + duration + 0.04);
  source.onended = () => disconnectLater([source, filter, gain], 25);

  // Route crackle pops through voice.master so stopFireSound() fades them out cleanly too.
  const popCount = Math.min(28, Math.floor(duration * 9));
  for (let i = 0; i < popCount; i += 1) {
    const at = now + 0.06 + Math.random() * Math.max(0.05, duration - 0.2);
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + Math.random() * 180, at);
    const pop = context.createGain();
    const peak = 0.34 * (0.5 + Math.random() * 0.5);
    scheduleAttack(pop.gain, peak, at, 0.008);
    pop.gain.exponentialRampToValueAtTime(0.0001, at + 0.072);
    osc.connect(pop);
    pop.connect(voice.master);
    voice.track(osc, [pop]);
    osc.start(at);
    osc.stop(at + 0.09);
    osc.onended = () => disconnectLater([osc, pop], 25);
  }
}

/** Silences a running railgun (coin + charge + blast) smoothly. */
export function stopRailgunSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'railgun');
}

/**
 * Synthesized railgun long-press SFX synchronized with `railgunCoinMs(durationMs)`:
 * crisp metallic arcade coin flick & spin pings -> escalating HV crackling charge + brief
 * pre-ignition tension dip -> soft-limited Mach 3 sonic boom, wide plasma roar, electric tear,
 * and dying arc crackles.
 * Caller applies sfxEnabled/voiceMuted; `volumePercent` is the 0..100 settings volume.
 */
export function playRailgunSound(durationMs: number, volumePercent: number): void {
  stopRailgunSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const total = Math.min(4.6, Math.max(0.9, durationMs / 1000));
  const coinSec = railgunCoinMs(durationMs) / 1000;
  const freezeSec = RAILGUN_IGNITE_FREEZE_MS / 1000;
  const lockStartSec = coinSec * RAILGUN_COIN_TOSS_RATIO;
  const now = context.currentTime + 0.015;

  const voice = createSynthVoice(context, {
    tag: 'railgun',
    gain: 0.44 * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (total + 0.65) * 1000,
  });

  // Helper: metallic arcade coin harmonic ping (inharmonic bell ratios for brass coin shimmer).
  const coinPing = (at: number, strength: number, baseFreq = 2580, decayScale = 1): void => {
    for (const [ratio, gainScale, decay] of [
      [1, 0.46, 0.28],
      [1.495, 0.26, 0.22],
      [2.06, 0.16, 0.16],
      [2.84, 0.09, 0.11],
    ] as const) {
      const osc = voice.track(context.createOscillator());
      osc.type = ratio < 1.8 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq * ratio, at);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * ratio * 0.992, at + decay * decayScale);
      const env = context.createGain();
      const peak = Math.max(0.0002, 0.18 * strength * gainScale);
      scheduleAttack(env.gain, peak, at, 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, at + decay * decayScale);
      osc.connect(env);
      env.connect(voice.master);
      voice.track(osc, [env]);
      osc.start(at);
      osc.stop(at + decay * decayScale + 0.02);
      osc.onended = () => disconnectLater([env, osc], 25);
    }
  };

  // Act 1: crisp flick ding, mid-air glint, and lock-in catch ping.
  coinPing(now + 0.008, 1.0, 2680, 1.05);
  coinPing(now + lockStartSec * 0.45, 0.36, 3120, 0.65);
  coinPing(now + lockStartSec + 0.01, 0.68, 2420, 0.78);

  // Brief upward thumb-flick air whoosh.
  {
    const len = 0.24;
    const buffer = context.createBuffer(
      1,
      Math.max(1, Math.floor(context.sampleRate * len)),
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / context.sampleRate;
      data[i] =
        (Math.random() * 2 - 1) *
        Math.sin(Math.min(1, t / 0.04) * (Math.PI / 2)) *
        Math.exp(-t * 11);
    }
    const source = voice.track(context.createBufferSource());
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.9;
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.16);
    const gain = context.createGain();
    scheduleAttack(gain.gain, 0.24, now, 0.006);
    gain.gain.linearRampToValueAtTime(0.0001, now + len);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(voice.master);
    voice.track(source, [filter, gain]);
    source.start(now);
    source.stop(now + len + 0.02);
    source.onended = () => disconnectLater([source, filter, gain], 25);
  }

  // Helper: sharp short electric crackle pop with anti-click onset.
  const electricSnap = (at: number, strength: number, centerHz = 2800): void => {
    const len = 0.032;
    const buffer = context.createBuffer(
      1,
      Math.max(1, Math.floor(context.sampleRate * len)),
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / context.sampleRate;
      const onset = Math.min(1, t / 0.003);
      data[i] = (Math.random() * 2 - 1) * onset * Math.exp(-t * 105);
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buffer;
    const hp = context.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 2.4;
    hp.frequency.setValueAtTime(Math.min(5400, centerHz), at);
    const g = context.createGain();
    scheduleAttack(g.gain, 0.2 * strength, at, 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(hp);
    hp.connect(g);
    g.connect(voice.master);
    voice.track(src, [hp, g]);
    src.start(at);
    src.stop(at + len + 0.015);
    src.onended = () => disconnectLater([src, hp, g], 25);
  };

  // Act 2: escalating dual-oscillator electromagnetic whine + accelerating crackles + pre-ignition dip.
  {
    const chargeStart = now + Math.max(0.08, lockStartSec - 0.06);
    const chargeEnd = now + Math.max(lockStartSec + 0.08, coinSec - freezeSec);
    const len = Math.max(0.12, chargeEnd - chargeStart);
    const freqs: Array<[OscillatorType, number, number, number]> = [
      ['sawtooth', 120, 880, 0.068],
      ['triangle', 240, 1780, 0.058],
    ];
    for (const [type, f0, f1, peak] of freqs) {
      const osc = voice.track(context.createOscillator());
      osc.type = type;
      osc.frequency.setValueAtTime(f0, chargeStart);
      osc.frequency.exponentialRampToValueAtTime(f1, chargeEnd);
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.8;
      filter.frequency.setValueAtTime(f0 * 2.4, chargeStart);
      filter.frequency.exponentialRampToValueAtTime(f1 * 1.6, chargeEnd);
      const env = context.createGain();
      scheduleAttack(env.gain, peak, chargeStart, Math.min(0.04, len * 0.6));
      // Hold near peak and dip cleanly right before the Mach 3 drop.
      env.gain.setValueAtTime(peak, Math.max(chargeStart + 0.045, chargeEnd - 0.02));
      env.gain.exponentialRampToValueAtTime(0.0001, chargeEnd + 0.01);
      osc.connect(filter);
      filter.connect(env);
      env.connect(voice.master);
      voice.track(osc, [filter, env]);
      osc.start(chargeStart);
      osc.stop(chargeEnd + 0.02);
      osc.onended = () => disconnectLater([osc, filter, env], 25);
    }
    // Accelerating bio-electric spark crackles converging into the locked coin.
    let cursor = lockStartSec * 0.92;
    let step = 0.068;
    let idx = 0;
    while (cursor < coinSec - freezeSec - 0.015 && idx < 9) {
      const prog = Math.min(1, Math.max(0, (cursor - lockStartSec * 0.92) / Math.max(0.08, len)));
      electricSnap(now + cursor, 0.42 + 0.58 * prog, 2200 + 2400 * prog);
      step = Math.max(0.026, step * 0.8);
      cursor += step;
      idx += 1;
    }
  }

  const blast = now + coinSec;
  const blastLen = Math.min(2.6, Math.max(0.45, total - coinSec));

  // Act 3: sub-bass punch + mid-bass thump + sonic boom transient + wide plasma roar + electric tear.
  {
    const sub = voice.track(context.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(195, blast);
    sub.frequency.exponentialRampToValueAtTime(34, blast + 0.34);
    const subEnv = context.createGain();
    scheduleAttack(subEnv.gain, 0.58, blast, 0.008);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, blast + 0.48);
    sub.connect(subEnv);
    subEnv.connect(voice.master);
    voice.track(sub, [subEnv]);
    sub.start(blast);
    sub.stop(blast + 0.52);
    sub.onended = () => disconnectLater([sub, subEnv], 25);
  }
  {
    const mid = voice.track(context.createOscillator());
    mid.type = 'triangle';
    mid.frequency.setValueAtTime(360, blast);
    mid.frequency.exponentialRampToValueAtTime(64, blast + 0.19);
    const midEnv = context.createGain();
    scheduleAttack(midEnv.gain, 0.28, blast, 0.005);
    midEnv.gain.exponentialRampToValueAtTime(0.0001, blast + 0.24);
    mid.connect(midEnv);
    midEnv.connect(voice.master);
    voice.track(mid, [midEnv]);
    mid.start(blast);
    mid.stop(blast + 0.26);
    mid.onended = () => disconnectLater([mid, midEnv], 25);
  }
  // Filtered wide-band plasma beam roar spanning the sustained blast & collapse.
  {
    const length = Math.max(1, Math.floor(context.sampleRate * blastLen));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / context.sampleRate;
      const white = Math.random() * 2 - 1;
      lp = lp * 0.48 + white * 0.52;
      const bright = white - lp * 0.35;
      const attack = Math.min(1, t / 0.006);
      const frac = t / blastLen;
      const sustain =
        frac < 0.62
          ? 1 - frac * 0.28
          : Math.max(0, 0.82 * Math.pow(1 - (frac - 0.62) / 0.38, 1.8));
      const rumble = 0.78 + 0.14 * Math.sin(t * 72) + 0.08 * Math.sin(t * 141);
      data[i] = bright * attack * sustain * rumble;
    }
    const source = voice.track(context.createBufferSource());
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.65;
    filter.frequency.setValueAtTime(3800, blast);
    filter.frequency.exponentialRampToValueAtTime(1150, blast + Math.min(0.28, blastLen * 0.3));
    filter.frequency.exponentialRampToValueAtTime(460, blast + blastLen);
    const gain = context.createGain();
    scheduleAttack(gain.gain, 0.62, blast, 0.006);
    gain.gain.linearRampToValueAtTime(0.42, blast + Math.min(0.22, blastLen * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, blast + blastLen);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(voice.master);
    voice.track(source, [filter, gain]);
    source.start(blast);
    source.stop(blast + blastLen + 0.02);
    source.onended = () => disconnectLater([source, filter, gain], 25);
  }
  // Sharp electric tear / supersonic whistle snap.
  {
    const osc = voice.track(context.createOscillator());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(2450, blast);
    osc.frequency.exponentialRampToValueAtTime(340, blast + 0.28);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.6;
    filter.frequency.setValueAtTime(1850, blast);
    filter.frequency.exponentialRampToValueAtTime(760, blast + 0.26);
    const env = context.createGain();
    scheduleAttack(env.gain, 0.16, blast, 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, blast + 0.32);
    osc.connect(filter);
    filter.connect(env);
    env.connect(voice.master);
    voice.track(osc, [filter, env]);
    osc.start(blast);
    osc.stop(blast + 0.34);
    osc.onended = () => disconnectLater([osc, filter, env], 25);
  }

  // Act 4: dying stray electric arc crackles as embers cool.
  const tailStart = blastLen * 0.6;
  for (let i = 0; i < 4; i += 1) {
    const at = blast + tailStart + i * (blastLen * 0.085) + Math.random() * 0.03;
    if (at < blast + blastLen - 0.02) {
      electricSnap(at, 0.34 - i * 0.06, 3000 - i * 400);
    }
  }
}

/** Silences a running firework salvo smoothly (new cast, mute, sfx off, dispose). */
export function stopFireworkSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'firework');
}

/**
 * Synthesized multi-shell fireworks SFX synced to `fireworkShellSchedule`:
 * per shell: (1) rising bottle-rocket whistle/whoosh, (2) punchy aerial mortar boom,
 * (3) cascading crackle micro-pops & sparkling shimmer glints.
 * Soft-limited through the shared Master Safety Bus so salvos stay warm and clip-free.
 */
export function playFireworkSound(
  schedule: readonly FireworkShellTiming[],
  charge: number,
  volumePercent: number,
): void {
  stopFireworkSound();
  if (schedule.length === 0) return;
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const safeCharge = Number.isFinite(charge) ? Math.min(1, Math.max(0, charge)) : 1;
  const now = context.currentTime + 0.015;
  const voice = createSynthVoice(context, {
    tag: 'firework',
    gain: (0.36 + 0.08 * safeCharge) * level,
    maxPerTag: 1,
    startTime: now,
  });

  let maxEndSec = 0;

  // Shared white-noise buffer reused by crackle micro-pops for low allocation cost.
  const popLen = Math.max(1, Math.floor(context.sampleRate * 0.045));
  const popBuf = context.createBuffer(1, popLen, context.sampleRate);
  const popData = popBuf.getChannelData(0);
  for (let i = 0; i < popLen; i += 1) {
    const t = i / popLen;
    const onset = Math.min(1, i / Math.max(1, context.sampleRate * 0.002));
    popData[i] = (Math.random() * 2 - 1) * onset * Math.pow(1 - t, 2.2);
  }

  schedule.forEach((shell, idx) => {
    const launchAt = now + Math.max(0, shell.delayMs) / 1000;
    const ascentSec = Math.min(0.65, Math.max(0.32, shell.ascentMs / 1000));
    const burstAt = launchAt + ascentSec;
    const shellScale = idx === 0 ? 1.0 : 0.78 + Math.random() * 0.18;

    // 1. Rising whistle + bottle-rocket air whoosh.
    {
      const len = Math.max(1, Math.floor(context.sampleRate * ascentSec));
      const buf = context.createBuffer(1, len, context.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        const u = i / len;
        const env =
          Math.sin(Math.min(1, u / 0.14) * (Math.PI / 2)) *
          (0.45 + 0.55 * u) *
          (1 - Math.max(0, (u - 0.88) / 0.12));
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const src = voice.track(context.createBufferSource());
      src.buffer = buf;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.0;
      filter.frequency.setValueAtTime(760 + idx * 70, launchAt);
      filter.frequency.exponentialRampToValueAtTime(2450 + idx * 140, burstAt);
      const gain = context.createGain();
      scheduleAttack(gain.gain, 0.22 * shellScale, launchAt, 0.008);
      gain.gain.linearRampToValueAtTime(0.0001, burstAt + 0.01);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(voice.master);
      voice.track(src, [filter, gain]);
      src.start(launchAt);
      src.stop(burstAt + 0.02);
      src.onended = () => disconnectLater([src, filter, gain], 40);
    }
    {
      const osc = voice.track(context.createOscillator());
      osc.type = 'sine';
      const f0 = 600 + (idx % 3) * 85 + Math.random() * 55;
      const f1 = f0 * 2.75 + Math.random() * 180;
      osc.frequency.setValueAtTime(f0, launchAt);
      osc.frequency.exponentialRampToValueAtTime(f1, burstAt - 0.015);
      const lfo = voice.track(context.createOscillator());
      lfo.frequency.value = 18 + Math.random() * 8;
      const lfoGain = context.createGain();
      lfoGain.gain.value = 26;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      const env = context.createGain();
      scheduleAttack(env.gain, 0.055 * shellScale, launchAt, 0.05);
      env.gain.setValueAtTime(0.062 * shellScale, launchAt + ascentSec * 0.72);
      env.gain.exponentialRampToValueAtTime(0.0001, burstAt);
      osc.connect(env);
      env.connect(voice.master);
      voice.track(osc, [lfo, lfoGain, env]);
      osc.start(launchAt);
      lfo.start(launchAt);
      osc.stop(burstAt + 0.02);
      lfo.stop(burstAt + 0.02);
      osc.onended = () => disconnectLater([osc, lfo, lfoGain, env], 40);
    }

    // 2. Crisp aerial mortar BOOM: sub-bass thump + mid punch + bandpass burst.
    {
      const sub = voice.track(context.createOscillator());
      sub.type = 'sine';
      sub.frequency.setValueAtTime(144 - (idx % 3) * 10, burstAt);
      sub.frequency.exponentialRampToValueAtTime(36, burstAt + 0.34);
      const env = context.createGain();
      scheduleAttack(env.gain, 0.62 * shellScale, burstAt, 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, burstAt + 0.44);
      sub.connect(env);
      env.connect(voice.master);
      voice.track(sub, [env]);
      sub.start(burstAt);
      sub.stop(burstAt + 0.46);
      sub.onended = () => disconnectLater([sub, env], 40);
    }
    {
      const punch = voice.track(context.createOscillator());
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(240 + Math.random() * 40, burstAt);
      punch.frequency.exponentialRampToValueAtTime(58, burstAt + 0.14);
      const env = context.createGain();
      scheduleAttack(env.gain, 0.28 * shellScale, burstAt, 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, burstAt + 0.18);
      punch.connect(env);
      env.connect(voice.master);
      voice.track(punch, [env]);
      punch.start(burstAt);
      punch.stop(burstAt + 0.2);
      punch.onended = () => disconnectLater([punch, env], 40);
    }
    {
      const boomLen = 0.58 + Math.random() * 0.18;
      const len = Math.max(1, Math.floor(context.sampleRate * boomLen));
      const buf = context.createBuffer(1, len, context.sampleRate);
      const data = buf.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / context.sampleRate;
        const white = Math.random() * 2 - 1;
        lp = lp * 0.62 + white * 0.38;
        const attack = Math.min(1, t / 0.006);
        const decay = Math.exp(-t * 4.2);
        data[i] = lp * attack * decay * 1.45;
      }
      const src = voice.track(context.createBufferSource());
      src.buffer = buf;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.72;
      filter.frequency.setValueAtTime(2200, burstAt);
      filter.frequency.exponentialRampToValueAtTime(340, burstAt + boomLen * 0.78);
      const gain = context.createGain();
      scheduleAttack(gain.gain, 0.66 * shellScale, burstAt, 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, burstAt + boomLen);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(voice.master);
      voice.track(src, [filter, gain]);
      src.start(burstAt);
      src.stop(burstAt + boomLen + 0.03);
      src.onended = () => disconnectLater([src, filter, gain], 40);
    }

    // 3. Shimmering multi-grain crackle pops + sparkling chime glints (~600-900ms tail).
    const crackleSpan = 0.66 + Math.random() * 0.24;
    const popCount = 10 + Math.floor(Math.random() * 4);
    for (let p = 0; p < popCount; p += 1) {
      const frac = p / popCount;
      const at = burstAt + 0.08 + frac * crackleSpan + Math.random() * 0.045;
      const taper = (1 - frac * 0.7) * shellScale;
      const src = voice.track(context.createBufferSource());
      src.buffer = popBuf;
      src.playbackRate.value = 0.78 + Math.random() * 0.9;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.4 + Math.random() * 2.0;
      filter.frequency.value = 2200 + Math.random() * 3100;
      const env = context.createGain();
      scheduleAttack(env.gain, (0.14 + Math.random() * 0.14) * taper, at, 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.04 + Math.random() * 0.02);
      src.connect(filter);
      filter.connect(env);
      env.connect(voice.master);
      voice.track(src, [filter, env]);
      src.start(at);
      src.stop(at + 0.07);
      src.onended = () => disconnectLater([src, filter, env], 40);

      if (p % 3 === 0) {
        const glint = voice.track(context.createOscillator());
        glint.type = 'sine';
        glint.frequency.setValueAtTime(2800 + Math.random() * 2100, at);
        const gEnv = context.createGain();
        scheduleAttack(gEnv.gain, 0.024 * taper, at, 0.004);
        gEnv.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
        glint.connect(gEnv);
        gEnv.connect(voice.master);
        voice.track(glint, [gEnv]);
        glint.start(at);
        glint.stop(at + 0.11);
        glint.onended = () => disconnectLater([glint, gEnv], 40);
      }
    }

    const shellEnd = burstAt - now + crackleSpan + 0.25;
    if (shellEnd > maxEndSec) maxEndSec = shellEnd;
  });

  voice.setAutoCleanupMs((maxEndSec + 0.5) * 1000);
}

/** Silences a running Sandevistan time-dilation SFX sequence smoothly. */
export function stopSandevistanSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'sandevistan');
}

/**
 * Synthesized Cyberpunk: Edgerunners Sandevistan SFX:
 * 1. Iconic time-slow sub-bass drop ("BWOOOM" 180Hz -> 42Hz) + resonant cyber-whine sweep.
 * 2. Rapid rhythmic hyper-dash air-cuts / blink zaps synced to blitz waypoints.
 * 3. Crisp upward time-resume chime snapping time back to normal.
 * Soft-limited through the shared Master Safety Bus; caller applies sfxEnabled/voiceMuted.
 */
export function playSandevistanSound(
  durationMs: number,
  volumePercent: number,
  charge = 0.7,
): void {
  stopSandevistanSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const total = Math.min(4.0, Math.max(0.9, durationMs / 1000));
  const c = Math.min(1, Math.max(0, Number.isFinite(charge) ? charge : 0.7));
  const now = context.currentTime + 0.015;

  const voice = createSynthVoice(context, {
    tag: 'sandevistan',
    gain: 0.48 * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (total + 0.6) * 1000,
  });

  // Act 1: Iconic time-dilation sub-bass drop ("BWOOOM" 180Hz -> 42Hz).
  {
    const sub = voice.track(context.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(182, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.52);
    const subEnv = context.createGain();
    scheduleAttack(subEnv.gain, 0.62, now, 0.018);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.74);
    sub.connect(subEnv);
    subEnv.connect(voice.master);
    voice.track(sub, [subEnv]);
    sub.start(now);
    sub.stop(now + 0.78);
    sub.onended = () => disconnectLater([sub, subEnv], 25);

    const tri = voice.track(context.createOscillator());
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(360, now);
    tri.frequency.exponentialRampToValueAtTime(84, now + 0.42);
    const triEnv = context.createGain();
    scheduleAttack(triEnv.gain, 0.18, now, 0.015);
    triEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    tri.connect(triEnv);
    triEnv.connect(voice.master);
    voice.track(tri, [triEnv]);
    tri.start(now);
    tri.stop(now + 0.52);
    tri.onended = () => disconnectLater([tri, triEnv], 25);

    const whine = voice.track(context.createOscillator());
    whine.type = 'sawtooth';
    whine.frequency.setValueAtTime(1480, now);
    whine.frequency.exponentialRampToValueAtTime(240, now + 0.48);
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 5.2;
    bp.frequency.setValueAtTime(1850, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.46);
    const wEnv = context.createGain();
    scheduleAttack(wEnv.gain, 0.24, now, 0.02);
    wEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    whine.connect(bp);
    bp.connect(wEnv);
    wEnv.connect(voice.master);
    voice.track(whine, [bp, wEnv]);
    whine.start(now);
    whine.stop(now + 0.56);
    whine.onended = () => disconnectLater([whine, bp, wEnv], 25);
  }

  // Act 2: Rapid rhythmic hyper-dash air-cuts / blink zaps synced across 14%..68%.
  const blinkCount = c >= 0.72 ? 5 : c >= 0.36 ? 4 : 3;
  const blitzStart = total * 0.14;
  const blitzSpan = total * 0.52;
  for (let i = 0; i < blinkCount; i += 1) {
    const at = now + blitzStart + (blitzSpan * i) / Math.max(1, blinkCount);
    const len = 0.095;
    const buffer = context.createBuffer(
      1,
      Math.max(1, Math.floor(context.sampleRate * len)),
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let s = 0; s < data.length; s += 1) {
      const t = s / context.sampleRate;
      data[s] =
        (Math.random() * 2 - 1) *
        Math.sin(Math.min(1, t / 0.012) * (Math.PI / 2)) *
        Math.exp(-t * 28);
    }
    const noise = voice.track(context.createBufferSource());
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    const fBase = 1600 + i * 340;
    filter.frequency.setValueAtTime(fBase * 2.2, at);
    filter.frequency.exponentialRampToValueAtTime(fBase * 0.55, at + len);
    const g = context.createGain();
    scheduleAttack(g.gain, 0.32, at, 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    noise.connect(filter);
    filter.connect(g);
    g.connect(voice.master);
    voice.track(noise, [filter, g]);
    noise.start(at);
    noise.stop(at + len + 0.015);
    noise.onended = () => disconnectLater([noise, filter, g], 25);

    const zip = voice.track(context.createOscillator());
    zip.type = 'sine';
    zip.frequency.setValueAtTime(980 + i * 190, at);
    zip.frequency.exponentialRampToValueAtTime(340 + i * 50, at + 0.075);
    const zEnv = context.createGain();
    scheduleAttack(zEnv.gain, 0.14, at, 0.006);
    zEnv.gain.exponentialRampToValueAtTime(0.0001, at + 0.085);
    zip.connect(zEnv);
    zEnv.connect(voice.master);
    voice.track(zip, [zEnv]);
    zip.start(at);
    zip.stop(at + 0.095);
    zip.onended = () => disconnectLater([zip, zEnv], 25);
  }

  // Act 3: Crisp upward time-resume snap chime as time unfreezes.
  {
    const resumeAt = now + total * 0.72;
    const rise = voice.track(context.createOscillator());
    rise.type = 'triangle';
    rise.frequency.setValueAtTime(320, resumeAt);
    rise.frequency.exponentialRampToValueAtTime(1480, resumeAt + 0.24);
    const rEnv = context.createGain();
    scheduleAttack(rEnv.gain, 0.18, resumeAt, 0.04);
    rEnv.gain.exponentialRampToValueAtTime(0.0001, resumeAt + 0.34);
    rise.connect(rEnv);
    rEnv.connect(voice.master);
    voice.track(rise, [rEnv]);
    rise.start(resumeAt);
    rise.stop(resumeAt + 0.38);
    rise.onended = () => disconnectLater([rise, rEnv], 25);

    const chimeAt = now + total * 0.78;
    for (const [freq, peak, decay] of [
      [1174.66, 0.14, 0.38],
      [1760.0, 0.09, 0.32],
    ] as const) {
      const osc = voice.track(context.createOscillator());
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, chimeAt);
      const env = context.createGain();
      scheduleAttack(env.gain, peak, chimeAt, 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, chimeAt + decay);
      osc.connect(env);
      env.connect(voice.master);
      voice.track(osc, [env]);
      osc.start(chimeAt);
      osc.stop(chimeAt + decay + 0.03);
      osc.onended = () => disconnectLater([osc, env], 25);
    }
  }
}

export function stopPurpleSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'purple');
  stopSynthVoicesByTag(peekSharedAudioContext(), 'purple-chant');
  stopSynthVoicesByTag(peekSharedAudioContext(), 'purple-cancel');
}

/** Rising mystical chime played on each Hollow Purple incantation phrase (steps 0..4). */
export function playPurpleChantStep(stepIndex: number, volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const now = context.currentTime + 0.01;
  const clampedStep = Math.min(4, Math.max(0, Math.round(stepIndex)));
  const decay = clampedStep >= 4 ? 0.65 : 0.42;
  const voice = createSynthVoice(context, {
    tag: 'purple-chant',
    gain: (clampedStep >= 4 ? 0.34 : 0.5) * level,
    maxPerTag: 2,
    startTime: now,
    autoCleanupMs: (decay + 0.25) * 1000,
  });

  const stepNotes: readonly (readonly number[])[] = [
    [220, 329.63, 659.25], // 九纲: deep cool blue bell
    [261.63, 392.0, 523.25], // 偏光: crimson fifth
    [329.63, 493.88, 659.25], // 乌与声明: rising tension
    [392.0, 587.33, 783.99], // 表里之间: converging spiral
    [523.25, 783.99, 1046.5, 1567.98], // 虚式「茈」: fusion singularity chord
  ];
  const freqs = stepNotes[clampedStep];

  freqs.forEach((freq, idx) => {
    const at = now + idx * 0.018;
    const osc = voice.track(context.createOscillator());
    osc.type = idx === freqs.length - 1 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    if (clampedStep >= 4) {
      osc.frequency.exponentialRampToValueAtTime(freq * 1.006, at + decay);
    }
    const env = context.createGain();
    const peak = idx === 0 ? 0.48 : 0.28 / (idx + 0.3);
    scheduleAttack(env.gain, peak, at, 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(env);
    env.connect(voice.master);
    voice.track(osc, [env]);
    osc.start(at);
    osc.stop(at + decay + 0.04);
    osc.onended = () => disconnectLater([env, osc], 25);
  });

  if (clampedStep >= 4) {
    const sub = voice.track(context.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.36);
    const subEnv = context.createGain();
    scheduleAttack(subEnv.gain, 0.72, now, 0.012);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    sub.connect(subEnv);
    subEnv.connect(voice.master);
    voice.track(sub, [subEnv]);
    sub.start(now);
    sub.stop(now + 0.46);
    sub.onended = () => disconnectLater([subEnv, sub], 25);
  }
}

/** Gentle airy fizzle when the user releases Hollow Purple before completing the incantation. */
export function playPurpleCancelSound(volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const now = context.currentTime + 0.01;
  const voice = createSynthVoice(context, {
    tag: 'purple-cancel',
    gain: 0.52 * level,
    maxPerTag: 2,
    startTime: now,
    autoCleanupMs: 420,
  });

  const osc = voice.track(context.createOscillator());
  osc.type = 'sine';
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(115, now + 0.24);
  const env = context.createGain();
  scheduleAttack(env.gain, 0.65, now, 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
  osc.connect(env);
  env.connect(voice.master);
  voice.track(osc, [env]);
  osc.start(now);
  osc.stop(now + 0.3);
  osc.onended = () => disconnectLater([osc, env], 25);

  const len = Math.max(1, Math.floor(context.sampleRate * 0.18));
  const buffer = context.createBuffer(1, len, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    const t = i / context.sampleRate;
    const onset = Math.min(1, t / 0.005);
    data[i] = (Math.random() * 2 - 1) * onset * Math.exp(-t * 14);
  }
  const noise = voice.track(context.createBufferSource());
  noise.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(1800, now);
  filter.frequency.exponentialRampToValueAtTime(480, now + 0.18);
  const nGain = context.createGain();
  scheduleAttack(nGain.gain, 0.35, now, 0.005);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(voice.master);
  voice.track(noise, [filter, nGain]);
  noise.start(now);
  noise.stop(now + 0.21);
  noise.onended = () => disconnectLater([noise, filter, nGain], 25);
}

/**
 * Dramatic Hollow Purple launch SFX (soft-limited via the shared Master Safety Bus):
 * spatial pinch drop + deep sub-bass surge + resonant void hum + crackling cursed energy roar.
 */
export function playPurpleReleaseSound(durationMs: number, volumePercent: number): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'purple');
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const total = Math.min(4.6, Math.max(1.2, durationMs / 1000));
  const now = context.currentTime + 0.015;
  const igniteAt = now + Math.min(0.16, total * 0.08);
  const roarLen = Math.max(0.6, total - 0.12);

  const voice = createSynthVoice(context, {
    tag: 'purple',
    gain: 0.19 * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (total + 0.55) * 1000,
  });

  // Spatial pinch inhale right before detonation.
  {
    const pinch = voice.track(context.createOscillator());
    pinch.type = 'sine';
    pinch.frequency.setValueAtTime(980, now);
    pinch.frequency.exponentialRampToValueAtTime(90, igniteAt);
    const pEnv = context.createGain();
    scheduleAttack(pEnv.gain, 0.24, now, 0.035);
    pEnv.gain.exponentialRampToValueAtTime(0.0001, igniteAt + 0.015);
    pinch.connect(pEnv);
    pEnv.connect(voice.master);
    voice.track(pinch, [pEnv]);
    pinch.start(now);
    pinch.stop(igniteAt + 0.03);
    pinch.onended = () => disconnectLater([pinch, pEnv], 25);
  }

  // Deep spatial sub-bass drop.
  {
    const sub = voice.track(context.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(185, igniteAt);
    sub.frequency.exponentialRampToValueAtTime(28, igniteAt + 0.65);
    const subEnv = context.createGain();
    scheduleAttack(subEnv.gain, 0.72, igniteAt, 0.015);
    subEnv.gain.exponentialRampToValueAtTime(0.28, igniteAt + roarLen * 0.6);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, igniteAt + roarLen);
    sub.connect(subEnv);
    subEnv.connect(voice.master);
    voice.track(sub, [subEnv]);
    sub.start(igniteAt);
    sub.stop(igniteAt + roarLen + 0.04);
    sub.onended = () => disconnectLater([sub, subEnv], 25);
  }

  // Resonant void hum (detuned dark fifth drone).
  for (const [type, f0, f1, peak] of [
    ['sawtooth', 65.41, 46.25, 0.14],
    ['triangle', 98.0, 69.3, 0.12],
  ] as const) {
    const osc = voice.track(context.createOscillator());
    osc.type = type;
    osc.frequency.setValueAtTime(f0, igniteAt);
    osc.frequency.exponentialRampToValueAtTime(f1, igniteAt + roarLen);
    const lp = context.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(760, igniteAt);
    lp.frequency.exponentialRampToValueAtTime(210, igniteAt + roarLen);
    const env = context.createGain();
    scheduleAttack(env.gain, peak, igniteAt, 0.055);
    env.gain.setValueAtTime(peak * 0.85, igniteAt + roarLen * 0.62);
    env.gain.exponentialRampToValueAtTime(0.0001, igniteAt + roarLen);
    osc.connect(lp);
    lp.connect(env);
    env.connect(voice.master);
    voice.track(osc, [lp, env]);
    osc.start(igniteAt);
    osc.stop(igniteAt + roarLen + 0.04);
    osc.onended = () => disconnectLater([osc, lp, env], 25);
  }

  // Crackling cursed energy roar across the screen sweep.
  {
    const len = Math.max(1, Math.floor(context.sampleRate * roarLen));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i += 1) {
      const t = i / context.sampleRate;
      const white = Math.random() * 2 - 1;
      lp = lp * 0.62 + white * 0.38;
      const frac = t / roarLen;
      const envShape =
        frac < 0.04
          ? frac / 0.04
          : frac < 0.7
            ? 1 - (frac - 0.04) * 0.28
            : Math.max(0, 0.81 * Math.pow(1 - (frac - 0.7) / 0.3, 1.9));
      const wobble = 0.76 + 0.16 * Math.sin(t * 48) + 0.08 * Math.sin(t * 113);
      data[i] = lp * envShape * wobble * 1.65;
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.55;
    bp.frequency.setValueAtTime(2800, igniteAt);
    bp.frequency.exponentialRampToValueAtTime(840, igniteAt + roarLen * 0.45);
    bp.frequency.exponentialRampToValueAtTime(340, igniteAt + roarLen);
    const g = context.createGain();
    scheduleAttack(g.gain, 0.52, igniteAt, 0.008);
    g.gain.setValueAtTime(0.52, igniteAt + roarLen * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, igniteAt + roarLen + 0.01);
    src.connect(bp);
    bp.connect(g);
    g.connect(voice.master);
    voice.track(src, [bp, g]);
    src.start(igniteAt);
    src.stop(igniteAt + roarLen + 0.04);
    src.onended = () => disconnectLater([src, bp, g], 25);
  }
}

/** Silences a running laser-eye beam smoothly (new cast, mute, sfx off). */
export function stopLaserSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'laser');
}

/**
 * Twin-beam laser-eye SFX (soft-limited via the shared Master Safety Bus):
 * sharp high-voltage ignition zap + sizzling resonant plasma burn hum + cooling hiss.
 */
export function playLaserSound(
  durationMs: number,
  charge: number,
  volumePercent: number,
): void {
  stopLaserSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const c = Math.max(0, Math.min(1, charge));
  const total = Math.min(4.0, Math.max(0.32, durationMs / 1000));
  const coolLen = 0.28;
  const fullLen = total + coolLen;
  const now = context.currentTime + 0.01;
  const pinchAt = now + total * 0.8;
  const beamEnd = now + total;

  const voice = createSynthVoice(context, {
    tag: 'laser',
    gain: (0.46 + 0.08 * c) * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (fullLen + 0.4) * 1000,
  });

  // 1) Twin high-voltage ignition zap.
  for (const [f0, f1, peak] of [
    [3200 + c * 800, 420, 0.22],
    [2520 + c * 600, 310, 0.18],
  ] as const) {
    const osc = voice.track(context.createOscillator());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + 0.11);
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.8;
    bp.frequency.setValueAtTime(Math.min(5400, f0 * 0.82), now);
    bp.frequency.exponentialRampToValueAtTime(900, now + 0.11);
    const env = context.createGain();
    scheduleAttack(env.gain, peak, now, 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(bp);
    bp.connect(env);
    env.connect(voice.master);
    voice.track(osc, [bp, env]);
    osc.start(now);
    osc.stop(now + 0.15);
    osc.onended = () => disconnectLater([osc, bp, env], 25);
  }

  // 2) Resonant sizzling twin plasma hum.
  const lfo = voice.track(context.createOscillator());
  lfo.type = 'sine';
  lfo.frequency.value = 34 + c * 14;
  const lfoGain = context.createGain();
  lfoGain.gain.value = 280 + c * 220;
  lfo.connect(lfoGain);

  const humFilter = context.createBiquadFilter();
  humFilter.type = 'bandpass';
  humFilter.Q.value = 4.2;
  humFilter.frequency.setValueAtTime(1450 + c * 520, now);
  humFilter.frequency.exponentialRampToValueAtTime(760 + c * 240, pinchAt);
  humFilter.frequency.exponentialRampToValueAtTime(260, beamEnd);
  lfoGain.connect(humFilter.frequency);

  const humGain = context.createGain();
  scheduleAttack(humGain.gain, 0.28 + 0.08 * c, now, 0.032);
  humGain.gain.setValueAtTime(0.24 + 0.06 * c, pinchAt);
  humGain.gain.exponentialRampToValueAtTime(0.0001, beamEnd + 0.03);
  humFilter.connect(humGain);
  humGain.connect(voice.master);

  const baseFreq = 98 + c * 28;
  for (const [type, mult] of [
    ['sawtooth', 1.0],
    ['sawtooth', 1.045],
    ['square', 0.5],
  ] as const) {
    const osc = voice.track(context.createOscillator());
    osc.type = type;
    osc.frequency.setValueAtTime(baseFreq * mult, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * mult * 0.86, beamEnd);
    osc.connect(humFilter);
    voice.track(osc);
    osc.start(now);
    osc.stop(beamEnd + 0.05);
    osc.onended = () => disconnectLater([osc], 25);
  }
  voice.track(lfo, [lfoGain, humFilter, humGain]);
  lfo.start(now);
  lfo.stop(beamEnd + 0.05);
  lfo.onended = () => disconnectLater([lfo, lfoGain, humFilter, humGain], 25);

  // 3) Sizzling plasma crackle (softened lowpass) + pinch-off cooling steam hiss.
  {
    const len = Math.max(1, Math.floor(context.sampleRate * fullLen));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    let hp = 0;
    let prev = 0;
    for (let i = 0; i < len; i += 1) {
      const t = i / context.sampleRate;
      const white = Math.random() * 2 - 1;
      hp = 0.68 * (hp + white - prev);
      prev = white;
      if (t < total) {
        const crackle = Math.random() < 0.012 ? 1.7 : 1;
        const env =
          t < 0.03
            ? t / 0.03
            : t < total * 0.8
              ? 0.92
              : Math.max(0.18, 0.92 - ((t - total * 0.8) / (total * 0.2)) * 0.74);
        data[i] = hp * env * crackle * 0.78;
      } else {
        const p = (t - total) / coolLen;
        data[i] = white * 0.4 * Math.pow(Math.max(0, 1 - p), 1.85);
      }
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.95;
    bp.frequency.setValueAtTime(3200 + c * 900, now);
    bp.frequency.exponentialRampToValueAtTime(1950, beamEnd);
    bp.frequency.exponentialRampToValueAtTime(880, now + fullLen);
    const lp = createSoftLowpass(context, 6800);
    const g = context.createGain();
    scheduleAttack(g.gain, 0.42 + 0.1 * c, now, 0.008);
    g.gain.setValueAtTime(0.42 + 0.1 * c, now + fullLen - 0.04);
    g.gain.linearRampToValueAtTime(0.0001, now + fullLen + 0.015);
    src.connect(bp);
    bp.connect(lp);
    lp.connect(g);
    g.connect(voice.master);
    voice.track(src, [bp, lp, g]);
    src.start(now);
    src.stop(now + fullLen + 0.03);
    src.onended = () => disconnectLater([src, bp, lp, g], 25);
  }
}

/** Silences a running ram-impact / glass-shatter SFX smoothly. */
export function stopRamImpactSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'ram');
}

/**
 * Heavy ram impact + crystalline tempered-glass shatter SFX (soft-limited):
 * sub-bass kinetic thump + crisp glass fracture burst + tier-scaled tumbling tinkle grains.
 */
export function playRamImpactSound(charge: number, volumePercent: number): void {
  stopRamImpactSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const c = Math.max(0, Math.min(1, charge));
  const tier = c < 0.4 ? 0 : c < 0.82 ? 1 : 2;
  const now = context.currentTime + 0.008;
  const tailLen = [0.68, 0.88, 1.15][tier];

  const voice = createSynthVoice(context, {
    tag: 'ram',
    gain: [0.56, 0.52, 0.5][tier] * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (tailLen + 0.45) * 1000,
  });

  // 1) Heavy kinetic sub-bass thump.
  {
    const sub = voice.track(context.createOscillator());
    sub.type = 'sine';
    const f0 = [148, 172, 198][tier];
    const dur = [0.24, 0.34, 0.46][tier];
    sub.frequency.setValueAtTime(f0, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + dur);
    const subEnv = context.createGain();
    scheduleAttack(subEnv.gain, [0.7, 0.84, 0.96][tier], now, 0.007);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.05);
    sub.connect(subEnv);
    subEnv.connect(voice.master);
    voice.track(sub, [subEnv]);
    sub.start(now);
    sub.stop(now + dur + 0.08);
    sub.onended = () => disconnectLater([sub, subEnv], 25);
  }

  // 2) Mid-bass punch body.
  {
    const body = voice.track(context.createOscillator());
    body.type = 'triangle';
    body.frequency.setValueAtTime([240, 290, 340][tier], now);
    body.frequency.exponentialRampToValueAtTime(58, now + 0.14);
    const bEnv = context.createGain();
    scheduleAttack(bEnv.gain, 0.42 + 0.1 * tier, now, 0.005);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    body.connect(bEnv);
    bEnv.connect(voice.master);
    voice.track(body, [bEnv]);
    body.start(now);
    body.stop(now + 0.18);
    body.onended = () => disconnectLater([body, bEnv], 25);
  }

  // 3) Crisp initial glass fracture crunch burst + subtle low rumble tail (click-free onset & softened highs).
  {
    const len = Math.max(1, Math.floor(context.sampleRate * tailLen));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < len; i += 1) {
      const t = i / context.sampleRate;
      const white = Math.random() * 2 - 1;
      const hp = white - prev * 0.72;
      prev = white;
      const onset = Math.min(1, t / 0.004);
      const burst = t < 0.08 ? Math.pow(1 - t / 0.08, 1.5) * 1.2 : 0;
      const crackle = t < 0.28 && Math.random() < 0.05 ? Math.pow(1 - t / 0.28, 1.4) * 0.95 : 0;
      const rumble = white * 0.22 * Math.pow(Math.max(0, 1 - t / tailLen), 2.3);
      data[i] = onset * (hp * (burst + crackle) + rumble);
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buffer;
    const hpFilter = context.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(920, now);
    hpFilter.frequency.exponentialRampToValueAtTime(420, now + tailLen * 0.6);
    const lpFilter = createSoftLowpass(context, 7200);
    const g = context.createGain();
    scheduleAttack(g.gain, [0.4, 0.5, 0.6][tier], now, 0.004);
    g.gain.setValueAtTime([0.4, 0.5, 0.6][tier], now + Math.max(0.02, tailLen - 0.04));
    g.gain.linearRampToValueAtTime(0.0001, now + tailLen + 0.015);
    src.connect(hpFilter);
    hpFilter.connect(lpFilter);
    lpFilter.connect(g);
    g.connect(voice.master);
    voice.track(src, [hpFilter, lpFilter, g]);
    src.start(now);
    src.stop(now + tailLen + 0.03);
    src.onended = () => disconnectLater([src, hpFilter, lpFilter, g], 25);
  }

  // 4) Tier-scaled multi-grain crystalline glass-shatter tinkle partials.
  const grainCount = [12, 20, 30][tier];
  for (let i = 0; i < grainCount; i += 1) {
    const delay =
      i < grainCount * 0.35
        ? Math.random() * 0.045
        : 0.035 + Math.pow(Math.random(), 1.35) * [0.32, 0.44, 0.62][tier];
    const gStart = now + delay;
    const gDur = 0.028 + Math.random() * 0.065;
    const osc = voice.track(context.createOscillator());
    osc.type = i % 3 === 0 ? 'triangle' : 'sine';
    const freq = 1850 + Math.random() * 4800;
    osc.frequency.setValueAtTime(freq, gStart);
    osc.frequency.exponentialRampToValueAtTime(freq * (0.94 + Math.random() * 0.09), gStart + gDur);
    const env = context.createGain();
    const peak = (0.042 + Math.random() * 0.055) * (1 - Math.min(0.65, delay / 0.65));
    scheduleAttack(env.gain, peak, gStart, 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, gStart + gDur);
    osc.connect(env);
    env.connect(voice.master);
    voice.track(osc, [env]);
    osc.start(gStart);
    osc.stop(gStart + gDur + 0.015);
    osc.onended = () => disconnectLater([osc, env], 25);
  }
}

/** Stop any active Sonic Spin-Dash turbine/bounce sound smoothly. */
export function stopSonicDashSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'sonic');
  stopSynthVoicesByTag(peekSharedAudioContext(), 'sonic-bounce');
}

/**
 * Synthesized Sonic Spin-Dash SFX:
 * 1. Classic high-pitched turbine rev-up whine snapping into a punchy release whoosh.
 * 2. High-speed air-rush Doppler glide across the flight duration.
 * Wall/floor bounce thumps are NOT pre-scheduled here — `playSonicBounceSound` fires on the
 * exact physics collision frame via `sonic-bounce`, so sound matches each visible bounce.
 * Soft-limited through the shared Master Safety Bus; caller applies sfxEnabled/voiceMuted.
 */
export function playSonicDashSound(
  durationMs: number,
  charge: number,
  volumePercent: number,
): void {
  stopSonicDashSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const total = Math.min(4.2, Math.max(0.65, durationMs / 1000));
  const c = Math.min(1, Math.max(0.12, Number.isFinite(charge) ? charge : 0.7));
  const now = context.currentTime + 0.012;
  const revEnd = now + 0.11;
  const flightEnd = now + total;

  const voice = createSynthVoice(context, {
    tag: 'sonic',
    gain: 0.58 * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (total + 0.45) * 1000,
  });

  // 1. Classic Spin-Dash turbine rev whine -> launch release sweep.
  {
    const osc = voice.track(context.createOscillator());
    osc.type = 'sawtooth';
    const peakHz = 760 + 620 * c;
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(peakHz, revEnd);
    osc.frequency.exponentialRampToValueAtTime(340 + 180 * c, flightEnd);

    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.6;
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(peakHz * 1.45, revEnd);
    bp.frequency.exponentialRampToValueAtTime(520, flightEnd);

    const env = context.createGain();
    scheduleAttack(env.gain, 0.28 + 0.1 * c, now, 0.045);
    env.gain.setValueAtTime(0.24 + 0.08 * c, revEnd);
    env.gain.exponentialRampToValueAtTime(0.06, flightEnd - 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, flightEnd);

    osc.connect(bp);
    bp.connect(env);
    env.connect(voice.master);
    voice.track(osc, [bp, env]);
    osc.start(now);
    osc.stop(flightEnd + 0.03);
    osc.onended = () => disconnectLater([osc, bp, env], 25);
  }

  // Secondary harmonic turbine shimmer (gives unmistakable SEGA speed buzz).
  {
    const tri = voice.track(context.createOscillator());
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(380, now);
    tri.frequency.exponentialRampToValueAtTime(1280 + 780 * c, revEnd);
    tri.frequency.exponentialRampToValueAtTime(560, revEnd + 0.24);
    const tEnv = context.createGain();
    scheduleAttack(tEnv.gain, 0.2, now, 0.055);
    tEnv.gain.exponentialRampToValueAtTime(0.0001, revEnd + 0.28);
    tri.connect(tEnv);
    tEnv.connect(voice.master);
    voice.track(tri, [tEnv]);
    tri.start(now);
    tri.stop(revEnd + 0.3);
    tri.onended = () => disconnectLater([tri, tEnv], 25);
  }

  // 2. Release snap bass punch + supersonic air whoosh.
  {
    const kick = voice.track(context.createOscillator());
    kick.type = 'sine';
    kick.frequency.setValueAtTime(240 + 60 * c, revEnd - 0.01);
    kick.frequency.exponentialRampToValueAtTime(58, revEnd + 0.14);
    const kEnv = context.createGain();
    scheduleAttack(kEnv.gain, 0.62, revEnd - 0.012, 0.02);
    kEnv.gain.exponentialRampToValueAtTime(0.0001, revEnd + 0.17);
    kick.connect(kEnv);
    kEnv.connect(voice.master);
    voice.track(kick, [kEnv]);
    kick.start(revEnd - 0.012);
    kick.stop(revEnd + 0.19);
    kick.onended = () => disconnectLater([kick, kEnv], 25);

    const whooshLen = Math.max(0.45, Math.min(1.6, total * 0.65));
    const buf = context.createBuffer(
      1,
      Math.max(1, Math.floor(context.sampleRate * whooshLen)),
      context.sampleRate,
    );
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / context.sampleRate;
      const frac = t / whooshLen;
      const shape = frac < 0.06 ? frac / 0.06 : Math.pow(1 - (frac - 0.06) / 0.94, 1.5);
      data[i] = (Math.random() * 2 - 1) * shape;
    }
    const noise = voice.track(context.createBufferSource());
    noise.buffer = buf;
    const nFilter = context.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.Q.value = 1.4;
    nFilter.frequency.setValueAtTime(2600 + 900 * c, revEnd - 0.01);
    nFilter.frequency.exponentialRampToValueAtTime(480, revEnd + whooshLen);
    const nGain = context.createGain();
    scheduleAttack(nGain.gain, 0.44 + 0.16 * c, revEnd - 0.01, 0.006);
    nGain.gain.linearRampToValueAtTime(0.0001, revEnd + whooshLen + 0.01);
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(voice.master);
    voice.track(noise, [nFilter, nGain]);
    noise.start(revEnd - 0.01);
    noise.stop(revEnd + whooshLen + 0.02);
    noise.onended = () => disconnectLater([noise, nFilter, nGain], 25);
  }
}

/**
 * Sonic Spin-Dash wall/floor bounce SFX, triggered on the exact collision frame.
 * Always routes through the shared Master Safety Bus and stops cleanly with `stopSonicDashSound()`.
 */
export function playSonicBounceSound(intensity: number, volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const i = Math.min(1, Math.max(0, Number.isFinite(intensity) ? intensity : 0.6));
  const now = context.currentTime + 0.004;
  const voice = createSynthVoice(context, {
    tag: 'sonic-bounce',
    gain: 0.68 * level,
    maxPerTag: 3,
    startTime: now,
    autoCleanupMs: 260,
  });

  const thump = voice.track(context.createOscillator());
  thump.type = 'sine';
  thump.frequency.setValueAtTime(190 + 45 * i, now);
  thump.frequency.exponentialRampToValueAtTime(58, now + 0.095);
  const thEnv = context.createGain();
  scheduleAttack(thEnv.gain, 0.42 + 0.16 * i, now, 0.006);
  thEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  thump.connect(thEnv);
  thEnv.connect(voice.master);
  voice.track(thump, [thEnv]);
  thump.start(now);
  thump.stop(now + 0.13);
  thump.onended = () => disconnectLater([thump, thEnv], 25);

  const zip = voice.track(context.createOscillator());
  zip.type = 'triangle';
  zip.frequency.setValueAtTime(820 + 260 * i, now);
  zip.frequency.exponentialRampToValueAtTime(1520 + 260 * i, now + 0.065);
  const zEnv = context.createGain();
  scheduleAttack(zEnv.gain, 0.15 + 0.09 * i, now, 0.008);
  zEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
  zip.connect(zEnv);
  zEnv.connect(voice.master);
  voice.track(zip, [zEnv]);
  zip.start(now);
  zip.stop(now + 0.095);
  zip.onended = () => disconnectLater([zip, zEnv], 25);
}

/** Stop any active pig-squeal wave sound smoothly. */
export function stopSquealSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'squeal');
}

/**
 * Pig-squeal sonic wave SFX: quick breath-in, a playful rising pig squeal voice through
 * nasal formants, and a soft airy wave whoosh riding the visual stream. No sub-bass drop.
 * Soft-limited through the shared Master Safety Bus; caller applies sfxEnabled/voiceMuted.
 */
export function playSquealSound(durationMs: number, volumePercent: number): void {
  stopSquealSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const total = Math.min(3.0, Math.max(0.5, durationMs / 1000));
  const now = context.currentTime + 0.015;
  const inhaleEnd = now + Math.min(0.15, total * 0.16);
  const waveEnd = now + total;

  const voice = createSynthVoice(context, {
    tag: 'squeal',
    gain: 0.72 * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (total + 0.4) * 1000,
  });

  // 1. Quick breath-in (rising airy noise).
  {
    const inLen = Math.max(0.08, inhaleEnd - now);
    const length = Math.max(1, Math.floor(context.sampleRate * inLen));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const t = i / context.sampleRate;
      const progress = t / inLen;
      data[i] = (Math.random() * 2 - 1) * Math.sin(progress * Math.PI) * 0.9;
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1320, inhaleEnd);
    const env = context.createGain();
    scheduleAttack(env.gain, 0.18, now, Math.max(0.01, inLen - 0.02));
    env.gain.exponentialRampToValueAtTime(0.0001, inhaleEnd + 0.02);
    src.connect(bp);
    bp.connect(env);
    env.connect(voice.master);
    voice.track(src, [bp, env]);
    src.start(now);
    src.stop(inhaleEnd + 0.04);
    src.onended = () => disconnectLater([src, bp, env], 25);
  }

  // 2. Playful pig squeal voice: rising chirp with light vibrato through nasal formants.
  {
    const squealOsc = voice.track(context.createOscillator());
    squealOsc.type = 'triangle';
    const peakAt = Math.min(waveEnd - 0.12, inhaleEnd + 0.09);
    squealOsc.frequency.setValueAtTime(330, inhaleEnd);
    squealOsc.frequency.exponentialRampToValueAtTime(640, peakAt);
    squealOsc.frequency.exponentialRampToValueAtTime(
      520,
      peakAt + Math.max(0.12, (waveEnd - peakAt) * 0.55),
    );
    squealOsc.frequency.exponentialRampToValueAtTime(360, waveEnd);

    const lfo = voice.track(context.createOscillator());
    lfo.type = 'sine';
    lfo.frequency.value = 17;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfoGain.connect(squealOsc.frequency);

    const nasal = context.createBiquadFilter();
    nasal.type = 'bandpass';
    nasal.Q.value = 1.4;
    nasal.frequency.setValueAtTime(760, inhaleEnd);
    nasal.frequency.exponentialRampToValueAtTime(1180, peakAt);
    nasal.frequency.exponentialRampToValueAtTime(820, waveEnd);

    const harm = voice.track(context.createOscillator());
    harm.type = 'sawtooth';
    harm.frequency.setValueAtTime(660, inhaleEnd);
    harm.frequency.exponentialRampToValueAtTime(1280, peakAt);
    harm.frequency.exponentialRampToValueAtTime(
      1040,
      peakAt + Math.max(0.12, (waveEnd - peakAt) * 0.55),
    );
    harm.frequency.exponentialRampToValueAtTime(720, waveEnd);
    const harmGain = context.createGain();
    harmGain.gain.value = 0.22;
    const harmFilter = context.createBiquadFilter();
    harmFilter.type = 'bandpass';
    harmFilter.Q.value = 2.0;
    harmFilter.frequency.value = 1900;
    harm.connect(harmFilter);
    harmFilter.connect(harmGain);
    harmGain.connect(nasal);

    const env = context.createGain();
    scheduleAttack(env.gain, 0.34, inhaleEnd, 0.035);
    env.gain.setValueAtTime(0.3, peakAt);
    env.gain.exponentialRampToValueAtTime(0.18, waveEnd - 0.16);
    env.gain.exponentialRampToValueAtTime(0.0001, waveEnd);

    squealOsc.connect(nasal);
    nasal.connect(env);
    env.connect(voice.master);
    voice.track(squealOsc, [lfo, lfoGain, nasal, harm, harmFilter, harmGain, env]);
    voice.track(harm);
    voice.track(lfo);
    squealOsc.start(inhaleEnd);
    squealOsc.stop(waveEnd + 0.03);
    harm.start(inhaleEnd);
    harm.stop(waveEnd + 0.03);
    lfo.start(inhaleEnd);
    lfo.stop(waveEnd + 0.03);
    squealOsc.onended = () =>
      disconnectLater([squealOsc, lfo, lfoGain, nasal, harm, harmFilter, harmGain, env], 30);
  }

  // 3. Sonic wave whoosh: bandpassed air stream with a gentle swell and fade.
  {
    const waveLen = Math.max(0.3, waveEnd - inhaleEnd);
    const length = Math.max(1, Math.floor(context.sampleRate * waveLen));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const t = i / context.sampleRate;
      const attack = Math.min(1, t / 0.06);
      const decay = Math.min(1, (waveLen - t) / 0.22);
      const pulse = 0.82 + Math.sin(t * 44) * 0.1;
      data[i] = (Math.random() * 2 - 1) * attack * decay * pulse * 0.85;
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.0;
    bp.frequency.setValueAtTime(1550, inhaleEnd);
    bp.frequency.exponentialRampToValueAtTime(560, waveEnd);
    const env = context.createGain();
    scheduleAttack(env.gain, 0.2, inhaleEnd, 0.05);
    env.gain.exponentialRampToValueAtTime(0.09, waveEnd - 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, waveEnd);
    src.connect(bp);
    bp.connect(env);
    env.connect(voice.master);
    voice.track(src, [bp, env]);
    src.start(inhaleEnd);
    src.stop(waveEnd + 0.04);
    src.onended = () => disconnectLater([src, bp, env], 25);
  }
}

/** Silences any running "群殴（米波）" approach steps or gang-fight SFX smoothly. */
export function stopMeepoSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'meepo');
}

function createMeepoVoice(level: number, gainScalar: number, autoCleanupMs: number): SynthVoice | null {
  const context = getContext();
  if (!context) return null;
  return createSynthVoice(context, {
    tag: 'meepo',
    gain: gainScalar * level,
    maxPerTag: 1,
    startTime: context.currentTime + 0.01,
    autoCleanupMs,
  });
}

/** Opening Earthbind net thrown from home before the real pig runs over: launch whoosh + snare slap. */
export function playMeepoOpeningNetSound(flightMs: number, volumePercent: number): void {
  stopMeepoSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const safeFlightMs = Number.isFinite(flightMs) ? Math.max(120, Math.min(500, flightMs)) : 280;
  const voice = createMeepoVoice(level, 0.62, safeFlightMs + 220);
  if (!voice) return;
  const context = voice.context as AudioContext;
  const now = context.currentTime + 0.01;

  // Launch whoosh ("嗖").
  const noiseLen = Math.max(1, Math.floor(context.sampleRate * 0.11));
  const noiseBuf = context.createBuffer(1, noiseLen, context.sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i += 1) {
    const u = i / noiseLen;
    noiseData[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI);
  }
  const src = voice.track(context.createBufferSource());
  src.buffer = noiseBuf;
  const bp = context.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.9;
  bp.frequency.setValueAtTime(1100, now);
  bp.frequency.exponentialRampToValueAtTime(3200, now + 0.095);
  const wEnv = context.createGain();
  scheduleAttack(wEnv.gain, 0.24, now, 0.006);
  wEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.098);
  src.connect(bp);
  bp.connect(wEnv);
  wEnv.connect(voice.master);
  voice.track(src, [bp, wEnv]);
  src.start(now);
  src.stop(now + 0.11);
  src.onended = () => disconnectLater([src, bp, wEnv], 25);

  // Snare landing slap ("啪") right as the opening net roots the target.
  const landAt = now + safeFlightMs / 1000;
  const thud = voice.track(context.createOscillator());
  thud.type = 'sine';
  thud.frequency.setValueAtTime(280, landAt);
  thud.frequency.exponentialRampToValueAtTime(110, landAt + 0.046);
  const tEnv = context.createGain();
  scheduleAttack(tEnv.gain, 0.28, landAt, 0.004);
  tEnv.gain.exponentialRampToValueAtTime(0.0001, landAt + 0.048);
  thud.connect(tEnv);
  tEnv.connect(voice.master);
  voice.track(thud, [tEnv]);
  thud.start(landAt);
  thud.stop(landAt + 0.058);
  thud.onended = () => disconnectLater([thud, tEnv], 25);

  const snap = voice.track(context.createOscillator());
  snap.type = 'triangle';
  snap.frequency.setValueAtTime(1240, landAt);
  snap.frequency.exponentialRampToValueAtTime(560, landAt + 0.032);
  const sEnv = context.createGain();
  scheduleAttack(sEnv.gain, 0.12, landAt, 0.003);
  sEnv.gain.exponentialRampToValueAtTime(0.0001, landAt + 0.034);
  snap.connect(sEnv);
  sEnv.connect(voice.master);
  voice.track(snap, [sEnv]);
  snap.start(landAt);
  snap.stop(landAt + 0.042);
  snap.onended = () => disconnectLater([snap, sEnv], 25);
}

/** 2-3 soft quick footsteps while the real pig runs to the target standoff. */
export function playMeepoApproachSteps(approachMs: number, volumePercent: number): void {
  stopMeepoSound();
  if (!Number.isFinite(approachMs) || approachMs <= 0) return;
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const voice = createMeepoVoice(level, 0.56, approachMs + 220);
  if (!voice) return;
  const context = voice.context as AudioContext;
  const now = context.currentTime + 0.01;
  const stepCount = approachMs >= 250 ? 3 : 2;
  const stepSpacing = Math.max(0.075, approachMs / 1000 / (stepCount + 0.4));
  for (let i = 0; i < stepCount; i += 1) {
    const at = now + i * stepSpacing;
    const osc = voice.track(context.createOscillator());
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 + (i % 2) * 35, at);
    osc.frequency.exponentialRampToValueAtTime(110, at + 0.045);
    const env = context.createGain();
    scheduleAttack(env.gain, 0.34, at, 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
    osc.connect(env);
    env.connect(voice.master);
    voice.track(osc, [env]);
    osc.start(at);
    osc.stop(at + 0.065);
    osc.onended = () => disconnectLater([osc, env], 25);
  }
}

/**
 * Synchronized WebAudio SFX for the "群殴（米波）" gang fight phase.
 * Strictly follows `schedule`: emerge pops -> round-robin net whooshes + first land slap ->
 * 4-pitch cycling short bonks (<= 80ms each) -> tighten swoosh + deflate pop.
 */
export function playMeepoSound(schedule: MeepoSchedule, volumePercent: number): void {
  stopMeepoSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const voice = createMeepoVoice(level, 0.62, schedule.totalMs + 320);
  if (!voice) return;
  const context = voice.context as AudioContext;
  const now = context.currentTime + 0.012;

  const popAt = (at: number, f0: number, f1: number, dur: number, peak: number): void => {
    const osc = voice.track(context.createOscillator());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, at);
    osc.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const env = context.createGain();
    scheduleAttack(env.gain, peak, at, 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(env);
    env.connect(voice.master);
    voice.track(osc, [env]);
    osc.start(at);
    osc.stop(at + dur + 0.015);
    osc.onended = () => disconnectLater([osc, env], 30);
  };

  // Shared short noise buffer for net whooshes and tighten swoosh.
  const noiseLen = Math.max(1, Math.floor(context.sampleRate * 0.14));
  const noiseBuf = context.createBuffer(1, noiseLen, context.sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i += 1) {
    const u = i / noiseLen;
    noiseData[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI);
  }

  const whooshAt = (at: number, f0: number, f1: number, dur: number, peak: number): void => {
    const src = voice.track(context.createBufferSource());
    src.buffer = noiseBuf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.1;
    bp.frequency.setValueAtTime(f0, at);
    bp.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const env = context.createGain();
    scheduleAttack(env.gain, peak, at, 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp);
    bp.connect(env);
    env.connect(voice.master);
    voice.track(src, [bp, env]);
    src.start(at);
    src.stop(at + dur + 0.02);
    src.onended = () => disconnectLater([src, bp, env], 30);
  };

  // 1. Poof ("忽悠") channel shimmer -> staggered clone teleport pops ("咻-噗").
  const clonePopCount = Math.max(0, schedule.cloneCount - 1);
  if (clonePopCount > 0) {
    const chanDur = Math.max(0.09, Math.min(0.24, schedule.moundMs / 1000));
    const chanOsc = voice.track(context.createOscillator());
    chanOsc.type = 'sine';
    chanOsc.frequency.setValueAtTime(220, now);
    chanOsc.frequency.exponentialRampToValueAtTime(520, now + chanDur);
    const chanEnv = context.createGain();
    scheduleAttack(chanEnv.gain, 0.14, now, 0.015);
    chanEnv.gain.exponentialRampToValueAtTime(0.0001, now + chanDur + 0.02);
    chanOsc.connect(chanEnv);
    chanEnv.connect(voice.master);
    voice.track(chanOsc, [chanEnv]);
    chanOsc.start(now);
    chanOsc.stop(now + chanDur + 0.03);
    chanOsc.onended = () => disconnectLater([chanOsc, chanEnv], 30);

    for (let i = 0; i < clonePopCount; i += 1) {
      const at = now + (schedule.moundMs + i * schedule.emergeStaggerMs) / 1000;
      whooshAt(at, 2300 + i * 160, 820, 0.058, 0.17);
      popAt(at + 0.008, 210 + i * 26, 430 + i * 32, 0.072, 0.25);
    }
  }

  // 2. Follow-up round-robin chain-net throws ("嗖") every 0.7s during the gang fight.
  for (const net of schedule.netEvents) {
    const at = now + net.atMs / 1000;
    whooshAt(at, 1400, 3200, 0.075, 0.18);
    popAt(now + (net.atMs + schedule.netFlightMs) / 1000, 260, 120, 0.052, 0.17);
  }

  // 3. Synchronized playful hit bonks cycling 4 pitches by actorIndex (<= 80ms each).
  const bonkPitches = [
    [320, 165],
    [380, 195],
    [280, 142],
    [435, 225],
  ] as const;
  for (const hit of schedule.hits) {
    const [f0, f1] = bonkPitches[hit.actorIndex % bonkPitches.length];
    const impactAt = now + (hit.atMs + 55) / 1000;
    popAt(impactAt, f0, f1, 0.062, 0.22);
  }

  // 4. Cleanup: net tighten "唰" + sandbag deflate "噗".
  const endAt = now + schedule.finishAtMs / 1000;
  whooshAt(endAt, 2600, 720, 0.11, 0.22);
  popAt(endAt + 0.08, 220, 88, 0.078, 0.26);
}

/** Silences a running capture-net cast smoothly (new cast, mute, sfx off, hide, cancel). */
export function stopNetSound(): void {
  stopSynthVoicesByTag(peekSharedAudioContext(), 'net');
}

/**
 * Synthesized capture-net SFX (soft-limited via the shared Master Safety Bus):
 * 1. Launch whoosh ("嗖") — upward bandpass noise sweep with light rope snap.
 * 2. Impact snap/thud ("啪/咚") — low sandbag thud + crisp rope spread snap + tiny sinker clink.
 * 3. Retract swoosh ("唰") — reverse filtered air sweep as the net cinches back.
 * `volumePercent` is 0..100; caller applies sfxEnabled/voiceMuted.
 */
export function playNetSound(volumePercent: number, durationMs: number): void {
  stopNetSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const total = Math.min(3.2, Math.max(0.8, durationMs / 1000));
  const flightSec = Math.min(0.32, Math.max(0.22, total * 0.2));
  const retractLen = Math.min(0.36, Math.max(0.24, total * 0.22));
  const retractAt = Math.max(flightSec + 0.22, total - retractLen);
  const now = context.currentTime + 0.015;

  const voice = createSynthVoice(context, {
    tag: 'net',
    gain: 0.48 * level,
    maxPerTag: 1,
    startTime: now,
    autoCleanupMs: (total + 0.4) * 1000,
  });

  // 1. Throw whoosh ("嗖") — parabolic arc sweep.
  {
    const len = flightSec + 0.05;
    const sampleCount = Math.max(1, Math.floor(context.sampleRate * len));
    const buf = context.createBuffer(1, sampleCount, context.sampleRate);
    const data = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < sampleCount; i += 1) {
      const u = i / sampleCount;
      const white = Math.random() * 2 - 1;
      lp = lp * 0.58 + white * 0.42;
      const env = Math.sin(Math.min(1, u / 0.22) * (Math.PI / 2)) * Math.pow(1 - u, 0.72);
      data[i] = lp * env * 1.4;
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(2050, now + len * 0.6);
    bp.frequency.exponentialRampToValueAtTime(840, now + len);
    const gain = context.createGain();
    scheduleAttack(gain.gain, 0.46, now, 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + len);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(voice.master);
    voice.track(src, [bp, gain]);
    src.start(now);
    src.stop(now + len + 0.02);
    src.onended = () => disconnectLater([src, bp, gain], 30);
  }

  // 2. Landing snap & soft thud ("啪/咚").
  const hitAt = now + flightSec;
  {
    const thud = voice.track(context.createOscillator());
    thud.type = 'sine';
    thud.frequency.setValueAtTime(168, hitAt);
    thud.frequency.exponentialRampToValueAtTime(54, hitAt + 0.16);
    const env = context.createGain();
    scheduleAttack(env.gain, 0.56, hitAt, 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, hitAt + 0.2);
    thud.connect(env);
    env.connect(voice.master);
    voice.track(thud, [env]);
    thud.start(hitAt);
    thud.stop(hitAt + 0.22);
    thud.onended = () => disconnectLater([thud, env], 30);
  }
  {
    const snapLen = 0.085;
    const sampleCount = Math.max(1, Math.floor(context.sampleRate * snapLen));
    const buf = context.createBuffer(1, sampleCount, context.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      const t = i / context.sampleRate;
      const onset = Math.min(1, t / 0.003);
      data[i] = (Math.random() * 2 - 1) * onset * Math.exp(-t * 48);
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(1750, hitAt);
    bp.frequency.exponentialRampToValueAtTime(720, hitAt + snapLen);
    const gain = context.createGain();
    scheduleAttack(gain.gain, 0.62, hitAt, 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, hitAt + snapLen);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(voice.master);
    voice.track(src, [bp, gain]);
    src.start(hitAt);
    src.stop(hitAt + snapLen + 0.02);
    src.onended = () => disconnectLater([src, bp, gain], 30);
  }
  // Tiny brass/lead sinker clinks settling onto the ground.
  for (const [offset, freq, amp] of [
    [0.022, 1980, 0.11],
    [0.056, 2420, 0.07],
  ] as const) {
    const at = hitAt + offset;
    const osc = voice.track(context.createOscillator());
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.94, at + 0.07);
    const env = context.createGain();
    scheduleAttack(env.gain, amp, at, 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.075);
    osc.connect(env);
    env.connect(voice.master);
    voice.track(osc, [env]);
    osc.start(at);
    osc.stop(at + 0.09);
    osc.onended = () => disconnectLater([osc, env], 30);
  }

  // 3. Cinch & retract swoosh ("唰").
  const zipAt = now + retractAt;
  {
    const sampleCount = Math.max(1, Math.floor(context.sampleRate * retractLen));
    const buf = context.createBuffer(1, sampleCount, context.sampleRate);
    const data = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < sampleCount; i += 1) {
      const u = i / sampleCount;
      const white = Math.random() * 2 - 1;
      lp = lp * 0.54 + white * 0.46;
      const env = Math.sin(Math.min(1, u / 0.25) * (Math.PI / 2)) * Math.pow(1 - u, 1.1);
      data[i] = lp * env * 1.25;
    }
    const src = voice.track(context.createBufferSource());
    src.buffer = buf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.85;
    bp.frequency.setValueAtTime(2200, zipAt);
    bp.frequency.exponentialRampToValueAtTime(560, zipAt + retractLen);
    const gain = context.createGain();
    scheduleAttack(gain.gain, 0.38, zipAt, 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, zipAt + retractLen);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(voice.master);
    voice.track(src, [bp, gain]);
    src.start(zipAt);
    src.stop(zipAt + retractLen + 0.02);
    src.onended = () => disconnectLater([src, bp, gain], 30);
  }
}
