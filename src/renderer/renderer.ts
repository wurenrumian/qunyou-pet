import type { HitEllipse, PetAction, PetApi, WalkResult } from '../shared/types';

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
const ANGRY_CLICK_COUNT = 3;
const ANGRY_CLICK_WINDOW_MS = 2600;
const BLINK_MS = 130;
const DANCE_DURATION_MS = 6500;
const FLING_SPEED_PX_PER_S = 1500;
const IDLE_WALK_MIN_MS = 9000;
const IDLE_WALK_JITTER_MS = 7000;
const IDLE_ROLL_MIN_MS = 32000;
const IDLE_ROLL_JITTER_MS = 22000;

type TransientAction = Exclude<PetAction, 'dance'>;

const ACTION_MS: Record<TransientAction, number> = {
  bounce: 640,
  angry: 1600,
  roll: 3300,
  spin: 800,
};

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as T;
}

const petEl = byId<HTMLDivElement>('pet');
const swayEl = byId<HTMLDivElement>('sway');
const breatheEl = byId<HTMLDivElement>('breathe');

const ROLL_SRC = new URL('../../assets/roll-pig.gif', window.location.href).href;
const ANGRY_SRC = new URL('../../assets/angry-pig.webp', window.location.href).href;

let sleeping = false;
let dancing = false;
let walking = false;
let transient: TransientAction | null = null;
let transientTimer: number | null = null;

let activePointerId: number | null = null;
let dragStarted = false;
let pointerDownAt = { x: 0, y: 0 };
let dragSamples: { t: number; x: number; y: number }[] = [];

let idleTimer: number | null = null;
let idleRollTimer: number | null = null;
let danceStopTimer: number | null = null;

let recentClicks: number[] = [];
let lastClickAt = 0;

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
    if (!sleeping && transient === null && !walking) {
      petEl.classList.add('blinking');
      window.setTimeout(() => petEl.classList.remove('blinking'), BLINK_MS);
    }
    scheduleBlink();
  }, 2400 + Math.random() * 3600);
}

/* ---------- Idle walk ---------- */

function scheduleIdleWalk(delay?: number): void {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    idleTimer = null;
    void attemptIdleWalk();
  }, delay ?? IDLE_WALK_MIN_MS + Math.random() * IDLE_WALK_JITTER_MS);
}

async function attemptIdleWalk(): Promise<void> {
  const canWalk = !sleeping && !dancing && transient === null && !dragStarted && activePointerId === null && !walking;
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
    }, DANCE_DURATION_MS);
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

/* ---------- Transient actions: bounce / roll / angry / spin ---------- */

function removeOverlay(): void {
  overlayEl?.remove();
  overlayEl = null;
  petEl.classList.remove('action-roll', 'action-angry');
}

function clearTransient(): void {
  actionToken += 1; // invalidates a roll frame still decoding
  if (transientTimer !== null) {
    window.clearTimeout(transientTimer);
    transientTimer = null;
  }
  if (transient === null) return;
  transient = null;
  swayEl.classList.remove('boing', 'spin');
  removeOverlay();
}

function runTransient(name: TransientAction): void {
  clearTransient();
  if (dancing) applyDancing(false);
  interruptWalk();
  transient = name;

  if (name === 'bounce' || name === 'spin') {
    swayEl.classList.remove('boing', 'spin');
    void swayEl.offsetWidth; // restart the CSS animation on repeated triggers
    swayEl.classList.add(name === 'bounce' ? 'boing' : 'spin');
  } else {
    // Decode a fresh copy of the cached animation first, then swap it in over the SVG.
    // Hiding the SVG before the first frame is ready shows a blank frame (the "flash");
    // a fresh element also restarts the clip from frame 0.
    actionToken += 1;
    const token = actionToken;
    const img = new Image();
    img.className = `sprite overlay ${name}-overlay`;
    img.alt = '';
    img.draggable = false;
    img.src = name === 'roll' ? ROLL_SRC : ANGRY_SRC;
    const reveal = (): void => {
      if (token !== actionToken || transient !== name) return;
      overlayEl?.remove();
      overlayEl = img;
      breatheEl.appendChild(img);
      petEl.classList.add(`action-${name}`);
    };
    void img.decode().then(reveal, reveal);
  }

  transientTimer = window.setTimeout(() => {
    transientTimer = null;
    transient = null;
    swayEl.classList.remove('boing', 'spin');
    removeOverlay();
  }, ACTION_MS[name]);
}

/* ---------- Sleep ---------- */

function applySleeping(next: boolean): void {
  if (sleeping === next) return;
  sleeping = next;
  petEl.classList.toggle('sleeping', next);
  if (next) {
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
  } else if (command.type === 'action') {
    handleActionCommand(command.action);
  }
});

/* ---------- Occasional idle roll (翻身) ---------- */

function scheduleIdleRoll(): void {
  if (idleRollTimer !== null) window.clearTimeout(idleRollTimer);
  idleRollTimer = window.setTimeout(() => {
    idleRollTimer = null;
    if (!sleeping && !dancing && transient === null && !dragStarted && activePointerId === null && !walking) {
      runTransient('roll');
    }
    scheduleIdleRoll();
  }, IDLE_ROLL_MIN_MS + Math.random() * IDLE_ROLL_JITTER_MS);
}

/* ---------- Click / double-click / multi-click ---------- */

function registerClick(): void {
  const now = performance.now();
  recentClicks = recentClicks.filter((t) => now - t <= ANGRY_CLICK_WINDOW_MS);
  recentClicks.push(now);
  scheduleIdleWalk();

  if (recentClicks.length >= ANGRY_CLICK_COUNT) {
    recentClicks = [];
    lastClickAt = 0;
    runTransient('angry');
    return;
  }
  if (now - lastClickAt < DOUBLE_CLICK_MS) {
    recentClicks = [];
    lastClickAt = 0;
    toggleDance();
    return;
  }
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
  activePointerId = e.pointerId;
  dragStarted = false;
  pointerDownAt = { x: e.screenX, y: e.screenY };
  dragSamples = [{ t: performance.now(), x: e.screenX, y: e.screenY }];
  try {
    petEl.setPointerCapture(e.pointerId);
  } catch {
    // Pointer already released; pointerup/pointercancel will clean up.
  }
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
    clearTransient();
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
  activePointerId = null;
  dragStarted = false;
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
  if (!cancelled) registerClick();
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
  if (activePointerId !== null) return;
  interruptWalk();
  scheduleIdleWalk();
  api.showMenu();
});

window.addEventListener('dragstart', (e) => e.preventDefault());

/* ---------- Boot ---------- */

// Warm the file cache so the first action only pays for a memory decode.
new Image().src = ROLL_SRC;
new Image().src = ANGRY_SRC;

api.setHitRegion(HIT);
scheduleBlink();
scheduleIdleWalk();
scheduleIdleRoll();
