/**
 * 猪猪切磋（Phase 0 木桩测试场 Demo）共享类型与数值常量。
 * 规则来源：tmp/docs/plans/duel-move-frame-spec.md（v0.3）。
 * 纯逻辑，零 Electron / DOM 依赖，可直接在 Node 下跑单测。
 *
 * 场地为 2D 平面（x 横向、y 纵深，单位 px），坐标即场地内屏幕坐标。
 */

import type { SandevistanPath } from '../sonic';

export const DUEL_FPS = 60;
export const DUEL_FRAME_MS = 1000 / DUEL_FPS;

export const DUEL_MAX_HP = 1000;

/** 2D 场地尺寸（px），与猪圈窗口全屏内容区等大。 */
export const DUEL_ARENA_WIDTH = 1340;
export const DUEL_ARENA_HEIGHT = 760;
/** 小猪中心可走范围（整屏满铺猪圈，严格围在四周木栅栏内部）。 */
export const DUEL_MARGIN_X = 96;
export const DUEL_MIN_Y = 110;
export const DUEL_MAX_Y = 672;
/** @deprecated 使用 DUEL_MIN_Y / DUEL_MAX_Y；保留导出以兼容旧引用。 */
export const DUEL_MARGIN_Y = DUEL_MIN_Y;
/** 玩家小猪在右侧（原图天然朝左），木桩在左侧（镜像朝右）。 */
export const DUEL_START_X = { player: 950, dummy: 390 } as const;
export const DUEL_START_Y = 392;
/** 二维距离 ≤ 此值视为「贴身」，可长按出投技。 */
export const DUEL_MELEE_RANGE = 170;
/** 蓝火（喷火蓝色变体）命中施加的减速时长（逻辑帧）。 */
export const DUEL_SLOW_FRAMES = 90;
/** 减速期间的移动速度倍率。 */
export const DUEL_SLOW_MULTIPLIER = 0.55;
/** 光标与猪身距离 ≤ 此值内不移动（防抖死区）。 */
export const DUEL_CURSOR_DEADZONE = 24;
/** 每秒踱步速度（px/s，放缓节奏以利立回与判断）。 */
export const DUEL_MOVE_SPEED = 280;
/** 旋转冲撞（lp:sonic）重力（px/s²，对齐原版 `sonicGravity` 默认 600；T-0212 恢复，T-0203 曾去重力）。 */
export const DUEL_SONIC_GRAVITY = 600;
/** 旋转冲撞（lp:sonic）最大撞墙反弹次数（对齐原版 sonicMaxBounces 默认 8）。 */
export const DUEL_SONIC_MAX_BOUNCES = 8;
/** 旋转冲撞（lp:sonic）回位滑行时长（秒，对齐原版 return glide 0.28s）。 */
export const DUEL_SONIC_RETURN_SEC = 0.28;
/** 原版长按特效舞台缩放（桌宠 188px → 猪圈 124px），范围判定直接复用原版特效几何。 */
export const DUEL_FX_UNIT = 124 / 188;
/** 渲染层小猪中心相对逻辑坐标的垂直偏移（对应 `.pig { transform: translate(-50%, -58%) }`）。 */
export const DUEL_PIG_OFFSET_Y = -10;
/** 旋转冲撞（lp:sonic）最小弹跳法向速度（对齐原版 `pet-window.ts` MIN_BOUNCE_SPEED）。 */
export const DUEL_SONIC_MIN_BOUNCE_SPEED = 65;

