/**
 * 猪圈动态战斗音乐合成引擎（零外部音频资产，纯 WebAudio 实时编曲）：
 * - 4 套差异化 64 步（4 小节 × 16 分音符）循环战斗主题，严格贴合四个场地氛围：
 *   1) backyard（后院练习场）：126 BPM · D 多利亚热血游侠切磋节拍
 *   2) shrine  （苍蓝竹林神社 · 五条猪）：136 BPM · E 阴旋和风电音（三味线拨弦 + 尺八风笛）
 *   3) tavern  （烈焰食肆街 · 厨神猪）：132 BPM · A 烈焰祭典太鼓 + 铜管感切分
 *   4) glade   （星月魔法林 · 猪咪）：142 BPM · F# 奇幻星辉钢片琴 + 疾速舞步
 * - 支持 Boss 二阶段认真态（intensity = 2）：实时提速 +6 BPM、开启 16 分踩镲与高八度星辉和声层；
 * - 独立走安全总线（低通 5200 Hz 柔化，绝不与清脆打击音效打架，不占用 SFX 复音上限），
 *   带 60ms 前瞻调度器与平滑淡入淡出。
 */

import type { DuelStageId } from '../shared/duel/types';
import {
  acquireSharedAudioActivity,
  getSafetyBus,
  getSharedAudioContext,
  releaseSharedAudioActivity,
} from '../renderer/audio-bus';

export interface DuelBgmTrackSpec {
  id: DuelStageId;
  title: string;
  bpm: number;
  leadWave: OscillatorType;
  arpWave: OscillatorType;
  leadCutoff: number;
  /** 64 步（4 小节 × 16 步）主旋律 MIDI 音高，0 表示休止。 */
  lead: readonly number[];
  /** 64 步低音 MIDI 音高，0 表示休止。 */
  bass: readonly number[];
  /** 64 步分解和弦 / 伴奏拨弦 MIDI 音高，0 表示休止。 */
  arp: readonly number[];
  /** 4 个小节（每小节首拍）的温暖和弦铺底 MIDI 数组。 */
  pads: readonly (readonly number[])[];
  /** 16 步单小节底鼓形态（1=强，0.6=弱，0=无）。 */
  kick: readonly number[];
  /** 16 步单小节军鼓 / 太鼓形态。 */
  snare: readonly number[];
  /** 16 步单小节基础踩镲形态。 */
  hat: readonly number[];
}

