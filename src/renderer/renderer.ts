import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  FOOD_IDS,
  type ActionRounds,
  type ChargeBurstMode,
  type FoodId,
  type HitEllipse,
  type PetAction,
  type PetApi,
  type ResolvedChargeBurstMode,
  type WalkResult,
} from '../shared/types';
import { FOOD_META, renderFoodSvg, type CrumbToken } from '../shared/foods';

declare global {
  interface Window {
    pet: PetApi;
  }
}

const api = window.pet;

/** Clickable body ellipse in window CSS pixels; reported to main for click-through hit testing. */
const HIT: HitEllipse = { cx: 110, cy: 108, rx: 86, ry: 72 };

const DRAG_THRESHOLD_PX = 5;
const DOUBLE_CLICK_MS = 340;
const BLINK_MS = 130;
const DANCE_DURATION_MS = 6500;
const SPIN_CYCLE_MS = 780;
const FLING_SPEED_PX_PER_S = 1500;
const IDLE_WALK_MIN_MS = 9000;
const IDLE_WALK_JITTER_MS = 7000;
const IDLE_ROLL_MIN_MS = 32000;
const IDLE_ROLL_JITTER_MS = 22000;

/* Long-press charge burst */
const CHARGE_HOLD_MS = 260; // hold before charging starts
const CHARGE_DURATION_MS = 1450; // full charge time while held
const CHARGE_STEPS = 110; // keyframes in the escalating tremble track
const BURST_RECOIL_MS = 430;
const RANDOM_BURST_MODES: readonly ResolvedChargeBurstMode[] = ['all', 'forward', 'fountain'];

/* Sweet-potato feeding */
const FEED_WALK_MS = 520; // waddle over to the food
const FEED_BITE_COUNT = 4;
const FEED_BITE_MS = 500; // lunge + nibble + recover per bite
const FEED_CHOMP_U = 0.42; // bite-phase fraction where the food loses a chunk
const FEED_RETURN_MS = 420; // hop back to the idle spot
const FEED_EAT_MS = FEED_BITE_COUNT * FEED_BITE_MS;
const FEED_TOTAL_MS = FEED_WALK_MS + FEED_EAT_MS + FEED_RETURN_MS; // 2940ms
const FEED_LEAN_X = 7; // sway px toward the food
const FEED_LEAN_Y = 5;
const FEED_LUNGE = 5; // extra sway px along the facing axis per bite
const FEED_MOUTH_X = 44; // window x of the mouth/food contact when unmirrored
const FEED_MOUTH_Y = 148;
const CRUMB_GROUND_Y = 212;

type TransientAction = Exclude<PetAction, 'dance'>;
type OverlayAction = Exclude<TransientAction, 'bounce' | 'spin' | 'spinReverse' | 'shake' | 'tremble'>;

const ACTION_MS: Record<TransientAction, number> = {
  bounce: 640,
  shake: 900,
  tremble: 1100,
  roll: 3300,
  spin: 800,
  spinReverse: 800,
  dance2: 2600, // 13 x 200ms rainbow loops
  hang: 2380, // 1 swing cycle (2466ms), stop in its final frame before the loop wraps
  revive: 1080, // ends standing pink before its 1199ms cycle wraps; matches idle
  fall: 700, // ends lying gray; chains into the persistent dead pose before the 799ms wrap
  wiggle: 1250, // 2 sway cycles (2 x 666ms), stop before wrap
  side: 510, // lies wriggling, rises upright near the end of its 599ms cycle
  duo: 1450, // ~3 interaction cycles (3 x 532ms)
  turn: 960, // 2 stretch cycles (2 x 532ms), ends upright
  dead: 0, // persistent resting pose until another action / click / wake
};

const assetUrl = (file: string): string => new URL(`../../assets/${file}`, window.location.href).href;

// A repeated finite-loop animated WebP can stay stuck on its cached final frame
// when a fresh <img> reuses the same file URL. A per-run query starts a new resource
// (and fresh animation) without changing the asset on disk.
const freshOverlaySrc = (src: string, token: string | number): string =>
  `${src}${src.includes('?') ? '&' : '?'}play=${token}`;

const ROLL_SRC = assetUrl('roll-pig.gif');
const OVERLAY_SRC: Record<OverlayAction, string> = {
  roll: ROLL_SRC,
  dance2: assetUrl('dance-pig.webp'),
  hang: assetUrl('hang-pig.webp'),
  revive: assetUrl('revive-pig.webp'),
  fall: assetUrl('fall-pig.webp'),
  wiggle: assetUrl('wiggle-pig.webp'),
  side: assetUrl('side-pig.webp'),
  duo: assetUrl('duo-pig.webp'),
  turn: assetUrl('turn-pig.webp'),
  dead: assetUrl('dead-pig.webp'),
};
const WIDE_ACTIONS: Record<OverlayAction, boolean> = {
  roll: false,
  dance2: true,
  hang: true,
  revive: true,
  fall: true,
  wiggle: true,
  side: true,
  duo: true,
  turn: true,
  dead: true,
};

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as T;
}