export const DUEL_ZONE_COUNT = 3;
export const DUEL_ZONE_RADIUS = 88;
/** 全招测试场（zoneMode='all'）的紧凑地标判定半径与固定 5-3-5 非重叠布局（共 13 招，中间留空给双方站位）。 */
export const DUEL_ALL_ZONE_RADIUS = 62;
export const DUEL_ZONE_ALL_POINTS: readonly { x: number; y: number }[] = [
  // 上排 5
  { x: 200, y: 186 },
  { x: 435, y: 186 },
  { x: 670, y: 186 },
  { x: 905, y: 186 },
  { x: 1140, y: 186 },
  // 中排 3（避开玩家 950 / 木桩 390 开局站位）
  { x: 200, y: 382 },
  { x: 670, y: 382 },
  { x: 1140, y: 382 },
  // 下排 5
  { x: 200, y: 578 },
  { x: 435, y: 578 },
  { x: 670, y: 578 },
  { x: 905, y: 578 },
  { x: 1140, y: 578 },
];
/** 技能区中心可落位范围（全屏草地活动区）。 */
export const DUEL_ZONE_MIN_X = 180;
export const DUEL_ZONE_MAX_X = 1160;
export const DUEL_ZONE_MIN_Y = 164;
export const DUEL_ZONE_MAX_Y = 612;
/** 技能区中心之间最小间距（二维距离）。 */
export const DUEL_ZONE_MIN_GAP = 250;
/** 固定区模式的落位（左 / 中上 / 右 / 中下，第 4 点仅当玩家信物把上限提到 4 时启用）。 */
export const DUEL_ZONE_FIXED_POINTS: readonly { x: number; y: number }[] = [
  { x: 330, y: 420 },
  { x: 670, y: 230 },
  { x: 1010, y: 420 },
  { x: 670, y: 550 },
];
/** 长按判定阈值 180ms 折算的帧数（11F，玩家与木桩长按前摇共用）。 */
export const DUEL_HOLD_FRAMES = 11;
/** 木桩顶飞蓄势帧数：AI 零反应延迟，需比玩家 180ms 长按更慢才可被玩家抢先投/打断（24F=0.4s）。 */
export const DUEL_DUMMY_TOSS_WINDUP_FRAMES = 24;
/** 站区内长按 180ms（11F）触发放招。 */
export const DUEL_ZONE_HOLD_FRAMES = DUEL_HOLD_FRAMES;
/** 木桩无蓄力输入：站区出招按玩家最短长按 180ms 的同等蓄力起手（不再免费满蓄）。 */
export const DUEL_DUMMY_CAST_CHARGE = 0.25;
/** 反应模式（UI「反应」钮）：观测到玩家出招后延迟帧数再决策蓄力开盾或翻滚闪避。 */
export const DUEL_DUMMY_REACT_DELAY_FRAMES = 4;
/** 技能区刷新周期：每 5 秒最多补 1 个（当前 < 3 个且招式不与场上重复；满 3 个不强制刷新）。 */
export const DUEL_ZONE_REFILL_FRAMES = 300;
/** 木桩踩区时的停步容差（px，二维距离）。 */
export const DUEL_DUMMY_ZONE_TOLERANCE = 18;
export const DUEL_EVADE_WINDOW_FRAMES = 14;
/** 翻滚位移结束后的收招硬直帧数（不能移动/出招，吃普通打击；投技整段仍可躲）。 */
export const DUEL_EVADE_RECOVERY_FRAMES = 12;
export const DUEL_EVADE_TOTAL_FRAMES = DUEL_EVADE_WINDOW_FRAMES + DUEL_EVADE_RECOVERY_FRAMES;
/** 闪避充能数：可连续翻滚 2 次。 */
export const DUEL_EVADE_MAX_CHARGES = 2;
/** 只闪 1 次后的充能恢复帧数（48F = 0.8s，回满 2 次）。 */
export const DUEL_EVADE_RECHARGE_FAST_FRAMES = 48;
/** 二连闪后回满的冷却帧数，三连闪再延长 25%。 */
export const DUEL_EVADE_RECHARGE_LONG_FRAMES = 120;
export const DUEL_EVADE_DISTANCE = 155;
/** 顶飞投技（`act:toss`）冷却帧数（180F = 3s），玩家与木桩统一。 */
export const DUEL_TOSS_CD_FRAMES = 180;
/** 站在技能区内蓄力时的受击霸体次数：第 1 次受击只掉血不被打断，第 2 次攻击才打断蓄力。 */
export const DUEL_ZONE_ARMOR_HITS = 1;
/** 虚式「茈」（lp:purple）发射瞬间额外霸体次数：在蓄力/持续共用 1 次之上再 +1（T-0213；未消耗时发射期共 2 层，蓄力期已消耗则发射时补回 1 层）。 */
export const DUEL_PURPLE_LAUNCH_ARMOR_HITS = 1;
/** 群殴（lp:meepo）发射瞬间额外霸体次数：发出时再 +1 层霸体（与虚式发射加甲一致，未消耗时共 2 层）。 */
export const DUEL_MEEPO_LAUNCH_ARMOR_HITS = 1;
/** 投技（act:toss / lp:net）与碎屏冲撞（lp:ram）的破霸体层数：破 2 层霸体（≤2 层直断，≥3 层削去 2 层不打断）。 */
export const DUEL_HEAVY_ARMOR_BREAK = 2;

