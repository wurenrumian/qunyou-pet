/**
 * Lightweight synthesized SFX (no audio assets): level-up chime and fire-breath noise.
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

let ctx: AudioContext | null = null;
let activeFireSource: AudioBufferSourceNode | null = null;
let activeFireGain: GainNode | null = null;
let activeRailgunMaster: GainNode | null = null;
let activeRailgunCompressor: DynamicsCompressorNode | null = null;
let activeRailgunSources: AudioScheduledSourceNode[] = [];
let activeRailgunTimer: number | null = null;
let activeFireworkMaster: GainNode | null = null;
let activeFireworkCompressor: DynamicsCompressorNode | null = null;
let activeFireworkSources: AudioScheduledSourceNode[] = [];
let activeFireworkTimer: number | null = null;
let activeSandevistanMaster: GainNode | null = null;
let activeSandevistanCompressor: DynamicsCompressorNode | null = null;
let activeSandevistanSources: AudioScheduledSourceNode[] = [];
let activeSandevistanTimer: number | null = null;
let activePurpleMaster: GainNode | null = null;
let activePurpleCompressor: DynamicsCompressorNode | null = null;
let activePurpleSources: AudioScheduledSourceNode[] = [];
let activePurpleTimer: number | null = null;
let activeLaserMaster: GainNode | null = null;
let activeLaserCompressor: DynamicsCompressorNode | null = null;
let activeLaserSources: AudioScheduledSourceNode[] = [];
let activeLaserTimer: number | null = null;
let activeRamMaster: GainNode | null = null;
let activeRamCompressor: DynamicsCompressorNode | null = null;
let activeRamSources: AudioScheduledSourceNode[] = [];
let activeRamTimer: number | null = null;
let activeSonicMaster: GainNode | null = null;
let activeSonicCompressor: DynamicsCompressorNode | null = null;
let activeSonicSources: AudioScheduledSourceNode[] = [];
let activeSonicTimer: number | null = null;
let activeSquealMaster: GainNode | null = null;
let activeSquealCompressor: DynamicsCompressorNode | null = null;
let activeSquealSources: AudioScheduledSourceNode[] = [];
let activeSquealTimer: number | null = null;
let activeMeepoMaster: GainNode | null = null;
let activeMeepoCompressor: DynamicsCompressorNode | null = null;
let activeMeepoSources: AudioScheduledSourceNode[] = [];
let activeMeepoTimer: number | null = null;
let activeNetMaster: GainNode | null = null;
let activeNetCompressor: DynamicsCompressorNode | null = null;
let activeNetSources: AudioScheduledSourceNode[] = [];
let activeNetTimer: number | null = null;

function getContext(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

/** Short rising triangle arpeggio (C5 E5 G5 C6) for level-up. */
export function playUpgradeChime(volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;
  const now = context.currentTime + 0.01;
  const master = context.createGain();
  master.gain.value = 0.16 * level;
  master.connect(context.destination);
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, index) => {
    const start = now + index * 0.085;
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(1, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
    osc.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(start + 0.38);
    osc.onended = () => {
      try {
        env.disconnect();
        osc.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  });
  window.setTimeout(
    () => {
      try {
        master.disconnect();
      } catch {
        // Already disconnected.
      }
    },
    notes.length * 85 + 460,
  );
}

/** Silences a running fire breath immediately (new cast, mute, sfx off). */
export function stopFireSound(): void {
  const source = activeFireSource;
  const gain = activeFireGain;
  activeFireSource = null;
  activeFireGain = null;
  if (source) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
    try {
      source.disconnect();
    } catch {
      // Already disconnected.
    }
  }
  if (gain) {
    try {
      gain.disconnect();
    } catch {
      // Already disconnected.
    }
  }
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
  const now = context.currentTime + 0.02;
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
  gain.gain.value = 0.5 * level;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  const popCount = Math.floor(duration * 9);
  for (let i = 0; i < popCount; i += 1) {
    const at = now + 0.06 + Math.random() * Math.max(0.05, duration - 0.2);
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + Math.random() * 180, at);
    const pop = context.createGain();
    const peak = 0.18 * level * (0.5 + Math.random() * 0.5);
    pop.gain.setValueAtTime(0.0001, at);
    pop.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.008);
    pop.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    osc.connect(pop);
    pop.connect(context.destination);
    osc.start(at);
    osc.stop(at + 0.09);
    osc.onended = () => {
      try {
        osc.disconnect();
        pop.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }
  activeFireSource = source;
  activeFireGain = gain;
  source.onended = () => {
    if (activeFireSource === source) {
      activeFireSource = null;
      activeFireGain = null;
    }
    try {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    } catch {
      // Already disconnected.
    }
  };
  source.start(now);
  source.stop(now + duration + 0.05);
}

/** Silences a running railgun (coin + charge + blast) immediately. */
export function stopRailgunSound(): void {
  releaseRailgunSound();
}

function releaseRailgunSound(): void {
  if (activeRailgunTimer !== null) {
    window.clearTimeout(activeRailgunTimer);
    activeRailgunTimer = null;
  }
  const master = activeRailgunMaster;
  const compressor = activeRailgunCompressor;
  const sources = activeRailgunSources;
  activeRailgunMaster = null;
  activeRailgunCompressor = null;
  activeRailgunSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.012);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

/**
 * Synthesized railgun long-press SFX synchronized with `railgunCoinMs(durationMs)`:
 * crisp metallic arcade coin flick & spin pings → escalating HV crackling charge + brief
 * pre-ignition tension dip → soft-limited Mach 3 sonic boom, wide plasma roar, electric tear,
 * and dying arc crackles.
 * Caller applies sfxEnabled/voiceMuted; `volumePercent` is the 0..100 settings volume.
 */
