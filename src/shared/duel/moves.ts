import { DUEL_FPS, DUEL_FRAME_MS, type DuelAction, type DuelMoveDef, type DuelMoveId } from './types';
import {
  SANDEVISTAN_ACT_BLITZ_END,
  SANDEVISTAN_ACT_IGNITE,
  fireworkShellSchedule,
  railgunCoinMs,
  railgunDurationMsForCharge,
} from '../sonic';
import { meepoFightMs } from '../meepo';

/**
 * 固定技能区模式下，补刷按此顺序循环（便于逐招调试全部场地技能）。
 * 顺序对齐原版 LONG_PRESS_EFFECT_MODES（不含非战斗的 walk / burst，lp:blessing 为默认远程）。
 */
export const DUEL_ZONE_SEQUENCE: readonly DuelMoveId[] = [
  'lp:fire',
  'lp:candle',
  'lp:squeal',
  'lp:railgun',
  'lp:sonic',
  'lp:net',
  'lp:sandevistan',
  'lp:purple',
  'lp:laser',
  'lp:ram',
  'lp:herd',
  'lp:firework',
  'lp:meepo',
];

export const DUEL_BASIC_MOVES: readonly DuelMoveId[] = ['act:tap', 'act:toss'];

/** 默认远程攻击（长按自己猪原地蓄力释放，不在技能区时使用）：原版贴符（`lp:blessing`，非技能区池内）。 */
export const DUEL_DEFAULT_RANGED_MOVE: DuelMoveId = 'lp:blessing';
/** 群殴（lp:meepo）召唤的分身数（与原版特效层 count 一致；本体占 actor 0）。 */
export const DUEL_MEEPO_CLONES = 3;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * 帧表（60Hz）：
 * - 满蓄数值作为基准；各招的视觉时长、起手帧、活跃窗口均与原版桌面宠物长按特效共享同一套计算函数；
 * - 尾烟/裂纹/贴纸/礼花尾焰等纯残留特效按规范与角色收招解耦，不拖住角色行动。
 */
