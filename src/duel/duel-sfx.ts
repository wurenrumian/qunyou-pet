/**
 * 猪圈切磋音效桥接：
 * - 7 个长按技能直接复用桌面宠物原版 `src/renderer/synth-sfx.ts`；
 * - 轻攻/投技/命中/防御/闪避/KO 走共享安全总线 `audio-bus.ts` 轻量合成。
 */

import { volumeToGain } from '../shared/bubble';
import type { DuelMoveId } from '../shared/duel/types';
import {
  createSynthVoice,
  getSharedAudioContext,
  scheduleAttack,
  type SynthVoice,
} from '../renderer/audio-bus';
import {
  playFireSound,
  playFireworkSound,
  playLaserSound,
  playMeepoApproachSteps,
  playMeepoOpeningNetSound,
  playMeepoSound,
  playNetSound,
  playPurpleCancelSound,
  playPurpleChantStep,
  playPurpleReleaseSound,
  playRailgunSound,
  playRamImpactSound,
  playSandevistanSound,
  playSonicBounceSound,
  playSonicDashSound,
  playSquealSound,
  stopFireSound,
  stopFireworkSound,
  stopLaserSound,
  stopMeepoSound,
  stopNetSound,
  stopPurpleSound,
  stopRailgunSound,
  stopRamImpactSound,
  stopSandevistanSound,
  stopSonicDashSound,
  stopSquealSound,
} from '../renderer/synth-sfx';
import { fireworkShellSchedule } from '../shared/sonic';
import { MEEPO_OPENING_NET_FLIGHT_MS, meepoHitSchedule } from '../shared/meepo';
import { DUEL_MEEPO_CLONES } from '../shared/duel/moves';

export const DUEL_SFX_VOLUME = 68;

let duelChargeVoice: SynthVoice | null = null;

/** 蓄力音：随蓄力时长上升的充能声；蓄力结束/取消时由 stopDuelChargeSfx 短淡出。 */
export function startDuelChargeSfx(durationMs: number): void {
  stopDuelChargeSfx();
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.3;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const dur = Math.max(0.25, durationMs / 1000);
  const voice = createSynthVoice(ctx, {
    tag: 'duel-charge',
    gain: 1,
    maxPerTag: 1,
    autoCleanupMs: Math.round((dur + 0.6) * 1000),
  });
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(150, now);
  osc.frequency.exponentialRampToValueAtTime(640, now + dur);
  const gain = ctx.createGain();
  scheduleAttack(gain.gain, base * 0.8, now, 0.06);
  gain.gain.linearRampToValueAtTime(base, now + dur);
  osc.connect(gain);
  gain.connect(voice.master);
  voice.track(osc, [gain]);
  osc.start(now);
  const shimmer = ctx.createOscillator();
  shimmer.type = 'sine';
  shimmer.frequency.setValueAtTime(300, now);
  shimmer.frequency.exponentialRampToValueAtTime(1280, now + dur);
  const shimmerGain = ctx.createGain();
  scheduleAttack(shimmerGain.gain, base * 0.22, now, 0.09);
  shimmerGain.gain.linearRampToValueAtTime(base * 0.3, now + dur);
  shimmer.connect(shimmerGain);
  shimmerGain.connect(voice.master);
  voice.track(shimmer, [shimmerGain]);
  shimmer.start(now);
  duelChargeVoice = voice;
}

export function stopDuelChargeSfx(): void {
  if (!duelChargeVoice) return;
  duelChargeVoice.stop(0.07);
  duelChargeVoice = null;
}

/** 点地移动点击音（轻脆“哒”）。 */
export function playDuelMoveSfx(): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.26;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-move', gain: 1, maxPerTag: 2, autoCleanupMs: 200 });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(720, now);
  osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
  const gain = ctx.createGain();
  scheduleAttack(gain.gain, base, now, 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
  osc.connect(gain);
  gain.connect(voice.master);
  voice.track(osc, [gain]);
  osc.start(now);
  osc.stop(now + 0.1);
}

/** 出招被拒（投技 CD 中等）：低闷短声，提示这次输入未生效。 */
export function playDuelDeniedSfx(): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.22;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-denied', gain: 1, maxPerTag: 2, autoCleanupMs: 160 });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(185, now);
  osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
  const gain = ctx.createGain();
  scheduleAttack(gain.gain, base, now, 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
  osc.connect(gain);
  gain.connect(voice.master);
  voice.track(osc, [gain]);
  osc.start(now);
  osc.stop(now + 0.13);
}

let noiseCache: WeakMap<BaseAudioContext, AudioBuffer> = new WeakMap();

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = noiseCache.get(ctx);
  if (existing) return existing;
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  noiseCache.set(ctx, buf);
  return buf;
}

