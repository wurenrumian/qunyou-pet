import { FOOD_META, renderFoodSvg, type CrumbToken } from '../shared/foods';
import { FOOD_IDS, type FeedFoodChoice, type FoodId } from '../shared/types';
import type { DragFeedPayload } from './drag-feed';

const FEED_WALK_MS = 520;
const FEED_BITE_COUNT = 4;
const FEED_BITE_MS = 500;
const FEED_CHOMP_U = 0.42;
const FEED_RETURN_MS = 420;
const FEED_EAT_MS = FEED_BITE_COUNT * FEED_BITE_MS;
const FEED_TOTAL_MS = FEED_WALK_MS + FEED_EAT_MS + FEED_RETURN_MS;
const FEED_LEAN_X = 7;
const FEED_LEAN_Y = 5;
const FEED_LUNGE = 5;
const FEED_MOUTH_X = 44;
const FEED_MOUTH_Y = 148;
const CRUMB_GROUND_Y = 212;
const FACE_X = 0.82;
const FACE_Y = 0.57;

interface FeedPose {
  x: number;
  y: number;
  rot: number;
  sx: number;
  sy: number;
}

function feedPoseAt(t: number, dir: number, fx: number, fy: number): FeedPose {
  const eatStart = FEED_WALK_MS;
  const eatEnd = FEED_WALK_MS + FEED_EAT_MS;
  if (t < eatStart) {
    const p = t / eatStart;
    return {
      x: dir * FEED_LEAN_X * p,
      y: FEED_LEAN_Y * p + Math.abs(Math.sin(p * Math.PI * 3)) * 2.6 * (1 - p * 0.6),
      rot: Math.sin(p * Math.PI * 3) * 5.5 * dir,
      sx: 1 + Math.sin(p * Math.PI * 6) * 0.015,
      sy: 1 - Math.sin(p * Math.PI * 6) * 0.015,
    };
  }
  if (t < eatEnd) {
    const u = ((t - eatStart) % FEED_BITE_MS) / FEED_BITE_MS;
    const pulse =
      u < 0.25
        ? 1 - Math.pow(1 - u / 0.25, 3)
        : u < 0.72
          ? 1
          : 1 -
            (() => {
              const q = (u - 0.72) / 0.28;
              return q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
            })();
    let jitter = 0;
    if (u >= 0.25 && u <= 0.72) {
      const v = (u - 0.25) / 0.47;
      jitter = Math.sin(v * Math.PI * 2 * 4) * Math.sin(Math.PI * v);
    }
    return {
      x: dir * FEED_LEAN_X + fx * FEED_LUNGE * pulse + fx * jitter * 2,
      y: FEED_LEAN_Y + fy * FEED_LUNGE * pulse + fy * jitter * 2,
      rot: -dir * 3.2 * pulse + dir * jitter * 2.4,
      sx: 1 - 0.035 * pulse - 0.02 * Math.abs(jitter),
      sy: 1 + 0.028 * pulse + 0.015 * Math.abs(jitter),
    };
  }
  const p = Math.min(1, (t - eatEnd) / FEED_RETURN_MS);
  const e = 1 - Math.pow(1 - p, 3);
  const hop = Math.sin(Math.PI * p);
  return {
    x: dir * FEED_LEAN_X * (1 - e),
    y: FEED_LEAN_Y * (1 - e) - hop * 6,
    rot: -dir * 4 * hop,
    sx: 1 - 0.035 * hop,
    sy: 1 + 0.06 * hop,
  };
}

function buildFeedFrames(dir: number, fx: number, fy: number): Keyframe[] {
  const frames: Keyframe[] = [];
  const stepMs = 16;
  const count = Math.ceil(FEED_TOTAL_MS / stepMs);
  for (let i = 0; i <= count; i += 1) {
    const t = Math.min(FEED_TOTAL_MS, i * stepMs);
    const pose = feedPoseAt(t, dir, fx, fy);
    frames.push({
      offset: t / FEED_TOTAL_MS,
      transform: `translate(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px) rotate(${pose.rot.toFixed(2)}deg) scale(${pose.sx.toFixed(3)}, ${pose.sy.toFixed(3)})`,
    });
  }
  return frames;
}

function buildFeedShadowFrames(dir: number, fx: number, fy: number): Keyframe[] {
  const frames: Keyframe[] = [];
  const stepMs = 16;
  const count = Math.ceil(FEED_TOTAL_MS / stepMs);
  for (let i = 0; i <= count; i += 1) {
    const t = Math.min(FEED_TOTAL_MS, i * stepMs);
    const pose = feedPoseAt(t, dir, fx, fy);
    const air = Math.min(1, Math.max(0, -pose.y) / 6);
    const press = Math.min(1, Math.max(0, pose.y) / 10);
    frames.push({
      offset: t / FEED_TOTAL_MS,
      transform: `translate(${(pose.x * 0.85).toFixed(2)}px, 0px) scale(${(1 - 0.26 * air + 0.03 * press).toFixed(3)}, ${(1 - 0.06 * air).toFixed(3)})`,
      opacity: (1 - 0.4 * air).toFixed(3),
    });
  }
  return frames;
}

