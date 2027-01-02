/**
 * 60fps Canvas 技能区（2.5D 地面透视符阵）、战斗特效、粒子、尘土、护盾穹顶与风格化飘字。
 * 所有视觉严格与 DuelEngine 逻辑解耦，绝不拖慢或遮挡操作判定。
 */

import {
  DUEL_ALL_ZONE_RADIUS,
  DUEL_BARRIER_EXPLODE_RADIUS,
  DUEL_BARRIER_MAX_CHARGE_FRAMES,
  DUEL_BARRIER_MIN_CHARGE_FRAMES,
  DUEL_EVADE_WINDOW_FRAMES,
  DUEL_ZONE_RADIUS,
  type DuelAura,
  type DuelFighter,
  type DuelMoveId,
  type DuelPoint,
  type DuelSide,
  type DuelStageHazard,
  type DuelZone,
} from '../shared/duel/types';
import { recoveryFrames } from '../shared/duel/reactions';
import { sampleLimitlessOrb, type LimitlessOrbPose } from '../shared/duel/moves';
import { SCENE_H, SCENE_W } from './scene';

const ZONE_VISUAL: Record<
  DuelMoveId,
  { color: string; glow: string; core: string; label: string }
> = {
  'act:tap': { color: '#f2c15c', glow: '#fff0ba', core: '#fffdf2', label: '顶' },
  'act:toss': { color: '#df9948', glow: '#ffdf9d', core: '#fff7e0', label: '飞' },
  'lp:fire': { color: '#e85f2c', glow: '#ffb357', core: '#fff4c2', label: '喷火' },
  'lp:candle': { color: '#f08a2b', glow: '#ffd27a', core: '#fff8e0', label: '蜡烛' },
  'lp:squeal': { color: '#d99326', glow: '#ffe184', core: '#fff8d4', label: '猪叫' },
  'lp:railgun': { color: '#2ea8e6', glow: '#8ae2ff', core: '#ffffff', label: '电磁炮' },
  'lp:sonic': { color: '#2cb37d', glow: '#89f0c2', core: '#e9fff4', label: '冲撞' },
  'lp:net': { color: '#c48f3e', glow: '#f3d189', core: '#fff6de', label: '捕获网' },
  'lp:sandevistan': { color: '#8f6be8', glow: '#53e8ff', core: '#fff3ff', label: '时停' },
  'lp:purple': { color: '#a84ad8', glow: '#ff5ea8', core: '#ffffff', label: '茈' },
  'lp:laser': { color: '#d9443a', glow: '#ff9a86', core: '#fff3ee', label: '镭射' },
  'lp:ram': { color: '#b07b32', glow: '#ffd08a', core: '#fff6e2', label: '碎屏' },
  'lp:blessing': { color: '#d8a51f', glow: '#ffe57a', core: '#fffce0', label: '贴符' },
  'lp:herd': { color: '#6fae4a', glow: '#c8f0a6', core: '#f4ffe8', label: '猪群' },
  'lp:firework': { color: '#d4639a', glow: '#ffb3d6', core: '#fff0f8', label: '烟花' },
  'lp:meepo': { color: '#3f9db5', glow: '#9be6f5', core: '#eefcff', label: '群殴' },
  'lp:red': { color: '#e83848', glow: '#ff8a96', core: '#fff0f2', label: '赫' },
  'lp:blue': { color: '#2e7eff', glow: '#8cc0ff', core: '#eef6ff', label: '苍' },
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  kind: 'dot' | 'spark' | 'ring' | 'dust' | 'hay';
  angle: number;
}

interface CastEffect {
  move: DuelMoveId;
  from: DuelPoint;
  to: DuelPoint;
  life: number;
  maxLife: number;
  seed: number;
}

interface FloatPopup {
  text: string;
  x: number;
  y: number;
  color: string;
  stroke: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  color: string;
  life: number;
  maxLife: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
}

export interface FighterAdvantageVisual {
  aura: DuelAura;
  intensity: number;
  strong: boolean;
  justReady: boolean;
}

interface AdvantageVisual {
  aura: DuelAura;
  advantage: number;
  lastAuraFrames: number;
  age: number;
  idleAge: number;
  prevLocked: boolean;
  readyGlint: number;
}

function createAdvantageVisual(): AdvantageVisual {
  return {
    aura: 'none',
    advantage: 0,
    lastAuraFrames: 0,
    age: 0,
    idleAge: 0,
    prevLocked: false,
    readyGlint: 0,
  };
}

export class DuelVfx {
  private particles: Particle[] = [];
  private effects: CastEffect[] = [];
  private floats: FloatPopup[] = [];
  private afterimages: Afterimage[] = [];
  private motes: AmbientMote[] = [];
  private advantageVis: Record<DuelSide, AdvantageVisual> = {
    player: createAdvantageVisual(),
    dummy: createAdvantageVisual(),
  };
  private time = 0;

  constructor() {
    for (let i = 0; i < 26; i += 1) {
      this.motes.push({
        x: Math.random() * SCENE_W,
        y: 44 + Math.random() * (SCENE_H - 88),
        vx: 10 + Math.random() * 18,
        vy: -4 + Math.random() * 8,
        phase: Math.random() * Math.PI * 2,
        size: 1.6 + Math.random() * 2.2,
      });
    }
  }

  clear(): void {
    this.particles = [];
    this.effects = [];
    this.floats = [];
    this.afterimages = [];
    this.advantageVis.player = createAdvantageVisual();
    this.advantageVis.dummy = createAdvantageVisual();
  }

  /**
   * 同步交手帧优势/劣势的猪身光晕视觉状态：
   * - 实时读取双方剩余锁定帧（`recoveryFrames`），猪身金/红轮廓 glow 随真实优劣势动态亮灭；
   * - 有利方先恢复可行动而对手仍在锁定中时，拉满金光并触发一次干脆的金色星芒闪点；
   * - 双方回到立回后短暂保留再自然淡出，不拖着陈旧光晕满场散步。
   */
  syncAdvantage(
    dt: number,
    player: DuelFighter,
    dummy: DuelFighter,
  ): Record<DuelSide, FighterAdvantageVisual> {
    return {
      player: this.updateAdvantageSide('player', player, dummy, dt),
      dummy: this.updateAdvantageSide('dummy', dummy, player, dt),
    };
  }

