import type { EffectsBurstPayload, EffectsSunPayload } from '../preload/effects';
import { renderFoodSvg } from '../shared/foods';
import { createBundledEmojiNode, preloadBundledEmojis } from './emoji';
import { createLongPressFx } from './longpress';
import { createNewYearRain } from './newyear-rain';
import type {
  ChargeBurstEdgeMode,
  FoodId,
  ResolvedChargeBurstMode,
  WalkDirection,
} from '../shared/types';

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
  /** Per-particle border behavior (bursts can overlap with different settings). */
  edgeMode: ChargeBurstEdgeMode;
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
    // Wide forward fan: forward skips (20°) through high lobs (80°),
    // with a broad speed range so piglets span the whole facing half-plane
    // instead of bunching in a narrow mid-angle cone.
    const dir = facing === 'left' ? -1 : 1;
    const angle = rand(20, 80) * DEG;
    const speed = rand(420, 1240);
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

    if (!p.resting) {
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.omega * dt;

      if (p.edgeMode === 'fall') {
        // No borders: gravity carries particles straight out of the display; remove
        // once the whole sprite has left the overlay.
        if (
          p.x + p.half < 0 ||
          p.x - p.half > viewWidth ||
          p.y + p.half < 0 ||
          p.y - p.half > viewHeight
        ) {
          removeParticle(i);
          continue;
        }
      } else {
        const floor = floorY - p.half;
        const leftWall = p.half;
        const rightWall = viewWidth - p.half;
        const topWall = p.half;

        if (p.x < leftWall) {
          p.x = leftWall;
          if (p.vx < 0) p.vx = -p.vx * WALL_RESTITUTION;
        } else if (p.x > rightWall) {
          p.x = rightWall;
          if (p.vx > 0) p.vx = -p.vx * WALL_RESTITUTION;
        }

        if (p.y < topWall) {
          p.y = topWall;
          if (p.vy < 0) {
            p.vy = -p.vy * WALL_RESTITUTION;
            p.omega *= 0.78;
          }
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
      }
    } else {
      // Grounded: slide to a stop and settle toward the nearest quarter turn.
      const floor = floorY - p.half;
      const leftWall = p.half;
      const rightWall = viewWidth - p.half;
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

function createFoodElement(food: FoodId): SVGSVGElement {
  const holder = document.createElement('div');
  holder.innerHTML = renderFoodSvg(food, 'chip');
  const el = holder.firstElementChild as SVGSVGElement;
  el.classList.add('piglet', 'burst-food');
  return el;
}

function spawnBurstShockwave(x: number, y: number): void {
  const ring = document.createElement('div');
  ring.className = 'lp-burst-ring';
  ring.style.left = `${x.toFixed(1)}px`;
  ring.style.top = `${y.toFixed(1)}px`;
  stage.appendChild(ring);
  const ringAnim = ring.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.28)', opacity: 0.94 },
      { transform: 'translate(-50%, -50%) scale(2.15)', opacity: 0 },
    ],
    { duration: 420, easing: 'cubic-bezier(0.14, 0.78, 0.25, 1)', fill: 'forwards' },
  );
  ringAnim.finished.then(() => ring.remove(), () => ring.remove());

  const colors = ['#fff2c2', '#ffc668', '#ff9452', '#ffe08a'];
  for (let i = 0; i < 12; i += 1) {
    const spark = document.createElement('div');
    spark.className = 'lp-particle';
    const size = rand(4, 8.5);
    spark.style.width = `${size.toFixed(1)}px`;
    spark.style.height = `${size.toFixed(1)}px`;
    spark.style.left = `${x.toFixed(1)}px`;
    spark.style.top = `${y.toFixed(1)}px`;
    spark.style.background = colors[i % colors.length];
    stage.appendChild(spark);
    const angle = (i / 12) * Math.PI * 2 + rand(-0.22, 0.22);
    const dist = rand(52, 148);
    const sparkAnim = spark.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        {
          transform: `translate(calc(-50% + ${(Math.cos(angle) * dist).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * dist + 16).toFixed(1)}px)) scale(0.2)`,
          opacity: 0,
        },
      ],
      { duration: rand(340, 520), easing: 'cubic-bezier(0.12, 0.72, 0.28, 1)', fill: 'forwards' },
    );
    sparkAnim.finished.then(() => spark.remove(), () => spark.remove());
  }
}

