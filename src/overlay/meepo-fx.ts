/**
 * Pure DOM/SVG overlay engine for the "群殴（米波）" (`meepo`) long-press mode.
 *
 * Strict constraints:
 * - Clones existing pig SVG template at the real pig's on-screen size (1..5 clones), no bitmaps.
 * - Actor 0 is the real pig window (animated by main); actors 1..N are the summoned clones.
 * - Clones show Gopher white eyes + buck teeth only (`.lp-meepo-gopher`); `.expr-symbol-gopher`
 *   is never emitted and explicitly hidden via CSS.
 * - Exact timing driven by shared `meepoHitSchedule` so audio and visuals stay on-beat.
 * - Layer order (bottom -> top): mounds/dust -> clones -> sandbag -> stacked rope nets / starbursts.
 * - Hard caps: active starbursts <= 2, active dust puffs <= 2; cleanup <= 300ms; 0 leftover DOM.
 */

import type { EffectsExecutePayload } from '../preload/effects';
import { WEB_RINGS_FULL, buildSpiderWeb } from './net-fx';
import {
  MEEPO_HIT_FX_MS,
  MEEPO_HIT_JUMP_MS,
  MEEPO_NET_TIGHTEN_MS,
  clampMeepoClones,
  meepoFightLayout,
  meepoHitSchedule,
} from '../shared/meepo';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_STARBURSTS = 2;
const MAX_DUSTS = 2;

interface Point {
  x: number;
  y: number;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag) as SVGElementTagNameMap[K];
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Update or hide the `meepoClones` orbiting dots inside the aim reticle ring. */
export function updateMeepoAimDots(
  svg: SVGSVGElement,
  groupRef: { current: SVGGElement | null },
  active: boolean,
  tipX: number,
  tipY: number,
  ringRadius: number,
  count: number,
  charge: number,
  ready: boolean,
): void {
  if (!active) {
    if (groupRef.current) groupRef.current.style.display = 'none';
    return;
  }
  const safeCount = clampMeepoClones(count);
  let group = groupRef.current;
  if (!group) {
    group = svgEl('g', { class: 'aim-meepo-dots' });
    svg.appendChild(group);
    groupRef.current = group;
  }
  group.style.display = '';
  const needed = safeCount;
  while (group.childElementCount < needed) {
    group.appendChild(svgEl('circle', { class: 'aim-meepo-dot' }));
  }
  while (group.childElementCount > needed) {
    group.lastElementChild?.remove();
  }
  const safeCharge = clamp(charge, 0, 1);
  const dotRadius = Math.max(2.6, 3.6 - 0.6 * safeCharge);
  const orbitR = Math.max(8, ringRadius * (0.76 - 0.1 * safeCharge));
  const spinOffset = Math.PI / 2 + safeCharge * Math.PI * 0.45;
  for (let i = 0; i < needed; i += 1) {
    const circle = group.children[i] as SVGCircleElement;
    const angle = spinOffset + (i * Math.PI * 2) / needed;
    circle.setAttribute('cx', (tipX + Math.cos(angle) * orbitR).toFixed(1));
    circle.setAttribute('cy', (tipY + Math.sin(angle) * orbitR).toFixed(1));
    circle.setAttribute('r', dotRadius.toFixed(1));
    circle.setAttribute('fill', ready ? '#e8fbff' : '#4ec7e0');
  }
}