  private updateAdvantageSide(
    side: DuelSide,
    f: DuelFighter,
    other: DuelFighter,
    dt: number,
  ): FighterAdvantageVisual {
    const vs = this.advantageVis[side];
    const ownRec = recoveryFrames(f.action);
    const oppRec = recoveryFrames(other.action);
    let justReady = false;

    if (f.aura === 'none' || f.auraFrames <= 0) {
      vs.aura = 'none';
      vs.advantage = 0;
      vs.lastAuraFrames = 0;
      vs.age = 0;
      vs.idleAge = 0;
      vs.prevLocked = ownRec > 0;
      vs.readyGlint = Math.max(0, vs.readyGlint - dt / 0.3);
      return { aura: 'none', intensity: 0, strong: false, justReady: false };
    }

    const refreshed =
      f.aura !== vs.aura ||
      f.auraAdvantage !== vs.advantage ||
      f.auraFrames > vs.lastAuraFrames;

    if (refreshed) {
      vs.aura = f.aura;
      vs.advantage = f.auraAdvantage;
      vs.age = 0;
      vs.idleAge = 0;
      vs.prevLocked = ownRec > 0;
      if (f.aura === 'plus' && ownRec === 0 && oppRec >= 3) {
        vs.readyGlint = 1;
        justReady = true;
      } else {
        vs.readyGlint = 0;
      }
    } else {
      vs.age += dt;
      if (f.aura === 'plus' && vs.prevLocked && ownRec === 0 && oppRec >= 2) {
        vs.readyGlint = 1;
        justReady = true;
      }
      vs.prevLocked = ownRec > 0;
      if (ownRec === 0 && oppRec === 0) vs.idleAge += dt;
      else vs.idleAge = 0;
      vs.readyGlint = Math.max(0, vs.readyGlint - dt / 0.32);
    }

    vs.lastAuraFrames = f.auraFrames;

    const absAdv = Math.abs(f.auraAdvantage);
    const heavy = absAdv >= 12;
    const base = heavy ? 1 : absAdv >= 6 ? 0.86 : 0.72;
    const bothIdle = ownRec === 0 && oppRec === 0;
    const enter = Math.min(1, vs.age / 0.055);
    const auraFade = Math.min(1, f.auraFrames / 14);
    const idleFade = bothIdle ? Math.max(0, 1 - Math.max(0, vs.idleAge - 0.22) / 0.24) : 1;

    let phaseMult = 0.85;
    let strong = heavy;
    if (f.aura === 'plus') {
      if (ownRec === 0 && oppRec > 0) {
        phaseMult = 1;
        strong = true;
      }
    } else if (oppRec === 0 && ownRec > 0) {
      phaseMult = 1;
      strong = true;
    }

    const intensity = Math.max(0, Math.min(1, base * phaseMult * enter * auraFade * idleFade));
    return { aura: intensity > 0.01 ? f.aura : 'none', intensity, strong, justReady };
  }

