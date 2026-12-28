/**
 * Synthesized cartoon pig-squeal stream for the 猪叫 long-press mode.
 * No audio assets: a series of short nasal saw-tooth "oinks" (3–4 per second)
 * pitched at a band-pass formant, scheduled to finish with the visual wave stream.
 */

import { volumeToGain } from '../shared/bubble';

let ctx: AudioContext | null = null;
let activeMaster: GainNode | null = null;
let activeSources: OscillatorNode[] = [];
let stopTimer: number | null = null;

function getContext(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function releaseNodes(): void {
  if (stopTimer !== null) {
    window.clearTimeout(stopTimer);
    stopTimer = null;
  }
  const master = activeMaster;
  activeMaster = null;
  const sources = activeSources;
  activeSources = [];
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
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
}

/** Silences any running squeal immediately (mute toggle, config change, dispose). */
export function stopSqueal(): void {
  releaseNodes();
}

/**
 * Play a continuous pig squeal stream lasting `durationMs`.
 * `volumePercent` is the 0..100 settings volume (caller applies sfxEnabled/voiceMuted);
 * it shares the voice clips' `volumeToGain` curve. 0 is a no-op.
 */
export function playSqueal(durationMs: number, volumePercent: number): void {
  releaseNodes();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const duration = Math.min(3.4, Math.max(0.3, durationMs / 1000));
  const now = context.currentTime + 0.01;
  const master = context.createGain();
  const peak = 0.22 * level;
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.05);
  master.gain.setValueAtTime(
    Math.max(0.0002, peak),
    now + Math.max(0.08, duration - 0.16),
  );
  master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  master.connect(context.destination);
  activeMaster = master;

  // ~3.5–3.8 squeals per second so the audible rhythm matches the overlay's wave cadence.
  const count = Math.max(2, Math.round(duration * 3.6));
  const period = duration / count;
  for (let i = 0; i < count; i += 1) {
    const at = now + i * period;
    const len = Math.min(period * 0.94, 0.25);
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    const base = 360 + rand(-40, 50);
    const peakFrequency = 880 + rand(-90, 260);
    const tail = 320 + rand(-30, 40);
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(120, peakFrequency), at + len * 0.3);
    osc.frequency.exponentialRampToValueAtTime(Math.max(90, tail), at + len);

    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 5.2;
    band.frequency.setValueAtTime(1250 + rand(-150, 300), at);
    band.frequency.exponentialRampToValueAtTime(1750 + rand(-200, 350), at + len * 0.55);

    const shape = context.createBiquadFilter();
    shape.type = 'lowpass';
    shape.frequency.value = 3400;

    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.85, at + 0.024);
    env.gain.exponentialRampToValueAtTime(0.5, at + len * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);

    osc.connect(band).connect(env).connect(shape).connect(master);
    osc.start(at);
    osc.stop(at + len + 0.03);
    activeSources.push(osc);
    osc.addEventListener('ended', () => {
      const index = activeSources.indexOf(osc);
      if (index >= 0) activeSources.splice(index, 1);
      try {
        osc.disconnect();
        band.disconnect();
        env.disconnect();
        shape.disconnect();
      } catch {
        // Already disconnected.
      }
    });
  }
  stopTimer = window.setTimeout(() => {
    stopTimer = null;
    releaseNodes();
  }, Math.ceil(duration * 1000) + 120);
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
