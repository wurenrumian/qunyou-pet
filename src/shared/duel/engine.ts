import {
  DUEL_ARENA_HEIGHT,
  DUEL_ARENA_WIDTH,
  DUEL_BARRIER_CD_FRAMES,
  DUEL_BARRIER_EXPLODE_RADIUS,
  DUEL_BARRIER_MAX_ABSORB,
  DUEL_BARRIER_MAX_CHARGE_FRAMES,
  DUEL_BARRIER_MAX_DURATION_FRAMES,
  DUEL_BARRIER_MIN_ABSORB,
  DUEL_BARRIER_MIN_CHARGE_FRAMES,
  DUEL_BARRIER_MIN_DURATION_FRAMES,
  DUEL_BARRIER_REFLECT_RATIO,
  DUEL_DEFAULT_CONFIG,
  DUEL_EVADE_DISTANCE,
  DUEL_DUMMY_CAST_CHARGE,
  DUEL_EVADE_MAX_CHARGES,
  DUEL_EVADE_RECHARGE_FAST_FRAMES,
  DUEL_EVADE_RECHARGE_LONG_FRAMES,
  DUEL_EVADE_TOTAL_FRAMES,
  DUEL_EVADE_WINDOW_FRAMES,
  DUEL_FPS,
  DUEL_FRAME_MS,
  DUEL_FX_UNIT,
  DUEL_HEAVY_ARMOR_BREAK,
  DUEL_KNOCKDOWN_FRAMES,
  DUEL_NET_REEL_FRAMES,
  DUEL_MARGIN_X,
  DUEL_MAX_HP,
  DUEL_MAX_Y,
  DUEL_MEEPO_LAUNCH_ARMOR_HITS,
  DUEL_MELEE_RANGE,
  DUEL_MIN_Y,
  DUEL_MOVE_SPEED,
  DUEL_PIG_OFFSET_Y,
  DUEL_PURPLE_LAUNCH_ARMOR_HITS,
  DUEL_SLOW_FRAMES,
  DUEL_SLOW_MULTIPLIER,
  DUEL_SONIC_GRAVITY,
  DUEL_SONIC_MAX_BOUNCES,
  DUEL_SONIC_MIN_BOUNCE_SPEED,
  DUEL_SONIC_RETURN_SEC,
  DUEL_SPIN_CD_FRAMES,
  DUEL_SPIN_FRAMES,
  DUEL_START_X,
  DUEL_START_Y,
  DUEL_TAP_CD_FRAMES,
  DUEL_TAP_RANGE,
  DUEL_TOSS_CD_FRAMES,
  DUEL_TRADE_HITSTUN_FRAMES,
  DUEL_ZONE_ALL_POINTS,
  DUEL_ZONE_ARMOR_HITS,
  DUEL_ZONE_COUNT,
  DUEL_ZONE_FIXED_POINTS,
  DUEL_ZONE_MAX_X,
  DUEL_ZONE_MAX_Y,
  DUEL_ZONE_MIN_GAP,
  DUEL_ZONE_MIN_X,
  DUEL_ZONE_MIN_Y,
  DUEL_ZONE_REFILL_FRAMES,
  duelZoneHitRadius,
  type DuelAction,
  type DuelConfig,
  type DuelEvent,
  type DuelFighter,
  type DuelFighterTraits,
  type DuelMoveDef,
  type DuelMoveId,
  type DuelPoint,
  type DuelSide,
  type DuelState,
  type DuelZone,
} from './types';
import {
  DUEL_DEFAULT_RANGED_MOVE,
  DUEL_MEEPO_CLONES,
  DUEL_MOVES,
  DUEL_ZONE_SEQUENCE,
  duelMoveFxDurationMs,
  dynamicMoveStartupFrames,
  isMoveActiveFrame,
  isMoveInvulnFrame,
  moveStartupForAction,
  moveTotalFramesForAction,
  moveTotalFramesForCharge,
  sampleLimitlessOrb,
  scaleDuelDamage,
  sustainTicksForCharge,
} from './moves';
import { DummyAI } from './dummy-ai';
import { clearAdvantage, hitStun, recordAdvantage, recoveryFrames } from './reactions';
import {
  SANDEVISTAN_ACT_BLITZ_END,
  SANDEVISTAN_ACT_IGNITE,
  buildSandevistanPath,
  fireworkShellSchedule,
  sampleSandevistanPath,
  sonicChargeOmega,
  sonicLaunchSpeed,
  type SandevistanPath,
} from '../sonic';
import {
  MEEPO_HIT_JUMP_MS,
  MEEPO_RETURN_MS,
  meepoFightLayout,
  meepoFightMs,
  meepoHitSchedule,
  meepoOpeningTimeline,
} from '../meepo';

/** 原版 sandevistan-fx.ts 内部叠加在 payload.origin.y 上的微调偏移（PET_SVG_OFFSET_Y = -4）。 */
const SANDE_SVG_OFFSET_Y = -4;
/** 碎屏冲撞原版冲刺与反冲震颤帧数（DASH_MS = 120ms ≈ 8F, SHAKE_MS = 320ms ≈ 19F）。 */
const RAM_DASH_FRAMES = 8;
const RAM_SHAKE_FRAMES = 19;

type AttackAction = Extract<DuelAction, { kind: 'attack' }>;

type Outcome =
  | { kind: 'whiff'; reason: 'evade' | 'invuln' | 'knockdown' | 'immune' }
  | { kind: 'autoGuard' }
  | { kind: 'block'; stun: number }
  | { kind: 'absorb'; damage: number }
  | {
      kind: 'hit';
      damage: number;
      knockdown: boolean;
      stun: number;
      armor?: boolean;
      armorCost?: number;
      barrierBreak?: boolean;
      fireResisted?: boolean;
    };

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** 点 (px, py) 到线段 (ax, ay)-(bx, by) 的最短距离。 */
function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function unitVec(dx: number, dy: number, fallbackX: number): DuelPoint {
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 1e-3) return { x: fallbackX, y: 0 };
  return { x: dx / len, y: dy / len };
}

/** 与原版 overlay 特效完全一致的嘴部发射点（视觉坐标系）。 */
function mouthStartVis(originVis: DuelPoint, facing: 1 | -1, unit: number): DuelPoint {
  const u = clamp(unit, 0.55, 1.4);
  return {
    x: originVis.x + facing * 60 * u,
    y: originVis.y + 20 * u,
  };
}

/** 与原版 fire-fx.ts `candlePose` 完全一致的烛芯发射点（视觉坐标系）。 */
function candleWickVis(
  originVis: DuelPoint,
  targetVis: DuelPoint,
  facing: 1 | -1,
  unit: number,
  charge: number,
): DuelPoint {
  const u = clamp(unit, 0.55, 1.4);
  const c = clamp(charge, 0, 1);
  const ms = mouthStartVis(originVis, facing, u);
  const dir = unitVec(targetVis.x - ms.x, targetVis.y - ms.y, facing);
  const cx = originVis.x + facing * 68 * u + dir.x * 7 * u;
  const cy = originVis.y + 24 * u + dir.y * 5 * u;
  const deg = clamp(dir.x * 13 + dir.y * 7, -22, 22);
  const size = clamp((44 + 8 * c) * u, 26, 58);
  const rad = (deg * Math.PI) / 180;
  const wickDist = size * 0.31;
  return {
    x: cx + Math.sin(rad) * wickDist,
    y: cy - Math.cos(rad) * wickDist,
  };
}

/** 与原版 longpress.ts `railgunLaunchPoint` 完全一致的硬币发射点（视觉坐标系）。 */
function railgunLaunchVis(originVis: DuelPoint, facing: 1 | -1, unit: number): DuelPoint {
  const u = clamp(unit, 0.55, 1.4);
  return {
    x: originVis.x + facing * 96 * u,
    y: originVis.y - 6 * u,
  };
}

/** 与原版 laser-fx.ts 双眼偏移完全一致的双眼中点（视觉坐标系）。 */
function laserEyesMidVis(originVis: DuelPoint, facing: 1 | -1, unit: number): DuelPoint {
  return {
    x: originVis.x + facing * 38.5 * unit,
    y: originVis.y - 5.15 * unit,
  };
}

function createFighter(x: number, y: number, facing: 1 | -1, traits?: DuelFighterTraits): DuelFighter {
  return {
    hp: DUEL_MAX_HP,
    x,
    y,
    facing,
    action: { kind: 'idle' },
    herdWave: null,
    detachedAttacks: [],
    evadeCharges: traits?.evadeMaxCharges ?? DUEL_EVADE_MAX_CHARGES,
    evadeCooldown: 0,
    evadeCooldownTotal: 0,
    barrierCooldown: 0,
    spinCooldown: 0,
    tapCooldown: 0,
    tossCooldown: 0,
    slowFrames: 0,
    aura: 'none',
    auraFrames: 0,
    auraAdvantage: 0,
    lastAdvantage: null,
    lastMove: null,
    zoneCharging: false,
    zoneArmor: 0,
    autoGuardCooldown: traits?.autoGuardInitialFrames ?? 0,
  };
}

function createInitialState(config: DuelConfig): DuelState {
  const playerFacing: 1 | -1 = DUEL_START_X.player <= DUEL_START_X.dummy ? 1 : -1;
  return {
    frame: 0,
    player: createFighter(DUEL_START_X.player, DUEL_START_Y, playerFacing, config.playerTraits),
    dummy: createFighter(DUEL_START_X.dummy, DUEL_START_Y, playerFacing === 1 ? -1 : 1, config.dummyTraits),
    zones: [],
    stageHazard: null,
    config: { ...config },
    over: null,
  };
}

/**
 * 60Hz 轻量帧数引擎（Phase 0 木桩测试场，2D 平面走位）。
 * 规则见 tmp/docs/plans/duel-move-frame-spec.md。
 */
export class DuelEngine {
  state: DuelState;
  /** 本帧（自上次 tick 起）产生的事件，渲染层取走后自行清空。 */
  events: DuelEvent[] = [];

  private nextZoneId = 1;
  private nextHazardId = 1;
  private nextHazardFrame = 240;
  private nextRefillFrame = DUEL_ZONE_REFILL_FRAMES;
  private fixedCursor = 0;
  private playerTarget: DuelPoint | null = null;
  /** 键盘方向移动（WASD）：归一化方向向量；与点地目的地互斥，后输入的一方生效。 */
  private playerMoveDir: DuelPoint | null = null;
  /** 攻击追踪意图：远点敌猪后持续走向敌猪实时位置，进入 tap 判定距离自动普攻一次（点地/出招/闪避取消）。 */
  private playerAttackChase = false;
  private playerHoldStill = false;
  /** 玩家当前蓄力招式与进度（由 UI 层经 setPlayerCharge 注入；供反应模式预备段观测）。 */
  private playerChargeMove: DuelMoveId | null = null;
  private playerChargeRatio: number | null = null;
  private playerGuardHeld = false;
  private playerBarrierHeld = false;
  private buffered: { kind: 'tap' | 'evade' | 'barrier'; until: number; guide?: DuelPoint | null } | null = null;
  private dummyWalking = false;
  /** 拖动木桩定位中（技能模式）：AI 暂停，松开恢复。 */
  private dummyDragHold = false;
  private dummyAI = new DummyAI();
  /** 本轮咏唱已发放的额外霸体，受击消耗后不补发。 */
  private purpleArmorGranted: Record<DuelSide, number> = { player: 0, dummy: 0 };

  /** 木桩是否正在顶飞蓄势（渲染层显示起手预警）。 */
  get dummyTossWindup(): boolean {
    return this.dummyAI.isTossWindup();
  }

  /** 木桩是否正在技能连发蓄力中（渲染层显示蓄力预警姿态）。 */
  get dummySpamCharging(): boolean {
    return this.dummyAI.isSpamCharging();
  }

  /** 木桩当前蓄力进度 0..1（无蓄力时 null；技能连发/站区蓄力/顶飞蓄势共用），供渲染层显示头顶进度条。 */
  get dummyChargeRatio(): number | null {
    return this.dummyAI.chargeRatio();
  }

  /** Boss 是否进入二阶段认真态（HP ≤ 45% 且正在挑战群友猪）。 */
  get dummyPhase2(): boolean {
    return Boolean(this.state.config.dummyTraits?.characterId) && this.state.dummy.hp <= DUEL_MAX_HP * 0.45;
  }

  constructor(config: Partial<DuelConfig> = {}) {
    this.state = createInitialState({ ...DUEL_DEFAULT_CONFIG, ...config });
    // 技能模式固定使用测试场（全招常驻地标），不随区域设置变化。
    if (this.state.config.dummyMode === 'spam') this.state.config.zoneMode = 'all';
    this.spawnInitialZones();
  }

  reset(): void {
    const config = { ...this.state.config };
    this.state = createInitialState(config);
    this.events = [];
    this.nextZoneId = 1;
    this.nextHazardId = 1;
    this.nextHazardFrame = 240;
    this.fixedCursor = 0;
    this.playerTarget = null;
    this.playerMoveDir = null;
    this.playerAttackChase = false;
    this.dummyDragHold = false;
    this.purpleArmorGranted.player = 0;
    this.purpleArmorGranted.dummy = 0;
    this.playerHoldStill = false;
    this.playerChargeMove = null;
    this.playerChargeRatio = null;
    this.playerGuardHeld = false;
    this.playerBarrierHeld = false;
    this.buffered = null;
    this.dummyAI.reset();
    this.spawnInitialZones();
  }

  /** 设置拖动木桩定位冻结（技能模式拖木桩时 AI 暂停并清当前蓄力，松开恢复）。 */
  setDummyDragHold(active: boolean): void {
    this.dummyDragHold = active;
    if (active) this.dummyAI.reset();
  }

  configure(patch: Partial<DuelConfig>): void {
    const prevZoneMode = this.state.config.zoneMode;
    const prevDummyMode = this.state.config.dummyMode;
    const next: Partial<DuelConfig> = { ...patch };
    // 技能模式固定测试场：切入技能模式或期间改区域都强制 all。
    if ((patch.dummyMode ?? this.state.config.dummyMode) === 'spam') next.zoneMode = 'all';
    this.state.config = { ...this.state.config, ...next };
    // 切换对手模式：清掉旧 AI 的蓄势/冷却计数，并把残留的防御/屏障蓄力姿态落回 idle（避免切模式后顶着旧预警静止）。
    if (next.dummyMode !== undefined && next.dummyMode !== prevDummyMode) {
      this.dummyAI.reset();
      const d = this.state.dummy.action.kind;
      if (d === 'guard' || d === 'guardPrep') this.state.dummy.action = { kind: 'idle' };
    }
    if (next.zoneMode !== undefined && next.zoneMode !== prevZoneMode) {
      this.state.zones = [];
      this.fixedCursor = 0;
      this.spawnInitialZones();
    }
    if ('playerTraits' in next) {
      if (this.state.frame === 0) this.state.player.autoGuardCooldown = next.playerTraits?.autoGuardInitialFrames ?? 0;
      const maxE = this.evadeMaxChargesFor('player');
      if (this.state.player.evadeCooldown === 0) this.state.player.evadeCharges = maxE;
      else this.state.player.evadeCharges = Math.min(this.state.player.evadeCharges, maxE);
    }
    if ('dummyTraits' in next) {
      const maxE = this.evadeMaxChargesFor('dummy');
      if (this.state.dummy.evadeCooldown === 0) this.state.dummy.evadeCharges = maxE;
      else this.state.dummy.evadeCharges = Math.min(this.state.dummy.evadeCharges, maxE);
    }
  }

  private fighterTraits(side: DuelSide): DuelFighterTraits | undefined {
    return side === 'player' ? this.state.config.playerTraits : this.state.config.dummyTraits;
  }

  private evadeMaxChargesFor(side: DuelSide): number {
    return Math.max(1, this.fighterTraits(side)?.evadeMaxCharges ?? DUEL_EVADE_MAX_CHARGES);
  }

  private evadeRechargeFrames(side: DuelSide, missing: number): number {
    const traits = this.fighterTraits(side);
    if (missing === 1) return traits?.evadeFastCooldownFrames ?? DUEL_EVADE_RECHARGE_FAST_FRAMES;
    const double = traits?.evadeLongCooldownFrames ?? DUEL_EVADE_RECHARGE_LONG_FRAMES;
    return missing === 2 ? double : Math.round(double * 1.25);
  }

  /* ---------------- 玩家输入 ---------------- */

  /** 点地移动（Dota 式）：设置目的地点，猪走到即停；null = 取消移动。点地会覆盖键盘方向移动。 */
  setMoveTarget(point: DuelPoint | null): void {
    this.buffered = null;
    this.playerAttackChase = false;
    this.playerTarget = point ? { ...point } : null;
    if (point !== null) this.playerMoveDir = null;
    if (point !== null && this.state.player.action.kind === 'guardPrep') {
      this.playerBarrierHeld = false;
      this.state.player.action = { kind: 'idle' };
    }
  }

  /** 键盘方向移动（WASD）：传入方向向量（内部归一化）；null = 松开停止。非空时取消点地目的地与攻击追击。 */
  setPlayerMoveDir(dir: DuelPoint | null): void {
    if (dir === null) {
      this.playerMoveDir = null;
      return;
    }
    const len = Math.hypot(dir.x, dir.y);
    if (len < 1e-3) {
      this.playerMoveDir = null;
      return;
    }
    this.playerMoveDir = { x: dir.x / len, y: dir.y / len };
    this.playerTarget = null;
    this.playerAttackChase = false;
  }