export const DUEL_MOVES: Record<DuelMoveId, DuelMoveDef> = {
  'act:tap': {
    id: 'act:tap',
    label: '轻攻前顶',
    glyph: '顶',
    kind: 'strike',
    startup: 7,
    active: 3,
    recovery: 10,
    hit: 4,
    block: -2,
    damage: 45,
    hint: '左键单击 · 最快轻招，可打断长按与投技',
  },
  'act:toss': {
    id: 'act:toss',
    label: '贴身顶飞',
    glyph: '飞',
    kind: 'throw',
    startup: 14,
    active: 3,
    recovery: 22,
    hit: 'knockdown',
    block: 'break',
    damage: 90,
    hint: '贴身左键长按 180ms · 破防击倒',
  },
  'lp:fire': {
    id: 'lp:fire',
    label: '喷火',
    glyph: '火',
    kind: 'strike',
    startup: 6,
    active: 74,
    recovery: 16,
    hit: 4,
    block: 2,
    damage: 28,
    zoneOnly: true,
    releaseMs: 1600,
    continuous: true,
    sustained: { ticks: 4, damage: 25, interval: 14 },
    hint: '原版 1.6s 龙息持续喷火（伤害与段数均随蓄力，满蓄 28+4×25=128，+2 被防，蓝火附加减速）',
  },
  'lp:candle': {
    id: 'lp:candle',
    label: '红蜡烛',
    glyph: '烛',
    kind: 'strike',
    startup: 8,
    active: 82,
    recovery: 6,
    hit: 4,
    block: 2,
    damage: 26,
    zoneOnly: true,
    releaseMs: 1600,
    continuous: true,
    // 常规飞行/喷射最多 1+3=4 段（26+3×22=92）；落点滞留火堆额外跳 2 段（每段 30，共 +60）。
    sustained: { ticks: 3, damage: 22, interval: 14, lingerTicks: 2, lingerDamage: 30 },
    hint: '原版 1.6s 红蜡烛喷焰 · 落点滞留火堆额外再烧 2 段（每段 30，+2 被防）',
  },
  'lp:squeal': {
    id: 'lp:squeal',
    label: '猪叫',
    glyph: '叫',
    kind: 'strike',
    startup: 8,
    active: 64,
    recovery: 12,
    hit: 4,
    block: 2,
    damage: 30,
    zoneOnly: true,
    releaseMs: 1400,
    continuous: true,
    sustained: { ticks: 4, damage: 19, interval: 11 },
    hint: '原版 1.4s 窄锥超声波 · 蓄力越久段数越多（单段伤害固定 30/19，满蓄 106，+2 被防）',
  },
  'lp:railgun': {
    id: 'lp:railgun',
    label: '超电磁炮',
    glyph: '炮',
    kind: 'strike',
    startup: 48,
    active: 6,
    recovery: 78,
    hit: 4,
    block: -14,
    damage: 220,
    zoneOnly: true,
    releaseMs: 2200,
    continuous: true,
    // 首次命中最大数字 220，之后高频持续跳伤（4F 一跳，段数随蓄力/时长增加，末跳击倒）。
    sustained: { ticks: 8, damage: 10, interval: 4, knockdown: true },
    hint: '原版 0.9–2.2s：抛硬币后主炮爆发（首跳大伤害 + 高频持续跳伤，末跳击倒，-14 被防）',
  },
  'lp:sonic': {
    id: 'lp:sonic',
    label: '旋转冲撞',
    glyph: '撞',
    kind: 'strike',
    startup: 2,
    active: 125,
    recovery: 17,
    hit: 'knockdown',
    block: -10,
    damage: 160,
    invuln: [1, 127],
    zoneOnly: true,
    releaseMs: 2400,
    rehit: { cooldown: 24, maxHits: 3, damageRatio: 0.4 },
    hint: '2.4s 重力弹跳飞行 + 0.28s 回位滑行（可重复撞到目标，后续命中 40% 伤害并同样击倒，-10 被防）',
  },
  'lp:net': {
    id: 'lp:net',
    label: '捕获网',
    glyph: '网',
    kind: 'throw',
    startup: 16,
    active: 4,
    recovery: 76,
    hit: 4,
    block: 'break',
    damage: 60,
    zoneOnly: true,
    releaseMs: 1600,
    pull: { stun: 42 },
    moveWhileAttacking: 'afterStartup',
    hint: '原版 1.0–1.6s 捕获网 · 网路径经过目标即捕获，收网破防拉近至两者中点 + 42F 控制，收网 14F 后发起者先行动（有利帧）',
  },
  'lp:sandevistan': {
    id: 'lp:sandevistan',
    label: '斯安维斯坦',
    glyph: '停',
    kind: 'strike',
    // 严格对齐原版 4 幕：0–14% 蓄势点火（17F）→ 14%–68% ease-in-out S/Z 轨迹突进（65F）→ 定格消散（38F）。
    startup: Math.round(SANDEVISTAN_ACT_IGNITE * 120),
    active: Math.round((SANDEVISTAN_ACT_BLITZ_END - SANDEVISTAN_ACT_IGNITE) * 120),
    recovery: 120 - Math.round(SANDEVISTAN_ACT_BLITZ_END * 120),
    hit: 'knockdown',
    block: -16,
    damage: 130,
    invuln: [1, Math.round(SANDEVISTAN_ACT_BLITZ_END * 120)],
    zoneOnly: true,
    releaseMs: 2000,
    hint: '原版 2.0s 时停轨迹突进：真猪隐身、视觉划过瞬间结算碰撞（-16 被防）',
  },
  'lp:purple': {
    id: 'lp:purple',
    label: '虚式「茈」',
    glyph: '茈',
    kind: 'strike',
    // 原版 4 幕：0–10% 压缩奇点（14F）→ 10–78% 紫球飞出 + 尾迹存在至 88%（113F）→ 坍缩收招（17F）。
    startup: 14,
    active: 113,
    recovery: 17,
    hit: 4,
    block: -18,
    damage: 100,
    zoneOnly: true,
    releaseMs: 2400,
    continuous: true,
    sustained: { ticks: 5, damage: 36, interval: 11, knockdown: true },
    pushPerHit: 46,
    hint: '原版 2.4s 虚式：紫球本体扫中首段 100 并沿光束推动眩晕，留在虚空尾迹内持续跳伤推退（全程硬直眩晕，末跳 KD；发射瞬间额外霸体 1 层）',
  },
  'lp:laser': {
    id: 'lp:laser',
    label: '镭射眼',
    glyph: '镭',
    kind: 'strike',
    startup: 4,
    active: 32,
    recovery: 6,
    hit: 2,
    block: -4,
    damage: 40,
    zoneOnly: true,
    releaseMs: 700,
    continuous: true,
    sustained: { ticks: 3, damage: 20, interval: 8 },
    hint: '原版 0.7s 双眼镭射光束 · 蓄力越久段数越多（单段伤害固定 40/20，满蓄 100，-4 被防）',
  },
  'lp:ram': {
    id: 'lp:ram',
    label: '碎屏冲撞',
    glyph: '碎',
    kind: 'strike',
    // 原版 playRamDash：0–120ms(8F) u³ 加速冲到落点 → 撞击瞬间爆发碎屏特效/音效/判定 → 320ms(19F) 反冲震颤 → 停在落点；裂纹留存 1.8s 不拖角色。
    startup: 8,
    active: 4,
    recovery: 24,
    hit: 'knockdown',
    block: -12,
    damage: 150,
    zoneOnly: true,
    releaseMs: 1800,
    hint: '原版冲撞：先冲到落点再爆碎屏与伤害，撞完停在落点（-12 被防）',
  },
  'lp:blessing': {
    id: 'lp:blessing',
    label: '贴符',
    glyph: '符',
    kind: 'strike',
    // 原版 runBlessing：0.4+0.12*charge 秒抛物线飞行落地判定；贴纸滞留 2.2s 不拖角色行动。
    startup: 31,
    active: 4,
    recovery: 16,
    hit: 4,
    block: 0,
    damage: 65,
    zoneOnly: true,
    releaseMs: 2200,
    hint: '默认原地蓄力远程 · 原版抛物线贴符落地命中（满蓄 65，+4 命中 / 被防 0）',
  },
  'lp:herd': {
    id: 'lp:herd',
    label: '猪群',
    glyph: '群',
    kind: 'strike',
    startup: 2,
    active: 140,
    recovery: 14,
    hit: 3,
    block: 0,
    damage: 26,
    zoneOnly: true,
    releaseMs: 2600,
    continuous: true,
    sustained: { ticks: 4, damage: 26, interval: 7 },
    hint: '原版 2.6s 猪群纵队涌过（浪头到达命中，数量与伤害随蓄力缩放，满蓄 26+4×26=130；松手即释放完毕，本体立即回正常状态，波次不被中断）',
  },
  'lp:firework': {
    id: 'lp:firework',
    label: '放烟花',
    glyph: '烟',
    kind: 'strike',
    // 严格按 fireworkShellSchedule(3, charge, 2800) 在每发礼花真实引爆帧触发伤害；尾焰飘散不拖角色。
    startup: 23,
    active: 56,
    recovery: 17,
    hit: 2,
    block: -6,
    damage: 40,
    zoneOnly: true,
    releaseMs: 2800,
    continuous: true,
    sustained: { ticks: 4, damage: 35, interval: 16 },
    hint: '原版 1–3 发礼花（按每发真实引爆拍点结算伤害）',
  },
  'lp:meepo': {
    id: 'lp:meepo',
    label: '群殴',
    glyph: '殴',
    kind: 'strike',
    // 严格按原版 4 阶段（0.33s 原地撒网 → 跑向 actor 0 → 忽悠分身按 meepoHitSchedule 围殴 → 0.22s 回位）。
    startup: 45,
    active: 100,
    recovery: 15,
    hit: 4,
    block: 1,
    damage: 18,
    zoneOnly: true,
    releaseMs: 2000,
    continuous: true,
    // 每拍固定伤害（不再按拍数摊分总伤）；命中回复造成伤害的 25%（洗劫）。
    sustained: { ticks: 11, damage: 14, interval: 8 },
    lifesteal: 0.25,
    hint: '原版米波四阶段群殴：每拍固定伤害（不随拍数摊分）+ 洗劫命中回血，拍数随蓄力档位',
  },
  'lp:red': {
    id: 'lp:red',
    label: '术式反转「赫」',
    glyph: '赫',
    kind: 'strike',
    startup: 26,
    active: 36,
    recovery: 28,
    hit: 'knockdown',
    block: -12,
    damage: 85,
    releaseMs: 1500,
    pushPerHit: 195,
    hint: '五条猪专属 · 凝聚并发射单颗赤红斥力球，命中触发排斥推飞（可侧闪/格挡反击）',
  },
  'lp:blue': {
    id: 'lp:blue',
    label: '术式顺转「苍」',
    glyph: '苍',
    kind: 'strike',
    startup: 24,
    active: 68,
    recovery: 26,
    hit: 4,
    block: -4,
    damage: 26,
    releaseMs: 1960,
    continuous: true,
    sustained: { ticks: 2, damage: 18, interval: 18 },
    hint: '五条猪专属 · 发出单颗苍蓝引力球，悬停并将附近对手持续吸向球心',
  },
};