const petEl = byId<HTMLDivElement>('pet');
const swayEl = byId<HTMLDivElement>('sway');
const breatheEl = byId<HTMLDivElement>('breathe');
const burstEl = byId<HTMLDivElement>('charge-burst');
const fxEl = byId<HTMLDivElement>('fx');
const foodEl = byId<HTMLDivElement>('food');

let sleeping = false;
let dancing = false;
let walking = false;
let transient: TransientAction | null = null;
let transientTimer: number | null = null;
let autoWalk = true;
let mirrored = false;
let actionRounds: ActionRounds = {};
let shakeAnimations: Animation[] = [];
let chargeBurstMode: ChargeBurstMode = 'random';

let charging = false;
let burstFired = false;
let suppressClick = false;
let chargeHoldTimer: number | null = null;
let chargeRaf: number | null = null;
let chargeBurstTimer: number | null = null;
let chargeStartedAt = 0;
let chargeAnimations: Animation[] = [];
let burstAnimations: Animation[] = [];

let feeding = false;
let feedToken = 0;
let feedAnimations: Animation[] = [];
let feedTimers: number[] = [];
let feedCrumbs: HTMLElement[] = [];

function roundsFor(action: string): number {
  const raw = (actionRounds as Record<string, number | undefined>)[action] ?? 1;
  if (!Number.isFinite(raw)) return 1;
  return Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, Math.round(raw)));
}

function actionDuration(name: TransientAction): number {
  if (name === 'dead') return 0;
  return ACTION_MS[name] * roundsFor(name);
}

let activePointerId: number | null = null;
let dragStarted = false;
let pointerDownAt = { x: 0, y: 0 };
let dragSamples: { t: number; x: number; y: number }[] = [];

let idleTimer: number | null = null;
let idleRollTimer: number | null = null;
let danceStopTimer: number | null = null;

let lastClickAt = 0;
let pairStartedDancing = false;

let overlayEl: HTMLImageElement | null = null;
let actionToken = 0;

function isInsideHit(clientX: number, clientY: number): boolean {
  const dx = clientX - HIT.cx;
  const dy = clientY - HIT.cy;
  return (dx * dx) / (HIT.rx * HIT.rx) + (dy * dy) / (HIT.ry * HIT.ry) <= 1;
}

/* ---------- Random blink ---------- */

function scheduleBlink(): void {
  window.setTimeout(() => {
    if (!sleeping && transient === null && !walking && !charging && !feeding) {
      petEl.classList.add('blinking');
      window.setTimeout(() => petEl.classList.remove('blinking'), BLINK_MS);
    }
    scheduleBlink();
  }, 2400 + Math.random() * 3600);
}

/* ---------- Idle walk ---------- */

function scheduleIdleWalk(delay?: number): void {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  if (!autoWalk) {
    idleTimer = null;
    return;
  }
  idleTimer = window.setTimeout(() => {
    idleTimer = null;
    void attemptIdleWalk();
  }, delay ?? IDLE_WALK_MIN_MS + Math.random() * IDLE_WALK_JITTER_MS);
}

function applyAutoWalk(next: boolean): void {
  if (autoWalk === next) return;
  autoWalk = next;
  if (!autoWalk) {
    if (idleTimer !== null) {
      window.clearTimeout(idleTimer);
      idleTimer = null;
    }
    interruptWalk();
  } else {
    scheduleIdleWalk();
  }
}

async function attemptIdleWalk(): Promise<void> {
  const canWalk =
    autoWalk &&
    !sleeping &&
    !dancing &&
    transient === null &&
    !dragStarted &&
    activePointerId === null &&
    !walking &&
    !charging &&
    !feeding;
  if (!canWalk) {
    scheduleIdleWalk();
    return;
  }
  let result: WalkResult;
  try {
    result = await api.requestWalk();
  } catch {
    result = { walked: false };
  }
  if (result.walked && result.direction) {
    // A hold/drag/sleep/feed may have started while requestWalk was in flight; never walk into it.
    if (charging || feeding || sleeping || dragStarted || activePointerId !== null) {
      api.cancelWalk();
      scheduleIdleWalk();
      return;
    }
    walking = true;
    petEl.classList.add('walking', result.direction === 'left' ? 'walk-left' : 'walk-right');
    return; // main sends walk-end when the walk finishes
  }
  scheduleIdleWalk();
}

function stopWalking(): void {
  if (!walking) return;
  walking = false;
  petEl.classList.remove('walking', 'walk-left', 'walk-right');
}

function interruptWalk(): void {
  if (!walking) return;
  stopWalking();
  api.cancelWalk();
}

/* ---------- 蹦迪 ---------- */

function applyDancing(next: boolean): void {
  dancing = next;
  petEl.classList.toggle('dancing', next);
  api.setDancing(next);
  if (next) {
    if (danceStopTimer !== null) window.clearTimeout(danceStopTimer);
    danceStopTimer = window.setTimeout(() => {
      danceStopTimer = null;
      if (dancing) applyDancing(false);
    }, DANCE_DURATION_MS * roundsFor('dance'));
  } else if (danceStopTimer !== null) {
    window.clearTimeout(danceStopTimer);
    danceStopTimer = null;
  }
}