/** 长按右键蓄力格挡屏障参数：0.3s（18F）起蓄，蓄力 0.3–1s（18–60F）对应屏障持续 0.3–1s、吸收上限 90–300；蓄力期受击打断；展开后可带盾走动；结束爆裂 1/2 吸收伤害。 */
export const DUEL_BARRIER_MIN_CHARGE_FRAMES = 18;
export const DUEL_BARRIER_MAX_CHARGE_FRAMES = 60;
export const DUEL_BARRIER_MIN_DURATION_FRAMES = 18;
export const DUEL_BARRIER_MAX_DURATION_FRAMES = 60;
/** 格挡屏障吸收伤害上限：随蓄力从 90 线性升到 300；单次命中超过剩余上限直接破盾并照常命中本体。 */
export const DUEL_BARRIER_MIN_ABSORB = 90;
export const DUEL_BARRIER_MAX_ABSORB = 300;
export const DUEL_BARRIER_EXPLODE_RADIUS = 260;
export const DUEL_BARRIER_REFLECT_RATIO = 0.5;
export const DUEL_BARRIER_CD_FRAMES = 90;

export const DUEL_KNOCKDOWN_FRAMES = 36;
export const DUEL_TRADE_HITSTUN_FRAMES = 6;

/** 点中敌猪的鼠标容差与双方身体的实际攻击距离分开。 */
export const DUEL_TAP_CURSOR_RADIUS = 72;
export const DUEL_TAP_RANGE = 155;
export const DUEL_TAP_CD_FRAMES = 36;

export const DUEL_SPIN_FRAMES = 16;
export const DUEL_SPIN_CD_FRAMES = 120;

/** 先手光环显示时长（逻辑帧，约 1.5s；末段淡出）。 */
export const DUEL_AURA_FRAMES = 90;

export type DuelSide = 'player' | 'dummy';

export interface DuelPoint {
  x: number;
  y: number;
}

export type DuelMoveId =
  | 'act:tap'
  | 'act:toss'
  | 'lp:fire'
  | 'lp:candle'
  | 'lp:squeal'
  | 'lp:railgun'
  | 'lp:sonic'
  | 'lp:net'
  | 'lp:sandevistan'
  | 'lp:purple'
  | 'lp:laser'
  | 'lp:ram'
  | 'lp:blessing'
  | 'lp:herd'
  | 'lp:firework'
  | 'lp:meepo'
  | 'lp:red'
  | 'lp:blue';

export type DuelCharacterId = 'gojo' | 'chef' | 'catpig';

/** 战斗场景主题与专属机制：后院练习场 / 竹林神社 / 烈焰食肆街 / 星月魔法林。 */
export type DuelStageId = 'backyard' | 'shrine' | 'tavern' | 'glade';

