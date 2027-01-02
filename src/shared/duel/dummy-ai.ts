import {
  DUEL_ARENA_WIDTH,
  DUEL_BARRIER_MIN_CHARGE_FRAMES,
  DUEL_DUMMY_REACT_DELAY_FRAMES,
  DUEL_DUMMY_TOSS_WINDUP_FRAMES,
  DUEL_DUMMY_ZONE_TOLERANCE,
  DUEL_EVADE_WINDOW_FRAMES,
  DUEL_HOLD_FRAMES,
  DUEL_MARGIN_X,
  DUEL_MAX_HP,
  DUEL_MAX_Y,
  DUEL_MIN_Y,
  DUEL_ZONE_HOLD_FRAMES,
  DUEL_ZONE_RADIUS,
  type DuelAction,
  type DuelDummyMode,
  type DuelFighterTraits,
  type DuelMoveId,
  type DuelZone,
} from './types';
import { DUEL_MOVES, DUEL_ZONE_SEQUENCE } from './moves';

/** 木桩/群友 Boss 每帧看到的世界快照（纯数据，便于单测）。 */
export interface DummyWorldView {
  frame?: number;
  dummyX: number;
  dummyY: number;
  dummyHp?: number;
  playerHp?: number;
  maxHp?: number;
  dummyAction: DuelAction;
  dummyAutoGuardCooldown?: number;
  zones: readonly DuelZone[];
  mode: DuelDummyMode;
  useZone: boolean;
  over: boolean;
  playerX: number;
  playerY: number;
  playerDist: number;
  playerRecoveryFrames?: number;
  playerEvadeCharges?: number;
  dummyTapCooldown: number;
  dummyTossCooldown: number;
  /** 玩家当前动作种类（反应/Boss 模式观测用）。 */
  playerActionKind: DuelAction['kind'];
  /** 玩家当前攻击招式（不在攻击中为 null）。 */
  playerMoveId: DuelMoveId | null;
  /** 玩家当前攻击的判定类型（strike/throw）。 */
  playerMoveKind: 'strike' | 'throw' | null;
  /** 玩家当前攻击帧（不在攻击中为 0）。 */
  playerMoveFrame: number;
  /** 玩家当前攻击锁定起手帧数。 */
  playerMoveStartupFrames: number | null;
  /** 玩家当前蓄力中的招式（不在蓄力时为 null；由 UI 层注入，反应/Boss 模式预备段观测用）。 */
  playerChargeMove: DuelMoveId | null;
  /** 玩家当前蓄力进度 0..1（不在蓄力时为 null）。 */
  playerChargeRatio: number | null;
  dummyEvadeCharges: number;
  dummyBarrierCooldown: number;
  /** 木桩当前屏障蓄力帧数（不在 guardPrep 时为 0）。 */
  dummyGuardPrepFrames: number;
  /** 角色特性配置（群友猪 Boss 对战时注入；木桩练习场为 undefined）。 */
  traits?: DuelFighterTraits;
}

export interface DummyIntent {
  /** 保持在防御（Guard）状态。 */
  guard?: boolean;
  /** 开始/保持屏障蓄力（guardPrep）。 */
  barrierHold?: boolean;
  /** 松开屏障蓄力开盾。 */
  barrierRelease?: boolean;
  /** 立即翻滚闪避（可附带战术引导点，默认背离玩家）。 */
  evade?: boolean;
  /** 翻滚闪避的目标引导坐标（用于侧闪绕后 / 脱离角落，避免傻撞栅栏）。 */
  evadeTarget?: { x: number; y: number };
  /** 空闲或带盾时朝该二维坐标移动。 */
  target?: { x: number; y: number };
  /** 空闲时立刻起手指定招式（可带技能区 id 与蓄力比例；aimPoint 缺省由引擎按玩家位置处理）。 */
  startMove?: {
    move: DuelMoveId;
    zoneId?: number;
    chargeRatio?: number;
    aimPoint?: { x: number; y: number };
  };
}

/** 技能连发蓄力：普通招满蓄按玩家同款 1450ms（87F）；虚式「茈」必须满 2400ms 咏唱（144F）才发。 */
const SPAM_FULL_CHARGE_FRAMES = 87;
const SPAM_PURPLE_CHANT_FRAMES = 144;
/** 技能连发发招后停顿帧数（3s）。 */
const SPAM_COOLDOWN_FRAMES = 180;

/** 近战贴脸距离：走到这里就够得到 `act:tap`（判定 155px，留余量）。 */
const CHASE_STOP_DISTANCE = 118;
/** 进入这一距离内直接出 `act:tap`。 */
const MELEE_ATTACK_RANGE = 148;
/** 轻攻冷却中改用顶飞的贴身距离（`act:toss` 判定 170px）。 */
const TOSS_ATTACK_RANGE = 155;
/** 两次木桩主动出招之间的最短间隔帧。 */
const AI_ATTACK_COOLDOWN_FRAMES = 18;
/** 受击反击模式：被打后保持进攻意愿的窗口帧数。 */
const COUNTER_AGGRO_FRAMES = 180;
/** 对战模式：远程开火射程上限。 */
const DUEL_AI_CAST_RANGE = 720;
/** 对战模式：两次远程开火之间的冷却帧数（90F = 1.5s）。 */
const DUEL_AI_CAST_COOLDOWN_FRAMES = 90;
/** 对战模式：每 N 发远程才允许一次镭射眼，其余贴符。 */
const DUEL_AI_LASER_EVERY_N_SHOTS = 3;
/** 对战模式：连续轻攻 N 次后，下一次近战起手改用顶飞。 */
const DUEL_AI_TAP_STREAK_BEFORE_TOSS = 2;
/** 对战模式：愿意绕去踩的技能区最大距离。 */
const DUEL_AI_ZONE_MAX_SELF_DISTANCE = 380;
const DUEL_AI_ZONE_MAX_PLAYER_DISTANCE = 620;
/** 对战模式：近战冷却间隙绕玩家侧移的半径与换向帧数。 */
const DUEL_AI_ORBIT_RADIUS = 104;
const DUEL_AI_ORBIT_FLIP_FRAMES = 20;
/** 厨神猪技能循环：喷火/红蜡烛整段出招（起手+活跃+收招）96F 之外再留的冷却空档（按 bossPace 缩放）。 */
const CHEF_CAST_COOLDOWN_BASE = 96;
const CHEF_CAST_GAP_FRAMES = 96;
/** 厨神猪红蜡烛后贴脸压迫窗口帧数。 */
const CHEF_RUSH_WINDOW_FRAMES = 48;
/** 猪咪技能循环：整段出招（起手+活跃+收招）之外再留的冷却空档（按 bossPace 缩放）。 */
const CATPIG_CAST_GAP_FRAMES = 96;

const ARENA_CENTER_X = DUEL_ARENA_WIDTH / 2;
const ARENA_CENTER_Y = (DUEL_MIN_Y + DUEL_MAX_Y) / 2;

const HEAVY_BEAM_MOVES = new Set<DuelMoveId>(['lp:railgun', 'lp:purple', 'lp:laser', 'lp:firework']);
const FIRE_MOVES = new Set<DuelMoveId>(['lp:fire', 'lp:candle', 'lp:firework']);

/**
 * 战斗 AI 控制器：
 * - 练习木桩（stand / guard / react / counter / rush / duel / spam）：保持既有可测契约；
 * - 群友 Boss 专属战术脑（五条猪 / 厨神猪 / 猪咪）：
 *   拥有拟人反应延迟、预判瞄准、带盾前压、侧向脱角闪避、确反惩罚、阶位缩放（1~3 阶）与二阶段觉醒（HP ≤ 45%）。
 */
