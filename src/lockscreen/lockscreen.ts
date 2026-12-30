import type { LockScreenMode, LockScreenState } from '../preload/lockscreen';
import {
  LOCK_SCREEN_COUNT_DEFAULT,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  PET_BASE_SIZE,
  PET_SCALE_DEFAULT,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  petWindowPixels,
} from '../shared/types';

/* ---------- Roam mode (default): ~5 pet-sized pigs airdrop in, then wander the screen in 2D ---------- */

/** Base rendered pig size at 100% scale (matching the desktop pet's 188px SVG box inside 220px). */
const ROAM_PIG_BASE_SIZE = 188;

function resolvePetScale(value: unknown): number {
  const requested =
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : PET_SCALE_DEFAULT;
  return clamp(requested, PET_SCALE_MIN, PET_SCALE_MAX);
}

/** Exact CSS pixel size matching the main pet's scaled SVG box. */
function roamPigSize(petScale: number): number {
  return ROAM_PIG_BASE_SIZE * (petWindowPixels(petScale) / PET_BASE_SIZE);
}

function resolveRoamCount(value: unknown): number {
  const requested =
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : LOCK_SCREEN_COUNT_DEFAULT;
  return clamp(requested, LOCK_SCREEN_COUNT_MIN, LOCK_SCREEN_COUNT_MAX);
}

const ROAM_MIN_SPEED = 35;
const ROAM_MAX_SPEED = 85;
const ROAM_MIN_MS = 1200;
const ROAM_MAX_MS = 4200;
const ROAM_PAUSE_MIN_MS = 350;
const ROAM_PAUSE_MAX_MS = 1400;
const ROAM_PAUSE_CHANCE = 0.25;
/** Below this |vx| the pig keeps its current facing (near-vertical movement does not flip it). */
const FACING_VX = 10;

/* ---------- Rain mode (earlier pig rain, still selectable via payload mode: 'rain') ---------- */

/** Density-based piglet count: roughly one pig per 130,000 CSS px² (1920×1080 → 16), clamped 12–30. */
const AREA_PER_PIG = 130_000;
const MIN_PIGS = 12;
const MAX_PIGS = 30;
const MIN_SIZE = 34;
const MAX_SIZE = 62;

const RAIN_MIN_SPEED = 30;
const RAIN_MAX_SPEED = 85;
const RAIN_MIN_MS = 1200;
const RAIN_MAX_MS = 4400;
const RAIN_PAUSE_MIN_MS = 350;
const RAIN_PAUSE_MAX_MS = 1700;
const RAIN_PAUSE_CHANCE = 0.55;
const RAIN_TURN_CHANCE = 0.65;
const EDGE_TURN_ROOM = 24;

/* ---------- Shared "空降" airdrop physics ---------- */

const GRAVITY_MIN = 1450;
const GRAVITY_MAX = 1750;
const RESTITUTION_MIN = 0.3;
const RESTITUTION_MAX = 0.4;
const BOUNCE_STOP_SPEED = 190; // px/s: below this impact speed the pig lands instead of bouncing
const FALL_STAGGER_MS = 1500;
const SHADOW_LIFT_FULL_PX = 520;
const LAND_SQUASH_MS = 260;

const MAX_DT_S = 0.05;

type PigPhase = 'wait' | 'fall' | 'squash' | 'walk';

interface Pig {
  el: HTMLDivElement;
  shadow: HTMLDivElement;
  waddle: HTMLDivElement;
  size: number;
  half: number;
  /** Scene px of the pig centre (root top-left = x - half, y - half). */
  x: number;
  y: number;
  /** Centre y where the airdrop lands: any point in the roam box, or the ground row in rain mode. */
  landY: number;
  vx: number;
  vy: number;
  gravity: number;
  restitution: number;
  phase: PigPhase;
  startAt: number;
  squashUntil: number;
  /** Facing/travel direction: 1 = right (SVG mirrored), -1 = left (SVG native). */
  dir: -1 | 1;
  speed: number;
  moveUntil: number;
  paused: boolean;
  pauseUntil: number;
  lastX: number;
  lastY: number;
  lastFlip: string;
  lastWalking: boolean;
}