/** Build a clone of the existing piglet SVG template; adds Gopher white eyes + buck teeth when enabled. */
function createMeepoClone(
  template: HTMLTemplateElement,
  sizePx: number,
  faceRight: boolean,
  gopherEnabled: boolean,
): SVGSVGElement {
  const proto = template.content.firstElementChild as SVGSVGElement | null;
  const pig = proto
    ? (proto.cloneNode(true) as SVGSVGElement)
    : svgEl('svg', { viewBox: '0 0 128 128' });
  pig.classList.remove('piglet');
  pig.classList.add('lp-meepo-pig');
  pig.style.width = `${sizePx.toFixed(1)}px`;
  pig.style.height = `${sizePx.toFixed(1)}px`;
  if (faceRight) pig.classList.add('is-right');

  if (!gopherEnabled) return pig;

  pig.classList.add('lp-meepo-gopher');

  // Hide the default dot eyes so only Gopher white eyes show.
  pig.querySelectorAll('ellipse').forEach((ellipse) => {
    const cx = Number(ellipse.getAttribute('cx'));
    if (Math.abs(cx - 52.65) < 0.5 || Math.abs(cx - 22.84) < 0.5) {
      ellipse.classList.add('lp-meepo-normal-eye');
    }
  });

  // Insert Gopher white eyes behind the pink snout path.
  const gopherEyes = svgEl('g', {
    class: 'expr-layer expr-gopher-eyes',
    'data-expr': 'gopher',
    'aria-hidden': 'true',
  });
  gopherEyes.append(
    svgEl('circle', { cx: 23.2, cy: 58.8, r: 7.6, fill: '#ffffff' }),
    svgEl('ellipse', { cx: 20.8, cy: 61.0, rx: 2.5, ry: 2.7, fill: '#2d2d2b' }),
    svgEl('circle', { cx: 52.0, cy: 64.6, r: 8.2, fill: '#ffffff' }),
    svgEl('ellipse', { cx: 55.0, cy: 63.2, rx: 2.7, ry: 2.9, fill: '#2d2d2b' }),
  );
  const snoutPath = pig.querySelector('path[fill="#ff7d86"]');
  if (snoutPath) pig.insertBefore(gopherEyes, snoutPath);
  else pig.appendChild(gopherEyes);

  // Append Gopher hamster buck teeth peeking beneath the snout.
  const gopherTeeth = svgEl('g', {
    class: 'expr-layer expr-gopher-teeth',
    'data-expr': 'gopher',
    'aria-hidden': 'true',
  });
  const teethInner = svgEl('g', { transform: 'translate(29.6 87.2) rotate(11.4)' });
  teethInner.append(
    svgEl('path', {
      d: 'M-4.8 -0.6 H-0.55 V5.2 A1.7 1.7 0 0 1 -2.25 6.9 H-3.1 A1.7 1.7 0 0 1 -4.8 5.2 Z',
      fill: '#ffffff',
    }),
    svgEl('path', {
      d: 'M0.55 -0.6 H4.8 V5.2 A1.7 1.7 0 0 1 3.1 6.9 H2.25 A1.7 1.7 0 0 1 0.55 5.2 Z',
      fill: '#ffffff',
    }),
  );
  gopherTeeth.appendChild(teethInner);
  pig.appendChild(gopherTeeth);

  return pig;
}