/** 场地动态机关（食肆街炭火火星圈 / 魔法林星光泉眼）。 */
export interface DuelStageHazard {
  id: number;
  kind: 'ember' | 'spring';
  x: number;
  y: number;
  radius: number;
  /** 剩余总帧数。 */
  framesLeft: number;
  /** 预警阶段帧数（ember：预警结束瞬间引爆；spring：常驻生效）。 */
  warnFrames: number;
  /** 已经过帧数。 */
  elapsed: number;
  /** 是否已触发过引爆或回血。 */
  triggered: boolean;
}

/** 角色特性 / 玩家信物属性配置（默认全空，不影响木桩练习场与旧测试）。 */
export interface DuelFighterTraits {
  characterId?: DuelCharacterId;
  /** 挑战阶位（1 = 热身切磋 / 2 = 认真较量 / 3 = 全力特训，默认 1）。 */
  tier?: 1 | 2 | 3;
  /** 完全免疫火系伤害（喷火/红蜡烛/烟花/炭火圈）。 */
  immuneFire?: boolean;
  /** 火系伤害承受倍率，独立于蓝火减速时间。 */
  fireDamageMultiplier?: number;
  blueSlowDurationMultiplier?: number;
  /** 首次自动防御前的等待帧数，默认开局可用。 */
  autoGuardInitialFrames?: number;
  /** 无下限术式自动防御冷却（逻辑帧；>0 时每冷却好可自动挡下 1 次打击）。 */
  autoGuardCooldownFrames?: number;
  /** 蓄力与释放全程不可被打断的招式（连投技也不断，如虚式「茈」）。 */
  uninterruptibleMoves?: readonly DuelMoveId[];
  /** 闪避最大充能数覆盖（默认 2，如幻影猫爪印 = 3）。 */
  evadeMaxCharges?: number;
  /** 单闪回充帧数（默认 48F）。 */
  evadeFastCooldownFrames?: number;
  /** 二连闪回充帧数（默认 120F）。 */
  evadeLongCooldownFrames?: number;
  /** 技能蓄力速度倍率（AI 用，如猪咪 1.6× 更快蓄力）。 */
  chargeSpeedMultiplier?: number;
  /** 玩家长按技能蓄力所需时长倍率（默认 1）。 */
  chargeTimeMultiplier?: number;
  /** 虚式「茈」提前松手改发术式：<50% 发「苍」(`lp:blue`)，50%–99% 发「赫」(`lp:red`)，100% 发「茈」。 */
  purpleSplitCast?: boolean;
  /** 格挡屏障吸收上限倍率（默认 1）。 */
  barrierAbsorbMultiplier?: number;
  /** 屏障反震比例（默认 0.5），不受近战倍率影响。 */
  barrierReflectRatio?: number;
  moveSpeedMultiplier?: number;
  /** 仅轻攻和顶飞。 */
  meleeDamageMultiplier?: number;
  /** 贴符与术式/光束伤害倍率。 */
  rangedDamageMultiplier?: number;
  /** 技能区并发上限加成（仅玩家信物编译注入；如星辉罗盘 = 1，使随机模式上限 3 → 4、星月魔法林 4 → 5；全招测试场不适用）。 */
  zoneCapacityBonus?: number;
}

export type DuelMoveKind = 'strike' | 'throw';