export interface LimitlessOrbPose {
  kind: 'red' | 'blue';
  phase: 'charge' | 'active' | 'fade';
  x: number;
  y: number;
  /** 本帧与上一帧之间的上一点（用于高速红球扫掠防穿模）。 */
  prevX: number;
  prevY: number;
  progress: number;
  coreRadius: number;
  fieldRadius: number;
  ux: number;
  uy: number;
}

/**
 * 赫（lp:red）与苍（lp:blue）单球运动学真源：
 * 逻辑判定（engine.ts）与前景渲染（vfx.ts）共同采样此函数，保证单颗红/蓝球位置、半径、吸引/排斥完全一致。
 */
export function sampleLimitlessOrb(
  action: Extract<DuelAction, { kind: 'attack' }>,
  caster: { x: number; y: number; facing: 1 | -1 },
): LimitlessOrbPose | null {
  if (action.move !== 'lp:red' && action.move !== 'lp:blue') return null;
  const move = DUEL_MOVES[action.move];
  const startup = moveStartupForAction(move, action);
  const activeEnd = action.activeEndFrame ?? startup + move.active;
  const activeSpan = Math.max(1, activeEnd - startup);
  const total = moveTotalFramesForAction(move, action);
  const ux = action.aimX ?? action.castFacing ?? caster.facing;
  const uy = action.aimY ?? 0;
  const castX = action.castX ?? caster.x;
  const castY = action.castY ?? caster.y;
  const ox = castX + ux * 58;
  const oy = castY + uy * 24 - 8;

  if (action.move === 'lp:red') {
    const maxTravel = 490;
    const posAt = (f: number): { x: number; y: number } => {
      if (f <= startup) return { x: ox, y: oy };
      const t = clamp((f - startup) / activeSpan, 0, 1);
      const travel = maxTravel * (0.22 * t + 0.78 * Math.pow(t, 0.86));
      return { x: ox + ux * travel, y: oy + uy * travel };
    };
    if (action.frame <= startup) {
      const p = clamp(action.frame / Math.max(1, startup), 0, 1);
      return {
        kind: 'red',
        phase: 'charge',
        x: ox,
        y: oy,
        prevX: ox,
        prevY: oy,
        progress: p,
        coreRadius: 10 + 18 * p,
        fieldRadius: 68,
        ux,
        uy,
      };
    }
    const cur = posAt(action.frame);
    const prev = posAt(Math.max(startup, action.frame - 1));
    if (action.resolved || action.blocked || action.frame > activeEnd) {
      return {
        kind: 'red',
        phase: 'fade',
        x: cur.x,
        y: cur.y,
        prevX: prev.x,
        prevY: prev.y,
        progress: clamp((action.frame - activeEnd) / Math.max(1, total - activeEnd), 0, 1),
        coreRadius: 26,
        fieldRadius: 68,
        ux,
        uy,
      };
    }
    return {
      kind: 'red',
      phase: 'active',
      x: cur.x,
      y: cur.y,
      prevX: prev.x,
      prevY: prev.y,
      progress: clamp((action.frame - startup) / activeSpan, 0, 1),
      coreRadius: 28,
      fieldRadius: 68,
      ux,
      uy,
    };
  }

  // lp:blue — 单颗苍蓝引力球：前摇在身前凝聚，随后平缓飞出 120..330px 并悬停吸引对手
  const aimDist =
    action.targetX !== undefined && action.targetY !== undefined
      ? Math.hypot(action.targetX - ox, action.targetY - oy)
      : 260;
  const hoverDist = clamp(aimDist, 120, 330);
  const posAtBlue = (f: number): { x: number; y: number } => {
    if (f <= startup) return { x: ox, y: oy };
    const t = clamp((f - startup) / activeSpan, 0, 1);
    const glide = clamp(t / 0.38, 0, 1);
    const ease = 1 - Math.pow(1 - glide, 3);
    const dist = hoverDist * ease;
    return { x: ox + ux * dist, y: oy + uy * dist };
  };
  if (action.frame <= startup) {
    const p = clamp(action.frame / Math.max(1, startup), 0, 1);
    return {
      kind: 'blue',
      phase: 'charge',
      x: ox,
      y: oy,
      prevX: ox,
      prevY: oy,
      progress: p,
      coreRadius: 10 + 20 * p,
      fieldRadius: 185,
      ux,
      uy,
    };
  }
  const cur = posAtBlue(action.frame);
  const prev = posAtBlue(Math.max(startup, action.frame - 1));
  if (action.blocked || action.frame > activeEnd) {
    return {
      kind: 'blue',
      phase: 'fade',
      x: cur.x,
      y: cur.y,
      prevX: prev.x,
      prevY: prev.y,
      progress: clamp((action.frame - activeEnd) / Math.max(1, total - activeEnd), 0, 1),
      coreRadius: 30,
      fieldRadius: 185,
      ux,
      uy,
    };
  }
  return {
    kind: 'blue',
    phase: 'active',
    x: cur.x,
    y: cur.y,
    prevX: prev.x,
    prevY: prev.y,
    progress: clamp((action.frame - startup) / activeSpan, 0, 1),
    coreRadius: 30,
    fieldRadius: 185,
    ux,
    uy,
  };
}