export class DummyAI {
  private holdFrames = 0;
  private holdZoneId: number | null = null;
  /** 站区蓄力中的招式（供引擎判定群殴蓄力免投）。 */
  private holdMove: DuelMoveId | null = null;
  private attackCooldown = 0;
  private aggroFrames = 0;
  private duelShotCount = 0;
  private duelTapStreak = 0;
  private duelOrbitDir: 1 | -1 = 1;
  private duelOrbitFrames = 0;
  private tossWindup = 0;

  /** 反应模式：已观测锁定的玩家招式（同一招只决策一次）。 */
  private reactLatch: DuelMoveId | null = null;
  private reactCountdown = 0;
  private reactChargeMove: DuelMoveId | null = null;
  private reactTriggerRatio = 0;
  private reactStage1Done = false;

  /** 技能连发 / 虚式咏唱：当前蓄力中的招式与进度。 */
  private spamMove: DuelMoveId | null = null;
  private spamHoldFrames = 0;
  private spamHoldTarget = 0;
  private spamFullFrames = SPAM_FULL_CHARGE_FRAMES;
  private spamCooldown = 0;

  /** Boss 战术感知状态：玩家速度估计、拟人反应计时、连携窗口。 */
  private prevPlayerX: number | null = null;
  private prevPlayerY: number | null = null;
  private playerVelX = 0;
  private playerVelY = 0;
  private bossThreatLatch: string | null = null;
  private bossThreatCountdown = 0;
  private bossDefenseCooldown = 0;
  /** 五条猪：放出「苍」后的连携窗口（追踪「苍 → 赫 / 贴身顶飞」）与放出「赫」后的「茈」咏唱铺垫。 */
  private gojoBlueFollowup = 0;
  private gojoPurpleSetup = 0;
  /** 厨神猪：红蜡烛封路后的压迫冲锋窗口（蜡烛 → 冲脸喷火/轻攻）与火候阶段计数。 */
  private chefRushWindow = 0;
  private chefCycle = 0;
  /** 猪咪：刚贴脸轻攻后立刻向开阔侧斜闪脱身标记 + 魔导风筝象限切换计时。 */
  private catBackstepAfterTap = 0;
  private catFlankSign: 1 | -1 = 1;
  private catFlankTimer = 0;

  isChargingInZone(): boolean {
    return this.holdFrames > 0 && this.holdZoneId !== null;
  }

  isTossWindup(): boolean {
    return this.tossWindup > 0;
  }

  isSpamCharging(): boolean {
    return this.spamMove !== null && this.spamHoldFrames > 0;
  }

  chargingMove(): DuelMoveId | null {
    if (this.spamMove !== null && this.spamHoldFrames > 0) return this.spamMove;
    if (this.holdFrames > 0 && this.holdZoneId !== null) return this.holdMove;
    return null;
  }

  chargeRatio(): number | null {
    if (this.spamMove !== null && this.spamHoldTarget > 0 && this.spamHoldFrames > 0) {
      return Math.min(1, this.spamHoldFrames / this.spamHoldTarget);
    }
    if (this.holdFrames > 0 && this.holdZoneId !== null) {
      return Math.min(1, this.holdFrames / DUEL_HOLD_FRAMES);
    }
    if (this.tossWindup > 0) {
      return Math.min(1, 1 - this.tossWindup / DUEL_DUMMY_TOSS_WINDUP_FRAMES);
    }
    return null;
  }

  reset(): void {
    this.holdFrames = 0;
    this.holdZoneId = null;
    this.holdMove = null;
    this.attackCooldown = 0;
    this.aggroFrames = 0;
    this.duelShotCount = 0;
    this.duelTapStreak = 0;
    this.duelOrbitDir = 1;
    this.duelOrbitFrames = 0;
    this.tossWindup = 0;
    this.reactLatch = null;
    this.reactCountdown = 0;
    this.reactChargeMove = null;
    this.reactTriggerRatio = 0;
    this.reactStage1Done = false;
    this.spamMove = null;
    this.spamHoldFrames = 0;
    this.spamHoldTarget = 0;
    this.spamCooldown = 0;
    this.prevPlayerX = null;
    this.prevPlayerY = null;
    this.playerVelX = 0;
    this.playerVelY = 0;
    this.bossThreatLatch = null;
    this.bossThreatCountdown = 0;
    this.bossDefenseCooldown = 0;
    this.gojoBlueFollowup = 0;
    this.gojoPurpleSetup = 0;
    this.chefRushWindow = 0;
    this.chefCycle = 0;
    this.catBackstepAfterTap = 0;
    this.catFlankSign = 1;
    this.catFlankTimer = 0;
  }

  step(view: DummyWorldView): DummyIntent {
    if (this.attackCooldown > 0) this.attackCooldown -= 1;
    if (this.aggroFrames > 0) this.aggroFrames -= 1;
    if (this.bossDefenseCooldown > 0) this.bossDefenseCooldown -= 1;
    if (this.gojoBlueFollowup > 0) this.gojoBlueFollowup -= 1;
    if (this.gojoPurpleSetup > 0) this.gojoPurpleSetup -= 1;
    if (this.chefRushWindow > 0) this.chefRushWindow -= 1;
    if (this.catBackstepAfterTap > 0) this.catBackstepAfterTap -= 1;

    // 追踪玩家平滑速度（用于二/三阶弹道微提前量预判，依然可侧闪躲开）
    if (this.prevPlayerX !== null && this.prevPlayerY !== null) {
      const vx = view.playerX - this.prevPlayerX;
      const vy = view.playerY - this.prevPlayerY;
      this.playerVelX = this.playerVelX * 0.72 + vx * 0.28;
      this.playerVelY = this.playerVelY * 0.72 + vy * 0.28;
    }
    this.prevPlayerX = view.playerX;
    this.prevPlayerY = view.playerY;

    const kind = view.dummyAction.kind;
    if (view.over) return {};

    // 群友 Boss 在带盾期间（barrier）允许继续战术走位（例如厨神猪带盾贴脸爆裂！）
    if (view.traits?.characterId && kind === 'barrier') {
      return this.bossBarrierWalk(view);
    }

    // 群友 Boss 在闪避收招期（evade recovery）允许猪咪在二阶段链式二闪绕后！
    if (
      view.traits?.characterId === 'catpig' &&
      view.dummyAction.kind === 'evade' &&
      view.dummyAction.frame > DUEL_EVADE_WINDOW_FRAMES &&
      view.dummyEvadeCharges > 0 &&
      view.playerDist < 220 &&
      this.isBossPhase2(view)
    ) {
      return { evade: true, evadeTarget: this.smartFlankEvadePoint(view, true) };
    }

    const canAct = kind === 'idle' || kind === 'guard' || kind === 'guardPrep';
    if (!canAct) {
      this.holdFrames = 0;
      this.holdZoneId = null;
      this.holdMove = null;
      this.tossWindup = 0;
      this.spamMove = null;
      this.spamHoldFrames = 0;
      if (view.mode === 'counter' && (kind === 'hitstun' || kind === 'knockdown')) {
        this.aggroFrames = COUNTER_AGGRO_FRAMES;
      }
      return {};
    }

    // 群友 Boss 专属战术 AI（仅在非 stand/guard/react/spam 纯木桩测试模式、或正常挑战 duel 模式下启用）
    if (view.traits?.characterId && view.mode === 'duel') {
      if (view.traits.characterId === 'gojo') return this.gojoStep(view, kind);
      if (view.traits.characterId === 'chef') return this.chefStep(view, kind);
      if (view.traits.characterId === 'catpig') return this.catpigStep(view, kind);
    }

    if (view.mode === 'react') {
      return this.reactStep(view, kind);
    }

    if (view.mode === 'spam') {
      return this.spamStep(view, kind);
    }

    if (view.mode === 'counter' && this.aggroFrames > 0) {
      const attack = kind === 'idle' ? this.chaseStrike(view, () => { this.aggroFrames = 0; }) : null;
      return attack ?? {};
    }

    if (view.mode === 'rush') {
      return kind === 'idle' ? (this.chaseStrike(view) ?? {}) : {};
    }

    if (view.mode === 'duel') {
      return this.duelStep(view, kind);
    }

    if (view.mode === 'guard') {
      const zoneRush = view.useZone && view.zones.length > 0;
      if (kind === 'guard') return zoneRush ? {} : { guard: true };
      if (!zoneRush) return { guard: true };
    } else if (kind === 'guard') {
      return {};
    }

    if (view.useZone && view.zones.length > 0) {
      return this.zoneStep(view, kind);
    }

    this.holdFrames = 0;
    this.holdZoneId = null;
    this.holdMove = null;
    return {};
  }