function spawn(payload: EffectsBurstPayload): void {
  const { origin, mode, facing, foods, foodRatio, edgeMode } = payload;
  viewWidth = payload.width;
  viewHeight = payload.height;
  floorY = clamp(payload.floorY, 0, viewHeight);

  const originX = clamp(origin.x, 0, viewWidth);
  const originY = clamp(origin.y, 0, viewHeight);
  spawnBurstShockwave(originX, originY);
  const count = Math.floor(rand(MIN_PER_BURST, MAX_PER_BURST + 1));
  const mixedFoods = foods.length > 0 ? foods : [];
  const ratio = Math.min(100, Math.max(0, foodRatio));
  const extraFoodCount = mixedFoods.length > 0 ? Math.round((count * ratio) / 100) : 0;

  while (
    particles.length + count + extraFoodCount > MAX_PARTICLES &&
    particles.length > 0
  ) {
    evictOldest();
  }

  const pigletProto = template.content.firstElementChild;
  if (!pigletProto) return;

  for (let i = 0; i < count + extraFoodCount; i += 1) {
    const isFood = i >= count;
    const food = isFood ? mixedFoods[Math.floor(Math.random() * mixedFoods.length)] : null;
    // One decimal so the CSS width matches the physics extent exactly.
    const size =
      Math.round(
        (isFood
          ? rand(36, 68)
          : rand(MIN_PIGLET_SIZE, MAX_PIGLET_SIZE)) * 10,
      ) / 10;
    // Pig feet sit at ~0.9 of the 128 viewBox; food artwork is centered in its viewBox.
    const half = size * (isFood ? 0.46 : 0.4);
    const velocity = sampleVelocity(mode, facing);
    const originSpread = mode === 'forward' ? 1.8 : 1;
    const x = clamp(originX + rand(-6 * originSpread, 6 * originSpread), half, Math.max(half, viewWidth - half));
    const y = clamp(originY + rand(-8 * originSpread, 4 * originSpread), 0, Math.max(0, floorY - half));

    const el = food ? createFoodElement(food) : (pigletProto.cloneNode(true) as SVGSVGElement);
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
      life: edgeMode === 'fall' ? rand(5, 7) : rand(2.2, 3.8),
      squash: 0,
      resting: false,
      edgeMode,
    };
    applyTransform(particle);
    stage.appendChild(el);
    particles.push(particle);
  }

  startLoop();
}

/* ---------- 金太阳: warm full-screen glow + gratitude emoji crowd ---------- */

const SUN_EMOJI_FONT =
  '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", "Twemoji Mozilla", sans-serif';

let sunRoot: HTMLElement | null = null;
let sunTimers: number[] = [];

function clearSunTimers(): void {
  for (const id of sunTimers) window.clearTimeout(id);
  sunTimers = [];
}

function clearSunFx(): void {
  clearSunTimers();
  sunRoot?.remove();
  sunRoot = null;
}

function scheduleSunTimers(root: HTMLElement, durationMs: number): void {
  const duration = Math.max(900, durationMs);
  const fadeAt = Math.max(350, duration - 520);
  sunTimers.push(
    window.setTimeout(() => {
      if (sunRoot === root) root.classList.add('leaving');
    }, fadeAt),
  );
  sunTimers.push(
    window.setTimeout(() => {
      if (sunRoot === root) clearSunFx();
    }, duration + 120),
  );
}

