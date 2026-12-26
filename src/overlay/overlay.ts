import type { EffectsBurstPayload } from '../preload/effects';
import type { ResolvedChargeBurstMode, WalkDirection } from '../shared/types';

/** Downward acceleration in CSS px/s². */
const GRAVITY = 1500;
/** Vertical speed kept after a floor bounce. */
const FLOOR_RESTITUTION = 0.5;
/** Horizontal speed kept after a floor bounce (ground friction). */
const FLOOR_FRICTION = 0.84;
/** Horizontal speed kept after a side-wall bounce. */
const WALL_RESTITUTION = 0.5;
/** Below this downward impact speed a landing settles instead of bouncing again. */
const SETTLE_SPEED = 105;
/** Cap on live DOM piglets across overlapping bursts; oldest are evicted first. */
const MAX_PARTICLES = 180;
/** Per-burst piglet count range. */
const MIN_PER_BURST = 32;
const MAX_PER_BURST = 44;
/** Piglet size range in CSS px; min stays small, max raised for a beefier burst. */
const MIN_PIGLET_SIZE = 24;
const MAX_PIGLET_SIZE = 84;
/** Pop-in scale animation duration, seconds. */
const POP_TIME = 0.13;
/** Fade-out duration at the end of a piglet's life, seconds. */
const FADE_TIME = 0.42;
/** Longest frame step, prevents tunneling after a stalled frame. */
const MAX_DT = 1 / 30;
const DEG = Math.PI / 180;

const stage = document.getElementById('fx') as HTMLElement;
const template = document.getElementById('piglet-template') as HTMLTemplateElement;

interface Particle {
  el: SVGSVGElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Collision half-extent in CSS px (radius of the body). */
  half: number;
  size: number;
  rot: number;
  omega: number;
  age: number;
  life: number;
  /** 1 right after a landing, decays to 0; drives the squash/stretch scale. */
  squash: number;
  /** Settled on the floor: no more gravity, slides to a stop, then fades with its life. */
  resting: boolean;
}

let particles: Particle[] = [];
let rafId = 0;
let lastFrame = 0;
let viewWidth = 0;
let viewHeight = 0;
let floorY = 0;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function sampleVelocity(mode: ResolvedChargeBurstMode, facing: WalkDirection): { vx: number; vy: number } {
  if (mode === 'forward') {
    // 35–75° above horizontal on the facing side, strong speeds.
    const dir = facing === 'left' ? -1 : 1;
    const angle = rand(35, 75) * DEG;
    const speed = rand(560, 980);
    return { vx: dir * Math.cos(angle) * speed, vy: -Math.sin(angle) * speed };
  }
  if (mode === 'fountain') {
    // 75–105° from horizontal: mostly straight up with a slight symmetric x spread.
    const tilt = rand(-15, 15) * DEG;
    const speed = rand(700, 1150);
    const side = Math.random() < 0.5 ? -1 : 1;
    return {
      vx: Math.sin(tilt) * speed + side * rand(0, 45),
      vy: -Math.cos(tilt) * speed,
    };
  }
  // `all`: full 360° radial scatter with a strong upward kick added to every piglet.
  // Keep enough radial vertical variety (upward + downward arcs) for four-way
  // scatter, but give the whole cloud a much stronger lift so it visibly launches
  // upward before gravity and the floor suspension pull it back.
  const angle = rand(0, Math.PI * 2);
  const speed = rand(480, 1100);
  return {
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed * 0.7 - rand(320, 560),
  };
}