  /* ==================== 通用战术感知与计算工具 ==================== */

  private bossTier(view: DummyWorldView): 1 | 2 | 3 {
    const t = view.traits?.tier;
    return t === 3 ? 3 : t === 2 ? 2 : 1;
  }

  private isBossPhase2(view: DummyWorldView): boolean {
    const hp = view.dummyHp ?? DUEL_MAX_HP;
    const maxHp = view.maxHp ?? DUEL_MAX_HP;
    return hp <= maxHp * 0.45;
  }

  /** 拟人反应延迟帧数：1阶 12F (200ms) / 2阶 8F (133ms) / 3阶 5F (83ms)，二阶段微提速。 */
  private bossReactionFrames(view: DummyWorldView): number {
    const tier = this.bossTier(view);
    const p2 = this.isBossPhase2(view);
    if (tier === 3) return p2 ? 4 : 5;
    if (tier === 2) return p2 ? 6 : 8;
    return p2 ? 10 : 12;
  }

  /** 节奏缩放系数：阶位越高、进入二阶段越紧凑，但始终保留公平反击窗口。 */
  private bossPace(view: DummyWorldView): number {
    const tier = this.bossTier(view);
    const p2 = this.isBossPhase2(view) ? 0.84 : 1;
    const tierScale = tier === 3 ? 0.78 : tier === 2 ? 0.9 : 1.02;
    return tierScale * p2;
  }

  /** 适度提前量瞄准（按阶位线性增加，最高约 0.28s 预判，仍可被玩家变向或闪避躲开）。 */
  private leadAimPoint(view: DummyWorldView, leadFrames: number): { x: number; y: number } {
    const tier = this.bossTier(view);
    const scale = tier === 3 ? 1 : tier === 2 ? 0.65 : 0.3;
    const f = leadFrames * scale;
    return this.clampPoint(view.playerX + this.playerVelX * f, view.playerY + this.playerVelY * f);
  }

  /** 玩家是否正处于明显收招/受击可确反窗口。 */
  private isPlayerVulnerable(view: DummyWorldView): boolean {
    if (view.playerActionKind === 'hitstun' || view.playerActionKind === 'blockstun') return true;
    if (view.playerActionKind === 'attack' && view.playerMoveId !== null) {
      const startup = view.playerMoveStartupFrames ?? DUEL_MOVES[view.playerMoveId].startup;
      const move = DUEL_MOVES[view.playerMoveId];
      if (view.playerMoveFrame > startup + move.active + 2 && (view.playerRecoveryFrames ?? 0) >= 8) {
        return true;
      }
    }
    if (view.playerActionKind === 'evade' && (view.playerRecoveryFrames ?? 0) > 0 && (view.playerRecoveryFrames ?? 0) <= 12) {
      return true;
    }
    return false;
  }

