/**
 * Lightweight synthesized SFX (no audio assets): level-up chime and fire-breath noise.
 * Shares the settings volume curve with voice clips / squeal via `volumeToGain`.
 */

import { volumeToGain } from '../shared/bubble';
import { railgunCoinMs } from '../shared/sonic';

let ctx: AudioContext | null = null;
let activeFireSource: AudioBufferSourceNode | null = null;
let activeFireGain: GainNode | null = null;
let activeRailgunMaster: GainNode | null = null;
let activeRailgunSources: AudioScheduledSourceNode[] = [];
let activeRailgunTimer: number | null = null;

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
  const sources = activeRailgunSources;
  activeRailgunMaster = null;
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
      } catch {
        // Already disconnected.
      }
    }, 90);
  }
}

/**
 * Synthesized railgun long-press SFX: metallic coin pings + toss whoosh, electric charge hum,
 * then a bass/noise electromagnetic blast aligned with `railgunCoinMs(durationMs)`.
 * Caller applies sfxEnabled/voiceMuted; `volumePercent` is the 0..100 settings volume.
 */
export function playRailgunSound(durationMs: number, volumePercent: number): void {
  releaseRailgunSound();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;
  const total = Math.min(4.6, Math.max(1.0, durationMs / 1000));
  const coinSec = railgunCoinMs(durationMs) / 1000;
  const now = context.currentTime + 0.02;
  const master = context.createGain();
  master.gain.value = 0.36 * level;
  master.connect(context.destination);
  activeRailgunMaster = master;
  const sources: AudioScheduledSourceNode[] = [];
  activeRailgunSources = sources;
  const trackSource = <T extends AudioScheduledSourceNode>(source: T): T => {
    sources.push(source);
    return source;
  };

  const coinPing = (at: number, strength: number): void => {
    for (const [ratio, gainScale, decay] of [
      [1, 0.5, 0.22],
      [1.51, 0.24, 0.16],
      [2.03, 0.14, 0.12],
    ] as const) {
      const osc = trackSource(context.createOscillator());
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2360 * ratio, at);
      const env = context.createGain();
      const peak = Math.max(0.0002, 0.12 * strength * gainScale);
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(peak, at + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      osc.connect(env);
      env.connect(master);
      osc.start(at);
      osc.stop(at + decay + 0.02);
      osc.onended = () => {
        try {
          env.disconnect();
          osc.disconnect();
        } catch {
          // Already disconnected.
        }
      };
    }
  };

  // Metallic pings while the coin leaves the hoof, spins, and gets caught/charged.
  coinPing(now + 0.05, 1);
  coinPing(now + coinSec * 0.38, 0.55);
  coinPing(now + coinSec * 0.72, 0.75);

  // Coin toss air whoosh.
  {
    const length = Math.max(1, Math.floor(context.sampleRate * 0.28));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const t = i / context.sampleRate;
      const env = Math.sin(Math.min(1, t / 0.08) * (Math.PI / 2)) * Math.exp(-t * 9);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const source = trackSource(context.createBufferSource());
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.2);
    const gain = context.createGain();
    gain.gain.value = 0.3;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + 0.3);
    source.onended = () => {
      try {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  // Electric charge-up hum.
  {
    const at = now + Math.max(0, coinSec - 0.42);
    const len = Math.max(0.12, coinSec - Math.max(0, coinSec - 0.42));
    const osc = trackSource(context.createOscillator());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, at);
    osc.frequency.exponentialRampToValueAtTime(460 + 180 * (total > 1.5 ? 1 : 0.5), at + len);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;
    filter.Q.value = 3;
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.085, at + len * 0.75);
    env.gain.setValueAtTime(0.085, at + len * 0.94);
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(filter);
    filter.connect(env);
    env.connect(master);
    osc.start(at);
    osc.stop(at + len + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  const blast = now + coinSec;

  // Electromagnetic blast: sub thump + swept bright noise + electric whine.
  {
    const osc = trackSource(context.createOscillator());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, blast);
    osc.frequency.exponentialRampToValueAtTime(42, blast + 0.3);
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, blast);
    env.gain.exponentialRampToValueAtTime(0.5, blast + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, blast + 0.42);
    osc.connect(env);
    env.connect(master);
    osc.start(blast);
    osc.stop(blast + 0.44);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }
  {
    const len = Math.min(1.4, Math.max(0.35, total - coinSec));
    const length = Math.max(1, Math.floor(context.sampleRate * len));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / context.sampleRate;
      const white = Math.random() * 2 - 1;
      const bright = white - last * 0.55;
      last = white;
      const attack = Math.min(1, t / 0.006);
      const decay = Math.exp(-t * (2.4 + 1.6 / len));
      const shimmer = 0.7 + 0.3 * Math.sin(t * 95);
      data[i] = bright * attack * decay * shimmer;
    }
    const source = trackSource(context.createBufferSource());
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.85;
    filter.frequency.setValueAtTime(3400, blast);
    filter.frequency.exponentialRampToValueAtTime(720, blast + Math.min(0.5, len));
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.5, blast);
    gain.gain.exponentialRampToValueAtTime(0.0001, blast + len);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(blast);
    source.stop(blast + len + 0.02);
    source.onended = () => {
      try {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }
  {
    const osc = trackSource(context.createOscillator());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1800, blast);
    osc.frequency.exponentialRampToValueAtTime(240, blast + 0.24);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 4;
    filter.frequency.value = 1100;
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, blast);
    env.gain.exponentialRampToValueAtTime(0.16, blast + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, blast + 0.28);
    osc.connect(filter);
    filter.connect(env);
    env.connect(master);
    osc.start(blast);
    osc.stop(blast + 0.3);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  activeRailgunTimer = window.setTimeout(
    () => {
      activeRailgunTimer = null;
      if (activeRailgunMaster === master) {
        activeRailgunMaster = null;
        activeRailgunSources = [];
        try {
          master.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
    Math.ceil((total + 0.5) * 1000),
  );
}