/** Pure SVG dirt mound + 3 crack lines (~46px wide). */
function createMoundSvg(): SVGSVGElement {
  const svg = svgEl('svg', {
    class: 'lp-meepo-mound',
    viewBox: '0 0 56 26',
    'aria-hidden': 'true',
  });
  svg.append(
    svgEl('path', {
      d: 'M 4 21 Q 10 9 28 8 Q 46 9 52 21 Z',
      fill: '#b58d63',
      stroke: '#6b4c30',
      'stroke-width': 1.8,
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: 'M 14 21 Q 20 13 28 12 Q 36 13 42 21',
      fill: 'none',
      stroke: '#d6b38b',
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      opacity: 0.75,
    }),
    svgEl('path', { d: 'M 2 22 L 10 20 M 46 20 L 54 22 M 26 22 L 30 18', fill: 'none', stroke: '#5d4026', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
  );
  return svg;
}

/** Pure SVG small sandbag (~46px tall): beige cloth `#d8b98c`, outline `#8a6a45`, rope tie + base. */
function createSandbagSvg(heightPx: number): SVGSVGElement {
  const widthPx = heightPx * 0.78;
  const svg = svgEl('svg', {
    class: 'lp-meepo-sandbag',
    viewBox: '0 0 40 50',
    'aria-hidden': 'true',
  });
  svg.style.width = `${widthPx.toFixed(1)}px`;
  svg.style.height = `${heightPx.toFixed(1)}px`;
  svg.append(
    // Flat base shadow
    svgEl('ellipse', { cx: 20, cy: 46, rx: 14, ry: 3.5, fill: 'rgba(42, 28, 16, 0.35)' }),
    // Wooden/sand base plate
    svgEl('rect', { x: 8, y: 41.5, width: 24, height: 4.5, rx: 2, fill: '#b8956a', stroke: '#6f5232', 'stroke-width': 1.4 }),
    // Tied neck tuft
    svgEl('path', {
      d: 'M 16 11 L 12 4 Q 16 6.5 20 3.5 Q 24 6.5 28 4 L 24 11 Z',
      fill: '#d8b98c',
      stroke: '#8a6a45',
      'stroke-width': 1.6,
      'stroke-linejoin': 'round',
    }),
    // Main cloth sack body
    svgEl('path', {
      d: 'M 15 11 Q 6.5 18 7.5 34 Q 8.5 42.5 20 42.5 Q 31.5 42.5 32.5 34 Q 33.5 18 25 11 Z',
      fill: '#d8b98c',
      stroke: '#8a6a45',
      'stroke-width': 2.0,
      'stroke-linejoin': 'round',
    }),
    // Subtle cloth highlight
    svgEl('path', {
      d: 'M 12.5 19 Q 11.5 28 13 35',
      fill: 'none',
      stroke: '#f0dbc0',
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.72,
    }),
    // Subtle stitch / cross patch
    svgEl('path', {
      d: 'M 22 25 L 27 30 M 27 25 L 22 30',
      fill: 'none',
      stroke: '#8a6a45',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
      opacity: 0.55,
    }),
    // Tie rope around neck
    svgEl('path', {
      d: 'M 13.5 11.5 Q 20 14 26.5 11.5',
      fill: 'none',
      stroke: '#704f2c',
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: 'M 14 11.5 Q 20 13.6 26 11.5',
      fill: 'none',
      stroke: '#e3c79e',
      'stroke-width': 1.1,
      'stroke-linecap': 'round',
    }),
  );
  return svg;
}

/** Flat open spider-web net: radial spokes + polygonal rings + braided rope rim (shared with net mode). */
function createSpiderWebNetSvg(diameterPx: number, rotateDeg: number): SVGSVGElement {
  const size = Math.max(56, Math.round(diameterPx));
  const svg = svgEl('svg', {
    class: 'lp-meepo-net',
    viewBox: `0 0 ${size} ${size}`,
    'aria-hidden': 'true',
  });
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.style.setProperty('--net-rot', `${rotateDeg.toFixed(1)}deg`);
  const radius = Math.max(16, size / 2 - 5);
  const web = buildSpiderWeb(radius, WEB_RINGS_FULL, 'lp-meepo-web');
  web.setAttribute('transform', `translate(${(size / 2).toFixed(1)} ${(size / 2).toFixed(1)})`);
  svg.appendChild(web);
  return svg;
}

/** Crisp comic hit starburst SVG (dark underlay stroke + bright yellow-white core). */
function createStarburstSvg(sizePx: number): SVGSVGElement {
  const svg = svgEl('svg', {
    class: 'lp-meepo-star',
    viewBox: '0 0 40 40',
    'aria-hidden': 'true',
  });
  svg.style.width = `${sizePx.toFixed(1)}px`;
  svg.style.height = `${sizePx.toFixed(1)}px`;
  const points = '20,2 24.4,13.6 36.8,11 28.4,20 36.8,29 24.4,26.4 20,38 15.6,26.4 3.2,29 11.6,20 3.2,11 15.6,13.6';
  svg.append(
    svgEl('polygon', {
      points,
      fill: '#fff3a8',
      stroke: 'rgba(38, 22, 10, 0.72)',
      'stroke-width': 3.2,
      'stroke-linejoin': 'round',
      'paint-order': 'stroke fill',
    }),
    svgEl('circle', { cx: 20, cy: 20, r: 5.4, fill: '#ff8a3d' }),
    svgEl('circle', { cx: 20, cy: 20, r: 2.8, fill: '#ffffff' }),
  );
  return svg;
}

export interface ActiveMeepoSession {
  cancel(): void;
}

let activeSession: ActiveMeepoSession | null = null;

/** Immediately cancel and remove any running meepo overlay DOM. */
export function clearMeepoFx(): void {
  const s = activeSession;
  activeSession = null;
  s?.cancel();
}

export function runMeepoFx(
  fxLayer: HTMLElement,
  template: HTMLTemplateElement,
  payload: EffectsExecutePayload,
  registerCleanup: (fn: () => void) => () => void,
): void {
  // Single active session guarantee: wipe any previous meepo DOM before starting a new one.
  clearMeepoFx();

  const cloneCount = clampMeepoClones(payload.count);
  const gopherEnabled = payload.gopher !== false;
  // Shared arena layout: actor 0 is the real pig window, actors 1..cloneCount are the clones.
  const layout = meepoFightLayout(
    cloneCount,
    payload.unit,
    { x: 0, y: 0, width: payload.width, height: payload.height },
    payload.target,
  );
  const { center, cloneSize, ringRadius } = layout;
  const attackerCount = layout.actors.length;
  const schedule = meepoHitSchedule(attackerCount, payload.charge, payload.durationMs);

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-meepo';
  layer.dataset.clones = String(cloneCount);
  layer.dataset.gopher = String(gopherEnabled);

  // Layer ordering (bottom -> top): mound/dust -> clones -> sandbag -> nets -> starbursts.
  const moundLayer = document.createElement('div');
  moundLayer.className = 'lp-meepo-sublayer lp-meepo-mounds';
  const dustLayer = document.createElement('div');
  dustLayer.className = 'lp-meepo-sublayer lp-meepo-dusts';
  const cloneLayer = document.createElement('div');
  cloneLayer.className = 'lp-meepo-sublayer lp-meepo-clones';
  const bagLayer = document.createElement('div');
  bagLayer.className = 'lp-meepo-sublayer lp-meepo-bag-wrap';
  const netLayer = document.createElement('div');
  netLayer.className = 'lp-meepo-sublayer lp-meepo-nets';
  const topFxLayer = document.createElement('div');
  topFxLayer.className = 'lp-meepo-sublayer lp-meepo-topfx';
  layer.append(moundLayer, dustLayer, cloneLayer, bagLayer, netLayer, topFxLayer);
  fxLayer.appendChild(layer);

  const timers: number[] = [];
  const anims: Animation[] = [];
  const activeStars: Element[] = [];
  const activeDusts: Element[] = [];
  let disposed = false;

  const scheduleAt = (ms: number, fn: () => void): void => {
    const id = window.setTimeout(() => {
      const idx = timers.indexOf(id);
      if (idx >= 0) timers.splice(idx, 1);
      if (!disposed) fn();
    }, Math.max(0, Math.round(ms)));
    timers.push(id);
  };

  const trackAnim = (anim: Animation): Animation => {
    anims.push(anim);
    anim.finished.then(
      () => {
        const idx = anims.indexOf(anim);
        if (idx >= 0) anims.splice(idx, 1);
      },
      () => {
        const idx = anims.indexOf(anim);
        if (idx >= 0) anims.splice(idx, 1);
      },
    );
    return anim;
  };

  const spawnDust = (x: number, y: number, sizePx = cloneSize * 0.2): void => {
    while (activeDusts.length >= MAX_DUSTS) {
      activeDusts.shift()?.remove();
    }
    const dust = document.createElement('div');
    dust.className = 'lp-meepo-dust';
    dust.style.width = `${sizePx.toFixed(1)}px`;
    dust.style.height = `${(sizePx * 0.72).toFixed(1)}px`;
    dust.style.left = `${x.toFixed(1)}px`;
    dust.style.top = `${y.toFixed(1)}px`;
    dustLayer.appendChild(dust);
    activeDusts.push(dust);
    const anim = trackAnim(
      dust.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0.9 },
          { transform: 'translate(-50%, -62%) scale(1.28)', opacity: 0 },
        ],
        { duration: MEEPO_HIT_FX_MS, easing: 'ease-out', fill: 'forwards' },
      ),
    );
    anim.finished.then(
      () => {
        dust.remove();
        const idx = activeDusts.indexOf(dust);
        if (idx >= 0) activeDusts.splice(idx, 1);
      },
      () => dust.remove(),
    );
  };

  const spawnStar = (x: number, y: number): void => {
    while (activeStars.length >= MAX_STARBURSTS) {
      activeStars.shift()?.remove();
    }
    const star = createStarburstSvg(Math.max(32, Math.round(cloneSize * 0.26)));
    star.style.left = `${x.toFixed(1)}px`;
    star.style.top = `${y.toFixed(1)}px`;
    topFxLayer.appendChild(star);
    activeStars.push(star);
    const anim = trackAnim(
      star.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.35) rotate(-18deg)', opacity: 1 },
          { transform: 'translate(-50%, -50%) scale(1.18) rotate(12deg)', opacity: 0.95, offset: 0.45 },
          { transform: 'translate(-50%, -50%) scale(0.75) rotate(24deg)', opacity: 0 },
        ],
        { duration: MEEPO_HIT_FX_MS, easing: 'ease-out', fill: 'forwards' },
      ),
    );
    anim.finished.then(
      () => {
        star.remove();
        const idx = activeStars.indexOf(star);
        if (idx >= 0) activeStars.splice(idx, 1);
      },
      () => star.remove(),
    );
  };

  // Sandbag at target point, scaled with the same-size clones.
  const bagHeight = Math.max(34, Math.round(cloneSize * 0.3));
  const bag = createSandbagSvg(bagHeight);
  bag.style.left = `${center.x.toFixed(1)}px`;
  bag.style.top = `${center.y.toFixed(1)}px`;
  bagLayer.appendChild(bag);
  trackAnim(
    bag.animate(
      [
        { transform: 'translate(-50%, -55%) scale(0.55, 0.4)', opacity: 0 },
        { transform: 'translate(-50%, -55%) scale(1.06, 0.94)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%, -55%) scale(1, 1)', opacity: 1 },
      ],
      { duration: 140, easing: 'ease-out', fill: 'forwards' },
    ),
  );

  // Actor ring from the shared layout: index 0 is the real pig (animated in main), 1.. are clones.
  interface FightActor {
    index: number;
    pos: Point;
    dirToBag: Point;
    faceRight: boolean;
    mound?: SVGSVGElement;
    mover?: HTMLDivElement;
    pig?: SVGSVGElement;
  }
  const actors: FightActor[] = layout.actors.map((placement) => ({
    index: placement.index,
    pos: { x: placement.x, y: placement.y },
    dirToBag: { x: placement.dirX, y: placement.dirY },
    faceRight: placement.faceRight,
  }));
  const landedNets: SVGSVGElement[] = [];

  for (let i = 1; i < actors.length; i += 1) {
    const actor = actors[i];
    const pos = actor.pos;
    const faceRight = actor.faceRight;
    const cloneIndex = i - 1;

    const mound = createMoundSvg();
    mound.style.width = `${(cloneSize * 0.42).toFixed(1)}px`;
    mound.style.height = `${(cloneSize * 0.2).toFixed(1)}px`;
    mound.style.left = `${pos.x.toFixed(1)}px`;
    mound.style.top = `${(pos.y + cloneSize * 0.38).toFixed(1)}px`;
    moundLayer.appendChild(mound);
    trackAnim(
      mound.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.15, 0.2)', opacity: 0 },
          { transform: 'translate(-50%, -50%) scale(1.06, 1.0)', opacity: 1 },
          { transform: 'translate(-50%, -50%) scale(1, 1)', opacity: 1 },
        ],
        { duration: schedule.moundMs, easing: 'ease-out', fill: 'forwards' },
      ),
    );

    const slot = document.createElement('div');
    slot.className = 'lp-meepo-slot';
    slot.style.left = `${pos.x.toFixed(1)}px`;
    slot.style.top = `${pos.y.toFixed(1)}px`;
    slot.style.width = `${(cloneSize * 1.18).toFixed(1)}px`;
    slot.style.height = `${(cloneSize * 1.18).toFixed(1)}px`;

    const mover = document.createElement('div');
    mover.className = 'lp-meepo-mover';
    mover.style.transform = 'translateY(100%)';

    const pig = createMeepoClone(template, cloneSize, faceRight, gopherEnabled);
    mover.appendChild(pig);
    slot.appendChild(mover);
    cloneLayer.appendChild(slot);

    actor.mound = mound;
    actor.mover = mover;
    actor.pig = pig;

    // Staggered emergence from underground.
    const emergeAt = schedule.moundMs + cloneIndex * schedule.emergeStaggerMs;
    scheduleAt(emergeAt, () => {
      const wobble = faceRight ? 3.5 : -3.5;
      trackAnim(
        mover.animate(
          [
            { transform: 'translateY(100%) rotate(0deg)', opacity: 0.9 },
            { transform: `translateY(-4%) rotate(${wobble.toFixed(1)}deg)`, opacity: 1, offset: 0.72 },
            { transform: 'translateY(0%) rotate(0deg)', opacity: 1 },
          ],
          { duration: schedule.emergeDurationMs, easing: 'cubic-bezier(0.2, 0.82, 0.25, 1)', fill: 'forwards' },
        ),
      );
      // Once above ground, allow unclipped attack lunges toward the sandbag.
      scheduleAt(schedule.emergeDurationMs + 5, () => {
        slot.style.overflow = 'visible';
      });
      // Shrink mound briefly after the clone clears it.
      scheduleAt(schedule.emergeDurationMs + 20, () => {
        trackAnim(
          mound.animate(
            [
              { transform: 'translate(-50%, -50%) scale(1, 1)', opacity: 1 },
              { transform: 'translate(-50%, -50%) scale(0.35, 0.15)', opacity: 0 },
            ],
            { duration: 120, easing: 'ease-in', fill: 'forwards' },
          ),
        );
      });
    });
  }

  // Round-robin rope-net throws: the real pig and clones whip nets from their tails in a high arc onto the sandbag.
  const netDiameter = Math.max(76, Math.round(cloneSize * 0.78));
  for (const netEvent of schedule.netEvents) {
    const actor = actors[netEvent.actorIndex];
    if (!actor) continue;
    const netAt = netEvent.atMs;
    const netRot =
      (netEvent.actorIndex - (attackerCount - 1) / 2) * 18 +
      (netEvent.index % 2 === 0 ? -6 : 6) +
      netEvent.round * 12;
    scheduleAt(netAt, () => {
      // Launch from the pig's curly tail (right side when facing left, left side when facing right).
      const tailX = actor.pos.x + (actor.faceRight ? -0.36 : 0.36) * cloneSize;
      const tailY = actor.pos.y - 0.25 * cloneSize;
      const startDx = tailX - center.x;
      const startDy = tailY - center.y;
      const ctrlX = (tailX + center.x) * 0.5;
      const ctrlY = Math.min(tailY, center.y) - cloneSize * 0.42;
      // Midpoint along the quadratic arc (t = 0.5): 0.25*P0 + 0.5*P1 + 0.25*P2
      const midDx = 0.25 * tailX + 0.5 * ctrlX + 0.25 * center.x - center.x;
      const midDy = 0.25 * tailY + 0.5 * ctrlY + 0.25 * center.y - center.y;

      // Subtle tail-whip kick on clone actors as they fling the net.
      if (actor.mover) {
        const kickTilt = actor.faceRight ? -9 : 9;
        trackAnim(
          actor.mover.animate(
            [
              { transform: 'translate(0px, 0px) rotate(0deg)' },
              { transform: `translate(0px, -4px) rotate(${kickTilt}deg)`, offset: 0.4 },
              { transform: 'translate(0px, 0px) rotate(0deg)' },
            ],
            { duration: 150, easing: 'ease-out', fill: 'none' },
          ),
        );
      }

      // Brief curved motion arc trail from the tail to the sandbag so the throw reads unmistakably.
      const pad = 16;
      const minX = Math.min(tailX, ctrlX, center.x) - pad;
      const minY = Math.min(tailY, ctrlY, center.y) - pad;
      const maxX = Math.max(tailX, ctrlX, center.x) + pad;
      const maxY = Math.max(tailY, ctrlY, center.y) + pad;
      const trailW = Math.max(24, maxX - minX);
      const trailH = Math.max(24, maxY - minY);
      const trailSvg = svgEl('svg', {
        class: 'lp-meepo-net-trail',
        viewBox: `0 0 ${trailW.toFixed(1)} ${trailH.toFixed(1)}`,
        'aria-hidden': 'true',
      });
      trailSvg.style.left = `${minX.toFixed(1)}px`;
      trailSvg.style.top = `${minY.toFixed(1)}px`;
      trailSvg.style.width = `${trailW.toFixed(1)}px`;
      trailSvg.style.height = `${trailH.toFixed(1)}px`;
      const arcD = `M ${(tailX - minX).toFixed(1)} ${(tailY - minY).toFixed(1)} Q ${(ctrlX - minX).toFixed(1)} ${(ctrlY - minY).toFixed(1)} ${(center.x - minX).toFixed(1)} ${(center.y - minY).toFixed(1)}`;
      trailSvg.append(
        svgEl('path', {
          d: arcD,
          fill: 'none',
          stroke: 'rgba(38, 22, 10, 0.55)',
          'stroke-width': 5.2,
          'stroke-linecap': 'round',
          'stroke-dasharray': '7 6',
        }),
        svgEl('path', {
          d: arcD,
          fill: 'none',
          stroke: '#f5cb7a',
          'stroke-width': 2.6,
          'stroke-linecap': 'round',
          'stroke-dasharray': '7 6',
        }),
      );
      netLayer.appendChild(trailSvg);
      const trailAnim = trackAnim(
        trailSvg.animate(
          [
            { opacity: 0 },
            { opacity: 0.92, offset: 0.25 },
            { opacity: 0.78, offset: 0.72 },
            { opacity: 0 },
          ],
          { duration: schedule.netFlightMs + 130, easing: 'ease-out', fill: 'forwards' },
        ),
      );
      trailAnim.finished.then(
        () => trailSvg.remove(),
        () => trailSvg.remove(),
      );

      const net = createSpiderWebNetSvg(netDiameter, netRot);
      net.style.left = `${center.x.toFixed(1)}px`;
      net.style.top = `${center.y.toFixed(1)}px`;
      netLayer.appendChild(net);
      const spinDir = actor.faceRight ? 1 : -1;
      trackAnim(
        net.animate(
          [
            {
              transform: `translate(calc(-50% + ${startDx.toFixed(1)}px), calc(-50% + ${startDy.toFixed(1)}px)) scale(0.38) rotate(${(netRot - 120 * spinDir).toFixed(1)}deg)`,
              opacity: 0.88,
            },
            {
              transform: `translate(calc(-50% + ${midDx.toFixed(1)}px), calc(-50% + ${midDy.toFixed(1)}px)) scale(0.96) rotate(${(netRot - 34 * spinDir).toFixed(1)}deg)`,
              opacity: 1,
              offset: 0.5,
            },
            {
              transform: `translate(-50%, -50%) scale(1.16) rotate(${netRot.toFixed(1)}deg)`,
              opacity: 1,
              offset: 0.86,
            },
            {
              transform: `translate(-50%, -50%) scale(1) rotate(${netRot.toFixed(1)}deg)`,
              opacity: 0.95,
            },
          ],
          { duration: schedule.netFlightMs, easing: 'cubic-bezier(0.22, 0.74, 0.3, 1)', fill: 'forwards' },
        ),
      );

      // Snappy landing ring pulse + sandbag squash right as the net slaps down.
      scheduleAt(schedule.netFlightMs, () => {
        landedNets.push(net);
        const ring = document.createElement('div');
        ring.className = 'lp-meepo-net-ring';
        ring.style.width = `${netDiameter}px`;
        ring.style.height = `${netDiameter}px`;
        ring.style.left = `${center.x.toFixed(1)}px`;
        ring.style.top = `${center.y.toFixed(1)}px`;
        topFxLayer.appendChild(ring);
        const ringAnim = trackAnim(
          ring.animate(
            [
              { transform: 'translate(-50%, -50%) scale(0.62)', opacity: 0.95 },
              { transform: 'translate(-50%, -50%) scale(1.26)', opacity: 0 },
            ],
            { duration: 200, easing: 'ease-out', fill: 'forwards' },
          ),
        );
        ringAnim.finished.then(
          () => ring.remove(),
          () => ring.remove(),
        );
        trackAnim(
          bag.animate(
            [
              { transform: 'translate(-50%, -55%) scale(1, 1)' },
              { transform: 'translate(-50%, -53%) scale(1.12, 0.86)', offset: 0.45 },
              { transform: 'translate(-50%, -55%) scale(1, 1)' },
            ],
            { duration: 130, easing: 'ease-out', fill: 'none' },
          ),
        );
      });
    });
  }

  // Synchronized beating loop strictly following `meepoHitSchedule`.
  for (const hit of schedule.hits) {
    scheduleAt(hit.atMs, () => {
      const actor = actors[hit.actorIndex];
      if (!actor) return;
      const lungeDist = ringRadius * 0.28 + (hit.index % 3) * cloneSize * 0.045;
      const lx = actor.dirToBag.x * lungeDist;
      const ly = actor.dirToBag.y * lungeDist;
      // The real pig's window lunges in main on the same beat; clones animate here.
      if (actor.mover) {
        const tilt = actor.faceRight ? 8 : -8;
        trackAnim(
          actor.mover.animate(
            [
              { transform: 'translate(0px, 0px) rotate(0deg)' },
              { transform: `translate(${lx.toFixed(1)}px, ${(ly - 4).toFixed(1)}px) rotate(${tilt}deg)`, offset: 0.42 },
              { transform: 'translate(0px, 0px) rotate(0deg)' },
            ],
            { duration: MEEPO_HIT_JUMP_MS, easing: 'cubic-bezier(0.2, 0.85, 0.35, 1)', fill: 'none' },
          ),
        );
      }

      // Impact feedback at lunge apex.
      scheduleAt(55, () => {
        const pushX = actor.dirToBag.x * 5.5;
        const pushY = actor.dirToBag.y * 2.5;
        const bagTilt = actor.dirToBag.x >= 0 ? 11 : -11;
        trackAnim(
          bag.animate(
            [
              { transform: 'translate(-50%, -55%) scale(1, 1) rotate(0deg)' },
              {
                transform: `translate(calc(-50% + ${pushX.toFixed(1)}px), calc(-55% + ${pushY.toFixed(1)}px)) scale(1.18, 0.8) rotate(${bagTilt}deg)`,
                offset: 0.38,
              },
              { transform: 'translate(-50%, -55%) scale(1, 1) rotate(0deg)' },
            ],
            { duration: 150, easing: 'ease-out', fill: 'none' },
          ),
        );
        // Stacked nets jitter & tighten slightly on each blow.
        for (const net of landedNets) {
          const rot = net.style.getPropertyValue('--net-rot') || '0deg';
          trackAnim(
            net.animate(
              [
                { transform: `translate(-50%, -50%) scale(1) rotate(${rot})` },
                { transform: `translate(calc(-50% + ${(pushX * 0.55).toFixed(1)}px), -50%) scale(0.93) rotate(${rot})`, offset: 0.4 },
                { transform: `translate(-50%, -50%) scale(1) rotate(${rot})` },
              ],
              { duration: 130, easing: 'ease-out', fill: 'none' },
            ),
          );
        }
        const hitX = center.x - actor.dirToBag.x * cloneSize * 0.12;
        const hitY = center.y - actor.dirToBag.y * cloneSize * 0.06;
        spawnStar(hitX, hitY);
        spawnDust(center.x + pushX * 1.4, center.y + bagHeight * 0.32, cloneSize * 0.18);
      });
    });
  }

  // Cleanup phase (<= 300ms): tighten all nets, deflate sandbag into 1 dust puff, retract clones.
  scheduleAt(schedule.finishAtMs, () => {
    for (const net of landedNets) {
      const rot = net.style.getPropertyValue('--net-rot') || '0deg';
      trackAnim(
        net.animate(
          [
            { transform: `translate(-50%, -50%) scale(1) rotate(${rot})`, opacity: 0.92 },
            { transform: `translate(-50%, -50%) scale(0.24) rotate(${rot})`, opacity: 0 },
          ],
          { duration: MEEPO_NET_TIGHTEN_MS, easing: 'cubic-bezier(0.4, 0, 0.8, 0.4)', fill: 'forwards' },
        ),
      );
    }
    trackAnim(
      bag.animate(
        [
          { transform: 'translate(-50%, -55%) scale(1, 1)', opacity: 1 },
          { transform: 'translate(-50%, -32%) scale(1.22, 0.25)', opacity: 0.35, offset: 0.6 },
          { transform: 'translate(-50%, -26%) scale(0.6, 0.08)', opacity: 0 },
        ],
        { duration: Math.min(180, schedule.cleanupMs), easing: 'ease-in', fill: 'forwards' },
      ),
    );
    spawnDust(center.x, center.y + bagHeight * 0.18, cloneSize * 0.28);

    let cloneIndex = 0;
    for (const actor of actors) {
      const mover = actor.mover;
      const mound = actor.mound;
      if (!mover || !mound) continue;
      const slot = mover.parentElement;
      if (slot) slot.style.overflow = 'hidden';
      trackAnim(
        mound.animate(
          [
            { transform: 'translate(-50%, -50%) scale(0.35, 0.15)', opacity: 0 },
            { transform: 'translate(-50%, -50%) scale(1, 1)', opacity: 0.95, offset: 0.3 },
            { transform: 'translate(-50%, -50%) scale(0.2, 0.1)', opacity: 0 },
          ],
          { duration: schedule.cleanupMs, easing: 'ease-in-out', fill: 'forwards' },
        ),
      );
      const delay = cloneIndex * 18;
      scheduleAt(delay, () => {
        trackAnim(
          mover.animate(
            [
              { transform: 'translateY(0%)', opacity: 1 },
              { transform: 'translateY(100%)', opacity: 0 },
            ],
            { duration: Math.max(120, schedule.cleanupMs - delay), easing: 'ease-in', fill: 'forwards' },
          ),
        );
      });
      cloneIndex += 1;
    }

    scheduleAt(schedule.cleanupMs + 20, () => {
      cleanup();
    });
  });

  let unregister = (): void => {};
  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    unregister();
    for (const id of timers) window.clearTimeout(id);
    timers.length = 0;
    for (const anim of anims) {
      try {
        anim.cancel();
      } catch {
        // Already cancelled/finished.
      }
    }
    anims.length = 0;
    activeStars.length = 0;
    activeDusts.length = 0;
    layer.remove();
    if (activeSession === session) activeSession = null;
  };
  const session: ActiveMeepoSession = { cancel: cleanup };
  activeSession = session;
  unregister = registerCleanup(cleanup);
}