export interface DuelMoveDef {
  id: DuelMoveId;
  label: string;
  /** 短标签（技能区与状态条上的单字/双字记号）。 */
  glyph: string;
  kind: DuelMoveKind;
  startup: number;
  active: number;
  recovery: number;
  /** 命中非防御目标的攻方净帧差，或 'knockdown' 击倒。 */
  hit: number | 'knockdown';
  /** 被防的攻方净帧差，或 'break' 无视防御（破防）。 */
  block: number | 'break';
  damage: number;
  /** 含首尾的 1 基帧窗口（整招计数）：此时攻方无敌，任何攻击挥空。 */
  invuln?: readonly [number, number];
  /** 仅地面技能区可放（常驻动作不可用）。 */
  zoneOnly?: boolean;
  hint: string;
  /** 原版桌面宠物长按释放时长（ms）；满蓄时 startup+active+recovery = round(ms × 60 / 1000)。 */
  releaseMs?: number;
  /** 多段持续伤害：首段命中后的额外持续跳数。 */
  sustained?: DuelSustainDef;
  /** 持续型/区域型/定时多段招式：不会因为单帧未中而立即作废整招。 */
  continuous?: boolean;
  /** 命中后把对手拉近并短暂控制（捕获网）。 */
  pull?: DuelPullDef;
  /** 可重复命中（如旋转冲撞）：首次命中后每隔 cooldown 帧可再次撞到，后续命中按 damageRatio 缩放并同样击倒（眩晕星星）。 */
  rehit?: DuelRehitDef;
  /** 出招期间仍允许点地走位：`always` 出手即可走（猪群），`afterStartup` 起手帧结束（网离手）后可走（捕获网）。 */
  moveWhileAttacking?: 'always' | 'afterStartup';
  /** 命中时按造成伤害的比例回复自身生命（洗劫）。 */
  lifesteal?: number;
  /** 无视已展开的屏障，命中时使其消散，不触发反震。 */
  piercesBarrier?: boolean;
  /** 每次命中沿瞄准方向推动对手的像素距离。 */
  pushPerHit?: number;
}

export interface DuelRehitDef {
  /** 两次命中之间的最短间隔（逻辑帧）。 */
  cooldown: number;
  /** 整招最多命中次数（含首次）。 */
  maxHits: number;
  /** 后续命中的伤害倍率（1 = 与首次相同）。 */
  damageRatio: number;
}

export interface DuelSustainDef {
  /** 首段命中后的额外持续伤害跳数（满蓄基准，可按蓄力比例缩放段数）。 */
  ticks: number;
  /** 每跳伤害。 */
  damage: number;
  /** 跳数间隔（逻辑帧）。 */
  interval: number;
  /** 最后一跳是否击倒。 */
  knockdown?: boolean;
  /** 落点滞留额外跳数（红蜡烛）。 */
  lingerTicks?: number;
  /** 落点滞留每跳伤害。 */
  lingerDamage?: number;
}

export interface DuelPullDef {
  /** 命中后的短暂控制硬直（逻辑帧，捕获网 42F）。 */
  stun: number;
}

/** 捕获网收网帧数：命中后发起者收招截断为收网时长，结束后先恢复行动（有利帧 = stun - 本值）。 */
export const DUEL_NET_REEL_FRAMES = 14;

export interface DuelZone {
  id: number;
  move: DuelMoveId;
  x: number;
  y: number;
}