/**
 * 预热共享 AudioContext（+ 噪声缓冲 + voice bus）：首次创建 AudioContext 会同步阻塞主线程
 * ~60ms（CDP 长任务实测，隐藏特效层复现、与放招逻辑无关），表现为猪圈首个放招卡一帧。
 * 开窗时调用一次，后续放招无此尖峰；silent voice 保留 30s 防止过早被 idle-suspend 回收。
 */
export function warmDuelAudioContext(): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  getNoiseBuffer(ctx);
  createSynthVoice(ctx, { tag: 'duel-warmup', gain: 0, maxPerTag: 1, autoCleanupMs: 30000 });
}

export function stopAllDuelSfx(): void {
  stopDuelChargeSfx();
  stopFireSound();
  stopSquealSound();
  stopRailgunSound();
  stopSonicDashSound();
  stopNetSound();
  stopSandevistanSound();
  stopPurpleSound();
  stopLaserSound();
  stopRamImpactSound();
  stopFireworkSound();
  stopMeepoSound();
}

/** 单招被打断取消时仅停对应招式的持续音效，不误停场上其他独立音效。 */
export function stopDuelMoveSfx(move: DuelMoveId): void {
  switch (move) {
    case 'lp:fire':
    case 'lp:candle':
      stopFireSound();
      break;
    case 'lp:squeal':
      stopSquealSound();
      break;
    case 'lp:railgun':
      stopRailgunSound();
      break;
    case 'lp:sonic':
      stopSonicDashSound();
      break;
    case 'lp:net':
      stopNetSound();
      break;
    case 'lp:sandevistan':
      stopSandevistanSound();
      break;
    case 'lp:purple':
      stopPurpleSound();
      break;
    case 'lp:laser':
      stopLaserSound();
      break;
    case 'lp:ram':
      stopRamImpactSound();
      break;
    case 'lp:firework':
      stopFireworkSound();
      break;
    case 'lp:meepo':
      stopMeepoSound();
      break;
    default:
      break;
  }
}

export function playDuelRamImpactSfx(charge: number): void {
  playRamImpactSound(charge, DUEL_SFX_VOLUME);
}

export function playDuelMeepoOpeningSfx(): void {
  playMeepoOpeningNetSound(MEEPO_OPENING_NET_FLIGHT_MS, DUEL_SFX_VOLUME);
}

export function playDuelMeepoApproachSfx(approachMs: number): void {
  if (approachMs > 0) playMeepoApproachSteps(approachMs, DUEL_SFX_VOLUME);
}

export function playDuelMeepoFightSfx(fightMs: number, charge: number): void {
  const schedule = meepoHitSchedule(DUEL_MEEPO_CLONES + 1, charge, fightMs);
  playMeepoSound(schedule, DUEL_SFX_VOLUME);
}

export function playDuelCastSfx(move: DuelMoveId, durationMs: number, charge: number): void {
  switch (move) {
    case 'lp:fire':
    case 'lp:candle':
      playFireSound(durationMs, DUEL_SFX_VOLUME);
      break;
    case 'lp:laser':
      playLaserSound(durationMs, charge, DUEL_SFX_VOLUME);
      break;
    case 'lp:ram':
      // 冲刺起步只播轻破风音；真正的碎屏冲击音在抵达落点（ramImpact 事件）时播放！
      playWhoosh(360, 120, 0.12, 0.42);
      break;
    case 'lp:firework':
      playFireworkSound(fireworkShellSchedule(3, charge, durationMs), charge, DUEL_SFX_VOLUME);
      break;
    case 'lp:meepo':
      playDuelMeepoOpeningSfx();
      break;
    case 'lp:blessing':
    case 'lp:herd':
      playWhoosh(420, 140, 0.2, 0.46);
      break;
    case 'lp:squeal':
      playSquealSound(durationMs, DUEL_SFX_VOLUME);
      break;
    case 'lp:railgun':
      playRailgunSound(durationMs, DUEL_SFX_VOLUME);
      break;
    case 'lp:sonic':
      playSonicDashSound(durationMs, charge, DUEL_SFX_VOLUME);
      break;
    case 'lp:net':
      playNetSound(DUEL_SFX_VOLUME, durationMs);
      break;
    case 'lp:sandevistan':
      playSandevistanSound(durationMs, DUEL_SFX_VOLUME, charge);
      break;
    case 'lp:purple':
      playPurpleReleaseSound(durationMs, DUEL_SFX_VOLUME);
      break;
    case 'act:tap':
      playWhoosh(240, 95, 0.09, 0.42);
      break;
    case 'act:toss':
      playWhoosh(180, 68, 0.16, 0.58);
      break;
  }
}