  /** 蓄力/瞄准期间原地站定（不清除已点地目的地，蓄力结束/出招结束后继续走）。 */
  setHoldStill(active: boolean): void {
    this.playerHoldStill = active;
    if (active) this.buffered = null;
    if (active && this.state.player.action.kind === 'guardPrep') {
      this.playerBarrierHeld = false;
      this.state.player.action = { kind: 'idle' };
    }
  }

  /** 注入玩家当前蓄力状态（UI 层在蓄力开始/进行/取消时调用；传 null 表示不在蓄力）。 */
  setPlayerCharge(move: DuelMoveId | null, ratio: number | null = null): void {
    this.playerChargeMove = move;
    this.playerChargeRatio = move === null ? null : ratio;
  }

  /** 单槽预输入只等待即将结束的锁定；不缩短动作、不提前扣充能。 */
  private requestInput(kind: 'tap' | 'evade' | 'barrier', guide?: DuelPoint | null, queued = false): boolean {
    const { player: p, over, frame } = this.state;
    if (over) return false;
    const a = p.action;
    const chain = kind === 'evade' && a.kind === 'evade';
    const lock = chain ? Math.max(0, DUEL_EVADE_WINDOW_FRAMES + 1 - a.frame) : recoveryFrames(a);
    const cd = kind === 'tap' ? p.tapCooldown : kind === 'barrier' ? p.barrierCooldown : p.evadeCharges ? 0 : p.evadeCooldown;
    const delay = Math.max(lock, cd);
    const window = chain ? 5 : kind === 'tap' ? 7 : 6;
    if (delay > window || (delay > 0 && (queued || this.playerHoldStill))) return false;
    if (this.playerAttackChase) {
      this.playerAttackChase = false;
      this.playerTarget = null;
    }
    this.buffered = null;
    if (delay > 0) {
      this.buffered = { kind, until: frame + window, guide: guide && { ...guide } };
      return true;
    }
    if (this.playerHoldStill) {
      this.setHoldStill(false);
      this.setPlayerCharge(null);
    }
    if (kind === 'tap') {
      this.startMove('player', 'act:tap');
    } else if (kind === 'evade') {
      this.startEvade('player', guide);
    } else {
      this.playerBarrierHeld = true;
      p.action = { kind: 'guardPrep', frames: 0, ready: false };
      this.events.push({ type: 'barrierTick', side: 'player', progress: 0, ratio: 0 });
    }
    return true;
  }

  private consumeInput(): void {
    const input = this.buffered;
    if (!input) return;
    const { player, dummy, frame } = this.state;
    if (frame > input.until || (input.kind === 'tap' && this.distanceBetween(player, dummy) > DUEL_TAP_RANGE)) {
      this.buffered = null;
      return;
    }
    this.requestInput(input.kind, input.guide, true);
  }

  /** 远点追击；近点只缓存一次轻攻，不在脱离攻击距离后追着补招。 */
  playerTap(): void {
    const s = this.state;
    if (s.over) return;
    if (this.distanceBetween(s.player, s.dummy) > DUEL_TAP_RANGE) {
      this.buffered = null;
      this.playerAttackChase = true;
      return;
    }
    this.requestInput('tap');
  }

  /**
   * 左键长按释放：站技能区优先放招；其次（长按自己猪）默认远程攻击（贴符）；否则贴身 `act:toss`。
   * opts.move 显式指定招式（原地蓄力用），可传手动瞄准坐标与蓄力比例（0..1）。
   */
  playerHold(
    aimPoint?: DuelPoint | null,
    chargeRatio?: number,
    opts?: { move?: DuelMoveId; zoneId?: number; fromPig?: boolean },
  ): void {
    const s = this.state;
    if (s.over) return;
    const p = s.player;
    if (p.action.kind !== 'idle' && p.action.kind !== 'guard' && p.action.kind !== 'guardPrep') return;
    if (opts?.move) {
      this.startMove('player', opts.move, opts.zoneId, aimPoint, chargeRatio);
      return;
    }
    const zoneRadius = duelZoneHitRadius(s.config.zoneMode);
    const zone = s.zones.find((z) => Math.hypot(z.x - p.x, z.y - p.y) <= zoneRadius);
    if (zone) {
      this.startMove('player', zone.move, zone.id, aimPoint, chargeRatio);
      return;
    }
    if (opts?.fromPig) {
      this.startMove('player', DUEL_DEFAULT_RANGED_MOVE, undefined, aimPoint, chargeRatio);
      return;
    }
    if (this.distanceBetween(p, s.dummy) <= DUEL_MELEE_RANGE) {
      this.startMove('player', 'act:toss', undefined, aimPoint, chargeRatio);
    }
  }

  playerGuardDown(): void {
    const s = this.state;
    if (s.over) return;
    this.playerGuardHeld = true;
    if (s.player.action.kind === 'idle') s.player.action = { kind: 'guard' };
  }

  /** 右键松开：仅结束防御（闪避只由滚轮触发）。 */
  playerGuardUp(): void {
    this.playerGuardHeld = false;
    const p = this.state.player;
    if (p.action.kind === 'guard') p.action = { kind: 'idle' };
  }

  /** 返回是否已执行或排队；拒绝时保留当前蓄力。 */
  playerEvade(guidePoint?: DuelPoint | null): boolean {
    return this.requestInput('evade', guidePoint);
  }

  /**
   * 长按右键开始蓄力格挡屏障：
   * - 需至少蓄力 0.3s（18F）才可在松手时展开；
   * - 蓄力越长持续时间越长（0.3–1s，18–60F），吸收上限同步 90–300；
   * - 蓄力期间受击会立刻被打断；
   * - 展开后可带盾走动，吸收伤害（超上限一击破盾命中本体），结束时向周围爆裂造成 1/2 吸收伤害。
   */
  playerBarrierDown(): boolean {
    if (this.state.player.action.kind === 'guardPrep') return false;
    return this.requestInput('barrier');
  }

  cancelPlayerInput(): void {
    this.playerBarrierHeld = false;
    if (this.state.player.action.kind === 'guardPrep') this.toIdle('player');
    this.setMoveTarget(null);
  }

  /** 松开右键：若已蓄满基础 0.3s 则按蓄力时长（0.3–1s）展开屏障，否则取消蓄力。 */
  playerBarrierUp(): void {
    if (this.buffered?.kind === 'barrier') this.buffered = null;
    this.playerBarrierHeld = false;
    this.openBarrierFromPrep('player');
  }

  /** guardPrep 松手开盾（玩家右键松开 / 木桩反应模式共用）：蓄满 18F 按蓄力时长展开，否则取消回 idle。 */
  private openBarrierFromPrep(side: DuelSide): boolean {
    const f = this.state[side];
    if (f.action.kind !== 'guardPrep') return false;
    if (f.action.frames < DUEL_BARRIER_MIN_CHARGE_FRAMES) {
      this.toIdle(side);
      return false;
    }
    const chargeFrames = clamp(
      f.action.frames,
      DUEL_BARRIER_MIN_CHARGE_FRAMES,
      DUEL_BARRIER_MAX_CHARGE_FRAMES,
    );
    const t =
      (chargeFrames - DUEL_BARRIER_MIN_CHARGE_FRAMES) /
      Math.max(1, DUEL_BARRIER_MAX_CHARGE_FRAMES - DUEL_BARRIER_MIN_CHARGE_FRAMES);
    const duration = Math.round(
      DUEL_BARRIER_MIN_DURATION_FRAMES +
        t * (DUEL_BARRIER_MAX_DURATION_FRAMES - DUEL_BARRIER_MIN_DURATION_FRAMES),
    );
    const absorbMult = this.fighterTraits(side)?.barrierAbsorbMultiplier ?? 1;
    const absorbCap = Math.round(
      (DUEL_BARRIER_MIN_ABSORB + t * (DUEL_BARRIER_MAX_ABSORB - DUEL_BARRIER_MIN_ABSORB)) * absorbMult,
    );
    f.action = {
      kind: 'barrier',
      frame: 0,
      duration,
      absorbed: 0,
      hitsAbsorbed: 0,
      absorbCap,
    };
    this.events.push({ type: 'barrierOpen', side });
    return true;
  }

  /** 画圈洗牌（转圈 16F 硬直 + 重随全场技能区）。 */
  playerSpinReroll(): void {
    this.startSpin('player');
  }

  /* ---------------- 60Hz 推进 ---------------- */

  tick(): void {
    this.events = [];
    const s = this.state;
    if (s.over) return;
    s.frame += 1;
    this.tickTimers(s.player, 'player');
    this.tickTimers(s.dummy, 'dummy');
    const playerBlast = this.advanceAction('player');
    const dummyBlast = this.advanceAction('dummy');
    this.consumeInput();
    this.movePlayer();
    this.stepDummyAI();
    this.updateZoneChargeArmor();
    // 双方都推进后再结算盾爆，避免一侧多扣一帧硬直或读到上一帧的霸体。
    if (playerBlast !== undefined) this.finishBarrier('player', playerBlast);
    if (dummyBlast !== undefined && !s.over) this.finishBarrier('dummy', dummyBlast);
    this.applyLimitlessOrbForces();
    this.resolveCombat();
    this.resolveHerdWaves();
    this.resolveDetachedAttacks();
    this.updateStageHazards();
    this.updateZones();
    this.updateFacing();
  }

  /* ---------------- 内部实现 ---------------- */

  private distanceBetween(a: DuelPoint, b: DuelPoint): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private clampToArena(point: DuelPoint): void {
    point.x = Math.max(DUEL_MARGIN_X, Math.min(DUEL_ARENA_WIDTH - DUEL_MARGIN_X, point.x));
    point.y = Math.max(DUEL_MIN_Y, Math.min(DUEL_MAX_Y, point.y));
  }