function buildFoodFrames(): Keyframe[] {
  const frames: Keyframe[] = [];
  const push = (tMs: number, transform: string, opacity: number): void => {
    const offset = Math.min(1, Math.max(0, tMs / FEED_TOTAL_MS));
    const last = frames[frames.length - 1];
    if (last && offset <= (last.offset as number)) return;
    frames.push({ offset, transform, opacity });
  };
  push(0, 'scale(0.25) translateY(8px) rotate(-14deg)', 0);
  push(140, 'scale(1.1) translateY(-2px) rotate(5deg)', 1);
  push(230, 'scale(1) translateY(0) rotate(0deg)', 1);
  for (let k = 0; k < FEED_BITE_COUNT; k += 1) {
    const chompAt = FEED_WALK_MS + (k + FEED_CHOMP_U) * FEED_BITE_MS;
    const before = 1 - k / FEED_BITE_COUNT;
    const after = 1 - (k + 1) / FEED_BITE_COUNT;
    const wobble = k % 2 === 0 ? 6 : -6;
    push(chompAt - 90, `scale(${(before * 1.05).toFixed(3)}) rotate(${wobble}deg)`, 1);
    push(chompAt, `scale(${Math.max(0.08, after * 0.94).toFixed(3)}) rotate(${-wobble}deg)`, 1);
    if (k === FEED_BITE_COUNT - 1) {
      push(chompAt + 70, 'scale(0.03) rotate(8deg)', 0);
    } else {
      push(chompAt + 90, `scale(${after.toFixed(3)}) rotate(0deg)`, 1);
    }
  }
  push(FEED_TOTAL_MS, 'scale(0.03) rotate(8deg)', 0);
  return frames;
}

function pickCrumbToken(tokens: readonly CrumbToken[]): CrumbToken {
  let total = 0;
  for (const tok of tokens) total += tok.weight;
  let r = Math.random() * total;
  for (const tok of tokens) {
    r -= tok.weight;
    if (r <= 0) return tok;
  }
  return tokens[tokens.length - 1];
}

export interface FeedingControllerOptions {
  swayEl: HTMLElement;
  shadowEl: HTMLElement;
  foodEl: HTMLElement;
  fxEl: HTMLElement;
  getMirrored(): boolean;
  primeAudio(): void;
  playBiteSound(): void;
  onComplete(dragKind?: 'text' | 'image'): void;
  onAbortVoice(): void;
  onStateChanged(): void;
  onFinishedScheduleWalk(): void;
  prepareForFeedCommand(): void;
}

export interface FeedingController {
  isFeeding(): boolean;
  start(food: FoodId, dragKind?: 'text' | 'image'): Promise<boolean>;
  cancel(completed?: boolean): void;
  handleCommand(food: FeedFoodChoice, dragKind?: 'text' | 'image'): void;
  startDragFeed(payload: DragFeedPayload): void;
}

function cancelAnimList(list: Animation[]): void {
  for (const animation of list) {
    try {
      animation.cancel();
    } catch {
      // Already finished or cancelled.
    }
  }
  list.length = 0;
}

function trackAnim(list: Animation[], animation: Animation): Animation {
  animation.finished.catch(() => {});
  list.push(animation);
  return animation;
}

