/**
 * Pure DOM/SVG overlay engine for the "群殴（米波）" (`meepo`) long-press mode.
 *
 * Choreography ("先网住 → 移动过去 → 忽悠其他分身 → 群殴"):
 * 1. Opening Earthbind net thrown from the real pig's home tail (`payload.origin`) to snare the sandbag.
 * 2. Real pig dashes over to its ring slot (`actors[0]`) while the sandbag sits snared.
 * 3. On arrival (`arriveAtMs`), real pig triggers Poof ("忽悠") teleport circles & cyan flashes summoning clones 1..N.
 * 4. Gang-beat (`meepoHitSchedule`) with directional comic hits and 0.7s round-robin chain-nets.
 * 5. Cleanup (<= 240ms): nets cinch, sandbag deflates, clones Poof out; 0 leftover DOM.
 *
 * Strict constraints:
 * - Clones existing pig SVG template at the real pig's on-screen size (1..5 clones), no bitmaps.
 * - Clones show Gopher white eyes + buck teeth only (`.lp-meepo-gopher`); `.expr-symbol-gopher`
 *   is never emitted and explicitly hidden via CSS.
 * - Hard caps: active starbursts <= 3, active dust puffs <= 3, active hit rings <= 3; cleanup <= 300ms.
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
  meepoOpeningTimeline,
} from '../shared/meepo';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_STARBURSTS = 3;
const MAX_DUSTS = 3;
const MAX_HIT_RINGS = 3;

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

/** Flat Noto-style cyan/gold Poof ("忽悠") ground teleport circle SVG. */
function createPoofCircleSvg(widthPx: number): SVGSVGElement {
  const width = Math.max(54, Math.round(widthPx));
  const height = Math.round(width * 0.52);
  const svg = svgEl('svg', {
    class: 'lp-meepo-poof-circle',
    viewBox: '0 0 100 52',
    'aria-hidden': 'true',
  });
  svg.style.width = `${width}px`;
  svg.style.height = `${height}px`;
  svg.append(
    // Soft cyan arcane pad
    svgEl('ellipse', {
      cx: 50,
      cy: 26,
      rx: 42,
      ry: 19,
      fill: 'rgba(78, 199, 224, 0.24)',
    }),
    // Outer dark ink + cyan teleport ring
    svgEl('ellipse', {
      cx: 50,
      cy: 26,
      rx: 42,
      ry: 19,
      fill: 'none',
      stroke: 'rgba(22, 48, 60, 0.72)',
      'stroke-width': 5.2,
    }),
    svgEl('ellipse', {
      cx: 50,
      cy: 26,
      rx: 42,
      ry: 19,
      fill: 'none',
      stroke: '#4ec7e0',
      'stroke-width': 2.8,
    }),
    // Inner golden-cyan dashed rune ring
    svgEl('ellipse', {
      cx: 50,
      cy: 26,
      rx: 29,
      ry: 12.6,
      fill: 'none',
      stroke: '#fff3a1',
      'stroke-width': 2.2,
      'stroke-dasharray': '9 6',
      'stroke-linecap': 'round',
    }),
    // 4 cardinal rune diamonds
    svgEl('path', { d: 'M 50 4 L 54 7.5 L 50 11 L 46 7.5 Z', fill: '#e8fbff', stroke: 'rgba(22, 48, 60, 0.7)', 'stroke-width': 1.2 }),
    svgEl('path', { d: 'M 50 41 L 54 44.5 L 50 48 L 46 44.5 Z', fill: '#e8fbff', stroke: 'rgba(22, 48, 60, 0.7)', 'stroke-width': 1.2 }),
    svgEl('path', { d: 'M 5 26 L 9.5 23 L 14 26 L 9.5 29 Z', fill: '#fff3a1', stroke: 'rgba(22, 48, 60, 0.7)', 'stroke-width': 1.2 }),
    svgEl('path', { d: 'M 86 26 L 90.5 23 L 95 26 L 90.5 29 Z', fill: '#fff3a1', stroke: 'rgba(22, 48, 60, 0.7)', 'stroke-width': 1.2 }),
  );
  return svg;
}