export function isDuelMoveId(value: unknown): value is DuelMoveId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(DUEL_MOVES, value);
}

/** 蓄力比例对应的伤害倍率：常驻动作、满蓄虚式、蓄力只涨段数的镭射眼/猪叫固定 1.0，其余可提前松手招式按 0.5 + 0.5*charge 平滑缩放。 */
export function duelChargeDamageScale(moveId: DuelMoveId, charge: number): number {
  if (
    moveId === 'act:tap' ||
    moveId === 'act:toss' ||
    moveId === 'lp:purple' ||
    moveId === 'lp:laser' ||
    moveId === 'lp:squeal'
  ) {
    return 1;
  }
  const c = clamp(Number.isFinite(charge) ? charge : 1, 0.25, 1);
  return 0.5 + 0.5 * c;
}

/**
 * 本次蓄力下的持续跳数（满蓄基准 `move.sustained.ticks`）：
 * 蓄力相关多段招式（喷火/红蜡烛/猪叫/镭射眼/电磁炮/猪群）按蓄力比例线性缩放段数（至少 1 跳）；虚式固定。
 */
export function sustainTicksForCharge(move: DuelMoveDef, charge: number): number {
  const sustain = move.sustained;
  if (!sustain || sustain.ticks <= 0) return 0;
  switch (move.id) {
    case 'lp:fire':
    case 'lp:candle':
    case 'lp:squeal':
    case 'lp:laser':
    case 'lp:railgun':
    case 'lp:herd': {
      const c = clamp(Number.isFinite(charge) ? charge : 1, 0.25, 1);
      return Math.max(1, Math.round(sustain.ticks * c));
    }
    default:
      return sustain.ticks;
  }
}