export function playRailgunSound(durationMs: number, volumePercent: number): void {
  releaseRailgunSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;
  const total = Math.min(4.6, Math.max(0.9, durationMs / 1000));
  const coinSec = railgunCoinMs(durationMs) / 1000;
  const freezeSec = RAILGUN_IGNITE_FREEZE_MS / 1000;
  const lockStartSec = coinSec * RAILGUN_COIN_TOSS_RATIO;
  const now = context.currentTime + 0.02;

  // Soft dynamics limiter prevents clipping on the massive ignition transient.
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.14;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = 0.42 * level;
  master.connect(compressor);
  activeRailgunMaster = master;
  activeRailgunCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeRailgunSources = sources;
  const trackSource = <T extends AudioScheduledSourceNode>(source: T): T => {
    sources.push(source);
    return source;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(60, Math.round(afterMs)));
  };

  // Helper: metallic arcade coin harmonic ping (inharmonic bell ratios for brass coin shimmer).
  const coinPing = (at: number, strength: number, baseFreq = 2580, decayScale = 1): void => {
    for (const [ratio, gainScale, decay] of [
      [1, 0.46, 0.28],
      [1.495, 0.26, 0.22],
      [2.06, 0.16, 0.16],
      [2.84, 0.09, 0.11],
    ] as const) {
      const osc = trackSource(context.createOscillator());
      osc.type = ratio < 1.8 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq * ratio, at);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * ratio * 0.992, at + decay * decayScale);
      const env = context.createGain();
      const peak = Math.max(0.0002, 0.16 * strength * gainScale);
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(peak, at + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, at + decay * decayScale);
      osc.connect(env);
      env.connect(master);
      osc.start(at);
      osc.stop(at + decay * decayScale + 0.02);
      osc.onended = () => cleanupLater([env, osc], 20);
    }
  };

  // Act 1: crisp flick ding, mid-air glint, and lock-in catch ping.
  coinPing(now + 0.008, 1.0, 2680, 1.05);
  coinPing(now + lockStartSec * 0.45, 0.36, 3120, 0.65);
  coinPing(now + lockStartSec + 0.01, 0.68, 2420, 0.78);

  // Brief upward thumb-flick air whoosh.
  {
    const len = 0.24;
    const buffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * len)), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / context.sampleRate;
      data[i] = (Math.random() * 2 - 1) * Math.sin(Math.min(1, t / 0.04) * (Math.PI / 2)) * Math.exp(-t * 11);
    }
    const source = trackSource(context.createBufferSource());
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.9;
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.16);
    const gain = context.createGain();
    gain.gain.value = 0.24;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + len + 0.02);
    source.onended = () => cleanupLater([source, filter, gain], 20);
  }

  // Helper: sharp short electric crackle pop.
  const electricSnap = (at: number, strength: number, centerHz = 2800): void => {
    const len = 0.028;
    const buffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * len)), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / context.sampleRate;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 115);
    }
    const src = trackSource(context.createBufferSource());
    src.buffer = buffer;
    const hp = context.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 2.4;
    hp.frequency.setValueAtTime(centerHz, at);
    const g = context.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, 0.22 * strength), at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(at);
    src.stop(at + len + 0.01);
    src.onended = () => cleanupLater([src, hp, g], 20);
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
      const osc = trackSource(context.createOscillator());
      osc.type = type;
      osc.frequency.setValueAtTime(f0, chargeStart);
      osc.frequency.exponentialRampToValueAtTime(f1, chargeEnd);
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.8;
      filter.frequency.setValueAtTime(f0 * 2.4, chargeStart);
      filter.frequency.exponentialRampToValueAtTime(f1 * 1.6, chargeEnd);
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, chargeStart);
      env.gain.exponentialRampToValueAtTime(peak, chargeEnd - 0.02);
      // Tension dip right before the Mach 3 drop.
      env.gain.exponentialRampToValueAtTime(0.0001, chargeEnd + 0.01);
      osc.connect(filter);
      filter.connect(env);
      env.connect(master);
      osc.start(chargeStart);
      osc.stop(chargeEnd + 0.02);
      osc.onended = () => cleanupLater([osc, filter, env], 20);
    }
    // Accelerating bio-electric spark crackles converging into the locked coin.
    let cursor = lockStartSec * 0.92;
    let step = 0.068;
    let idx = 0;
    while (cursor < coinSec - freezeSec - 0.015 && idx < 9) {
      const prog = Math.min(1, Math.max(0, (cursor - lockStartSec * 0.92) / Math.max(0.08, len)));
      electricSnap(now + cursor, 0.42 + 0.58 * prog, 2200 + 2600 * prog);
      step = Math.max(0.026, step * 0.8);
      cursor += step;
      idx += 1;
    }
  }

  const blast = now + coinSec;
  const blastLen = Math.min(2.6, Math.max(0.45, total - coinSec));

  // Act 3: sub-bass punch + mid-bass thump + sonic boom transient + wide plasma roar + electric tear.
  {
    const sub = trackSource(context.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(195, blast);
    sub.frequency.exponentialRampToValueAtTime(34, blast + 0.34);
    const subEnv = context.createGain();
    subEnv.gain.setValueAtTime(0.0001, blast);
    subEnv.gain.exponentialRampToValueAtTime(0.58, blast + 0.008);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, blast + 0.48);
    sub.connect(subEnv);
    subEnv.connect(master);
    sub.start(blast);
    sub.stop(blast + 0.52);
    sub.onended = () => cleanupLater([sub, subEnv], 20);
  }
  {
    const mid = trackSource(context.createOscillator());
    mid.type = 'triangle';
    mid.frequency.setValueAtTime(360, blast);
    mid.frequency.exponentialRampToValueAtTime(64, blast + 0.19);
    const midEnv = context.createGain();
    midEnv.gain.setValueAtTime(0.0001, blast);
    midEnv.gain.exponentialRampToValueAtTime(0.28, blast + 0.005);
    midEnv.gain.exponentialRampToValueAtTime(0.0001, blast + 0.24);
    mid.connect(midEnv);
    midEnv.connect(master);
    mid.start(blast);
    mid.stop(blast + 0.26);
    mid.onended = () => cleanupLater([mid, midEnv], 20);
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
      const attack = Math.min(1, t / 0.004);
      const frac = t / blastLen;
      const sustain = frac < 0.62 ? 1 - frac * 0.28 : Math.max(0, 0.82 * Math.pow(1 - (frac - 0.62) / 0.38, 1.8));
      const rumble = 0.78 + 0.14 * Math.sin(t * 72) + 0.08 * Math.sin(t * 141);
      data[i] = bright * attack * sustain * rumble;
    }
    const source = trackSource(context.createBufferSource());
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.65;
    filter.frequency.setValueAtTime(4200, blast);
    filter.frequency.exponentialRampToValueAtTime(1150, blast + Math.min(0.28, blastLen * 0.3));
    filter.frequency.exponentialRampToValueAtTime(460, blast + blastLen);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.62, blast);
    gain.gain.setValueAtTime(0.42, blast + Math.min(0.22, blastLen * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, blast + blastLen);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(blast);
    source.stop(blast + blastLen + 0.02);
    source.onended = () => cleanupLater([source, filter, gain], 20);
  }
  // Sharp electric tear / supersonic whistle snap.
  {
    const osc = trackSource(context.createOscillator());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(2650, blast);
    osc.frequency.exponentialRampToValueAtTime(340, blast + 0.28);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.8;
    filter.frequency.setValueAtTime(1900, blast);
    filter.frequency.exponentialRampToValueAtTime(760, blast + 0.26);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, blast);
    env.gain.exponentialRampToValueAtTime(0.18, blast + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, blast + 0.32);
    osc.connect(filter);
    filter.connect(env);
    env.connect(master);
    osc.start(blast);
    osc.stop(blast + 0.34);
    osc.onended = () => cleanupLater([osc, filter, env], 20);
  }

  // Act 4: dying stray electric arc crackles as embers cool.
  const tailStart = blastLen * 0.6;
  for (let i = 0; i < 4; i += 1) {
    const at = blast + tailStart + i * (blastLen * 0.085) + Math.random() * 0.03;
    if (at < blast + blastLen - 0.02) {
      electricSnap(at, 0.34 - i * 0.06, 3200 - i * 420);
    }
  }

  activeRailgunTimer = window.setTimeout(
    () => {
      activeRailgunTimer = null;
      if (activeRailgunMaster === master) {
        activeRailgunMaster = null;
        activeRailgunCompressor = null;
        activeRailgunSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((total + 0.6) * 1000),
  );
}

/** Silences a running firework salvo immediately (new cast, mute, sfx off, dispose). */
export function stopFireworkSound(): void {
  if (activeFireworkTimer !== null) {
    window.clearTimeout(activeFireworkTimer);
    activeFireworkTimer = null;
  }
  const master = activeFireworkMaster;
  const compressor = activeFireworkCompressor;
  const sources = activeFireworkSources;
  activeFireworkMaster = null;
  activeFireworkCompressor = null;
  activeFireworkSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 100);
  }
}