function toggleDance(): void {
  if (dancing) {
    applyDancing(false);
  } else {
    interruptWalk();
    clearTransient();
    applyDancing(true);
  }
  scheduleIdleWalk();
}

/* ---------- Transient actions: bounce / shake / tremble / roll / spin / GIF clips ---------- */

// Idle pig faces down-left (snout below body centre); the mirrored pig faces down-right.
// Keep this vector in sync with the arrow overlay used for the facing-direction jitter.
const FACE_X = 0.82;
const FACE_Y = 0.57;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cancelAnimations(list: Animation[]): void {
  for (const animation of list) {
    try {
      animation.cancel();
    } catch {
      // Animation already finished or cancelled.
    }
  }
  list.length = 0;
}

// Cancelling a WAAPI animation rejects `finished`; swallow it so cancellation is not an unhandled rejection.
function trackAnimation(list: Animation[], animation: Animation): Animation {
  animation.finished.catch(() => {});
  list.push(animation);
  return animation;
}

function stopShake(): void {
  cancelAnimations(shakeAnimations);
  cancelAnimations(chargeAnimations);
}

function startShake(kind: 'shake' | 'tremble', rounds: number): void {
  stopShake();
  const direction = mirrored ? 1 : -1;
  const base = ACTION_MS[kind];
  const frames: Keyframe[] = [];

  if (kind === 'shake') {
    // Rapid back-and-forth along the facing axis, with a tiny lateral shiver.
    const steps = 20;
    const fx = FACE_X * direction;
    const fy = FACE_Y;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const envelope = Math.sin(Math.PI * t);
      const wave = Math.sin(t * Math.PI * 2 * 6) * envelope;
      const lateral = Math.sin(t * Math.PI * 2 * 9 + 0.7) * envelope;
      const x = wave * fx * 5.4 + lateral * -fy * 1.1;
      const y = wave * fy * 5.4 + lateral * fx * 1.1;
      const rotate = wave * 1.7 * direction;
      frames.push({
        offset: t,
        transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rotate.toFixed(2)}deg)`,
      });
    }
  } else {
    // Charging tremble: irregular 2D jitter whose envelope climbs toward the peak,
    // braces slightly opposite the facing direction, then snaps back to rest.
    const steps = 32;
    const random = seededRandom(0x51f15e ^ (rounds * 2654435761));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const envelope =
        i === 0 || i === steps
          ? 0
          : t < 0.8
            ? Math.pow(t / 0.8, 1.35)
            : (1 - t) / 0.2;
      const jitterX = (random() * 2 - 1) * 6 * envelope;
      const jitterY = (random() * 2 - 1) * 4.6 * envelope;
      const brace = -envelope * 2.4 * direction;
      const rotate = (random() * 2 - 1) * 3.4 * envelope * direction;
      const scaleX = 1 - 0.015 * envelope;
      const scaleY = 1 + 0.012 * envelope;
      frames.push({
        offset: t,
        transform: `translate(${(jitterX + brace).toFixed(2)}px, ${(jitterY + envelope * 0.8).toFixed(2)}px) rotate(${rotate.toFixed(2)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
      });
    }
  }

  trackAnimation(
    shakeAnimations,
    swayEl.animate(frames, { duration: base, iterations: rounds, easing: 'linear', fill: 'none' }),
  );
}

/* ---------- Long-press charge + burst ---------- */

