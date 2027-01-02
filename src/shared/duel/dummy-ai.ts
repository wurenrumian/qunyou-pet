import {
  DUEL_ARENA_WIDTH,
  DUEL_BARRIER_MIN_CHARGE_FRAMES,
  DUEL_DUMMY_REACT_DELAY_FRAMES,
  DUEL_DUMMY_TOSS_WINDUP_FRAMES,
  DUEL_DUMMY_ZONE_TOLERANCE,
  DUEL_HOLD_FRAMES,
  DUEL_ZONE_RADIUS,
  DUEL_MARGIN_X,
  DUEL_MAX_Y,
  DUEL_MIN_Y,
  DUEL_ZONE_HOLD_FRAMES,
  type DuelAction,
  type DuelDummyMode,
  type DuelFighterTraits,
  type DuelMoveId,
  type DuelZone,
} from './types';
import { DUEL_MOVES, DUEL_ZONE_SEQUENCE } from './moves';

/** 木桩每帧看到的世界快照（纯数据，便于单测）。 */
export interface DummyWorldView {
  dummyX: number;
  dummyY: number;
  dummyAction: DuelAction;
  zones: readonly DuelZone[];
  mode: DuelDummyMode;
  useZone: boolean;
  over: boolean;
  playerX: number;
  playerY: number;
  playerDist: number;
  dummyTapCooldown: number;
  dummyTossCooldown: number;
  /** 玩家当前动作种类（反应模式观测用）。 */
  playerActionKind: DuelAction['kind'];
  /** 玩家当前攻击招式（不在攻击中为 null）。 */
  playerMoveId: DuelMoveId | null;
  /** 玩家当前攻击的判定类型（strike/throw）。 */
  playerMoveKind: 'strike' | 'throw' | null;
  /** 玩家当前攻击帧（不在攻击中为 0）。 */
  playerMoveFrame: number;
  /** 玩家当前攻击锁定起手帧数。 */
  playerMoveStartupFrames: number | null;
  /** 玩家当前蓄力中的招式（不在蓄力时为 null；由 UI 层注入，反应模式预备段观测用）。 */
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
  /** 立即翻滚闪避（方向由引擎按背离玩家计算）。 */
  evade?: boolean;
  /** 空闲时朝该二维坐标踱步。 */
  target?: { x: number; y: number };
  /** 空闲时立刻起手指定招式（可带技能区 id 与蓄力比例；aimPoint 缺省由引擎按玩家位置处理）。 */
  startMove?: { move: DuelMoveId; zoneId?: number; chargeRatio?: number; aimPoint?: { x: number; y: number } };
}

/** 技能连发蓄力：普通招满蓄按玩家同款 1450ms（87F）；虚式「茈」必须满 2400ms 咏唱（144F）才发。 */
const SPAM_FULL_CHARGE_FRAMES = 87;
const SPAM_PURPLE_CHANT_FRAMES = 144;
/** 技能连发发招后停顿帧数（3s）：等该招动作结束回 idle 后再等满 180F 才蓄下一发（节奏可读、玩家可防御/闪避/打断）。 */
const SPAM_COOLDOWN_FRAMES = 180;

