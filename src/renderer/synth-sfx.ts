/**
 * Lightweight synthesized SFX (no audio assets): level-up chime and fire-breath noise.
 * Shares the settings volume curve with voice clips / squeal via `volumeToGain`.
 */

import { volumeToGain } from '../shared/bubble';

let ctx: AudioContext | null = null;
let activeFireSource: AudioBufferSourceNode | null = null;
let activeFireGain: GainNode | null = null;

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