interface Scene {
  mode: LockScreenMode;
  width: number;
  height: number;
  groundY: number;
  workLeft: number;
  workRight: number;
  pigCount: number;
  petScale: number;
  pigs: Pig[];
  rafId: number;
  lastTs: number;
}

interface RoamBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as T;
}

const sceneEl = byId<HTMLDivElement>('scene');
const template = byId<HTMLTemplateElement>('pig-template');
let scene: Scene | null = null;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function pigCount(width: number, height: number): number {
  return clamp(Math.round((width * height) / AREA_PER_PIG), MIN_PIGS, MAX_PIGS);
}

function waddleDuration(speed: number): number {
  const t = (clamp(speed, 30, 85) - 30) / 55;
  return 0.36 - t * 0.14; // 0.36s at 30 px/s .. 0.22s at 85 px/s
}

/* ---------- Bounds ---------- */

/** Centre y where the pig's feet sit on the work-area bottom. */
function groundCenterY(scene: Scene, pig: Pig): number {
  return scene.groundY - pig.half;
}

/** Roam mode: full work area in both axes — x across [workLeft, workRight], y from display top to groundY. */
function roamBox(scene: Scene, half: number): RoamBox {
  let minX = scene.workLeft + half;
  let maxX = scene.workRight - half;
  if (maxX < minX) {
    const mid = (scene.workLeft + scene.workRight) / 2;
    minX = mid;
    maxX = mid;
  }
  let minY = half;
  let maxY = scene.groundY - half;
  if (maxY < minY) {
    const mid = scene.groundY / 2;
    minY = mid;
    maxY = mid;
  }
  return { minX, maxX, minY, maxY };
}

/** Rain mode: walk along the work-area bottom only. */
function rainBox(scene: Scene, pig: Pig): { minX: number; maxX: number } {
  const minX = scene.workLeft + pig.half;
  const maxX = scene.workRight - pig.half;
  if (maxX < minX) {
    const mid = (scene.workLeft + scene.workRight) / 2;
    return { minX: mid, maxX: mid };
  }
  return { minX, maxX };
}

/* ---------- DOM writes (CSSOM only) ---------- */

function placePig(pig: Pig, force = false): void {
  if (!force && pig.x === pig.lastX && pig.y === pig.lastY) return;
  pig.lastX = pig.x;
  pig.lastY = pig.y;
  pig.el.style.transform = `translate3d(${(pig.x - pig.half).toFixed(2)}px, ${(pig.y - pig.half).toFixed(2)}px, 0)`;
}

/** Rain mode: keeps the shadow on the ground floor while the small piglet is still above it. */
function syncShadow(pig: Pig, restCenterY: number): void {
  const lift = Math.max(0, restCenterY - pig.y);
  const liftT = Math.min(1, lift / SHADOW_LIFT_FULL_PX);
  const scale = 1 - liftT * 0.45;
  pig.shadow.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
  pig.shadow.style.opacity = (0.95 - liftT * 0.6).toFixed(3);
}

/** Mirrors the piglet: SVG faces left natively, so facing/walking right flips it. */
function setFacing(pig: Pig): void {
  const flip = pig.dir === 1 ? '-1' : '1';
  if (pig.lastFlip === flip) return;
  pig.lastFlip = flip;
  pig.el.style.setProperty('--flip', flip);
}

function setWalking(pig: Pig, walking: boolean): void {
  if (pig.lastWalking === walking) return;
  pig.lastWalking = walking;
  pig.el.classList.toggle('is-walking', walking);
}

function applyStrollLook(pig: Pig): void {
  setFacing(pig);
  pig.el.style.setProperty('--waddle-dur', `${waddleDuration(pig.speed).toFixed(3)}s`);
}