/** Crisp cyan-white Poof ("忽悠") teleport arrival/departure burst SVG. */
function createPoofBurstSvg(sizePx: number): SVGSVGElement {
  const size = Math.max(54, Math.round(sizePx));
  const svg = svgEl('svg', {
    class: 'lp-meepo-poof-burst',
    viewBox: '-50 -50 100 100',
    'aria-hidden': 'true',
  });
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.append(
    svgEl('polygon', {
      points:
        '0,-40 8,-14 31,-28 16,-7 42,0 16,8 30,29 8,15 0,40 -8,15 -30,29 -16,8 -42,0 -16,-7 -31,-28 -8,-14',
      fill: '#4ec7e0',
      stroke: 'rgba(22, 48, 60, 0.82)',
      'stroke-width': 3.4,
      'stroke-linejoin': 'round',
      'paint-order': 'stroke fill',
    }),
    svgEl('polygon', {
      points:
        '0,-26 5.5,-9 20,-18 10.5,-4.5 27,0 10.5,5 19.5,18.5 5.5,9.5 0,26 -5.5,9.5 -19.5,18.5 -10.5,5 -27,0 -10.5,-4.5 -20,-18 -5.5,-9',
      fill: '#e8fbff',
    }),
    svgEl('circle', { cx: 0, cy: 0, r: 9.5, fill: '#ffffff' }),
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

/** Flat Noto-style cartoon dust/poof cloud puff SVG (clean rounded lobes, zero blurry gradients). */
function createDustCloudSvg(sizePx: number, poofTint = false): SVGSVGElement {
  const width = Math.max(20, sizePx);
  const height = width * 0.72;
  const svg = svgEl('svg', {
    class: 'lp-meepo-dust',
    viewBox: '0 0 48 34',
    'aria-hidden': 'true',
  });
  svg.style.width = `${width.toFixed(1)}px`;
  svg.style.height = `${height.toFixed(1)}px`;
  svg.append(
    svgEl('path', {
      d: 'M 10 27 C 4.5 27 2.5 22 5.5 18.2 C 5 12.8 10 8.5 15.8 9.8 C 18.6 5.2 26.8 4.8 30.6 9.4 C 36.2 8.2 42 12.4 41.2 18.4 C 45.2 20.6 44 27 38.4 27 Z',
      fill: poofTint ? '#e4f9ff' : '#f7eedc',
      stroke: poofTint ? '#2c6c80' : '#8a6b48',
      'stroke-width': 2.2,
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: 'M 11 24.5 C 16 25.8 31 25.8 37.5 24.2 C 39.2 23.6 40 21.8 39 20.2 C 35 22.8 18 23.4 10.5 22 Z',
      fill: poofTint ? '#a8e3f2' : '#e2cca7',
    }),
    svgEl('path', {
      d: 'M 14 14.2 C 16.5 11.4 21 10.2 25.2 11.2',
      fill: 'none',
      stroke: '#ffffff',
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      opacity: 0.9,
    }),
  );
  return svg;
}

/**
 * Directional comic hit-impact composite SVG:
 * - Sweeping comic swipe crescent on the attacker side
 * - Asymmetric spiky comic starburst with dark outline, golden rays, orange burst & hot-white core
 * - Directional speed lines & flying spark diamonds shooting away from the blow
 */
function createHitImpactSvg(sizePx: number, isHeavy: boolean, variant: number): SVGSVGElement {
  const size = Math.max(46, Math.round(sizePx));
  const svg = svgEl('svg', {
    class: isHeavy ? 'lp-meepo-star is-heavy' : 'lp-meepo-star',
    viewBox: '-50 -50 100 100',
    'aria-hidden': 'true',
  });
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;

  // Comic swipe arc on the incoming side (-x) curving around the impact point.
  const arcFlip = variant % 2 === 0 ? 1 : -1;
  svg.append(
    svgEl('path', {
      d: `M -34 ${(arcFlip * -18).toFixed(1)} Q -10 ${(arcFlip * -34).toFixed(1)} 16 ${(arcFlip * -14).toFixed(1)} Q -6 ${(arcFlip * -22).toFixed(1)} -28 ${(arcFlip * -10).toFixed(1)} Z`,
      fill: isHeavy ? '#fff5c4' : '#ffffff',
      stroke: 'rgba(38, 22, 10, 0.78)',
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
      'paint-order': 'stroke fill',
      opacity: 0.94,
    }),
  );

  // Directional speed streaks shooting forward (+x) away from the attacker.
  const streaks = [
    { d: 'M 14 -6 L 44 -14 L 18 0 Z', fill: '#fff8d4' },
    { d: 'M 16 2 L 48 4 L 18 8 Z', fill: isHeavy ? '#ffb444' : '#ffe378' },
    { d: 'M 12 10 L 40 22 L 10 15 Z', fill: '#fff8d4' },
    { d: 'M -8 -16 L -22 -42 L -2 -18 Z', fill: '#ffe785' },
    { d: 'M -6 16 L -18 40 L 1 18 Z', fill: '#fff8d4' },
  ];
  for (const streak of streaks) {
    svg.append(
      svgEl('path', {
        d: streak.d,
        fill: streak.fill,
        stroke: 'rgba(38, 22, 10, 0.7)',
        'stroke-width': 2.2,
        'stroke-linejoin': 'round',
        'paint-order': 'stroke fill',
      }),
    );
  }

  // Asymmetric spiky comic starburst core.
  const outerPoints = isHeavy
    ? '0,-33 7.5,-13 26,-23 15,-6 36,1 14,9 24,25 6,15 -2,32 -9,14 -26,21 -14,5 -31,-5 -13,-10 -22,-25 -6,-14'
    : '0,-27 6.5,-11 22,-19 12,-5 30,0 12,8 20,21 5,12 -1,26 -8,11 -21,17 -12,4 -25,-4 -11,-8 -18,-20 -5,-12';
  const innerPoints = isHeavy
    ? '0,-20 4.8,-7.5 16,-14 9,-3.5 22,0.5 8.5,5.5 14,15 3.8,9 -1,19 -5.5,8.5 -15,12.5 -8.5,3 -18.5,-3 -8,-6 -13,-15 -3.5,-8.5'
    : '0,-16 4,-6 13,-11 7.5,-2.8 18,0 7,4.5 11.5,12 3,7 -0.8,15 -4.5,6.8 -12.5,10 -7,2.4 -15,-2.4 -6.5,-5 -10.5,-12 -3,-7';
  svg.append(
    svgEl('polygon', {
      points: outerPoints,
      fill: isHeavy ? '#ff8b2b' : '#ffd84d',
      stroke: 'rgba(38, 22, 10, 0.85)',
      'stroke-width': 3.6,
      'stroke-linejoin': 'round',
      'paint-order': 'stroke fill',
    }),
    svgEl('polygon', {
      points: innerPoints,
      fill: isHeavy ? '#fff08a' : '#fff6bd',
    }),
    svgEl('circle', { cx: 0, cy: 0, r: isHeavy ? 7.8 : 6.2, fill: '#ffffff' }),
  );

  // Flying comic spark diamonds & dots around the burst.
  const sparks = [
    { x: 34, y: -26, r: 4.2, fill: '#fff3a1' },
    { x: 39, y: 17, r: 3.6, fill: '#ff8a36' },
    { x: -29, y: 24, r: 3.4, fill: '#ffe168' },
  ];
  for (const s of sparks) {
    svg.append(
      svgEl('path', {
        d: `M ${s.x} ${s.y - s.r} L ${s.x + s.r * 0.72} ${s.y} L ${s.x} ${s.y + s.r} L ${s.x - s.r * 0.72} ${s.y} Z`,
        fill: s.fill,
        stroke: 'rgba(38, 22, 10, 0.72)',
        'stroke-width': 1.6,
        'stroke-linejoin': 'round',
        'paint-order': 'stroke fill',
      }),
    );
  }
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
  const opening = meepoOpeningTimeline(
    payload.origin,
    layout.actors[0],
    center,
    payload.facing === 'right',
  );
  const arriveAtMs = opening.arriveAtMs;

  const layer = document.createElement('div');
  layer.className = 'lp-layer lp-meepo';
  layer.dataset.clones = String(cloneCount);
  layer.dataset.gopher = String(gopherEnabled);

  // Layer ordering (bottom -> top): poof circles -> clones -> sandbag -> nets -> dust -> topfx.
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
  const activeHitRings: Element[] = [];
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

  const spawnDust = (
    x: number,
    y: number,
    sizePx = cloneSize * 0.22,
    driftX = 0,
    driftY = -12,
    poofTint = false,
  ): void => {
    while (activeDusts.length >= MAX_DUSTS) {
      activeDusts.shift()?.remove();
    }
    const dust = createDustCloudSvg(sizePx, poofTint);
    dust.style.left = `${x.toFixed(1)}px`;
    dust.style.top = `${y.toFixed(1)}px`;
    dustLayer.appendChild(dust);
    activeDusts.push(dust);
    const spin = driftX >= 0 ? 14 : -14;
    const anim = trackAnim(
      dust.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.35) rotate(0deg)', opacity: 0.96 },
          {
            transform: `translate(calc(-50% + ${(driftX * 0.65).toFixed(1)}px), calc(-50% + ${(driftY * 0.6).toFixed(1)}px)) scale(1.08) rotate(${(spin * 0.6).toFixed(1)}deg)`,
            opacity: 0.9,
            offset: 0.45,
          },
          {
            transform: `translate(calc(-50% + ${driftX.toFixed(1)}px), calc(-50% + ${driftY.toFixed(1)}px)) scale(1.36) rotate(${spin}deg)`,
            opacity: 0,
          },
        ],
        { duration: MEEPO_HIT_FX_MS + 50, easing: 'cubic-bezier(0.2, 0.8, 0.35, 1)', fill: 'forwards' },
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

  const spawnHitRing = (x: number, y: number, diameterPx: number, isHeavy: boolean): void => {
    while (activeHitRings.length >= MAX_HIT_RINGS) {
      activeHitRings.shift()?.remove();
    }
    const ring = document.createElement('div');
    ring.className = isHeavy ? 'lp-meepo-hit-ring is-heavy' : 'lp-meepo-hit-ring';
    ring.style.width = `${diameterPx.toFixed(1)}px`;
    ring.style.height = `${diameterPx.toFixed(1)}px`;
    ring.style.left = `${x.toFixed(1)}px`;
    ring.style.top = `${y.toFixed(1)}px`;
    topFxLayer.appendChild(ring);
    activeHitRings.push(ring);
    const anim = trackAnim(
      ring.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.22)', opacity: 1 },
          { transform: 'translate(-50%, -50%) scale(1.08)', opacity: 0.85, offset: 0.55 },
          { transform: 'translate(-50%, -50%) scale(1.42)', opacity: 0 },
        ],
        { duration: isHeavy ? 210 : 170, easing: 'cubic-bezier(0.16, 0.84, 0.3, 1)', fill: 'forwards' },
      ),
    );
    anim.finished.then(
      () => {
        ring.remove();
        const idx = activeHitRings.indexOf(ring);
        if (idx >= 0) activeHitRings.splice(idx, 1);
      },
      () => ring.remove(),
    );
  };

  const spawnHitImpact = (
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    isHeavy: boolean,
    variant: number,
  ): void => {
    while (activeStars.length >= MAX_STARBURSTS) {
      activeStars.shift()?.remove();
    }
    const baseSize = Math.max(52, Math.round(cloneSize * (isHeavy ? 0.44 : 0.35)));
    const impact = createHitImpactSvg(baseSize, isHeavy, variant);
    impact.style.left = `${x.toFixed(1)}px`;
    impact.style.top = `${y.toFixed(1)}px`;
    const baseAngle = (Math.atan2(dirY, dirX) * 180) / Math.PI;
    const jitterAngle = ((variant % 3) - 1) * 10;
    const a0 = baseAngle + jitterAngle - 10;
    const a1 = baseAngle + jitterAngle + 4;
    const a2 = baseAngle + jitterAngle + 14;
    const recoilX = dirX * (isHeavy ? 10 : 6.5);
    const recoilY = dirY * (isHeavy ? 8 : 5);
    topFxLayer.appendChild(impact);
    activeStars.push(impact);
    const anim = trackAnim(
      impact.animate(
        [
          {
            transform: `translate(-50%, -50%) scale(0.28) rotate(${a0.toFixed(1)}deg)`,
            opacity: 1,
          },
          {
            transform: `translate(calc(-50% + ${(recoilX * 0.6).toFixed(1)}px), calc(-50% + ${(recoilY * 0.6).toFixed(1)}px)) scale(${isHeavy ? 1.24 : 1.12}) rotate(${a1.toFixed(1)}deg)`,
            opacity: 1,
            offset: 0.36,
          },
          {
            transform: `translate(calc(-50% + ${recoilX.toFixed(1)}px), calc(-50% + ${recoilY.toFixed(1)}px)) scale(0.82) rotate(${a2.toFixed(1)}deg)`,
            opacity: 0,
          },
        ],
        { duration: isHeavy ? MEEPO_HIT_FX_MS + 45 : MEEPO_HIT_FX_MS + 10, easing: 'cubic-bezier(0.18, 0.86, 0.32, 1)', fill: 'forwards' },
      ),
    );
    anim.finished.then(
      () => {
        impact.remove();
        const idx = activeStars.indexOf(impact);
        if (idx >= 0) activeStars.splice(idx, 1);
      },
      () => impact.remove(),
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
    poofCircle?: SVGSVGElement;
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
  const netDiameter = Math.max(76, Math.round(cloneSize * 0.78));

  const spawnPoofRing = (x: number, y: number, diameterPx: number, durationMs = 230): void => {
    const ring = document.createElement('div');
    ring.className = 'lp-meepo-poof-ring';
    ring.style.width = `${diameterPx.toFixed(1)}px`;
    ring.style.height = `${diameterPx.toFixed(1)}px`;
    ring.style.left = `${x.toFixed(1)}px`;
    ring.style.top = `${y.toFixed(1)}px`;
    topFxLayer.appendChild(ring);
    const anim = trackAnim(
      ring.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.28)', opacity: 0.98 },
          { transform: 'translate(-50%, -50%) scale(1.06)', opacity: 0.8, offset: 0.55 },
          { transform: 'translate(-50%, -50%) scale(1.42)', opacity: 0 },
        ],
        { duration: durationMs, easing: 'cubic-bezier(0.16, 0.84, 0.3, 1)', fill: 'forwards' },
      ),
    );
    anim.finished.then(
      () => ring.remove(),
      () => ring.remove(),
    );
  };

  const spawnPoofBurst = (x: number, y: number, sizePx: number): void => {
    const burst = createPoofBurstSvg(sizePx);
    burst.style.left = `${x.toFixed(1)}px`;
    burst.style.top = `${y.toFixed(1)}px`;
    topFxLayer.appendChild(burst);
    const anim = trackAnim(
      burst.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.25) rotate(-18deg)', opacity: 1 },
          { transform: 'translate(-50%, -50%) scale(1.18) rotate(8deg)', opacity: 0.96, offset: 0.42 },
          { transform: 'translate(-50%, -50%) scale(0.85) rotate(22deg)', opacity: 0 },
        ],
        { duration: 220, easing: 'cubic-bezier(0.18, 0.86, 0.32, 1)', fill: 'forwards' },
      ),
    );
    anim.finished.then(
      () => burst.remove(),
      () => burst.remove(),
    );
  };

  const throwNetArc = (
    fromPos: Point,
    faceRight: boolean,
    netRot: number,
    flightMs: number,
    kickingMover?: HTMLDivElement,
    isOpening = false,
  ): void => {
    // Launch from the pig's curly tail (right side when facing left, left side when facing right).
    const tailX = fromPos.x + (faceRight ? -0.36 : 0.36) * cloneSize;
    const tailY = fromPos.y - 0.25 * cloneSize;
    const startDx = tailX - center.x;
    const startDy = tailY - center.y;
    const throwDist = Math.hypot(startDx, startDy);
    const arcLift = clamp(cloneSize * 0.42 + throwDist * 0.14, cloneSize * 0.42, cloneSize * 0.96);
    const ctrlX = (tailX + center.x) * 0.5;
    const ctrlY = Math.min(tailY, center.y) - arcLift;
    // Midpoint along the quadratic arc (t = 0.5): 0.25*P0 + 0.5*P1 + 0.25*P2
    const midDx = 0.25 * tailX + 0.5 * ctrlX + 0.25 * center.x - center.x;
    const midDy = 0.25 * tailY + 0.5 * ctrlY + 0.25 * center.y - center.y;

    if (kickingMover) {
      const kickTilt = faceRight ? -9 : 9;
      trackAnim(
        kickingMover.animate(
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
        'stroke-width': isOpening ? 5.8 : 5.2,
        'stroke-linecap': 'round',
        'stroke-dasharray': '7 6',
      }),
      svgEl('path', {
        d: arcD,
        fill: 'none',
        stroke: '#f5cb7a',
        'stroke-width': isOpening ? 3.0 : 2.6,
        'stroke-linecap': 'round',
        'stroke-dasharray': '7 6',
      }),
    );
    netLayer.appendChild(trailSvg);
    const trailAnim = trackAnim(
      trailSvg.animate(
        [
          { opacity: 0 },
          { opacity: 0.94, offset: 0.25 },
          { opacity: 0.8, offset: 0.72 },
          { opacity: 0 },
        ],
        { duration: flightMs + 130, easing: 'ease-out', fill: 'forwards' },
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
    const spinDir = faceRight ? 1 : -1;
    trackAnim(
      net.animate(
        [
          {
            transform: `translate(calc(-50% + ${startDx.toFixed(1)}px), calc(-50% + ${startDy.toFixed(1)}px)) scale(0.36) rotate(${(netRot - 135 * spinDir).toFixed(1)}deg)`,
            opacity: 0.9,
          },
          {
            transform: `translate(calc(-50% + ${midDx.toFixed(1)}px), calc(-50% + ${midDy.toFixed(1)}px)) scale(0.98) rotate(${(netRot - 38 * spinDir).toFixed(1)}deg)`,
            opacity: 1,
            offset: 0.5,
          },
          {
            transform: `translate(-50%, -50%) scale(1.18) rotate(${netRot.toFixed(1)}deg)`,
            opacity: 1,
            offset: 0.86,
          },
          {
            transform: `translate(-50%, -50%) scale(1) rotate(${netRot.toFixed(1)}deg)`,
            opacity: 0.95,
          },
        ],
        { duration: flightMs, easing: 'cubic-bezier(0.22, 0.74, 0.3, 1)', fill: 'forwards' },
      ),
    );

    // Snappy landing ring pulse + sandbag squash right as the net slaps down.
    scheduleAt(flightMs, () => {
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
            { transform: 'translate(-50%, -50%) scale(1.28)', opacity: 0 },
          ],
          { duration: isOpening ? 230 : 200, easing: 'ease-out', fill: 'forwards' },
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
            { transform: 'translate(-50%, -52%) scale(1.16, 0.82)', offset: 0.42 },
            { transform: 'translate(-50%, -55%) scale(1, 1)' },
          ],
          { duration: isOpening ? 160 : 130, easing: 'ease-out', fill: 'none' },
        ),
      );
      // Subtle trapped shiver right after the opening net snares the sandbag while the real pig runs over.
      if (isOpening) {
        const waitMs = Math.max(0, arriveAtMs + schedule.fightStartMs - flightMs - 170);
        if (waitMs >= 160) {
          scheduleAt(165, () => {
            trackAnim(
              bag.animate(
                [
                  { transform: 'translate(-50%, -55%) rotate(0deg)' },
                  { transform: 'translate(calc(-50% - 2px), -55%) rotate(-3.5deg)', offset: 0.25 },
                  { transform: 'translate(calc(-50% + 2px), -55%) rotate(3.5deg)', offset: 0.5 },
                  { transform: 'translate(calc(-50% - 1.5px), -55%) rotate(-2deg)', offset: 0.75 },
                  { transform: 'translate(-50%, -55%) rotate(0deg)' },
                ],
                { duration: Math.min(340, waitMs), easing: 'ease-in-out', fill: 'none' },
              ),
            );
          });
        }
      }
    });
  };

  // Stage 1 ("先网住"): Immediately launch the opening Earthbind net from the real pig's home tail!
  throwNetArc(
    payload.origin,
    opening.castFaceRight,
    -8,
    opening.openingNetFlightMs,
    undefined,
    true,
  );

  // Prepare clone DOM nodes hidden until Stage 3 ("忽悠" Poof arrival at `arriveAtMs`).
  for (let i = 1; i < actors.length; i += 1) {
    const actor = actors[i];
    const pos = actor.pos;
    const faceRight = actor.faceRight;

    const poofCircle = createPoofCircleSvg(cloneSize * 0.66);
    poofCircle.style.left = `${pos.x.toFixed(1)}px`;
    poofCircle.style.top = `${(pos.y + cloneSize * 0.36).toFixed(1)}px`;
    poofCircle.style.opacity = '0';
    moundLayer.appendChild(poofCircle);

    const slot = document.createElement('div');
    slot.className = 'lp-meepo-slot';
    slot.style.left = `${pos.x.toFixed(1)}px`;
    slot.style.top = `${pos.y.toFixed(1)}px`;
    slot.style.width = `${(cloneSize * 1.18).toFixed(1)}px`;
    slot.style.height = `${(cloneSize * 1.18).toFixed(1)}px`;

    const mover = document.createElement('div');
    mover.className = 'lp-meepo-mover';
    mover.style.opacity = '0';
    mover.style.transform = 'scale(0.28, 1.38)';

    const pig = createMeepoClone(template, cloneSize, faceRight, gopherEnabled);
    mover.appendChild(pig);
    slot.appendChild(mover);
    cloneLayer.appendChild(slot);

    actor.poofCircle = poofCircle;
    actor.mover = mover;
    actor.pig = pig;
  }

  // Stage 3 ("忽悠其他分身"): Real pig arrives beside the snared sandbag and Poofs clones in!
  scheduleAt(arriveAtMs, () => {
    const realActor = actors[0];
    if (realActor) {
      spawnPoofRing(realActor.pos.x, realActor.pos.y + cloneSize * 0.12, cloneSize * 0.84, 240);
    }
    for (let i = 1; i < actors.length; i += 1) {
      const actor = actors[i];
      const poofCircle = actor.poofCircle;
      const mover = actor.mover;
      if (!poofCircle || !mover) continue;
      const cloneIndex = i - 1;
      const poofAt = schedule.moundMs + cloneIndex * schedule.emergeStaggerMs;

      // Channel spinning cyan-gold teleport circle at each clone's arrival spot.
      trackAnim(
        poofCircle.animate(
          [
            { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0 },
            { transform: 'translate(-50%, -50%) scale(1.08)', opacity: 0.96, offset: 0.5 },
            { transform: 'translate(-50%, -50%) scale(0.96)', opacity: 1 },
          ],
          { duration: Math.max(90, poofAt), easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' },
        ),
      );

      // POOF! Flash burst + shock ring + cyan puff + clone teleport pop-in.
      scheduleAt(poofAt, () => {
        spawnPoofRing(actor.pos.x, actor.pos.y + cloneSize * 0.08, cloneSize * 0.72, 210);
        spawnPoofBurst(actor.pos.x, actor.pos.y, cloneSize * 0.56);
        spawnDust(
          actor.pos.x,
          actor.pos.y + cloneSize * 0.24,
          cloneSize * 0.24,
          -actor.dirToBag.x * 16,
          -14,
          true,
        );
        const wobble = actor.faceRight ? 4.5 : -4.5;
        trackAnim(
          mover.animate(
            [
              { transform: 'translateY(14%) scale(0.28, 1.38) rotate(0deg)', opacity: 0 },
              {
                transform: `translateY(-5%) scale(1.12, 0.88) rotate(${wobble.toFixed(1)}deg)`,
                opacity: 1,
                offset: 0.62,
              },
              { transform: 'translateY(0%) scale(1, 1) rotate(0deg)', opacity: 1 },
            ],
            {
              duration: schedule.emergeDurationMs,
              easing: 'cubic-bezier(0.2, 0.86, 0.28, 1)',
              fill: 'forwards',
            },
          ),
        );
        // Dissolve teleport circle cleanly right after the clone Poofs in.
        trackAnim(
          poofCircle.animate(
            [
              { transform: 'translate(-50%, -50%) scale(1.06)', opacity: 0.95 },
              { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0 },
            ],
            { duration: 130, easing: 'ease-in', fill: 'forwards' },
          ),
        );
      });
    }
  });

  // Stage 4a: Follow-up round-robin chain-nets every 0.7s during the gang-beat.
  for (const netEvent of schedule.netEvents) {
    const actor = actors[netEvent.actorIndex];
    if (!actor) continue;
    const netRot =
      (netEvent.actorIndex - (attackerCount - 1) / 2) * 18 +
      (netEvent.index % 2 === 0 ? 8 : -8) +
      netEvent.round * 12;
    scheduleAt(arriveAtMs + netEvent.atMs, () => {
      throwNetArc(actor.pos, actor.faceRight, netRot, schedule.netFlightMs, actor.mover, false);
    });
  }

  // Stage 4b ("群殴"): Synchronized beating loop strictly following `meepoHitSchedule`.
  for (const hit of schedule.hits) {
    scheduleAt(arriveAtMs + hit.atMs, () => {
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

      // Impact feedback at lunge apex: directional comic burst, shock ring, hit-flash & cartoon dust.
      scheduleAt(55, () => {
        const isHeavy = hit.index === schedule.hits.length - 1 || (hit.index + 1) % attackerCount === 0;
        const pushX = actor.dirToBag.x * (isHeavy ? 9.5 : 6.5);
        const pushY = actor.dirToBag.y * (isHeavy ? 4.2 : 2.8);
        const bagTilt = (actor.dirToBag.x >= 0 ? 1 : -1) * (isHeavy ? 16 : 12);
        trackAnim(
          bag.animate(
            [
              {
                transform: 'translate(-50%, -55%) scale(1, 1) rotate(0deg)',
                filter: 'brightness(1) saturate(1)',
              },
              {
                transform: `translate(calc(-50% + ${pushX.toFixed(1)}px), calc(-55% + ${pushY.toFixed(1)}px)) scale(${isHeavy ? '1.3, 0.7' : '1.22, 0.76'}) rotate(${bagTilt}deg)`,
                filter: isHeavy ? 'brightness(1.65) saturate(1.25)' : 'brightness(1.45) saturate(1.15)',
                offset: 0.28,
              },
              {
                transform: `translate(calc(-50% - ${(pushX * 0.25).toFixed(1)}px), calc(-55% - ${(pushY * 0.15).toFixed(1)}px)) scale(0.94, 1.07) rotate(${(-bagTilt * 0.35).toFixed(1)}deg)`,
                filter: 'brightness(1.06) saturate(1)',
                offset: 0.68,
              },
              {
                transform: 'translate(-50%, -55%) scale(1, 1) rotate(0deg)',
                filter: 'brightness(1) saturate(1)',
              },
            ],
            { duration: isHeavy ? 175 : 150, easing: 'cubic-bezier(0.2, 0.85, 0.35, 1)', fill: 'none' },
          ),
        );
        // Stacked nets jitter & tighten slightly on each blow.
        for (const net of landedNets) {
          const rot = net.style.getPropertyValue('--net-rot') || '0deg';
          trackAnim(
            net.animate(
              [
                { transform: `translate(-50%, -50%) scale(1) rotate(${rot})` },
                { transform: `translate(calc(-50% + ${(pushX * 0.55).toFixed(1)}px), -50%) scale(0.92) rotate(${rot})`, offset: 0.36 },
                { transform: `translate(-50%, -50%) scale(1) rotate(${rot})` },
              ],
              { duration: 135, easing: 'ease-out', fill: 'none' },
            ),
          );
        }
        const hitX = center.x - actor.dirToBag.x * cloneSize * 0.1;
        const hitY = center.y - actor.dirToBag.y * cloneSize * 0.06;
        spawnHitRing(hitX, hitY, Math.max(46, Math.round(cloneSize * (isHeavy ? 0.38 : 0.29))), isHeavy);
        spawnHitImpact(hitX, hitY, actor.dirToBag.x, actor.dirToBag.y, isHeavy, hit.index);
        spawnDust(
          center.x + actor.dirToBag.x * cloneSize * 0.16,
          center.y + actor.dirToBag.y * cloneSize * 0.08 + bagHeight * 0.14,
          cloneSize * (isHeavy ? 0.25 : 0.2),
          actor.dirToBag.x * (isHeavy ? 34 : 24),
          -18 + actor.dirToBag.y * 10,
        );
      });
    });
  }

  // Stage 5: Cleanup phase (<= 240ms): tighten all nets, deflate sandbag into 1 dust puff, Poof clones out.
  scheduleAt(arriveAtMs + schedule.finishAtMs, () => {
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
      const poofCircle = actor.poofCircle;
      if (!mover || !poofCircle) continue;
      const delay = cloneIndex * 18;
      scheduleAt(delay, () => {
        spawnPoofRing(actor.pos.x, actor.pos.y + cloneSize * 0.06, cloneSize * 0.64, 175);
        trackAnim(
          poofCircle.animate(
            [
              { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0 },
              { transform: 'translate(-50%, -50%) scale(1.0)', opacity: 0.85, offset: 0.35 },
              { transform: 'translate(-50%, -50%) scale(0.25)', opacity: 0 },
            ],
            { duration: Math.max(120, schedule.cleanupMs - delay), easing: 'ease-in-out', fill: 'forwards' },
          ),
        );
        trackAnim(
          mover.animate(
            [
              { transform: 'translateY(0%) scale(1, 1)', opacity: 1 },
              { transform: 'translateY(-10%) scale(0.26, 1.38)', opacity: 0 },
            ],
            { duration: Math.max(110, schedule.cleanupMs - delay - 15), easing: 'ease-in', fill: 'forwards' },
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
    activeHitRings.length = 0;
    layer.remove();
    if (activeSession === session) activeSession = null;
  };
  const session: ActiveMeepoSession = { cancel: cleanup };
  activeSession = session;
  unregister = registerCleanup(cleanup);
}