/** 计算给定蓄力下缩放后的单段伤害（至少 1）。 */
export function scaleDuelDamage(moveId: DuelMoveId, baseDamage: number, charge: number): number {
  return Math.max(1, Math.round(baseDamage * duelChargeDamageScale(moveId, charge)));
}

/** 原版捕获网总时长公式（对齐 src/overlay/net-fx.ts resolveNetDurationMs）。 */
export function duelNetDurationMs(charge: number): number {
  const c = clamp(Number.isFinite(charge) ? charge : 1, 0, 1);
  return clamp(Math.round(1600 * (0.65 + 0.35 * c)), 800, 1600);
}

/**
 * 视觉层（overlayFx.execute）与逻辑引擎共享的单一时长真源（ms）。
 * 返回值直接作为 `overlayFx.execute({ durationMs })` 的入参（`lp:net` 传基准 1600 由 net-fx 内部按同一公式缩放）。
 */
export function duelMoveFxDurationMs(moveId: DuelMoveId, charge: number): number {
  const c = clamp(Number.isFinite(charge) ? charge : 1, 0.25, 1);
  switch (moveId) {
    case 'lp:fire':
      return Math.round(900 + 700 * c);
    case 'lp:candle':
      return Math.round(960 + 640 * c);
    case 'lp:squeal':
      return Math.round(800 + 600 * c);
    case 'lp:railgun':
      return railgunDurationMsForCharge(2200, c);
    case 'lp:sonic':
      return Math.round(2400 * (0.55 + 0.45 * c));
    case 'lp:net':
      return duelNetDurationMs(c);
    case 'lp:sandevistan':
      return 2000;
    case 'lp:purple':
      return 2400;
    case 'lp:laser':
      return Math.round(450 + 250 * c);
    case 'lp:ram':
      return 1800;
    case 'lp:blessing':
      return 2200;
    case 'lp:herd':
      return 2600;
    case 'lp:firework':
      return 2800;
    case 'lp:meepo':
      return meepoFightMs(2000, c);
    default:
      return Math.round((moveTotalFrames(DUEL_MOVES[moveId]) / DUEL_FPS) * 1000);
  }
}

