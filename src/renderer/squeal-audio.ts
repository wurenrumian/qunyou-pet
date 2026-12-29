/**
 * Synthesized QoP Sonic Wave + cartoon pig-squeal SFX for the 猪叫 long-press mode.
 * No audio assets: routes through a soft DynamicsCompressorNode (zero clipping) combining
 *   - Act 1 breath-in suction noise,
 *   - Act 2 punchy low-mid Sonic Wave sub-boom & sweeping resonant shock-whoosh,
 *   - layered humorous nasal pig-squeal formant bursts riding the wave cadence.
 */

import { volumeToGain } from '../shared/bubble';

let ctx: AudioContext | null = null;
let activeMaster: GainNode | null = null;
let activeCompressor: DynamicsCompressorNode | null = null;
let activeSources: AudioScheduledSourceNode[] = [];
let stopTimer: number | null = null;

function getContext(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function createNoiseBuffer(context: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(context.sampleRate * durationSec));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    // Slightly pink-tilted white noise for a fuller acoustic roar.
    const white = Math.random() * 2 - 1;
    last = (last + 0.12 * white) / 1.12;
    data[i] = white * 0.68 + last * 0.9;
  }
  return buffer;
}

function releaseNodes(): void {
  if (stopTimer !== null) {
    window.clearTimeout(stopTimer);
    stopTimer = null;
  }
  const master = activeMaster;
  const compressor = activeCompressor;
  activeMaster = null;
  activeCompressor = null;
  const sources = activeSources;
  activeSources = [];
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

/** Silences any running squeal immediately (mute toggle, config change, dispose). */
export function stopSqueal(): void {
  releaseNodes();
}

/**
 * Play a synthesized QoP Sonic Wave + layered pig-squeal stream lasting `durationMs`.
 * `volumePercent` is the 0..100 settings volume (caller applies sfxEnabled/voiceMuted);
 * shares the voice clips' `volumeToGain` curve. 0 is a no-op.
 */
export function playSqueal(durationMs: number, volumePercent: number): void {
  releaseNodes();
  const level = volumeToGain(volumePercent);
  if (level <= 0) return;
  const context = getContext();
  if (!context) return;

  const duration = Math.min(3.6, Math.max(0.35, durationMs / 1000));
  const ignite = Math.min(0.14, Math.max(0.065, duration * 0.1));
  const echoStart = duration * 0.82;
  const now = context.currentTime + 0.012;

  // Soft dynamics compressor keeps sub-boom + shock-whoosh + layered squeals clean & punchy.
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -11;
  compressor.knee.value = 14;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.16;
  compressor.connect(context.destination);

  const master = context.createGain();
  const peak = 0.34 * level;
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.55), now + ignite * 0.85);
  master.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + ignite + 0.03);
  master.gain.setValueAtTime(Math.max(0.0002, peak * 0.92), now + Math.max(ignite + 0.06, echoStart));
  master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  master.connect(compressor);

  activeMaster = master;
  activeCompressor = compressor;

  const track = <T extends AudioScheduledSourceNode>(source: T): T => {
    activeSources.push(source);
    return source;
  };
  const cleanupNodes = (nodes: AudioNode[], afterMs: number): void => {
    window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    }, Math.max(80, Math.round(afterMs)));
  };

  // --- Act 1: Quick breath-in suction whoosh ---
  const inhaleBuf = createNoiseBuffer(context, ignite + 0.04);
  const inhaleSrc = track(context.createBufferSource());
  inhaleSrc.buffer = inhaleBuf;
  const inhaleFilter = context.createBiquadFilter();
  inhaleFilter.type = 'bandpass';
  inhaleFilter.Q.value = 2.6;
  inhaleFilter.frequency.setValueAtTime(340, now);
  inhaleFilter.frequency.exponentialRampToValueAtTime(1650, now + ignite);
  const inhaleEnv = context.createGain();
  inhaleEnv.gain.setValueAtTime(0.0001, now);
  inhaleEnv.gain.exponentialRampToValueAtTime(0.42, now + ignite * 0.82);
  inhaleEnv.gain.exponentialRampToValueAtTime(0.0001, now + ignite + 0.02);
  inhaleSrc.connect(inhaleFilter).connect(inhaleEnv).connect(master);
  inhaleSrc.start(now);
  inhaleSrc.stop(now + ignite + 0.03);
  cleanupNodes([inhaleSrc, inhaleFilter, inhaleEnv], (ignite + 0.1) * 1000);

  // --- Act 2: QoP Sonic Wave sub-boom & low-mid roar ---
  const tBlast = now + ignite;
  const boomLen = Math.min(0.68, Math.max(0.32, duration * 0.5));
  const subOsc = track(context.createOscillator());
  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(132, tBlast);
  subOsc.frequency.exponentialRampToValueAtTime(42, tBlast + boomLen);
  const subEnv = context.createGain();
  subEnv.gain.setValueAtTime(0.0001, tBlast);
  subEnv.gain.exponentialRampToValueAtTime(0.95, tBlast + 0.018);
  subEnv.gain.exponentialRampToValueAtTime(0.28, tBlast + boomLen * 0.45);
  subEnv.gain.exponentialRampToValueAtTime(0.0001, tBlast + boomLen);
  subOsc.connect(subEnv).connect(master);
  subOsc.start(tBlast);
  subOsc.stop(tBlast + boomLen + 0.04);
  cleanupNodes([subOsc, subEnv], (ignite + boomLen + 0.12) * 1000);

  const midOsc = track(context.createOscillator());
  midOsc.type = 'triangle';
  midOsc.frequency.setValueAtTime(220, tBlast);
  midOsc.frequency.exponentialRampToValueAtTime(72, tBlast + boomLen * 0.92);
  const midLp = context.createBiquadFilter();
  midLp.type = 'lowpass';
  midLp.frequency.setValueAtTime(920, tBlast);
  midLp.frequency.exponentialRampToValueAtTime(210, tBlast + boomLen);
  const midEnv = context.createGain();
  midEnv.gain.setValueAtTime(0.0001, tBlast);
  midEnv.gain.exponentialRampToValueAtTime(0.55, tBlast + 0.022);
  midEnv.gain.exponentialRampToValueAtTime(0.0001, tBlast + boomLen * 0.95);
  midOsc.connect(midLp).connect(midEnv).connect(master);
  midOsc.start(tBlast);
  midOsc.stop(tBlast + boomLen + 0.04);
  cleanupNodes([midOsc, midLp, midEnv], (ignite + boomLen + 0.12) * 1000);

  // Sweeping resonant air shock-whoosh across Acts 2 & 3.
  const whooshLen = Math.max(0.25, duration - ignite);
  const whooshSrc = track(context.createBufferSource());
  whooshSrc.buffer = createNoiseBuffer(context, whooshLen + 0.08);
  const whooshBp = context.createBiquadFilter();
  whooshBp.type = 'bandpass';
  whooshBp.Q.value = 1.9;
  whooshBp.frequency.setValueAtTime(380, tBlast);
  whooshBp.frequency.exponentialRampToValueAtTime(2550, tBlast + whooshLen * 0.22);
  whooshBp.frequency.exponentialRampToValueAtTime(1180, tBlast + whooshLen * 0.65);
  whooshBp.frequency.exponentialRampToValueAtTime(460, tBlast + whooshLen);
  const whooshEnv = context.createGain();
  whooshEnv.gain.setValueAtTime(0.0001, tBlast);
  whooshEnv.gain.exponentialRampToValueAtTime(0.62, tBlast + 0.035);
  whooshEnv.gain.setValueAtTime(0.46, now + Math.max(ignite + 0.08, echoStart));
  whooshEnv.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  whooshSrc.connect(whooshBp).connect(whooshEnv).connect(master);
  whooshSrc.start(tBlast);
  whooshSrc.stop(now + duration + 0.05);
  cleanupNodes([whooshSrc, whooshBp, whooshEnv], (duration + 0.12) * 1000);

  // --- Layered cartoon pig-squeal formant bursts riding the wave cadence ---
  const squealWindow = Math.max(0.22, echoStart - ignite + 0.04);
  const count = Math.max(2, Math.round(squealWindow * 3.8));
  const period = squealWindow / count;

  for (let i = 0; i < count; i += 1) {
    const at = tBlast + i * period;
    const len = Math.min(period * 0.92, 0.27);
    const isFirst = i === 0;

    // Primary nasal sawtooth oscillator.
    const osc = track(context.createOscillator());
    osc.type = 'sawtooth';
    const base = (isFirst ? 410 : 350) + rand(-35, 55);
    const peakFreq = (isFirst ? 1060 : 890) + rand(-80, 270);
    const tail = 310 + rand(-25, 45);
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(160, peakFreq), at + len * 0.28);
    osc.frequency.exponentialRampToValueAtTime(Math.max(110, tail), at + len);

    // Harmonic upper layer for crisp comic "REEEE!" brilliance.
    const oscHi = track(context.createOscillator());
    oscHi.type = 'triangle';
    oscHi.frequency.setValueAtTime(base * 1.98, at);
    oscHi.frequency.exponentialRampToValueAtTime(Math.max(320, peakFreq * 2.02), at + len * 0.26);
    oscHi.frequency.exponentialRampToValueAtTime(Math.max(220, tail * 1.95), at + len);
    const hiGain = context.createGain();
    hiGain.gain.value = 0.28;

    // Primary nasal formant filter.
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 5.4;
    band.frequency.setValueAtTime(1200 + rand(-140, 280), at);
    band.frequency.exponentialRampToValueAtTime(1820 + rand(-180, 340), at + len * 0.55);

    // Secondary crisp whistle formant.
    const formant2 = context.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.Q.value = 4.2;
    formant2.frequency.setValueAtTime(2250 + rand(-200, 320), at);
    formant2.frequency.exponentialRampToValueAtTime(2950 + rand(-250, 350), at + len * 0.45);
    const f2Gain = context.createGain();
    f2Gain.gain.value = 0.34;

    const shape = context.createBiquadFilter();
    shape.type = 'lowpass';
    shape.frequency.value = 3900;

    const env = context.createGain();
    const burstPeak = isFirst ? 0.92 : 0.78;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(burstPeak, at + 0.022);
    env.gain.exponentialRampToValueAtTime(burstPeak * 0.54, at + len * 0.58);
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);

    osc.connect(band).connect(env);
    oscHi.connect(hiGain).connect(formant2).connect(f2Gain).connect(env);
    env.connect(shape).connect(master);

    osc.start(at);
    oscHi.start(at);
    osc.stop(at + len + 0.03);
    oscHi.stop(at + len + 0.03);

    osc.addEventListener('ended', () => {
      const idx = activeSources.indexOf(osc);
      if (idx >= 0) activeSources.splice(idx, 1);
      const idxHi = activeSources.indexOf(oscHi);
      if (idxHi >= 0) activeSources.splice(idxHi, 1);
      try {
        osc.disconnect();
        oscHi.disconnect();
        hiGain.disconnect();
        band.disconnect();
        formant2.disconnect();
        f2Gain.disconnect();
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
  }, Math.ceil(duration * 1000) + 140);
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