function applyTransform(p: Particle): void {
  const popT = Math.min(p.age / POP_TIME, 1);
  // Ease-out-back pop: 0 → 1 with a small overshoot.
  const inv = popT - 1;
  const pop = popT >= 1 ? 1 : 1 + 2.4 * inv * inv * inv + 1.4 * inv * inv;
  const sx = pop * (1 + 0.3 * p.squash);
  const sy = pop * (1 - 0.26 * p.squash);
  const remaining = p.life - p.age;
  const fadeT = clamp(remaining / FADE_TIME, 0, 1);
  const alpha = fadeT * fadeT * (3 - 2 * fadeT);
  const half = p.size / 2;
  p.el.style.transform =
    `translate3d(${(p.x - half).toFixed(2)}px, ${(p.y - half).toFixed(2)}px, 0) ` +
    `rotate(${p.rot.toFixed(4)}rad) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  p.el.style.opacity = alpha.toFixed(3);
}

function removeParticle(index: number): void {
  const p = particles[index];
  p.el.remove();
  // Swap-remove keeps removal O(1); eviction order only matters for the global cap.
  const last = particles.pop();
  if (last && index < particles.length) particles[index] = last;
}

function evictOldest(): void {
  let oldestIndex = 0;
  for (let i = 1; i < particles.length; i += 1) {
    if (particles[i].age > particles[oldestIndex].age) oldestIndex = i;
  }
  removeParticle(oldestIndex);
}

function step(dt: number): void {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      removeParticle(i);
      continue;
    }
    p.squash = Math.max(0, p.squash - dt * 5.5);

    const floor = floorY - p.half;
    const leftWall = p.half;
    const rightWall = viewWidth - p.half;

    if (!p.resting) {
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.omega * dt;

      if (p.x < leftWall) {
        p.x = leftWall;
        if (p.vx < 0) p.vx = -p.vx * WALL_RESTITUTION;
      } else if (p.x > rightWall) {
        p.x = rightWall;
        if (p.vx > 0) p.vx = -p.vx * WALL_RESTITUTION;
      }

      if (p.y >= floor) {
        p.y = floor;
        if (p.vy > SETTLE_SPEED) {
          p.squash = Math.min(1, 0.4 + p.vy / 2600);
          p.vy = -p.vy * FLOOR_RESTITUTION;
          p.vx *= FLOOR_FRICTION;
          p.omega *= 0.72;
        } else {
          p.vy = 0;
          p.resting = true;
          p.squash = Math.max(p.squash, 0.45);
          p.vx *= 0.8;
          p.omega *= 0.4;
        }
      }
    } else {
      // Grounded: slide to a stop and settle toward the nearest quarter turn.
      p.y = floor;
      p.x = clamp(p.x + p.vx * dt, leftWall, rightWall);
      const damp = Math.exp(-7 * dt);
      p.vx *= damp;
      if (Math.abs(p.vx) < 2) p.vx = 0;
      const quarter = Math.PI / 2;
      const upright = Math.round(p.rot / quarter) * quarter;
      p.rot += (upright - p.rot) * (1 - Math.exp(-12 * dt));
      p.omega = 0;
    }

    applyTransform(p);
  }
}

function frame(now: number): void {
  rafId = 0;
  const dt = lastFrame === 0 ? 1 / 60 : Math.min((now - lastFrame) / 1000, MAX_DT);
  lastFrame = now;
  step(dt);
  if (particles.length > 0) {
    rafId = requestAnimationFrame(frame);
  } else {
    lastFrame = 0;
  }
}

function startLoop(): void {
  if (rafId !== 0) return;
  lastFrame = 0;
  rafId = requestAnimationFrame(frame);
}

function spawn(payload: EffectsBurstPayload): void {
  const { origin, mode, facing } = payload;
  viewWidth = payload.width;
  viewHeight = payload.height;
  floorY = clamp(payload.floorY, 0, viewHeight);

  const originX = clamp(origin.x, 0, viewWidth);
  const originY = clamp(origin.y, 0, viewHeight);
  const count = Math.floor(rand(MIN_PER_BURST, MAX_PER_BURST + 1));

  while (particles.length + count > MAX_PARTICLES && particles.length > 0) evictOldest();

  const pigletProto = template.content.firstElementChild;
  if (!pigletProto) return;

  for (let i = 0; i < count; i += 1) {
    // One decimal so the CSS width matches the physics extent exactly.
    const size = Math.round(rand(MIN_PIGLET_SIZE, MAX_PIGLET_SIZE) * 10) / 10;
    // Visual feet sit at ~0.9 of the 128 viewBox: ~0.40 * size below the element center.
    const half = size * 0.4;
    const velocity = sampleVelocity(mode, facing);
    const x = clamp(originX + rand(-6, 6), half, Math.max(half, viewWidth - half));
    const y = clamp(originY + rand(-8, 4), 0, Math.max(0, floorY - half));

    const el = pigletProto.cloneNode(true) as SVGSVGElement;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;

    const particle: Particle = {
      el,
      x,
      y,
      vx: velocity.vx,
      vy: velocity.vy,
      half,
      size,
      rot: rand(-Math.PI, Math.PI),
      omega: rand(-6, 6),
      age: 0,
      life: rand(2.2, 3.8),
      squash: 0,
      resting: false,
    };
    applyTransform(particle);
    stage.appendChild(el);
    particles.push(particle);
  }

  startLoop();
}

window.effects.onBurst(spawn);
window.addEventListener('pagehide', () => {
  if (rafId !== 0) cancelAnimationFrame(rafId);
  rafId = 0;
  for (const p of particles) p.el.remove();
  particles = [];
});