/** 招式基准总帧（满蓄帧数条/规范用）。 */
export function moveTotalFrames(move: DuelMoveDef): number {
  return move.startup + move.active + move.recovery;
}

/** 当前蓄力比例下的逻辑总帧数（与视觉时长严格同步）。 */
export function moveTotalFramesForCharge(move: DuelMoveDef, charge: number): number {
  const c = clamp(Number.isFinite(charge) ? charge : 1, 0.25, 1);
  switch (move.id) {
    case 'act:tap':
    case 'act:toss':
    case 'lp:sandevistan':
    case 'lp:purple':
    case 'lp:ram':
    case 'lp:herd':
    case 'lp:red':
    case 'lp:blue':
      return moveTotalFrames(move);
    case 'lp:blessing': {
      const flightF = Math.round((0.4 + 0.12 * c) * DUEL_FPS);
      return flightF + move.active + move.recovery;
    }
    case 'lp:firework': {
      const sched = fireworkShellSchedule(3, c, 2800);
      const last = sched[sched.length - 1];
      const lastDetMs = last ? last.delayMs + last.ascentMs : 500;
      return Math.max(48, Math.round(Math.min(2800, lastDetMs + 580) / DUEL_FRAME_MS));
    }
    case 'lp:sonic': {
      const flightFrames = Math.max(30, Math.round((duelMoveFxDurationMs('lp:sonic', c) - 280) / DUEL_FRAME_MS));
      return move.startup + flightFrames + 17;
    }
    case 'lp:fire':
    case 'lp:candle':
    case 'lp:squeal':
    case 'lp:railgun':
    case 'lp:net':
    case 'lp:laser':
      return Math.max(24, Math.round(duelMoveFxDurationMs(move.id, c) / DUEL_FRAME_MS));
    case 'lp:meepo':
      return Math.max(60, Math.round((500 + meepoFightMs(2000, c) + 220) / DUEL_FRAME_MS));
  }
}

