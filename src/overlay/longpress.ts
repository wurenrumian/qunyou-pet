import type {
  EffectsAimPayload,
  EffectsExecutePayload,
} from '../preload/effects';
import { MEEPO_DEFAULT_CLONES } from '../shared/meepo';
import type { ResolvedLongPressMode } from '../shared/types';
import { preloadBundledEmojis } from './emoji';
import { runSquealCanvas } from './squeal-fx';
import { prewarmSandevistanPig, runSandevistanCanvas } from './sandevistan-fx';
import {
  clearPurpleAimCanvas,
  runPurpleCanvas,
  updatePurpleAimCanvas,
} from './purple-fx';
import {
  AIM_NET_ACCENT,
  hideNetAimReticle,
  runNetFx,
  updateNetAimReticle,
} from './net-fx';
import { runLaserCanvas } from './laser-fx';
import { runRamCanvas } from './ram-fx';
import { runFireCanvas, buildCandle, candlePose, pickFireBlue } from './fire-fx';
import { clearMeepoFx, runMeepoFx, updateMeepoAimDots } from './meepo-fx';
import { getCachedSonicSprites, prewarmSonicPig, runSonicCanvas } from './sonic-fx';
import { runBlessingFx } from './blessing-fx';
import { runCandleFx } from './candle-fx';
import { createFireworkFxSprites, runFireworkFx } from './firework-fx';
import { createHerdLayerPool, runHerdFx } from './herd-fx';
import { createRailgunFxSprites, runRailgunFx } from './railgun-fx';
import {
  aimDirection,
  buildFractalPolyline,
  clamp,
  fireworkArcControl,
  mouthStart,
  railgunLaunchPoint,
  rand,
  svgNode,
  type FxCancelHandle,
  type LongPressStage,
  type Point,
  type Task,
} from './longpress-shared';

/** Aim accents per long-press mode; every stroke is backed by a dark underlay for light/dark walls. */
const AIM_ACCENTS: Record<ResolvedLongPressMode, string> = {
  burst: '#ffd27a',
  sonic: '#6fe6ff',
  laser: '#ff6350',
  ram: '#ffb24a',
  blessing: '#ffe066',
  herd: '#a6eb84',
  walk: '#8fd8ff',
  fire: '#ff9640',
  firebreath: '#ff9640',
  squeal: '#ff4f97',
  railgun: '#52d8ff',
  firework: '#ffb84d',
  sandevistan: '#00f0d8',
  purple: '#c084fc',
  meepo: '#4ec7e0',
  net: AIM_NET_ACCENT,
};

let effectSeq = 0;

export type { FxCancelHandle };

export interface LongPressFx {
  setAim(payload: EffectsAimPayload | null): void;
  /** Execute a long-press effect and return a per-cast cancel handle (safe to ignore). */
  execute(payload: EffectsExecutePayload): FxCancelHandle;
  clearMeepo(): void;
  dispose(): void;
  /** 最近一次执行的 `firebreath`（喷火）是否随机到了蓝火变体。 */
  wasLastFirebreathBlue(): boolean;
}