export type DuelAction =
  | { kind: 'idle' }
  | { kind: 'guard' }
  | { kind: 'guardPrep'; frames: number; ready: boolean }
  | {
      kind: 'barrier';
      frame: number;
      duration: number;
      absorbed: number;
      hitsAbsorbed: number;
      /** 本轮护盾可吸收伤害总上限（90–300，随蓄力线性映射）。 */
      absorbCap: number;
    }
  | { kind: 'evade'; frame: number; dirX: number; dirY: number }
  | {
      kind: 'attack';
      move: DuelMoveId;
      frame: number;
      resolved: boolean;
      vx?: number;
      vy?: number;
      /** 蓄力比例（0..1，默认 1）。 */
      charge?: number;
      /** 起手锁定朝向（与原版 overlay 特效 facing 完全一致，用于嘴部/眼部/烛芯偏移计算）。 */
      castFacing?: 1 | -1;
      /** 本次出招动态起手帧（对齐原版飞行/抛币/引爆时序）。 */
      startupFrames?: number;
      /** 本次出招动态总帧数（与视觉时长严格同步）。 */
      totalFrames?: number;
      /** 传给原版 overlay 特效层的精确 durationMs（与引擎共享单一真源）。 */
      fxDurationMs?: number;
      /** 持续型招式的活跃判定结束帧。 */
      activeEndFrame?: number;
      /** 归一化手动瞄准方向向量（用于喷火/猪叫/电磁炮/茈的几何判定）。 */
      aimX?: number;
      aimY?: number;
      /** 手动瞄准落点坐标（用于捕获网等抛投范围判定）。 */
      targetX?: number;
      targetY?: number;
      /** 起手瞬间本体位置快照（捕获网飞行走廊几何原点，走位不影响已发出的网）。 */
      castX?: number;
      castY?: number;
      /** 持续性伤害剩余额外跳数。 */
      ticksLeft?: number;
      /** 距下一次持续性伤害跳数的剩余帧数。 */
      tickCooldown?: number;
      /** 命中后实际采用的持续跳间隔。 */
      tickInterval?: number;
      /** 起手是否被对方防御（防御时持续技不延长收招，保留正常帧差）。 */
      blocked?: boolean;
      /** 旋转冲撞：剩余旋转能量（对齐原版 sonicChargeOmega 衰减）。 */
      spinReserve?: number;
      /** 旋转冲撞：已发生撞墙反弹次数。 */
      bounces?: number;
      /** 旋转冲撞：达到反弹上限后的缓冲起始帧（对齐原版 fadeStartAt + 0.28s）。 */
      sonicFadeStartFrame?: number;
      /** 旋转冲撞：起手位置（回位滑行终点）。 */
      homeX?: number;
      homeY?: number;
      /** 旋转冲撞：是否处于回位滑行阶段。 */
      returning?: boolean;
      returnFromX?: number;
      returnFromY?: number;
      returnFrame?: number;
      /** 碎屏冲撞：是否已到达落点并触发碎屏冲击。 */
      ramImpacted?: boolean;
      /** 斯安维斯坦：沿原版 S/Z 字轨迹闪烁突进（命中按轨迹过程实时扫掠结算）。 */
      sandePath?: SandevistanPath;
      /** 斯安维斯坦：起手位置（突进结束回到此处）。 */
      sandeHomeX?: number;
      sandeHomeY?: number;
      /** 斯安维斯坦：上一帧视觉坐标（用于高速跨帧线段扫掠碰撞）。 */
      sandePrevX?: number;
      sandePrevY?: number;
      /** 喷火是否为本轮随机到的蓝火变体（命中附加减速）。 */
      blue?: boolean;
      /** 红蜡烛（lp:candle）：火焰飞抵落点所需帧数 & 落点滞留火剩余额外跳数/冷却。 */
      candleFlightFrames?: number;
      candleLingerTicksLeft?: number;
      candleLingerCooldown?: number;
      /** 可重复命中（lp:sonic）：已命中次数与再命中冷却帧。 */
      hitCount?: number;
      rehitCooldown?: number;
      /** 虚式「茈」：上一帧紫球前沿距离（用于准确扫掠检测）。 */
      purplePrevDist?: number;
      /** 虚式「茈」：发射瞬间额外霸体已发放（updateZoneChargeArmor 每帧维护时一次性 +1，防重复发放）。 */
      purpleArmorGranted?: boolean;
      /** 群殴（lp:meepo）：发射瞬间额外霸体已发放（进入出招首帧一次性 +1，防重复发放）。 */
      meepoArmorGranted?: boolean;
      /** 已离手独立结算时的分离帧号（防同帧二次推进）。 */
      detachedOnFrame?: number;
      /** 烟花 / 群殴：精确按原版节奏排期的命中帧列表。 */
      hitScheduleFrames?: number[];
      hitScheduleIndex?: number;
      /** 群殴（lp:meepo）：对齐原版 4 阶段（原地撒网 → 跑位 → 围殴扑击 → 回位）。 */
      meepoSlotX?: number;
      meepoSlotY?: number;
      meepoSlotDirX?: number;
      meepoSlotDirY?: number;
      meepoCenterX?: number;
      meepoCenterY?: number;
      meepoRingRadius?: number;
      meepoCloneSize?: number;
      meepoMoveStartFrame?: number;
      meepoArriveFrame?: number;
      meepoReturnStartFrame?: number;
      meepoFightMs?: number;
      meepoOwnHitFrames?: number[];
    }
  | { kind: 'hitstun'; frames: number; dizzy?: boolean }
  | { kind: 'blockstun'; frames: number }
  | { kind: 'knockdown'; frames: number }
  | { kind: 'spin'; frames: number };