/** 近战贴脸距离：走到这里就够得到 `act:tap`（判定 155px，留余量）。 */
const CHASE_STOP_DISTANCE = 118;
/** 进入这一距离内直接出 `act:tap`。 */
const MELEE_ATTACK_RANGE = 148;
/** 轻攻冷却中改用顶飞的贴身距离（`act:toss` 判定 170px）。 */
const TOSS_ATTACK_RANGE = 155;
/** 两次木桩主动出招之间的最短间隔帧。 */
const AI_ATTACK_COOLDOWN_FRAMES = 18;
/** 受击反击模式：被打后保持进攻意愿的窗口帧数（追人 + 出手耗完归零）。 */
const COUNTER_AGGRO_FRAMES = 180;
/** 对战模式：远程开火射程上限（超出继续靠近，不打空）。 */
const DUEL_AI_CAST_RANGE = 720;
/** 对战模式：两次远程开火之间的冷却帧数（90F = 1.5s）。 */
const DUEL_AI_CAST_COOLDOWN_FRAMES = 90;
/** 对战模式：每 N 发远程才允许一次镭射眼，其余贴符。 */
const DUEL_AI_LASER_EVERY_N_SHOTS = 3;
/** 对战模式：连续轻攻 N 次后，下一次近战起手改用顶飞（会主动投人）。 */
const DUEL_AI_TAP_STREAK_BEFORE_TOSS = 2;
/** 对战模式：愿意绕去踩的技能区最大距离（距自己 / 距玩家），避免横跨全场捡区。 */
const DUEL_AI_ZONE_MAX_SELF_DISTANCE = 380;
const DUEL_AI_ZONE_MAX_PLAYER_DISTANCE = 620;
/** 对战模式：近战冷却间隙绕玩家侧移的半径与换向帧数（贴栅栏自动反向，不缩角落）。 */
const DUEL_AI_ORBIT_RADIUS = 104;
const DUEL_AI_ORBIT_FLIP_FRAMES = 20;