function playSquash(pig: Pig, strength: number, durationMs: number): void {
  const sx = 1 + 0.2 * strength;
  const sy = 1 - 0.22 * strength;
  pig.waddle.animate(
    [
      { transform: 'scale(1, 1)' },
      { transform: `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, offset: 0.38 },
      { transform: 'scale(0.985, 1.02)', offset: 0.72 },
      { transform: 'scale(1, 1)' },
    ],
    { duration: durationMs, easing: 'ease-out' },
  );
}

/* ---------- Scene ---------- */

function createPig(scene: Scene, now: number, landBand: number, bandCount: number): Pig {
  const size = scene.mode === 'roam' ? roamPigSize(scene.petScale) : rand(MIN_SIZE, MAX_SIZE);
  const half = size / 2;
  const el = document.createElement('div');
  el.className = 'pig is-waiting';
  el.style.width = `${size.toFixed(1)}px`;
  el.style.height = `${size.toFixed(1)}px`;
  el.appendChild(template.content.cloneNode(true));
  const shadow = el.querySelector('.pig-shadow') as HTMLDivElement;
  const waddle = el.querySelector('.pig-waddle') as HTMLDivElement;

  // Roam mode stratifies the airdrop across vertical bands so landings scatter over the
  // whole work area (one pig per band, random within it), not just along the screen bottom.
  let x = rand(half, Math.max(half, scene.width - half));
  let landY = scene.groundY - half;
  if (scene.mode === 'roam') {
    const box = roamBox(scene, half);
    x = rand(box.minX, box.maxX);
    const bandHeight = bandCount > 0 ? (box.maxY - box.minY) / bandCount : 0;
    landY = box.maxY <= box.minY ? box.minY : box.minY + (landBand + Math.random()) * bandHeight;
  }

  const pig: Pig = {
    el,
    shadow,
    waddle,
    size,
    half,
    // Starts above the top edge: bottom = y + half is still negative, so the whole
    // pig is hidden above the scene until its staggered drop begins.
    x,
    y: -(half + rand(24, 220)),
    landY,
    vx: 0,
    vy: 0,
    gravity: rand(GRAVITY_MIN, GRAVITY_MAX),
    restitution: rand(RESTITUTION_MIN, RESTITUTION_MAX),
    phase: 'wait',
    startAt: now + rand(0, FALL_STAGGER_MS),
    squashUntil: 0,
    dir: Math.random() < 0.5 ? -1 : 1,
    speed: rand(RAIN_MIN_SPEED, RAIN_MAX_SPEED),
    moveUntil: 0,
    paused: false,
    pauseUntil: 0,
    lastX: Number.NaN,
    lastY: Number.NaN,
    lastFlip: '',
    lastWalking: false,
  };
  setFacing(pig);
  pig.el.style.setProperty('--waddle-dur', `${waddleDuration(pig.speed).toFixed(3)}s`);
  placePig(pig, true);
  if (scene.mode === 'rain') syncShadow(pig, groundCenterY(scene, pig));
  return pig;
}

function createScene(state: LockScreenState, mode: LockScreenMode, now: number): Scene {
  sceneEl.replaceChildren();
  const width = Math.max(1, state.width);
  const height = Math.max(1, state.height);
  const count = mode === 'roam' ? resolveRoamCount(state.pigCount) : pigCount(width, height);
  const petScale = resolvePetScale(state.petScale);
  const next: Scene = {
    mode,
    width,
    height,
    groundY: clamp(state.groundY, 0, height),
    workLeft: clamp(state.workLeft, 0, width),
    workRight: clamp(state.workRight, 0, width),
    pigCount: count,
    petScale,
    pigs: [],
    rafId: 0,
    lastTs: 0,
  };
  if (next.workRight < next.workLeft) {
    const mid = (next.workLeft + next.workRight) / 2;
    next.workLeft = mid;
    next.workRight = mid;
  }
  const bands = Array.from({ length: count }, (_, i) => i);
  for (let i = bands.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bands[i], bands[j]] = [bands[j], bands[i]];
  }
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const pig = createPig(next, now, bands[i], count);
    next.pigs.push(pig);
    fragment.appendChild(pig.el);
  }
  sceneEl.appendChild(fragment);
  return next;
}

/* ---------- Roam mode: independent 2D wandering (both x and y free) ---------- */

function updateRoamFacing(pig: Pig, forcePick = false): void {
  let dir: -1 | 1;
  if (pig.vx > FACING_VX) dir = 1;
  else if (pig.vx < -FACING_VX) dir = -1;
  else if (forcePick) dir = Math.random() < 0.5 ? -1 : 1;
  else return;
  if (dir === pig.dir) return;
  pig.dir = dir;
  setFacing(pig);
}

/** Picks this pig's own 2D heading, speed and duration; nothing shared with other pigs. */
function beginRoam(scene: Scene, pig: Pig, now: number): void {
  const box = roamBox(scene, pig.half);
  const angle = Math.random() * Math.PI * 2;
  pig.speed = rand(ROAM_MIN_SPEED, ROAM_MAX_SPEED);
  pig.vx = Math.cos(angle) * pig.speed;
  pig.vy = Math.sin(angle) * pig.speed;
  // Do not pick a heading straight back into a wall the pig is already resting on.
  if (pig.x <= box.minX + 1 && pig.vx < 0) pig.vx = -pig.vx;
  else if (pig.x >= box.maxX - 1 && pig.vx > 0) pig.vx = -pig.vx;
  if (pig.y <= box.minY + 1 && pig.vy < 0) pig.vy = -pig.vy;
  else if (pig.y >= box.maxY - 1 && pig.vy > 0) pig.vy = -pig.vy;
  pig.moveUntil = now + rand(ROAM_MIN_MS, ROAM_MAX_MS);
  pig.paused = false;
  updateRoamFacing(pig, true);
  pig.el.style.setProperty('--waddle-dur', `${waddleDuration(pig.speed).toFixed(3)}s`);
  setWalking(pig, true);
}

function stepRoam(scene: Scene, pig: Pig, dt: number, now: number): void {
  if (pig.paused) {
    if (now < pig.pauseUntil) return;
    beginRoam(scene, pig, now);
    return;
  }

  const box = roamBox(scene, pig.half);
  pig.x += pig.vx * dt;
  pig.y += pig.vy * dt;

  let hitEdge = false;
  if (pig.x < box.minX) {
    pig.x = box.minX;
    pig.vx = Math.abs(pig.vx);
    hitEdge = true;
  } else if (pig.x > box.maxX) {
    pig.x = box.maxX;
    pig.vx = -Math.abs(pig.vx);
    hitEdge = true;
  }
  if (pig.y < box.minY) {
    pig.y = box.minY;
    pig.vy = Math.abs(pig.vy);
    hitEdge = true;
  } else if (pig.y > box.maxY) {
    pig.y = box.maxY;
    pig.vy = -Math.abs(pig.vy);
    hitEdge = true;
  }

  placePig(pig);
  updateRoamFacing(pig);
  if (hitEdge) pig.moveUntil = now + rand(ROAM_MIN_MS, ROAM_MAX_MS);
  if (now < pig.moveUntil) return;

  if (Math.random() < ROAM_PAUSE_CHANCE) {
    pig.paused = true;
    pig.pauseUntil = now + rand(ROAM_PAUSE_MIN_MS, ROAM_PAUSE_MAX_MS);
    setWalking(pig, false);
    return;
  }
  beginRoam(scene, pig, now);
}

/* ---------- Rain mode: independent horizontal strolling along the ground ---------- */

/** Picks this pig's own direction, speed and walk duration; no state shared with other pigs. */
function beginRainStroll(scene: Scene, pig: Pig, now: number): void {
  const bounds = rainBox(scene, pig);
  if (bounds.maxX <= bounds.minX) {
    pig.paused = true;
    pig.pauseUntil = now + 800;
    setWalking(pig, false);
    return;
  }
  let dir: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
  const roomLeft = pig.x - bounds.minX;
  const roomRight = bounds.maxX - pig.x;
  if (dir === -1 && roomLeft < EDGE_TURN_ROOM && roomRight >= EDGE_TURN_ROOM) dir = 1;
  else if (dir === 1 && roomRight < EDGE_TURN_ROOM && roomLeft >= EDGE_TURN_ROOM) dir = -1;
  pig.dir = dir;
  pig.speed = rand(RAIN_MIN_SPEED, RAIN_MAX_SPEED);
  pig.moveUntil = now + rand(RAIN_MIN_MS, RAIN_MAX_MS);
  pig.paused = false;
  applyStrollLook(pig);
  setWalking(pig, true);
}

function stepRainWalk(scene: Scene, pig: Pig, dt: number, now: number): void {
  if (pig.paused) {
    if (now < pig.pauseUntil) return;
    beginRainStroll(scene, pig, now);
    return;
  }

  const bounds = rainBox(scene, pig);
  if (bounds.maxX <= bounds.minX) {
    pig.paused = true;
    pig.pauseUntil = now + 800;
    setWalking(pig, false);
    return;
  }

  pig.x += pig.dir * pig.speed * dt;

  if (pig.x >= bounds.maxX) {
    pig.x = bounds.maxX;
    if (pig.dir === 1) {
      pig.dir = -1;
      pig.speed = rand(RAIN_MIN_SPEED, RAIN_MAX_SPEED);
      pig.moveUntil = now + rand(RAIN_MIN_MS, RAIN_MAX_MS);
      applyStrollLook(pig);
    }
  } else if (pig.x <= bounds.minX) {
    pig.x = bounds.minX;
    if (pig.dir === -1) {
      pig.dir = 1;
      pig.speed = rand(RAIN_MIN_SPEED, RAIN_MAX_SPEED);
      pig.moveUntil = now + rand(RAIN_MIN_MS, RAIN_MAX_MS);
      applyStrollLook(pig);
    }
  }
  placePig(pig);

  if (now < pig.moveUntil) return;

  if (Math.random() < RAIN_PAUSE_CHANCE) {
    pig.paused = true;
    pig.pauseUntil = now + rand(RAIN_PAUSE_MIN_MS, RAIN_PAUSE_MAX_MS);
    setWalking(pig, false);
    return;
  }
  if (Math.random() < RAIN_TURN_CHANCE) pig.dir = pig.dir === 1 ? -1 : 1;
  pig.speed = rand(RAIN_MIN_SPEED, RAIN_MAX_SPEED);
  pig.moveUntil = now + rand(RAIN_MIN_MS, RAIN_MAX_MS);
  applyStrollLook(pig);
}

/* ---------- Per-pig simulation ---------- */

function enterWalk(scene: Scene, pig: Pig, now: number): void {
  if (scene.mode === 'roam') {
    const box = roamBox(scene, pig.half);
    pig.x = clamp(pig.x, box.minX, box.maxX);
    pig.y = clamp(pig.landY, box.minY, box.maxY); // landed at its own spot, then roams freely in 2D
    placePig(pig, true);
    beginRoam(scene, pig, now);
    return;
  }
  pig.y = groundCenterY(scene, pig);
  const bounds = rainBox(scene, pig);
  // The piglet may have dropped beside a side-docked taskbar; tuck it into the
  // walkable [workLeft, workRight] range before it starts strolling.
  pig.x = clamp(pig.x, bounds.minX, bounds.maxX);
  placePig(pig, true);
  syncShadow(pig, pig.y);
  beginRainStroll(scene, pig, now);
}

function stepFall(scene: Scene, pig: Pig, dt: number, now: number): void {
  pig.vy += pig.gravity * dt;
  pig.y += pig.vy * dt;
  const restY = pig.landY;

  if (pig.y < restY) {
    placePig(pig);
    if (scene.mode === 'rain') syncShadow(pig, restY);
    return;
  }

  const impact = pig.vy;
  pig.y = restY;
  placePig(pig);
  if (scene.mode === 'rain') syncShadow(pig, restY);

  if (impact > BOUNCE_STOP_SPEED) {
    pig.vy = -impact * pig.restitution;
    playSquash(pig, clamp(impact / 1400, 0.45, 1), 190);
    return;
  }

  pig.vy = 0;
  pig.phase = 'squash';
  pig.squashUntil = now + LAND_SQUASH_MS;
  playSquash(pig, 1, LAND_SQUASH_MS);
}

/** Runs independently for every pig every frame; no pig waits for another. */
function stepPig(scene: Scene, pig: Pig, dt: number, now: number): void {
  switch (pig.phase) {
    case 'wait':
      if (now < pig.startAt) return;
      pig.phase = 'fall';
      pig.el.classList.remove('is-waiting');
      return;
    case 'fall':
      stepFall(scene, pig, dt, now);
      return;
    case 'squash':
      if (now < pig.squashUntil) return;
      pig.phase = 'walk';
      enterWalk(scene, pig, now);
      return;
    case 'walk':
      if (scene.mode === 'roam') stepRoam(scene, pig, dt, now);
      else stepRainWalk(scene, pig, dt, now);
      return;
  }
}

function tick(ts: number): void {
  const current = scene;
  if (!current) return;
  current.rafId = requestAnimationFrame(tick);
  const dt = current.lastTs === 0 ? 0 : clamp((ts - current.lastTs) / 1000, 0, MAX_DT_S);
  current.lastTs = ts;
  if (dt <= 0) return;
  for (const pig of current.pigs) stepPig(current, pig, dt, ts);
}

function stopScene(): void {
  if (!scene) return;
  if (scene.rafId !== 0) cancelAnimationFrame(scene.rafId);
  scene.pigs.length = 0;
  scene = null;
  sceneEl.replaceChildren();
}

/** Same scene, new work area / taskbar geometry or petScale: keep pigs, resize and re-bound in place. */
function applyBounds(state: LockScreenState): void {
  const current = scene;
  if (!current) return;
  current.groundY = clamp(state.groundY, 0, current.height);
  current.workLeft = clamp(state.workLeft, 0, current.width);
  current.workRight = clamp(state.workRight, 0, current.width);
  if (current.workRight < current.workLeft) {
    const mid = (current.workLeft + current.workRight) / 2;
    current.workLeft = mid;
    current.workRight = mid;
  }
  const nextPetScale = resolvePetScale(state.petScale);
  const scaleChanged = current.mode === 'roam' && nextPetScale !== current.petScale;
  if (scaleChanged) {
    current.petScale = nextPetScale;
    const nextSize = roamPigSize(nextPetScale);
    const nextHalf = nextSize / 2;
    const box = roamBox(current, nextHalf);
    for (const pig of current.pigs) {
      pig.size = nextSize;
      pig.half = nextHalf;
      pig.el.style.width = `${nextSize.toFixed(1)}px`;
      pig.el.style.height = `${nextSize.toFixed(1)}px`;
      pig.landY = clamp(pig.landY, box.minY, box.maxY);
      if (pig.phase === 'walk' || pig.phase === 'squash') {
        pig.x = clamp(pig.x, box.minX, box.maxX);
        pig.y = clamp(pig.y, box.minY, box.maxY);
      } else {
        pig.x = clamp(pig.x, box.minX, box.maxX);
      }
      placePig(pig, true);
    }
    return;
  }
  for (const pig of current.pigs) {
    if (pig.phase !== 'walk' && pig.phase !== 'squash') continue;
    if (current.mode === 'roam') {
      const box = roamBox(current, pig.half);
      pig.x = clamp(pig.x, box.minX, box.maxX);
      pig.y = clamp(pig.y, box.minY, box.maxY);
      placePig(pig);
    } else {
      pig.y = groundCenterY(current, pig);
      const bounds = rainBox(current, pig);
      pig.x = clamp(pig.x, bounds.minX, bounds.maxX);
      placePig(pig);
      syncShadow(pig, pig.y);
    }
  }
}

function applyState(state: LockScreenState): void {
  if (!state || typeof state !== 'object') return;
  if (!state.active) {
    stopScene();
    return;
  }
  const mode: LockScreenMode = state.mode === 'rain' ? 'rain' : 'roam';
  const width = Math.max(1, state.width);
  const height = Math.max(1, state.height);
  const nextCount = mode === 'roam' ? resolveRoamCount(state.pigCount) : pigCount(width, height);
  if (
    scene &&
    scene.mode === mode &&
    scene.width === width &&
    scene.height === height &&
    scene.pigCount === nextCount
  ) {
    applyBounds(state);
    return;
  }
  stopScene();
  const now = performance.now();
  scene = createScene(state, mode, now);
  scene.rafId = requestAnimationFrame(tick);
}

window.lockScreen.onState(applyState);