export type DuelAura = 'none' | 'plus' | 'minus';

export interface DuelFighter {
  hp: number;
  x: number;
  y: number;
  /** 1 = 面朝右，-1 = 面朝左。 */
  facing: 1 | -1;
  action: DuelAction;
  /** 猪群（lp:herd）已释放波次：松手即释放完毕、本体回正常状态，波次以此动作快照独立涌过结算（不被闪避/出招/开盾中断）；无波次时为 null。 */
  herdWave: Extract<DuelAction, { kind: 'attack' }> | null;
  /** 已放出/已离手但本体中途被打断的独立攻击实例（如贴符/捕获网/烟花/红蜡烛/已发射的虚式与电磁炮），继续按原施放点独立结算至结束。 */
  detachedAttacks: Extract<DuelAction, { kind: 'attack' }>[];
  /** 剩余充能，有充能即可翻滚。 */
  evadeCharges: number;
  /** 回满剩余帧数与本次回充总帧数（星光泉补充单次时不重置进度）。 */
  evadeCooldown: number;
  evadeCooldownTotal: number;
  /** 剩余不可展开格挡屏障帧数（0 = 可长按右键蓄力展开）。 */
  barrierCooldown: number;
  /** 剩余不可转圈帧数（0 = 可洗牌）。 */
  spinCooldown: number;
  /** 剩余不可轻攻普攻帧数（0 = 可出 `act:tap`）。 */
  tapCooldown: number;
  /** 剩余不可顶飞帧数（0 = 可出 `act:toss`）。 */
  tossCooldown: number;
  /** 蓝火减速剩余帧数（0 = 未减速）。 */
  slowFrames: number;
  aura: DuelAura;
  auraFrames: number;
  /** 光环对应净帧差（该方视角：正=有利先动、负=不利后动）；无光环时为 0。 */
  auraAdvantage: number;
  /** 最近一次交手时按双方恢复行动时间推算的净帧差（本方视角）。 */
  lastAdvantage: number | null;
  /** 最近一次出招/受击关联的招式（帧数条用）。 */
  lastMove: DuelMoveId | null;
  /** 当前是否处于蓄力/持续释放霸体窗口（蓄力期任意位置或 continuous 持续技释放中；引擎每帧维护，含既有站区蓄力）。 */
  zoneCharging: boolean;
  /** 本轮蓄力剩余的受击霸体次数（基础 1 次；虚式「茈」发射瞬间再 +1；投技无视）。 */
  zoneArmor: number;
  /** 无下限术式自动防御剩余冷却帧数（0 = 就绪）。 */
  autoGuardCooldown: number;
}

export type DuelDummyMode = 'stand' | 'guard' | 'react' | 'counter' | 'rush' | 'duel' | 'spam';
export type DuelZoneMode = 'fixed' | 'random' | 'all';

export function duelZoneHitRadius(mode: DuelZoneMode): number {
  return mode === 'all' ? DUEL_ALL_ZONE_RADIUS : DUEL_ZONE_RADIUS;
}