  /**
   * 侧向脱角闪避向量：绝不傻傻往角落里滚！
   * 计算垂直于“玩家→自己”的两条侧闪方向与后撤方向，优先选离场地中心更近、不贴墙且远离玩家的点。
   */
  private smartFlankEvadePoint(view: DummyWorldView, crossUp = false): { x: number; y: number } {
    const dx = view.dummyX - view.playerX;
    const dy = view.dummyY - view.playerY;
    const len = Math.max(1e-3, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;

    const candidates = crossUp
      ? [
          { x: view.dummyX + (-ux * 0.45 - uy * 0.89) * 190, y: view.dummyY + (-uy * 0.45 + ux * 0.89) * 190 },
          { x: view.dummyX + (-ux * 0.45 + uy * 0.89) * 190, y: view.dummyY + (-uy * 0.45 - ux * 0.89) * 190 },
        ]
      : [
          { x: view.dummyX + (ux * 0.45 - uy * 0.89) * 190, y: view.dummyY + (uy * 0.45 + ux * 0.89) * 190 },
          { x: view.dummyX + (ux * 0.45 + uy * 0.89) * 190, y: view.dummyY + (uy * 0.45 - ux * 0.89) * 190 },
          { x: view.dummyX + ux * 190, y: view.dummyY + uy * 190 },
        ];

    let best = candidates[0];
    let bestScore = -Infinity;
    for (const raw of candidates) {
      const p = this.clampPoint(raw.x, raw.y);
      const wallClip = Math.hypot(p.x - raw.x, p.y - raw.y);
      const centerDist = Math.hypot(p.x - ARENA_CENTER_X, p.y - ARENA_CENTER_Y);
      const playerDist = Math.hypot(p.x - view.playerX, p.y - view.playerY);
      // 尽量少撞墙、偏向开阔场地中央、与玩家保持合适身位
      const score = -wallClip * 3.2 - centerDist * 0.42 + (crossUp ? 0 : Math.min(playerDist, 380) * 0.55);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  /** 带盾移动战术：厨神猪带盾朝玩家压进吃满爆裂；其他 Boss 视距离小步调整。 */
  private bossBarrierWalk(view: DummyWorldView): DummyIntent {
    const id = view.traits?.characterId;
    if (id === 'chef') {
      // 厨神猪标志性「颠勺带盾前压」：举盾走近 160px 以内，确保收盾爆裂炸到玩家！
      if (view.playerDist > 155) {
        const ux = (view.playerX - view.dummyX) / Math.max(1e-3, view.playerDist);
        const uy = (view.playerY - view.dummyY) / Math.max(1e-3, view.playerDist);
        return { target: this.clampPoint(view.playerX - ux * 110, view.playerY - uy * 110) };
      }
      return {};
    }
    if (id === 'catpig' && view.playerDist < 280) {
      return { target: this.smartFlankEvadePoint(view, false) };
    }
    return {};
  }

  /**
   * 群友 Boss 防御决策辅助（遵守拟人反应延迟 + 免疫认知 + 防御冷却，绝不无脑零帧格挡）：
   * 返回 null 表示无需防御，继续进攻/走位。
   */
  private bossDefensiveCheck(
    view: DummyWorldView,
    kind: DuelAction['kind'],
    opts: {
      preferBarrierForBeams: boolean;
      preferEvadeClose: boolean;
      ignoreFire?: boolean;
      crossUpEvade?: boolean;
      defenseCdFrames: number;
    },
  ): DummyIntent | null {
    // 已经在蓄盾：判断是否覆盖玩家判定帧，合适就松手开盾
    if (kind === 'guardPrep') {
      const prep = view.dummyGuardPrepFrames;
      if (view.playerChargeMove !== null && view.playerActionKind !== 'attack') {
        if (prep >= 42) return { barrierRelease: true };
        return { barrierHold: true };
      }
      if (prep < DUEL_BARRIER_MIN_CHARGE_FRAMES) return { barrierHold: true };
      const startup = view.playerMoveStartupFrames;
      const covers = view.playerMoveId === null || startup === null || view.playerMoveFrame + prep >= startup + 2;
      return covers ? { barrierRelease: true } : { barrierHold: true };
    }

    if (kind !== 'idle') return null;

    // 识别威胁来源：正在释放的招式或蓄力 > 55% 的大招
    let threatMove: DuelMoveId | null = null;
    let threatIsCharge = false;
    if (view.playerActionKind === 'attack' && view.playerMoveId !== null) {
      const startup = view.playerMoveStartupFrames ?? DUEL_MOVES[view.playerMoveId].startup;
      const def = DUEL_MOVES[view.playerMoveId];
      // 只对尚未打完活跃帧的招式做出防御反应
      if (view.playerMoveFrame <= startup + Math.min(def.active, 20)) {
        threatMove = view.playerMoveId;
      }
    } else if (view.playerChargeMove !== null && (view.playerChargeRatio ?? 0) >= 0.55) {
      threatMove = view.playerChargeMove;
      threatIsCharge = true;
    }

    if (!threatMove) {
      this.bossThreatLatch = null;
      this.bossThreatCountdown = 0;
      return null;
    }

    // 角色认知免疫：厨神猪不怕火，直接顶着上
    if (opts.ignoreFire && FIRE_MOVES.has(threatMove)) return null;

    if (this.bossDefenseCooldown > 0) return null;

    const latchKey = `${threatIsCharge ? 'c' : 'a'}:${threatMove}`;
    if (this.bossThreatLatch !== latchKey) {
      this.bossThreatLatch = latchKey;
      this.bossThreatCountdown = this.bossReactionFrames(view);
    }
    if (this.bossThreatCountdown > 0) {
      this.bossThreatCountdown -= 1;
      // 看到重型光束蓄势/起手且准备反应时，不要在此期间盲目起手慢招送头
      if (HEAVY_BEAM_MOVES.has(threatMove) && (view.dummyBarrierCooldown <= 0 || view.dummyEvadeCharges > 0)) {
        return {};
      }
      return null;
    }

    const moveDef = DUEL_MOVES[threatMove];
    const canEvade = view.dummyEvadeCharges > 0;
    const canBarrier = view.dummyBarrierCooldown <= 0;

    // 投技和穿盾声波优先侧闪，声波判定随波前延伸到场边。
    if (moveDef.kind === 'throw' || moveDef.piercesBarrier) {
      const dangerDist = threatMove === 'act:toss' ? 200 : 540;
      if (canEvade && (moveDef.piercesBarrier || view.playerDist <= dangerDist)) {
        this.bossDefenseCooldown = opts.defenseCdFrames;
        return { evade: true, evadeTarget: this.smartFlankEvadePoint(view, opts.crossUpEvade) };
      }
      return null;
    }

    // 2. 重型光束/大招（电磁炮 / 虚式 / 镭射 / 烟花）：偏好屏障反震或侧闪
    if (HEAVY_BEAM_MOVES.has(threatMove)) {
      if (opts.preferBarrierForBeams && canBarrier && view.playerDist > 180) {
        this.bossDefenseCooldown = opts.defenseCdFrames + 24;
        return { barrierHold: true };
      }
      if (!threatIsCharge && canEvade && view.playerDist <= 680) {
        this.bossDefenseCooldown = opts.defenseCdFrames;
        return { evade: true, evadeTarget: this.smartFlankEvadePoint(view, false) };
      }
      return null;
    }

    // 3. 近距离突发打击（轻攻 / 碎屏 / 旋转冲撞 / 斯安维斯坦）
    if (!threatIsCharge && opts.preferEvadeClose && view.playerDist <= 220 && canEvade) {
      // 厨神猪近距离对高伤单发重击（ram/sonic/sandevistan）也喜欢举盾吃伤反震
      if (
        opts.preferBarrierForBeams &&
        canBarrier &&
        (threatMove === 'lp:ram' || threatMove === 'lp:sonic' || threatMove === 'lp:sandevistan')
      ) {
        this.bossDefenseCooldown = opts.defenseCdFrames + 24;
        return { barrierHold: true };
      }
      this.bossDefenseCooldown = opts.defenseCdFrames;
      return { evade: true, evadeTarget: this.smartFlankEvadePoint(view, opts.crossUpEvade) };
    }

    return null;
  }

  /** 玩家是否正处于群殴（lp:meepo）蓄力或出招中（投技对其无效，AI 不再起手顶飞）。 */
  private playerMeepoProtected(view: DummyWorldView): boolean {
    return (
      (view.playerActionKind === 'attack' && view.playerMoveId === 'lp:meepo') ||
      view.playerChargeMove === 'lp:meepo'
    );
  }

  /* ==================== 练习场木桩 AI 模式（保留既有验证契约） ==================== */

  private reactStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    if (kind === 'guardPrep') {
      const prep = view.dummyGuardPrepFrames;
      if (view.playerChargeMove !== null && view.playerActionKind !== 'attack') return { barrierHold: true };
      if (prep < DUEL_BARRIER_MIN_CHARGE_FRAMES) return { barrierHold: true };
      const startup = view.playerMoveStartupFrames;
      const covers = view.playerMoveId === null || startup === null || view.playerMoveFrame + prep >= startup + 2;
      return covers ? { barrierRelease: true } : { barrierHold: true };
    }
    if (kind !== 'idle') {
      this.reactLatch = null;
      this.reactCountdown = 0;
      return {};
    }
    const chargeMove = view.playerChargeMove;
    if (chargeMove !== null) {
      if (this.reactChargeMove !== chargeMove) {
        this.reactChargeMove = chargeMove;
        this.reactTriggerRatio = 0.25 + Math.random() * 0.5;
        this.reactStage1Done = false;
      }
      if (!this.reactStage1Done && view.playerChargeRatio !== null && view.playerChargeRatio >= this.reactTriggerRatio) {
        this.reactStage1Done = true;
        const move = DUEL_MOVES[chargeMove];
        if (move.kind === 'strike' && !move.piercesBarrier && view.playerDist > 300 && view.dummyBarrierCooldown <= 0) {
          return { barrierHold: true };
        }
      }
      if (view.playerActionKind !== 'attack') return {};
    } else if (this.reactChargeMove !== null && view.playerActionKind !== 'attack') {
      this.reactChargeMove = null;
      this.reactStage1Done = false;
    }
    const playerAttacking = view.playerActionKind === 'attack' && view.playerMoveId !== null;
    if (!playerAttacking) {
      this.reactLatch = null;
      this.reactCountdown = 0;
      return {};
    }
    if (this.reactLatch !== view.playerMoveId) {
      this.reactLatch = view.playerMoveId;
      this.reactCountdown = DUEL_DUMMY_REACT_DELAY_FRAMES;
    }
    if (this.reactCountdown > 0) {
      this.reactCountdown -= 1;
      return {};
    }
    const canBarrier = view.dummyBarrierCooldown <= 0;
    const canEvade = view.dummyEvadeCharges > 0;
    if (view.playerMoveId && DUEL_MOVES[view.playerMoveId].piercesBarrier) {
      return canEvade ? { evade: true, evadeTarget: this.smartFlankEvadePoint(view) } : {};
    }
    if (view.playerMoveKind === 'throw') {
      if (canEvade) return { evade: true };
      if (canBarrier) return { barrierHold: true };
      return {};
    }
    if (view.playerDist > 300 && canBarrier) return { barrierHold: true };
    if (canEvade) return { evade: true };
    if (canBarrier) return { barrierHold: true };
    return {};
  }

  private spamStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    if (kind !== 'idle' && kind !== 'guard') {
      this.spamMove = null;
      this.spamHoldFrames = 0;
      return {};
    }
    if (this.spamCooldown > 0) {
      this.spamCooldown -= 1;
      return {};
    }
    if (this.spamMove === null) {
      const zoneHere = view.zones.find(
        (z) => Math.hypot(z.x - view.dummyX, z.y - view.dummyY) <= DUEL_ZONE_RADIUS,
      );
      const pool: readonly DuelMoveId[] = zoneHere ? [zoneHere.move] : [...DUEL_ZONE_SEQUENCE, 'lp:blessing'];
      this.spamMove = pool[Math.floor(Math.random() * pool.length)]!;
      const purple = this.spamMove === 'lp:purple';
      this.spamFullFrames = purple ? SPAM_PURPLE_CHANT_FRAMES : SPAM_FULL_CHARGE_FRAMES;
      const ratio = purple ? 1 : 0.3 + Math.random() * 0.7;
      this.spamHoldTarget = Math.max(DUEL_HOLD_FRAMES, Math.round(this.spamFullFrames * ratio));
      this.spamHoldFrames = 0;
    }
    this.spamHoldFrames += 1;
    if (this.spamHoldFrames < this.spamHoldTarget) return {};
    const move = this.spamMove;
    const chargeRatio = Math.min(1, Math.max(0.25, this.spamHoldFrames / this.spamFullFrames));
    this.spamMove = null;
    this.spamHoldFrames = 0;
    this.spamCooldown = SPAM_COOLDOWN_FRAMES;
    return { startMove: { move, chargeRatio } };
  }

  /** 已亮出的顶飞预警不因轻攻回转而改招。离开范围、群殴免投或受击才能取消。 */
  private advanceToss(view: DummyWorldView): DummyIntent | null {
    if (!this.tossWindup) return null;
    if (view.playerDist > TOSS_ATTACK_RANGE || this.playerMeepoProtected(view)) {
      this.tossWindup = 0;
      return null;
    }
    this.tossWindup -= 1;
    if (this.tossWindup > 0) return {};
    this.duelTapStreak = 0;
    this.attackCooldown = AI_ATTACK_COOLDOWN_FRAMES;
    return { startMove: { move: 'act:toss' } };
  }

  private chaseStrike(view: DummyWorldView, onAttack?: () => void): DummyIntent | null {
    const dist = view.playerDist;
    const toss = this.advanceToss(view);
    if (toss) {
      if (toss.startMove) onAttack?.();
      return toss;
    }
    if (dist <= MELEE_ATTACK_RANGE) {
      if (this.attackCooldown > 0) return null;
      if (view.dummyTapCooldown <= 0) {
        onAttack?.();
        this.attackCooldown = AI_ATTACK_COOLDOWN_FRAMES;
        return { startMove: { move: 'act:tap' } };
      }
      if (dist <= TOSS_ATTACK_RANGE && view.dummyTossCooldown <= 0 && !this.playerMeepoProtected(view)) {
        this.tossWindup = DUEL_DUMMY_TOSS_WINDUP_FRAMES;
      }
      return null;
    }
    const ux = (view.playerX - view.dummyX) / dist;
    const uy = (view.playerY - view.dummyY) / dist;
    return { target: this.clampPoint(view.playerX - ux * CHASE_STOP_DISTANCE, view.playerY - uy * CHASE_STOP_DISTANCE) };
  }

  /**
   * 通用对战（UI「对战」钮）：正常人机对局，同时具备防大招侧闪与确反惩罚意识。
   */
  private duelStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    const dist = view.playerDist;
    const pKind = view.playerActionKind;
    const toss = this.advanceToss(view);
    if (toss) return toss;

    // 面对明显的重型光束（电磁炮/虚式）时适度侧闪或举盾，让练习对战更有来有回
    if (kind === 'guardPrep' || (kind === 'idle' && view.playerMoveId && HEAVY_BEAM_MOVES.has(view.playerMoveId))) {
      const def = this.bossDefensiveCheck(view, kind, {
        preferBarrierForBeams: true,
        preferEvadeClose: false,
        defenseCdFrames: 110,
      });
      if (def) return def;
    }
    if (kind !== 'idle') return {};

    // ① 近战
    if (dist <= MELEE_ATTACK_RANGE) {
      this.holdFrames = 0;
      this.holdZoneId = null;
      this.holdMove = null;
      if (this.attackCooldown <= 0) {
        const canToss = view.dummyTossCooldown <= 0 && dist <= TOSS_ATTACK_RANGE;
        const guarding = pKind === 'guard' || pKind === 'guardPrep';
        const tapReady = view.dummyTapCooldown <= 0;
        const wantToss =
          canToss &&
          !this.playerMeepoProtected(view) &&
          (guarding || !tapReady || (tapReady && this.duelTapStreak >= DUEL_AI_TAP_STREAK_BEFORE_TOSS));
        if (wantToss) {
          this.tossWindup = DUEL_DUMMY_TOSS_WINDUP_FRAMES;
          return {};
        }
        if (tapReady) {
          this.duelTapStreak += 1;
          this.attackCooldown = AI_ATTACK_COOLDOWN_FRAMES;
          return { startMove: { move: 'act:tap' } };
        }
      }
      return { target: this.duelOrbitPoint(view) };
    }

    // 站在技能区内：蓄满 11F 放区招（需开「木桩踩区」）
    if (view.useZone && view.zones.length > 0) {
      const zoneHere = view.zones.find(
        (z) => Math.hypot(z.x - view.dummyX, z.y - view.dummyY) <= DUEL_DUMMY_ZONE_TOLERANCE,
      );
      if (zoneHere) {
        if (this.holdZoneId !== zoneHere.id) {
          this.holdZoneId = zoneHere.id;
          this.holdMove = zoneHere.move;
          this.holdFrames = 0;
        }
        this.holdFrames += 1;
        if (this.holdFrames >= DUEL_ZONE_HOLD_FRAMES) {
          this.holdFrames = 0;
          this.holdZoneId = null;
          this.holdMove = null;
          return { startMove: { move: zoneHere.move, zoneId: zoneHere.id } };
        }
        return {};
      }
    }
    this.holdFrames = 0;
    this.holdZoneId = null;
    this.holdMove = null;

    // ② 远程：贴符为主，每 3 发一次镭射眼
    if (this.attackCooldown <= 0 && dist <= DUEL_AI_CAST_RANGE) {
      this.attackCooldown = DUEL_AI_CAST_COOLDOWN_FRAMES;
      this.duelShotCount += 1;
      const useLaser = dist <= 520 && this.duelShotCount % DUEL_AI_LASER_EVERY_N_SHOTS === 0;
      return { startMove: { move: useLaser ? 'lp:laser' : 'lp:blessing' } };
    }

    // ③ 走位：顺路踩附近技能区，否则继续逼近玩家
    if (view.useZone && view.zones.length > 0) {
      let best: DuelZone | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const zone of view.zones) {
        const selfDist = Math.hypot(zone.x - view.dummyX, zone.y - view.dummyY);
        const playerDist = Math.hypot(zone.x - view.playerX, zone.y - view.playerY);
        if (selfDist > DUEL_AI_ZONE_MAX_SELF_DISTANCE || playerDist > DUEL_AI_ZONE_MAX_PLAYER_DISTANCE) continue;
        if (selfDist < bestDist) {
          best = zone;
          bestDist = selfDist;
        }
      }
      if (best) return { target: this.clampPoint(best.x, best.y) };
    }
    const ux = (view.playerX - view.dummyX) / Math.max(1e-3, dist);
    const uy = (view.playerY - view.dummyY) / Math.max(1e-3, dist);
    return {
      target: this.clampPoint(view.playerX - ux * CHASE_STOP_DISTANCE, view.playerY - uy * CHASE_STOP_DISTANCE),
    };
  }

  /* ==================== 群友 Boss 1：五条猪（空间支配 · 赫苍连携） ==================== */

  /**
   * 五条猪专属战术脑：
   * - 招式池严格限定：体术（act:tap / act:toss）+ 苍（lp:blue）+ 赫（lp:red）+ 虚式「茈」（lp:purple）+ 闪避/屏障；
   * - 核心连携：「苍」引力球拉扯玩家 → 触发 `gojoBlueFollowup` → 顺势贴脸轻攻/破防顶飞 或 接「赫」轰飞；
   * - 华丽演出：用「赫」或顶飞打出安全距离后，顺理成章咏唱不可打断的「虚式·茈」；
   * - 无下限感知：无下限就绪时更从容贴压；冷却期间主动用侧闪/屏障弥补空窗；
   * - 二阶段（HP ≤ 45%）：节奏加快，苍→赫连携更紧凑，并会抓玩家硬直确反。
   */
  private gojoStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    const dist = view.playerDist;
    const pace = this.bossPace(view);
    const phase2 = this.isBossPhase2(view);
    const infinityReady = (view.dummyAutoGuardCooldown ?? 0) <= 0;

    // 正在咏唱虚式「茈」：不可打断，满 144F 准星提前量释放
    if (this.spamMove === 'lp:purple' && this.spamHoldFrames > 0) {
      this.spamHoldFrames += 1;
      if (this.spamHoldFrames >= SPAM_PURPLE_CHANT_FRAMES) {
        this.spamMove = null;
        this.spamHoldFrames = 0;
        this.gojoPurpleSetup = 0;
        this.attackCooldown = Math.round(115 * pace);
        return {
          startMove: {
            move: 'lp:purple',
            chargeRatio: 1,
            aimPoint: this.leadAimPoint(view, 12),
          },
        };
      }
      return {};
    }

    // 顶飞蓄势推进
    const toss = this.advanceToss(view);
    if (toss) {
      if (toss.startMove) {
        this.attackCooldown = Math.round(24 * pace);
        this.gojoPurpleSetup = 110; // 顶飞击倒后留出拉开/咏唱茈的机会
      }
      return toss;
    }

    // 无下限冷却期更重视主动防御（闪投技、盾大招）；无下限就绪时仅防投技与重型大招
    const def = this.bossDefensiveCheck(view, kind, {
      preferBarrierForBeams: true,
      preferEvadeClose: !infinityReady,
      crossUpEvade: phase2,
      defenseCdFrames: Math.round((infinityReady ? 95 : 58) * pace),
    });
    if (def) return def;
    if (kind !== 'idle') return {};

    // ① 刚用「赫」或顶飞创造出 310..620px 空间 → 顺势咏唱虚式「茈」（有节奏感、不盲目贴脸硬憋）
    if (
      this.attackCooldown <= 0 &&
      this.gojoPurpleSetup > 0 &&
      dist >= 310 &&
      dist <= 640 &&
      (this.duelShotCount >= 3 || phase2)
    ) {
      this.spamMove = 'lp:purple';
      this.spamHoldFrames = 1;
      this.spamHoldTarget = SPAM_PURPLE_CHANT_FRAMES;
      this.duelShotCount = 0;
      return {};
    }

    // ② 贴身搏斗：体术压迫 + 苍后连携 + 破防顶飞 + 偶尔「赫」斥力清场
    if (dist <= TOSS_ATTACK_RANGE) {
      if (this.attackCooldown <= 0) {
        const playerGuarding = view.playerActionKind === 'guard' || view.playerActionKind === 'guardPrep';
        const vulnerable = this.isPlayerVulnerable(view);

        // 玩家举防 / 苍拉近后 / 连打 2 拳后 → 顶飞破防
        if (
          (playerGuarding || this.duelTapStreak >= 2 || (this.gojoBlueFollowup > 0 && this.duelTapStreak >= 1)) &&
          view.dummyTossCooldown <= 0 &&
          !this.playerMeepoProtected(view)
        ) {
          this.tossWindup = DUEL_DUMMY_TOSS_WINDUP_FRAMES;
          return {};
        }

        // 「苍」后或连战几轮 → 赫近身爆破推开，衔接远程术式！
        if (
          (this.gojoBlueFollowup > 0 && vulnerable) ||
          (this.duelShotCount > 0 && this.duelShotCount % (phase2 ? 4 : 5) === 0)
        ) {
          this.duelShotCount += 1;
          this.gojoBlueFollowup = 0;
          this.gojoPurpleSetup = 150;
          this.attackCooldown = Math.round(108 * pace);
          return {
            startMove: {
              move: 'lp:red',
              chargeRatio: phase2 ? 0.95 : 0.85,
              aimPoint: this.leadAimPoint(view, 14),
            },
          };
        }

        if (dist <= MELEE_ATTACK_RANGE && view.dummyTapCooldown <= 0) {
          this.duelTapStreak += 1;
          this.duelShotCount += 1;
          this.attackCooldown = Math.round(20 * pace);
          return { startMove: { move: 'act:tap' } };
        }
      }
      return { target: this.duelOrbitPoint(view) };
    }

    // ③ 中远距离术式支配：「苍」引力控场 → 「赫」斥力连携 → 达标进「虚式·茈」
    if (this.attackCooldown <= 0 && dist <= 560) {
      this.duelShotCount += 1;

      // 玩家露出大破绽或「苍」刚把人吸住 → 直接打「赫」收割！
      if (dist <= 440 && (this.gojoBlueFollowup > 0 || this.isPlayerVulnerable(view))) {
        this.gojoBlueFollowup = 0;
        this.gojoPurpleSetup = 155;
        this.attackCooldown = Math.round(104 * pace);
        return {
          startMove: {
            move: 'lp:red',
            chargeRatio: phase2 ? 0.95 : 0.85,
            aimPoint: this.leadAimPoint(view, 14),
          },
        };
      }

      // 每 5~6 轮在 320px 以上开一次虚式「茈」
      if (this.duelShotCount % (phase2 ? 5 : 6) === 0 && dist >= 320) {
        this.spamMove = 'lp:purple';
        this.spamHoldFrames = 1;
        this.spamHoldTarget = SPAM_PURPLE_CHANT_FRAMES;
        return {};
      }

      // 常规中距先抛「苍」制造引力陷阱，再视情况追身或接「赫」
      if (this.duelShotCount % 2 === 1) {
        this.gojoBlueFollowup = 130;
        this.attackCooldown = Math.round(108 * pace);
        return {
          startMove: {
            move: 'lp:blue',
            chargeRatio: phase2 ? 0.9 : 0.8,
            aimPoint: this.leadAimPoint(view, 16),
          },
        };
      }
      this.gojoPurpleSetup = 140;
      this.attackCooldown = Math.round(106 * pace);
      return {
        startMove: {
          move: 'lp:red',
          chargeRatio: phase2 ? 0.92 : 0.85,
          aimPoint: this.leadAimPoint(view, 14),
        },
      };
    }

    // ④ 逼近节奏：无下限就绪直线从容施压，冷却期带轻微斜切走位
    const ux = (view.playerX - view.dummyX) / Math.max(1e-3, dist);
    const uy = (view.playerY - view.dummyY) / Math.max(1e-3, dist);
    const strafe = infinityReady ? 0 : this.duelOrbitDir * 44;
    return {
      target: this.clampPoint(
        view.playerX - ux * CHASE_STOP_DISTANCE - uy * strafe,
        view.playerY - uy * CHASE_STOP_DISTANCE + ux * strafe,
      ),
    };
  }

  /* ==================== 群友 Boss 2：厨神猪（猛火压阵 · 颠勺反震） ==================== */

  /**
   * 厨神猪专属战术脑：
   * - 招式特色：免疫火系伤害，不用激光眼；主打「红蜡烛封位 → 猛火冲锋压迫 → 喷火烧烤 + 贴脸顶飞」；
   * - 招牌绝活：「颠勺屏障」—— 积极用格挡屏障吃下重击，带盾直接逼近玩家，把反震冲击波炸在对手脸上！
   * - 无畏穿火：玩家放喷火/红蜡烛/烟花时完全不躲，直接冲穿火焰贴脸暴打！
   * - 二阶段（HP ≤ 45% "大火爆炒"）：高蓄力宽幅喷火 + 蜡烛封退路 + 顺路捡非激光技能区（碎屏/烟花等）。
   */
  private chefStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    const dist = view.playerDist;
    const pace = this.bossPace(view);
    const phase2 = this.isBossPhase2(view);
    const castCooldown = CHEF_CAST_COOLDOWN_BASE + Math.round(CHEF_CAST_GAP_FRAMES * pace);

    const toss = this.advanceToss(view);
    if (toss) {
      if (toss.startMove) this.attackCooldown = Math.round(44 * pace);
      return toss;
    }

    // 厨神猪酷爱用屏障吃大招反震（且完全无视火系威胁！）
    const def = this.bossDefensiveCheck(view, kind, {
      preferBarrierForBeams: true,
      preferEvadeClose: false,
      ignoreFire: true,
      defenseCdFrames: Math.round(96 * pace),
    });
    if (def) return def;
    if (kind !== 'idle') return {};

    // ① 贴身猛火爆炒：轻攻连打 → 破防顶飞；若刚放过红蜡烛正在压迫窗口则优先贴打
    if (dist <= MELEE_ATTACK_RANGE) {
      this.holdFrames = 0;
      this.holdZoneId = null;
      this.holdMove = null;
      if (this.attackCooldown <= 0) {
        const guarding = view.playerActionKind === 'guard' || view.playerActionKind === 'guardPrep';
        const canToss = view.dummyTossCooldown <= 0 && dist <= TOSS_ATTACK_RANGE && !this.playerMeepoProtected(view);
        if (canToss && (guarding || this.duelTapStreak >= 2 || view.dummyTapCooldown > 0)) {
          this.tossWindup = DUEL_DUMMY_TOSS_WINDUP_FRAMES;
          return {};
        }
        if (view.dummyTapCooldown <= 0) {
          this.duelTapStreak += 1;
          this.attackCooldown = Math.round(54 * pace);
          return { startMove: { move: 'act:tap' } };
        }
      }
      return { target: this.duelOrbitPoint(view) };
    }

    // ② 踩到附近非激光技能区（如碎屏冲撞 / 烟花 / 旋转冲撞）：顺手炒进菜里！
    if (view.zones.length > 0 && this.chefRushWindow <= 0) {
      const zoneHere = view.zones.find(
        (z) => z.move !== 'lp:laser' && Math.hypot(z.x - view.dummyX, z.y - view.dummyY) <= DUEL_DUMMY_ZONE_TOLERANCE,
      );
      if (zoneHere) {
        if (this.holdZoneId !== zoneHere.id) {
          this.holdZoneId = zoneHere.id;
          this.holdMove = zoneHere.move;
          this.holdFrames = 0;
        }
        this.holdFrames += 1;
        if (this.holdFrames >= DUEL_ZONE_HOLD_FRAMES) {
          this.holdFrames = 0;
          this.holdZoneId = null;
          this.holdMove = null;
          this.attackCooldown = castCooldown;
          return {
            startMove: {
              move: zoneHere.move,
              zoneId: zoneHere.id,
              chargeRatio: phase2 ? 0.8 : 0.65,
              aimPoint: this.leadAimPoint(view, 12),
            },
          };
        }
        return {};
      }
    }
    this.holdFrames = 0;
    this.holdZoneId = null;
    this.holdMove = null;

    // ③ 中近距离（160–390px）：龙息喷火收汁压迫（玩家露出破绽或刚被蜡烛逼走位时绝佳！）
    if (this.attackCooldown <= 0 && dist <= 390 && (this.chefCycle % 2 === 1 || this.isPlayerVulnerable(view))) {
      this.chefCycle += 1;
      this.attackCooldown = castCooldown;
      return {
        startMove: {
          move: 'lp:fire',
          chargeRatio: phase2 ? 0.88 : 0.68,
          aimPoint: this.leadAimPoint(view, 10),
        },
      };
    }

    // ④ 中远距离（220–680px）：先抛红蜡烛封退路（留滞留火堆），然后立刻进入冲锋压迫窗口！
    if (this.attackCooldown <= 0 && dist <= 680) {
      this.chefCycle += 1;
      this.chefRushWindow = CHEF_RUSH_WINDOW_FRAMES;
      this.attackCooldown = castCooldown;
      const aim = this.leadAimPoint(view, 18);
      return {
        startMove: {
          move: 'lp:candle',
          chargeRatio: phase2 ? 0.85 : 0.68,
          aimPoint: aim,
        },
      };
    }

    // ⑤ 走位：顺路吃非激光高收益技能区（烟花/碎屏/喷火/蜡烛），否则大步压向玩家逼入火网
    if (view.zones.length > 0 && this.chefRushWindow <= 0) {
      let best: DuelZone | null = null;
      let bestDist = Infinity;
      for (const z of view.zones) {
        if (z.move === 'lp:laser') continue;
        const sd = Math.hypot(z.x - view.dummyX, z.y - view.dummyY);
        const pd = Math.hypot(z.x - view.playerX, z.y - view.playerY);
        if (sd > 260 || pd > 560) continue;
        if (sd < bestDist) {
          bestDist = sd;
          best = z;
        }
      }
      if (best) return { target: this.clampPoint(best.x, best.y) };
    }

    const ux = (view.playerX - view.dummyX) / Math.max(1e-3, dist);
    const uy = (view.playerY - view.dummyY) / Math.max(1e-3, dist);
    return {
      target: this.clampPoint(view.playerX - ux * CHASE_STOP_DISTANCE, view.playerY - uy * CHASE_STOP_DISTANCE),
    };
  }

  /* ==================== 群友 Boss 3：猪咪（幻影猫步 · 极速魔导） ==================== */

  /**
   * 猪咪专属战术脑：
   * - 拥有 1.5s 短冷却连闪与 1.6× 极速蓄力，技能区招式与猪群照常吃伤害；
   * - 反角落风筝引擎：永远朝开阔象限斜向拉扯，贴边时直接利用短 CD 闪避「穿插绕后」回场中；
   * - 贴脸抓挠脱身：被逼近 ≤165px 时，趁空隙给一记轻攻挠一下，随后立刻斜闪拉回魔法射程；
   * - 极速踩区 & 破绽狙击：积极抢夺安全技能区极速释放，玩家空招收招时立刻贴符狙击；
   * - 二阶段（HP ≤ 45% "猫步连闪"）：在收招帧衔接链式二闪绕后，节奏灵动飘逸。
   */
  private catpigStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    const dist = view.playerDist;
    const pace = this.bossPace(view);
    const phase2 = this.isBossPhase2(view);
    const speedMult = view.traits?.chargeSpeedMultiplier ?? 1.6;
    const fastHoldFrames = Math.max(4, Math.round(DUEL_ZONE_HOLD_FRAMES / speedMult));
    // 整段出招（起手+活跃+收招）走完后再等空档，避免收招一结束就无缝续招
    const castCooldown = (move: DuelMoveId): number => {
      const def = DUEL_MOVES[move];
      return def.startup + def.active + def.recovery + Math.round(CATPIG_CAST_GAP_FRAMES * pace);
    };

    // 贴脸挠完刚起手后顺势斜闪脱离近身
    if (kind === 'idle' && this.catBackstepAfterTap > 0 && dist < 210 && view.dummyEvadeCharges > 0) {
      this.catBackstepAfterTap = 0;
      return { evade: true, evadeTarget: this.smartFlankEvadePoint(view, phase2) };
    }

    // 灵巧防御：对近身打击与投技高敏侧闪，对远距激光/电磁炮/范围招式举盾或侧闪
    const def = this.bossDefensiveCheck(view, kind, {
      preferBarrierForBeams: true,
      preferEvadeClose: true,
      crossUpEvade: phase2,
      defenseCdFrames: Math.round(38 * pace),
    });
    if (def) return def;
    if (kind !== 'idle') return {};

    // ① 被贴脸（≤175px）：不硬拼，找准空隙挠一下就闪，或者直接斜闪脱角
    if (dist <= 175) {
      if (this.attackCooldown <= 0 && dist <= MELEE_ATTACK_RANGE && view.dummyTapCooldown <= 0) {
        this.attackCooldown = Math.round(20 * pace);
        this.catBackstepAfterTap = 22;
        return { startMove: { move: 'act:tap' } };
      }
      if (view.dummyEvadeCharges > 0) {
        return { evade: true, evadeTarget: this.smartFlankEvadePoint(view, dist < 130) };
      }
      return { target: this.smartFlankEvadePoint(view, false) };
    }

    // ② 站在安全技能区内：1.6× 极速蓄力放招！
    if (view.zones.length > 0) {
      const zoneHere = view.zones.find(
        (z) => Math.hypot(z.x - view.dummyX, z.y - view.dummyY) <= DUEL_DUMMY_ZONE_TOLERANCE,
      );
      if (zoneHere) {
        if (this.holdZoneId !== zoneHere.id) {
          this.holdZoneId = zoneHere.id;
          this.holdMove = zoneHere.move;
          this.holdFrames = 0;
        }
        this.holdFrames += 1;
        if (this.holdFrames >= fastHoldFrames) {
          this.holdFrames = 0;
          this.holdZoneId = null;
          this.holdMove = null;
          this.attackCooldown = castCooldown(zoneHere.move);
          return {
            startMove: {
              move: zoneHere.move,
              zoneId: zoneHere.id,
              chargeRatio: phase2 ? 0.85 : 0.72,
              aimPoint: this.leadAimPoint(view, 14),
            },
          };
        }
        return {};
      }
    }
    this.holdFrames = 0;
    this.holdZoneId = null;
    this.holdMove = null;

    // ③ 远程快节奏贴符压制 / 抓玩家收招硬直确反狙击
    const readyToSnipe = this.attackCooldown <= 0 || (this.attackCooldown <= 18 && this.isPlayerVulnerable(view));
    if (readyToSnipe && dist <= 720) {
      this.attackCooldown = castCooldown('lp:blessing');
      return {
        startMove: {
          move: 'lp:blessing',
          chargeRatio: phase2 ? 0.88 : 0.75,
          aimPoint: this.leadAimPoint(view, 18),
        },
      };
    }

    // ④ 抢占安全技能区（离玩家 ≥ 220px 且距离适中）
    if (view.zones.length > 0) {
      let best: DuelZone | null = null;
      let bestScore = Infinity;
      for (const zone of view.zones) {
        const selfDist = Math.hypot(zone.x - view.dummyX, zone.y - view.dummyY);
        const pDist = Math.hypot(zone.x - view.playerX, zone.y - view.playerY);
        if (pDist < 220) continue;
        const centerBias = Math.hypot(zone.x - ARENA_CENTER_X, zone.y - ARENA_CENTER_Y) * 0.25;
        const score = selfDist + centerBias;
        if (score < bestScore) {
          best = zone;
          bestScore = score;
        }
      }
      if (best) return { target: this.clampPoint(best.x, best.y) };
    }

    // ⑤ 幻影风筝走位：围绕 390px 理想风筝环向场地开阔象限游走，绝不卡死在角落
    this.catFlankTimer -= 1;
    if (this.catFlankTimer <= 0) {
      this.catFlankTimer = phase2 ? 32 : 48;
      this.catFlankSign = this.catFlankSign === 1 ? -1 : 1;
    }
    const desiredRadius = phase2 ? 375 : 405;
    const dx = view.dummyX - view.playerX;
    const dy = view.dummyY - view.playerY;
    const len = Math.max(1e-3, Math.hypot(dx, dy));
    const rx = dx / len;
    const ry = dy / len;
    const tx = -ry * this.catFlankSign;
    const ty = rx * this.catFlankSign;
    const rawTargetX = view.playerX + rx * desiredRadius + tx * 150;
    const rawTargetY = view.playerY + ry * desiredRadius + ty * 150;
    const clamped = this.clampPoint(rawTargetX, rawTargetY);
    // 如果被逼到墙边，立刻反转方向朝场中切入
    if (Math.hypot(clamped.x - rawTargetX, clamped.y - rawTargetY) > 45) {
      this.catFlankSign = this.catFlankSign === 1 ? -1 : 1;
      const pullCenterX = view.dummyX * 0.4 + ARENA_CENTER_X * 0.6;
      const pullCenterY = view.dummyY * 0.4 + ARENA_CENTER_Y * 0.6;
      return { target: this.clampPoint(pullCenterX, pullCenterY) };
    }
    return { target: clamped };
  }

  /** 对战冷却间隙的绕步点：绕玩家半径 104px 侧移并定期换向；贴栅栏反向，两侧被挡回中央。 */
  private duelOrbitPoint(view: DummyWorldView): { x: number; y: number } {
    this.duelOrbitFrames -= 1;
    if (this.duelOrbitFrames <= 0) {
      this.duelOrbitFrames = DUEL_AI_ORBIT_FLIP_FRAMES;
      this.duelOrbitDir = this.duelOrbitDir === 1 ? -1 : 1;
    }
    const dist = Math.max(1e-3, view.playerDist);
    const rx = (view.dummyX - view.playerX) / dist;
    const ry = (view.dummyY - view.playerY) / dist;
    const spotFor = (dir: 1 | -1): { x: number; y: number; blocked: boolean } => {
      const rawX = view.playerX + (rx * 0.7 - ry * dir * 0.7) * DUEL_AI_ORBIT_RADIUS;
      const rawY = view.playerY + (ry * 0.7 + rx * dir * 0.7) * DUEL_AI_ORBIT_RADIUS;
      const clamped = this.clampPoint(rawX, rawY);
      return { ...clamped, blocked: Math.hypot(clamped.x - rawX, clamped.y - rawY) > 30 };
    };
    const first = spotFor(this.duelOrbitDir);
    if (!first.blocked) return { x: first.x, y: first.y };
    this.duelOrbitDir = this.duelOrbitDir === 1 ? -1 : 1;
    const second = spotFor(this.duelOrbitDir);
    if (!second.blocked) return { x: second.x, y: second.y };
    return this.clampPoint(ARENA_CENTER_X, ARENA_CENTER_Y);
  }

  /** 踩区：走到最近技能区、站区蓄满 `DUEL_ZONE_HOLD_FRAMES` 帧放招。 */
  private zoneStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    if (kind !== 'idle') return {};
    let best = view.zones[0];
    let bestDist = Math.hypot(best.x - view.dummyX, best.y - view.dummyY);
    for (const zone of view.zones) {
      const dist = Math.hypot(zone.x - view.dummyX, zone.y - view.dummyY);
      if (dist < bestDist) {
        best = zone;
        bestDist = dist;
      }
    }
    if (bestDist <= DUEL_DUMMY_ZONE_TOLERANCE) {
      if (this.holdZoneId !== best.id) {
        this.holdZoneId = best.id;
        this.holdMove = best.move;
        this.holdFrames = 0;
      }
      this.holdFrames += 1;
      if (this.holdFrames >= DUEL_ZONE_HOLD_FRAMES) {
        this.holdFrames = 0;
        this.holdZoneId = null;
        this.holdMove = null;
        return { startMove: { move: best.move, zoneId: best.id } };
      }
      return {};
    }
    this.holdFrames = 0;
    this.holdZoneId = null;
    this.holdMove = null;
    return { target: { x: best.x, y: best.y } };
  }

  private clampPoint(x: number, y: number): { x: number; y: number } {
    return {
      x: Math.max(DUEL_MARGIN_X, Math.min(DUEL_ARENA_WIDTH - DUEL_MARGIN_X, x)),
      y: Math.max(DUEL_MIN_Y, Math.min(DUEL_MAX_Y, y)),
    };
  }
}