/**
 * 木桩 AI（规则见 duel-move-frame-spec.md v0.14）：
 * - `stand`：站立挨打；
 * - `guard`：全程防御；
 * - `counter`（受击反击）：平时不动；**受击**（hitstun/knockdown）后进入反击窗口，起身走向玩家并正常出手
 *   反击一次（近身 `act:tap`，轻攻冷却中改 `act:toss`）；不预判防御、不闪避投技、不惩罚收招；
 * - `rush`（进攻）：始终走向玩家，贴身连续轻攻/顶飞；
 * - `duel`（对战）：正常人机对局——逼近玩家、近战轻攻连打，玩家举防/连打 2 次轻攻后/轻攻冷却中改出顶飞；
 *   中远距离贴符为主每 3 发一次镭射眼，开启 `useZone` 时绕去附近技能区蓄满放区招；
 *   招式冷却间隙绕玩家侧移（贴栅栏反向/回中，不再缩在角落不动）；
 * - `useZone`：`stand` / `guard` / `counter`（非反击期）空闲时会走到最近的 2D 技能区，站区蓄满 11F 放招。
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
  /** 反应模式预备段：当前观测的玩家蓄力会话与随机触发比（25%–75%）。 */
  private reactChargeMove: DuelMoveId | null = null;
  private reactTriggerRatio = 0;
  private reactStage1Done = false;
  /** 技能连发：当前蓄力中的招式与进度。 */
  private spamMove: DuelMoveId | null = null;
  private spamHoldFrames = 0;
  private spamHoldTarget = 0;
  private spamFullFrames = SPAM_FULL_CHARGE_FRAMES;
  private spamCooldown = 0;

  /** 是否正处于「踩区蓄力」状态（站在技能区内等待出招，供引擎判定站区霸体）。 */
  isChargingInZone(): boolean {
    return this.holdFrames > 0 && this.holdZoneId !== null;
  }

  /** 是否正处于顶飞蓄势（供渲染层显示起手预警）。 */
  isTossWindup(): boolean {
    return this.tossWindup > 0;
  }

  /** 是否正处于技能蓄力中（供渲染层显示蓄力预警姿态）。 */
  isSpamCharging(): boolean {
    return this.spamMove !== null && this.spamHoldFrames > 0;
  }

  /** 当前蓄力中的招式（技能连发取本轮随机招 / 站区蓄力取所在区招式；无蓄力时 null）。 */
  chargingMove(): DuelMoveId | null {
    if (this.spamMove !== null && this.spamHoldFrames > 0) return this.spamMove;
    if (this.holdFrames > 0 && this.holdZoneId !== null) return this.holdMove;
    return null;
  }

  /** 木桩当前蓄力进度 0..1（技能连发蓄力 / 站区蓄力 / 顶飞蓄势；无蓄力时 null），供渲染层显示头顶进度条。 */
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
  }

  step(view: DummyWorldView): DummyIntent {
    if (this.attackCooldown > 0) this.attackCooldown -= 1;
    if (this.aggroFrames > 0) this.aggroFrames -= 1;
    const kind = view.dummyAction.kind;
    if (view.over) return {};

    const canAct = kind === 'idle' || kind === 'guard' || kind === 'guardPrep';
    if (!canAct) {
      // 被打断（受击/倒地/出招中/翻滚中）：放弃蓄了一半的技能区与投技蓄势。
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

    if (view.traits?.characterId && kind === 'idle') {
      if (view.traits.characterId === 'gojo') return this.gojoStep(view);
      if (view.traits.characterId === 'chef') return this.duelStep(view, 'chef');
      if (view.traits.characterId === 'catpig') return this.catpigStep(view);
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
      return kind === 'idle' ? this.duelStep(view) : {};
    }

    if (view.mode === 'guard') {
      const zoneRush = view.useZone && view.zones.length > 0;
      if (kind === 'guard') return zoneRush ? {} : { guard: true };
      if (!zoneRush) return { guard: true };
    } else if (kind === 'guard') {
      // stand/counter 空闲时保持空防没意义，立刻放下防御。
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

  /** 玩家是否正处于群殴（lp:meepo）蓄力或出招中（投技对其无效，AI 不再起手顶飞）。 */
  private playerMeepoProtected(view: DummyWorldView): boolean {
    return (
      (view.playerActionKind === 'attack' && view.playerMoveId === 'lp:meepo') ||
      view.playerChargeMove === 'lp:meepo'
    );
  }

  /**
   * 反应模式（UI「反应」）：两段式应对——
   * 预备段：玩家蓄力中，于随机蓄力比（25%–75%）触发一次预备动作：远距离打击提前开始屏障蓄力
   *   （guardPrep 可见），近距离打击/投技仅待命（释放瞬间再翻滚）；
   * 执行段：玩家释放出招后按计划执行最终措施——屏障蓄满覆盖判定帧开盾（吸收）、其余翻滚躲开。
   * 无蓄力演出（act:tap/act:toss/引擎直发）退回旧逻辑：出招后延迟 DUEL_DUMMY_REACT_DELAY_FRAMES 帧决策：
   * 投技翻滚、远距离打击屏障蓄力开盾、近距离打击翻滚。所选手段不可用时退另一手段，都不可用则空置。
   * 一旦进入 guardPrep/barrier（commit）不再改翻滚；不踩技能区。
   */
  private reactStep(view: DummyWorldView, kind: DuelAction['kind']): DummyIntent {
    if (kind === 'guardPrep') {
      const prep = view.dummyGuardPrepFrames;
      // 玩家仍在预备段时不提前放空屏障；松手后再按实际起手帧决定展开时机。
      if (view.playerChargeMove !== null && view.playerActionKind !== 'attack') return { barrierHold: true };
      if (prep < DUEL_BARRIER_MIN_CHARGE_FRAMES) return { barrierHold: true };
      // 盾持续帧数约等于蓄力帧数（18F 蓄→18F 盾、60F 蓄→60F 盾）：等到能覆盖玩家判定帧再松开。
      // 判定帧 = startup+1，且盾持续帧满当帧在 resolveCombat 前先结束，故需 playerFrame+prep ≥ startup+2。
      const startup = view.playerMoveStartupFrames;
      const covers = view.playerMoveId === null || startup === null || view.playerMoveFrame + prep >= startup + 2;
      return covers ? { barrierRelease: true } : { barrierHold: true };
    }
    if (kind !== 'idle') {
      // guard 等非 idle 状态一律 commit：不翻滚、不再改决策
      this.reactLatch = null;
      this.reactCountdown = 0;
      return {};
    }
    // 预备段：观测玩家蓄力（由 UI 层注入当前蓄力招式与进度；引擎直发无蓄力时跳过）
    const chargeMove = view.playerChargeMove;
    if (chargeMove !== null) {
      if (this.reactChargeMove !== chargeMove) {
        this.reactChargeMove = chargeMove;
        this.reactTriggerRatio = 0.25 + Math.random() * 0.5;
        this.reactStage1Done = false;
      }
      if (!this.reactStage1Done && view.playerChargeRatio !== null && view.playerChargeRatio >= this.reactTriggerRatio) {
        this.reactStage1Done = true;
        const moveKind = DUEL_MOVES[chargeMove].kind;
        if (moveKind === 'strike' && view.playerDist > 300 && view.dummyBarrierCooldown <= 0) {
          return { barrierHold: true };
        }
        // 近打击/投技/无屏障可用时：预备动作是待命，释放瞬间在执行段翻滚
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

  /**
   * 技能连发（UI「技能」钮）：静止持续释放长按技能（14 招随机轮换；站在技能区内优先该区招式，
   * 可拖动木桩到对应位置再发）。蓄力时长随机：普通招按玩家同款 1450ms 满蓄随机取 30%–100%
   * （最短 180ms 起手），虚式「茈」必须满 2400ms 咏唱毕才发。目的点固定玩家位置（casting 时引擎按玩家当下位置瞄准）。
   * 每发后回 idle 停顿 180F（3s）再蓄下一发；蓄力被打断即重选招式。木桩本身不自动走位（位置由拖动/既有站位决定）。
   */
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

  /** 追人并正常出手：贴脸轻攻，轻攻冷却中改顶飞；够不到就往玩家方向走。 */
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
   * 对战（UI「对战」钮）：正常的人机对局——
   * ① 近战：贴身轻攻连打；玩家举防（guard/guardPrep）、连打 2 次轻攻后、或轻攻冷却中改用顶飞
   *    （顶飞同样站定 24F 蓄势并显示 `.toss-prep` 预警，离开近战距离取消）；
   * ② 中远距离：站技能区蓄满 11F 放区招；否则射程内每 90F 一发远程（默认贴符，每 3 发一次镭射眼）；
   * ③ 走位：始终向玩家逼近到近战停步距离；开启「木桩踩区」时顺路绕去附近技能区；
   *    纯冷却间隙绕玩家侧移（贴栅栏自动反向，两侧都被挡就回场地中央），不会缩在角落不动。
   */
  private duelStep(view: DummyWorldView, variant: 'duel' | 'chef' = 'duel'): DummyIntent {
    const dist = view.playerDist;
    const kind = view.playerActionKind;
    const toss = this.advanceToss(view);
    if (toss) return toss;

    // ① 近战
    if (dist <= MELEE_ATTACK_RANGE) {
      this.holdFrames = 0;
      this.holdZoneId = null;
      this.holdMove = null;
      if (this.attackCooldown <= 0) {
        const canToss = view.dummyTossCooldown <= 0 && dist <= TOSS_ATTACK_RANGE;
        const guarding = kind === 'guard' || kind === 'guardPrep';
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

    // ② 远程：默认 duel 为贴符+每 3 发镭射眼；厨神猪（chef）去掉激光眼，改为自带喷火与红蜡烛
    if (this.attackCooldown <= 0 && dist <= DUEL_AI_CAST_RANGE) {
      this.attackCooldown = DUEL_AI_CAST_COOLDOWN_FRAMES;
      this.duelShotCount += 1;
      if (variant === 'chef') {
        const useFire = dist <= 400 && this.duelShotCount % 2 === 1;
        return {
          startMove: {
            move: useFire ? 'lp:fire' : 'lp:candle',
            chargeRatio: 0.65,
            aimPoint: { x: view.playerX, y: view.playerY },
          },
        };
      }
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

  /**
   * 五条猪专属 AI：只用近身搏斗（act:tap / act:toss）+ 专属单球术式「赫」(lp:red) / 「苍」(lp:blue) + 虚式「茈」(lp:purple)。
   * 节奏克制、前摇清晰、留足反击窗口（不连发、不贴脸瞬发赖招）。
   */
  private gojoStep(view: DummyWorldView): DummyIntent {
    const dist = view.playerDist;
    // 正在咏唱虚式「茈」：蓄满 144F 不可打断释放
    if (this.spamMove === 'lp:purple' && this.spamHoldFrames > 0) {
      this.spamHoldFrames += 1;
      if (this.spamHoldFrames >= SPAM_PURPLE_CHANT_FRAMES) {
        this.spamMove = null;
        this.spamHoldFrames = 0;
        this.attackCooldown = 145;
        return {
          startMove: {
            move: 'lp:purple',
            chargeRatio: 1,
            aimPoint: { x: view.playerX, y: view.playerY },
          },
        };
      }
      return {};
    }

    // 贴身以体术搏斗为主（轻攻 / 顶飞），仅偶尔用「赫」推开距离
    if (dist <= TOSS_ATTACK_RANGE) {
      if (this.tossWindup > 0) {
        if (this.playerMeepoProtected(view)) {
          this.tossWindup = 0;
          return {};
        }
        this.tossWindup -= 1;
        if (this.tossWindup === 0) {
          this.attackCooldown = 28;
          this.duelTapStreak = 0;
          return { startMove: { move: 'act:toss' } };
        }
        return {};
      }
      if (this.attackCooldown <= 0) {
        const playerGuarding = view.playerActionKind === 'guard' || view.playerActionKind === 'guardPrep';
        if ((playerGuarding || this.duelTapStreak >= 2) && view.dummyTossCooldown <= 0 && !this.playerMeepoProtected(view)) {
          this.tossWindup = DUEL_DUMMY_TOSS_WINDUP_FRAMES;
          return {};
        }
        if (this.duelShotCount > 0 && this.duelShotCount % 6 === 5) {
          this.duelShotCount += 1;
          this.attackCooldown = 140;
          return {
            startMove: { move: 'lp:red', chargeRatio: 0.85, aimPoint: { x: view.playerX, y: view.playerY } },
          };
        }
        if (dist <= MELEE_ATTACK_RANGE && view.dummyTapCooldown <= 0) {
          this.duelTapStreak += 1;
          this.duelShotCount += 1;
          this.attackCooldown = 24;
          return { startMove: { move: 'act:tap' } };
        }
      }
      return { target: this.duelOrbitPoint(view) };
    }
    this.tossWindup = 0;

    // 中距离：节制地交替放出单颗「苍」（吸引拉扯）与单颗「赫」（斥力击退），每 7 次技能于远距咏唱一次虚式「茈」
    if (this.attackCooldown <= 0 && dist <= 520) {
      this.duelShotCount += 1;
      if (this.duelShotCount % 7 === 0 && dist >= 320) {
        this.spamMove = 'lp:purple';
        this.spamHoldFrames = 1;
        this.spamHoldTarget = SPAM_PURPLE_CHANT_FRAMES;
        return {};
      }
      if (dist <= 390 && this.duelShotCount % 2 === 0) {
        this.attackCooldown = 138;
        return { startMove: { move: 'lp:red', chargeRatio: 0.85, aimPoint: { x: view.playerX, y: view.playerY } } };
      }
      this.attackCooldown = 152;
      return { startMove: { move: 'lp:blue', chargeRatio: 0.8, aimPoint: { x: view.playerX, y: view.playerY } } };
    }

    // 逼近玩家近身搏斗
    const ux = (view.playerX - view.dummyX) / Math.max(1e-3, dist);
    const uy = (view.playerY - view.dummyY) / Math.max(1e-3, dist);
    return {
      target: this.clampPoint(view.playerX - ux * CHASE_STOP_DISTANCE, view.playerY - uy * CHASE_STOP_DISTANCE),
    };
  }

  /**
   * 猪咪专属 AI：不主动近战，保持中远距离以更快蓄力放招 + 1.5s 短 CD 连闪拉扯；
   * 被玩家贴脸（≤175px）时会主动还击（轻攻 / 顶飞 / 闪避拉远）。
   */
  private catpigStep(view: DummyWorldView): DummyIntent {
    const dist = view.playerDist;
    const speedMult = view.traits?.chargeSpeedMultiplier ?? 1.6;
    const fastHoldFrames = Math.max(4, Math.round(DUEL_ZONE_HOLD_FRAMES / speedMult));

    // ① 被贴脸时主动还击（不主动追人近战，但贴脸会反击或闪开）
    if (dist <= 175) {
      if (view.playerActionKind === 'attack' && view.dummyEvadeCharges > 0) {
        return { evade: true };
      }
      if (this.attackCooldown <= 0) {
        if (dist <= MELEE_ATTACK_RANGE && view.dummyTapCooldown <= 0) {
          this.attackCooldown = 22;
          return { startMove: { move: 'act:tap' } };
        }
        if (view.dummyEvadeCharges > 0) {
          return { evade: true };
        }
      }
      // 顺势后撤拉开距离
      const ux = (view.dummyX - view.playerX) / Math.max(1e-3, dist);
      const uy = (view.dummyY - view.playerY) / Math.max(1e-3, dist);
      return { target: this.clampPoint(view.dummyX + ux * 220, view.dummyY + uy * 220) };
    }

    // ② 站在技能区内：以更快的蓄力速度放招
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
          this.attackCooldown = 55;
          return {
            startMove: {
              move: zoneHere.move,
              zoneId: zoneHere.id,
              chargeRatio: 0.7,
              aimPoint: { x: view.playerX, y: view.playerY },
            },
          };
        }
        return {};
      }
    }
    this.holdFrames = 0;
    this.holdZoneId = null;
    this.holdMove = null;

    // ③ 远程快节奏贴符压制
    if (this.attackCooldown <= 0 && dist <= 700) {
      this.attackCooldown = 62;
      return {
        startMove: { move: 'lp:blessing', chargeRatio: 0.75, aimPoint: { x: view.playerX, y: view.playerY } },
      };
    }

    // ④ 走位：找远离玩家且顺路的技能区，否则保持 380px 左右拉扯风筝
    if (view.zones.length > 0) {
      let best: DuelZone | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const zone of view.zones) {
        const selfDist = Math.hypot(zone.x - view.dummyX, zone.y - view.dummyY);
        const pDist = Math.hypot(zone.x - view.playerX, zone.y - view.playerY);
        if (pDist < 220) continue; // 不往玩家脸上送
        if (selfDist < bestScore) {
          best = zone;
          bestScore = selfDist;
        }
      }
      if (best) return { target: this.clampPoint(best.x, best.y) };
    }

    if (dist < 340) {
      const ux = (view.dummyX - view.playerX) / Math.max(1e-3, dist);
      const uy = (view.dummyY - view.playerY) / Math.max(1e-3, dist);
      return { target: this.clampPoint(view.dummyX + ux * 160, view.dummyY + uy * 160) };
    }
    return { target: this.duelOrbitPoint(view) };
  }

  /** 对战冷却间隙的绕步点：绕玩家半径 104px 侧移并定期换向；一侧被栅栏挡住就反向，两侧都挡住回场地中央。 */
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
    return this.clampPoint(DUEL_ARENA_WIDTH / 2, (DUEL_MIN_Y + DUEL_MAX_Y) / 2);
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