export function playDuelPurpleChant(stepIndex: number): void {
  playPurpleChantStep(stepIndex, DUEL_SFX_VOLUME);
}

export function playDuelPurpleCancel(): void {
  playPurpleCancelSound(DUEL_SFX_VOLUME);
}

export function playDuelSonicBounce(intensity: number): void {
  playSonicBounceSound(intensity, DUEL_SFX_VOLUME);
}

function playWhoosh(startHz: number, endHz: number, dur: number, level: number): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const masterGain = volumeToGain(DUEL_SFX_VOLUME) * level;
  if (masterGain <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-fx', gain: 1, maxPerTag: 2, autoCleanupMs: Math.round((dur + 0.12) * 1000) });
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(startHz, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endHz), now + dur);
  scheduleAttack(gain.gain, masterGain, now, 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  osc.connect(gain);
  gain.connect(voice.master);
  voice.track(osc, [gain]);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playDuelHitSfx(heavy: boolean): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * (heavy ? 0.85 : 0.58);
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const dur = heavy ? 0.2 : 0.11;
  const voice = createSynthVoice(ctx, { tag: 'duel-hit', gain: 1, maxPerTag: 3, autoCleanupMs: Math.round((dur + 0.12) * 1000) });

  // 低频闷击
  const osc = ctx.createOscillator();
  const og = ctx.createGain();
  osc.type = heavy ? 'sawtooth' : 'triangle';
  osc.frequency.setValueAtTime(heavy ? 190 : 220, now);
  osc.frequency.exponentialRampToValueAtTime(heavy ? 42 : 68, now + dur);
  scheduleAttack(og.gain, base * 0.65, now, 0.005);
  og.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  osc.connect(og);
  og.connect(voice.master);
  voice.track(osc, [og]);
  osc.start(now);
  osc.stop(now + dur + 0.02);

  // 短促噪声脆响
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(heavy ? 1200 : 1900, now);
  filter.Q.setValueAtTime(1.1, now);
  const ng = ctx.createGain();
  scheduleAttack(ng.gain, base * 0.55, now, 0.004);
  ng.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.12 : 0.065));
  noise.connect(filter);
  filter.connect(ng);
  ng.connect(voice.master);
  voice.track(noise, [filter, ng]);
  noise.start(now);
  noise.stop(now + (heavy ? 0.14 : 0.08));
}

export function playDuelBlockSfx(advantage: number): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.52;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const dur = 0.11;
  const voice = createSynthVoice(ctx, { tag: 'duel-block', gain: 1, maxPerTag: 2, autoCleanupMs: 220 });
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  const pitch = advantage > 0 ? 520 : advantage < 0 ? 330 : 420;
  osc.frequency.setValueAtTime(pitch, now);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.62, now + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1600, now);
  scheduleAttack(gain.gain, base * 0.48, now, 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  osc.connect(lp);
  lp.connect(gain);
  gain.connect(voice.master);
  voice.track(osc, [lp, gain]);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playDuelEvadeSfx(): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.36;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const dur = 0.12;
  const voice = createSynthVoice(ctx, { tag: 'duel-evade', gain: 1, maxPerTag: 2, autoCleanupMs: 220 });
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(600, now);
  bp.frequency.exponentialRampToValueAtTime(2200, now + dur);
  bp.Q.setValueAtTime(1.4, now);
  const gain = ctx.createGain();
  scheduleAttack(gain.gain, base, now, 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  noise.connect(bp);
  bp.connect(gain);
  gain.connect(voice.master);
  voice.track(noise, [bp, gain]);
  noise.start(now);
  noise.stop(now + dur + 0.02);
}

export function playDuelKoSfx(won: boolean): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.52;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-ko', gain: 1, maxPerTag: 1, autoCleanupMs: 720 });
  const seq = won ? [392, 523.25, 659.25] : [330, 261.63, 196];
  seq.forEach((hz, i) => {
    const t = now + i * 0.11;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, t);
    scheduleAttack(g.gain, base * 0.7, t, 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
    osc.connect(g);
    g.connect(voice.master);
    voice.track(osc, [g]);
    osc.start(t);
    osc.stop(t + 0.3);
  });
}