export interface DuelConfig {
  dummyMode: DuelDummyMode;
  dummyUseZone: boolean;
  /** 模拟领域展开：开启后木桩的攻击带 Sure-Hit（对手闪避窗失效）。 */
  domain: boolean;
  /** 自动复原（练习用）：开启后木桩血量清空即回满、不结束对局（玩家倒下仍分胜负）。 */
  autoRecover: boolean;
  zoneMode: DuelZoneMode;
  /** 场地主题与专属环境机制（默认 backyard 标准后院）。 */
  stage?: DuelStageId;
  /** 玩家已装备信物编译后的特性加成（默认 undefined，不影响既有练习场与测试）。 */
  playerTraits?: DuelFighterTraits;
  /** 对手角色特性（挑战特色群友猪时注入；木桩练习场为 undefined）。 */
  dummyTraits?: DuelFighterTraits;
}

export interface DuelState {
  frame: number;
  player: DuelFighter;
  dummy: DuelFighter;
  zones: DuelZone[];
  /** 当前激活的场地互动机关（食肆街炭火圈 / 魔法林星光泉）。 */
  stageHazard: DuelStageHazard | null;
  config: DuelConfig;
  over: DuelSide | null;
}

export type DuelEvent =
  | { type: 'pull'; side: DuelSide; x: number; y: number }
  | { type: 'slow'; side: DuelSide }
  | {
      type: 'hit';
      attacker: DuelSide;
      defender: DuelSide;
      move: DuelMoveId;
      damage: number;
      knockdown: boolean;
      armor?: boolean;
      followup?: boolean;
      fireResisted?: boolean;
    }
  | {
      type: 'block';
      attacker: DuelSide;
      defender: DuelSide;
      move: DuelMoveId;
      advantage: number;
    }
  | {
      type: 'whiff';
      attacker: DuelSide;
      defender: DuelSide;
      move: DuelMoveId;
      reason: 'evade' | 'invuln' | 'knockdown' | 'immune';
    }
  | {
      type: 'autoGuard';
      side: DuelSide;
      attacker: DuelSide;
      move: DuelMoveId;
    }
  | {
      type: 'trade';
      playerMove: DuelMoveId;
      dummyMove: DuelMoveId;
      playerDamage: number;
      dummyDamage: number;
    }
  | { type: 'evade'; side: DuelSide }
  | { type: 'barrierTick'; side: DuelSide; progress: number; ratio: number }
  | { type: 'barrierOpen'; side: DuelSide }
  | { type: 'barrierInterrupt'; side: DuelSide }
  | {
      type: 'barrierAbsorb';
      side: DuelSide;
      attacker: DuelSide;
      move: DuelMoveId | 'barrier';
      damage: number;
      totalAbsorbed: number;
    }
  | {
      type: 'barrierExplode';
      side: DuelSide;
      x: number;
      y: number;
      radius: number;
      absorbed: number;
      damage: number;
      hitTarget: boolean;
      hitDamage: number;
      knockdown: boolean;
      armor: boolean;
    }
  | { type: 'barrierFade'; side: DuelSide; x: number; y: number }
  | {
      type: 'bounce';
      side: DuelSide;
      x: number;
      y: number;
      nx: number;
      ny: number;
      intensity: number;
    }
  | { type: 'spin'; side: DuelSide }
  | { type: 'heal'; side: DuelSide; amount: number }
  | { type: 'cast'; side: DuelSide; move: DuelMoveId; fromZone: boolean }
  | { type: 'castCancel'; side: DuelSide; move: DuelMoveId }
  | { type: 'ramImpact'; side: DuelSide; x: number; y: number; charge: number }
  | {
      type: 'meepoPhase';
      side: DuelSide;
      phase: 'run' | 'fight';
      approachMs: number;
      fightMs: number;
      charge: number;
    }
  | { type: 'zoneConsumed'; move: DuelMoveId }
  | { type: 'stageHazardBurst'; kind: 'ember' | 'spring'; x: number; y: number; radius: number }
  | { type: 'ko'; winner: DuelSide };

export const DUEL_DEFAULT_CONFIG: DuelConfig = {
  dummyMode: 'stand',
  dummyUseZone: false,
  domain: false,
  autoRecover: false,
  zoneMode: 'random',
};