  /** 朝目标点移动最多 maxStep px；`stopRadius` 内停步。返回是否到达。 */
  private stepToward(point: DuelPoint, target: DuelPoint, maxStep: number, stopRadius: number): boolean {
    const dx = target.x - point.x;
    const dy = target.y - point.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= stopRadius) return true;
    const travel = Math.min(maxStep, dist - stopRadius);
    if (travel > 0) {
      point.x += (dx / dist) * travel;
      point.y += (dy / dist) * travel;
    }
    this.clampToArena(point);
    return dist - travel <= stopRadius + 0.01;
  }

  private updateFacing(): void {
    const s = this.state;
    // 出招期间锁住朝向（与原版 holdAimFacing 一致），旋转冲撞/斯安维斯坦/群殴由各自位移驱动朝向。
    const locksFacing = (f: DuelFighter): boolean => {
      if (f.action.kind !== 'attack') return false;
      if (this.canMoveWhileAttacking(f.action)) return false; // 出手期间可走位（猪群/网离手后），朝向跟随移动
      if (f.action.move === 'lp:sonic') return Math.abs(f.action.vx ?? 0) > 10;
      return f.action.move.startsWith('lp:');
    };
    const keyWalking = this.playerMoveDir !== null && Math.abs(this.playerMoveDir.x) > 0.1;
    const pWalking =
      (s.player.action.kind === 'idle' ||
        s.player.action.kind === 'barrier' ||
        (s.player.action.kind === 'attack' && this.canMoveWhileAttacking(s.player.action))) &&
      !this.playerHoldStill &&
      (keyWalking || (this.playerTarget !== null && Math.abs(this.playerTarget.x - s.player.x) > 4));
    if (!locksFacing(s.player) && !pWalking) s.player.facing = s.player.x <= s.dummy.x ? 1 : -1;
    if (!locksFacing(s.dummy) && !this.dummyWalking) s.dummy.facing = s.dummy.x <= s.player.x ? 1 : -1;
    if (
      s.player.action.kind === 'attack' &&
      s.player.action.move === 'lp:sonic' &&
      Math.abs(s.player.action.vx ?? 0) > 10
    ) {
      s.player.facing = (s.player.action.vx ?? 0) >= 0 ? 1 : -1;
    }
    if (
      s.dummy.action.kind === 'attack' &&
      s.dummy.action.move === 'lp:sonic' &&
      Math.abs(s.dummy.action.vx ?? 0) > 10
    ) {
      s.dummy.facing = (s.dummy.action.vx ?? 0) >= 0 ? 1 : -1;
    }
  }

  private tickTimers(fighter: DuelFighter, side: DuelSide): void {
    if (fighter.evadeCooldown > 0) {
      // 竹林神社「清心竹风」：双方闪避回充快 20%
      const dec = this.state.config.stage === 'shrine' && this.state.frame % 5 === 0 ? 2 : 1;
      fighter.evadeCooldown = Math.max(0, fighter.evadeCooldown - dec);
      if (fighter.evadeCooldown === 0) fighter.evadeCharges = this.evadeMaxChargesFor(side);
    }
    if (fighter.barrierCooldown > 0) fighter.barrierCooldown -= 1;
    if (fighter.spinCooldown > 0) fighter.spinCooldown -= 1;
    if (fighter.tapCooldown > 0) fighter.tapCooldown -= 1;
    if (fighter.tossCooldown > 0) fighter.tossCooldown -= 1;
    if (fighter.slowFrames > 0) fighter.slowFrames -= 1;
    if (fighter.autoGuardCooldown > 0) fighter.autoGuardCooldown -= 1;
    if (fighter.auraFrames > 0 && --fighter.auraFrames === 0) {
      fighter.aura = 'none';
      fighter.auraAdvantage = 0;
    }
  }

  private toIdle(side: DuelSide): void {
    const s = this.state;
    s[side].action = { kind: 'idle' };
    if (side === 'player' && this.playerGuardHeld) s.player.action = { kind: 'guard' };
  }

  /** 屏障到期时返回吸收量（含 0），交给双方推进后的盾爆阶段。 */
  private advanceAction(side: DuelSide): number | undefined {
    const fighter = this.state[side];
    const action = fighter.action;
    switch (action.kind) {
      case 'idle':
      case 'guard':
        break;
      case 'guardPrep': {
        if (side === 'player' && !this.playerBarrierHeld) {
          this.toIdle(side);
          break;
        }
        const prevFrames = action.frames;
        action.frames = Math.min(DUEL_BARRIER_MAX_CHARGE_FRAMES, action.frames + 1);
        if (!action.ready && action.frames >= DUEL_BARRIER_MIN_CHARGE_FRAMES) {
          action.ready = true;
          this.events.push({
            type: 'barrierTick',
            side,
            progress: action.frames,
            ratio: action.frames / DUEL_BARRIER_MAX_CHARGE_FRAMES,
          });
        } else if (prevFrames < DUEL_BARRIER_MAX_CHARGE_FRAMES && action.frames === DUEL_BARRIER_MAX_CHARGE_FRAMES) {
          this.events.push({
            type: 'barrierTick',
            side,
            progress: action.frames,
            ratio: 1,
          });
        }
        break;
      }
      case 'barrier': {
        action.frame += 1;
        if (action.frame >= action.duration) {
          const absorbed = action.absorbed;
          fighter.barrierCooldown = DUEL_BARRIER_CD_FRAMES;
          this.toIdle(side);
          return absorbed;
        }
        break;
      }
      case 'evade': {
        action.frame += 1;
        if (action.frame <= DUEL_EVADE_WINDOW_FRAMES) {
          const step = DUEL_EVADE_DISTANCE / DUEL_EVADE_WINDOW_FRAMES;
          fighter.x += action.dirX * step;
          fighter.y += action.dirY * step;
          this.clampToArena(fighter);
        }
        if (action.frame > DUEL_EVADE_TOTAL_FRAMES) this.toIdle(side);
        break;
      }
      case 'attack': {
        action.frame += 1;
        if (action.tickCooldown && action.tickCooldown > 0) action.tickCooldown -= 1;
        if (action.rehitCooldown && action.rehitCooldown > 0) action.rehitCooldown -= 1;
        if (action.candleLingerCooldown && action.candleLingerCooldown > 0) action.candleLingerCooldown -= 1;
        if (action.move === 'lp:sonic') this.advanceSonic(fighter, action, side);
        else if (action.move === 'lp:sandevistan') this.advanceSandevistan(fighter, action);
        else if (action.move === 'lp:ram') this.advanceRam(fighter, action, side);
        else if (action.move === 'lp:meepo') this.advanceMeepo(fighter, action, side);
        const move = DUEL_MOVES[action.move];
        const total = moveTotalFramesForAction(move, action);
        if (action.frame > total) {
          if (action.move === 'lp:sandevistan' && action.sandeHomeX !== undefined && action.sandeHomeY !== undefined) {
            fighter.x = action.sandeHomeX;
            fighter.y = action.sandeHomeY;
          } else if (action.move === 'lp:sonic' && action.homeX !== undefined && action.homeY !== undefined) {
            fighter.x = action.homeX;
            fighter.y = action.homeY;
          } else if (action.move === 'lp:meepo' && action.homeX !== undefined && action.homeY !== undefined) {
            fighter.x = action.homeX;
            fighter.y = action.homeY;
          }
          this.toIdle(side);
        }
        break;
      }
      case 'hitstun':
      case 'blockstun':
      case 'knockdown': {
        action.frames -= 1;
        if (action.frames <= 0) this.toIdle(side);
        break;
      }
      case 'spin': {
        action.frames -= 1;
        if (action.frames <= 0) {
          fighter.spinCooldown = DUEL_SPIN_CD_FRAMES;
          this.toIdle(side);
        }
        break;
      }
    }
  }

  /** 旋转冲撞飞行物理：发射速度 + 重力下坠（`DUEL_SONIC_GRAVITY`）+ MIN_BOUNCE_SPEED 弹跳 + 0.28s 回位滑行（对齐原版桌宠）。 */
  private advanceSonic(fighter: DuelFighter, action: AttackAction, side: DuelSide): void {
    const move = DUEL_MOVES['lp:sonic'];
    const total = moveTotalFramesForAction(move, action);
    const glideFrames = Math.max(1, Math.round(DUEL_SONIC_RETURN_SEC * DUEL_FPS));
    const flightEnd = Math.max(move.startup + 10, total - glideFrames);
    const dt = 1 / DUEL_FPS;

    if (!action.returning) {
      const capEnd =
        action.sonicFadeStartFrame !== undefined
          ? Math.min(flightEnd, action.sonicFadeStartFrame + glideFrames)
          : flightEnd;
      if (action.frame > capEnd) {
        action.returning = true;
        action.returnFrame = 0;
        action.returnFromX = fighter.x;
        action.returnFromY = fighter.y;
      } else {
        const airDrag = Math.exp(-0.07 * dt);
        let vx = (action.vx ?? 0) * airDrag;
        let vy = (action.vy ?? 0) * airDrag + DUEL_SONIC_GRAVITY * dt; // 重力项：每帧 vy += 600*dt，对齐原版 `pet-window.ts`
        action.spinReserve = (action.spinReserve ?? 0) * Math.exp(-0.18 * dt);
        fighter.x += vx * dt;
        fighter.y += vy * dt;

        const maxX = DUEL_ARENA_WIDTH - DUEL_MARGIN_X;
        const impactSpeed = Math.hypot(vx, vy);
        const canBounce = (action.bounces ?? 0) < DUEL_SONIC_MAX_BOUNCES;
        let bounced = false;
        let nx = 0;
        let ny = 0;
        let hitX = fighter.x;
        let hitY = fighter.y;

        if (fighter.x < DUEL_MARGIN_X) {
          fighter.x = DUEL_MARGIN_X;
          hitX = DUEL_MARGIN_X - 24;
          if (canBounce && Math.abs(vx) >= DUEL_SONIC_MIN_BOUNCE_SPEED) {
            nx = 1;
            vx = Math.abs(vx) * 0.92;
            action.spinReserve = (action.spinReserve ?? 0) * 0.88;
            bounced = true;
          } else {
            vx = 0;
          }
        } else if (fighter.x > maxX) {
          fighter.x = maxX;
          hitX = maxX + 24;
          if (canBounce && Math.abs(vx) >= DUEL_SONIC_MIN_BOUNCE_SPEED) {
            nx = -1;
            vx = -Math.abs(vx) * 0.92;
            action.spinReserve = (action.spinReserve ?? 0) * 0.88;
            bounced = true;
          } else {
            vx = 0;
          }
        }
        if (fighter.y < DUEL_MIN_Y) {
          fighter.y = DUEL_MIN_Y;
          hitY = DUEL_MIN_Y - 12;
          if (canBounce && Math.abs(vy) >= DUEL_SONIC_MIN_BOUNCE_SPEED) {
            ny = 1;
            vy = Math.abs(vy) * 0.92;
            action.spinReserve = (action.spinReserve ?? 0) * 0.9;
            bounced = true;
          } else {
            vy = 0;
          }
        } else if (fighter.y > DUEL_MAX_Y) {
          fighter.y = DUEL_MAX_Y;
          hitY = DUEL_MAX_Y + 12;
          if (canBounce && Math.abs(vy) >= DUEL_SONIC_MIN_BOUNCE_SPEED) {
            ny = -1;
            vy = -Math.abs(vy) * 0.84;
            vx *= 0.95;
            action.spinReserve = (action.spinReserve ?? 0) * 0.86;
            bounced = true;
          } else {
            vy = 0;
          }
        }
        action.vx = vx;
        action.vy = vy;
        if (bounced) {
          action.bounces = (action.bounces ?? 0) + 1;
          if (action.bounces >= DUEL_SONIC_MAX_BOUNCES) {
            if (action.sonicFadeStartFrame === undefined) action.sonicFadeStartFrame = action.frame;
            action.vx = 0;
            action.vy = 0;
          }
          const nLen = Math.max(1, Math.hypot(nx, ny));
          this.events.push({
            type: 'bounce',
            side,
            x: hitX,
            y: hitY,
            nx: nx / nLen,
            ny: ny / nLen,
            intensity: clamp((impactSpeed - 240) / 2600, 0.12, 1),
          });
        }
      }
    } else {
      action.returnFrame = (action.returnFrame ?? 0) + 1;
      const u = Math.min(1, action.returnFrame / glideFrames);
      const ease = u * u * (3 - 2 * u);
      fighter.x =
        (action.returnFromX ?? fighter.x) +
        ((action.homeX ?? fighter.x) - (action.returnFromX ?? fighter.x)) * ease;
      fighter.y =
        (action.returnFromY ?? fighter.y) +
        ((action.homeY ?? fighter.y) - (action.returnFromY ?? fighter.y)) * ease;
      action.vx = 0;
      action.vy = 0;
    }
    if (Math.abs(action.vx ?? 0) > 10) fighter.facing = (action.vx ?? 0) >= 0 ? 1 : -1;
  }

  /**
   * 斯安维斯坦：严格同步原版 `sandevistan-fx.ts` 4 幕运动学！
   * - Act 1 (`p < 0.14`): 原地蓄势，不移动、不判定；
   * - Act 2 (`0.14 <= p < 0.68`): 使用与 Canvas 完全相同的 ease-in-out 二次曲线采样 `sampleSandevistanPath(path, leadU)`，
   *   并记录上一帧位置 `(sandePrevX, sandePrevY)` 做高速扫掠碰撞；
   * - Act 3/4 (`p >= 0.68`): 回到 `sandeHome`，定格消散。
   */
  private advanceSandevistan(fighter: DuelFighter, action: AttackAction): void {
    const move = DUEL_MOVES['lp:sandevistan'];
    const path = action.sandePath;
    if (!path) return;
    const total = moveTotalFramesForAction(move, action);
    const p = action.frame / Math.max(1, total);
    const visOffsetY = DUEL_PIG_OFFSET_Y + SANDE_SVG_OFFSET_Y * DUEL_FX_UNIT;

    if (p < SANDEVISTAN_ACT_IGNITE) {
      fighter.x = action.sandeHomeX ?? fighter.x;
      fighter.y = action.sandeHomeY ?? fighter.y;
      action.sandePrevX = fighter.x;
      action.sandePrevY = fighter.y + visOffsetY;
      return;
    }

    if (p < SANDEVISTAN_ACT_BLITZ_END) {
      const blitzP = clamp(
        (p - SANDEVISTAN_ACT_IGNITE) / (SANDEVISTAN_ACT_BLITZ_END - SANDEVISTAN_ACT_IGNITE),
        0,
        1,
      );
      const leadU =
        blitzP < 0.5 ? 2 * blitzP * blitzP : 1 - Math.pow(-2 * blitzP + 2, 2) / 2;
      const sample = sampleSandevistanPath(path, leadU);
      const prevP = Math.max(0, (action.frame - 1) / Math.max(1, total));
      if (prevP >= SANDEVISTAN_ACT_IGNITE) {
        const prevBlitz = clamp(
          (prevP - SANDEVISTAN_ACT_IGNITE) / (SANDEVISTAN_ACT_BLITZ_END - SANDEVISTAN_ACT_IGNITE),
          0,
          1,
        );
        const prevU =
          prevBlitz < 0.5 ? 2 * prevBlitz * prevBlitz : 1 - Math.pow(-2 * prevBlitz + 2, 2) / 2;
        const prevSample = sampleSandevistanPath(path, prevU);
        action.sandePrevX = prevSample.x;
        action.sandePrevY = prevSample.y;
      } else {
        action.sandePrevX = (action.sandeHomeX ?? fighter.x);
        action.sandePrevY = (action.sandeHomeY ?? fighter.y) + visOffsetY;
      }
      fighter.x = sample.x;
      fighter.y = sample.y - visOffsetY;
      this.clampToArena(fighter);
      if (Math.abs(sample.vx) > 0.5) fighter.facing = sample.vx >= 0 ? 1 : -1;
      return;
    }

    fighter.x = action.sandeHomeX ?? fighter.x;
    fighter.y = action.sandeHomeY ?? fighter.y;
  }

  /**
   * 碎屏冲撞（严格对齐原版 playRamDash）：
   * - 1..8F (0..120ms): 本体 u³ 加速冲到落点，此时绝不提前出碎屏特效；
   * - 第 8F 抵达瞬间发出 `ramImpact` 事件 → 触发碎屏特效 + 碎屏音效 + 伤害判定；
   * - 9..27F (120..440ms): 在落点反冲弹跳震颤（knockback + rattle）；
   * - 之后停稳在落点，不返回原位。
   */
  private advanceRam(fighter: DuelFighter, action: AttackAction, side: DuelSide): void {
    const fromX = action.homeX ?? fighter.x;
    const fromY = action.homeY ?? fighter.y;
    const toX = clamp(action.targetX ?? fighter.x, DUEL_MARGIN_X, DUEL_ARENA_WIDTH - DUEL_MARGIN_X);
    const toY = clamp(action.targetY ?? fighter.y, DUEL_MIN_Y, DUEL_MAX_Y);
    action.targetX = toX;
    action.targetY = toY;

    if (action.frame <= RAM_DASH_FRAMES) {
      const u = action.frame / RAM_DASH_FRAMES;
      const ease = u * u * u;
      fighter.x = fromX + (toX - fromX) * ease;
      fighter.y = fromY + (toY - fromY) * ease;
      if (Math.abs(toX - fromX) > 4) fighter.facing = toX >= fromX ? 1 : -1;
      if (action.frame === RAM_DASH_FRAMES && !action.ramImpacted) {
        action.ramImpacted = true;
        fighter.x = toX;
        fighter.y = toY;
        this.events.push({
          type: 'ramImpact',
          side,
          x: toX,
          y: toY,
          charge: action.charge ?? 1,
        });
      }
    } else if (action.frame <= RAM_DASH_FRAMES + RAM_SHAKE_FRAMES) {
      const u = (action.frame - RAM_DASH_FRAMES) / RAM_SHAKE_FRAMES;
      const awayLen = Math.hypot(fromX - toX, fromY - toY);
      const awayX = awayLen > 0.5 ? (fromX - toX) / awayLen : -(action.castFacing ?? fighter.facing);
      const awayY = awayLen > 0.5 ? (fromY - toY) / awayLen : 0;
      const knockback = Math.sin(Math.min(1, u * 1.35) * Math.PI) * 24 * (1 - u * 0.35);
      const amp = 12 * (1 - u * 0.82);
      const rx = Math.sin(action.frame * 2.7) * amp;
      const ry = Math.cos(action.frame * 3.4) * amp;
      fighter.x = toX + awayX * knockback + rx;
      fighter.y = toY + awayY * knockback + ry;
    } else {
      fighter.x = toX;
      fighter.y = toY;
    }
    this.clampToArena(fighter);
  }

  /**
   * 群殴（lp:meepo，100% 复刻原版 `pet-window.ts` playMeepoApproach 四阶段）：
   * 1) `0..moveStartFrame` (0..330ms): 本体留在原位甩尾抛开场网（微跳）；
   * 2) `moveStartFrame..arriveFrame`: 跑向 actor 0 环形站位；
   * 3) `arriveFrame..returnStartFrame`: 到位忽悠召唤分身，在轮到 actor 0 的拍点同步扑击沙袋；
   * 4) `returnStartFrame..total`: 0.22s 平滑滑回原位。
   */
  private advanceMeepo(fighter: DuelFighter, action: AttackAction, side: DuelSide): void {
    const move = DUEL_MOVES['lp:meepo'];
    const total = moveTotalFramesForAction(move, action);
    const homeX = action.homeX ?? fighter.x;
    const homeY = action.homeY ?? fighter.y;
    const slotX = action.meepoSlotX ?? homeX;
    const slotY = action.meepoSlotY ?? homeY;
    const centerX = action.meepoCenterX ?? action.targetX ?? homeX;
    const moveStart = action.meepoMoveStartFrame ?? 20;
    const arrive = action.meepoArriveFrame ?? moveStart;
    const returnStart = action.meepoReturnStartFrame ?? Math.max(arrive + 1, total - 13);
    const approachMs = Math.max(0, Math.round((arrive - moveStart) * DUEL_FRAME_MS));
    const fightMs = action.meepoFightMs ?? 1200;

    if (action.frame <= moveStart) {
      // 阶段 1：原地甩尾抛开场网
      const hopU = Math.min(1, action.frame / 9);
      const hopY = hopU < 1 ? Math.sin(hopU * Math.PI) * 5.5 : 0;
      fighter.x = homeX;
      fighter.y = homeY - hopY;
      if (Math.abs(centerX - homeX) >= 6) fighter.facing = centerX > homeX ? 1 : -1;
      if (action.frame === moveStart && arrive <= moveStart) {
        this.events.push({
          type: 'meepoPhase',
          side,
          phase: 'fight',
          approachMs: 0,
          fightMs,
          charge: action.charge ?? 1,
        });
      }
    } else if (action.frame <= arrive) {
      // 阶段 2：跑向 actor 0 站位
      if (action.frame === moveStart + 1) {
        this.events.push({
          type: 'meepoPhase',
          side,
          phase: 'run',
          approachMs,
          fightMs,
          charge: action.charge ?? 1,
        });
      }
      const span = Math.max(1, arrive - moveStart);
      const u = Math.min(1, (action.frame - moveStart) / span);
      const ease = 1 - Math.pow(1 - u, 3);
      const bounces = approachMs >= 260 ? 3 : 2;
      const bob = Math.sin(u * Math.PI * bounces) * 2.5 * (1 - u * 0.25);
      fighter.x = homeX + (slotX - homeX) * ease;
      fighter.y = homeY + (slotY - homeY) * ease - Math.abs(bob);
      if (Math.abs(slotX - homeX) >= 6) fighter.facing = slotX > homeX ? 1 : -1;
      if (action.frame === arrive) {
        fighter.x = slotX;
        fighter.y = slotY;
        this.events.push({
          type: 'meepoPhase',
          side,
          phase: 'fight',
          approachMs,
          fightMs,
          charge: action.charge ?? 1,
        });
      }
    } else if (action.frame <= returnStart) {
      // 阶段 3：到位围殴，在 actor 0 自己的拍点上朝中心扑击
      if (Math.abs(centerX - slotX) >= 6) fighter.facing = centerX > slotX ? 1 : -1;
      let lx = 0;
      let ly = 0;
      const ownBeats = action.meepoOwnHitFrames;
      const jumpFrames = Math.max(1, MEEPO_HIT_JUMP_MS / DUEL_FRAME_MS);
      if (ownBeats && ownBeats.length > 0) {
        const ringR = action.meepoRingRadius ?? 90;
        const cloneSize = action.meepoCloneSize ?? 124;
        const dirX = action.meepoSlotDirX ?? 0;
        const dirY = action.meepoSlotDirY ?? 0;
        for (let i = 0; i < ownBeats.length; i += 1) {
          const u = (action.frame - ownBeats[i]) / jumpFrames;
          if (u <= 0 || u >= 1) continue;
          const dist = ringR * 0.28 + (i % 3) * cloneSize * 0.045;
          let k: number;
          if (u <= 0.42) {
            const t = u / 0.42;
            k = 1 - Math.pow(1 - t, 3);
          } else {
            const t = (u - 0.42) / 0.58;
            k = 1 - t * t * (3 - 2 * t);
          }
          lx = dirX * dist * k;
          ly = dirY * dist * k - 4 * k;
          break;
        }
      }
      fighter.x = slotX + lx;
      fighter.y = slotY + ly;
    } else {
      // 阶段 4：平滑滑回原位
      const u = Math.min(1, (action.frame - returnStart) / Math.max(1, total - returnStart));
      const ease = u * u * (3 - 2 * u);
      fighter.x = slotX + (homeX - slotX) * ease;
      fighter.y = slotY + (homeY - slotY) * ease;
    }
    this.clampToArena(fighter);
  }

  /** 出招期间是否允许点地走位：猪群出手即时；捕获网要等网离手（`startupFrames` 之后）。 */
  private canMoveWhileAttacking(action: Extract<DuelAction, { kind: 'attack' }>): boolean {
    const def = DUEL_MOVES[action.move];
    if (def.moveWhileAttacking === 'always') return true;
    if (def.moveWhileAttacking === 'afterStartup') {
      return action.frame >= (action.startupFrames ?? def.startup);
    }
    return false;
  }

  private movePlayer(): void {
    const s = this.state;
    const p = s.player;
    // 出招期间可走位的招式（猪群即时 / 捕获网网离手后）不再锁住本体。
    const canWalk =
      p.action.kind === 'idle' ||
      p.action.kind === 'barrier' ||
      (p.action.kind === 'attack' && this.canMoveWhileAttacking(p.action));
    if (!canWalk || this.playerGuardHeld || this.playerHoldStill) return;
    const stageMult = s.config.stage === 'tavern' ? 1.15 : 1;
    const traitSpeedMult = this.fighterTraits('player')?.moveSpeedMultiplier ?? 1;
    const speed =
      (DUEL_MOVE_SPEED * stageMult * traitSpeedMult * (p.slowFrames > 0 ? DUEL_SLOW_MULTIPLIER : 1)) / DUEL_FPS;
    if (this.playerAttackChase) {
      const d = s.dummy;
      const distToDummy = Math.hypot(d.x - p.x, d.y - p.y);
      const canTapAction = p.action.kind === 'idle' || p.action.kind === 'guard' || p.action.kind === 'guardPrep';
      if (distToDummy <= DUEL_TAP_RANGE && canTapAction && p.tapCooldown <= 0) {
        this.playerAttackChase = false;
        this.startMove('player', 'act:tap');
        return;
      }
      const prevChaseX = p.x;
      this.stepToward(p, d, speed, 140);
      if (Math.abs(p.x - prevChaseX) > 0.05) p.facing = p.x > prevChaseX ? 1 : -1;
      this.playerTarget = { x: d.x, y: d.y };
      return;
    }
    if (this.playerMoveDir !== null) {
      const prevX = p.x;
      p.x += this.playerMoveDir.x * speed;
      p.y += this.playerMoveDir.y * speed;
      this.clampToArena(p);
      if (Math.abs(p.x - prevX) > 0.05) p.facing = p.x > prevX ? 1 : -1;
      return;
    }
    if (this.playerTarget === null) return;
    const prevX = p.x;
    const arrived = this.stepToward(p, this.playerTarget, speed, 2);
    if (Math.abs(p.x - prevX) > 0.05) p.facing = p.x > prevX ? 1 : -1;
    if (arrived) this.playerTarget = null;
  }

  private stepDummyAI(): void {
    if (this.dummyDragHold) {
      this.dummyWalking = false;
      return;
    }
    const s = this.state;
    const d = s.dummy;
    const p = s.player;
    const intent = this.dummyAI.step({
      frame: s.frame,
      dummyX: d.x,
      dummyY: d.y,
      dummyHp: d.hp,
      playerHp: p.hp,
      maxHp: DUEL_MAX_HP,
      dummyAction: d.action,
      dummyAutoGuardCooldown: d.autoGuardCooldown,
      zones: s.zones,
      mode: s.config.dummyMode,
      useZone: s.config.dummyUseZone,
      over: s.over !== null,
      playerX: p.x,
      playerY: p.y,
      playerDist: this.distanceBetween(p, d),
      playerRecoveryFrames: recoveryFrames(p.action),
      playerEvadeCharges: p.evadeCharges,
      dummyTapCooldown: d.tapCooldown,
      dummyTossCooldown: d.tossCooldown,
      playerActionKind: p.action.kind,
      playerMoveId: p.action.kind === 'attack' ? p.action.move : null,
      playerMoveKind: p.action.kind === 'attack' ? DUEL_MOVES[p.action.move].kind : null,
      playerMoveFrame: p.action.kind === 'attack' ? p.action.frame : 0,
      playerMoveStartupFrames:
        p.action.kind === 'attack' ? (p.action.startupFrames ?? DUEL_MOVES[p.action.move].startup) : null,
      playerChargeMove: this.playerChargeMove,
      playerChargeRatio: this.playerChargeRatio,
      dummyEvadeCharges: d.evadeCharges,
      dummyBarrierCooldown: d.barrierCooldown,
      dummyGuardPrepFrames: d.action.kind === 'guardPrep' ? d.action.frames : 0,
      traits: s.config.dummyTraits,
    });
    if (d.action.kind === 'guard' && !intent.guard) d.action = { kind: 'idle' };
    if (intent.guard && d.action.kind === 'idle') d.action = { kind: 'guard' };
    if (intent.barrierHold && d.action.kind === 'idle' && d.barrierCooldown <= 0) {
      d.action = { kind: 'guardPrep', frames: 0, ready: false };
      this.events.push({ type: 'barrierTick', side: 'dummy', progress: 0, ratio: 0 });
    }
    if (intent.barrierRelease && d.action.kind === 'guardPrep') this.openBarrierFromPrep('dummy');
    if (intent.evade) this.startEvade('dummy', intent.evadeTarget);
    if (intent.startMove && d.action.kind === 'idle') {
      this.startMove('dummy', intent.startMove.move, intent.startMove.zoneId, intent.startMove.aimPoint, intent.startMove.chargeRatio ?? DUEL_DUMMY_CAST_CHARGE);
    }
    this.dummyWalking = false;
    const canDummyWalk = d.action.kind === 'idle' || d.action.kind === 'barrier';
    if (intent.target && canDummyWalk && !intent.guard) {
      const stageMult = s.config.stage === 'tavern' ? 1.15 : 1;
      const traitSpeedMult = this.fighterTraits('dummy')?.moveSpeedMultiplier ?? 1;
      const dSpeed =
        (DUEL_MOVE_SPEED * stageMult * traitSpeedMult * (d.slowFrames > 0 ? DUEL_SLOW_MULTIPLIER : 1)) / DUEL_FPS;
      const prevX = d.x;
      this.stepToward(d, intent.target, dSpeed, 1);
      if (Math.abs(d.x - prevX) > 0.05) {
        d.facing = d.x > prevX ? 1 : -1;
        this.dummyWalking = true;
      }
    }
  }

  /** 猪群使用施放快照，不借用本体姿态，移动、闪避和被打断都不改变波次路径。 */
  private resolveHerdWaves(): void {
    const s = this.state;
    if (s.over || (!s.player.herdWave && !s.dummy.herdWave)) return;
    this.resolveWave('player', s.player, s.dummy);
    this.resolveWave('dummy', s.dummy, s.player);
    this.checkKo();
  }

  private resolveWave(side: DuelSide, attacker: DuelFighter, defender: DuelFighter): void {
    const wave = attacker.herdWave;
    if (!wave) return;
    const move = DUEL_MOVES[wave.move];
    wave.frame += 1;
    if (wave.tickCooldown && wave.tickCooldown > 0) wave.tickCooldown -= 1;
    if (!wave.resolved && isMoveActiveFrame(move, wave.frame, wave) && this.isMoveInRange(move, attacker, defender, false, wave)) {
      const out = this.evaluate(side, move, wave, defender);
      this.applyOutcome(side, move, out, attacker, defender, wave);
    }
    this.resolveSustainedTicks(side, attacker, defender, wave);
    if (wave.frame >= moveTotalFramesForAction(move, wave)) attacker.herdWave = null;
  }

  /**
   * 判定招式在本体被打断时是否已「离手/放出」：
   * - 贴符 / 捕获网 / 红蜡烛 / 烟花：出手即离手（frame >= 1）→ 独立继续结算；
   * - 虚式「茈」/ 超电磁炮：前摇（压缩奇点/抛硬币）未结束前被打断取消特效；过起手帧已发射 → 独立继续结算；
   * - 喷火 / 猪叫 / 镭射 / 群殴 / 冲撞前段等持续引导招：依赖本体，被打断直接取消判定与特效。
   */
  private shouldDetachOnInterrupt(act: AttackAction): boolean {
    if (act.blocked) return false;
    const move = DUEL_MOVES[act.move];
    const end = act.activeEndFrame ?? moveTotalFramesForAction(move, act);
    if (act.frame > end) return false;
    const hasPending =
      !act.resolved ||
      (act.ticksLeft ?? 0) > 0 ||
      (act.candleLingerTicksLeft ?? 0) > 0 ||
      (act.hitScheduleFrames !== undefined && (act.hitScheduleIndex ?? 0) < act.hitScheduleFrames.length);
    if (!hasPending) return false;
    switch (act.move) {
      case 'lp:blessing':
      case 'lp:net':
      case 'lp:candle':
      case 'lp:firework':
        return act.frame >= 1;
      case 'lp:purple':
      case 'lp:railgun':
      case 'lp:red':
      case 'lp:blue':
        return act.frame > moveStartupForAction(move, act);
      default:
        return false;
    }
  }

  /** 本体攻击被打断/相杀时：已放出投射物转入独立结算，未放出或引导技立即通知渲染层取消特效与音效。 */
  private detachOrCancelAttack(side: DuelSide): void {
    const f = this.state[side];
    if (f.action.kind !== 'attack') return;
    const act = f.action;
    if (this.shouldDetachOnInterrupt(act)) {
      act.detachedOnFrame = this.state.frame;
      f.detachedAttacks.push(act);
    } else if (act.move.startsWith('lp:') && !(act.move === 'lp:ram' && act.ramImpacted)) {
      this.events.push({ type: 'castCancel', side, move: act.move });
    }
  }

  /** 推进双方已离手/已发射的独立攻击（贴符、捕获网、红蜡烛、烟花、已发射虚式/电磁炮等）。 */
  private resolveDetachedAttacks(): void {
    const s = this.state;
    if (s.over || (s.player.detachedAttacks.length === 0 && s.dummy.detachedAttacks.length === 0)) return;
    this.resolveDetachedSide('player', s.player, s.dummy);
    this.resolveDetachedSide('dummy', s.dummy, s.player);
    this.checkKo();
  }

  private resolveDetachedSide(side: DuelSide, attacker: DuelFighter, defender: DuelFighter): void {
    const list = attacker.detachedAttacks;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (this.state.over) return;
      const act = list[i];
      const move = DUEL_MOVES[act.move];
      const sameTick = act.detachedOnFrame === this.state.frame;
      if (!sameTick) {
        act.frame += 1;
        if (act.tickCooldown && act.tickCooldown > 0) act.tickCooldown -= 1;
        if (act.candleLingerCooldown && act.candleLingerCooldown > 0) act.candleLingerCooldown -= 1;
      }
      if (!act.resolved && !act.blocked) {
        if (act.hitScheduleFrames && act.hitScheduleFrames.length > 0) {
          const idx = act.hitScheduleIndex ?? 0;
          if (idx < act.hitScheduleFrames.length && act.frame >= act.hitScheduleFrames[idx]) {
            if (this.isMoveInRange(move, attacker, defender, false, act)) {
              const dmg = this.scheduledBeatDamage(move, act, idx);
              const out = this.evaluate(side, move, act, defender, dmg);
              this.applyOutcome(side, move, out, attacker, defender, act);
            } else {
              act.hitScheduleIndex = idx + 1;
            }
          }
        } else if (isMoveActiveFrame(move, act.frame, act)) {
          if (this.isMoveInRange(move, attacker, defender, false, act)) {
            const out = this.evaluate(side, move, act, defender);
            this.applyOutcome(side, move, out, attacker, defender, act);
          } else if (!move.continuous && act.frame >= (act.activeEndFrame ?? moveStartupForAction(move, act) + move.active)) {
            act.resolved = true;
          }
        }
      }
      this.resolveSustainedTicks(side, attacker, defender, act);
      const total = moveTotalFramesForAction(move, act);
      const done =
        act.blocked ||
        act.frame >= total ||
        (!move.continuous && act.resolved);
      if (done) list.splice(i, 1);
    }
  }

  private startMove(
    side: DuelSide,
    moveId: DuelMoveId,
    zoneId?: number,
    aimPoint?: DuelPoint | null,
    chargeRatio?: number,
  ): void {
    const s = this.state;
    if (s.over) return;
    const fighter = s[side];
    if (fighter.action.kind !== 'idle' && fighter.action.kind !== 'guard' && fighter.action.kind !== 'guardPrep') return;
    const move = DUEL_MOVES[moveId];
    if (!move) return;
    if (zoneId !== undefined) {
      // 区招放招不要求本体站在区内：按在区内地面起蓄（站区外按压）同样可放；
      // 若装备「苍赫术式晶」(purpleSplitCast)，虚式「茈」区允许提前松手改发「苍」(lp:blue) 或「赫」(lp:red)。
      const zone = s.zones.find((z) => z.id === zoneId);
      const allowPurpleSplit =
        zone?.move === 'lp:purple' &&
        (moveId === 'lp:blue' || moveId === 'lp:red') &&
        Boolean(this.fighterTraits(side)?.purpleSplitCast);
      if (!zone || (zone.move !== moveId && !allowPurpleSplit)) return;
    }
    if (moveId === 'act:tap') {
      if (fighter.tapCooldown > 0) return;
      fighter.tapCooldown = DUEL_TAP_CD_FRAMES;
    }
    if (moveId === 'act:toss') {
      if (fighter.tossCooldown > 0) return;
      fighter.tossCooldown = DUEL_TOSS_CD_FRAMES;
    }
    const charge = moveId === 'lp:purple' ? 1 : clamp(chargeRatio ?? 1, 0.25, 1);
    const other = side === 'player' ? s.dummy : s.player;
    const aim = aimPoint ?? { x: other.x, y: other.y };
    const dx = aim.x - fighter.x;
    const dy = aim.y - fighter.y;
    const len = Math.hypot(dx, dy);
    const ux = len > 1e-3 ? dx / len : fighter.facing;
    const uy = len > 1e-3 ? dy / len : 0;
    const castFacing: 1 | -1 = Math.abs(dx) > 1e-3 ? (dx > 0 ? 1 : -1) : fighter.facing;
    if (moveId.startsWith('lp:')) fighter.facing = castFacing;

    const fxDurationMs = duelMoveFxDurationMs(moveId, charge);
    let startupFrames = dynamicMoveStartupFrames(moveId, charge, len);
    let totalFrames = moveTotalFramesForCharge(move, charge);
    let activeEndFrame = startupFrames + move.active;

    let vx: number | undefined;
    let vy: number | undefined;
    let spinReserve: number | undefined;
    let sandePath: SandevistanPath | undefined;
    let sandeHomeX: number | undefined;
    let sandeHomeY: number | undefined;
    let candleFlightFrames: number | undefined;
    let hitScheduleFrames: number[] | undefined;
    let meepoSlotX: number | undefined;
    let meepoSlotY: number | undefined;
    let meepoSlotDirX: number | undefined;
    let meepoSlotDirY: number | undefined;
    let meepoCenterX: number | undefined;
    let meepoCenterY: number | undefined;
    let meepoRingRadius: number | undefined;
    let meepoCloneSize: number | undefined;
    let meepoMoveStartFrame: number | undefined;
    let meepoArriveFrame: number | undefined;
    let meepoReturnStartFrame: number | undefined;
    let meepoFightMsVal: number | undefined;
    let meepoOwnHitFrames: number[] | undefined;

    if (moveId === 'lp:fire') {
      // 对齐 fire-fx.ts：launchRamp (~6F) 到 stopEmitAt (~82% 总帧)
      startupFrames = 6;
      activeEndFrame = Math.max(startupFrames + 12, Math.round(totalFrames * 0.84));
    } else if (moveId === 'lp:candle') {
      const originVis = { x: fighter.x, y: fighter.y + DUEL_PIG_OFFSET_Y };
      const targetVis = { x: aim.x, y: aim.y + DUEL_PIG_OFFSET_Y };
      const wick = candleWickVis(originVis, targetVis, castFacing, DUEL_FX_UNIT, charge);
      const targetDist = Math.hypot(targetVis.x - wick.x, targetVis.y - wick.y);
      const speed = (540 + 140 * charge) * DUEL_FX_UNIT;
      candleFlightFrames = Math.round(clamp(targetDist / speed, 0.34, 0.82) * DUEL_FPS);
      startupFrames = 8;
      activeEndFrame = Math.max(startupFrames + 16, totalFrames - 4);
    } else if (moveId === 'lp:squeal') {
      activeEndFrame = Math.max(startupFrames + 12, Math.round(totalFrames * 0.88));
    } else if (moveId === 'lp:railgun') {
      // 主炮爆发后光束持续灼烧到尾段（首跳大伤害 + 高频持续跳），最后留少量收招帧
      activeEndFrame = Math.max(startupFrames + 6, Math.round(totalFrames * 0.94));
    } else if (moveId === 'lp:laser') {
      startupFrames = 4;
      activeEndFrame = Math.max(startupFrames + 8, Math.round(totalFrames * 0.88));
    } else if (moveId === 'lp:purple') {
      startupFrames = 14;
      activeEndFrame = Math.round(totalFrames * 0.88);
    } else if (moveId === 'lp:sonic') {
      const speed = sonicLaunchSpeed(charge, len, Math.hypot(DUEL_ARENA_WIDTH, DUEL_ARENA_HEIGHT));
      vx = ux * speed;
      vy = uy * speed;
      spinReserve = sonicChargeOmega(charge);
      fighter.facing = ux >= 0 ? 1 : -1;
      activeEndFrame = Math.max(startupFrames + 20, totalFrames - 17);
    } else if (moveId === 'lp:sandevistan') {
      sandeHomeX = fighter.x;
      sandeHomeY = fighter.y;
      const visOffsetY = DUEL_PIG_OFFSET_Y + SANDE_SVG_OFFSET_Y * DUEL_FX_UNIT;
      sandePath = buildSandevistanPath(
        { x: fighter.x, y: fighter.y + visOffsetY },
        { x: aim.x, y: aim.y + visOffsetY },
        DUEL_ARENA_WIDTH,
        DUEL_ARENA_HEIGHT,
        charge,
        DUEL_FX_UNIT,
      );
      startupFrames = Math.round(SANDEVISTAN_ACT_IGNITE * totalFrames);
      activeEndFrame = Math.round(SANDEVISTAN_ACT_BLITZ_END * totalFrames);
    } else if (moveId === 'lp:firework') {
      const sched = fireworkShellSchedule(3, charge, 2800);
      const frames: number[] = [];
      for (const shell of sched) {
        frames.push(Math.max(10, Math.round((shell.delayMs + shell.ascentMs) / DUEL_FRAME_MS)));
      }
      // 礼花绽放后的二次裂星/垂柳余烬伤害：1 发→2 段、2 发→3 段、3 发→5 段。
      if (sched.length === 1) {
        frames.push(frames[0] + 14);
      } else if (sched.length === 2) {
        frames.push(frames[1] + 14);
      } else if (sched.length >= 3) {
        frames.push(frames[2] + 12, frames[2] + 24);
      }
      frames.sort((a, b) => a - b);
      hitScheduleFrames = frames;
      startupFrames = Math.max(10, frames[0] - 1);
      activeEndFrame = frames[frames.length - 1] + 2;
      totalFrames = Math.max(activeEndFrame + 14, totalFrames);
    } else if (moveId === 'lp:meepo') {
      const fMs = meepoFightMs(2000, charge);
      const originVis = { x: fighter.x, y: fighter.y + DUEL_PIG_OFFSET_Y };
      const targetVis = { x: aim.x, y: aim.y + DUEL_PIG_OFFSET_Y };
      const layout = meepoFightLayout(
        DUEL_MEEPO_CLONES,
        DUEL_FX_UNIT,
        { x: 0, y: 0, width: DUEL_ARENA_WIDTH, height: DUEL_ARENA_HEIGHT },
        targetVis,
      );
      const slot = layout.actors[0];
      const opening = meepoOpeningTimeline(originVis, slot, layout.center, castFacing === 1);
      const schedule = meepoHitSchedule(layout.actors.length, charge, fMs);
      meepoSlotX = slot.x;
      meepoSlotY = slot.y - DUEL_PIG_OFFSET_Y;
      meepoSlotDirX = slot.dirX;
      meepoSlotDirY = slot.dirY;
      meepoCenterX = layout.center.x;
      meepoCenterY = layout.center.y - DUEL_PIG_OFFSET_Y;
      meepoRingRadius = layout.ringRadius;
      meepoCloneSize = layout.cloneSize;
      meepoMoveStartFrame = Math.round(opening.moveStartMs / DUEL_FRAME_MS);
      meepoArriveFrame = Math.round(opening.arriveAtMs / DUEL_FRAME_MS);
      meepoReturnStartFrame = Math.round((opening.arriveAtMs + fMs) / DUEL_FRAME_MS);
      meepoFightMsVal = fMs;
      totalFrames = Math.round((opening.arriveAtMs + fMs + MEEPO_RETURN_MS) / DUEL_FRAME_MS);
      hitScheduleFrames = schedule.hits.map((h) =>
        Math.max(meepoArriveFrame! + 1, Math.round((opening.arriveAtMs + h.atMs) / DUEL_FRAME_MS)),
      );
      meepoOwnHitFrames = schedule.hits
        .filter((h) => h.actorIndex === 0)
        .map((h) => Math.max(meepoArriveFrame! + 1, Math.round((opening.arriveAtMs + h.atMs) / DUEL_FRAME_MS)));
      startupFrames = hitScheduleFrames.length > 0 ? hitScheduleFrames[0] - 1 : meepoArriveFrame + 18;
      activeEndFrame =
        hitScheduleFrames.length > 0 ? hitScheduleFrames[hitScheduleFrames.length - 1] + 2 : meepoReturnStartFrame;
    } else if (moveId === 'lp:herd') {
      startupFrames = 2;
      activeEndFrame = 142;
    }

    const ticksLeft = hitScheduleFrames
      ? Math.max(0, hitScheduleFrames.length - 1)
      : move.sustained
        ? sustainTicksForCharge(move, charge)
        : 0;

    const attackAction: AttackAction = {
      kind: 'attack',
      move: moveId,
      frame: 0,
      resolved: false,
      vx,
      vy,
      charge,
      castFacing,
      startupFrames,
      totalFrames,
      fxDurationMs,
      activeEndFrame,
      aimX: ux,
      aimY: uy,
      targetX: aim.x,
      targetY: aim.y,
      castX: fighter.x,
      castY: fighter.y,
      ticksLeft,
      tickCooldown: 0,
      spinReserve,
      bounces: moveId === 'lp:sonic' ? 0 : undefined,
      homeX: moveId === 'lp:sonic' || moveId === 'lp:ram' || moveId === 'lp:meepo' ? fighter.x : undefined,
      homeY: moveId === 'lp:sonic' || moveId === 'lp:ram' || moveId === 'lp:meepo' ? fighter.y : undefined,
      returning: moveId === 'lp:sonic' ? false : undefined,
      ramImpacted: moveId === 'lp:ram' ? false : undefined,
      sandePath,
      sandeHomeX,
      sandeHomeY,
      candleFlightFrames,
      candleLingerTicksLeft: moveId === 'lp:candle' ? (move.sustained?.lingerTicks ?? 0) : undefined,
      candleLingerCooldown: moveId === 'lp:candle' ? 0 : undefined,
      hitCount: move.rehit ? 0 : undefined,
      rehitCooldown: move.rehit ? 0 : undefined,
      purplePrevDist: moveId === 'lp:purple' ? 0 : undefined,
      hitScheduleFrames,
      hitScheduleIndex: hitScheduleFrames ? 0 : undefined,
      meepoSlotX,
      meepoSlotY,
      meepoSlotDirX,
      meepoSlotDirY,
      meepoCenterX,
      meepoCenterY,
      meepoRingRadius,
      meepoCloneSize,
      meepoMoveStartFrame,
      meepoArriveFrame,
      meepoReturnStartFrame,
      meepoFightMs: meepoFightMsVal,
      meepoOwnHitFrames,
    };
    if (moveId === 'lp:herd') {
      // 猪群松手即已释放：波次动作独立存入 herdWave 继续涌过结算，本体立即回正常状态。
      fighter.herdWave = attackAction;
      fighter.action = { kind: 'idle' };
    } else {
      fighter.action = attackAction;
    }
    fighter.lastMove = moveId;
    clearAdvantage(fighter, other);
    if (side === 'player') {
      this.buffered = null;
      this.playerBarrierHeld = false;
      // 开始攻击即放弃原点击移动目的地与攻击追踪：出招结束后不再自动走回旧点。
      this.playerTarget = null;
      this.playerAttackChase = false;
    }
    if (zoneId !== undefined) this.consumeZone(zoneId);
    this.events.push({ type: 'cast', side, move: moveId, fromZone: zoneId !== undefined });
  }

  private startEvade(side: DuelSide, guidePoint?: DuelPoint | null): void {
    const s = this.state;
    if (s.over) return;
    const fighter = s[side];
    // 连闪链式衔接：收招期（位移窗结束、frame > WINDOW）可直接滚出第二闪，不必等总长跑完回 idle；位移窗内仍拒绝。
    const chainEvade =
      fighter.action.kind === 'evade' && fighter.action.frame > DUEL_EVADE_WINDOW_FRAMES;
    if (!chainEvade && fighter.action.kind !== 'idle' && fighter.action.kind !== 'guard' && fighter.action.kind !== 'guardPrep') return;
    if (fighter.evadeCharges <= 0) return;
    const other = side === 'player' ? s.dummy : s.player;
    // 木桩无引导点时朝背离玩家方向翻滚（不主动滚向玩家）。
    const awayGuide: DuelPoint = { x: fighter.x + (fighter.x - other.x), y: fighter.y + (fighter.y - other.y) };
    const guide = guidePoint ?? (side === 'player' ? this.playerTarget : awayGuide);
    const ref = guide ?? other;
    const dx = ref.x - fighter.x;
    const dy = ref.y - fighter.y;
    const len = Math.hypot(dx, dy);
    const ux = len > 1e-3 ? dx / len : fighter.facing;
    const uy = len > 1e-3 ? dy / len : 0;
    fighter.action = { kind: 'evade', frame: 0, dirX: ux, dirY: uy };
    fighter.evadeCharges -= 1;
    // 三充能时，第二闪即使还剩一次也应进入双闪冷却。
    fighter.evadeCooldownTotal = this.evadeRechargeFrames(side, this.evadeMaxChargesFor(side) - fighter.evadeCharges);
    fighter.evadeCooldown = fighter.evadeCooldownTotal;
    if (side === 'player') {
      this.playerBarrierHeld = false;
      // 翻滚是主动位移：与出招同理取消原点击移动目的地与攻击追踪，滚完原地停下，不再自动走回旧点。
      this.playerTarget = null;
      this.playerAttackChase = false;
    }
    this.events.push({ type: 'evade', side });
  }

  private interruptBarrierPrep(side: DuelSide): void {
    if (side === 'player') this.playerBarrierHeld = false;
    this.events.push({ type: 'barrierInterrupt', side });
  }

  private absorbIntoBarrier(
    attackerSide: DuelSide,
    defenderSide: DuelSide,
    defender: DuelFighter,
    move: DuelMoveId | 'barrier',
    damage: number,
  ): void {
    if (defender.action.kind !== 'barrier') return;
    const dmg = Math.max(1, Math.round(damage));
    defender.action.absorbed += dmg;
    defender.action.hitsAbsorbed += 1;
    this.events.push({
      type: 'barrierAbsorb',
      side: defenderSide,
      attacker: attackerSide,
      move,
      damage: dmg,
      totalAbsorbed: defender.action.absorbed,
    });
  }

  /** 超出容量或被穿透：屏障立刻消散，不反震，进入正常冷却。 */
  private breakBarrier(side: DuelSide, fighter: DuelFighter): void {
    if (fighter.action.kind !== 'barrier') return;
    this.events.push({ type: 'barrierFade', side, x: fighter.x, y: fighter.y });
    fighter.barrierCooldown = DUEL_BARRIER_CD_FRAMES;
    if (side === 'player') this.playerBarrierHeld = false;
    fighter.action = { kind: 'idle' };
  }

  /** 格挡屏障结束：未吸收伤害则静默消散；吸收过伤害则向周围爆裂，对范围内目标造成 1/2 吸收伤害。 */
  private finishBarrier(side: DuelSide, absorbed: number): void {
    const s = this.state;
    const caster = s[side];
    if (absorbed <= 0) {
      this.events.push({ type: 'barrierFade', side, x: caster.x, y: caster.y });
      return;
    }
    const otherSide: DuelSide = side === 'player' ? 'dummy' : 'player';
    const other = s[otherSide];
    const casterTraits = this.fighterTraits(side);
    const reflectRatio = casterTraits?.barrierReflectRatio ?? DUEL_BARRIER_REFLECT_RATIO;
    const blastDamage = Math.max(1, Math.round(absorbed * reflectRatio));
    const dist = this.distanceBetween(caster, other);
    let hitTarget = false;
    let hitDamage = 0;
    let knockdown = false;
    let armor = false;

    if (dist <= DUEL_BARRIER_EXPLODE_RADIUS) {
      const otherInvuln =
        other.action.kind === 'attack' &&
        isMoveInvulnFrame(DUEL_MOVES[other.action.move], other.action.frame);
      const sureHit = side === 'dummy' && s.config.domain;
      const otherEvaded =
        other.action.kind === 'evade' &&
        other.action.frame <= DUEL_EVADE_WINDOW_FRAMES &&
        !sureHit;
      if (other.action.kind === 'barrier') {
        if (other.action.absorbed + blastDamage <= other.action.absorbCap) {
          this.absorbIntoBarrier(side, otherSide, other, 'barrier', blastDamage);
        } else {
          this.breakBarrier(otherSide, other);
        }
      }
      if (other.action.kind !== 'barrier' && !otherInvuln && !otherEvaded && other.action.kind !== 'knockdown') {
        hitTarget = true;
        hitDamage = blastDamage;
        other.hp = Math.max(0, other.hp - blastDamage);
        if (other.zoneCharging && other.zoneArmor > 0) {
          other.zoneArmor -= 1;
          armor = true;
        } else {
          knockdown = blastDamage >= 80;
          this.interrupt(otherSide, knockdown ? DUEL_KNOCKDOWN_FRAMES : 18, knockdown);
          recordAdvantage(caster, other);
        }
      }
    }

    this.events.push({
      type: 'barrierExplode',
      side,
      x: caster.x,
      y: caster.y,
      radius: DUEL_BARRIER_EXPLODE_RADIUS,
      absorbed,
      damage: blastDamage,
      hitTarget,
      hitDamage,
      knockdown,
      armor,
    });
    this.checkKo();
  }

  private startSpin(side: DuelSide): void {
    const s = this.state;
    if (s.over) return;
    const fighter = s[side];
    if (fighter.action.kind !== 'idle' && fighter.action.kind !== 'guard' && fighter.action.kind !== 'guardPrep') return;
    if (fighter.spinCooldown > 0) return;
    fighter.action = { kind: 'spin', frames: DUEL_SPIN_FRAMES };
    if (side === 'player') this.playerBarrierHeld = false;
    this.events.push({ type: 'spin', side });
    this.rerollZones();
  }

  /* ---------------- 判定 ---------------- */

  /** 计算排期型招式（烟花/群殴）某一拍的缩放伤害，保证满蓄总伤害精确对齐规范。 */
  private scheduledBeatDamage(move: DuelMoveDef, action: AttackAction, beatIndex: number): number {
    const charge = action.charge ?? 1;
    if (move.id === 'lp:meepo') {
      // 每拍固定伤害（与拍数无关）：拍数由蓄力档位决定（1/2/3 轮 × 4 名打手），不再按总伤摊分出现 13/26 波动。
      return scaleDuelDamage('lp:meepo', move.sustained?.damage ?? 14, charge);
    }
    return scaleDuelDamage(move.id, beatIndex === 0 ? move.damage : (move.sustained?.damage ?? move.damage), charge);
  }

  private evaluate(
    attackerSide: DuelSide,
    move: DuelMoveDef,
    action: AttackAction,
    defender: DuelFighter,
    overrideDamage?: number,
    phase: 'initial' | 'tick' | 'final' | 'linger' = 'initial',
  ): Outcome {
    const defenderSide: DuelSide = attackerSide === 'player' ? 'dummy' : 'player';

    if (defender.action.kind === 'attack') {
      const defMove = DUEL_MOVES[defender.action.move];
      if (isMoveInvulnFrame(defMove, defender.action.frame)) return { kind: 'whiff', reason: 'invuln' };
    }
    if (defender.action.kind === 'knockdown') return { kind: 'whiff', reason: 'knockdown' };
    // 群殴（lp:meepo）蓄力/出招全程免投：顶飞与捕获网对群殴中的猪一律挥空（Strike 仍按其霸体/打断规则结算）。
    if (move.kind === 'throw' && this.isMeepoThrowImmune(defenderSide)) return { kind: 'whiff', reason: 'immune' };

    // 角色特性 / 玩家信物：火免（厨神猪）
    const defTraits = this.fighterTraits(defenderSide);
    const atkTraits = this.fighterTraits(attackerSide);
    const isFireMove = move.id === 'lp:fire' || move.id === 'lp:candle' || move.id === 'lp:firework';
    if (defTraits) {
      if (defTraits.immuneFire && isFireMove) {
        return { kind: 'whiff', reason: 'immune' };
      }
    }

    const sureHit = attackerSide === 'dummy' && this.state.config.domain;
    if (defender.action.kind === 'evade') {
      // 投技整段翻滚都能躲；打击只在位移窗内挥空。
      const dodgeFrames = move.kind === 'throw' ? DUEL_EVADE_TOTAL_FRAMES : DUEL_EVADE_WINDOW_FRAMES;
      if (defender.action.frame <= dodgeFrames && !sureHit) return { kind: 'whiff', reason: 'evade' };
    }

    const remaining = recoveryFrames(action);
    let dmg = overrideDamage ?? scaleDuelDamage(move.id, move.damage, action.charge ?? 1);
    if (atkTraits?.meleeDamageMultiplier && (move.id === 'act:tap' || move.id === 'act:toss')) {
      dmg = Math.max(1, Math.round(dmg * atkTraits.meleeDamageMultiplier));
    }
    if (
      atkTraits?.rangedDamageMultiplier &&
      (move.id === 'lp:blessing' ||
        move.id === 'lp:red' ||
        move.id === 'lp:blue' ||
        move.id === 'lp:purple' ||
        move.id === 'lp:laser' ||
        move.id === 'lp:railgun')
    ) {
      dmg = Math.max(1, Math.round(dmg * atkTraits.rangedDamageMultiplier));
    }
    let fireResisted = false;
    if (isFireMove && defTraits?.fireDamageMultiplier !== undefined && defTraits.fireDamageMultiplier < 1) {
      dmg = Math.max(1, Math.round(dmg * defTraits.fireDamageMultiplier));
      fireResisted = true;
    }
    const hitOutcome = (): Extract<Outcome, { kind: 'hit' }> => {
      // 角色特性：不可打断的招式（如五条猪的虚式「茈」），蓄力或出招全程绝对霸体，连投技也无法打断。
      if (defTraits?.uninterruptibleMoves && defTraits.uninterruptibleMoves.length > 0) {
        const defMoveNow =
          defender.action.kind === 'attack'
            ? defender.action.move
            : defenderSide === 'dummy'
              ? this.dummyAI.chargingMove()
              : this.playerChargeMove;
        if (defMoveNow && defTraits.uninterruptibleMoves.includes(defMoveNow)) {
          return { kind: 'hit', damage: dmg, knockdown: false, stun: 0, armor: true, fireResisted };
        }
      }
      // 统一霸体破除规则：
      // - 投技（act:toss / lp:net）与碎屏冲撞（lp:ram）破两层霸体：对方霸体 ≤ 2 层直接破除打断，
      //   ≥ 3 层（如虚式「茈」多层咏唱）才扛住不打断并削去 2 层霸体；
      // - 其余普通打击无法打断 ≥ 1 层霸体，命中仅削 1 层并照常掉血。
      const isHeavyArmorBreak = move.kind === 'throw' || move.id === 'lp:ram';
      const requiredArmor = isHeavyArmorBreak ? DUEL_HEAVY_ARMOR_BREAK + 1 : 1;
      const armorCost = isHeavyArmorBreak ? DUEL_HEAVY_ARMOR_BREAK : 1;
      if (defender.zoneCharging && defender.zoneArmor >= requiredArmor) {
        return { kind: 'hit', damage: dmg, knockdown: false, stun: 0, armor: true, armorCost, fireResisted };
      }
      const final = phase === 'final';
      const knockdown = !move.pull && (move.kind === 'throw' || move.hit === 'knockdown' || (final && !!move.sustained?.knockdown));
      let stun = move.pull?.stun ?? hitStun(move, remaining, final, phase === 'linger');
      if (knockdown) stun = move.id === 'lp:purple' ? Math.max(DUEL_KNOCKDOWN_FRAMES, stun) : DUEL_KNOCKDOWN_FRAMES;
      return { kind: 'hit', damage: dmg, knockdown, stun, fireResisted };
    };

    if (defender.action.kind === 'barrier' && !move.piercesBarrier) {
      if (defender.action.absorbed + dmg <= defender.action.absorbCap) {
        return { kind: 'absorb', damage: dmg };
      }
      // 超过护盾吸收上限：破盾，本次伤害按正常命中结算（掉血 + 硬直/击倒）
      return { ...hitOutcome(), barrierBreak: true };
    }
    if (defender.action.kind === 'guard' && move.block !== 'break') {
      return { kind: 'block', stun: move.id === 'lp:herd' ? 6 : Math.max(6, remaining + move.block) };
    }
    // 角色特性：无下限术式（周期性自动防御常规打击，投技与冷却期可破）
    if (
      defTraits?.autoGuardCooldownFrames &&
      defTraits.autoGuardCooldownFrames > 0 &&
      defender.autoGuardCooldown <= 0 &&
      move.kind === 'strike'
    ) {
      return { kind: 'autoGuard' };
    }
    return defender.action.kind === 'barrier' ? { ...hitOutcome(), barrierBreak: true } : hitOutcome();
  }

  /** 从 (x,y) 沿单位方向 (ux,uy) 射到整幅画面边界的距离（与 overlay 特效 rayExit 一致）。 */
  private rayExitFull(x: number, y: number, ux: number, uy: number): number {
    let t = Infinity;
    if (ux > 1e-6) t = Math.min(t, (DUEL_ARENA_WIDTH - x) / ux);
    else if (ux < -1e-6) t = Math.min(t, -x / ux);
    if (uy > 1e-6) t = Math.min(t, (DUEL_ARENA_HEIGHT - y) / uy);
    else if (uy < -1e-6) t = Math.min(t, -y / uy);
    return Number.isFinite(t) && t > 0 ? t : 0;
  }

  /** 检查红蜡烛（lp:candle）对手是否处于落点滞留火焰堆内。 */
  private isCandleInLingerCluster(attacker: DuelFighter, defender: DuelFighter, action: AttackAction): boolean {
    const unit = DUEL_FX_UNIT;
    const charge = action.charge ?? 1;
    const castFacing = action.castFacing ?? attacker.facing;
    const originVis = { x: action.castX ?? attacker.x, y: (action.castY ?? attacker.y) + DUEL_PIG_OFFSET_Y };
    const targetVis = {
      x: action.targetX ?? defender.x,
      y: (action.targetY ?? defender.y) + DUEL_PIG_OFFSET_Y,
    };
    const defVis = { x: defender.x, y: defender.y + DUEL_PIG_OFFSET_Y };
    const wick = candleWickVis(originVis, targetVis, castFacing, unit, charge);
    const targetDist = Math.hypot(targetVis.x - wick.x, targetVis.y - wick.y);
    const stopRadius = clamp(targetDist * 0.24, 24 * unit, (72 + 58 * charge) * unit);
    return Math.hypot(defVis.x - targetVis.x, defVis.y - targetVis.y) <= stopRadius + 60;
  }

  /** 检查虚式「茈」（lp:purple）几何：firstOrbOnly=true 要求紫球本体扫中，false 检查虚空光柱尾迹。 */
  private checkPurpleRange(
    attacker: DuelFighter,
    defender: DuelFighter,
    action: AttackAction,
    firstOrbOnly: boolean,
  ): boolean {
    const move = DUEL_MOVES['lp:purple'];
    const total = moveTotalFramesForAction(move, action);
    const p = action.frame / Math.max(1, total);
    if (p < 0.1) return false;
    if (firstOrbOnly && p > 0.78) return false;
    if (!firstOrbOnly && p > 0.88) return false;

    const unit = DUEL_FX_UNIT;
    const ux = action.aimX ?? attacker.facing;
    const uy = action.aimY ?? 0;
    const originVis = { x: action.castX ?? attacker.x, y: (action.castY ?? attacker.y) + DUEL_PIG_OFFSET_Y };
    const defVis = { x: defender.x, y: defender.y + DUEL_PIG_OFFSET_Y };
    const launchX = originVis.x + ux * 84 * unit;
    const launchY = originVis.y + uy * 50 * unit - 6 * unit;
    const baseRadius = clamp(88 * unit, 60, 128);
    const exitDist = this.rayExitFull(launchX, launchY, ux, uy) + baseRadius * 2.4;
    const travelT = clamp((p - 0.1) / 0.68, 0, 1);
    const easedTravel = 0.08 * travelT + 0.92 * Math.pow(travelT, 1.48);
    const orbDist = exitDist * easedTravel;
    const prevDist = action.purplePrevDist ?? 0;
    action.purplePrevDist = Math.max(prevDist, orbDist);
    const orbRadius = baseRadius * (0.94 + 0.34 * Math.min(1, travelT * 1.6));

    const ddx = defVis.x - launchX;
    const ddy = defVis.y - launchY;
    const projD = ddx * ux + ddy * uy;
    const perpD = Math.abs(-ddx * uy + ddy * ux);

    if (firstOrbOnly) {
      // 首段大伤害必须由飞出的紫球本体扫中对手！
      return (
        perpD <= orbRadius + 30 &&
        projD >= prevDist - orbRadius - 20 &&
        projD <= orbDist + orbRadius + 24
      );
    }
    // 后续持续跳：对手留在虚空光柱真实宽度内
    return perpD <= orbRadius * 1.15 + 24 && projD >= -24 && projD <= orbDist + orbRadius + 24;
  }

  /**
   * 招式真实几何判定范围检查（逐招严格对齐原版 overlay 特效发射点、形状、波前与蓄力缩放）。
   */
  private isMoveInRange(
    move: DuelMoveDef,
    attacker: DuelFighter,
    defender: DuelFighter,
    isSustained = false,
    action: DuelAction = attacker.action,
  ): boolean {
    if (action.kind !== 'attack') return false;
    const unit = DUEL_FX_UNIT;
    const charge = action.charge ?? 1;
    const castFacing = action.castFacing ?? attacker.facing;
    const ux = action.aimX ?? castFacing;
    const uy = action.aimY ?? 0;

    const dx = defender.x - attacker.x;
    const dy = defender.y - attacker.y;
    const dist = Math.hypot(dx, dy);
    const dot = dist > 1e-3 ? (dx * ux + dy * uy) / dist : 1;

    const useCastOrigin =
      move.id === 'lp:herd' ||
      move.id === 'lp:net' ||
      move.id === 'lp:candle' ||
      move.id === 'lp:purple' ||
      move.id === 'lp:railgun' ||
      move.id === 'lp:blessing' ||
      move.id === 'lp:firework';
    const originVis = useCastOrigin
      ? { x: action.castX ?? attacker.x, y: (action.castY ?? attacker.y) + DUEL_PIG_OFFSET_Y }
      : { x: attacker.x, y: attacker.y + DUEL_PIG_OFFSET_Y };
    const defVis = { x: defender.x, y: defender.y + DUEL_PIG_OFFSET_Y };
    const tx = action.targetX ?? defender.x;
    const ty = action.targetY ?? defender.y;
    const targetVis = { x: tx, y: ty + DUEL_PIG_OFFSET_Y };
    const fromTarget = Math.hypot(defender.x - tx, defender.y - ty);

    switch (move.id) {
      case 'act:tap':
        return dist <= DUEL_TAP_RANGE && dot >= 0.2;
      case 'act:toss':
        return dist <= DUEL_MELEE_RANGE && dot >= 0.1;
      case 'lp:red': {
        // 术式反转「赫」：单颗猩红斥力球直线飞行，扫掠球体半径碰撞（可侧移/闪避/格挡）
        const orb = sampleLimitlessOrb(action, attacker);
        if (!orb || orb.phase !== 'active') return false;
        return pointToSegmentDist(defender.x, defender.y, orb.prevX, orb.prevY, orb.x, orb.y) <= orb.fieldRadius;
      }
      case 'lp:blue': {
        // 术式顺转「苍」：单颗苍蓝引力球悬停吸引，仅吸进球体核心半径内（92px）结算伤害
        const orb = sampleLimitlessOrb(action, attacker);
        if (!orb || orb.phase !== 'active') return false;
        return Math.hypot(defender.x - orb.x, defender.y - orb.y) <= 92;
      }
      case 'lp:fire': {
        // 对齐原版 fire-fx.ts：从烛芯 wick 朝瞄准方向喷出龙息锥
        const wick = candleWickVis(originVis, targetVis, castFacing, unit, charge);
        const dir = unitVec(targetVis.x - wick.x, targetVis.y - wick.y, castFacing);
        const aimDist = Math.hypot(targetVis.x - wick.x, targetVis.y - wick.y);
        const reach = clamp(Math.max(aimDist * 1.08, 280 * unit), 260 * unit, (520 + 200 * charge) * unit);
        const wx = defVis.x - wick.x;
        const wy = defVis.y - wick.y;
        const wProj = wx * dir.x + wy * dir.y;
        const wPerp = Math.abs(-wx * dir.y + wy * dir.x);
        if (wProj < -24 || wProj > reach + 34) return false;
        const coneHalf = 0.22 + 0.1 * charge;
        const allowedHalf = Math.max(32, wProj * Math.tan(coneHalf) + 32);
        return wPerp <= allowedHalf;
      }
      case 'lp:candle': {
        // 对齐原版 longpress.ts `runFire`：火焰从烛芯飞向落点并在落点滞留燃烧
        const wick = candleWickVis(originVis, targetVis, castFacing, unit, charge);
        const dir = unitVec(targetVis.x - wick.x, targetVis.y - wick.y, castFacing);
        const targetDist = Math.hypot(targetVis.x - wick.x, targetVis.y - wick.y);
        const speed = (540 + 140 * charge) * unit;
        const elapsed = action.frame / DUEL_FPS;
        const frontDist = Math.min(targetDist, speed * elapsed);
        const spread = (44 + 42 * charge) * unit;
        const wx = defVis.x - wick.x;
        const wy = defVis.y - wick.y;
        const wProj = wx * dir.x + wy * dir.y;
        const wPerp = Math.abs(-wx * dir.y + wy * dir.x);
        // 路径飞行走廊（只判定已到达的火锋之前）
        if (wProj >= -16 && wProj <= frontDist + 32 && wPerp <= spread * 0.68 + 38) return true;
        // 落点聚集区（火焰飞抵落点后生效）
        const flightF = action.candleFlightFrames ?? 24;
        if (action.frame >= flightF) {
          return this.isCandleInLingerCluster(attacker, defender, action);
        }
        return false;
      }
      case 'lp:squeal': {
        // 对齐原版 squeal-fx.ts：嘴部起点 + 虚拟喉部后置顶点 baseOffset=98u + 真实声波波前推进
        const from = mouthStartVis(originVis, castFacing, unit);
        const dir = unitVec(targetVis.x - from.x, targetVis.y - from.y, castFacing);
        const exit = this.rayExitFull(from.x, from.y, dir.x, dir.y);
        const reach = Math.max(exit * 1.14 + 90, 760 * unit * (0.94 + 0.14 * charge));
        const coneHalf = 0.2 + 0.045 * charge;
        const coneTan = Math.tan(coneHalf);
        const baseOffset = 98 * unit;
        const totalSec = (action.fxDurationMs ?? 1400) / 1000;
        const tIgnite = Math.min(0.14, Math.max(0.065, totalSec * 0.1));
        const post = action.frame / DUEL_FPS - tIgnite;
        if (post < 0) return false;
        const waveLife = 0.98 + 0.14 * charge;
        const wp = clamp(post / waveLife, 0, 1);
        const travel = 1 - Math.pow(1 - wp, 2.3);
        const waveFront = reach * (0.015 + 0.95 * travel) + 56 * unit;

        const lx = defVis.x - from.x;
        const ly = defVis.y - from.y;
        const localX = lx * dir.x + ly * dir.y;
        const localY = Math.abs(-lx * dir.y + ly * dir.x);
        if (localX < -24 || localX > Math.min(reach, waveFront)) return false;
        const halfWidth = Math.max(24, (Math.max(0, localX) + baseOffset) * coneTan + 24);
        return localY <= halfWidth;
      }
      case 'lp:railgun': {
        // 对齐原版 runRailgun：从硬币位置 railgunLaunchPoint 到 target 的高能光束
        const launch = railgunLaunchVis(originVis, castFacing, unit);
        const rdx = targetVis.x - launch.x;
        const rdy = targetVis.y - launch.y;
        const rawDist = Math.hypot(rdx, rdy);
        const dir = rawDist >= 28 ? { x: rdx / rawDist, y: rdy / rawDist } : { x: castFacing, y: 0 };
        const beamLen =
          rawDist >= 28 ? rawDist : Math.max(260, this.rayExitFull(launch.x, launch.y, dir.x, dir.y));
        const endX = launch.x + dir.x * beamLen;
        const endY = launch.y + dir.y * beamLen;
        const segDist = pointToSegmentDist(defVis.x, defVis.y, launch.x, launch.y, endX, endY);
        return segDist <= 56 + 14 * charge;
      }
      case 'lp:laser': {
        // 对齐原版 laser-fx.ts：从双眼中点到 target 的双束激光
        const eyes = laserEyesMidVis(originVis, castFacing, unit);
        const segDist = pointToSegmentDist(defVis.x, defVis.y, eyes.x, eyes.y, targetVis.x, targetVis.y);
        return segDist <= 46 + 12 * charge;
      }
      case 'lp:sonic':
        return dist <= 92;
      case 'lp:net': {
        // 对齐原版 net-fx.ts 网罩大小：BASE_NET_RADIUS(58) * (0.85 + 0.3*charge) * unit + 猪身半径
        const netRadius = Math.round(58 * (0.85 + 0.3 * charge) * unit + 48);
        // 路径经过即可捕获（网从起手快照点飞向瞄准点，走廊半宽 = 网罩半径 × 0.75）；落点范围内同样命中。
        // 起手后本体可走位，几何原点固定为出招瞬间位置，避免走位拉偏已发出的网。
        const netOriginX = action.castX ?? attacker.x;
        const netOriginY = (action.castY ?? attacker.y) + DUEL_PIG_OFFSET_Y;
        const segDist = pointToSegmentDist(defVis.x, defVis.y, netOriginX, netOriginY, targetVis.x, targetVis.y);
        return fromTarget <= netRadius || segDist <= netRadius * 0.75;
      }
      case 'lp:sandevistan': {
        // 对齐原版 sandevistan-fx.ts：仅在 Act 2 视觉 Hero Pig 沿轨迹扫过对手的瞬间结算（线段扫掠防跨帧穿透）
        const visOffsetY = DUEL_PIG_OFFSET_Y + SANDE_SVG_OFFSET_Y * unit;
        const curX = attacker.x;
        const curY = attacker.y + visOffsetY;
        const prevX = action.sandePrevX ?? curX;
        const prevY = action.sandePrevY ?? curY;
        const dVisY = defender.y + visOffsetY;
        return pointToSegmentDist(defender.x, dVisY, prevX, prevY, curX, curY) <= 82;
      }
      case 'lp:purple':
        return this.checkPurpleRange(attacker, defender, action, !isSustained);
      case 'lp:ram': {
        // 冲撞到落点后才结算，范围对齐原版 3 档裂纹（tier 0/1/2）
        if (!action.ramImpacted) return false;
        const tierRadius = charge < 0.4 ? 145 : charge < 0.82 ? 175 : 205;
        return fromTarget <= tierRadius;
      }
      case 'lp:blessing':
        // 对齐原版 108*0.8 = 86px 贴纸 + 猪身
        return fromTarget <= 104;
      case 'lp:herd': {
        // 对齐原版 runHerd：4 车道纵队从身后 110px 沿瞄准方向涌过
        const full = this.rayExitFull(originVis.x, originVis.y, ux, uy);
        const back = this.rayExitFull(originVis.x, originVis.y, -ux, -uy);
        const exitFwd = full + 100;
        const exitBack = back + 110;
        const span = exitFwd + exitBack;
        if (span < 1) return false;
        const herdUnit = clamp(unit, 0.8, 1.15);
        const bandHalf = 88 * herdUnit;
        const laneHalf = bandHalf * 0.82 + 14 + 37 * herdUnit;
        const ddx = defVis.x - originVis.x;
        const ddy = defVis.y - originVis.y;
        const proj = ddx * ux + ddy * uy;
        const perp = Math.abs(-ddx * uy + ddy * ux);
        if (perp > laneHalf) return false;
        const uProj = (proj + exitBack) / span;
        const travelFrames = 0.69 * moveTotalFramesForAction(move, action);
        const t = action.frame;
        const front = -0.07 + t / travelFrames;
        const tail = -0.36 + t / travelFrames;
        const pigHalfU = (30 * herdUnit) / span;
        return uProj + pigHalfU >= tail && uProj - pigHalfU <= front;
      }
      case 'lp:firework': {
        // 1 发紧聚目标，2-3 发礼花向两侧散开
        const radius = Math.round(155 + 65 * charge);
        return fromTarget <= radius;
      }
      case 'lp:meepo': {
        // 围殴中心对齐 meepoFightLayout.center
        const cx = action.meepoCenterX ?? tx;
        const cy = action.meepoCenterY ?? ty;
        return (
          action.frame >= (action.meepoArriveFrame ?? 0) &&
          Math.hypot(defender.x - cx, defender.y - cy) <= 185
        );
      }
    }
  }

  private resolveCombat(): void {
    const s = this.state;
    if (s.over) return;
    const p = s.player;
    const d = s.dummy;

    const pickActive = (attacker: DuelFighter): DuelMoveDef | null => {
      if (attacker.action.kind !== 'attack' || attacker.action.resolved) return null;
      const act = attacker.action;
      if (act.rehitCooldown && act.rehitCooldown > 0) return null;
      const def = DUEL_MOVES[act.move];
      // 排期型招式（烟花/群殴）：只在排定拍点帧检查首段命中
      if (act.hitScheduleFrames && act.hitScheduleFrames.length > 0) {
        const idx = act.hitScheduleIndex ?? 0;
        if (idx >= act.hitScheduleFrames.length) return null;
        return act.frame >= act.hitScheduleFrames[idx] ? def : null;
      }
      return isMoveActiveFrame(def, act.frame, act) ? def : null;
    };

    let pMove = pickActive(p);
    let dMove = pickActive(d);
    // 可重复命中招式（旋转冲撞）：对手倒地期间不判定（保留后续再撞机会，也不产生 whiff 刷屏）
    if (pMove?.rehit && d.action.kind === 'knockdown') pMove = null;
    if (dMove?.rehit && p.action.kind === 'knockdown') dMove = null;

    const handleMiss = (move: DuelMoveDef, attacker: DuelFighter): void => {
      if (attacker.action.kind !== 'attack') return;
      const act = attacker.action;
      if (act.hitScheduleFrames && act.hitScheduleFrames.length > 0) {
        // 排期拍点落空：推进到下一拍，不提前作废后续礼花/分身扑击！
        act.hitScheduleIndex = (act.hitScheduleIndex ?? 0) + 1;
        return;
      }
      // 持续型/位移扫掠型/飞行单球招式在活跃期内不因单帧未中就作废整招
      if (
        !move.continuous &&
        move.id !== 'act:tap' &&
        move.id !== 'act:toss' &&
        move.id !== 'lp:sonic' &&
        move.id !== 'lp:sandevistan' &&
        move.id !== 'lp:ram' &&
        move.id !== 'lp:red'
      ) {
        act.resolved = true;
      }
    };

    if (pMove && !this.isMoveInRange(pMove, p, d, false)) {
      handleMiss(pMove, p);
      pMove = null;
    }
    if (dMove && !this.isMoveInRange(dMove, d, p, false)) {
      handleMiss(dMove, d);
      dMove = null;
    }

    if (!pMove && !dMove) {
      this.resolveSustainedTicks('player', p, d);
      this.resolveSustainedTicks('dummy', d, p);
      this.checkKo();
      return;
    }

    const pBeatDmg =
      pMove && p.action.kind === 'attack' && p.action.hitScheduleFrames
        ? this.scheduledBeatDamage(pMove, p.action, p.action.hitScheduleIndex ?? 0)
        : undefined;
    const dBeatDmg =
      dMove && d.action.kind === 'attack' && d.action.hitScheduleFrames
        ? this.scheduledBeatDamage(dMove, d.action, d.action.hitScheduleIndex ?? 0)
        : undefined;
    const rehitOverrideDamage = (move: DuelMoveDef, fighter: DuelFighter): number | undefined => {
      const act = fighter.action;
      if (act.kind !== 'attack' || !move.rehit || (act.hitCount ?? 0) === 0) return undefined;
      const base = scaleDuelDamage(move.id, move.damage, act.charge ?? 1);
      return Math.max(1, Math.round(base * move.rehit.damageRatio));
    };
    const pa = p.action.kind === 'attack' ? p.action : null;
    const da = d.action.kind === 'attack' ? d.action : null;
    let pOut = pMove && pa ? this.evaluate('player', pMove, pa, d, pBeatDmg ?? rehitOverrideDamage(pMove, p)) : null;
    let dOut = dMove && da ? this.evaluate('dummy', dMove, da, p, dBeatDmg ?? rehitOverrideDamage(dMove, d)) : null;

    // Strike 对 Throw 同帧相遇：Strike 胜，投技不结算。
    if (pOut?.kind === 'hit' && dOut?.kind === 'hit' && pMove && dMove) {
      if (pMove.kind === 'strike' && dMove.kind === 'throw') dOut = null;
      else if (dMove.kind === 'strike' && pMove.kind === 'throw') pOut = null;
    }

    // 任一方有甲时按同帧快照分别结算；只有双方都能被打断才进入相杀。
    if (pOut?.kind === 'hit' && dOut?.kind === 'hit' && !pOut.armor && !dOut.armor && pMove && dMove) {
      if (p.action.kind === 'attack') p.action.resolved = true;
      if (d.action.kind === 'attack') d.action.resolved = true;
      this.detachOrCancelAttack('player');
      this.detachOrCancelAttack('dummy');
      p.hp = Math.max(0, p.hp - dOut.damage);
      d.hp = Math.max(0, d.hp - pOut.damage);
      p.action = { kind: 'hitstun', frames: DUEL_TRADE_HITSTUN_FRAMES };
      d.action = { kind: 'hitstun', frames: DUEL_TRADE_HITSTUN_FRAMES };
      p.zoneCharging = d.zoneCharging = false;
      p.zoneArmor = d.zoneArmor = 0;
      this.purpleArmorGranted.player = 0;
      this.purpleArmorGranted.dummy = 0;
      clearAdvantage(p, d);
      this.events.push({
        type: 'trade',
        playerMove: pMove.id,
        dummyMove: dMove.id,
        playerDamage: dOut.damage,
        dummyDamage: pOut.damage,
      });
      this.checkKo();
      return;
    }

    if (pMove && pOut && pa) this.applyOutcome('player', pMove, pOut, p, d, pa);
    if (dMove && dOut && da) this.applyOutcome('dummy', dMove, dOut, d, p, da);
    this.resolveSustainedTicks('player', p, d);
    this.resolveSustainedTicks('dummy', d, p);
    this.checkKo();
  }

  /** 节拍决定何时采样；免疫、领域、破盾、霸体和打断复用首击规则。 */
  private resolveSustainedTicks(side: DuelSide, attacker: DuelFighter, defender: DuelFighter, action: DuelAction = attacker.action): void {
    if (this.state.over || action.kind !== 'attack' || action.blocked) return;
    const move = DUEL_MOVES[action.move];
    const sustain = move.sustained;
    if (!sustain) return;
    const target = defender.action.kind;
    if (move.id === 'lp:candle' && action.candleLingerTicksLeft && !action.candleLingerCooldown) {
      const total = moveTotalFramesForAction(move, action);
      const start = Math.max((action.candleFlightFrames ?? 24) + 10, Math.round(total * 0.65));
      if (action.frame >= start && action.frame <= total - 2 && target !== 'guard' && target !== 'blockstun' &&
          this.isCandleInLingerCluster(attacker, defender, action)) {
        const damage = scaleDuelDamage(move.id, sustain.lingerDamage ?? sustain.damage, action.charge ?? 1);
        const out = this.evaluate(side, move, action, defender, damage, 'linger');
        if (out.kind !== 'whiff') {
          action.candleLingerTicksLeft -= 1;
          action.candleLingerCooldown = 10;
          this.applyOutcome(side, move, out, attacker, defender, action, true);
          return;
        }
      }
    }
    if (!action.resolved) return;
    const schedule = action.hitScheduleFrames;
    let damage: number;
    let final: boolean;
    if (schedule) {
      const index = action.hitScheduleIndex ?? 0;
      if (index >= schedule.length || action.frame < schedule[index]) return;
      // 排期无论命中与否只采样一次，不能把漏掉的一拍挤到下一帧。
      action.hitScheduleIndex = index + 1;
      final = index + 1 === schedule.length;
      damage = this.scheduledBeatDamage(move, action, index);
    } else {
      if (!action.ticksLeft || action.tickCooldown) return;
      if (action.frame > (action.activeEndFrame ?? Infinity) || target === 'knockdown' || target === 'blockstun') {
        action.ticksLeft = 0;
        return;
      }
      final = action.ticksLeft === 1;
      damage = scaleDuelDamage(move.id, sustain.damage, action.charge ?? 1);
    }
    if ((target === 'guard' && move.block !== 'break') || target === 'blockstun' || !this.isMoveInRange(move, attacker, defender, true, action)) return;
    const out = this.evaluate(side, move, action, defender, damage, final ? 'final' : 'tick');
    if (!schedule && action.ticksLeft) {
      action.ticksLeft -= 1;
      action.tickCooldown = action.tickInterval ?? sustain.interval;
    }
    this.applyOutcome(side, move, out, attacker, defender, action, true);
  }

  /**
   * 术式顺转「苍」（lp:blue）持续吸引场：
   * 活跃苍球在 185px 引力圈内，每帧将未闪避/未倒地/未举防的对手平滑拉向蓝球球心（2.35px/F，正常走位与翻滚可挣脱）。
   */
  private applyLimitlessOrbForces(): void {
    const s = this.state;
    if (s.over) return;
    const pairs: Array<[DuelFighter, DuelFighter]> = [
      [s.player, s.dummy],
      [s.dummy, s.player],
    ];
    for (const [attacker, defender] of pairs) {
      const defKind = defender.action.kind;
      if (defKind === 'knockdown' || defKind === 'barrier' || defKind === 'guard') continue;
      if (defKind === 'evade' && defender.action.frame <= DUEL_EVADE_WINDOW_FRAMES) continue;
      if (
        defKind === 'attack' &&
        isMoveInvulnFrame(DUEL_MOVES[defender.action.move], defender.action.frame)
      ) {
        continue;
      }
      const candidates: AttackAction[] = [];
      if (attacker.action.kind === 'attack' && attacker.action.move === 'lp:blue') {
        candidates.push(attacker.action);
      }
      for (const det of attacker.detachedAttacks) {
        if (det.move === 'lp:blue') candidates.push(det);
      }
      for (const act of candidates) {
        const orb = sampleLimitlessOrb(act, attacker);
        if (!orb || orb.phase !== 'active') continue;
        const dx = orb.x - defender.x;
        const dy = orb.y - defender.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 24 || dist > orb.fieldRadius) continue;
        const pull = 2.35 * (0.55 + 0.45 * (1 - dist / orb.fieldRadius));
        defender.x += (dx / dist) * pull;
        defender.y += (dy / dist) * pull;
        this.clampToArena(defender);
      }
    }
  }

  /** 推动：把被击中的对手沿瞄准（光束）方向推退 `move.pushPerHit` 像素，并限制在场地内。 */
  private pushDefender(
    attacker: DuelFighter,
    defender: DuelFighter,
    action: AttackAction | null,
    move: DuelMoveDef,
  ): void {
    const push = move.pushPerHit;
    if (!push) return;
    const ux = action?.aimX ?? attacker.facing;
    const uy = action?.aimY ?? 0;
    defender.x += ux * push;
    defender.y += uy * push;
    this.clampToArena(defender);
  }

  /** 洗劫：按造成伤害的比例回复攻方生命（上限 DUEL_MAX_HP），并发出回血事件。 */
  private applyLifesteal(side: DuelSide, attacker: DuelFighter, move: DuelMoveDef, dealtDamage: number): void {
    if (!move.lifesteal || dealtDamage <= 0) return;
    const heal = Math.min(DUEL_MAX_HP - attacker.hp, Math.max(1, Math.round(dealtDamage * move.lifesteal)));
    if (heal <= 0) return;
    attacker.hp += heal;
    this.events.push({ type: 'heal', side, amount: heal });
  }

  private applyOutcome(
    side: DuelSide,
    move: DuelMoveDef,
    out: Outcome,
    attacker: DuelFighter,
    defender: DuelFighter,
    act: AttackAction,
    followup = false,
  ): void {
    const defenderSide = side === 'player' ? 'dummy' : 'player';
    if (!followup) {
      if (out.kind === 'hit' && move.rehit) {
        act.hitCount = (act.hitCount ?? 0) + 1;
        if (act.hitCount >= move.rehit.maxHits) act.resolved = true;
        else act.rehitCooldown = move.rehit.cooldown;
      } else if (out.kind === 'whiff' && move.rehit) {
        act.rehitCooldown = 6;
      } else {
        act.resolved = true;
        if (act.hitScheduleFrames) act.hitScheduleIndex = (act.hitScheduleIndex ?? 0) + 1;
      }
      // 命中、闪过、霸体和屏障都消耗这一拍，不能同帧再跳一次。
      const sustain = move.sustained;
      if (sustain && !act.hitScheduleFrames) {
        let interval = sustain.interval;
        const end = act.activeEndFrame ?? moveTotalFramesForAction(move, act) - 4;
        if (move.id === 'lp:purple') {
          interval = clamp(Math.floor((end - act.frame - 4) / sustain.ticks), 8, interval);
        } else if (move.id === 'lp:candle' && act.frame <= (act.candleFlightFrames ?? 24) + 6) {
          interval = clamp(Math.floor((end - act.frame - 14) / sustain.ticks), 10, interval);
        }
        act.tickInterval = act.tickCooldown = interval;
      }
    }
    if (out.kind === 'whiff') {
      this.events.push({ type: 'whiff', attacker: side, defender: defenderSide, move: move.id, reason: out.reason });
      return;
    }
    if (out.kind === 'autoGuard') {
      const cd = this.fighterTraits(defenderSide)?.autoGuardCooldownFrames ?? 240;
      defender.autoGuardCooldown = cd;
      act.blocked = true;
      act.ticksLeft = 0;
      this.events.push({ type: 'autoGuard', side: defenderSide, attacker: side, move: move.id });
      return;
    }
    if (out.kind === 'block') {
      act.blocked = true;
      act.ticksLeft = 0;
      defender.action = { kind: 'blockstun', frames: out.stun };
      attacker.lastMove = defender.lastMove = move.id;
      const advantage = recordAdvantage(attacker, defender);
      this.events.push({ type: 'block', attacker: side, defender: defenderSide, move: move.id, advantage });
      return;
    }
    if (out.kind === 'absorb') {
      this.absorbIntoBarrier(side, defenderSide, defender, move.id, out.damage);
      attacker.lastMove = defender.lastMove = move.id;
      recordAdvantage(attacker, defender, false);
      return;
    }
    if (out.barrierBreak) this.breakBarrier(defenderSide, defender);
    defender.hp = Math.max(0, defender.hp - out.damage);
    this.applyLifesteal(side, attacker, move, out.damage);
    if (out.armor) {
      defender.zoneArmor = Math.max(0, defender.zoneArmor - (out.armorCost ?? 1));
    } else {
      if (move.pull) {
        defender.x = (attacker.x + defender.x) / 2;
        defender.y = (attacker.y + defender.y) / 2;
        this.clampToArena(defender);
        // 仅当攻方仍在执行本招时截断收招为收网 14F；若网已离手独立命中（攻方中途被打断）则不覆盖攻方状态。
        if (attacker.action === act) {
          act.totalFrames = act.frame + DUEL_NET_REEL_FRAMES - 1;
          act.activeEndFrame = act.frame;
        } else {
          act.resolved = true;
        }
        this.events.push({ type: 'pull', side: defenderSide, x: defender.x, y: defender.y });
      }
      if (move.pushPerHit) this.pushDefender(attacker, defender, act, move);
      if (move.id === 'lp:fire' && act.blue) {
        const duration = this.fighterTraits(defenderSide)?.blueSlowDurationMultiplier ?? 1;
        defender.slowFrames = Math.round(DUEL_SLOW_FRAMES * duration);
        this.events.push({ type: 'slow', side: defenderSide });
      }
      this.interrupt(defenderSide, out.stun, out.knockdown, move.id === 'lp:purple');
      attacker.lastMove = defender.lastMove = move.id;
      const pending = act.hitScheduleFrames
        ? (act.hitScheduleIndex ?? 0) < act.hitScheduleFrames.length
        : (act.ticksLeft ?? 0) > 0 || (act.candleLingerTicksLeft ?? 0) > 0;
      recordAdvantage(attacker, defender, !pending);
    }
    this.events.push({
      type: 'hit',
      attacker: side,
      defender: defenderSide,
      move: move.id,
      damage: out.damage,
      knockdown: out.knockdown,
      armor: out.armor,
      followup,
      fireResisted: out.fireResisted,
    });
  }

  private interrupt(side: DuelSide, frames: number, knockdown: boolean, dizzy = false): void {
    const f = this.state[side];
    const current = f.action;
    if (current.kind === 'guardPrep') this.interruptBarrierPrep(side);
    if (current.kind === 'attack') this.detachOrCancelAttack(side);
    f.zoneCharging = false;
    f.zoneArmor = 0;
    this.purpleArmorGranted[side] = 0;
    if (side === 'player' && this.playerHoldStill) {
      this.setHoldStill(false);
      this.setPlayerCharge(null);
    }
    // 余火、猪群等独立跳伤不能覆盖掉更长的控制。
    if (current.kind === 'hitstun' && !knockdown && current.frames >= frames) return;
    f.action = knockdown ? { kind: 'knockdown', frames } : { kind: 'hitstun', frames, dizzy };
  }

  /** 群殴（lp:meepo）蓄力或出招期间免投：`Throw`（顶飞/捕获网）对群殴中的猪挥空；与霸体规则独立、双方同规则。 */
  private isMeepoThrowImmune(side: DuelSide): boolean {
    const f = this.state[side];
    if (f.action.kind === 'attack' && f.action.move === 'lp:meepo') return true;
    if (f.action.kind !== 'idle') return false;
    if (side === 'player') return this.playerHoldStill && this.playerChargeMove === 'lp:meepo';
    return this.dummyAI.chargingMove() === 'lp:meepo';
  }

  /**
   * 维护双方「蓄力 / 持续释放」霸体状态（每轮基础 1 次，字段 zoneCharging/zoneArmor 为既有命名）：
   * - 蓄力期（任意位置）：玩家左键蓄力站定 / 木桩踩区蓄力 / 木桩技能连发蓄力；
   * - 持续释放期：continuous 持续技 attack 动作中（与蓄力共用同一层，cast 衔接不重复补充）；
   * - 虚式「茈」：半蓄、满蓄各 +1 层霸体，独立于咏唱提示音；
   *   进入持续攻击首帧再 +1 层（`purpleArmorGranted` 一次性发放，T-0213）；
   * - 群殴（`lp:meepo`）加强：发出进入攻击首帧再 +1 层霸体（`meepoArmorGranted` 一次性发放）；
   * - 投技（顶飞/捕获网）与碎屏冲撞（`lp:ram`）可破 2 层霸体，无法破 ≥3 层霸体（削 2 层不打断）。
   */
  private updateZoneChargeArmor(): void {
    const s = this.state;
    const sides: Array<[DuelSide, DuelFighter, boolean, DuelMoveId | null, number | null]> = [
      ['player', s.player, this.playerHoldStill, this.playerChargeMove, this.playerChargeRatio],
      [
        'dummy',
        s.dummy,
        this.dummyAI.isChargingInZone() || this.dummyAI.isSpamCharging(),
        this.dummyAI.chargingMove(),
        this.dummyAI.chargeRatio(),
      ],
    ];
    for (const [side, f, charging, chargeMove, chargeRatio] of sides) {
      const continuousAttack =
        f.action.kind === 'attack' && (DUEL_MOVES[f.action.move].continuous ?? false) &&
        f.action.frame <= (f.action.activeEndFrame ?? moveTotalFramesForAction(DUEL_MOVES[f.action.move], f.action));
      const armorActive = (charging && f.action.kind === 'idle') || continuousAttack;
      if (armorActive && !f.zoneCharging) f.zoneArmor = DUEL_ZONE_ARMOR_HITS;
      if (charging && f.action.kind === 'idle' && chargeMove === 'lp:purple') {
        const progress = chargeRatio ?? 0;
        const earned = progress >= 1 ? 2 : progress >= 0.5 ? 1 : 0;
        if (earned > this.purpleArmorGranted[side]) {
          f.zoneArmor += earned - this.purpleArmorGranted[side];
          this.purpleArmorGranted[side] = earned;
        }
      } else {
        this.purpleArmorGranted[side] = 0;
      }
      if (
        continuousAttack &&
        f.action.kind === 'attack' &&
        f.action.move === 'lp:purple' &&
        !f.action.purpleArmorGranted
      ) {
        // 虚式发射瞬间再加一层霸体：本次出招只发放一次
        f.zoneArmor += DUEL_PURPLE_LAUNCH_ARMOR_HITS;
        f.action.purpleArmorGranted = true;
      }
      if (
        continuousAttack &&
        f.action.kind === 'attack' &&
        f.action.move === 'lp:meepo' &&
        !f.action.meepoArmorGranted
      ) {
        // 群殴发出瞬间再加一层霸体：本次出招只发放一次
        f.zoneArmor += DUEL_MEEPO_LAUNCH_ARMOR_HITS;
        f.action.meepoArmorGranted = true;
      }
      if (!armorActive) f.zoneArmor = 0;
      f.zoneCharging = armorActive;
    }
  }

  private checkKo(): void {
    const s = this.state;
    if (s.over) return;
    if (s.dummy.hp <= 0) {
      if (s.config.autoRecover) {
        // 自动复原：木桩血量清空即回满继续练习（飘字反馈），不结束对局。
        s.dummy.hp = DUEL_MAX_HP;
        this.events.push({ type: 'heal', side: 'dummy', amount: DUEL_MAX_HP });
      } else {
        s.over = 'player';
        this.events.push({ type: 'ko', winner: 'player' });
        return;
      }
    }
    if (s.player.hp <= 0) {
      s.over = 'dummy';
      this.events.push({ type: 'ko', winner: 'dummy' });
    }
  }

  /* ---------------- 场景专属动态机关（食肆街炭火圈 / 魔法林星光泉） ---------------- */

  private updateStageHazards(): void {
    const s = this.state;
    const stage = s.config.stage ?? 'backyard';
    if (s.over || (stage !== 'tavern' && stage !== 'glade')) {
      s.stageHazard = null;
      return;
    }

    if (s.stageHazard === null) {
      if (s.frame < this.nextHazardFrame) return;
      if (stage === 'tavern') {
        // 烈焰食肆街：在中场偏双方附近生成可预警躲避（或用屏障吸收反震！）的炭火火星圈
        const midX = clamp((s.player.x + s.dummy.x) * 0.5 + (Math.random() - 0.5) * 260, 240, DUEL_ARENA_WIDTH - 240);
        const midY = clamp((s.player.y + s.dummy.y) * 0.5 + (Math.random() - 0.5) * 180, 190, DUEL_MAX_Y - 90);
        s.stageHazard = {
          id: this.nextHazardId++,
          kind: 'ember',
          x: Math.round(midX),
          y: Math.round(midY),
          radius: 96,
          framesLeft: 102,
          warnFrames: 84,
          elapsed: 0,
          triggered: false,
        };
        this.nextHazardFrame = s.frame + 420;
      } else {
        // 星月魔法林：中场附近盛开争夺型星光泉（踩入回血 +55 并补 1 次闪避充能）
        const sx = Math.round(DUEL_ARENA_WIDTH * 0.5 + (Math.random() - 0.5) * 220);
        const sy = Math.round((DUEL_MIN_Y + DUEL_MAX_Y) * 0.5 + (Math.random() - 0.5) * 150);
        s.stageHazard = {
          id: this.nextHazardId++,
          kind: 'spring',
          x: sx,
          y: sy,
          radius: 98,
          framesLeft: 210,
          warnFrames: 30,
          elapsed: 0,
          triggered: false,
        };
        this.nextHazardFrame = s.frame + 510;
      }
      return;
    }

    const hz = s.stageHazard;
    hz.elapsed += 1;
    hz.framesLeft -= 1;

    if (hz.kind === 'ember' && !hz.triggered && hz.elapsed >= hz.warnFrames) {
      hz.triggered = true;
      this.events.push({ type: 'stageHazardBurst', kind: 'ember', x: hz.x, y: hz.y, radius: hz.radius });
      for (const side of ['player', 'dummy'] as const) {
        const f = s[side];
        if (Math.hypot(f.x - hz.x, f.y - hz.y) > hz.radius) continue;
        const sideTraits = this.fighterTraits(side);
        if (sideTraits?.immuneFire) continue;
        if (f.action.kind === 'knockdown') continue;
        if (f.action.kind === 'evade' && f.action.frame <= DUEL_EVADE_WINDOW_FRAMES) continue;
        if (f.action.kind === 'attack' && isMoveInvulnFrame(DUEL_MOVES[f.action.move], f.action.frame)) continue;
        const emberMult = sideTraits?.fireDamageMultiplier ?? 1;
        const emberDmg = Math.max(1, Math.round(55 * emberMult));
        const emberResisted = emberMult < 1;
        if (f.action.kind === 'barrier') {
          if (f.action.absorbed + emberDmg <= f.action.absorbCap) {
            this.absorbIntoBarrier(side === 'player' ? 'dummy' : 'player', side, f, 'lp:candle', emberDmg);
          } else {
            this.breakBarrier(side, f);
          }
          continue;
        }
        f.hp = Math.max(0, f.hp - emberDmg);
        this.events.push({
          type: 'hit',
          attacker: side === 'player' ? 'dummy' : 'player',
          defender: side,
          move: 'lp:candle',
          damage: emberDmg,
          knockdown: false,
          armor: f.zoneCharging && f.zoneArmor > 0,
          fireResisted: emberResisted,
        });
      }
      this.checkKo();
    } else if (hz.kind === 'spring' && !hz.triggered && hz.elapsed >= hz.warnFrames) {
      for (const side of ['player', 'dummy'] as const) {
        const f = s[side];
        if (Math.hypot(f.x - hz.x, f.y - hz.y) <= hz.radius) {
          hz.triggered = true;
          const gain = Math.min(55, DUEL_MAX_HP - f.hp);
          if (gain > 0) {
            f.hp += gain;
            this.events.push({ type: 'heal', side, amount: gain });
          }
          const maxEvade = this.evadeMaxChargesFor(side);
          if (f.evadeCharges < maxEvade) {
            f.evadeCharges = Math.min(maxEvade, f.evadeCharges + 1);
            if (f.evadeCharges >= maxEvade) f.evadeCooldown = 0;
          }
          this.events.push({ type: 'stageHazardBurst', kind: 'spring', x: hz.x, y: hz.y, radius: hz.radius });
          hz.framesLeft = Math.min(hz.framesLeft, 14);
          break;
        }
      }
    }

    if (hz.framesLeft <= 0) {
      s.stageHazard = null;
    }
  }

  /* ---------------- 技能区（2D 平面） ---------------- */

  private targetZoneCount(): number {
    const base = this.state.config.stage === 'glade' ? 4 : DUEL_ZONE_COUNT;
    const bonus = this.state.config.playerTraits?.zoneCapacityBonus ?? 0;
    return base + Math.max(0, Math.floor(bonus));
  }

  private zoneRefillFrames(): number {
    return this.state.config.stage === 'shrine' ? 200 : DUEL_ZONE_REFILL_FRAMES;
  }

  private makeZone(move: DuelMoveId, point: DuelPoint): DuelZone {
    return { id: this.nextZoneId++, move, x: point.x, y: point.y };
  }

  private spawnInitialZones(): void {
    const s = this.state;
    this.nextRefillFrame = s.frame + this.zoneRefillFrames();
    if (s.config.zoneMode === 'all') {
      const count = Math.min(DUEL_ZONE_SEQUENCE.length, DUEL_ZONE_ALL_POINTS.length);
      for (let i = 0; i < count; i += 1) {
        s.zones.push(this.makeZone(DUEL_ZONE_SEQUENCE[i], DUEL_ZONE_ALL_POINTS[i]));
      }
      return;
    }
    if (s.config.zoneMode === 'fixed') {
      const fixedCount = Math.min(this.targetZoneCount(), DUEL_ZONE_FIXED_POINTS.length);
      for (let i = 0; i < fixedCount; i += 1) {
        const move = DUEL_ZONE_SEQUENCE[(this.fixedCursor + i) % DUEL_ZONE_SEQUENCE.length];
        s.zones.push(this.makeZone(move, DUEL_ZONE_FIXED_POINTS[i]));
      }
      this.fixedCursor = (this.fixedCursor + fixedCount) % DUEL_ZONE_SEQUENCE.length;
      return;
    }
    const count = this.targetZoneCount();
    for (let i = 0; i < count; i += 1) this.spawnRandomZone();
  }

  private randomZonePoint(): DuelPoint {
    const zones = this.state.zones;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const x = DUEL_ZONE_MIN_X + Math.random() * (DUEL_ZONE_MAX_X - DUEL_ZONE_MIN_X);
      const y = DUEL_ZONE_MIN_Y + Math.random() * (DUEL_ZONE_MAX_Y - DUEL_ZONE_MIN_Y);
      if (zones.every((zone) => Math.hypot(zone.x - x, zone.y - y) >= DUEL_ZONE_MIN_GAP)) {
        return { x: Math.round(x), y: Math.round(y) };
      }
    }
    let best: DuelPoint = { x: DUEL_ZONE_MIN_X, y: DUEL_ZONE_MIN_Y };
    let bestGap = -1;
    for (let gx = 0; gx < 2; gx += 1) {
      for (let gy = 0; gy < 2; gy += 1) {
        const point: DuelPoint = {
          x: Math.round(DUEL_ZONE_MIN_X + ((DUEL_ZONE_MAX_X - DUEL_ZONE_MIN_X) * (gx + 0.5)) / 2),
          y: Math.round(DUEL_ZONE_MIN_Y + ((DUEL_ZONE_MAX_Y - DUEL_ZONE_MIN_Y) * (gy + 0.5)) / 2),
        };
        const gap =
          zones.length === 0 ? Infinity : Math.min(...zones.map((z) => Math.hypot(z.x - point.x, z.y - point.y)));
        if (gap > bestGap) {
          bestGap = gap;
          best = point;
        }
      }
    }
    return best;
  }

  private pickFreeMove(): DuelMoveId {
    const taken = new Set(this.state.zones.map((zone) => zone.move));
    const stage = this.state.config.stage ?? 'backyard';
    const stagePreferred: readonly DuelMoveId[] | null =
      stage === 'shrine'
        ? ['lp:purple', 'lp:sandevistan', 'lp:railgun', 'lp:sonic', 'lp:laser', 'lp:ram', 'lp:net']
        : stage === 'tavern'
          ? ['lp:fire', 'lp:candle', 'lp:firework', 'lp:ram', 'lp:squeal', 'lp:herd', 'lp:meepo']
          : null;
    if (stagePreferred) {
      const prefFree = stagePreferred.filter((m) => !taken.has(m));
      if (prefFree.length > 0 && Math.random() < 0.72) {
        return prefFree[Math.floor(Math.random() * prefFree.length)];
      }
    }
    const free = DUEL_ZONE_SEQUENCE.filter((move) => !taken.has(move));
    const pool = free.length > 0 ? free : DUEL_ZONE_SEQUENCE;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private spawnRandomZone(): void {
    this.state.zones.push(this.makeZone(this.pickFreeMove(), this.randomZonePoint()));
  }

  /** 技能区只在成功起手时消耗（蓄力被取消/打断不消耗）；全招测试场常驻不消耗。 */
  private consumeZone(zoneId: number): void {
    const s = this.state;
    if (s.config.zoneMode === 'all') return;
    const index = s.zones.findIndex((zone) => zone.id === zoneId);
    if (index < 0) return;
    const [zone] = s.zones.splice(index, 1);
    this.events.push({ type: 'zoneConsumed', move: zone.move });
  }

  /** 每周期最多补 1 个（竹林神社 200F / 其余 300F；魔法林上限 4 区 / 其余 3 区）；测试场不补刷。 */
  private updateZones(): void {
    const s = this.state;
    if (s.config.zoneMode === 'all') return;
    if (s.frame < this.nextRefillFrame) return;
    this.nextRefillFrame = s.frame + this.zoneRefillFrames();
    if (s.zones.length >= this.targetZoneCount()) return;
    if (s.config.zoneMode === 'fixed') {
      const move = DUEL_ZONE_SEQUENCE[this.fixedCursor % DUEL_ZONE_SEQUENCE.length];
      this.fixedCursor = (this.fixedCursor + 1) % DUEL_ZONE_SEQUENCE.length;
      const slot =
        DUEL_ZONE_FIXED_POINTS.find((pt) =>
          s.zones.every((zone) => Math.hypot(zone.x - pt.x, zone.y - pt.y) > 40),
        ) ?? this.randomZonePoint();
      s.zones.push(this.makeZone(move, slot));
    } else {
      this.spawnRandomZone();
    }
  }

  private rerollZones(): void {
    this.state.zones = [];
    this.spawnInitialZones();
  }
}