/** 获取本次攻击动作实际使用的总帧数（优先使用起手时锁定的 dynamic `totalFrames`）。 */
export function moveTotalFramesForAction(
  move: DuelMoveDef,
  action: Extract<DuelAction, { kind: 'attack' }>,
): number {
  return action.totalFrames ?? moveTotalFramesForCharge(move, action.charge ?? 1);
}

/** 获取本次攻击动作实际使用的起手帧数（优先使用动态 `startupFrames`）。 */
export function moveStartupForAction(
  move: DuelMoveDef,
  action: Extract<DuelAction, { kind: 'attack' }>,
): number {
  return action.startupFrames ?? move.startup;
}

/** 动态计算起手帧（用于 `lp:railgun` 硬币抛起、`lp:net` 抛网飞行、`lp:blessing` 贴符飞行、`lp:squeal` 吸气）。 */
export function dynamicMoveStartupFrames(moveId: DuelMoveId, charge: number, dist: number): number {
  const c = clamp(Number.isFinite(charge) ? charge : 1, 0.25, 1);
  switch (moveId) {
    case 'lp:railgun': {
      const fxMs = duelMoveFxDurationMs('lp:railgun', c);
      return Math.max(12, Math.round(railgunCoinMs(fxMs) / DUEL_FRAME_MS));
    }
    case 'lp:net': {
      const flightMs = clamp(Math.round(220 + dist * 0.14), 220, 320);
      return Math.max(10, Math.round(flightMs / DUEL_FRAME_MS));
    }
    case 'lp:blessing': {
      return Math.max(16, Math.round((0.4 + 0.12 * c) * DUEL_FPS));
    }
    case 'lp:squeal': {
      const totalSec = duelMoveFxDurationMs('lp:squeal', c) / 1000;
      const tIgnite = Math.min(0.14, Math.max(0.065, totalSec * 0.1));
      return Math.max(4, Math.round(tIgnite * DUEL_FPS));
    }
    default:
      return DUEL_MOVES[moveId].startup;
  }
}

/** 当前 1 基帧是否处于判定（Active）窗口（支持动作级动态 startup / activeEndFrame）。 */
export function isMoveActiveFrame(
  move: DuelMoveDef,
  frame: number,
  action?: Extract<DuelAction, { kind: 'attack' }>,
): boolean {
  const startup = action ? moveStartupForAction(move, action) : move.startup;
  const end = action?.activeEndFrame ?? startup + move.active;
  return frame > startup && frame <= end;
}

/** 当前 1 基帧是否处于无敌帧窗口。 */
export function isMoveInvulnFrame(move: DuelMoveDef, frame: number): boolean {
  return !!move.invuln && frame >= move.invuln[0] && frame <= move.invuln[1];
}