  step(dt: number): void {
    this.time += dt;

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - Math.min(0.9, dt * 1.8);
      if (p.kind === 'hay') p.angle += dt * 7;
    }

    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      this.effects[i].life += dt;
      if (this.effects[i].life >= this.effects[i].maxLife) this.effects.splice(i, 1);
    }

    for (let i = this.floats.length - 1; i >= 0; i -= 1) {
      const f = this.floats[i];
      f.life += dt;
      f.y -= dt * (f.life < 0.16 ? 120 : 48);
      if (f.life >= f.maxLife) this.floats.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i -= 1) {
      this.afterimages[i].life += dt;
      if (this.afterimages[i].life >= this.afterimages[i].maxLife) this.afterimages.splice(i, 1);
    }

    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += (m.vy + Math.sin(this.time * 1.4 + m.phase) * 10) * dt;
      if (m.x > SCENE_W + 20) m.x = -20;
      if (m.y < 36) m.y = SCENE_H - 44;
      if (m.y > SCENE_H - 28) m.y = 44;
    }
  }

  spawnDust(x: number, y: number, count = 2): void {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + 36 + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 65,
        vy: -16 - Math.random() * 34,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.22,
        size: 4 + Math.random() * 5,
        color: Math.random() < 0.5 ? 'rgba(222, 198, 156, 0.72)' : 'rgba(186, 160, 118, 0.65)',
        gravity: 40,
        kind: 'dust',
        angle: 0,
      });
    }
  }

  spawnAfterimage(fighter: DuelFighter, rainbowIdx?: number, tintColor?: string): void {
    const colors = ['#ff5e62', '#ffa630', '#ffe04a', '#52e07c', '#3bb9ff', '#7a68ff', '#e06bff'];
    const color =
      tintColor ??
      (rainbowIdx !== undefined ? colors[rainbowIdx % colors.length] : 'rgba(255,255,255,0.55)');
    this.afterimages.push({
      x: fighter.x,
      y: fighter.y,
      facing: fighter.facing,
      color,
      life: 0,
      maxLife: rainbowIdx !== undefined ? 0.34 : 0.2,
    });
  }

  spawnZoneBurst(x: number, y: number, move: DuelMoveId): void {
    const vis = ZONE_VISUAL[move];
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.46,
      size: 72,
      color: vis.glow,
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 80 + Math.random() * 140;
      this.particles.push({
        x: x + Math.cos(a) * 18,
        y: y + Math.sin(a) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.55 - 40,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.26,
        size: 3 + Math.random() * 4,
        color: i % 2 === 0 ? vis.color : vis.glow,
        gravity: 220,
        kind: i % 3 === 0 ? 'spark' : 'dot',
        angle: a,
      });
    }
  }

  spawnCast(move: DuelMoveId, from: DuelPoint, to: DuelPoint): void {
    // 7 个 lp:* 招式的主特效已接入桌面宠物原版 createLongPressFx；此处保留普攻/投技环与轻量火花。
    if (move === 'act:tap' || move === 'act:toss') {
      this.effects.push({
        move,
        from: { ...from },
        to: { ...to },
        life: 0,
        maxLife: move === 'act:toss' ? 0.42 : 0.3,
        seed: Math.random() * 1000,
      });
    }

    const vis = ZONE_VISUAL[move];
    const burstAt = move === 'lp:fire' || move === 'lp:squeal' || move === 'lp:railgun' ? from : to;
    for (let i = 0; i < (move.startsWith('lp:') ? 6 : 12); i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 170;
      this.particles.push({
        x: burstAt.x,
        y: burstAt.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 30,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.26,
        size: 2.5 + Math.random() * 3.5,
        color: i % 2 === 0 ? vis.core : vis.glow,
        gravity: move === 'lp:fire' ? -90 : 190,
        kind: 'spark',
        angle: a,
      });
    }
  }

  spawnImpact(x: number, y: number, color: string, heavy = false): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: heavy ? 0.34 : 0.24,
      size: heavy ? 90 : 52,
      color,
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    const n = heavy ? 18 : 10;
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (heavy ? 120 : 80) + Math.random() * (heavy ? 240 : 140);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        life: 0,
        maxLife: 0.24 + Math.random() * 0.24,
        size: heavy ? 4.5 : 3.2,
        color: i % 2 === 0 ? '#fffbe0' : color,
        gravity: 300,
        kind: 'spark',
        angle: a,
      });
    }
  }

  spawnFloat(text: string, x: number, y: number, color: string, stroke = '#2a1c12', scale = 1): void {
    this.floats.push({ text, x, y, color, stroke, life: 0, maxLife: 0.85, scale });
  }

  /** 五条猪无下限术式自动防御波纹。 */
  spawnAutoGuardWave(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.36,
      size: 92,
      color: '#9ee8ff',
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      this.particles.push({
        x: x + Math.cos(a) * 34,
        y: y + Math.sin(a) * 34,
        vx: Math.cos(a) * 120,
        vy: Math.sin(a) * 120,
        life: 0,
        maxLife: 0.3,
        size: 5,
        color: i % 2 === 0 ? '#d8f6ff' : '#59a6ff',
        gravity: 0,
        kind: 'spark',
        angle: a,
      });
    }
  }

  /** 术式反转「赫」命中/被格挡时的猩红斥力爆破冲击波。 */
  spawnRedRepulsionBurst(x: number, y: number, ux = 1, uy = 0): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.38,
      size: 132,
      color: '#ff3d4d',
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.24,
      size: 76,
      color: '#ffe0e4',
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    const baseAngle = Math.atan2(uy, ux);
    for (let i = 0; i < 16; i += 1) {
      const a = baseAngle + (i / 16) * Math.PI * 2;
      const forwardBoost = Math.max(0, Math.cos(a - baseAngle)) * 180;
      const spd = 160 + forwardBoost + Math.random() * 140;
      this.particles.push({
        x: x + Math.cos(a) * 14,
        y: y + Math.sin(a) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.16,
        size: 4 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#fff0f2' : '#ff3848',
        gravity: 0,
        kind: 'spark',
        angle: a,
      });
    }
  }

  /** 术式凝聚瞬间微火花（单球本体由 renderFxLayer 逐帧精确绘制）。 */
  spawnOrbCastSpark(x: number, y: number, kind: 'red' | 'blue'): void {
    const c1 = kind === 'red' ? '#ffd2d6' : '#c2e6ff';
    const c2 = kind === 'red' ? '#ff3a4a' : '#2e86ff';
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const r = 46;
      this.particles.push({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        vx: -Math.cos(a) * 145,
        vy: -Math.sin(a) * 145,
        life: 0,
        maxLife: 0.28,
        size: 3.5,
        color: i % 2 === 0 ? c1 : c2,
        gravity: 0,
        kind: 'spark',
        angle: a,
      });
    }
  }

  spawnBarrierOpen(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.32,
      size: 76,
      color: '#88e6ff',
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      this.particles.push({
        x: x + Math.cos(a) * 44,
        y: y + Math.sin(a) * 44,
        vx: Math.cos(a) * 85,
        vy: Math.sin(a) * 85,
        life: 0,
        maxLife: 0.28,
        size: 3.4,
        color: i % 2 === 0 ? '#d6f8ff' : '#5ed4ff',
        gravity: 0,
        kind: 'dot',
        angle: a,
      });
    }
  }

  spawnBarrierInterrupt(x: number, y: number): void {
    for (let i = 0; i < 12; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.18,
        size: 3.2 + Math.random() * 2.5,
        color: i % 2 === 0 ? '#9de6ff' : '#ff8e7a',
        gravity: 260,
        kind: 'spark',
        angle: a,
      });
    }
  }

  spawnBarrierExplosion(x: number, y: number, radius: number, absorbed: number): void {
    const hot = Math.min(1, absorbed / 220);
    const outerColor = hot > 0.55 ? '#ff9d47' : '#6be0ff';
    const coreColor = hot > 0.55 ? '#fff3a8' : '#d8faff';
    // 严格按真实爆炸半径扩散的外冲击环
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.42,
      size: radius,
      color: outerColor,
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.28,
      size: radius * 0.62,
      color: coreColor,
      gravity: 0,
      kind: 'ring',
      angle: 0,
    });
    const count = 22 + Math.round(hot * 14);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
      const spd = 240 + Math.random() * (280 + hot * 180);
      this.particles.push({
        x: x + Math.cos(a) * 28,
        y: y + Math.sin(a) * 28,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.2,
        size: 3.5 + Math.random() * 3.5,
        color: i % 3 === 0 ? coreColor : outerColor,
        gravity: 90,
        kind: 'spark',
        angle: a,
      });
    }
  }

  /* ================= 地面层：2.5D 透视技能区 + 光环 + 蓄力圈 ================= */

  renderGroundLayer(
    ctx: CanvasRenderingContext2D,
    zones: readonly DuelZone[],
    player: DuelFighter,
    dummy: DuelFighter,
    showAura: boolean,
    holdProgress: number,
    dark: boolean,
    sonicAim: { from: DuelPoint; to: DuelPoint; progress: number } | null = null,
    compactZones = false,
    stageHazard: DuelStageHazard | null = null,
  ): void {
    ctx.clearRect(0, 0, SCENE_W, SCENE_H);

    // 0. 场地专属动态机关（食肆街炭火火星圈 / 魔法林星光泉眼）
    if (stageHazard) {
      this.drawStageHazard(ctx, stageHazard);
    }

    // 1. 地面 2.5D 技能区符阵
    const zoneRadius = compactZones ? DUEL_ALL_ZONE_RADIUS : DUEL_ZONE_RADIUS;
    for (const zone of zones) {
      const insidePlayer = Math.hypot(zone.x - player.x, zone.y - player.y) <= zoneRadius;
      const insideDummy = Math.hypot(zone.x - dummy.x, zone.y - dummy.y) <= zoneRadius;
      this.drawSkillZone(ctx, zone, insidePlayer, insideDummy, insidePlayer ? holdProgress : 0, dark, compactZones);
    }

    // 2. 帧优势/劣势改由猪身轮廓 glow 呈现（duel.css `.adv-plus`/`.adv-minus`），地面不再叠多余圆环
    void showAura;

    // 3. 翻滚猪（本体零重力冲撞）手动拖鼠方向箭头
    if (sonicAim) {
      const dx = sonicAim.to.x - sonicAim.from.x;
      const dy = sonicAim.to.y - sonicAim.from.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        const ux = dx / dist;
        const uy = dy / dist;
        const len = Math.min(260, Math.max(96, dist));
        const endX = sonicAim.from.x + ux * len;
        const endY = sonicAim.from.y + uy * len;
        const angle = Math.atan2(uy, ux);
        ctx.save();
        ctx.strokeStyle = `rgba(54, 220, 255, ${0.45 + sonicAim.progress * 0.5})`;
        ctx.lineWidth = 4 + sonicAim.progress * 3;
        ctx.lineCap = 'round';
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(sonicAim.from.x + ux * 36, sonicAim.from.y + uy * 36);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#bff4ff';
        ctx.strokeStyle = '#1888b8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(endX + ux * 14, endY + uy * 14);
        ctx.lineTo(endX + Math.cos(angle + 2.5) * 16, endY + Math.sin(angle + 2.5) * 16);
        ctx.lineTo(endX + Math.cos(angle - 2.5) * 16, endY + Math.sin(angle - 2.5) * 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawStageHazard(ctx: CanvasRenderingContext2D, hz: DuelStageHazard): void {
    const rx = hz.radius;
    const ry = hz.radius * 0.58;
    ctx.save();
    ctx.translate(hz.x, hz.y + 12);

    if (hz.kind === 'ember') {
      const warnRatio = Math.min(1, hz.elapsed / Math.max(1, hz.warnFrames));
      const bursting = hz.triggered;
      ctx.save();
      ctx.scale(1, ry / rx);
      // 外预警红橙环
      ctx.fillStyle = bursting
        ? 'rgba(255, 112, 34, 0.45)'
        : `rgba(255, 92, 32, ${(0.1 + 0.18 * warnRatio).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bursting ? '#fff098' : '#ff7b34';
      ctx.lineWidth = bursting ? 5 : 3;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.stroke();
      // 内扩散进度环（填满即爆！）
      if (!bursting) {
        ctx.fillStyle = 'rgba(255, 180, 72, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, rx * warnRatio, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.font = '800 12px "Microsoft YaHei UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(42, 16, 8, 0.85)';
      const lbl = bursting ? '🔥 旺火爆燃！' : '🔥 炭火预警（盾可吸）';
      ctx.strokeText(lbl, 0, ry + 14);
      ctx.fillStyle = '#ffe596';
      ctx.fillText(lbl, 0, ry + 14);
    } else {
      // 星月魔法林：星光回复泉眼
      const bloom = Math.min(1, hz.elapsed / Math.max(1, hz.warnFrames));
      const pulse = 1 + Math.sin(this.time * 6) * 0.04;
      ctx.save();
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, rx * pulse);
      g.addColorStop(0, `rgba(248, 224, 255, ${(0.42 * bloom).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(182, 118, 255, ${(0.26 * bloom).toFixed(3)})`);
      g.addColorStop(1, 'rgba(140, 88, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 226, 134, ${(0.85 * bloom).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, rx * 0.92 * pulse, this.time * 0.9, this.time * 0.9 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.font = '800 12px "Microsoft YaHei UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(28, 14, 46, 0.85)';
      const lbl = '✦ 星光泉（+55血 · +1闪）';
      ctx.strokeText(lbl, 0, ry + 14);
      ctx.fillStyle = '#f5dcff';
      ctx.fillText(lbl, 0, ry + 14);
    }

    ctx.restore();
  }

  private drawSkillZone(
    ctx: CanvasRenderingContext2D,
    zone: DuelZone,
    insidePlayer: boolean,
    insideDummy: boolean,
    holdProgress: number,
    dark: boolean,
    compact = false,
  ): void {
    const vis = ZONE_VISUAL[zone.move];
    const pulse = 1 + Math.sin(this.time * 4 + zone.id * 1.7) * 0.04;
    const scale = insidePlayer ? 1.07 : insideDummy ? 1.04 : 1;
    const rx = (compact ? 60 : 92) * scale * pulse;
    const ry = (compact ? 38 : 54) * scale * pulse;
    const yCenter = zone.y + (compact ? 12 : 18); // 视觉中心落到小猪脚下地面平面

    ctx.save();
    ctx.translate(zone.x, yCenter);

    // 底部柔和环境光晕
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, rx * 1.25);
    aura.addColorStop(0, this.hexAlpha(vis.glow, insidePlayer ? 0.52 : dark ? 0.34 : 0.28));
    aura.addColorStop(0.6, this.hexAlpha(vis.color, insidePlayer ? 0.3 : dark ? 0.22 : 0.16));
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.scale(1, ry / rx);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 地面透视椭圆符阵（扁平躺在草地上）
    ctx.save();
    ctx.scale(1, ry / rx);

    // 内层柔和填色
    ctx.fillStyle = this.hexAlpha(vis.color, insidePlayer ? 0.28 : dark ? 0.2 : 0.15);
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.9, 0, Math.PI * 2);
    ctx.fill();

    // 单一清爽主环（去掉繁杂的双重旋转虚线环）
    ctx.strokeStyle = this.hexAlpha(insidePlayer ? vis.core : vis.color, insidePlayer ? 0.95 : 0.78);
    ctx.lineWidth = insidePlayer ? 4.2 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.9, 0, Math.PI * 2);
    ctx.stroke();

    // 地面蓄力进度环（统一在此显示蓄力进度，猪身上不再叠多余圈圈）
    if (holdProgress > 0.02) {
      ctx.strokeStyle = 'rgba(20, 14, 8, 0.38)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, rx * 1.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = holdProgress >= 0.99 ? '#ffe86e' : '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rx * 1.06, -Math.PI / 2, -Math.PI / 2 + holdProgress * Math.PI * 2);
      ctx.stroke();
    }

    // 专属元素地面纹样
    this.drawZoneEmblem(ctx, zone.move, rx * 0.56, vis, this.time + zone.id);
    ctx.restore();

    // 地面环绕升起的微粒火花
    for (let i = 0; i < 4; i += 1) {
      const a = this.time * 1.6 + zone.id * 2 + (i * Math.PI) / 2;
      const px = Math.cos(a) * rx * 0.78;
      const py = Math.sin(a) * ry * 0.78 - ((this.time * 28 + i * 14) % 28);
      const alpha = 1 - ((this.time * 28 + i * 14) % 28) / 28;
      ctx.fillStyle = this.hexAlpha(vis.glow, alpha * (insidePlayer ? 0.95 : 0.65));
      ctx.beginPath();
      ctx.arc(px, py, insidePlayer ? 3.2 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 测试场模式常驻显示紧凑招式名，便于一眼挑招；普通模式仅踩入时显示。
    if (compact || insidePlayer || insideDummy) {
      ctx.font = compact
        ? '800 12px "Microsoft YaHei UI", "PingFang SC", sans-serif'
        : '800 13px "Microsoft YaHei UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = dark ? 'rgba(20, 14, 10, 0.88)' : 'rgba(42, 30, 18, 0.82)';
      ctx.strokeText(vis.label, 0, ry + (compact ? 12 : 14));
      ctx.fillStyle = vis.core;
      ctx.fillText(vis.label, 0, ry + (compact ? 12 : 14));
    }

    ctx.restore();
  }

  private drawZoneEmblem(
    ctx: CanvasRenderingContext2D,
    move: DuelMoveId,
    r: number,
    vis: { color: string; glow: string; core: string },
    t: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    switch (move) {
      case 'lp:fire': {
        // 火焰三舌纹样
        ctx.fillStyle = vis.color;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.95);
        ctx.quadraticCurveTo(r * 0.72, -r * 0.1, r * 0.56, r * 0.52);
        ctx.quadraticCurveTo(0, r * 0.95, -r * 0.56, r * 0.52);
        ctx.quadraticCurveTo(-r * 0.72, -r * 0.1, 0, -r * 0.95);
        ctx.fill();
        ctx.fillStyle = vis.core;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.35 + Math.sin(t * 9) * 3);
        ctx.quadraticCurveTo(r * 0.3, r * 0.18, 0, r * 0.62);
        ctx.quadraticCurveTo(-r * 0.3, r * 0.18, 0, -r * 0.35 + Math.sin(t * 9) * 3);
        ctx.fill();
        break;
      }
      case 'lp:squeal': {
        // 三重声波弧
        ctx.strokeStyle = vis.core;
        for (let i = 0; i < 3; i += 1) {
          const rad = r * (0.28 + i * 0.28) + ((t * 14) % 8);
          ctx.lineWidth = 4 - i * 0.7;
          ctx.globalAlpha = 0.92 - i * 0.2;
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(r * 0.96, rad), -0.9, 0.9);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(r * 0.96, rad), Math.PI - 0.9, Math.PI + 0.9);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'lp:railgun': {
        // 电磁硬币 & 闪电
        ctx.strokeStyle = vis.glow;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = vis.core;
        ctx.beginPath();
        ctx.moveTo(-r * 0.18, -r * 0.85);
        ctx.lineTo(r * 0.26, -r * 0.08);
        ctx.lineTo(r * 0.02, -r * 0.02);
        ctx.lineTo(r * 0.22, r * 0.86);
        ctx.lineTo(-r * 0.28, r * 0.06);
        ctx.lineTo(-r * 0.02, 0);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'lp:sonic': {
        // 旋风飞镖弧
        ctx.rotate(t * 4.2);
        ctx.strokeStyle = vis.core;
        ctx.lineWidth = 5;
        for (let i = 0; i < 3; i += 1) {
          const a = (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.62, a, a + 1.15);
          ctx.stroke();
        }
        break;
      }
      case 'lp:net': {
        // 蛛网交叉格
        ctx.strokeStyle = vis.core;
        ctx.lineWidth = 2.6;
        for (let i = 0; i < 6; i += 1) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'lp:sandevistan': {
        // 虹彩时停指针 + 双残影弧
        ctx.strokeStyle = '#4de8ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(-4, 0, r * 0.64, -1.1, 2.2);
        ctx.stroke();
        ctx.strokeStyle = '#ff63b2';
        ctx.beginPath();
        ctx.arc(4, 0, r * 0.64, 1.5, 4.7);
        ctx.stroke();
        ctx.strokeStyle = vis.core;
        ctx.lineWidth = 3.5;
        ctx.rotate(t * 2.4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r * 0.54);
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 0.36, 0);
        ctx.stroke();
        break;
      }
      case 'lp:purple': {
        // 虚式茈：苍红双 orb 融合紫核
        const ox = Math.cos(t * 2.8) * r * 0.46;
        const oy = Math.sin(t * 2.8) * r * 0.46;
        ctx.fillStyle = 'rgba(72, 178, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(ox, oy, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 76, 118, 0.9)';
        ctx.beginPath();
        ctx.arc(-ox, -oy, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = vis.core;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'lp:candle': {
        // 蜡烛火苗
        ctx.fillStyle = vis.core;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.7);
        ctx.quadraticCurveTo(r * 0.5, r * 0.2, 0, r * 0.66);
        ctx.quadraticCurveTo(-r * 0.5, r * 0.2, 0, -r * 0.7);
        ctx.fill();
        break;
      }
      case 'lp:laser': {
        // 双束镭射
        ctx.strokeStyle = vis.core;
        ctx.lineWidth = 4.5;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * r * 0.34, -r * 0.5);
          ctx.lineTo(s * r * 0.12, r * 0.72);
          ctx.stroke();
        }
        break;
      }
      case 'lp:ram': {
        // 碎屏裂纹
        ctx.strokeStyle = vis.core;
        ctx.lineWidth = 3.6;
        for (let i = 0; i < 6; i += 1) {
          const a = (i * Math.PI) / 3 + 0.3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * (0.62 + (i % 2) * 0.24), Math.sin(a) * r * (0.62 + (i % 2) * 0.24));
          ctx.stroke();
        }
        break;
      }
      case 'lp:blessing': {
        // 方形符纸
        ctx.fillStyle = vis.core;
        ctx.save();
        ctx.rotate(t * 0.6);
        ctx.fillRect(-r * 0.46, -r * 0.46, r * 0.92, r * 0.92);
        ctx.restore();
        break;
      }
      case 'lp:herd': {
        // 三只并排小猪蹄印
        ctx.fillStyle = vis.core;
        for (const [dx, dy] of [[-0.46, 0.14], [0, -0.24], [0.46, 0.14]] as const) {
          ctx.beginPath();
          ctx.ellipse(dx * r, dy * r, r * 0.2, r * 0.26, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'lp:firework': {
        // 八芒烟花
        ctx.strokeStyle = vis.core;
        ctx.lineWidth = 3.4;
        for (let i = 0; i < 8; i += 1) {
          const a = (i * Math.PI) / 4 + t * 0.8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
          ctx.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
          ctx.stroke();
        }
        break;
      }
      case 'lp:meepo': {
        // 三向围殴爪印
        ctx.strokeStyle = vis.core;
        ctx.lineWidth = 4;
        for (let i = 0; i < 3; i += 1) {
          const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 0.26, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  /* ================= 前景特效层：招式 VFX + 护盾穹顶 + 粒子 + 飘字 + 领域 ================= */

  renderFxLayer(
    ctx: CanvasRenderingContext2D,
    player: DuelFighter,
    dummy: DuelFighter,
    domain: boolean,
    dark: boolean,
    showAura = true,
  ): void {
    ctx.clearRect(0, 0, SCENE_W, SCENE_H);

    // 1. 领域展开暗紫氛围穹顶
    if (domain) {
      const vg = ctx.createRadialGradient(SCENE_W / 2, SCENE_H * 0.5, 180, SCENE_W / 2, SCENE_H * 0.5, 760);
      vg.addColorStop(0, 'rgba(98, 36, 152, 0.08)');
      vg.addColorStop(0.7, 'rgba(56, 16, 98, 0.28)');
      vg.addColorStop(1, 'rgba(26, 6, 48, 0.58)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
      // 穹顶紫弧
      ctx.save();
      ctx.strokeStyle = `rgba(196, 116, 255, ${0.28 + Math.sin(this.time * 4) * 0.1})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([28, 16]);
      ctx.beginPath();
      ctx.ellipse(SCENE_W / 2, SCENE_H * 0.52, 620, 340, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 环境飘浮微粒（白天蒲公英花絮 / 夜晚萤火虫）
    for (const m of this.motes) {
      const pulse = 0.45 + 0.55 * Math.sin(this.time * 2.5 + m.phase);
      ctx.fillStyle = domain
        ? `rgba(218, 150, 255, ${pulse * 0.72})`
        : dark
          ? `rgba(220, 255, 148, ${pulse * 0.75})`
          : `rgba(255, 252, 232, ${pulse * 0.65})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 残影（闪避）
    for (const img of this.afterimages) {
      const alpha = (1 - img.life / img.maxLife) * 0.46;
      ctx.save();
      ctx.translate(img.x, img.y);
      ctx.fillStyle = img.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.ellipse(0, 2, 46, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. 防御护盾穹顶 / 格挡屏障准备与展开 / 倒地眩晕星星
    for (const f of [player, dummy]) {
      if (f.action.kind === 'guard') this.drawShieldDome(ctx, f);
      else if (f.action.kind === 'guardPrep') this.drawBarrierPrep(ctx, f);
      else if (f.action.kind === 'barrier') this.drawBarrierDome(ctx, f);
      if (f.action.kind === 'knockdown' || (f.action.kind === 'hitstun' && f.action.dizzy)) {
        this.drawDizzyStars(ctx, f);
      }
      if (f.action.kind === 'evade' && f.action.frame <= DUEL_EVADE_WINDOW_FRAMES) {
        this.drawEvadeWind(ctx, f);
      }
    }

    // 6. 招式主特效（含五条猪实时单球「赫」「苍」）
    for (const f of [player, dummy]) {
      if (f.action.kind === 'attack' && (f.action.move === 'lp:red' || f.action.move === 'lp:blue')) {
        const orb = sampleLimitlessOrb(f.action, f);
        if (orb) this.drawLimitlessOrb(ctx, orb);
      }
      for (const det of f.detachedAttacks) {
        if (det.move === 'lp:red' || det.move === 'lp:blue') {
          const orb = sampleLimitlessOrb(det, f);
          if (orb) this.drawLimitlessOrb(ctx, orb);
        }
      }
    }
    for (const ef of this.effects) this.drawCastEffect(ctx, ef);

    // 7. 粒子
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      const alpha = 1 - t;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, 7 * alpha);
        const rx = p.size * (0.22 + t * 0.82);
        const ry = p.size >= 180 ? rx * 0.82 : p.size * (0.16 + t * 0.56);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.7 + t * 0.8), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'hay') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -1.6, p.size * 2, 3.2);
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 8. 街机风描边飘字（无 HTML 框）
    for (const f of this.floats) {
      const t = f.life / f.maxLife;
      const pop = t < 0.14 ? 0.65 + (t / 0.14) * 0.52 : t < 0.28 ? 1.17 - ((t - 0.14) / 0.14) * 0.17 : 1;
      const alpha = t > 0.65 ? (1 - t) / 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(f.x, f.y);
      ctx.scale(pop * f.scale, pop * f.scale);
      ctx.font = '900 22px "Microsoft YaHei UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = f.stroke;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    // 9. 有利方先恢复瞬间的轻量金色星芒（搭配猪身轮廓 glow，不叠地面圆环与文字噪音）
    if (showAura) {
      this.drawReadyGlints(ctx, player, dummy);
    }
  }

  private drawReadyGlints(
    ctx: CanvasRenderingContext2D,
    player: DuelFighter,
    dummy: DuelFighter,
  ): void {
    const drawGlint = (side: DuelSide, f: DuelFighter): void => {
      const g = this.advantageVis[side].readyGlint;
      if (g <= 0.02) return;
      const u = 1 - g;
      const s = (u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75) * 8;
      if (s <= 0.5) return;
      const gx = f.x + f.facing * 36;
      const gy = f.y - 44;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(u * 0.45);
      ctx.globalAlpha = Math.min(0.84, g * 1.1);
      ctx.fillStyle = '#dfffea';
      ctx.strokeStyle = '#2eb86a';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const rad = i % 2 === 0 ? s : s * 0.28;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawGlint('player', player);
    drawGlint('dummy', dummy);
  }

  private drawShieldDome(ctx: CanvasRenderingContext2D, f: DuelFighter): void {
    const x = f.x + f.facing * 20;
    const y = f.y + 4;
    const start = f.facing === 1 ? -1.28 : Math.PI - 1.28;
    const end = f.facing === 1 ? 1.28 : Math.PI + 1.28;
    const pulse = 1 + Math.sin(this.time * 10) * 0.03;
    const r = 58 * pulse;
    ctx.save();
    // 半透明圆盾填色，让防御状态一眼可见
    const grad = ctx.createRadialGradient(x, y, 8, x, y, r);
    grad.addColorStop(0, 'rgba(130, 220, 255, 0.06)');
    grad.addColorStop(0.7, 'rgba(108, 206, 255, 0.24)');
    grad.addColorStop(1, 'rgba(200, 242, 255, 0.42)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - f.facing * 6, y);
    ctx.arc(x, y, r, start, end);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(116, 212, 255, 0.96)';
    ctx.shadowColor = '#4dc3ff';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(240, 252, 255, 0.86)';
    ctx.beginPath();
    ctx.arc(x, y, r - 9, start + 0.18, end - 0.18);
    ctx.stroke();
    ctx.restore();
  }

  /** 长按右键蓄力准备中：虚线收缩环 + 充能进度弧 + 0.5s 基础门槛刻度，无文字。 */
  private drawBarrierPrep(ctx: CanvasRenderingContext2D, f: DuelFighter): void {
    if (f.action.kind !== 'guardPrep') return;
    const ratio = Math.max(0, Math.min(1, f.action.frames / DUEL_BARRIER_MAX_CHARGE_FRAMES));
    const minRatio = DUEL_BARRIER_MIN_CHARGE_FRAMES / DUEL_BARRIER_MAX_CHARGE_FRAMES;
    const ready = f.action.ready;
    const cx = f.x;
    const cy = f.y + 2;
    const r = 74 - ratio * 12;

    const strokeColor = ratio >= 0.99 ? '#ffe066' : ready ? '#9ef5ff' : '#7ae6ff';
    const glowColor = ratio >= 0.99 ? '#ffb838' : ready ? '#5ee4ff' : '#3ec7ff';

    ctx.save();
    ctx.translate(cx, cy);

    // 外层旋转虚线聚能环
    ctx.save();
    ctx.rotate(this.time * (2.6 + ratio * 4.4));
    ctx.strokeStyle = ready
      ? `rgba(255, 232, 128, ${0.46 + ratio * 0.36})`
      : `rgba(128, 224, 255, ${0.42 + ratio * 0.32})`;
    ctx.lineWidth = ready ? 3 : 2.5;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 进度底轨
    ctx.strokeStyle = 'rgba(24, 52, 74, 0.42)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // 基础 0.5s 门槛刻度（未达到前提醒松手不会展开）
    const tickAngle = -Math.PI / 2 + minRatio * Math.PI * 2;
    ctx.strokeStyle = ready ? 'rgba(255, 248, 190, 0.95)' : 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(tickAngle) * (r - 6), Math.sin(tickAngle) * (r - 6));
    ctx.lineTo(Math.cos(tickAngle) * (r + 6), Math.sin(tickAngle) * (r + 6));
    ctx.stroke();

    // 长按蓄力进度弧（0.5s 前青蓝，0.5–1.5s 逐渐高亮至金黄）
    ctx.strokeStyle = strokeColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = ready ? 16 : 10;
    ctx.lineWidth = ready ? 6 : 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
    ctx.stroke();

    // 已达基础 0.5s 后叠加一层淡淡球体预览光晕
    if (ready) {
      ctx.shadowBlur = 0;
      const g = ctx.createRadialGradient(0, 0, 12, 0, 0, r - 6);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.7, 'rgba(110, 224, 255, 0.08)');
      g.addColorStop(1, ratio >= 0.99 ? 'rgba(255, 218, 96, 0.24)' : 'rgba(122, 230, 255, 0.18)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 展开中的格挡屏障：360° 能量球盾；吸收伤害越高越炽热，并在地面预览爆炸波及圈。 */
  private drawBarrierDome(ctx: CanvasRenderingContext2D, f: DuelFighter): void {
    if (f.action.kind !== 'barrier') return;
    const { frame, duration, absorbed, absorbCap } = f.action;
    const remain = Math.max(0, 1 - frame / Math.max(1, duration));
    const energy = Math.min(1, absorbed / Math.max(1, absorbCap));
    const pulse = 1 + Math.sin(this.time * (10 + energy * 14)) * (0.03 + energy * 0.035);
    const r = (62 + energy * 8) * pulse;
    const cx = f.x;
    const cy = f.y + 2;

    // 吸收伤害后由青蓝渐变为金橙炽热色
    const cr = Math.round(94 + energy * 161);
    const cg = Math.round(212 - energy * 68);
    const cb = Math.round(255 - energy * 185);
    const mainRgba = (a: number) => `rgba(${cr}, ${cg}, ${cb}, ${a.toFixed(3)})`;

    ctx.save();
    ctx.translate(cx, cy);

    // 若已吸收伤害，在地面清晰预览真实爆炸范围圈（260px），让玩家一眼看清波及范围
    if (absorbed > 0) {
      ctx.save();
      ctx.fillStyle = mainRgba(0.08 + 0.04 * Math.sin(this.time * 12));
      ctx.beginPath();
      ctx.ellipse(0, 16, DUEL_BARRIER_EXPLODE_RADIUS, DUEL_BARRIER_EXPLODE_RADIUS * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = mainRgba(0.58 + 0.18 * Math.sin(this.time * 12));
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.ellipse(0, 16, DUEL_BARRIER_EXPLODE_RADIUS, DUEL_BARRIER_EXPLODE_RADIUS * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 球体内部渐层
    const grad = ctx.createRadialGradient(-10, -14, 8, 0, 0, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(0.62, mainRgba(0.18 + energy * 0.18));
    grad.addColorStop(1, mainRgba(0.46 + energy * 0.24));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 外圈高亮边框
    ctx.strokeStyle = mainRgba(0.96);
    ctx.shadowColor = mainRgba(0.9);
    ctx.shadowBlur = 18 + energy * 12;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // 剩余时长倒计时弧
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.92)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r - 7, -Math.PI / 2, -Math.PI / 2 + remain * Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawDizzyStars(ctx: CanvasRenderingContext2D, f: DuelFighter): void {
    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const a = this.time * 5.2 + (i * Math.PI * 2) / 3;
      const sx = f.x + Math.cos(a) * 32;
      const sy = f.y - 34 + Math.sin(a) * 10;
      ctx.fillStyle = '#ffe052';
      ctx.strokeStyle = '#6d4b18';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEvadeWind(ctx: CanvasRenderingContext2D, f: DuelFighter): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i += 1) {
      const y = f.y + i * 18;
      ctx.beginPath();
      ctx.moveTo(f.x - 16, y);
      ctx.lineTo(f.x - 52 * f.facing, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 绘制五条猪专属单球「赫」（猩红斥力球）与「苍」（苍蓝引力球）：
   * 位置、大小与吸引/排斥半径与 engine.ts `sampleLimitlessOrb` 完全同源。
   */
  private drawLimitlessOrb(ctx: CanvasRenderingContext2D, orb: LimitlessOrbPose): void {
    const x = orb.x;
    const y = orb.y;
    const t = this.time;

    if (orb.kind === 'red') {
      if (orb.phase === 'fade') return;
      ctx.save();
      if (orb.phase === 'charge') {
        const p = orb.progress;
        const r = orb.coreRadius;
        // 向内急剧压缩的赤红聚能环（清晰前摇预警）
        const ringR = 54 * (1 - p * 0.65);
        ctx.strokeStyle = `rgba(255, 76, 92, ${(0.45 + 0.5 * p).toFixed(3)})`;
        ctx.lineWidth = 2.6 + p * 2.2;
        ctx.beginPath();
        ctx.arc(x, y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // 压缩赤丝指向球心
        ctx.strokeStyle = `rgba(255, 160, 168, ${(0.55 + 0.4 * p).toFixed(3)})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i += 1) {
          const a = t * 5.2 + (i * Math.PI) / 3;
          const outer = ringR + 12;
          const inner = r * 0.9;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * outer, y + Math.sin(a) * outer);
          ctx.lineTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
          ctx.stroke();
        }

        const g = ctx.createRadialGradient(x, y, 2, x, y, r * 2.1);
        g.addColorStop(0, 'rgba(255, 252, 252, 0.98)');
        g.addColorStop(0.35, 'rgba(255, 92, 104, 0.92)');
        g.addColorStop(0.7, 'rgba(220, 24, 46, 0.56)');
        g.addColorStop(1, 'rgba(180, 10, 30, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 飞行中的单颗高能赤红斥力球
        const r = orb.coreRadius;
        const tailLen = 78;
        const tailX = x - orb.ux * tailLen;
        const tailY = y - orb.uy * tailLen;

        // 细长赤红彗星尾焰
        const trail = ctx.createLinearGradient(x, y, tailX, tailY);
        trail.addColorStop(0, 'rgba(255, 86, 98, 0.72)');
        trail.addColorStop(0.55, 'rgba(224, 24, 48, 0.32)');
        trail.addColorStop(1, 'rgba(180, 12, 32, 0)');
        ctx.strokeStyle = trail;
        ctx.lineWidth = r * 1.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        // 外层空间斥力扭曲环（向外推挤感）
        const pulse = 1 + Math.sin(t * 28) * 0.08;
        ctx.strokeStyle = 'rgba(255, 130, 140, 0.75)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(x, y, r * 1.48 * pulse, 0, Math.PI * 2);
        ctx.stroke();

        // 单颗猩红发光球体
        const g = ctx.createRadialGradient(x, y, 2, x, y, r * 2.25);
        g.addColorStop(0, 'rgba(255, 255, 255, 1)');
        g.addColorStop(0.24, 'rgba(255, 178, 184, 0.96)');
        g.addColorStop(0.48, 'rgba(242, 34, 58, 0.92)');
        g.addColorStop(0.76, 'rgba(196, 14, 38, 0.38)');
        g.addColorStop(1, 'rgba(160, 8, 28, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 2.25, 0, Math.PI * 2);
        ctx.fill();

        // 球壳锐利高光边
        ctx.strokeStyle = 'rgba(255, 224, 228, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.88, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // lp:blue — 单颗苍蓝引力奇点球
    ctx.save();
    if (orb.phase === 'charge') {
      const p = orb.progress;
      const r = orb.coreRadius;
      ctx.strokeStyle = `rgba(92, 184, 255, ${(0.45 + 0.45 * p).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        const a = -t * 6.5 + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(x, y, 42 * (1 - p * 0.55) + 8, a, a + 0.85);
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(x, y, 2, x, y, r * 2.1);
      g.addColorStop(0, 'rgba(235, 250, 255, 0.98)');
      g.addColorStop(0.35, 'rgba(72, 174, 255, 0.9)');
      g.addColorStop(0.7, 'rgba(24, 96, 232, 0.48)');
      g.addColorStop(1, 'rgba(16, 48, 180, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const fadeAlpha = orb.phase === 'fade' ? Math.max(0, 1 - orb.progress * 1.4) : 1;
      if (fadeAlpha <= 0.02) {
        ctx.restore();
        return;
      }
      ctx.globalAlpha = fadeAlpha;
      const scale = orb.phase === 'fade' ? Math.max(0.2, 1 - orb.progress * 0.75) : 1;
      const r = orb.coreRadius * scale;
      const fieldR = orb.fieldRadius;

      // 1. 外层清晰可读的引力牵引范围边界（玩家一眼看清吸引范围）
      if (orb.phase === 'active') {
        const fieldGrad = ctx.createRadialGradient(x, y, r, x, y, fieldR);
        fieldGrad.addColorStop(0, 'rgba(56, 152, 255, 0.22)');
        fieldGrad.addColorStop(0.6, 'rgba(42, 126, 255, 0.08)');
        fieldGrad.addColorStop(1, 'rgba(30, 96, 235, 0)');
        ctx.fillStyle = fieldGrad;
        ctx.beginPath();
        ctx.arc(x, y, fieldR, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.strokeStyle = 'rgba(118, 200, 255, 0.44)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 10]);
        ctx.lineDashOffset = t * 55;
        ctx.beginPath();
        ctx.arc(x, y, fieldR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 2. 向球心旋转吸入的 6 道苍蓝气流线（强化“吸引”观感）
        for (let i = 0; i < 6; i += 1) {
          const cycle = (t * 1.55 + i / 6) % 1;
          const distOuter = fieldR * (1 - cycle * 0.78);
          const distInner = Math.max(r * 0.85, distOuter - 42);
          const a0 = t * 2.8 + (i * Math.PI) / 3 + cycle * 1.25;
          const a1 = a0 + 0.52;
          ctx.strokeStyle = `rgba(156, 224, 255, ${(Math.sin(cycle * Math.PI) * 0.82).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a0) * distOuter, y + Math.sin(a0) * distOuter);
          ctx.quadraticCurveTo(
            x + Math.cos((a0 + a1) * 0.5 + 0.25) * ((distOuter + distInner) * 0.52),
            y + Math.sin((a0 + a1) * 0.5 + 0.25) * ((distOuter + distInner) * 0.52),
            x + Math.cos(a1) * distInner,
            y + Math.sin(a1) * distInner,
          );
          ctx.stroke();
        }
      }

      // 3. 单颗苍蓝发光引力球本体
      const g = ctx.createRadialGradient(x, y, 2, x, y, r * 2.35);
      g.addColorStop(0, 'rgba(235, 252, 255, 1)');
      g.addColorStop(0.24, 'rgba(118, 214, 255, 0.96)');
      g.addColorStop(0.5, 'rgba(32, 122, 255, 0.9)');
      g.addColorStop(0.78, 'rgba(18, 64, 210, 0.36)');
      g.addColorStop(1, 'rgba(10, 32, 160, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.35, 0, Math.PI * 2);
      ctx.fill();

      // 深邃奇点内核 + 亮青旋转弧
      ctx.fillStyle = 'rgba(14, 48, 138, 0.55)';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.48, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(196, 240, 255, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.92, t * 5, t * 5 + Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCastEffect(ctx: CanvasRenderingContext2D, ef: CastEffect): void {
    const t = ef.life / ef.maxLife;
    const alpha = Math.max(0, 1 - t);
    const dx = ef.to.x - ef.from.x;
    const dy = ef.to.y - ef.from.y;
    const dist = Math.max(120, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    switch (ef.move) {
      case 'lp:fire': {
        ctx.translate(ef.from.x, ef.from.y + 4);
        ctx.rotate(ang);
        const reach = Math.min(dist * 0.9, 360) * Math.min(1, t * 2.5);
        for (let i = 0; i < 6; i += 1) {
          const frac = i / 5;
          const wobble = Math.sin(t * 24 + i * 2 + ef.seed) * 14 * frac;
          const r = 24 + frac * 44;
          const g = ctx.createRadialGradient(frac * reach, wobble, 2, frac * reach, wobble, r);
          g.addColorStop(0, `rgba(255, 250, 200, ${alpha * 0.85})`);
          g.addColorStop(0.45, `rgba(255, 138, 42, ${alpha * 0.7})`);
          g.addColorStop(1, 'rgba(210, 48, 20, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(frac * reach, wobble, r, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'lp:squeal': {
        ctx.translate(ef.from.x, ef.from.y);
        ctx.rotate(ang);
        for (let i = 0; i < 3; i += 1) {
          const p = Math.max(0, t - i * 0.14);
          if (p <= 0) continue;
          const rad = 40 + p * Math.min(dist, 340);
          ctx.strokeStyle = i % 2 === 0 ? `rgba(255, 212, 92, ${(1 - p) * 0.95})` : `rgba(255, 128, 168, ${(1 - p) * 0.85})`;
          ctx.lineWidth = Math.max(2, 12 * (1 - p));
          ctx.beginPath();
          ctx.arc(0, 0, rad, -0.78, 0.78);
          ctx.stroke();
        }
        break;
      }
      case 'lp:railgun': {
        ctx.translate(ef.from.x, ef.from.y - 4);
        ctx.rotate(ang);
        const beamH = 30 * (1 - t * 0.7);
        // 外晕
        const g = ctx.createLinearGradient(0, -beamH, 0, beamH);
        g.addColorStop(0, 'rgba(46, 168, 230, 0)');
        g.addColorStop(0.5, `rgba(88, 216, 255, ${alpha * 0.95})`);
        g.addColorStop(1, 'rgba(46, 168, 230, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, -beamH * 1.4, dist + 80, beamH * 2.8);
        // 炽白核心
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.fillRect(0, -beamH * 0.34, dist + 80, beamH * 0.68);
        // 分叉闪电
        ctx.strokeStyle = `rgba(170, 240, 255, ${alpha})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let x = 24; x < dist + 40; x += 28) {
          ctx.lineTo(x, (Math.sin(x * 0.13 + ef.seed + t * 40) > 0 ? 1 : -1) * (10 + Math.random() * 14));
        }
        ctx.stroke();
        // 马赫环
        for (let i = 0; i < 3; i += 1) {
          ctx.strokeStyle = `rgba(255, 240, 175, ${alpha * 0.78})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(60 + i * (dist * 0.3), 0, 10 + t * 14, 34 + t * 24, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      case 'lp:sonic': {
        const px = ef.from.x + dx * Math.min(1, t * 1.45);
        const py = ef.from.y + dy * Math.min(1, t * 1.45);
        ctx.strokeStyle = `rgba(82, 232, 164, ${alpha * 0.85})`;
        ctx.lineWidth = 14 * alpha;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ef.from.x, ef.from.y);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.translate(px, py);
        ctx.rotate(t * 22);
        ctx.strokeStyle = `rgba(195, 255, 224, ${alpha})`;
        ctx.lineWidth = 7;
        for (let i = 0; i < 3; i += 1) {
          const a = (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, 48, a, a + 1.15);
          ctx.stroke();
        }
        break;
      }
      case 'lp:net': {
        ctx.globalCompositeOperation = 'source-over';
        const px = ef.from.x + dx * Math.min(1, t * 1.8);
        const arcY = -Math.sin(Math.min(1, t * 1.8) * Math.PI) * 110;
        const py = ef.from.y + dy * Math.min(1, t * 1.8) + arcY;
        const r = 24 + Math.min(1, t * 1.8) * 58;
        ctx.translate(px, py);
        ctx.strokeStyle = `rgba(220, 178, 102, ${Math.min(1, alpha * 1.4)})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = -3; i <= 3; i += 1) {
          ctx.beginPath();
          ctx.moveTo((i * r) / 3.5, -r * 0.56);
          ctx.lineTo((i * r) / 3.5, r * 0.56);
          ctx.moveTo(-r * 0.78, (i * r * 0.72) / 3.5);
          ctx.lineTo(r * 0.78, (i * r * 0.72) / 3.5);
          ctx.stroke();
        }
        break;
      }
      case 'lp:sandevistan': {
        const cols = ['#ff5e62', '#ffa630', '#ffe04a', '#52e07c', '#3bb9ff', '#b26bff'];
        for (let i = 0; i < cols.length; i += 1) {
          ctx.strokeStyle = cols[i];
          ctx.globalAlpha = alpha * 0.7;
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ef.from.x, ef.from.y - 25 + i * 10);
          ctx.lineTo(ef.from.x + dx * Math.min(1, t * 1.6), ef.from.y + dy * Math.min(1, t * 1.6) - 25 + i * 10);
          ctx.stroke();
        }
        break;
      }
      case 'lp:purple': {
        const progress = Math.min(1, Math.max(0, (t - 0.14) / 0.86));
        const px = ef.from.x + dx * progress;
        const py = ef.from.y + dy * progress;
        const radius = 34 + Math.sin(Math.min(1, t) * Math.PI) * 58;
        const g = ctx.createRadialGradient(px, py, radius * 0.1, px, py, radius * 1.5);
        g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        g.addColorStop(0.28, `rgba(235, 165, 255, ${alpha * 0.92})`);
        g.addColorStop(0.6, `rgba(148, 52, 224, ${alpha * 0.78})`);
        g.addColorStop(1, 'rgba(92, 16, 168, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, radius * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 118, 210, ${alpha * 0.85})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(px, py, radius * 1.12, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'act:tap':
      case 'act:toss': {
        ctx.translate(ef.to.x, ef.to.y);
        const r = (ef.move === 'act:toss' ? 68 : 42) * (0.4 + t * 0.9);
        ctx.strokeStyle = `rgba(255, 240, 178, ${alpha})`;
        ctx.lineWidth = ef.move === 'act:toss' ? 8 * alpha : 5 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  private hexAlpha(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
  }
}