// Escalating tremble: a single generated track whose jitter amplitude, rotation and
// frequency all climb with t (envelope t^1.55, frequency 8.5Hz -> 32.5Hz). Early frames
// stay near 1px / 1deg; late frames reach ~9px / ~5deg, so the escalation is measurable.
function buildChargeFrames(direction: number): Keyframe[] {
  const frames: Keyframe[] = [];
  const random = seededRandom(0xc4a26e);
  const dt = 1 / CHARGE_STEPS;
  const dtSec = (dt * CHARGE_DURATION_MS) / 1000;
  let phase = 0;
  let phaseY = 1.3;
  let phaseR = 2.1;
  for (let i = 0; i <= CHARGE_STEPS; i += 1) {
    const t = i / CHARGE_STEPS;
    const e = Math.pow(t, 1.55);
    const amp = 1.1 + 8.4 * e;
    const freq = 8.5 + 24 * Math.pow(t, 1.35);
    const rotAmp = 0.9 + 4.2 * e;
    const noiseX = (random() * 2 - 1) * 0.5;
    const noiseY = (random() * 2 - 1) * 0.5;
    const noiseR = (random() * 2 - 1) * 0.45;
    if (i === 0) {
      frames.push({ offset: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' });
    } else {
      const jx = (Math.sin(phase) + noiseX) * amp * 0.62;
      const jy = (Math.sin(phaseY) + noiseY) * amp * 0.5;
      const brace = -direction * (1.2 + 3.4 * e);
      const rot = (Math.sin(phaseR) * 0.65 + noiseR) * rotAmp * direction;
      const sx = 1 - 0.07 * e;
      const sy = 1 + 0.04 * e;
      frames.push({
        offset: t,
        transform: `translate(${(jx + brace).toFixed(2)}px, ${(jy + e * 1.2).toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
      });
    }
    phase += 2 * Math.PI * freq * dtSec;
    phaseY += 2 * Math.PI * freq * 1.37 * dtSec;
    phaseR += 2 * Math.PI * freq * 0.71 * dtSec;
  }
  return frames;
}

function cancelBurstRecoil(): void {
  cancelAnimations(burstAnimations);
  petEl.classList.remove('bursting');
}

function cancelCharge(): void {
  if (chargeHoldTimer !== null) {
    window.clearTimeout(chargeHoldTimer);
    chargeHoldTimer = null;
  }
  if (chargeRaf !== null) {
    window.cancelAnimationFrame(chargeRaf);
    chargeRaf = null;
  }
  if (chargeBurstTimer !== null) {
    window.clearTimeout(chargeBurstTimer);
    chargeBurstTimer = null;
  }
  cancelAnimations(chargeAnimations);
  charging = false;
  burstFired = false;
  petEl.classList.remove('charging', 'charge-1', 'charge-2', 'charge-3');
  petEl.style.removeProperty('--charge');
}

function playBurstRecoil(direction: number): void {
  cancelBurstRecoil();
  petEl.classList.add('bursting');
  const recoil = swayEl.animate(
    [
      { offset: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
      { offset: 0.18, transform: `translate(${(-direction * 3).toFixed(1)}px, 5px) rotate(${(-direction * 3).toFixed(1)}deg) scale(1.1, 0.84)` },
      { offset: 0.45, transform: `translate(${(direction * 2).toFixed(1)}px, -9px) rotate(${(direction * 3).toFixed(1)}deg) scale(0.92, 1.1)` },
      { offset: 0.72, transform: `translate(0px, 2px) rotate(${(-direction * 1.2).toFixed(1)}deg) scale(1.03, 0.97)` },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
    ],
    { duration: BURST_RECOIL_MS, easing: 'linear', fill: 'none' },
  );
  const ring = burstEl.animate(
    [
      { offset: 0, transform: 'scale(0.55)', opacity: 0.95 },
      { offset: 0.55, transform: 'scale(1.05)', opacity: 0.5 },
      { offset: 1, transform: 'scale(1.28)', opacity: 0 },
    ],
    { duration: BURST_RECOIL_MS, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'none' },
  );
  trackAnimation(burstAnimations, recoil);
  trackAnimation(burstAnimations, ring);
  recoil.finished.then(
    () => {
      if (burstAnimations.includes(recoil)) cancelBurstRecoil();
    },
    () => {
      // Cancelled by a newer interaction or another burst.
    },
  );
}

function fireBurst(): void {
  if (!charging || burstFired) return;
  burstFired = true;
  if (chargeRaf !== null) {
    window.cancelAnimationFrame(chargeRaf);
    chargeRaf = null;
  }
  if (chargeBurstTimer !== null) {
    window.clearTimeout(chargeBurstTimer);
    chargeBurstTimer = null;
  }
  cancelAnimations(chargeAnimations);
  petEl.classList.remove('charging', 'charge-1', 'charge-2', 'charge-3');
  petEl.style.removeProperty('--charge');
  const direction = mirrored ? 1 : -1;
  const mode: ResolvedChargeBurstMode =
    chargeBurstMode === 'random'
      ? RANDOM_BURST_MODES[Math.floor(Math.random() * RANDOM_BURST_MODES.length)]
      : chargeBurstMode;
  api.chargeBurst({ mode, facing: mirrored ? 'right' : 'left' });
  playBurstRecoil(direction);
}

function beginCharge(): void {
  chargeHoldTimer = null;
  if (activePointerId === null || dragStarted || charging) return;
  if (sleeping) {
    api.wake();
    return;
  }
  clearTransient(); // interrupts transient, feed, burst recoil and any stale charge
  if (dancing) applyDancing(false);
  interruptWalk();
  lastClickAt = 0;
  pairStartedDancing = false;
  suppressClick = true;
  charging = true;
  burstFired = false;
  chargeStartedAt = performance.now();
  petEl.classList.add('charging');
  petEl.style.setProperty('--charge', '0');
  const direction = mirrored ? 1 : -1;
  trackAnimation(
    chargeAnimations,
    swayEl.animate(buildChargeFrames(direction), {
      duration: CHARGE_DURATION_MS,
      easing: 'linear',
      fill: 'none',
    }),
  );
  const tick = (): void => {
    chargeRaf = null;
    if (!charging || burstFired) return;
    const elapsed = performance.now() - chargeStartedAt;
    const p = Math.min(1, elapsed / CHARGE_DURATION_MS);
    petEl.style.setProperty('--charge', p.toFixed(3));
    petEl.classList.toggle('charge-1', p >= 0.33);
    petEl.classList.toggle('charge-2', p >= 0.66);
    petEl.classList.toggle('charge-3', p >= 0.9);
    if (p >= 1) {
      fireBurst();
      return;
    }
    chargeRaf = window.requestAnimationFrame(tick);
  };
  chargeRaf = window.requestAnimationFrame(tick);
  // Authoritative full-charge trigger in case rAF is throttled.
  chargeBurstTimer = window.setTimeout(() => {
    chargeBurstTimer = null;
    fireBurst();
  }, CHARGE_DURATION_MS + 16);
}

/* ---------- Sweet-potato feeding ---------- */

// One continuous sway track: waddle to the food (0..520ms), 4 directional bites
// (520..2520ms, nibble jitter along the facing axis like `shake`), hop back (2520..2940ms).
function buildFeedFrames(dir: number, fx: number, fy: number): Keyframe[] {
  const frames: Keyframe[] = [];
  const stepMs = 16;
  const count = Math.ceil(FEED_TOTAL_MS / stepMs);
  const eatStart = FEED_WALK_MS;
  const eatEnd = FEED_WALK_MS + FEED_EAT_MS;
  for (let i = 0; i <= count; i += 1) {
    const t = Math.min(FEED_TOTAL_MS, i * stepMs);
    const offset = t / FEED_TOTAL_MS;
    let x = 0;
    let y = 0;
    let rot = 0;
    let sx = 1;
    let sy = 1;
    if (t < eatStart) {
      const p = t / eatStart;
      x = dir * FEED_LEAN_X * p;
      y = FEED_LEAN_Y * p + Math.abs(Math.sin(p * Math.PI * 3)) * 2.6 * (1 - p * 0.6);
      rot = Math.sin(p * Math.PI * 3) * 5.5 * dir;
      sx = 1 + Math.sin(p * Math.PI * 6) * 0.015;
      sy = 1 - Math.sin(p * Math.PI * 6) * 0.015;
    } else if (t < eatEnd) {
      const u = ((t - eatStart) % FEED_BITE_MS) / FEED_BITE_MS;
      const pulse =
        u < 0.25
          ? 1 - Math.pow(1 - u / 0.25, 3)
          : u < 0.72
            ? 1
            : 1 - (() => {
                const q = (u - 0.72) / 0.28;
                return q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
              })();
      let jitter = 0;
      if (u >= 0.25 && u <= 0.72) {
        const v = (u - 0.25) / 0.47;
        jitter = Math.sin(v * Math.PI * 2 * 4) * Math.sin(Math.PI * v);
      }
      x = dir * FEED_LEAN_X + fx * FEED_LUNGE * pulse + fx * jitter * 2;
      y = FEED_LEAN_Y + fy * FEED_LUNGE * pulse + fy * jitter * 2;
      rot = -dir * 3.2 * pulse + dir * jitter * 2.4;
      sx = 1 - 0.035 * pulse - 0.02 * Math.abs(jitter);
      sy = 1 + 0.028 * pulse + 0.015 * Math.abs(jitter);
    } else {
      const p = Math.min(1, (t - eatEnd) / FEED_RETURN_MS);
      const e = 1 - Math.pow(1 - p, 3);
      const hop = Math.sin(Math.PI * p);
      x = dir * FEED_LEAN_X * (1 - e);
      y = FEED_LEAN_Y * (1 - e) - hop * 6;
      rot = -dir * 4 * hop;
      sx = 1 - 0.035 * hop;
      sy = 1 + 0.06 * hop;
    }
    frames.push({
      offset,
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
    });
  }
  return frames;
}

// Food pop-in, then one visible shrink step per chomp, vanishing on the last bite.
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

function spawnCrumbs(dir: number, food: FoodId): void {
  const mouthX = mirrored ? 220 - FEED_MOUTH_X : FEED_MOUTH_X;
  const mouthY = FEED_MOUTH_Y;
  const spec = FOOD_META[food].crumbs;
  // Slightly tighter emission cone for soft foods, wider crisp fan for juicy/crunchy foods.
  const isJuicy = food === 'watermelon' || food === 'apple';
  for (let i = 0; i < spec.perBite; i += 1) {
    const token = pickCrumbToken(spec.tokens);
    const crumb = document.createElement('span');
    const size = token.sizes[Math.floor(Math.random() * token.sizes.length)];
    crumb.className = `crumb ${token.shape} ${size}`;
    crumb.style.background = token.color;
    crumb.style.opacity = '0'; // stay invisible during stagger delay
    const baseOpacity = token.opacity ?? 1;
    // Tight cluster right at the bite contact point so crumbs visibly burst out of the food.
    const x0 = mouthX + dir * 2 + (Math.random() - 0.5) * 9;
    const y0 = mouthY + 1 + (Math.random() - 0.5) * 7;
    crumb.style.left = `${x0.toFixed(1)}px`;
    crumb.style.top = `${y0.toFixed(1)}px`;
    fxEl.appendChild(crumb);
    feedCrumbs.push(crumb);

    // Core crumbs pop instantly (0ms), follow-up specks stagger naturally over ~90ms for a rich crunch shower.
    const delay = i < 3 ? 0 : Math.round(((i - 2) / spec.perBite) * 86 + Math.random() * 18);

    // Polar directional burst: ~78% spray outward/upward away from the snout, ~22% short dribble.
    const dribbleStart = spec.perBite - Math.max(3, Math.round(spec.perBite * 0.22));
    const dribble = i >= dribbleStart && Math.random() < 0.78;
    let vx0: number;
    let vy0: number;
    if (dribble) {
      vx0 = dir * (8 + Math.random() * 24) + (Math.random() - 0.5) * 14;
      vy0 = -(18 + Math.random() * 34);
    } else {
      const coneSpread = isJuicy ? 1.18 : 0.96; // radians around upward-outward axis
      const baseAngle = Math.PI * 0.34; // ~61° up from horizontal outward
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

      // Scale life-cycle: juicy pop-in -> stretch (for droplets) -> bounce squash -> shrink fade-out.
      let sx = 1;
      let sy = 1;
      let opacity = baseOpacity;
      if (p === 0) {
        sx = 0.28;
        sy = 0.28;
        opacity = 0;
      } else if (p < 0.1) {
        const k = p / 0.1;
        const pop = 0.28 + 0.9 * Math.sin(k * Math.PI * 0.5); // peak ~1.18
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
    const anim = trackAnimation(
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
        // Cancelled with the feed; cancelFeed removes the element.
      },
    );
  }
}

function cancelFeed(): void {
  feedToken += 1;
  for (const timer of feedTimers) window.clearTimeout(timer);
  feedTimers = [];
  cancelAnimations(feedAnimations);
  for (const crumb of feedCrumbs) crumb.remove();
  feedCrumbs = [];
  foodEl.hidden = true;
  foodEl.classList.remove('left', 'right');
  feeding = false;
}

function startFeed(food: FoodId): void {
  cancelFeed();
  feeding = true;
  const token = feedToken;
  const dir = mirrored ? 1 : -1;
  const fx = FACE_X * dir;
  const fy = FACE_Y;
  const meta = FOOD_META[food];
  foodEl.innerHTML = renderFoodSvg(food, 'desk');
  foodEl.style.width = `${meta.deskWidth}px`;
  foodEl.style.height = `${meta.deskHeight}px`;
  const leftUnmirrored = meta.deskRightAnchor - meta.deskWidth;
  foodEl.style.left = `${mirrored ? 220 - leftUnmirrored - meta.deskWidth : leftUnmirrored}px`;
  foodEl.style.top = `${meta.deskBottomAnchor - meta.deskHeight}px`;
  foodEl.classList.add(mirrored ? 'right' : 'left');
  foodEl.hidden = false;
  trackAnimation(
    feedAnimations,
    swayEl.animate(buildFeedFrames(dir, fx, fy), { duration: FEED_TOTAL_MS, easing: 'linear', fill: 'none' }),
  );
  trackAnimation(
    feedAnimations,
    foodEl.animate(buildFoodFrames(), { duration: FEED_TOTAL_MS, easing: 'linear', fill: 'none' }),
  );
  for (let k = 0; k < FEED_BITE_COUNT; k += 1) {
    const chompAt = FEED_WALK_MS + (k + FEED_CHOMP_U) * FEED_BITE_MS;
    feedTimers.push(
      window.setTimeout(() => {
        if (token !== feedToken || !feeding) return;
        spawnCrumbs(dir, food);
      }, chompAt),
    );
  }
  feedTimers.push(
    window.setTimeout(() => {
      if (token !== feedToken) return;
      cancelFeed();
      scheduleIdleWalk();
    }, FEED_TOTAL_MS + 20),
  );
}

function handleFeedCommand(food: FoodId): void {
  if (!(FOOD_IDS as readonly string[]).includes(food)) return;
  if (sleeping) {
    api.wake();
    applySleeping(false);
  }
  clearTransient(); // cancels charge, transient, burst recoil and any in-progress feed
  if (dancing) applyDancing(false);
  interruptWalk();
  startFeed(food);
  scheduleIdleWalk();
}

function removeOverlay(): void {
  overlayEl?.remove();
  overlayEl = null;
  for (const cls of [...petEl.classList]) {
    if (cls.startsWith('action-')) petEl.classList.remove(cls);
  }
}

/** Swap the looping lying-gray pose in as the persistent dead state (fall chains here). */
function beginDead(): void {
  clearTransientTimer();
  actionToken += 1;
  const token = actionToken;
  transient = 'dead';
  const img = new Image();
  img.className = 'sprite overlay wide-overlay';
  img.alt = '';
  img.draggable = false;
  img.src = freshOverlaySrc(OVERLAY_SRC.dead, token);
  const reveal = (): void => {
    if (token !== actionToken || transient !== 'dead') return;
    const previous = overlayEl;
    overlayEl = img;
    breatheEl.appendChild(img);
    petEl.classList.remove('action-fall');
    petEl.classList.add('action-dead');
    previous?.remove();
  };
  void img.decode().then(reveal, reveal);
}

function clearTransientTimer(): void {
  if (transientTimer !== null) {
    window.clearTimeout(transientTimer);
    transientTimer = null;
  }
}

function clearTransient(): void {
  actionToken += 1; // invalidates an overlay frame still decoding
  clearTransientTimer();
  stopShake();
  cancelCharge();
  cancelBurstRecoil();
  cancelFeed();
  if (transient === null) return;
  transient = null;
  swayEl.classList.remove('boing', 'spin', 'spin-reverse');
  swayEl.style.removeProperty('animation-duration');
  removeOverlay();
}

function runTransient(name: TransientAction): void {
  clearTransient();
  if (dancing) applyDancing(false);
  interruptWalk();
  transient = name;

  if (name === 'bounce' || name === 'spin' || name === 'spinReverse') {
    swayEl.classList.remove('boing', 'spin', 'spin-reverse');
    swayEl.style.removeProperty('animation-duration');
    if (name === 'spin' || name === 'spinReverse') {
      swayEl.style.animationDuration = `${(SPIN_CYCLE_MS * roundsFor(name)) / 1000}s`;
    }
    void swayEl.offsetWidth; // restart the CSS animation on repeated triggers
    swayEl.classList.add(name === 'bounce' ? 'boing' : name === 'spin' ? 'spin' : 'spin-reverse');
  } else if (name === 'shake' || name === 'tremble') {
    startShake(name, roundsFor(name));
  } else {
    // Decode a fresh copy of the cached animation first, then swap it in over the SVG.
    // Hiding the SVG before the first frame is ready shows a blank frame (the "flash");
    // a fresh element also restarts the clip from frame 0.
    actionToken += 1;
    const token = actionToken;
    const img = new Image();
    img.className = `sprite overlay ${WIDE_ACTIONS[name] ? 'wide-overlay' : 'roll-overlay'}`;
    img.alt = '';
    img.draggable = false;
    img.src = freshOverlaySrc(OVERLAY_SRC[name], token);
    const reveal = (): void => {
      if (token !== actionToken || transient !== name) return;
      overlayEl?.remove();
      overlayEl = img;
      breatheEl.appendChild(img);
      petEl.classList.add(`action-${name}`);
    };
    void img.decode().then(reveal, reveal);
  }

  const delay = actionDuration(name);
  if (delay <= 0) return;
  transientTimer = window.setTimeout(() => {
    transientTimer = null;
    if (transient !== name) return;
    if (name === 'fall') {
      stopShake();
      beginDead();
      return;
    }
    transient = null;
    stopShake();
    swayEl.classList.remove('boing', 'spin', 'spin-reverse');
    swayEl.style.removeProperty('animation-duration');
    removeOverlay();
  }, delay);
}

/* ---------- Sleep ---------- */

function applySleeping(next: boolean): void {
  if (sleeping === next) return;
  sleeping = next;
  petEl.classList.toggle('sleeping', next);
  if (next) {
    pairStartedDancing = false;
    clearTransient();
    interruptWalk();
    if (dancing) applyDancing(false);
    petEl.classList.remove('blinking');
  }
  scheduleIdleWalk();
}

/* ---------- Commands from main ---------- */

function handleActionCommand(action: PetAction): void {
  if (sleeping) api.wake();
  if (action === 'dance') {
    toggleDance();
    return;
  }
  runTransient(action);
  scheduleIdleWalk();
}

api.onCommand((command) => {
  if (command.type === 'sleeping') {
    applySleeping(command.sleeping);
  } else if (command.type === 'walk-end') {
    stopWalking();
    scheduleIdleWalk();
  } else if (command.type === 'config') {
    actionRounds = { ...command.actionRounds };
    const mirrorChanged = mirrored !== command.mirror;
    mirrored = command.mirror;
    chargeBurstMode = command.chargeBurstMode;
    petEl.classList.toggle('mirrored', mirrored);
    if (mirrorChanged && feeding) {
      cancelFeed();
      scheduleIdleWalk();
    }
    applyAutoWalk(command.autoWalk);
  } else if (command.type === 'action') {
    handleActionCommand(command.action);
  } else if (command.type === 'feed') {
    handleFeedCommand(command.food);
  }
});

/* ---------- Occasional idle roll (翻身) ---------- */

function scheduleIdleRoll(): void {
  if (idleRollTimer !== null) window.clearTimeout(idleRollTimer);
  idleRollTimer = window.setTimeout(() => {
    idleRollTimer = null;
    if (
      !sleeping &&
      !dancing &&
      transient === null &&
      !dragStarted &&
      activePointerId === null &&
      !walking &&
      !charging &&
      !feeding
    ) {
      runTransient('roll');
    }
    scheduleIdleRoll();
  }, IDLE_ROLL_MIN_MS + Math.random() * IDLE_ROLL_JITTER_MS);
}

/* ---------- Click / double-click / multi-click ---------- */

function registerClick(): void {
  const now = performance.now();
  scheduleIdleWalk();
  if (lastClickAt !== 0 && now - lastClickAt < DOUBLE_CLICK_MS) {
    lastClickAt = 0;
    const wasDancing = pairStartedDancing;
    pairStartedDancing = false;
    if (wasDancing) {
      if (dancing) applyDancing(false);
    } else {
      toggleDance();
    }
    return;
  }
  pairStartedDancing = dancing;
  lastClickAt = now;
  runTransient('bounce');
}

/* ---------- Pointer: drag and drop ---------- */

function sampledSpeed(): number {
  const now = performance.now();
  const recent = dragSamples.filter((s) => now - s.t <= 130);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = Math.max(1, last.t - first.t) / 1000;
  return Math.hypot(last.x - first.x, last.y - first.y) / dt;
}

function onPointerDown(e: PointerEvent): void {
  if (e.button !== 0 || activePointerId !== null) return;
  if (!isInsideHit(e.clientX, e.clientY)) return;
  e.preventDefault();
  if (sleeping) api.wake();
  cancelFeed(); // a click during feeding cancels it cleanly, then click/hold/drag applies
  activePointerId = e.pointerId;
  dragStarted = false;
  suppressClick = false;
  pointerDownAt = { x: e.screenX, y: e.screenY };
  dragSamples = [{ t: performance.now(), x: e.screenX, y: e.screenY }];
  try {
    petEl.setPointerCapture(e.pointerId);
  } catch {
    // Pointer already released; pointerup/pointercancel will clean up.
  }
  if (chargeHoldTimer !== null) window.clearTimeout(chargeHoldTimer);
  chargeHoldTimer = window.setTimeout(() => {
    chargeHoldTimer = null;
    beginCharge();
  }, CHARGE_HOLD_MS);
  scheduleIdleWalk();
}

function onPointerMove(e: PointerEvent): void {
  if (e.pointerId !== activePointerId) return;
  const now = performance.now();
  if (!dragStarted) {
    const dx = e.screenX - pointerDownAt.x;
    const dy = e.screenY - pointerDownAt.y;
    if (Math.hypot(dx, dy) <= DRAG_THRESHOLD_PX) return;
    dragStarted = true;
    suppressClick = false;
    clearTransient(); // also cancels charge / feed / burst recoil
    if (dancing) applyDancing(false);
    interruptWalk();
    petEl.classList.add('dragging');
    dragSamples = [{ t: now, x: e.screenX, y: e.screenY }];
    // Anchor on the original pointerdown so the window tracks the cursor exactly,
    // without losing the movement that crossed the drag threshold.
    api.dragStart(pointerDownAt.x, pointerDownAt.y);
    api.dragMove(e.screenX, e.screenY);
    return;
  }
  dragSamples.push({ t: now, x: e.screenX, y: e.screenY });
  if (dragSamples.length > 16) dragSamples.shift();
  api.dragMove(e.screenX, e.screenY);
}

function finishPointer(e: PointerEvent, cancelled: boolean): void {
  if (e.pointerId !== activePointerId) return;
  const wasDragging = dragStarted;
  const wasCharging = charging;
  const wasSuppressed = suppressClick;
  activePointerId = null;
  dragStarted = false;
  suppressClick = false;
  if (chargeHoldTimer !== null) {
    window.clearTimeout(chargeHoldTimer);
    chargeHoldTimer = null;
  }
  try {
    petEl.releasePointerCapture(e.pointerId);
  } catch {
    // Capture already lost.
  }
  if (wasDragging) {
    petEl.classList.remove('dragging');
    api.dragEnd();
    if (!cancelled) {
      const speed = sampledSpeed();
      runTransient(speed > FLING_SPEED_PX_PER_S ? 'spin' : 'bounce');
    }
    scheduleIdleWalk();
    return;
  }
  if (wasCharging) {
    // Long press is never a click. A fired burst keeps its short recoil; a partial charge is wiped.
    cancelCharge();
    scheduleIdleWalk();
    return;
  }
  if (cancelled || wasSuppressed) {
    scheduleIdleWalk();
    return;
  }
  registerClick();
}

petEl.addEventListener('pointerdown', onPointerDown);
petEl.addEventListener('pointermove', onPointerMove);
petEl.addEventListener('pointerup', (e) => finishPointer(e, false));
petEl.addEventListener('pointercancel', (e) => finishPointer(e, true));
petEl.addEventListener('lostpointercapture', (e) => finishPointer(e, true));

// With setIgnoreMouseEvents(true, { forward: true }) Chromium still forwards mousemove;
// report entry early so the main process flips the window interactive without waiting for its poll.
window.addEventListener('mousemove', (e) => {
  if (isInsideHit(e.clientX, e.clientY)) api.hovered();
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  cancelCharge();
  cancelFeed();
  if (activePointerId !== null) {
    suppressClick = true;
    return;
  }
  interruptWalk();
  scheduleIdleWalk();
  api.showMenu();
});

window.addEventListener('dragstart', (e) => e.preventDefault());

/* ---------- Boot ---------- */

// Warm the file cache so the first action only pays for a memory decode.
new Image().src = ROLL_SRC;
new Image().src = OVERLAY_SRC.dead;

api.setHitRegion(HIT);
scheduleBlink();
scheduleIdleWalk();
scheduleIdleRoll();
