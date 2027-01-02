/**
 * 纯鼠标输入阈值与画圈检测（纯逻辑，渲染层把真实鼠标事件喂进来）。
 * 规则来源：duel-move-frame-spec.md §一.5。
 */

/** 左键按下到松开 < 此值 → 轻攻 `act:tap`；按住满 DUEL_HOLD_MS → 长按动作（区优先于投）。 */
export const DUEL_TAP_MAX_MS = 180;
export const DUEL_HOLD_MS = 180;
/** 滚轮最小有效增量（过滤微抖）。 */
export const DUEL_WHEEL_MIN_DELTA = 4;
/** 滚轮翻滚防抖（避免单次拨动连发多次事件）。 */
export const DUEL_WHEEL_DEBOUNCE_MS = 180;

/** 画圈 `○` 洗牌：不按键、累计 ≥300°、单次 ≤600ms、到 90° 原地停步。 */
export const DUEL_CIRCLE_MIN_DEG = 300;
export const DUEL_CIRCLE_STOP_DEG = 90;
export const DUEL_CIRCLE_MAX_MS = 600;
export const DUEL_CIRCLE_RADIUS_MIN = 26;
export const DUEL_CIRCLE_RADIUS_MAX = 260;

export type CirclePhase = 'idle' | 'progress' | 'stop' | 'complete' | 'cancel';

export interface CircleTracker {
  active: boolean;
  startedAt: number;
  lastAngle: number;
  /** 有符号累计转角（弧度）；|值| ≥ 300° 完成。 */
  total: number;
  stopped: boolean;
}

export function createCircleTracker(): CircleTracker {
  return { active: false, startedAt: 0, lastAngle: 0, total: 0, stopped: false };
}

export function resetCircleTracker(tracker: CircleTracker): void {
  tracker.active = false;
  tracker.startedAt = 0;
  tracker.lastAngle = 0;
  tracker.total = 0;
  tracker.stopped = false;
}

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const DEG = Math.PI / 180;

/**
 * 喂入一次光标位置（相对小猪中心的屏幕坐标 dx/dy 与当前时间 now）。
 * 调用方在鼠标按键按下或光标离开场地时调用 resetCircleTracker。
 */
export function feedCircleTracker(tracker: CircleTracker, dx: number, dy: number, now: number): CirclePhase {
  const radius = Math.hypot(dx, dy);
  const inBand = radius >= DUEL_CIRCLE_RADIUS_MIN && radius <= DUEL_CIRCLE_RADIUS_MAX;
  const angle = Math.atan2(dy, dx);

  if (!tracker.active) {
    if (!inBand) return 'idle';
    tracker.active = true;
    tracker.startedAt = now;
    tracker.lastAngle = angle;
    tracker.total = 0;
    tracker.stopped = false;
    return 'progress';
  }

  if (!inBand) {
    resetCircleTracker(tracker);
    return 'cancel';
  }
  if (now - tracker.startedAt > DUEL_CIRCLE_MAX_MS) {
    resetCircleTracker(tracker);
    return 'cancel';
  }

  const delta = normalizeAngleDelta(angle - tracker.lastAngle);
  // 单次跳动超过 70° 视为跳指针，取消本次手势。
  if (Math.abs(delta) > 70 * DEG) {
    resetCircleTracker(tracker);
    return 'cancel';
  }
  tracker.lastAngle = angle;
  // 净转角：来回抖动互相抵消，连续绕一圈才累计满 ±360°。
  tracker.total += delta;

  const absDeg = Math.abs(tracker.total) / DEG;
  if (absDeg >= DUEL_CIRCLE_MIN_DEG) {
    resetCircleTracker(tracker);
    return 'complete';
  }
  if (!tracker.stopped && absDeg >= DUEL_CIRCLE_STOP_DEG) {
    tracker.stopped = true;
    return 'stop';
  }
  return 'progress';
}