/** Owns the feeding animation, crumbs, bite timers, and completion/cancellation lifecycle. */
export function createFeedingController(options: FeedingControllerOptions): FeedingController {
  let feeding = false;
  let feedToken = 0;
  let feedDragKind: 'text' | 'image' | undefined = undefined;
  let feedAnimations: Animation[] = [];
  let feedTimers: number[] = [];
  let feedCrumbs: HTMLElement[] = [];
  let feedDone: ((completed: boolean) => void) | null = null;

  function spawnCrumbs(dir: number, food: FoodId): void {
    const mirrored = options.getMirrored();
    const mouthX = mirrored ? 220 - FEED_MOUTH_X : FEED_MOUTH_X;
    const mouthY = FEED_MOUTH_Y;
    const spec = FOOD_META[food].crumbs;
    const isJuicy = food === 'watermelon' || food === 'apple';
    for (let i = 0; i < spec.perBite; i += 1) {
      const token = pickCrumbToken(spec.tokens);
      const crumb = document.createElement('span');
      const size = token.sizes[Math.floor(Math.random() * token.sizes.length)];
      crumb.className = `crumb ${token.shape} ${size}`;
      crumb.style.background = token.color;
      crumb.style.opacity = '0';
      const baseOpacity = token.opacity ?? 1;
      const x0 = mouthX + dir * 2 + (Math.random() - 0.5) * 9;
      const y0 = mouthY + 1 + (Math.random() - 0.5) * 7;
      crumb.style.left = `${x0.toFixed(1)}px`;
      crumb.style.top = `${y0.toFixed(1)}px`;
      options.fxEl.appendChild(crumb);
      feedCrumbs.push(crumb);

      const delay = i < 3 ? 0 : Math.round(((i - 2) / spec.perBite) * 86 + Math.random() * 18);
      const dribbleStart = spec.perBite - Math.max(3, Math.round(spec.perBite * 0.22));
      const dribble = i >= dribbleStart && Math.random() < 0.78;
      let vx0: number;
      let vy0: number;
      if (dribble) {
        vx0 = dir * (8 + Math.random() * 24) + (Math.random() - 0.5) * 14;
        vy0 = -(18 + Math.random() * 34);
      } else {
        const coneSpread = isJuicy ? 1.18 : 0.96;
        const baseAngle = Math.PI * 0.34;
        const angle = baseAngle + (Math.random() - 0.5) * coneSpread;
        const spdMin = Math.hypot(spec.speedMin, spec.vyMin * 0.85);
        const spdMax = Math.hypot(spec.speedMax, spec.vyMax * 0.95);
        const speed = spdMin + Math.random() * (spdMax - spdMin);
        vx0 = dir * Math.cos(angle) * speed + (Math.random() - 0.5) * spec.spreadX * 0.35;
        vy0 = -Math.sin(angle) * speed;
      }

      const dur = spec.durMin + Math.random() * (spec.durMax - spec.durMin);
      const spin0 = (Math.random() * 2 - 1) * spec.spinMax;
      const isDrop = token.shape === 'drop';
      const frames: Keyframe[] = [];
      const steps = 16;
      let simX = x0;
      let simY = y0;
      let vx = vx0;
      let vy = vy0;
      let angle = 0;
      let spin = spin0;
      let bounced = false;
      const dt = dur / 1000 / steps;
      for (let s = 0; s <= steps; s += 1) {
        const p = s / steps;
        let hitNow = false;
        if (s > 0) {
          simX += vx * dt;
          vy += spec.gravity * dt;
          simY += vy * dt;
          angle += spin * dt;
          if (simY >= CRUMB_GROUND_Y) {
            simY = CRUMB_GROUND_Y;
            if (!bounced && spec.bounce > 0.05 && Math.abs(vy) > 40) {
              vy = -Math.abs(vy) * spec.bounce;
              vx *= 0.68;
              spin *= 0.55;
              bounced = true;
              hitNow = true;
            } else {
              vy = 0;
              vx *= 0.5;
              spin *= 0.3;
            }
          }
          simX = Math.min(211, Math.max(3, simX));
        }

        let sx = 1;
        let sy = 1;
        let opacity = baseOpacity;
        if (p === 0) {
          sx = 0.28;
          sy = 0.28;
          opacity = 0;
        } else if (p < 0.1) {
          const k = p / 0.1;
          const pop = 0.28 + 0.9 * Math.sin(k * Math.PI * 0.5);
          sx = isDrop ? pop * 0.86 : pop;
          sy = isDrop ? pop * 1.18 : pop;
          opacity = baseOpacity * Math.min(1, k * 1.4);
        } else if (p < 0.22) {
          const k = (p - 0.1) / 0.12;
          const settle = 1.18 - 0.18 * k;
          sx = isDrop ? settle * (0.86 + 0.14 * k) : settle;
          sy = isDrop ? settle * (1.18 - 0.18 * k) : settle;
        } else if (hitNow) {
          sx = 1.24;
          sy = 0.72;
        }
        if (p > 0.64) {
          const fade = Math.max(0, 1 - (p - 0.64) / 0.36);
          opacity = baseOpacity * fade;
          const shrink = 0.42 + 0.58 * fade;
          sx *= shrink;
          sy *= shrink;
        }

        frames.push({
          offset: p,
          transform: `translate(${(simX - x0).toFixed(1)}px, ${(simY - y0).toFixed(1)}px) rotate(${angle.toFixed(0)}deg) scale(${sx.toFixed(2)}, ${sy.toFixed(2)})`,
          opacity,
        });
      }
      const anim = trackAnim(
        feedAnimations,
        crumb.animate(frames, { duration: dur, delay, easing: 'linear', fill: 'none' }),
      );
      anim.finished.then(
        () => {
          crumb.remove();
          const idx = feedCrumbs.indexOf(crumb);
          if (idx >= 0) feedCrumbs.splice(idx, 1);
        },
        () => {
          // Cancelled with the feed; cancel() removes the element.
        },
      );
    }
  }

  function cancel(completed = false): void {
    feedToken += 1;
    for (const timer of feedTimers) window.clearTimeout(timer);
    feedTimers = [];
    cancelAnimList(feedAnimations);
    for (const crumb of feedCrumbs) crumb.remove();
    feedCrumbs = [];
    options.foodEl.hidden = true;
    options.foodEl.classList.remove('left', 'right');
    options.foodEl.innerHTML = '';
    const completedDragKind = feedDragKind;
    feedDragKind = undefined;
    const wasFeeding = feeding;
    feeding = false;
    if (completed) {
      options.onComplete(completedDragKind);
    } else if (wasFeeding) {
      options.onAbortVoice();
    }
    options.onStateChanged();
    const done = feedDone;
    feedDone = null;
    done?.(completed);
  }

  function start(food: FoodId, dragKind?: 'text' | 'image'): Promise<boolean> {
    cancel();
    options.primeAudio();
    feeding = true;
    feedDragKind = dragKind;
    options.onStateChanged();
    const token = feedToken;
    const mirrored = options.getMirrored();
    const dir = mirrored ? 1 : -1;
    const fx = FACE_X * dir;
    const fy = FACE_Y;
    const meta = FOOD_META[food];
    options.foodEl.innerHTML = renderFoodSvg(food, 'desk');
    options.foodEl.style.width = `${meta.deskWidth}px`;
    options.foodEl.style.height = `${meta.deskHeight}px`;
    const leftUnmirrored = meta.deskRightAnchor - meta.deskWidth;
    options.foodEl.style.left = `${mirrored ? 220 - leftUnmirrored - meta.deskWidth : leftUnmirrored}px`;
    options.foodEl.style.top = `${meta.deskBottomAnchor - meta.deskHeight}px`;
    options.foodEl.classList.add(mirrored ? 'right' : 'left');
    options.foodEl.hidden = false;
    trackAnim(
      feedAnimations,
      options.swayEl.animate(buildFeedFrames(dir, fx, fy), {
        duration: FEED_TOTAL_MS,
        easing: 'linear',
        fill: 'none',
      }),
    );
    const shadowAnim = options.shadowEl.animate(buildFeedShadowFrames(dir, fx, fy), {
      duration: FEED_TOTAL_MS,
      easing: 'linear',
      fill: 'none',
    });
    shadowAnim.id = 'shadow-feed';
    trackAnim(feedAnimations, shadowAnim);
    trackAnim(
      feedAnimations,
      options.foodEl.animate(buildFoodFrames(), {
        duration: FEED_TOTAL_MS,
        easing: 'linear',
        fill: 'forwards',
      }),
    );
    for (let k = 0; k < FEED_BITE_COUNT; k += 1) {
      const chompAt = FEED_WALK_MS + (k + FEED_CHOMP_U) * FEED_BITE_MS;
      feedTimers.push(
        window.setTimeout(() => {
          if (token !== feedToken || !feeding) return;
          spawnCrumbs(dir, food);
          options.playBiteSound();
        }, chompAt),
      );
    }
    feedTimers.push(
      window.setTimeout(() => {
        if (token !== feedToken) return;
        cancel(true);
        options.onFinishedScheduleWalk();
      }, FEED_TOTAL_MS + 20),
    );
    const { promise, resolve } = Promise.withResolvers<boolean>();
    feedDone = resolve;
    return promise;
  }

  function handleCommand(food: FeedFoodChoice, dragKind?: 'text' | 'image'): void {
    const resolved: FoodId =
      food === 'random' ? FOOD_IDS[Math.floor(Math.random() * FOOD_IDS.length)] : food;
    if (!(FOOD_IDS as readonly string[]).includes(resolved)) return;
    options.prepareForFeedCommand();
    void start(resolved, dragKind);
    options.onFinishedScheduleWalk();
  }

  function startDragFeed(payload: DragFeedPayload): void {
    let hash = payload.kind === 'image' ? 2166136261 : 5381;
    const source = payload.kind === 'image' ? payload.dataUrl : payload.text;
    for (let i = 0; i < source.length; i += 1) {
      hash ^= source.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const food = FOOD_IDS[(hash >>> 0) % FOOD_IDS.length];
    handleCommand(food, payload.kind);
  }

  return {
    isFeeding: () => feeding,
    start,
    cancel,
    handleCommand,
    startDragFeed,
  };
}