/** 长按右键蓄力格挡屏障：起蓄/达标/满蓄时发出清脆递增音高的充能提示音。 */
export function playDuelBarrierTickSfx(ratio: number): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.24;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-barrier-tick', gain: 1, maxPerTag: 2, autoCleanupMs: 180 });
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  const hz = 360 + Math.max(0, Math.min(1, ratio)) * 520;
  osc.frequency.setValueAtTime(hz, now);
  osc.frequency.exponentialRampToValueAtTime(hz * 1.18, now + 0.055);
  scheduleAttack(g.gain, base, now, 0.005);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);
  osc.connect(g);
  g.connect(voice.master);
  voice.track(osc, [g]);
  osc.start(now);
  osc.stop(now + 0.09);
}

/** 格挡屏障展开音：双音谐波护盾弹开。 */
export function playDuelBarrierOpenSfx(): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.46;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-barrier-open', gain: 1, maxPerTag: 1, autoCleanupMs: 360 });
  for (const [hz, mult] of [[520, 0.55], [780, 0.35]] as const) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(hz * 1.25, now + 0.14);
    scheduleAttack(g.gain, base * mult, now, 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    osc.connect(g);
    g.connect(voice.master);
    voice.track(osc, [g]);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}

/** 格挡屏障准备过程受击被打断：碎裂失谐音。 */
export function playDuelBarrierInterruptSfx(): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.45;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-barrier-int', gain: 1, maxPerTag: 1, autoCleanupMs: 300 });
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(480, now);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1400, now);
  scheduleAttack(g.gain, base * 0.55, now, 0.005);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
  osc.connect(lp);
  lp.connect(g);
  g.connect(voice.master);
  voice.track(osc, [lp, g]);
  osc.start(now);
  osc.stop(now + 0.2);
}

/** 格挡屏障吸收伤害：蓄能共鸣音（吸收越多音高越亮）。 */
export function playDuelBarrierAbsorbSfx(totalAbsorbed: number): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.44;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const energy = Math.min(1, totalAbsorbed / 260);
  const voice = createSynthVoice(ctx, { tag: 'duel-barrier-abs', gain: 1, maxPerTag: 3, autoCleanupMs: 260 });
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  const startHz = 440 + energy * 340;
  osc.frequency.setValueAtTime(startHz, now);
  osc.frequency.exponentialRampToValueAtTime(startHz * 1.45, now + 0.13);
  scheduleAttack(g.gain, base * 0.68, now, 0.005);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);
  osc.connect(g);
  g.connect(voice.master);
  voice.track(osc, [g]);
  osc.start(now);
  osc.stop(now + 0.19);
}

/** 格挡屏障反震爆裂：低频冲击波 + 能量碎裂声。 */
export function playDuelBarrierExplodeSfx(absorbed: number): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const power = Math.min(1, Math.max(0.25, absorbed / 220));
  const base = volumeToGain(DUEL_SFX_VOLUME) * (0.55 + 0.4 * power);
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const dur = 0.24 + 0.14 * power;
  const voice = createSynthVoice(ctx, { tag: 'duel-barrier-boom', gain: 1, maxPerTag: 1, autoCleanupMs: Math.round((dur + 0.15) * 1000) });

  const osc = ctx.createOscillator();
  const og = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220 + 80 * power, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1600, now);
  lp.frequency.exponentialRampToValueAtTime(240, now + dur);
  scheduleAttack(og.gain, base * 0.72, now, 0.006);
  og.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  osc.connect(lp);
  lp.connect(og);
  og.connect(voice.master);
  voice.track(osc, [lp, og]);
  osc.start(now);
  osc.stop(now + dur + 0.02);

  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1400, now);
  bp.Q.setValueAtTime(0.9, now);
  const ng = ctx.createGain();
  scheduleAttack(ng.gain, base * 0.6, now, 0.004);
  ng.gain.exponentialRampToValueAtTime(0.0008, now + dur * 0.75);
  noise.connect(bp);
  bp.connect(ng);
  ng.connect(voice.master);
  voice.track(noise, [bp, ng]);
  noise.start(now);
  noise.stop(now + dur * 0.8);
}

/** 格挡屏障未吸伤静默消散音。 */
export function playDuelBarrierFadeSfx(): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.22;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: 'duel-barrier-fade', gain: 1, maxPerTag: 1, autoCleanupMs: 240 });
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(480, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
  scheduleAttack(g.gain, base, now, 0.006);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
  osc.connect(g);
  g.connect(voice.master);
  voice.track(osc, [g]);
  osc.start(now);
  osc.stop(now + 0.18);
}

/* ==================== 剧情剧场与前院轻音效 ==================== */

export type DialogueVoiceKind = 'player' | 'gojo' | 'chef' | 'catpig' | 'paimon' | 'piggod';
export type DialogueFoleyKind =
  | 'hop'
  | 'nudge'
  | 'clash'
  | 'magic'
  | 'flame'
  | 'affinity'
  | 'cheer'
  | 'phase2'
  | 'oracle';