const BGM_ENABLED_KEY = 'qunyou-duel-bgm-enabled';
const BGM_VOL_KEY = 'qunyou-duel-bgm-vol';

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 4 套手写乐句主题（每套均为完整 64 步 4 小节循环，起承转合清晰且久听不刺耳）。 */
export const DUEL_BGM_TRACKS: Record<DuelStageId, DuelBgmTrackSpec> = {
  // 1. 后院练习场：D Dorian (D F G A C D) — 轻快明朗、有切磋节奏感的游侠主旋律
  backyard: {
    id: 'backyard',
    title: '后院切磋 · 跃动木笛',
    bpm: 126,
    leadWave: 'triangle',
    arpWave: 'triangle',
    leadCutoff: 3400,
    lead: [
      // Bar 1 (Dm7)
      62, 0, 65, 0, 69, 0, 67, 65, 62, 0, 60, 0, 62, 0, 0, 0,
      // Bar 2 (C -> G)
      67, 0, 69, 0, 72, 0, 74, 0, 72, 0, 69, 67, 69, 0, 0, 0,
      // Bar 3 (Bb -> C)
      74, 0, 72, 0, 69, 0, 65, 67, 69, 0, 72, 0, 67, 0, 0, 0,
      // Bar 4 (A7 -> Dm)
      65, 0, 67, 69, 65, 0, 62, 0, 60, 0, 62, 0, 64, 0, 0, 0,
    ],
    bass: [
      38, 0, 0, 38, 0, 0, 45, 0, 38, 0, 45, 0, 38, 0, 41, 0,
      36, 0, 0, 36, 0, 0, 43, 0, 43, 0, 38, 0, 43, 0, 45, 0,
      34, 0, 0, 34, 0, 0, 41, 0, 36, 0, 43, 0, 36, 0, 40, 0,
      33, 0, 0, 33, 0, 0, 40, 0, 38, 0, 36, 0, 38, 0, 40, 0,
    ],
    arp: [
      50, 57, 62, 57, 50, 57, 62, 57, 50, 57, 60, 57, 50, 57, 62, 57,
      48, 55, 60, 55, 48, 55, 60, 55, 43, 50, 55, 50, 43, 50, 55, 57,
      46, 53, 58, 53, 46, 53, 58, 53, 48, 55, 60, 55, 48, 55, 60, 55,
      45, 52, 57, 52, 45, 52, 55, 52, 50, 57, 62, 57, 50, 57, 60, 57,
    ],
    pads: [
      [50, 57, 62],
      [48, 55, 60],
      [46, 53, 58],
      [45, 52, 57],
    ],
    kick: [1, 0, 0, 0, 0, 0, 0.7, 0, 1, 0, 0.55, 0, 0, 0, 0.6, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.45],
    hat: [0.5, 0, 0.35, 0, 0.6, 0, 0.35, 0, 0.5, 0, 0.35, 0, 0.6, 0, 0.4, 0.25],
  },

  // 2. 苍蓝竹林神社（五条猪）：E Hirajoshi / Minor (E F# G B C E) — 冷冽疾走和风电音
  shrine: {
    id: 'shrine',
    title: '苍蓝竹林 · 无下限疾走',
    bpm: 136,
    leadWave: 'sawtooth',
    arpWave: 'triangle',
    leadCutoff: 2700,
    lead: [
      // Bar 1 (Em)
      64, 0, 71, 0, 72, 0, 71, 67, 64, 0, 66, 0, 67, 0, 0, 0,
      // Bar 2 (C -> Bm)
      72, 0, 71, 0, 67, 0, 66, 0, 64, 0, 67, 71, 76, 0, 0, 0,
      // Bar 3 (Am -> C)
      76, 0, 74, 72, 71, 0, 67, 0, 72, 0, 71, 67, 66, 0, 0, 0,
      // Bar 4 (B7 -> Em)
      67, 0, 66, 0, 64, 0, 63, 0, 64, 0, 67, 0, 71, 0, 0, 0,
    ],
    bass: [
      40, 0, 40, 0, 47, 0, 40, 0, 40, 0, 43, 0, 40, 0, 42, 0,
      36, 0, 36, 0, 43, 0, 36, 0, 35, 0, 35, 0, 42, 0, 35, 0,
      33, 0, 33, 0, 40, 0, 33, 0, 36, 0, 36, 0, 43, 0, 36, 0,
      35, 0, 35, 0, 42, 0, 39, 0, 40, 0, 43, 0, 47, 0, 40, 0,
    ],
    arp: [
      52, 59, 64, 67, 52, 59, 64, 59, 52, 59, 64, 66, 52, 59, 64, 59,
      48, 55, 60, 64, 48, 55, 60, 55, 47, 54, 59, 62, 47, 54, 59, 54,
      45, 52, 57, 60, 45, 52, 57, 52, 48, 55, 60, 64, 48, 55, 60, 55,
      47, 54, 59, 63, 47, 54, 59, 54, 52, 59, 64, 67, 52, 59, 64, 59,
    ],
    pads: [
      [52, 59, 64],
      [48, 55, 60],
      [45, 52, 57],
      [47, 54, 59],
    ],
    kick: [1, 0, 0, 0.5, 0, 0, 1, 0, 0, 0.5, 1, 0, 0, 0, 0.7, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0.35, 0, 0, 0, 0, 1, 0, 0.35, 0],
    hat: [0.55, 0.25, 0.45, 0, 0.65, 0.25, 0.45, 0, 0.55, 0.25, 0.45, 0, 0.65, 0.25, 0.5, 0.35],
  },

  // 3. 烈焰食肆街（厨神猪）：A Minor / Phrygian flavor — 热烈颠勺太鼓 + 铜管感切分
  tavern: {
    id: 'tavern',
    title: '烈焰食肆 · 旺火颠勺祭',
    bpm: 132,
    leadWave: 'sawtooth',
    arpWave: 'square',
    leadCutoff: 2400,
    lead: [
      // Bar 1 (Am)
      69, 0, 69, 72, 74, 0, 72, 0, 69, 0, 67, 0, 69, 0, 0, 0,
      // Bar 2 (F -> G)
      72, 0, 74, 0, 76, 0, 74, 72, 74, 0, 72, 0, 71, 0, 0, 0,
      // Bar 3 (Dm -> E)
      74, 0, 76, 77, 76, 0, 74, 0, 72, 0, 71, 0, 69, 0, 0, 0,
      // Bar 4 (F -> E7)
      70, 0, 69, 0, 67, 0, 64, 0, 67, 0, 69, 0, 72, 0, 0, 0,
    ],
    bass: [
      45, 0, 0, 45, 48, 0, 45, 0, 45, 0, 43, 0, 45, 0, 48, 0,
      41, 0, 0, 41, 45, 0, 41, 0, 43, 0, 43, 0, 47, 0, 43, 0,
      38, 0, 0, 38, 41, 0, 38, 0, 40, 0, 40, 0, 44, 0, 40, 0,
      41, 0, 41, 0, 40, 0, 40, 0, 40, 0, 43, 0, 45, 0, 40, 0,
    ],
    arp: [
      57, 60, 64, 60, 57, 60, 64, 60, 57, 60, 64, 60, 57, 60, 64, 60,
      53, 57, 60, 57, 53, 57, 60, 57, 55, 59, 62, 59, 55, 59, 62, 59,
      50, 53, 57, 53, 50, 53, 57, 53, 52, 56, 59, 56, 52, 56, 59, 56,
      53, 58, 60, 58, 52, 56, 59, 56, 52, 56, 59, 62, 52, 56, 59, 56,
    ],
    pads: [
      [57, 60, 64],
      [53, 57, 60],
      [50, 53, 57],
      [52, 56, 59],
    ],
    kick: [1, 0, 0.55, 0, 0, 0, 1, 0, 1, 0, 0, 0.6, 0, 0.5, 0.8, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0.45, 0, 1, 0, 0, 0.6],
    hat: [0.6, 0, 0.4, 0.3, 0.6, 0, 0.4, 0, 0.6, 0, 0.4, 0.3, 0.6, 0, 0.5, 0.4],
  },

  // 4. 星月魔法林（猪咪）：F# Minor — 晶莹高速魔法钢片琴 + 灵动猫步跳跃节拍
  glade: {
    id: 'glade',
    title: '星月魔法林 · 幻影猫步',
    bpm: 142,
    leadWave: 'triangle',
    arpWave: 'sine',
    leadCutoff: 4200,
    lead: [
      // Bar 1 (F#m)
      73, 0, 76, 0, 78, 0, 76, 73, 71, 0, 73, 0, 69, 0, 0, 0,
      // Bar 2 (D -> E)
      74, 0, 76, 0, 78, 0, 81, 0, 80, 0, 78, 76, 76, 0, 0, 0,
      // Bar 3 (Bm -> C#m)
      78, 0, 76, 74, 73, 0, 71, 0, 73, 0, 76, 0, 73, 0, 0, 0,
      // Bar 4 (D -> C#7)
      71, 0, 73, 74, 73, 0, 71, 68, 69, 0, 71, 0, 73, 0, 0, 0,
    ],
    bass: [
      42, 0, 49, 0, 42, 0, 49, 0, 42, 0, 45, 0, 49, 0, 42, 0,
      38, 0, 45, 0, 38, 0, 45, 0, 40, 0, 47, 0, 40, 0, 47, 0,
      35, 0, 42, 0, 35, 0, 42, 0, 37, 0, 44, 0, 37, 0, 44, 0,
      38, 0, 45, 0, 37, 0, 44, 0, 37, 0, 41, 0, 42, 0, 44, 0,
    ],
    arp: [
      61, 66, 69, 73, 66, 69, 73, 69, 61, 66, 69, 73, 66, 69, 73, 69,
      62, 66, 69, 74, 66, 69, 74, 69, 64, 68, 71, 76, 68, 71, 76, 71,
      59, 62, 66, 71, 62, 66, 71, 66, 61, 64, 68, 73, 64, 68, 73, 68,
      62, 66, 69, 74, 61, 65, 68, 73, 61, 65, 68, 73, 66, 69, 73, 69,
    ],
    pads: [
      [54, 57, 61],
      [50, 54, 57],
      [47, 50, 54],
      [49, 53, 56],
    ],
    kick: [1, 0, 0, 0, 0.7, 0, 0, 0.45, 1, 0, 0, 0, 0.7, 0, 0.5, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.4],
    hat: [0.5, 0.25, 0.5, 0.25, 0.65, 0.25, 0.5, 0.25, 0.5, 0.25, 0.5, 0.25, 0.65, 0.25, 0.5, 0.35],
  },
};