export function createLongPressFx(stage: HTMLElement, template: HTMLTemplateElement): LongPressFx {
  preloadBundledEmojis();
  prewarmSonicPig(template);
  const fxLayer = document.createElement('div');
  fxLayer.className = 'lp-fx';
  const aimLayer = document.createElement('div');
  aimLayer.className = 'lp-aim-layer';
  stage.append(fxLayer, aimLayer);

  const herdLayerPool = createHerdLayerPool(fxLayer);
  const railgunSprites = createRailgunFxSprites();
  const fireworkSprites = createFireworkFxSprites();

  // 一次性首绘预热：把首帧绘制与精灵纹理上传成本挪到开窗空闲帧。
  const warmFxPaint = (): void => {
    const warm = document.createElement('div');
    warm.className = 'lp-layer';
    const c = document.createElement('canvas');
    c.width = 140;
    c.height = 140;
    c.style.cssText = 'position:absolute;left:0;top:0;width:64px;height:64px';
    const g = c.getContext('2d');
    if (g) {
      const sprites = getCachedSonicSprites();
      if (sprites) {
        g.drawImage(sprites.hero, 0, 0, 140, 140);
      } else {
        const grad = g.createRadialGradient(70, 60, 4, 70, 70, 68);
        grad.addColorStop(0, 'rgba(255,247,228,0.9)');
        grad.addColorStop(1, 'rgba(198,172,132,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 140, 140);
      }
    }
    warm.appendChild(c);
    fxLayer.appendChild(warm);
    const anim = warm.animate(
      [
        { opacity: 0, transform: 'translate3d(0,0,0)' },
        { opacity: 0.02, transform: 'translate3d(1px,0,0)' },
      ],
      { duration: 120, easing: 'linear' },
    );
    anim.finished.then(() => warm.remove()).catch(() => warm.remove());
  };
  requestAnimationFrame(warmFxPaint);
  setTimeout(warmFxPaint, 800);

  const tasks = new Set<Task>();
  const cleanups = new Set<() => void>();
  let rafId = 0;
  let lastTs = 0;

  function registerCleanup(fn: () => void): () => void {
    cleanups.add(fn);
    return () => {
      cleanups.delete(fn);
    };
  }

  /** Capture cleanup registrations for a single cast so it can be cancelled independently. */
  function captureCastCleanup(run: (register: (fn: () => void) => () => void) => void): FxCancelHandle {
    const local = new Set<() => void>();
    run((fn) => {
      const unregisterGlobal = registerCleanup(fn);
      const wrapped = (): void => {
        local.delete(wrapped);
        unregisterGlobal();
        fn();
      };
      local.add(wrapped);
      return () => {
        local.delete(wrapped);
        unregisterGlobal();
      };
    });
    return {
      cancel(): void {
        for (const fn of [...local]) fn();
        local.clear();
      },
    };
  }

  function frame(ts: number): void {
    rafId = 0;
    const dt = lastTs === 0 ? 1 / 60 : Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    for (const task of [...tasks]) {
      if (!tasks.has(task)) continue;
      const elapsed = (ts - task.start) / 1000;
      if (!task.tick(Math.max(0, elapsed), dt)) {
        tasks.delete(task);
        task.end();
      }
    }
    if (tasks.size > 0) rafId = requestAnimationFrame(frame);
    else lastTs = 0;
  }

  function addTask(start: number, tick: Task['tick'], end: Task['end']): FxCancelHandle {
    const task: Task = { start, tick, end };
    tasks.add(task);
    if (rafId === 0) {
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }
    return {
      cancel(): void {
        if (!tasks.delete(task)) return;
        task.end();
      },
    };
  }

  function createPig(size: number): SVGSVGElement {
    const proto = template.content.firstElementChild as SVGSVGElement | null;
    const el = proto
      ? (proto.cloneNode(true) as SVGSVGElement)
      : svgNode('svg', { viewBox: '0 0 128 128' });
    el.classList.remove('piglet');
    el.classList.add('lp-pig');
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    return el;
  }

  function createLayer(kind: string): HTMLDivElement {
    const layer = document.createElement('div');
    layer.className = `lp-layer lp-${kind}`;
    fxLayer.appendChild(layer);
    return layer;
  }

  const stageApi: LongPressStage = { addTask, createLayer, createPig };

  /* ---------- Aim preview ---------- */

  let aimSvg: SVGSVGElement | null = null;
  let aimUnder: SVGLineElement | null = null;
  let aimDash: SVGLineElement | null = null;
  let aimHead: SVGPathElement | null = null;
  let aimRingUnder: SVGCircleElement | null = null;
  let aimRing: SVGCircleElement | null = null;
  let aimDot: SVGCircleElement | null = null;
  let aimGrad: SVGLinearGradientElement | null = null;
  let aimGradStart: SVGStopElement | null = null;
  let aimGradEnd: SVGStopElement | null = null;
  let aimCandle: HTMLDivElement | null = null;
  let aimCoin: HTMLDivElement | null = null;
  let aimRgArcsSvg: SVGSVGElement | null = null;
  let aimRgArcEls: { base: SVGPolylineElement; glow: SVGPolylineElement; core: SVGPolylineElement }[] = [];
  let aimRgTicks: SVGGElement | null = null;
  let aimRgTickLines: { under: SVGLineElement; top: SVGLineElement }[] = [];
  let aimSquealFan: SVGGElement | null = null;
  let aimSquealGrad: SVGLinearGradientElement | null = null;
  let aimSquealWedge: SVGPathElement | null = null;
  let aimSquealEdgeTopUnder: SVGLineElement | null = null;
  let aimSquealEdgeBotUnder: SVGLineElement | null = null;
  let aimSquealEdgeTop: SVGLineElement | null = null;
  let aimSquealEdgeBot: SVGLineElement | null = null;
  let aimSquealArcs: { under: SVGPathElement; top: SVGPathElement }[] = [];
  let aimFwArcUnder: SVGPathElement | null = null;
  let aimFwArcDash: SVGPathElement | null = null;
  let aimFwBurst: SVGGElement | null = null;
  let aimFwBurstUnder: SVGPathElement | null = null;
  let aimFwBurstTop: SVGPathElement | null = null;
  let aimSdBrackets: SVGGElement | null = null;
  let aimSdBracketUnder: SVGPathElement | null = null;
  let aimSdBracketTop: SVGPathElement | null = null;
  const aimMeepoDotsRef: { current: SVGGElement | null } = { current: null };
  let aimRgState: {
    origin: Point;
    coin: Point;
    facing: 'left' | 'right';
    unit: number;
    charge: number;
    width: number;
    height: number;
    coinBaseY: number;
  } | null = null;
  let aimRgTask: Task | null = null;
  let aimRgNextArcAt = 0;
  /** Tint rolled when the fire aim starts; consumed by runFirebreath so aim and spray match. */
  let fireTintBlue: boolean | null = null;
  let lastFirebreathBlue = false;

  /** Exquisite brass/red-gold arcade token SVG (modeled after Mikoto's game-center coin). */
  function buildArcadeCoinSvg(): SVGSVGElement {
    const uid = ++effectSeq;
    const svg = svgNode('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' });
    const defs = svgNode('defs', {});
    const rimGrad = svgNode('linearGradient', { id: `rg-c-rim-${uid}`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    rimGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#fff4bf' }),
      svgNode('stop', { offset: '26%', 'stop-color': '#f3be42' }),
      svgNode('stop', { offset: '62%', 'stop-color': '#c77a18' }),
      svgNode('stop', { offset: '100%', 'stop-color': '#6e3708' }),
    );
    const faceGrad = svgNode('radialGradient', { id: `rg-c-face-${uid}`, cx: '34%', cy: '28%', r: '72%' });
    faceGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#fffbe0' }),
      svgNode('stop', { offset: '22%', 'stop-color': '#ffdf75' }),
      svgNode('stop', { offset: '58%', 'stop-color': '#dfa02e' }),
      svgNode('stop', { offset: '100%', 'stop-color': '#8f4d0c' }),
    );
    const sheenGrad = svgNode('linearGradient', { id: `rg-c-sheen-${uid}`, x1: '10%', y1: '0%', x2: '90%', y2: '100%' });
    sheenGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': 0 }),
      svgNode('stop', { offset: '42%', 'stop-color': '#fffdf0', 'stop-opacity': 0.56 }),
      svgNode('stop', { offset: '52%', 'stop-color': '#ffffff', 'stop-opacity': 0.16 }),
      svgNode('stop', { offset: '100%', 'stop-color': '#ffffff', 'stop-opacity': 0 }),
    );
    const clipId = `rg-c-clip-${uid}`;
    const clip = svgNode('clipPath', { id: clipId });
    clip.appendChild(svgNode('circle', { cx: 32, cy: 32, r: 24 }));
    defs.append(rimGrad, faceGrad, sheenGrad, clip);

    // Outer dark bronze border for razor contrast on pure white wallpapers.
    svg.append(
      defs,
      svgNode('circle', { cx: 32, cy: 32, r: 30.2, fill: `url(#rg-c-rim-${uid})`, stroke: '#4b2406', 'stroke-width': 1.6 }),
    );
    // Milled knurling notches around the brass bezel.
    const knurl = svgNode('g', { stroke: '#6c380a', 'stroke-width': 1.25, opacity: 0.72 });
    for (let i = 0; i < 28; i += 1) {
      const a = (i / 28) * Math.PI * 2;
      knurl.appendChild(
        svgNode('line', {
          x1: (32 + Math.cos(a) * 25.4).toFixed(2),
          y1: (32 + Math.sin(a) * 25.4).toFixed(2),
          x2: (32 + Math.cos(a) * 29.0).toFixed(2),
          y2: (32 + Math.sin(a) * 29.0).toFixed(2),
        }),
      );
    }
    svg.appendChild(knurl);

    // Recessed inner dish + concentric raised lip.
    svg.append(
      svgNode('circle', { cx: 32, cy: 32, r: 24.4, fill: `url(#rg-c-face-${uid})`, stroke: '#7a3f0c', 'stroke-width': 1.4 }),
      svgNode('circle', { cx: 32, cy: 32, r: 21.8, fill: 'none', stroke: '#fff2b0', 'stroke-width': 1.0, opacity: 0.78 }),
      svgNode('circle', { cx: 32, cy: 32, r: 19.6, fill: 'none', stroke: '#8c4b0e', 'stroke-width': 0.9, opacity: 0.55 }),
    );

    // Embossed arcade token emblem (shadow layer + bright relief highlight).
    const motif = 'M 32 15.5 L 36.6 25.2 L 46.8 26.8 L 39 34 L 40.9 44.5 L 32 39.2 L 23.1 44.5 L 25 34 L 17.2 26.8 L 27.4 25.2 Z';
    svg.append(
      svgNode('path', { d: motif, fill: '#7c410a', opacity: 0.5, transform: 'translate(0.7 1.1)' }),
      svgNode('path', { d: motif, fill: '#ffefaa', stroke: '#a05912', 'stroke-width': 0.9, 'stroke-linejoin': 'round' }),
      svgNode('circle', { cx: 32, cy: 31.2, r: 4.1, fill: '#d69026', stroke: '#fff3bc', 'stroke-width': 0.9 }),
      svgNode('circle', { cx: 32, cy: 31.2, r: 1.8, fill: '#fff8d6' }),
    );

    // Diagonal metallic specular sweep clipped to the coin face.
    svg.append(
      svgNode('rect', {
        x: 10,
        y: 0,
        width: 24,
        height: 64,
        fill: `url(#rg-c-sheen-${uid})`,
        transform: 'rotate(-28 32 32)',
        'clip-path': `url(#${clipId})`,
      }),
    );
    return svg;
  }

  function refreshAimRgArcs(): void {
    if (!aimRgArcsSvg || !aimRgState) return;
    const { origin, coin, facing, unit, charge, width, height } = aimRgState;
    aimRgArcsSvg.setAttribute('width', String(width));
    aimRgArcsSvg.setAttribute('height', String(height));
    aimRgArcsSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const side = facing === 'left' ? -1 : 1;
    // Anchors on the pig's forehead/bangs and cheek/snout area crackling toward the floating coin.
    const anchors: Point[] = [
      { x: origin.x + side * 44 * unit, y: origin.y - 24 * unit },
      { x: origin.x + side * 66 * unit, y: origin.y - 4 * unit },
      { x: origin.x + side * 54 * unit, y: origin.y + 18 * unit },
    ];
    const activeCount = charge < 0.25 ? 2 : charge < 0.7 ? 3 : 5;
    for (let i = 0; i < aimRgArcEls.length; i += 1) {
      const el = aimRgArcEls[i];
      if (i >= activeCount) {
        el.base.setAttribute('opacity', '0');
        el.glow.setAttribute('opacity', '0');
        el.core.setAttribute('opacity', '0');
        continue;
      }
      let pts: Point[];
      if (i < 3) {
        const a = anchors[i];
        const edgeA = rand(-Math.PI * 0.75, Math.PI * 0.75);
        const targetPt = {
          x: coin.x + Math.cos(edgeA) * 9 * unit * -side * 0.4,
          y: coin.y + Math.sin(edgeA) * 9 * unit,
        };
        pts = buildFractalPolyline(a.x, a.y, targetPt.x, targetPt.y, 3, (9 + 7 * charge) * unit);
      } else {
        // Short crackling halo arc snapping around the coin perimeter.
        const a0 = rand(0, Math.PI * 2);
        const a1 = a0 + rand(0.9, 1.8) * (Math.random() < 0.5 ? 1 : -1);
        const r = (16 + 7 * charge) * unit;
        pts = buildFractalPolyline(
          coin.x + Math.cos(a0) * r,
          coin.y + Math.sin(a0) * r,
          coin.x + Math.cos(a1) * r,
          coin.y + Math.sin(a1) * r,
          3,
          6.5 * unit,
        );
      }
      const str = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const op = clamp(0.28 + 0.72 * Math.pow(charge, 0.7), 0.25, 1) * rand(0.75, 1);
      el.base.setAttribute('points', str);
      el.base.setAttribute('stroke-width', ((2.6 + 1.4 * charge) * unit).toFixed(1));
      el.base.setAttribute('opacity', (op * 0.65).toFixed(3));
      el.glow.setAttribute('points', str);
      el.glow.setAttribute('stroke-width', ((1.7 + 1.0 * charge) * unit).toFixed(1));
      el.glow.setAttribute('opacity', (op * 0.92).toFixed(3));
      el.core.setAttribute('points', str);
      el.core.setAttribute('stroke-width', ((0.9 + 0.45 * charge) * unit).toFixed(1));
      el.core.setAttribute('opacity', op.toFixed(3));
    }
  }

  function stopAimRgTask(): void {
    if (!aimRgTask) return;
    tasks.delete(aimRgTask);
    aimRgTask = null;
  }

  function hideAimCandle(): void {
    if (!aimCandle) return;
    aimCandle.remove();
    aimCandle = null;
  }

  function hideAimCoin(): void {
    stopAimRgTask();
    aimRgState = null;
    if (aimCoin) {
      aimCoin.remove();
      aimCoin = null;
    }
    if (aimRgArcsSvg) {
      aimRgArcsSvg.remove();
      aimRgArcsSvg = null;
      aimRgArcEls = [];
    }
  }

  function updateAimCoinVisual(nowMs: number): void {
    if (!aimCoin || !aimRgState) return;
    const { coinBaseY, coin, unit, charge } = aimRgState;
    const bob = Math.sin(nowMs * 0.0052) * (2.6 + 1.2 * charge) * unit;
    const y = coinBaseY + bob;
    aimRgState.coin.y = y;
    const size = clamp(28 * unit, 20, 38);
    aimCoin.style.width = `${size.toFixed(1)}px`;
    aimCoin.style.height = `${size.toFixed(1)}px`;
    const spin = nowMs * (0.0028 + 0.0052 * charge);
    const flip = Math.max(0.22, Math.abs(Math.cos(spin)));
    const tilt = Math.sin(nowMs * 0.0031) * (4 + 4 * charge);
    const buzz = charge > 0.65 ? (Math.sin(nowMs * 0.09) * 0.9 * (charge - 0.65) * 2.8) * unit : 0;
    aimCoin.style.left = `${(coin.x + buzz).toFixed(1)}px`;
    aimCoin.style.top = `${y.toFixed(1)}px`;
    aimCoin.style.transform =
      `translate(-50%, -50%) rotate(${tilt.toFixed(2)}deg) ` +
      `scaleX(${flip.toFixed(3)}) scale(${(0.92 + 0.16 * charge).toFixed(3)})`;
    aimCoin.style.opacity = (0.88 + 0.12 * charge).toFixed(3);
    aimCoin.classList.toggle('charging', charge >= 0.2);
    aimCoin.classList.toggle('ready', charge >= 0.995);
    if (nowMs >= aimRgNextArcAt) {
      aimRgNextArcAt = nowMs + (charge > 0.8 ? 36 : 48);
      refreshAimRgArcs();
    }
  }

  function setAimCoin(payload: EffectsAimPayload): void {
    const pos = railgunLaunchPoint(payload);
    const unit = clamp(payload.unit, 0.55, 1.4);
    const charge = clamp(payload.charge, 0, 1);
    if (!aimCoin) {
      aimCoin = document.createElement('div');
      aimCoin.className = 'lp-aim-coin';
      aimCoin.appendChild(buildArcadeCoinSvg());
      aimLayer.appendChild(aimCoin);
    }
    if (!aimRgArcsSvg) {
      aimRgArcsSvg = svgNode('svg', { class: 'lp-aim-rg-arcs', 'aria-hidden': 'true' });
      aimRgArcEls = [];
      for (let i = 0; i < 5; i += 1) {
        const base = svgNode('polyline', { class: 'lp-aim-rg-arc-base' });
        const glow = svgNode('polyline', { class: 'lp-aim-rg-arc-glow' });
        const core = svgNode('polyline', { class: 'lp-aim-rg-arc-core' });
        aimRgArcsSvg.append(base, glow, core);
        aimRgArcEls.push({ base, glow, core });
      }
      aimLayer.appendChild(aimRgArcsSvg);
    }
    aimRgState = {
      origin: { x: payload.origin.x, y: payload.origin.y },
      coin: { x: pos.x, y: pos.y },
      facing: payload.facing,
      unit,
      charge,
      width: payload.width,
      height: payload.height,
      coinBaseY: pos.y,
    };
    updateAimCoinVisual(performance.now());
    if (!aimRgTask) {
      const task: Task = {
        start: performance.now(),
        tick: () => {
          if (!aimCoin || !aimRgState) return false;
          updateAimCoinVisual(performance.now());
          return true;
        },
        end: () => {
          aimRgTask = null;
        },
      };
      aimRgTask = task;
      tasks.add(task);
      if (rafId === 0) {
        lastTs = 0;
        rafId = requestAnimationFrame(frame);
      }
    }
  }

  function setAimCandle(payload: EffectsAimPayload): void {
    const pose = candlePose(payload, payload.charge);
    if (!aimCandle) {
      // 红蜡烛 is always red; 喷火 keeps the ~27% blue-candle plasma variant.
      fireTintBlue = payload.mode === 'firebreath' ? pickFireBlue() : false;
      aimCandle = buildCandle(pose, fireTintBlue);
      aimLayer.appendChild(aimCandle);
    }
    aimCandle.style.left = `${pose.x.toFixed(1)}px`;
    aimCandle.style.top = `${pose.y.toFixed(1)}px`;
    aimCandle.style.fontSize = `${pose.size.toFixed(1)}px`;
    aimCandle.style.transform =
      `translate(-50%, -50%) rotate(${pose.deg.toFixed(2)}deg) ` +
      `scale(${(0.94 + 0.12 * clamp(payload.charge, 0, 1)).toFixed(3)})`;
  }

  function ensureAimElements(): void {
    if (aimSvg) return;
    const svg = svgNode('svg', { class: 'lp-aim', 'aria-hidden': 'true' });
    const defs = svgNode('defs', {});
    aimGrad = svgNode('linearGradient', {
      id: 'lp-aim-stroke',
      gradientUnits: 'userSpaceOnUse',
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
    });
    aimGradStart = svgNode('stop', { offset: '0%', 'stop-color': '#ffd27a', 'stop-opacity': 0.72 });
    aimGradEnd = svgNode('stop', { offset: '100%', 'stop-color': '#fff8e2', 'stop-opacity': 1 });
    aimGrad.append(aimGradStart, aimGradEnd);
    defs.append(aimGrad);
    aimSquealGrad = svgNode('linearGradient', {
      id: 'lp-aim-squeal-grad',
      gradientUnits: 'userSpaceOnUse',
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
    });
    aimSquealGrad.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#ffd6e8', 'stop-opacity': 0.36 }),
      svgNode('stop', { offset: '42%', 'stop-color': '#ff4f97', 'stop-opacity': 0.2 }),
      svgNode('stop', { offset: '100%', 'stop-color': '#b81458', 'stop-opacity': 0.04 }),
    );
    defs.append(aimSquealGrad);
    aimSquealFan = svgNode('g', { class: 'aim-squeal-fan' });
    aimSquealFan.style.display = 'none';
    aimSquealWedge = svgNode('path', {
      class: 'aim-squeal-wedge',
      fill: 'url(#lp-aim-squeal-grad)',
    });
    aimSquealEdgeTopUnder = svgNode('line', { class: 'aim-squeal-edge-under' });
    aimSquealEdgeBotUnder = svgNode('line', { class: 'aim-squeal-edge-under' });
    aimSquealEdgeTop = svgNode('line', { class: 'aim-squeal-edge' });
    aimSquealEdgeBot = svgNode('line', { class: 'aim-squeal-edge' });
    aimSquealFan.append(
      aimSquealWedge,
      aimSquealEdgeTopUnder,
      aimSquealEdgeBotUnder,
      aimSquealEdgeTop,
      aimSquealEdgeBot,
    );
    aimSquealArcs = [];
    for (let i = 0; i < 3; i += 1) {
      const under = svgNode('path', { class: 'aim-squeal-arc-under' });
      const top = svgNode('path', { class: 'aim-squeal-arc' });
      aimSquealFan.append(under, top);
      aimSquealArcs.push({ under, top });
    }
    aimUnder = svgNode('line', { class: 'aim-under' });
    aimDash = svgNode('line', { class: 'aim-dash', stroke: 'url(#lp-aim-stroke)' });
    aimHead = svgNode('path', { class: 'aim-head', fill: 'url(#lp-aim-stroke)' });
    aimRingUnder = svgNode('circle', { class: 'aim-ring-under' });
    aimRing = svgNode('circle', { class: 'aim-ring' });
    aimDot = svgNode('circle', { class: 'aim-dot' });
    aimRgTicks = svgNode('g', { class: 'aim-rg-ticks' });
    aimRgTicks.style.display = 'none';
    aimRgTickLines = [];
    for (let i = 0; i < 4; i += 1) {
      const under = svgNode('line', { class: 'aim-rg-tick-under', 'stroke-width': 3.2 });
      const top = svgNode('line', { class: 'aim-rg-tick', 'stroke-width': 1.5 });
      aimRgTicks.append(under, top);
      aimRgTickLines.push({ under, top });
    }
    aimFwArcUnder = svgNode('path', { class: 'aim-fw-arc-under' });
    aimFwArcDash = svgNode('path', { class: 'aim-fw-arc-dash', stroke: 'url(#lp-aim-stroke)' });
    aimFwArcUnder.style.display = 'none';
    aimFwArcDash.style.display = 'none';
    aimFwBurst = svgNode('g', { class: 'aim-fw-burst' });
    aimFwBurst.style.display = 'none';
    aimFwBurstUnder = svgNode('path', { class: 'aim-fw-burst-under' });
    aimFwBurstTop = svgNode('path', { class: 'aim-fw-burst-top' });
    aimFwBurst.append(aimFwBurstUnder, aimFwBurstTop);
    aimSdBrackets = svgNode('g', { class: 'aim-sd-brackets' });
    aimSdBracketUnder = svgNode('path', { class: 'aim-sd-bracket-under' });
    aimSdBracketTop = svgNode('path', { class: 'aim-sd-bracket-top' });
    aimSdBrackets.append(aimSdBracketUnder, aimSdBracketTop);
    svg.append(
      defs,
      aimSquealFan,
      aimUnder,
      aimDash,
      aimFwArcUnder,
      aimFwArcDash,
      aimRingUnder,
      aimRing,
      aimRgTicks,
      aimFwBurst,
      aimSdBrackets,
      aimHead,
      aimDot,
    );
    aimLayer.appendChild(svg);
    aimSvg = svg;
  }

  function setAim(payload: EffectsAimPayload | null): void {
    if (!payload) {
      hideAimCandle();
      hideAimCoin();
      hideNetAimReticle();
      clearPurpleAimCanvas();
      if (aimSvg) aimSvg.style.display = 'none';
      return;
    }
    if (payload.mode === 'purple') {
      hideAimCandle();
      hideAimCoin();
      hideNetAimReticle();
      if (aimSvg) aimSvg.style.display = 'none';
      updatePurpleAimCanvas(aimLayer, payload);
      return;
    }
    clearPurpleAimCanvas();
    ensureAimElements();
    if (payload.mode === 'net') updateNetAimReticle(aimLayer, payload);
    else hideNetAimReticle();
    if (payload.mode === 'fire' || payload.mode === 'firebreath') setAimCandle(payload);
    else hideAimCandle();
    if (payload.mode === 'railgun') setAimCoin(payload);
    else hideAimCoin();
    if (payload.mode === 'sandevistan') prewarmSandevistanPig(template);
    const svg = aimSvg;
    if (
      !svg ||
      !aimUnder ||
      !aimDash ||
      !aimHead ||
      !aimRingUnder ||
      !aimRing ||
      !aimDot ||
      !aimGrad ||
      !aimGradStart ||
      !aimGradEnd
    ) {
      return;
    }
    const { origin, target, width, height, unit } = payload;
    let dx = target.x - origin.x;
    let dy = target.y - origin.y;
    let length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length < 1) {
      dx = payload.facing === 'left' ? -1 : 1;
      dy = 0;
      length = 1;
    }
    const ux = dx / length;
    const uy = dy / length;
    const px = -uy;
    const py = ux;
    const charge = clamp(payload.charge, 0, 1);
    const isWalk = payload.mode === 'walk';
    const isRailgun = payload.mode === 'railgun';
    const isSqueal = payload.mode === 'squeal';
    const isFirework = payload.mode === 'firework';
    const isSandevistan = payload.mode === 'sandevistan';
    const isMeepo = payload.mode === 'meepo';
    const isNet = payload.mode === 'net';
    const accent = AIM_ACCENTS[payload.mode];
    const headLength = 14 + 3 * charge + 4 * unit;
    const headHalf = 7 + 1.8 * charge + 2.4 * unit;
    const tipX = target.x;
    const tipY = target.y;
    let sx: number;
    let sy: number;
    let startDistance: number;
    if (isRailgun) {
      const coinPos = railgunLaunchPoint(payload);
      const cdx = tipX - coinPos.x;
      const cdy = tipY - coinPos.y;
      const cLen = Math.hypot(cdx, cdy);
      if (Number.isFinite(cLen) && cLen > 24 * unit) {
        const coinOffset = Math.min(18 * unit, cLen * 0.35);
        sx = coinPos.x + (cdx / cLen) * coinOffset;
        sy = coinPos.y + (cdy / cLen) * coinOffset;
        startDistance = Math.hypot(sx - origin.x, sy - origin.y);
      } else {
        startDistance = Math.min(34 * unit, length * 0.35);
        sx = origin.x + ux * startDistance;
        sy = origin.y + uy * startDistance;
      }
    } else {
      startDistance = Math.min(34 * unit, length * 0.35);
      sx = origin.x + ux * startDistance;
      sy = origin.y + uy * startDistance;
    }
    const ringRadius = isWalk ? 15 + 3 * unit : 20 - 5.5 * charge + 3 * unit;
    const lineTrim = isWalk || isSandevistan || isNet ? ringRadius + 3 : headLength * 0.85;
    const lineEndX = length > lineTrim + startDistance ? tipX - ux * lineTrim : tipX;
    const lineEndY = length > lineTrim + startDistance ? tipY - uy * lineTrim : tipY;

    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.dataset.mode = payload.mode;
    svg.dataset.ready = String(!isWalk && charge >= 0.99);
    svg.style.display = 'block';
    svg.style.setProperty('--aim-accent', accent);

    aimGrad.setAttribute('x1', sx.toFixed(1));
    aimGrad.setAttribute('y1', sy.toFixed(1));
    aimGrad.setAttribute('x2', tipX.toFixed(1));
    aimGrad.setAttribute('y2', tipY.toFixed(1));
    aimGradStart.setAttribute('stop-color', accent);
    aimGradEnd.setAttribute('stop-color', '#fff8e2');

    for (const line of [aimUnder, aimDash]) {
      line.setAttribute('x1', sx.toFixed(1));
      line.setAttribute('y1', sy.toFixed(1));
      line.setAttribute('x2', lineEndX.toFixed(1));
      line.setAttribute('y2', lineEndY.toFixed(1));
      line.style.display = isFirework ? 'none' : '';
    }
    aimUnder.setAttribute('stroke-width', String(isWalk ? 5.2 : isRailgun ? 3.8 + 0.8 * charge : 6.0 + 1.4 * charge));
    aimDash.setAttribute('stroke-width', String(isWalk ? 2.8 : isRailgun ? 1.85 + 0.65 * charge : 3.0 + 1.1 * charge));
    aimDash.setAttribute('stroke-dasharray', isWalk ? '7 9' : isRailgun ? '7 7' : '10 9');

    if (aimFwArcUnder && aimFwArcDash && aimFwBurst && aimFwBurstUnder && aimFwBurstTop) {
      if (isFirework) {
        const fwOrigin = { x: origin.x, y: origin.y - 6 * unit };
        const ctrl = fireworkArcControl(fwOrigin, { x: tipX, y: tipY }, length);
        const arcPath =
          `M ${fwOrigin.x.toFixed(1)} ${fwOrigin.y.toFixed(1)} ` +
          `Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}`;
        aimFwArcUnder.setAttribute('d', arcPath);
        aimFwArcDash.setAttribute('d', arcPath);
        aimFwArcUnder.setAttribute('stroke-width', String((4.6 + 1.1 * charge).toFixed(2)));
        aimFwArcDash.setAttribute('stroke-width', String((2.4 + 0.9 * charge).toFixed(2)));
        aimFwArcDash.setAttribute('stroke-dasharray', '9 8');
        aimFwArcUnder.style.display = '';
        aimFwArcDash.style.display = '';

        // Festive 8-ray starburst reticle centered on the target point.
        const rays = 8;
        const innerR = Math.max(5.5, (7.5 - 1.5 * charge) * unit);
        const outerLong = (19 + 4.5 * charge) * unit;
        const outerShort = (13.5 + 3 * charge) * unit;
        let rayD = '';
        for (let i = 0; i < rays; i += 1) {
          const a = (i * Math.PI * 2) / rays - Math.PI / 2;
          const rOut = i % 2 === 0 ? outerLong : outerShort;
          rayD +=
            `M ${(Math.cos(a) * innerR).toFixed(1)} ${(Math.sin(a) * innerR).toFixed(1)} ` +
            `L ${(Math.cos(a) * rOut).toFixed(1)} ${(Math.sin(a) * rOut).toFixed(1)} `;
        }
        aimFwBurst.setAttribute('transform', `translate(${tipX.toFixed(1)} ${tipY.toFixed(1)})`);
        aimFwBurstUnder.setAttribute('d', rayD);
        aimFwBurstTop.setAttribute('d', rayD);
        aimFwBurst.style.display = '';
      } else {
        aimFwArcUnder.style.display = 'none';
        aimFwArcDash.style.display = 'none';
        aimFwBurst.style.display = 'none';
      }
    }

    // Target reticle ring + center dot (focuses tighter as charge builds; walk shows gentle drop-ring).
    for (const circle of [aimRingUnder, aimRing]) {
      circle.setAttribute('cx', tipX.toFixed(1));
      circle.setAttribute('cy', tipY.toFixed(1));
      circle.setAttribute('r', ringRadius.toFixed(1));
    }
    aimRingUnder.setAttribute('stroke-width', isWalk ? '4.4' : isRailgun ? '3.8' : '4.8');
    aimRing.setAttribute('stroke-width', isWalk ? '2.2' : isRailgun ? String((1.8 + 0.7 * charge).toFixed(2)) : String((2.2 + 0.9 * charge).toFixed(2)));
    aimDot.setAttribute('cx', tipX.toFixed(1));
    aimDot.setAttribute('cy', tipY.toFixed(1));
    aimDot.setAttribute('r', isWalk ? '3.4' : isRailgun ? String((2.2 + 0.9 * charge).toFixed(2)) : String((2.6 + 1.2 * charge).toFixed(2)));
    updateMeepoAimDots(
      svg,
      aimMeepoDotsRef,
      isMeepo,
      tipX,
      tipY,
      ringRadius,
      payload.count ?? MEEPO_DEFAULT_CLONES,
      charge,
      charge >= 0.99,
    );

    if (aimRgTicks) {
      if (isRailgun) {
        aimRgTicks.style.display = '';
        const innerR = Math.max(5.5, ringRadius * 0.52);
        const outerR = ringRadius + (7 - 2 * charge);
        for (let i = 0; i < 4; i += 1) {
          const a = (i * Math.PI) / 2;
          const x1 = tipX + Math.cos(a) * innerR;
          const y1 = tipY + Math.sin(a) * innerR;
          const x2 = tipX + Math.cos(a) * outerR;
          const y2 = tipY + Math.sin(a) * outerR;
          for (const line of [aimRgTickLines[i].under, aimRgTickLines[i].top]) {
            line.setAttribute('x1', x1.toFixed(1));
            line.setAttribute('y1', y1.toFixed(1));
            line.setAttribute('x2', x2.toFixed(1));
            line.setAttribute('y2', y2.toFixed(1));
          }
        }
      } else {
        aimRgTicks.style.display = 'none';
      }
    }
    if (aimSdBrackets && aimSdBracketUnder && aimSdBracketTop) {
      if (isSandevistan) {
        const r = ringRadius + 7.5 - 3.0 * charge;
        const arm = 8.5 + 2.5 * unit;
        const d =
          `M ${(tipX - r).toFixed(1)} ${(tipY - r + arm).toFixed(1)} V ${(tipY - r).toFixed(1)} H ${(tipX - r + arm).toFixed(1)} ` +
          `M ${(tipX + r - arm).toFixed(1)} ${(tipY - r).toFixed(1)} H ${(tipX + r).toFixed(1)} V ${(tipY - r + arm).toFixed(1)} ` +
          `M ${(tipX + r).toFixed(1)} ${(tipY + r - arm).toFixed(1)} V ${(tipY + r).toFixed(1)} H ${(tipX + r - arm).toFixed(1)} ` +
          `M ${(tipX - r + arm).toFixed(1)} ${(tipY + r).toFixed(1)} H ${(tipX - r).toFixed(1)} V ${(tipY + r - arm).toFixed(1)}`;
        aimSdBracketUnder.setAttribute('d', d);
        aimSdBracketTop.setAttribute('d', d);
        aimSdBrackets.setAttribute('data-active', 'true');
      } else {
        aimSdBrackets.setAttribute('data-active', 'false');
      }
    }

    if (aimSquealFan && aimSquealGrad && aimSquealWedge && aimSquealEdgeTopUnder && aimSquealEdgeBotUnder && aimSquealEdgeTop && aimSquealEdgeBot) {
      if (isSqueal) {
        const snout = mouthStart(payload);
        const sDir = aimDirection(snout, payload);
        const sPx = -sDir.y;
        const sPy = sDir.x;
        const sDist = Math.max(90 * unit, Math.hypot(tipX - snout.x, tipY - snout.y));
        const coneHalf = 0.21 + 0.045 * charge;
        const coneTan = Math.tan(coneHalf);
        const baseOff = 78 * unit;
        const startOff = 10 * unit;
        const startHalf = (startOff + baseOff) * coneTan * 0.56;
        const endHalf = (sDist + baseOff) * coneTan;
        const x0 = snout.x + sDir.x * startOff;
        const y0 = snout.y + sDir.y * startOff;
        const x1 = snout.x + sDir.x * sDist;
        const y1 = snout.y + sDir.y * sDist;
        const topStartX = x0 + sPx * startHalf;
        const topStartY = y0 + sPy * startHalf;
        const botStartX = x0 - sPx * startHalf;
        const botStartY = y0 - sPy * startHalf;
        const topEndX = x1 + sPx * endHalf;
        const topEndY = y1 + sPy * endHalf;
        const botEndX = x1 - sPx * endHalf;
        const botEndY = y1 - sPy * endHalf;
        const bow = Math.min(48 * unit, endHalf * 0.32);
        const endCtrlX = x1 + sDir.x * bow;
        const endCtrlY = y1 + sDir.y * bow;
        aimSquealGrad.setAttribute('x1', x0.toFixed(1));
        aimSquealGrad.setAttribute('y1', y0.toFixed(1));
        aimSquealGrad.setAttribute('x2', x1.toFixed(1));
        aimSquealGrad.setAttribute('y2', y1.toFixed(1));
        aimSquealWedge.setAttribute(
          'd',
          `M ${topStartX.toFixed(1)} ${topStartY.toFixed(1)} ` +
            `L ${topEndX.toFixed(1)} ${topEndY.toFixed(1)} ` +
            `Q ${endCtrlX.toFixed(1)} ${endCtrlY.toFixed(1)} ${botEndX.toFixed(1)} ${botEndY.toFixed(1)} ` +
            `L ${botStartX.toFixed(1)} ${botStartY.toFixed(1)} Z`,
        );
        for (const [edge, sx1, sy1, ex1, ey1] of [
          [aimSquealEdgeTopUnder, topStartX, topStartY, topEndX, topEndY],
          [aimSquealEdgeBotUnder, botStartX, botStartY, botEndX, botEndY],
          [aimSquealEdgeTop, topStartX, topStartY, topEndX, topEndY],
          [aimSquealEdgeBot, botStartX, botStartY, botEndX, botEndY],
        ] as const) {
          edge.setAttribute('x1', sx1.toFixed(1));
          edge.setAttribute('y1', sy1.toFixed(1));
          edge.setAttribute('x2', ex1.toFixed(1));
          edge.setAttribute('y2', ey1.toFixed(1));
        }
        const arcFracs = [0.32, 0.58, 0.84];
        for (let i = 0; i < aimSquealArcs.length; i += 1) {
          const f = arcFracs[i];
          const ad = startOff + (sDist - startOff) * f;
          const ah = (ad + baseOff) * coneTan * (i === 0 ? 0.92 : 0.98);
          const ax = snout.x + sDir.x * ad;
          const ay = snout.y + sDir.y * ad;
          const abow = Math.min(34 * unit, ah * 0.36);
          const pTopX = ax + sPx * ah;
          const pTopY = ay + sPy * ah;
          const pBotX = ax - sPx * ah;
          const pBotY = ay - sPy * ah;
          const pCtrlX = ax + sDir.x * abow;
          const pCtrlY = ay + sDir.y * abow;
          const arcD =
            `M ${pTopX.toFixed(1)} ${pTopY.toFixed(1)} ` +
            `Q ${pCtrlX.toFixed(1)} ${pCtrlY.toFixed(1)} ${pBotX.toFixed(1)} ${pBotY.toFixed(1)}`;
          aimSquealArcs[i].under.setAttribute('d', arcD);
          aimSquealArcs[i].top.setAttribute('d', arcD);
        }
        aimSquealFan.style.display = '';
      } else {
        aimSquealFan.style.display = 'none';
      }
    }

    if (isWalk || isFirework || isSandevistan || isNet) {
      aimHead.style.display = 'none';
    } else {
      aimHead.style.display = '';
      const baseX = tipX - ux * headLength;
      const baseY = tipY - uy * headLength;
      const notchX = tipX - ux * headLength * 0.62;
      const notchY = tipY - uy * headLength * 0.62;
      const headPath =
        `M ${tipX.toFixed(1)} ${tipY.toFixed(1)} ` +
        `L ${(baseX + px * headHalf).toFixed(1)} ${(baseY + py * headHalf).toFixed(1)} ` +
        `L ${notchX.toFixed(1)} ${notchY.toFixed(1)} ` +
        `L ${(baseX - px * headHalf).toFixed(1)} ${(baseY - py * headHalf).toFixed(1)} Z`;
      aimHead.setAttribute('d', headPath);
    }
  }


  /* ---------- Effect execution dispatcher (each cast returns a cancel handle) ---------- */

  const NOOP_HANDLE: FxCancelHandle = { cancel() {} };

  function execute(payload: EffectsExecutePayload): FxCancelHandle {
    switch (payload.mode) {
      case 'sonic':
        return captureCastCleanup((reg) => runSonicCanvas(fxLayer, template, payload, reg));
      case 'laser':
        return captureCastCleanup((reg) => runLaserCanvas(fxLayer, payload, reg));
      case 'ram':
        return captureCastCleanup((reg) => runRamCanvas(fxLayer, payload, reg));
      case 'blessing':
        return runBlessingFx(stageApi, payload);
      case 'herd':
        return runHerdFx(stageApi, herdLayerPool, payload);
      case 'fire':
        fireTintBlue = null;
        return runCandleFx(stageApi, payload);
      case 'firebreath': {
        const blue = fireTintBlue ?? pickFireBlue();
        lastFirebreathBlue = blue;
        fireTintBlue = null;
        return captureCastCleanup((reg) => runFireCanvas(fxLayer, payload, blue, reg));
      }
      case 'squeal':
        return captureCastCleanup((reg) => runSquealCanvas(fxLayer, payload, reg));
      case 'railgun':
        return runRailgunFx(stageApi, railgunSprites, payload);
      case 'firework':
        return runFireworkFx(stageApi, fireworkSprites, payload);
      case 'sandevistan':
        return captureCastCleanup((reg) => runSandevistanCanvas(fxLayer, template, payload, reg));
      case 'meepo':
        return captureCastCleanup((reg) => runMeepoFx(fxLayer, template, payload, reg));
      case 'purple':
        return captureCastCleanup((reg) => runPurpleCanvas(stage, payload, reg));
      case 'net':
        return captureCastCleanup((reg) => runNetFx(fxLayer, payload, reg));
      default:
        return NOOP_HANDLE;
    }
  }

  function dispose(): void {
    if (rafId !== 0) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTs = 0;
    clearMeepoFx();
    clearPurpleAimCanvas();
    hideNetAimReticle();
    herdLayerPool.clear();
    for (const task of [...tasks]) task.end();
    tasks.clear();
    for (const fn of [...cleanups]) fn();
    cleanups.clear();
    fxLayer.replaceChildren();
    aimLayer.replaceChildren();
    aimSvg = null;
    aimUnder = null;
    aimDash = null;
    aimHead = null;
    aimRingUnder = null;
    aimRing = null;
    aimDot = null;
    aimGrad = null;
    aimGradStart = null;
    aimGradEnd = null;
    aimCandle = null;
    aimCoin = null;
    aimRgArcsSvg = null;
    aimRgArcEls = [];
    aimRgTicks = null;
    aimRgTickLines = [];
    aimSquealFan = null;
    aimSquealGrad = null;
    aimSquealWedge = null;
    aimSquealEdgeTopUnder = null;
    aimSquealEdgeBotUnder = null;
    aimSquealEdgeTop = null;
    aimSquealEdgeBot = null;
    aimSquealArcs = [];
    aimFwArcUnder = null;
    aimFwArcDash = null;
    aimFwBurst = null;
    aimFwBurstUnder = null;
    aimFwBurstTop = null;
    aimSdBrackets = null;
    aimSdBracketUnder = null;
    aimSdBracketTop = null;
    aimMeepoDotsRef.current = null;
    aimRgState = null;
    aimRgTask = null;
    fireTintBlue = null;
  }

  return {
    setAim,
    execute,
    clearMeepo: clearMeepoFx,
    dispose,
    wasLastFirebreathBlue: () => lastFirebreathBlue,
  };
}