function startSunFx(payload: EffectsSunPayload): void {
  const sunX = `${(payload.origin.x / payload.width) * 100}%`;
  const sunY = `${(payload.origin.y / payload.height) * 100}%`;
  const sunBottom = `${Math.max(8, payload.height - payload.floorY + 6)}px`;
  // A long (song-length) 金太阳 renews during playback: extend the live crowd instead of
  // rebuilding it, so the glow/fans do not flash every renew tick.
  if (sunRoot && sunRoot.isConnected) {
    clearSunTimers();
    sunRoot.classList.remove('leaving');
    sunRoot.style.setProperty('--sun-x', sunX);
    sunRoot.style.setProperty('--sun-y', sunY);
    sunRoot.style.setProperty('--sun-bottom', sunBottom);
    scheduleSunTimers(sunRoot, payload.durationMs);
    return;
  }
  clearSunFx();
  const root = document.createElement('div');
  root.className = 'sun-fx';
  root.style.setProperty('--sun-x', sunX);
  root.style.setProperty('--sun-y', sunY);
  root.style.setProperty('--sun-bottom', sunBottom);

  const glow = document.createElement('div');
  glow.className = 'sun-glow';

  const crowd = document.createElement('div');
  crowd.className = 'sun-crowd';
  const width = Math.max(320, payload.width);
  const rows: Array<{ cls: string; count: number; size: [number, number]; delay: number }> = [
    { cls: 'sun-row-back', count: Math.max(6, Math.min(14, Math.round(width / 156))), size: [28, 35], delay: 80 },
    { cls: 'sun-row-front', count: Math.max(7, Math.min(17, Math.round(width / 126))), size: [36, 46], delay: 0 },
  ];

  for (const row of rows) {
    const rowEl = document.createElement('div');
    rowEl.className = `sun-row ${row.cls}`;
    const span = Math.max(1, row.count - 1);
    for (let i = 0; i < row.count; i += 1) {
      const fan = document.createElement('span');
      fan.className = 'sun-fan';
      const size = row.size[0] + Math.random() * (row.size[1] - row.size[0]);
      // Spread wave smoothly across the full display width within ~460ms so right-side fans
      // arrive well before peak glow and stay up long enough before the 3.2s fade-out.
      const waveOffset = (i / span) * 320;
      const delay = row.delay + waveOffset + Math.random() * 55;
      fan.style.setProperty('--d', `${Math.round(delay)}ms`);
      fan.style.fontSize = `${size.toFixed(1)}px`;
      fan.style.setProperty('--tilt', `${(Math.random() * 10 - 5).toFixed(1)}deg`);
      fan.style.setProperty('--sway', `${(0.8 + Math.random() * 0.36).toFixed(2)}s`);
      fan.style.fontFamily = SUN_EMOJI_FONT;

      const hands = document.createElement('span');
      hands.className = 'sun-hands';
      const handL = document.createElement('span');
      handL.className = 'sun-hand sun-hand-l';
      handL.appendChild(createBundledEmojiNode('hand_splayed', 'sun-hand-glyph'));
      const handR = document.createElement('span');
      handR.className = 'sun-hand sun-hand-r';
      handR.appendChild(createBundledEmojiNode('hand_splayed', 'sun-hand-glyph'));
      hands.append(handL, handR);
      const cry = document.createElement('span');
      cry.className = 'sun-cry';
      cry.appendChild(createBundledEmojiNode('loudly_crying', 'sun-cry-glyph'));
      fan.append(hands, cry);
      rowEl.appendChild(fan);
    }
    crowd.appendChild(rowEl);
  }

  root.append(glow, crowd);
  stage.appendChild(root);
  sunRoot = root;
  scheduleSunTimers(root, payload.durationMs);
}

preloadBundledEmojis();
const longPressFx = createLongPressFx(stage, template);
const newYearRain = createNewYearRain(stage);
window.effects.onBurst(spawn);
window.effects.onAim((payload) => longPressFx.setAim(payload));
window.effects.onExecute((payload) => longPressFx.execute(payload));
window.effects.onClearMeepo(() => longPressFx.clearMeepo());
window.effects.onSun((payload) => {
  if (payload) startSunFx(payload);
  else clearSunFx();
});
window.effects.onNewYearRain((active) => {
  if (active) newYearRain.start();
  else newYearRain.stop();
});
window.addEventListener('pagehide', () => {
  if (rafId !== 0) cancelAnimationFrame(rafId);
  rafId = 0;
  for (const p of particles) p.el.remove();
  particles = [];
  clearSunFx();
  newYearRain.stop();
  longPressFx.dispose();
});