/**
 * Synthesized multi-shell fireworks SFX synced to `fireworkShellSchedule`:
 * per shell: (1) rising bottle-rocket whistle/whoosh, (2) punchy aerial mortar boom,
 * (3) cascading crackle micro-pops & sparkling shimmer glints.
 * Soft-limited through a `DynamicsCompressorNode` so salvos stay warm and clip-free.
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
  const now = context.currentTime + 0.02;

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.16;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = (0.34 + 0.1 * safeCharge) * level;
  master.connect(compressor);
  activeFireworkMaster = master;
  activeFireworkCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeFireworkSources = sources;
  const track = <T extends AudioScheduledSourceNode>(source: T): T => {
    sources.push(source);
    return source;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs = 40): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(40, Math.round(afterMs)));
  };

  let maxEndSec = 0;

  // Shared white-noise buffer reused by crackle micro-pops for low allocation cost.
  const popLen = Math.max(1, Math.floor(context.sampleRate * 0.045));
  const popBuf = context.createBuffer(1, popLen, context.sampleRate);
  const popData = popBuf.getChannelData(0);
  for (let i = 0; i < popLen; i += 1) {
    const t = i / popLen;
    popData[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2);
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
        const env = Math.sin(Math.min(1, u / 0.14) * (Math.PI / 2)) * (0.45 + 0.55 * u) * (1 - Math.max(0, (u - 0.88) / 0.12));
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const src = track(context.createBufferSource());
      src.buffer = buf;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.0;
      filter.frequency.setValueAtTime(760 + idx * 70, launchAt);
      filter.frequency.exponentialRampToValueAtTime(2450 + idx * 140, burstAt);
      const gain = context.createGain();
      gain.gain.value = 0.22 * shellScale;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(launchAt);
      src.stop(burstAt + 0.02);
      src.onended = () => cleanupLater([src, filter, gain]);
    }
    {
      const osc = track(context.createOscillator());
      osc.type = 'sine';
      const f0 = 600 + (idx % 3) * 85 + Math.random() * 55;
      const f1 = f0 * 2.75 + Math.random() * 180;
      osc.frequency.setValueAtTime(f0, launchAt);
      osc.frequency.exponentialRampToValueAtTime(f1, burstAt - 0.015);
      // Light playful rocket wobble.
      const lfo = track(context.createOscillator());
      lfo.frequency.value = 18 + Math.random() * 8;
      const lfoGain = context.createGain();
      lfoGain.gain.value = 26;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, launchAt);
      env.gain.exponentialRampToValueAtTime(0.055 * shellScale, launchAt + 0.06);
      env.gain.setValueAtTime(0.062 * shellScale, launchAt + ascentSec * 0.72);
      env.gain.exponentialRampToValueAtTime(0.0001, burstAt);
      osc.connect(env);
      env.connect(master);
      osc.start(launchAt);
      lfo.start(launchAt);
      osc.stop(burstAt + 0.02);
      lfo.stop(burstAt + 0.02);
      osc.onended = () => cleanupLater([osc, lfo, lfoGain, env]);
    }

    // 2. Crisp aerial mortar BOOM: sub-bass thump + mid punch + bandpass burst.
    {
      const sub = track(context.createOscillator());
      sub.type = 'sine';
      sub.frequency.setValueAtTime(144 - (idx % 3) * 10, burstAt);
      sub.frequency.exponentialRampToValueAtTime(36, burstAt + 0.34);
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, burstAt);
      env.gain.exponentialRampToValueAtTime(0.62 * shellScale, burstAt + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, burstAt + 0.44);
      sub.connect(env);
      env.connect(master);
      sub.start(burstAt);
      sub.stop(burstAt + 0.46);
      sub.onended = () => cleanupLater([sub, env]);
    }
    {
      const punch = track(context.createOscillator());
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(240 + Math.random() * 40, burstAt);
      punch.frequency.exponentialRampToValueAtTime(58, burstAt + 0.14);
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, burstAt);
      env.gain.exponentialRampToValueAtTime(0.28 * shellScale, burstAt + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, burstAt + 0.18);
      punch.connect(env);
      env.connect(master);
      punch.start(burstAt);
      punch.stop(burstAt + 0.2);
      punch.onended = () => cleanupLater([punch, env]);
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
      const src = track(context.createBufferSource());
      src.buffer = buf;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.72;
      filter.frequency.setValueAtTime(2200, burstAt);
      filter.frequency.exponentialRampToValueAtTime(340, burstAt + boomLen * 0.78);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.68 * shellScale, burstAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, burstAt + boomLen);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(burstAt);
      src.stop(burstAt + boomLen + 0.03);
      src.onended = () => cleanupLater([src, filter, gain]);
    }

    // 3. Shimmering multi-grain crackle pops + sparkling chime glints (~600-900ms tail).
    const crackleSpan = 0.66 + Math.random() * 0.24;
    const popCount = 11 + Math.floor(Math.random() * 4);
    for (let p = 0; p < popCount; p += 1) {
      const frac = p / popCount;
      const at = burstAt + 0.08 + frac * crackleSpan + Math.random() * 0.045;
      const taper = (1 - frac * 0.7) * shellScale;
      const src = track(context.createBufferSource());
      src.buffer = popBuf;
      src.playbackRate.value = 0.78 + Math.random() * 0.9;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.4 + Math.random() * 2.0;
      filter.frequency.value = 2300 + Math.random() * 3400;
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, (0.14 + Math.random() * 0.14) * taper), at + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.038 + Math.random() * 0.02);
      src.connect(filter);
      filter.connect(env);
      env.connect(master);
      src.start(at);
      src.stop(at + 0.065);
      src.onended = () => cleanupLater([src, filter, env]);

      if (p % 3 === 0) {
        const glint = track(context.createOscillator());
        glint.type = 'sine';
        glint.frequency.setValueAtTime(3000 + Math.random() * 2200, at);
        const gEnv = context.createGain();
        gEnv.gain.setValueAtTime(0.0001, at);
        gEnv.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.022 * taper), at + 0.004);
        gEnv.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
        glint.connect(gEnv);
        gEnv.connect(master);
        glint.start(at);
        glint.stop(at + 0.11);
        glint.onended = () => cleanupLater([glint, gEnv]);
      }
    }

    const shellEnd = (burstAt - now) + crackleSpan + 0.25;
    if (shellEnd > maxEndSec) maxEndSec = shellEnd;
  });

  activeFireworkTimer = window.setTimeout(
    () => {
      activeFireworkTimer = null;
      if (activeFireworkMaster === master) {
        activeFireworkMaster = null;
        activeFireworkCompressor = null;
        activeFireworkSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((maxEndSec + 0.5) * 1000),
  );
}

/** Silences a running Sandevistan time-dilation SFX sequence immediately. */
export function stopSandevistanSound(): void {
  if (activeSandevistanTimer !== null) {
    window.clearTimeout(activeSandevistanTimer);
    activeSandevistanTimer = null;
  }
  const master = activeSandevistanMaster;
  const compressor = activeSandevistanCompressor;
  const sources = activeSandevistanSources;
  activeSandevistanMaster = null;
  activeSandevistanCompressor = null;
  activeSandevistanSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

/**
 * Synthesized Cyberpunk: Edgerunners Sandevistan SFX:
 * 1. Iconic time-slow sub-bass drop ("BWOOOM" 180Hz -> 42Hz) + resonant cyber-whine sweep.
 * 2. Rapid rhythmic hyper-dash air-cuts / blink zaps synced to blitz waypoints.
 * 3. Crisp upward time-resume chime snapping time back to normal.
 * Soft-limited through DynamicsCompressorNode; caller applies sfxEnabled/voiceMuted.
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
  const now = context.currentTime + 0.02;

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.16;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = 0.42 * level;
  master.connect(compressor);
  activeSandevistanMaster = master;
  activeSandevistanCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeSandevistanSources = sources;
  const track = <T extends AudioScheduledSourceNode>(source: T): T => {
    sources.push(source);
    return source;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(60, Math.round(afterMs)));
  };

  // Act 1: Iconic time-dilation sub-bass drop ("BWOOOM" 180Hz -> 42Hz).
  {
    const sub = track(context.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(182, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.52);
    const subEnv = context.createGain();
    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.exponentialRampToValueAtTime(0.62, now + 0.018);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.74);
    sub.connect(subEnv);
    subEnv.connect(master);
    sub.start(now);
    sub.stop(now + 0.78);
    sub.onended = () => cleanupLater([sub, subEnv], 20);

    // Subtle harmonic growl backing the sub drop.
    const tri = track(context.createOscillator());
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(360, now);
    tri.frequency.exponentialRampToValueAtTime(84, now + 0.42);
    const triEnv = context.createGain();
    triEnv.gain.setValueAtTime(0.0001, now);
    triEnv.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
    triEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    tri.connect(triEnv);
    triEnv.connect(master);
    tri.start(now);
    tri.stop(now + 0.52);
    tri.onended = () => cleanupLater([tri, triEnv], 20);

    // Metallic resonant cyber-whine downward sweep.
    const whine = track(context.createOscillator());
    whine.type = 'sawtooth';
    whine.frequency.setValueAtTime(1480, now);
    whine.frequency.exponentialRampToValueAtTime(240, now + 0.48);
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 5.2;
    bp.frequency.setValueAtTime(1850, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.46);
    const wEnv = context.createGain();
    wEnv.gain.setValueAtTime(0.0001, now);
    wEnv.gain.exponentialRampToValueAtTime(0.24, now + 0.02);
    wEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    whine.connect(bp);
    bp.connect(wEnv);
    wEnv.connect(master);
    whine.start(now);
    whine.stop(now + 0.56);
    whine.onended = () => cleanupLater([whine, bp, wEnv], 20);
  }

  // Act 2: Rapid rhythmic hyper-dash air-cuts / blink zaps synced across 14%..68%.
  const blinkCount = c >= 0.72 ? 5 : c >= 0.36 ? 4 : 3;
  const blitzStart = total * 0.14;
  const blitzSpan = total * 0.52;
  for (let i = 0; i < blinkCount; i += 1) {
    const at = now + blitzStart + (blitzSpan * i) / Math.max(1, blinkCount);
    const len = 0.095;
    const buffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * len)), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let s = 0; s < data.length; s += 1) {
      const t = s / context.sampleRate;
      data[s] = (Math.random() * 2 - 1) * Math.sin(Math.min(1, t / 0.012) * (Math.PI / 2)) * Math.exp(-t * 28);
    }
    const noise = track(context.createBufferSource());
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    const fBase = 1600 + i * 340;
    filter.frequency.setValueAtTime(fBase * 2.2, at);
    filter.frequency.exponentialRampToValueAtTime(fBase * 0.55, at + len);
    const g = context.createGain();
    g.gain.setValueAtTime(0.32, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    noise.connect(filter);
    filter.connect(g);
    g.connect(master);
    noise.start(at);
    noise.stop(at + len + 0.015);
    noise.onended = () => cleanupLater([noise, filter, g], 20);

    // Snappy cyber-zip sine blip layered on each blink cut.
    const zip = track(context.createOscillator());
    zip.type = 'sine';
    zip.frequency.setValueAtTime(980 + i * 190, at);
    zip.frequency.exponentialRampToValueAtTime(340 + i * 50, at + 0.075);
    const zEnv = context.createGain();
    zEnv.gain.setValueAtTime(0.0001, at);
    zEnv.gain.exponentialRampToValueAtTime(0.14, at + 0.006);
    zEnv.gain.exponentialRampToValueAtTime(0.0001, at + 0.085);
    zip.connect(zEnv);
    zEnv.connect(master);
    zip.start(at);
    zip.stop(at + 0.095);
    zip.onended = () => cleanupLater([zip, zEnv], 20);
  }

  // Act 3: Crisp upward time-resume snap chime as time unfreezes.
  {
    const resumeAt = now + total * 0.72;
    const rise = track(context.createOscillator());
    rise.type = 'triangle';
    rise.frequency.setValueAtTime(320, resumeAt);
    rise.frequency.exponentialRampToValueAtTime(1480, resumeAt + 0.24);
    const rEnv = context.createGain();
    rEnv.gain.setValueAtTime(0.0001, resumeAt);
    rEnv.gain.exponentialRampToValueAtTime(0.18, resumeAt + 0.04);
    rEnv.gain.exponentialRampToValueAtTime(0.0001, resumeAt + 0.34);
    rise.connect(rEnv);
    rEnv.connect(master);
    rise.start(resumeAt);
    rise.stop(resumeAt + 0.38);
    rise.onended = () => cleanupLater([rise, rEnv], 20);

    // Sparkling twin chime overtone on snap-in completion.
    const chimeAt = now + total * 0.78;
    for (const [freq, peak, decay] of [
      [1174.66, 0.14, 0.38],
      [1760.0, 0.09, 0.32],
    ] as const) {
      const osc = track(context.createOscillator());
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, chimeAt);
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, chimeAt);
      env.gain.exponentialRampToValueAtTime(peak, chimeAt + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, chimeAt + decay);
      osc.connect(env);
      env.connect(master);
      osc.start(chimeAt);
      osc.stop(chimeAt + decay + 0.03);
      osc.onended = () => cleanupLater([osc, env], 20);
    }
  }

  activeSandevistanTimer = window.setTimeout(
    () => {
      activeSandevistanTimer = null;
      if (activeSandevistanMaster === master) {
        activeSandevistanMaster = null;
        activeSandevistanCompressor = null;
        activeSandevistanSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((total + 0.6) * 1000),
  );
}

export function stopPurpleSound(): void {
  if (activePurpleTimer !== null) {
    window.clearTimeout(activePurpleTimer);
    activePurpleTimer = null;
  }
  const master = activePurpleMaster;
  const compressor = activePurpleCompressor;
  const sources = activePurpleSources;
  activePurpleMaster = null;
  activePurpleCompressor = null;
  activePurpleSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.014);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 100);
  }
}

/** Rising mystical chime played on each Hollow Purple incantation phrase (steps 0..4). */
export function playPurpleChantStep(stepIndex: number, volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;
  const now = context.currentTime + 0.01;
  const master = context.createGain();
  master.gain.value = (stepIndex >= 4 ? 0.24 : 0.15) * level;
  master.connect(context.destination);

  const stepNotes: readonly (readonly number[])[] = [
    [220, 329.63, 659.25], // 九纲: deep cool blue bell
    [261.63, 392.0, 523.25], // 偏光: crimson fifth
    [329.63, 493.88, 659.25], // 乌与声明: rising tension
    [392.0, 587.33, 783.99], // 表里之间: converging spiral
    [523.25, 783.99, 1046.5, 1567.98], // 虚式「茈」: fusion singularity chord
  ];
  const freqs = stepNotes[Math.min(4, Math.max(0, Math.round(stepIndex)))];
  const decay = stepIndex >= 4 ? 0.65 : 0.42;

  freqs.forEach((freq, idx) => {
    const osc = context.createOscillator();
    osc.type = idx === freqs.length - 1 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.018);
    if (stepIndex >= 4) {
      osc.frequency.exponentialRampToValueAtTime(freq * 1.006, now + decay);
    }
    const env = context.createGain();
    const peak = Math.max(0.0002, (idx === 0 ? 0.48 : 0.28 / (idx + 0.3)));
    env.gain.setValueAtTime(0.0001, now + idx * 0.018);
    env.gain.exponentialRampToValueAtTime(peak, now + idx * 0.018 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.018 + decay);
    osc.connect(env);
    env.connect(master);
    osc.start(now + idx * 0.018);
    osc.stop(now + idx * 0.018 + decay + 0.04);
    osc.onended = () => {
      try {
        env.disconnect();
        osc.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  });

  if (stepIndex >= 4) {
    // Sub fusion thump when Blue & Red collide into Purple.
    const sub = context.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.36);
    const subEnv = context.createGain();
    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.exponentialRampToValueAtTime(0.75, now + 0.012);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    sub.connect(subEnv);
    subEnv.connect(master);
    sub.start(now);
    sub.stop(now + 0.46);
    sub.onended = () => {
      try {
        subEnv.disconnect();
        sub.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  window.setTimeout(
    () => {
      try {
        master.disconnect();
      } catch {
        // Already disconnected.
      }
    },
    Math.ceil((decay + 0.25) * 1000),
  );
}

/** Gentle airy fizzle when the user releases Hollow Purple before completing the incantation. */
export function playPurpleCancelSound(volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;
  const now = context.currentTime + 0.01;
  const master = context.createGain();
  master.gain.value = 0.14 * level;
  master.connect(context.destination);

  const osc = context.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(115, now + 0.24);
  const env = context.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.exponentialRampToValueAtTime(0.65, now + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
  osc.connect(env);
  env.connect(master);
  osc.start(now);
  osc.stop(now + 0.3);

  const len = Math.max(1, Math.floor(context.sampleRate * 0.18));
  const buffer = context.createBuffer(1, len, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    const t = i / context.sampleRate;
    data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 14);
  }
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(1800, now);
  filter.frequency.exponentialRampToValueAtTime(480, now + 0.18);
  const nGain = context.createGain();
  nGain.gain.value = 0.35;
  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(master);
  noise.start(now);
  noise.stop(now + 0.2);

  window.setTimeout(() => {
    try {
      osc.disconnect();
      env.disconnect();
      noise.disconnect();
      filter.disconnect();
      nGain.disconnect();
      master.disconnect();
    } catch {
      // Already disconnected.
    }
  }, 420);
}

/**
 * Dramatic Hollow Purple launch SFX (soft-limited via DynamicsCompressorNode):
 * spatial pinch drop + deep sub-bass surge + resonant void hum + crackling cursed energy roar.
 */
export function playPurpleReleaseSound(durationMs: number, volumePercent: number): void {
  stopPurpleSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;
  const total = Math.min(4.6, Math.max(1.2, durationMs / 1000));
  const now = context.currentTime + 0.015;
  const igniteAt = now + Math.min(0.16, total * 0.08);
  const roarLen = Math.max(0.6, total - 0.12);

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.16;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = 0.44 * level;
  master.connect(compressor);
  activePurpleMaster = master;
  activePurpleCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activePurpleSources = sources;
  const track = <T extends AudioScheduledSourceNode>(s: T): T => {
    sources.push(s);
    return s;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(60, Math.round(afterMs)));
  };

  // Spatial pinch inhale right before detonation.
  {
    const pinch = track(context.createOscillator());
    pinch.type = 'sine';
    pinch.frequency.setValueAtTime(980, now);
    pinch.frequency.exponentialRampToValueAtTime(90, igniteAt);
    const pEnv = context.createGain();
    pEnv.gain.setValueAtTime(0.0001, now);
    pEnv.gain.exponentialRampToValueAtTime(0.24, now + 0.04);
    pEnv.gain.exponentialRampToValueAtTime(0.0001, igniteAt + 0.015);
    pinch.connect(pEnv);
    pEnv.connect(master);
    pinch.start(now);
    pinch.stop(igniteAt + 0.03);
    pinch.onended = () => cleanupLater([pinch, pEnv], 20);
  }

  // Deep spatial sub-bass drop.
  {
    const sub = track(context.createOscillator());
    sub.type = 'sine';
    sub.frequency.setValueAtTime(185, igniteAt);
    sub.frequency.exponentialRampToValueAtTime(28, igniteAt + 0.65);
    const subEnv = context.createGain();
    subEnv.gain.setValueAtTime(0.0001, igniteAt);
    subEnv.gain.exponentialRampToValueAtTime(0.72, igniteAt + 0.015);
    subEnv.gain.exponentialRampToValueAtTime(0.28, igniteAt + roarLen * 0.6);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, igniteAt + roarLen);
    sub.connect(subEnv);
    subEnv.connect(master);
    sub.start(igniteAt);
    sub.stop(igniteAt + roarLen + 0.04);
    sub.onended = () => cleanupLater([sub, subEnv], 20);
  }

  // Resonant void hum (detuned dark fifth drone).
  for (const [type, f0, f1, peak] of [
    ['sawtooth', 65.41, 46.25, 0.14],
    ['triangle', 98.0, 69.3, 0.12],
  ] as const) {
    const osc = track(context.createOscillator());
    osc.type = type;
    osc.frequency.setValueAtTime(f0, igniteAt);
    osc.frequency.exponentialRampToValueAtTime(f1, igniteAt + roarLen);
    const lp = context.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(760, igniteAt);
    lp.frequency.exponentialRampToValueAtTime(210, igniteAt + roarLen);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, igniteAt);
    env.gain.exponentialRampToValueAtTime(peak, igniteAt + 0.06);
    env.gain.setValueAtTime(peak * 0.85, igniteAt + roarLen * 0.62);
    env.gain.exponentialRampToValueAtTime(0.0001, igniteAt + roarLen);
    osc.connect(lp);
    lp.connect(env);
    env.connect(master);
    osc.start(igniteAt);
    osc.stop(igniteAt + roarLen + 0.04);
    osc.onended = () => cleanupLater([osc, lp, env], 20);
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
        frac < 0.04 ? frac / 0.04 : frac < 0.7 ? 1 - (frac - 0.04) * 0.28 : Math.max(0, 0.81 * Math.pow(1 - (frac - 0.7) / 0.3, 1.9));
      const wobble = 0.76 + 0.16 * Math.sin(t * 48) + 0.08 * Math.sin(t * 113);
      data[i] = lp * envShape * wobble * 1.65;
    }
    const src = track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.55;
    bp.frequency.setValueAtTime(2800, igniteAt);
    bp.frequency.exponentialRampToValueAtTime(840, igniteAt + roarLen * 0.45);
    bp.frequency.exponentialRampToValueAtTime(340, igniteAt + roarLen);
    const g = context.createGain();
    g.gain.value = 0.52;
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(igniteAt);
    src.stop(igniteAt + roarLen + 0.04);
    src.onended = () => cleanupLater([src, bp, g], 20);
  }

  activePurpleTimer = window.setTimeout(
    () => {
      activePurpleTimer = null;
      if (activePurpleMaster === master) {
        activePurpleMaster = null;
        activePurpleCompressor = null;
        activePurpleSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((total + 0.55) * 1000),
  );
}

/** Silences a running laser-eye beam immediately (new cast, mute, sfx off). */
export function stopLaserSound(): void {
  if (activeLaserTimer !== null) {
    window.clearTimeout(activeLaserTimer);
    activeLaserTimer = null;
  }
  const master = activeLaserMaster;
  const compressor = activeLaserCompressor;
  const sources = activeLaserSources;
  activeLaserMaster = null;
  activeLaserCompressor = null;
  activeLaserSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.012);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

/**
 * Twin-beam laser-eye SFX (soft-limited via DynamicsCompressorNode):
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

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.14;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = (0.36 + 0.1 * c) * level;
  master.connect(compressor);
  activeLaserMaster = master;
  activeLaserCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeLaserSources = sources;
  const track = <T extends AudioScheduledSourceNode>(s: T): T => {
    sources.push(s);
    return s;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(50, Math.round(afterMs)));
  };

  // 1) Twin high-voltage ignition zap.
  for (const [f0, f1, peak] of [
    [3400 + c * 900, 420, 0.24],
    [2620 + c * 650, 310, 0.19],
  ] as const) {
    const osc = track(context.createOscillator());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + 0.11);
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.8;
    bp.frequency.setValueAtTime(f0 * 0.85, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.11);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(bp);
    bp.connect(env);
    env.connect(master);
    osc.start(now);
    osc.stop(now + 0.15);
    osc.onended = () => cleanupLater([osc, bp, env], 20);
  }

  // 2) Resonant sizzling twin plasma hum.
  const lfo = track(context.createOscillator());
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
  humGain.gain.setValueAtTime(0.0001, now);
  humGain.gain.exponentialRampToValueAtTime(0.28 + 0.08 * c, now + 0.032);
  humGain.gain.setValueAtTime(0.24 + 0.06 * c, pinchAt);
  humGain.gain.exponentialRampToValueAtTime(0.0001, beamEnd + 0.03);
  humFilter.connect(humGain);
  humGain.connect(master);

  const baseFreq = 98 + c * 28;
  for (const [type, mult] of [
    ['sawtooth', 1.0],
    ['sawtooth', 1.045],
    ['square', 0.5],
  ] as const) {
    const osc = track(context.createOscillator());
    osc.type = type;
    osc.frequency.setValueAtTime(baseFreq * mult, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * mult * 0.86, beamEnd);
    osc.connect(humFilter);
    osc.start(now);
    osc.stop(beamEnd + 0.05);
    osc.onended = () => cleanupLater([osc], 20);
  }
  lfo.start(now);
  lfo.stop(beamEnd + 0.05);
  lfo.onended = () => cleanupLater([lfo, lfoGain, humFilter, humGain], 20);

  // 3) Sizzling plasma crackle + pinch-off cooling steam hiss.
  {
    const len = Math.max(1, Math.floor(context.sampleRate * fullLen));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    let hp = 0;
    let prev = 0;
    for (let i = 0; i < len; i += 1) {
      const t = i / context.sampleRate;
      const white = Math.random() * 2 - 1;
      hp = 0.72 * (hp + white - prev);
      prev = white;
      if (t < total) {
        const crackle = Math.random() < 0.015 ? 2.4 : 1;
        const env = t < 0.03 ? t / 0.03 : t < total * 0.8 ? 0.92 : Math.max(0.18, 0.92 - ((t - total * 0.8) / (total * 0.2)) * 0.74);
        data[i] = hp * env * crackle * 0.85;
      } else {
        const p = (t - total) / coolLen;
        data[i] = white * 0.42 * Math.pow(Math.max(0, 1 - p), 1.85);
      }
    }
    const src = track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.85;
    bp.frequency.setValueAtTime(3800 + c * 1100, now);
    bp.frequency.exponentialRampToValueAtTime(2200, beamEnd);
    bp.frequency.exponentialRampToValueAtTime(980, now + fullLen);
    const g = context.createGain();
    g.gain.value = 0.42 + 0.12 * c;
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + fullLen + 0.03);
    src.onended = () => cleanupLater([src, bp, g], 20);
  }

  activeLaserTimer = window.setTimeout(
    () => {
      activeLaserTimer = null;
      if (activeLaserMaster === master) {
        activeLaserMaster = null;
        activeLaserCompressor = null;
        activeLaserSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((fullLen + 0.35) * 1000),
  );
}

/** Silences a running ram-impact / glass-shatter SFX immediately. */
export function stopRamImpactSound(): void {
  if (activeRamTimer !== null) {
    window.clearTimeout(activeRamTimer);
    activeRamTimer = null;
  }
  const master = activeRamMaster;
  const compressor = activeRamCompressor;
  const sources = activeRamSources;
  activeRamMaster = null;
  activeRamCompressor = null;
  activeRamSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.012);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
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

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -9;
  compressor.knee.value = 10;
  compressor.ratio.value = 6.5;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.14;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = [0.34, 0.42, 0.5][tier] * level;
  master.connect(compressor);
  activeRamMaster = master;
  activeRamCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeRamSources = sources;
  const track = <T extends AudioScheduledSourceNode>(s: T): T => {
    sources.push(s);
    return s;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(50, Math.round(afterMs)));
  };

  // 1) Heavy kinetic sub-bass thump.
  {
    const sub = track(context.createOscillator());
    sub.type = 'sine';
    const f0 = [148, 172, 198][tier];
    const dur = [0.24, 0.34, 0.46][tier];
    sub.frequency.setValueAtTime(f0, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + dur);
    const subEnv = context.createGain();
    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.exponentialRampToValueAtTime([0.7, 0.86, 1.0][tier], now + 0.007);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.05);
    sub.connect(subEnv);
    subEnv.connect(master);
    sub.start(now);
    sub.stop(now + dur + 0.08);
    sub.onended = () => cleanupLater([sub, subEnv], 20);
  }

  // 2) Mid-bass punch body.
  {
    const body = track(context.createOscillator());
    body.type = 'triangle';
    body.frequency.setValueAtTime([240, 290, 340][tier], now);
    body.frequency.exponentialRampToValueAtTime(58, now + 0.14);
    const bEnv = context.createGain();
    bEnv.gain.setValueAtTime(0.0001, now);
    bEnv.gain.exponentialRampToValueAtTime(0.42 + 0.12 * tier, now + 0.004);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    body.connect(bEnv);
    bEnv.connect(master);
    body.start(now);
    body.stop(now + 0.18);
    body.onended = () => cleanupLater([body, bEnv], 20);
  }

  // 3) Crisp initial glass fracture crunch burst + subtle low rumble tail.
  {
    const len = Math.max(1, Math.floor(context.sampleRate * tailLen));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < len; i += 1) {
      const t = i / context.sampleRate;
      const white = Math.random() * 2 - 1;
      const hp = white - prev * 0.78;
      prev = white;
      const burst = t < 0.08 ? Math.pow(1 - t / 0.08, 1.5) * 1.45 : 0;
      const crackle = t < 0.28 && Math.random() < 0.06 ? Math.pow(1 - t / 0.28, 1.4) * 1.2 : 0;
      const rumble = white * 0.24 * Math.pow(Math.max(0, 1 - t / tailLen), 2.3);
      data[i] = hp * (burst + crackle) + rumble;
    }
    const src = track(context.createBufferSource());
    src.buffer = buffer;
    const hpFilter = context.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(980, now);
    hpFilter.frequency.exponentialRampToValueAtTime(420, now + tailLen * 0.6);
    const g = context.createGain();
    g.gain.value = [0.42, 0.56, 0.7][tier];
    src.connect(hpFilter);
    hpFilter.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + tailLen + 0.03);
    src.onended = () => cleanupLater([src, hpFilter, g], 20);
  }

  // 4) Tier-scaled multi-grain crystalline glass-shatter tinkle partials.
  const grainCount = [12, 22, 34][tier];
  for (let i = 0; i < grainCount; i += 1) {
    const delay =
      i < grainCount * 0.35
        ? Math.random() * 0.045
        : 0.035 + Math.pow(Math.random(), 1.35) * [0.32, 0.44, 0.62][tier];
    const gStart = now + delay;
    const gDur = 0.025 + Math.random() * 0.065;
    const osc = track(context.createOscillator());
    osc.type = i % 3 === 0 ? 'triangle' : 'sine';
    const freq = 1850 + Math.random() * 5800;
    osc.frequency.setValueAtTime(freq, gStart);
    osc.frequency.exponentialRampToValueAtTime(freq * (0.94 + Math.random() * 0.1), gStart + gDur);
    const env = context.createGain();
    const peak = (0.045 + Math.random() * 0.06) * (1 - Math.min(0.65, delay / 0.65));
    env.gain.setValueAtTime(0.0001, gStart);
    env.gain.exponentialRampToValueAtTime(peak, gStart + 0.0025);
    env.gain.exponentialRampToValueAtTime(0.0001, gStart + gDur);
    osc.connect(env);
    env.connect(master);
    osc.start(gStart);
    osc.stop(gStart + gDur + 0.01);
    osc.onended = () => cleanupLater([osc, env], 20);
  }

  activeRamTimer = window.setTimeout(
    () => {
      activeRamTimer = null;
      if (activeRamMaster === master) {
        activeRamMaster = null;
        activeRamCompressor = null;
        activeRamSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((tailLen + 0.45) * 1000),
  );
}

/** Stop any active Sonic Spin-Dash turbine/bounce sound cleanly. */
export function stopSonicDashSound(): void {
  if (activeSonicTimer !== null) {
    window.clearTimeout(activeSonicTimer);
    activeSonicTimer = null;
  }
  const master = activeSonicMaster;
  const compressor = activeSonicCompressor;
  const sources = activeSonicSources;
  activeSonicMaster = null;
  activeSonicCompressor = null;
  activeSonicSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

/**
 * Synthesized Sonic Spin-Dash SFX:
 * 1. Classic high-pitched turbine rev-up whine snapping into a punchy release whoosh.
 * 2. High-speed air-rush Doppler glide across the flight duration.
 * Wall/floor bounce thumps are NOT pre-scheduled here — `playSonicBounceSound` fires on the
 * exact physics collision frame via `sonic-bounce`, so sound matches each visible bounce.
 * Soft-limited through DynamicsCompressorNode; caller applies sfxEnabled/voiceMuted.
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

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.14;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = 0.34 * level;
  master.connect(compressor);
  activeSonicMaster = master;
  activeSonicCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeSonicSources = sources;
  const track = <T extends AudioScheduledSourceNode>(s: T): T => {
    sources.push(s);
    return s;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(60, Math.round(afterMs)));
  };

  // 1. Classic Spin-Dash turbine rev whine -> launch release sweep.
  {
    const osc = track(context.createOscillator());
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
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.28 + 0.1 * c, now + 0.045);
    env.gain.setValueAtTime(0.24 + 0.08 * c, revEnd);
    env.gain.exponentialRampToValueAtTime(0.06, flightEnd - 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, flightEnd);

    osc.connect(bp);
    bp.connect(env);
    env.connect(master);
    osc.start(now);
    osc.stop(flightEnd + 0.03);
    osc.onended = () => cleanupLater([osc, bp, env], 20);
  }

  // Secondary harmonic turbine shimmer (gives unmistakable SEGA speed buzz).
  {
    const tri = track(context.createOscillator());
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(380, now);
    tri.frequency.exponentialRampToValueAtTime(1280 + 780 * c, revEnd);
    tri.frequency.exponentialRampToValueAtTime(560, revEnd + 0.24);
    const tEnv = context.createGain();
    tEnv.gain.setValueAtTime(0.0001, now);
    tEnv.gain.exponentialRampToValueAtTime(0.2, now + 0.055);
    tEnv.gain.exponentialRampToValueAtTime(0.0001, revEnd + 0.28);
    tri.connect(tEnv);
    tEnv.connect(master);
    tri.start(now);
    tri.stop(revEnd + 0.3);
    tri.onended = () => cleanupLater([tri, tEnv], 20);
  }

  // 2. Release snap bass punch + supersonic air whoosh.
  {
    const kick = track(context.createOscillator());
    kick.type = 'sine';
    kick.frequency.setValueAtTime(240 + 60 * c, revEnd - 0.01);
    kick.frequency.exponentialRampToValueAtTime(58, revEnd + 0.14);
    const kEnv = context.createGain();
    kEnv.gain.setValueAtTime(0.0001, revEnd - 0.012);
    kEnv.gain.exponentialRampToValueAtTime(0.62, revEnd + 0.008);
    kEnv.gain.exponentialRampToValueAtTime(0.0001, revEnd + 0.17);
    kick.connect(kEnv);
    kEnv.connect(master);
    kick.start(revEnd - 0.012);
    kick.stop(revEnd + 0.19);
    kick.onended = () => cleanupLater([kick, kEnv], 20);

    const whooshLen = Math.max(0.45, Math.min(1.6, total * 0.65));
    const buf = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * whooshLen)), context.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / context.sampleRate;
      const frac = t / whooshLen;
      const shape = frac < 0.06 ? frac / 0.06 : Math.pow(1 - (frac - 0.06) / 0.94, 1.5);
      data[i] = (Math.random() * 2 - 1) * shape;
    }
    const noise = track(context.createBufferSource());
    noise.buffer = buf;
    const nFilter = context.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.Q.value = 1.4;
    nFilter.frequency.setValueAtTime(2600 + 900 * c, revEnd - 0.01);
    nFilter.frequency.exponentialRampToValueAtTime(480, revEnd + whooshLen);
    const nGain = context.createGain();
    nGain.gain.value = 0.44 + 0.16 * c;
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(master);
    noise.start(revEnd - 0.01);
    noise.stop(revEnd + whooshLen + 0.02);
    noise.onended = () => cleanupLater([noise, nFilter, nGain], 20);
  }

  activeSonicTimer = window.setTimeout(
    () => {
      activeSonicTimer = null;
      if (activeSonicMaster === master) {
        activeSonicMaster = null;
        activeSonicCompressor = null;
        activeSonicSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((total + 0.45) * 1000),
  );
}

/**
 * Sonic Spin-Dash wall/floor bounce SFX, triggered on the exact collision frame.
 * Routes through the active Dash master/compressor when running so mute and cut-off
 * still stop it; falls back to a short standalone gain if called outside a flight.
 */
export function playSonicBounceSound(intensity: number, volumePercent: number): void {
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;
  const i = Math.min(1, Math.max(0, Number.isFinite(intensity) ? intensity : 0.6));
  const now = context.currentTime + 0.004;
  const master = activeSonicMaster;
  let out: AudioNode = master ?? context.createGain();
  let ownGain: GainNode | null = null;
  if (!master) {
    ownGain = context.createGain();
    ownGain.gain.value = 0.34 * level;
    ownGain.connect(context.destination);
    out = ownGain;
  }
  const localSources: AudioScheduledSourceNode[] = [];

  const thump = context.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(190 + 45 * i, now);
  thump.frequency.exponentialRampToValueAtTime(58, now + 0.095);
  const thEnv = context.createGain();
  thEnv.gain.setValueAtTime(0.0001, now);
  thEnv.gain.exponentialRampToValueAtTime(0.42 + 0.16 * i, now + 0.006);
  thEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  thump.connect(thEnv);
  thEnv.connect(out);
  thump.start(now);
  thump.stop(now + 0.13);
  localSources.push(thump);

  const zip = context.createOscillator();
  zip.type = 'triangle';
  zip.frequency.setValueAtTime(820 + 260 * i, now);
  zip.frequency.exponentialRampToValueAtTime(1520 + 260 * i, now + 0.065);
  const zEnv = context.createGain();
  zEnv.gain.setValueAtTime(0.0001, now);
  zEnv.gain.exponentialRampToValueAtTime(0.15 + 0.09 * i, now + 0.008);
  zEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
  zip.connect(zEnv);
  zEnv.connect(out);
  zip.start(now);
  zip.stop(now + 0.095);
  localSources.push(zip);

  if (master) {
    activeSonicSources.push(...localSources);
  } else {
    window.setTimeout(() => {
      for (const s of localSources) {
        try {
          s.stop();
        } catch {
          // Already stopped.
        }
      }
      try {
        ownGain?.disconnect();
        thEnv.disconnect();
        zEnv.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 240);
  }
  thump.onended = () => {
    try {
      thEnv.disconnect();
    } catch {
      // Already disconnected.
    }
  };
  zip.onended = () => {
    try {
      zEnv.disconnect();
    } catch {
      // Already disconnected.
    }
  };
}

/** Stop any active pig-squeal wave sound cleanly. */
export function stopSquealSound(): void {
  if (activeSquealTimer !== null) {
    window.clearTimeout(activeSquealTimer);
    activeSquealTimer = null;
  }
  const master = activeSquealMaster;
  const compressor = activeSquealCompressor;
  const sources = activeSquealSources;
  activeSquealMaster = null;
  activeSquealCompressor = null;
  activeSquealSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

/**
 * Pig-squeal sonic wave SFX: quick breath-in, a playful rising pig squeal voice through
 * nasal formants, and a soft airy wave whoosh riding the visual stream. No sub-bass drop.
 * Soft-limited through DynamicsCompressorNode; caller applies sfxEnabled/voiceMuted.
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

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 10;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = 0.24 * level;
  master.connect(compressor);
  activeSquealMaster = master;
  activeSquealCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeSquealSources = sources;
  const track = <T extends AudioScheduledSourceNode>(s: T): T => {
    sources.push(s);
    return s;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(60, Math.round(afterMs)));
  };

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
    const src = track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1320, inhaleEnd);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.16, inhaleEnd - 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, inhaleEnd + 0.02);
    src.connect(bp);
    bp.connect(env);
    env.connect(master);
    src.start(now);
    src.stop(inhaleEnd + 0.04);
    src.onended = () => cleanupLater([src, bp, env], 20);
  }

  // 2. Playful pig squeal voice: rising chirp with light vibrato through nasal formants.
  {
    const voice = track(context.createOscillator());
    voice.type = 'triangle';
    const peakAt = Math.min(waveEnd - 0.12, inhaleEnd + 0.09);
    voice.frequency.setValueAtTime(330, inhaleEnd);
    voice.frequency.exponentialRampToValueAtTime(640, peakAt);
    voice.frequency.exponentialRampToValueAtTime(520, peakAt + Math.max(0.12, (waveEnd - peakAt) * 0.55));
    voice.frequency.exponentialRampToValueAtTime(360, waveEnd);

    const lfo = track(context.createOscillator());
    lfo.type = 'sine';
    lfo.frequency.value = 17;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfoGain.connect(voice.frequency);

    const nasal = context.createBiquadFilter();
    nasal.type = 'bandpass';
    nasal.Q.value = 1.4;
    nasal.frequency.setValueAtTime(760, inhaleEnd);
    nasal.frequency.exponentialRampToValueAtTime(1180, peakAt);
    nasal.frequency.exponentialRampToValueAtTime(820, waveEnd);

    const harm = track(context.createOscillator());
    harm.type = 'sawtooth';
    harm.frequency.setValueAtTime(660, inhaleEnd);
    harm.frequency.exponentialRampToValueAtTime(1280, peakAt);
    harm.frequency.exponentialRampToValueAtTime(1040, peakAt + Math.max(0.12, (waveEnd - peakAt) * 0.55));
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
    env.gain.setValueAtTime(0.0001, inhaleEnd);
    env.gain.exponentialRampToValueAtTime(0.34, inhaleEnd + 0.035);
    env.gain.setValueAtTime(0.3, peakAt);
    env.gain.exponentialRampToValueAtTime(0.18, waveEnd - 0.16);
    env.gain.exponentialRampToValueAtTime(0.0001, waveEnd);

    voice.connect(nasal);
    nasal.connect(env);
    env.connect(master);
    voice.start(inhaleEnd);
    voice.stop(waveEnd + 0.03);
    harm.start(inhaleEnd);
    harm.stop(waveEnd + 0.03);
    lfo.start(inhaleEnd);
    lfo.stop(waveEnd + 0.03);
    voice.onended = () => cleanupLater([voice, lfo, lfoGain, nasal, harm, harmFilter, harmGain, env], 30);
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
    const src = track(context.createBufferSource());
    src.buffer = buffer;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.0;
    bp.frequency.setValueAtTime(1550, inhaleEnd);
    bp.frequency.exponentialRampToValueAtTime(560, waveEnd);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, inhaleEnd);
    env.gain.exponentialRampToValueAtTime(0.2, inhaleEnd + 0.05);
    env.gain.exponentialRampToValueAtTime(0.09, waveEnd - 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, waveEnd);
    src.connect(bp);
    bp.connect(env);
    env.connect(master);
    src.start(inhaleEnd);
    src.stop(waveEnd + 0.04);
    src.onended = () => cleanupLater([src, bp, env], 20);
  }

  activeSquealTimer = window.setTimeout(
    () => {
      activeSquealTimer = null;
      if (activeSquealMaster === master) {
        activeSquealMaster = null;
        activeSquealCompressor = null;
        activeSquealSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((total + 0.4) * 1000),
  );
}

/** Silences any running "群殴（米波）" approach steps or gang-fight SFX immediately. */
export function stopMeepoSound(): void {
  if (activeMeepoTimer !== null) {
    window.clearTimeout(activeMeepoTimer);
    activeMeepoTimer = null;
  }
  const master = activeMeepoMaster;
  const compressor = activeMeepoCompressor;
  const sources = activeMeepoSources;
  activeMeepoMaster = null;
  activeMeepoCompressor = null;
  activeMeepoSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.012);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

function createMeepoBus(level: number, gainScalar: number): {
  context: AudioContext;
  master: GainNode;
  compressor: DynamicsCompressorNode;
  sources: AudioScheduledSourceNode[];
} | null {
  const context = getContext();
  if (!context) return null;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 10;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.14;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = gainScalar * level;
  master.connect(compressor);
  const sources: AudioScheduledSourceNode[] = [];
  activeMeepoMaster = master;
  activeMeepoCompressor = compressor;
  activeMeepoSources = sources;
  return { context, master, compressor, sources };
}

/** 2-3 soft quick footsteps while the real pig runs to the target standoff. */
export function playMeepoApproachSteps(approachMs: number, volumePercent: number): void {
  stopMeepoSound();
  if (!Number.isFinite(approachMs) || approachMs <= 0) return;
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const bus = createMeepoBus(level, 0.22);
  if (!bus) return;
  const { context, master, compressor, sources } = bus;
  const now = context.currentTime + 0.01;
  const stepCount = approachMs >= 250 ? 3 : 2;
  const stepSpacing = Math.max(0.075, (approachMs / 1000) / (stepCount + 0.4));
  for (let i = 0; i < stepCount; i += 1) {
    const at = now + i * stepSpacing;
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 + (i % 2) * 35, at);
    osc.frequency.exponentialRampToValueAtTime(110, at + 0.045);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.28, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
    osc.connect(env);
    env.connect(master);
    sources.push(osc);
    osc.start(at);
    osc.stop(at + 0.065);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }
  activeMeepoTimer = window.setTimeout(
    () => {
      activeMeepoTimer = null;
      if (activeMeepoMaster === master) {
        activeMeepoMaster = null;
        activeMeepoCompressor = null;
        activeMeepoSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil(approachMs + 160),
  );
}

/**
 * Synchronized WebAudio SFX for the "群殴（米波）" gang fight phase.
 * Strictly follows `schedule`: emerge pops -> net whooshes + 1 land slap ->
 * 4-pitch cycling short bonks (<= 80ms each) -> tighten swoosh + deflate pop.
 */
export function playMeepoSound(schedule: MeepoSchedule, volumePercent: number): void {
  stopMeepoSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const bus = createMeepoBus(level, 0.24);
  if (!bus) return;
  const { context, master, compressor, sources } = bus;
  const now = context.currentTime + 0.012;

  const cleanupLater = (nodes: AudioNode[]): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, 35);
  };

  const popAt = (at: number, f0: number, f1: number, dur: number, peak: number): void => {
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, at);
    osc.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(peak, at + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(env);
    env.connect(master);
    sources.push(osc);
    osc.start(at);
    osc.stop(at + dur + 0.015);
    osc.onended = () => cleanupLater([osc, env]);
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
    const src = context.createBufferSource();
    src.buffer = noiseBuf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.1;
    bp.frequency.setValueAtTime(f0, at);
    bp.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const env = context.createGain();
    env.gain.setValueAtTime(peak, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp);
    bp.connect(env);
    env.connect(master);
    sources.push(src);
    src.start(at);
    src.stop(at + dur + 0.02);
    src.onended = () => cleanupLater([src, bp, env]);
  };

  // 1. Clone emerge "噗" pops (capped gently).
  for (let i = 0; i < schedule.cloneCount; i += 1) {
    const at = now + (schedule.moundMs + i * schedule.emergeStaggerMs) / 1000;
    popAt(at, 190 + i * 28, 360 + i * 32, 0.068, 0.2);
  }

  // 2. Rope net throws ("嗖") + 1 soft landing slap ("啪").
  for (let i = 0; i < schedule.cloneCount; i += 1) {
    const at = now + (schedule.netStartMs + i * schedule.netStaggerMs) / 1000;
    whooshAt(at, 1400, 3200, 0.075, 0.14);
  }
  const firstLandAt = now + (schedule.netStartMs + schedule.netFlightMs) / 1000;
  popAt(firstLandAt, 260, 120, 0.052, 0.2);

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
    popAt(impactAt, f0, f1, 0.062, 0.18);
  }

  // 4. Cleanup: net tighten "唰" + sandbag deflate "噗".
  const endAt = now + schedule.finishAtMs / 1000;
  whooshAt(endAt, 2600, 720, 0.11, 0.17);
  popAt(endAt + 0.08, 220, 88, 0.078, 0.22);

  activeMeepoTimer = window.setTimeout(
    () => {
      activeMeepoTimer = null;
      if (activeMeepoMaster === master) {
        activeMeepoMaster = null;
        activeMeepoCompressor = null;
        activeMeepoSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil(schedule.totalMs + 280),
  );
}

/** Silences a running capture-net cast immediately (new cast, mute, sfx off, hide, cancel). */
export function stopNetSound(): void {
  if (activeNetTimer !== null) {
    window.clearTimeout(activeNetTimer);
    activeNetTimer = null;
  }
  const master = activeNetMaster;
  const compressor = activeNetCompressor;
  const sources = activeNetSources;
  activeNetMaster = null;
  activeNetCompressor = null;
  activeNetSources = [];
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  if (master && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.012);
    } catch {
      // Gain already torn down.
    }
    window.setTimeout(() => {
      try {
        master.disconnect();
        compressor?.disconnect();
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

/**
 * Synthesized capture-net SFX (soft-limited, low distortion):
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

  // Soft limiter prevents clipping on the snap transient.
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 14;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.14;
  compressor.connect(context.destination);

  const master = context.createGain();
  master.gain.value = 0.42 * level;
  master.connect(compressor);
  activeNetMaster = master;
  activeNetCompressor = compressor;

  const sources: AudioScheduledSourceNode[] = [];
  activeNetSources = sources;
  const track = <T extends AudioScheduledSourceNode>(source: T): T => {
    sources.push(source);
    return source;
  };
  const cleanupLater = (nodes: AudioNode[], afterMs = 30): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(30, Math.round(afterMs)));
  };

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
    const src = track(context.createBufferSource());
    src.buffer = buf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(2050, now + len * 0.6);
    bp.frequency.exponentialRampToValueAtTime(840, now + len);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.46, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + len);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + len + 0.02);
    src.onended = () => cleanupLater([src, bp, gain]);
  }

  // 2. Landing snap & soft thud ("啪/咚").
  const hitAt = now + flightSec;
  {
    const thud = track(context.createOscillator());
    thud.type = 'sine';
    thud.frequency.setValueAtTime(168, hitAt);
    thud.frequency.exponentialRampToValueAtTime(54, hitAt + 0.16);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, hitAt);
    env.gain.exponentialRampToValueAtTime(0.56, hitAt + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, hitAt + 0.2);
    thud.connect(env);
    env.connect(master);
    thud.start(hitAt);
    thud.stop(hitAt + 0.22);
    thud.onended = () => cleanupLater([thud, env]);
  }
  {
    const snapLen = 0.085;
    const sampleCount = Math.max(1, Math.floor(context.sampleRate * snapLen));
    const buf = context.createBuffer(1, sampleCount, context.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      const t = i / context.sampleRate;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 48);
    }
    const src = track(context.createBufferSource());
    src.buffer = buf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(1750, hitAt);
    bp.frequency.exponentialRampToValueAtTime(720, hitAt + snapLen);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, hitAt);
    gain.gain.exponentialRampToValueAtTime(0.62, hitAt + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, hitAt + snapLen);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(master);
    src.start(hitAt);
    src.stop(hitAt + snapLen + 0.02);
    src.onended = () => cleanupLater([src, bp, gain]);
  }
  // Tiny brass/lead sinker clinks settling onto the ground.
  for (const [offset, freq, amp] of [
    [0.022, 1980, 0.11],
    [0.056, 2420, 0.07],
  ] as const) {
    const at = hitAt + offset;
    const osc = track(context.createOscillator());
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.94, at + 0.07);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(amp, at + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.075);
    osc.connect(env);
    env.connect(master);
    osc.start(at);
    osc.stop(at + 0.09);
    osc.onended = () => cleanupLater([osc, env]);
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
    const src = track(context.createBufferSource());
    src.buffer = buf;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.85;
    bp.frequency.setValueAtTime(2200, zipAt);
    bp.frequency.exponentialRampToValueAtTime(560, zipAt + retractLen);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, zipAt);
    gain.gain.exponentialRampToValueAtTime(0.38, zipAt + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, zipAt + retractLen);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(master);
    src.start(zipAt);
    src.stop(zipAt + retractLen + 0.02);
    src.onended = () => cleanupLater([src, bp, gain]);
  }

  activeNetTimer = window.setTimeout(
    () => {
      activeNetTimer = null;
      if (activeNetMaster === master) {
        activeNetMaster = null;
        activeNetCompressor = null;
        activeNetSources = [];
        try {
          master.disconnect();
          compressor.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((total + 0.35) * 1000),
  );
}