/** 剧情打字机轻音色：每只小猪有辨识度但柔和不吵耳的短促声线。 */
export function playDialogueVoiceBlip(kind: DialogueVoiceKind): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.14;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const preset: Record<DialogueVoiceKind, { hz: number; span: number; type: OscillatorType }> = {
    player: { hz: 520, span: 110, type: 'triangle' },
    gojo: { hz: 370, span: 65, type: 'sine' },
    chef: { hz: 295, span: 80, type: 'triangle' },
    catpig: { hz: 680, span: 160, type: 'sine' },
    paimon: { hz: 760, span: 170, type: 'triangle' },
    piggod: { hz: 455, span: 55, type: 'sine' },
  };
  const cfg = preset[kind];
  const jitter = (Math.random() - 0.5) * cfg.span;
  const voice = createSynthVoice(ctx, { tag: 'dlg-blip', gain: 1, maxPerTag: 2, autoCleanupMs: 100 });
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = cfg.type;
  osc.frequency.setValueAtTime(Math.max(160, cfg.hz + jitter), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(140, cfg.hz + jitter * 0.6 + 45), now + 0.04);
  scheduleAttack(g.gain, base, now, 0.005);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
  osc.connect(g);
  g.connect(voice.master);
  voice.track(osc, [g]);
  osc.start(now);
  osc.stop(now + 0.06);
}

/** 剧情两猪互动动作拟音（跳跃/轻蹭/对峙火花/魔法瞬闪/灶火/好感叮咚/Boss 二阶段觉醒）。 */
export function playDialogueFoley(kind: DialogueFoleyKind): void {
  const ctx = getSharedAudioContext(true);
  if (!ctx) return;
  const base = volumeToGain(DUEL_SFX_VOLUME) * 0.34;
  if (base <= 0.001) return;
  const now = ctx.currentTime;
  const voice = createSynthVoice(ctx, { tag: `dlg-foley-${kind}`, gain: 1, maxPerTag: 2, autoCleanupMs: 520 });

  const tone = (
    startHz: number,
    endHz: number,
    delay: number,
    dur: number,
    vol: number,
    type: OscillatorType = 'triangle',
  ): void => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    const t0 = now + delay;
    osc.frequency.setValueAtTime(startHz, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(50, endHz), t0 + dur);
    scheduleAttack(g.gain, base * vol, t0, 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g);
    g.connect(voice.master);
    voice.track(osc, [g]);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  switch (kind) {
    case 'hop':
      tone(290, 560, 0, 0.09, 0.72, 'sine');
      break;
    case 'nudge':
      tone(420, 620, 0, 0.07, 0.68, 'triangle');
      tone(580, 740, 0.05, 0.08, 0.55, 'sine');
      break;
    case 'clash':
      tone(240, 90, 0, 0.14, 0.95, 'sawtooth');
      tone(880, 420, 0.01, 0.13, 0.65, 'triangle');
      break;
    case 'magic':
      tone(520, 1080, 0, 0.12, 0.55, 'sine');
      tone(780, 1420, 0.06, 0.14, 0.45, 'sine');
      break;
    case 'flame':
      tone(190, 320, 0, 0.14, 0.75, 'sawtooth');
      tone(340, 160, 0.08, 0.14, 0.55, 'triangle');
      break;
    case 'affinity':
      tone(587.3, 587.3, 0, 0.12, 0.65, 'sine');
      tone(783.99, 783.99, 0.075, 0.16, 0.7, 'sine');
      tone(1046.5, 1046.5, 0.15, 0.22, 0.68, 'triangle');
      break;
    case 'cheer':
      tone(523.25, 523.25, 0, 0.1, 0.62, 'triangle');
      tone(659.25, 659.25, 0.07, 0.1, 0.65, 'triangle');
      tone(783.99, 783.99, 0.14, 0.18, 0.7, 'triangle');
      break;
    case 'phase2':
      tone(180, 420, 0, 0.22, 0.85, 'sawtooth');
      tone(360, 720, 0.08, 0.28, 0.65, 'triangle');
      break;
    case 'oracle':
      // 猪神降临 / 神像共鸣：清越空灵的金钟五度叠音
      tone(523.25, 523.25, 0, 0.34, 0.56, 'sine');
      tone(783.99, 783.99, 0.07, 0.36, 0.52, 'sine');
      tone(1046.5, 1046.5, 0.14, 0.42, 0.46, 'triangle');
      tone(1318.5, 1318.5, 0.21, 0.38, 0.34, 'sine');
      break;
  }
}