export interface DuelBgmState {
  playing: boolean;
  enabled: boolean;
  volume: number;
  stage: DuelStageId;
  intensity: 1 | 2;
  trackTitle: string;
}

export interface DuelBgmController {
  start(stage: DuelStageId, intensity?: 1 | 2): void;
  setStage(stage: DuelStageId): void;
  setIntensity(intensity: 1 | 2): void;
  duck(factor: number, durationMs?: number): void;
  stop(fadeSec?: number): void;
  setEnabled(enabled: boolean): void;
  setVolume(vol: number): void;
  getState(): DuelBgmState;
  dispose(): void;
}

function loadSavedEnabled(): boolean {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(BGM_ENABLED_KEY) : null;
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

function loadSavedVolume(): number {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(BGM_VOL_KEY) : null;
    if (raw !== null) {
      const n = Number(raw);
      if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round(n)));
    }
  } catch {
    // ignore
  }
  return 48;
}

const bgmNoiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function getBgmNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = bgmNoiseCache.get(ctx);
  if (existing) return existing;
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.2));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  bgmNoiseCache.set(ctx, buf);
  return buf;
}

export function createDuelBgmController(): DuelBgmController {
  let enabled = loadSavedEnabled();
  let volume = loadSavedVolume();
  let stage: DuelStageId = 'backyard';
  let intensity: 1 | 2 = 1;
  let wantPlaying = false;
  let running = false;
  let activityHeld = false;

  let masterGain: GainNode | null = null;
  let toneFilter: BiquadFilterNode | null = null;
  let boundCtx: AudioContext | null = null;
  let schedulerTimer: number | null = null;
  let duckTimer: number | null = null;
  let duckFactor = 1;
  let nextStepTime = 0;
  let stepIndex = 0;

  const targetGainValue = (): number => {
    if (!enabled || volume <= 0) return 0.0001;
    // 二次音量曲线，48% 位于耐听舒适的战斗背景响度（绝不盖过技能打击音）
    const norm = Math.max(0, Math.min(1, volume / 100));
    return Math.max(0.0001, norm * norm * 0.36 * duckFactor);
  };

  const ensureGraph = (ctx: AudioContext): boolean => {
    if (boundCtx === ctx && masterGain && toneFilter) return true;
    const bus = getSafetyBus(ctx);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5200, ctx.currentTime);
    lp.Q.setValueAtTime(0.7, ctx.currentTime);
    gain.connect(lp);
    lp.connect(bus.input);
    masterGain = gain;
    toneFilter = lp;
    boundCtx = ctx;
    return true;
  };

  const syncMasterGain = (rampSec = 0.16): void => {
    if (!boundCtx || !masterGain) return;
    const now = boundCtx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(running ? targetGainValue() : 0.0001, now + Math.max(0.02, rampSec));
    } catch {
      // ignore closed audio context
    }
  };

  /* ---------------- 单步音色合成（每节点独立自止自释放，零泄漏） ---------------- */

  const scheduleKick = (ctx: AudioContext, dest: AudioNode, t: number, vel: number): void => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(142, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.62 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.17);
  };

  const scheduleSnare = (ctx: AudioContext, dest: AudioNode, t: number, vel: number): void => {
    const noise = ctx.createBufferSource();
    noise.buffer = getBgmNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, t);
    bp.Q.setValueAtTime(1.0, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.28 * vel, t + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.11);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    noise.start(t);
    noise.stop(t + 0.13);

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(205, t);
    body.frequency.exponentialRampToValueAtTime(118, t + 0.07);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.22 * vel, t + 0.004);
    bg.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
    body.connect(bg);
    bg.connect(dest);
    body.start(t);
    body.stop(t + 0.1);
  };

  const scheduleHat = (ctx: AudioContext, dest: AudioNode, t: number, vel: number): void => {
    const noise = ctx.createBufferSource();
    noise.buffer = getBgmNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.12 * vel, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);
    noise.connect(hp);
    hp.connect(g);
    g.connect(dest);
    noise.start(t);
    noise.stop(t + 0.055);
  };

  const scheduleBass = (ctx: AudioContext, dest: AudioNode, t: number, midi: number, dur: number): void => {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(midi), t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(540, t);
    lp.frequency.exponentialRampToValueAtTime(240, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  const scheduleArp = (
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    midi: number,
    wave: OscillatorType,
    dur: number,
  ): void => {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToHz(midi), t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(wave === 'square' ? 1600 : 2800, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(wave === 'square' ? 0.08 : 0.13, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  const scheduleLead = (
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    midi: number,
    wave: OscillatorType,
    cutoff: number,
    dur: number,
    shimmerOctave: boolean,
  ): void => {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToHz(midi), t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff, t);
    lp.Q.setValueAtTime(1.1, t);
    const peak = wave === 'sawtooth' ? 0.16 : 0.24;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.setValueAtTime(peak * 0.78, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.03);

    if (shimmerOctave) {
      const hi = ctx.createOscillator();
      const hg = ctx.createGain();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(midiToHz(midi + 12), t);
      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.linearRampToValueAtTime(0.065, t + 0.01);
      hg.gain.exponentialRampToValueAtTime(0.0008, t + dur * 0.85);
      hi.connect(hg);
      hg.connect(dest);
      hi.start(t);
      hi.stop(t + dur + 0.02);
    }
  };

  const schedulePad = (ctx: AudioContext, dest: AudioNode, t: number, notes: readonly number[], dur: number): void => {
    for (const midi of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToHz(midi), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.048, t + 0.16);
      g.gain.setValueAtTime(0.042, t + Math.max(0.2, dur - 0.18));
      g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  };

  const stepDurationSec = (track: DuelBgmTrackSpec): number => {
    const bpm = track.bpm + (intensity === 2 ? 6 : 0);
    return 60 / bpm / 4; // 16 分音符步长
  };

  const scheduleStep = (ctx: AudioContext, dest: AudioNode, idx: number, t: number): void => {
    const track = DUEL_BGM_TRACKS[stage];
    const stepDur = stepDurationSec(track);
    const barStep = idx % 16;
    const barIdx = Math.floor(idx / 16) % 4;

    // 1. 节拍组
    const kickVel = track.kick[barStep] ?? 0;
    if (kickVel > 0) scheduleKick(ctx, dest, t, kickVel);
    const snareVel = track.snare[barStep] ?? 0;
    if (snareVel > 0) scheduleSnare(ctx, dest, t, snareVel);
    const baseHat = track.hat[barStep] ?? 0;
    const hatVel = intensity === 2 ? Math.max(baseHat, barStep % 2 === 1 ? 0.34 : 0.45) : baseHat;
    if (hatVel > 0) scheduleHat(ctx, dest, t, hatVel);

    // 2. 低音线
    const bassMidi = track.bass[idx] ?? 0;
    if (bassMidi > 0) {
      scheduleBass(ctx, dest, t, bassMidi, stepDur * (intensity === 2 ? 1.55 : 1.75));
    }

    // 3. 分解和弦伴奏（二阶段更紧凑高亮）
    const arpMidi = track.arp[idx] ?? 0;
    if (arpMidi > 0 && (intensity === 2 || idx % 2 === 0)) {
      scheduleArp(ctx, dest, t, arpMidi, track.arpWave, stepDur * 1.15);
    }

    // 4. 主旋律（向后看连休止步数决定音符延音长度）
    const leadMidi = track.lead[idx] ?? 0;
    if (leadMidi > 0) {
      let holdSteps = 1;
      for (let k = 1; k <= 3; k += 1) {
        if ((track.lead[(idx + k) % 64] ?? 0) === 0) holdSteps += 1;
        else break;
      }
      scheduleLead(
        ctx,
        dest,
        t,
        leadMidi,
        track.leadWave,
        track.leadCutoff + (intensity === 2 ? 500 : 0),
        stepDur * Math.min(3.4, holdSteps * 0.92),
        intensity === 2,
      );
    }

    // 5. 每小节首拍铺入柔和和弦垫音
    if (barStep === 0) {
      const chord = track.pads[barIdx];
      if (chord) schedulePad(ctx, dest, t, chord, stepDur * 15.5);
    }
  };

  const pumpScheduler = (): void => {
    if (!running || !boundCtx || !masterGain) return;
    if (boundCtx.state !== 'running') return;
    const lookAheadSec = 0.14;
    const track = DUEL_BGM_TRACKS[stage];
    const stepDur = stepDurationSec(track);
    if (nextStepTime < boundCtx.currentTime - 0.1) {
      nextStepTime = boundCtx.currentTime + 0.03;
    }
    while (nextStepTime < boundCtx.currentTime + lookAheadSec) {
      scheduleStep(boundCtx, masterGain, stepIndex, nextStepTime);
      nextStepTime += stepDur;
      stepIndex = (stepIndex + 1) % 64;
    }
  };

  const startLoopNow = (): void => {
    if (!enabled || !wantPlaying) return;
    const ctx = getSharedAudioContext(true);
    if (!ctx) return;
    ensureGraph(ctx);
    if (!running) {
      running = true;
      if (!activityHeld) {
        acquireSharedAudioActivity();
        activityHeld = true;
      }
      nextStepTime = ctx.currentTime + 0.04;
      stepIndex = 0;
      if (schedulerTimer !== null) window.clearInterval(schedulerTimer);
      schedulerTimer = window.setInterval(pumpScheduler, 50);
    }
    syncMasterGain(0.24);
    pumpScheduler();
  };

  const stopLoopNow = (fadeSec = 0.24): void => {
    if (schedulerTimer !== null) {
      window.clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    if (duckTimer !== null) {
      window.clearTimeout(duckTimer);
      duckTimer = null;
    }
    duckFactor = 1;
    running = false;
    syncMasterGain(fadeSec);
    if (activityHeld) {
      releaseSharedAudioActivity();
      activityHeld = false;
    }
  };

  const onUserGesture = (): void => {
    if (wantPlaying && enabled && boundCtx && boundCtx.state === 'suspended') {
      void boundCtx.resume().then(() => {
        if (wantPlaying && enabled) startLoopNow();
      });
    } else if (wantPlaying && enabled && !running) {
      startLoopNow();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onUserGesture, { passive: true });
    window.addEventListener('keydown', onUserGesture, { passive: true });
  }

  return {
    start(nextStage: DuelStageId, nextIntensity: 1 | 2 = 1) {
      const stageChanged = stage !== nextStage;
      stage = nextStage;
      intensity = nextIntensity;
      wantPlaying = true;
      duckFactor = 1;
      if (stageChanged && running) {
        stepIndex = 0;
      }
      if (enabled) startLoopNow();
    },
    setStage(nextStage: DuelStageId) {
      if (stage === nextStage) return;
      stage = nextStage;
      stepIndex = 0;
    },
    setIntensity(nextIntensity: 1 | 2) {
      intensity = nextIntensity;
    },
    duck(factor: number, durationMs = 1400) {
      duckFactor = Math.max(0.1, Math.min(1, factor));
      syncMasterGain(0.12);
      if (duckTimer !== null) window.clearTimeout(duckTimer);
      duckTimer = window.setTimeout(() => {
        duckTimer = null;
        duckFactor = 1;
        syncMasterGain(0.4);
      }, Math.max(200, durationMs));
    },
    stop(fadeSec = 0.24) {
      wantPlaying = false;
      stopLoopNow(fadeSec);
    },
    setEnabled(nextEnabled: boolean) {
      enabled = Boolean(nextEnabled);
      try {
        localStorage.setItem(BGM_ENABLED_KEY, enabled ? '1' : '0');
      } catch {
        // ignore
      }
      if (!enabled) {
        stopLoopNow(0.18);
      } else if (wantPlaying) {
        startLoopNow();
      }
    },
    setVolume(vol: number) {
      volume = Math.max(0, Math.min(100, Math.round(vol)));
      try {
        localStorage.setItem(BGM_VOL_KEY, String(volume));
      } catch {
        // ignore
      }
      syncMasterGain(0.08);
    },
    getState(): DuelBgmState {
      return {
        playing: running && enabled,
        enabled,
        volume,
        stage,
        intensity,
        trackTitle: DUEL_BGM_TRACKS[stage].title,
      };
    },
    dispose() {
      wantPlaying = false;
      stopLoopNow(0.05);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', onUserGesture);
        window.removeEventListener('keydown', onUserGesture);
      }
    },
  };
}
