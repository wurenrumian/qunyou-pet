import type { EffectsExecutePayload } from '../preload/effects';
import { getCachedSonicSprites } from './sonic-fx';
import {
  clamp,
  directionOf,
  rand,
  rayExit,
  smoothstep,
  waitAnim,
  type FxCancelHandle,
  type LongPressStage,
} from './longpress-shared';

interface HerdLayerPair {
  dust: HTMLDivElement;
  pig: HTMLDivElement;
  token: object | null;
}

/**
 * Per-window persistent 2-pair layer pool for 猪群 (herd) so overlapping casts avoid
 * creating fresh full-screen compositing layers while remaining strictly isolated per window.
 */
export interface HerdLayerPool {
  take(): HerdLayerPair;
  clear(): void;
}

export function createHerdLayerPool(fxLayer: HTMLElement): HerdLayerPool {
  const makePair = (): HerdLayerPair => {
    const dust = document.createElement('div');
    dust.className = 'lp-layer';
    const pig = document.createElement('div');
    pig.className = 'lp-layer';
    fxLayer.append(dust, pig);
    return { dust, pig, token: null };
  };
  const pairs = [makePair(), makePair()];
  let cursor = 0;
  return {
    take(): HerdLayerPair {
      const pair = pairs[cursor % pairs.length];
      cursor += 1;
      pair.dust.replaceChildren();
      pair.pig.replaceChildren();
      return pair;
    },
    clear(): void {
      for (const pair of pairs) {
        pair.token = null;
        pair.dust.replaceChildren();
        pair.pig.replaceChildren();
      }
    },
  };
}

/** Herd: a stampeding flood of piglets across the screen. */
export function runHerdFx(
  stage: LongPressStage,
  pool: HerdLayerPool,
  payload: EffectsExecutePayload,
): FxCancelHandle {
  const herdPair = pool.take();
  const runToken: object = {};
  herdPair.token = runToken;
  const dustLayer = herdPair.dust;
  const pigLayer = herdPair.pig;
  const dir = directionOf(payload);
  const perp = { x: -dir.y, y: dir.x };
  const unit = clamp(payload.unit, 0.8, 1.15);
  const back =
    rayExit(payload.origin, { x: -dir.x, y: -dir.y }, payload.width, payload.height) + 110;
  const forward = rayExit(payload.origin, dir, payload.width, payload.height) + 100;
  const bandHalf = 88 * unit;
  const totalSeconds = clamp(payload.durationMs / 1000, 0.8, 8);
  const count = clamp(Math.round(payload.count), 4, 80);
  const COLUMN_U = 0.3;

  interface Runner {
    el: HTMLElement | SVGSVGElement | null;
    lastOpacity: number;
    size: number;
    delay: number;
    travel: number;
    startU: number;
    lateral: number;
    wobble: number;
    phase: number;
    hopCycles: number;
    hopHeight: number;
    flip: number;
    tilt: number;
  }
  const runners: Runner[] = [];
  const vertical = Math.abs(dir.y) > Math.abs(dir.x);
  const laneCount = Math.min(4, count);
  const rows = Math.max(1, Math.ceil(count / laneCount));
  for (let i = 0; i < count; i += 1) {
    const size = rand(42, 74) * unit;
    const lane = i % laneCount;
    const row = Math.floor(i / laneCount);
    const lateral = ((lane + 0.5) / laneCount) * 2 - 1;
    const laneStagger = (lane - (laneCount - 1) / 2) * 0.022;
    const startU =
      -0.06 - COLUMN_U + ((row + 0.5) / rows) * COLUMN_U + laneStagger + rand(-0.01, 0.01);
    const delay = rand(0, totalSeconds * 0.03);
    const travel = rand(totalSeconds * 0.66, totalSeconds * 0.72);
    runners.push({
      el: null,
      lastOpacity: -1,
      size,
      delay,
      travel,
      startU,
      lateral: lateral * bandHalf * 0.82 + rand(-7, 7),
      wobble: rand(3, 7),
      phase: rand(0, Math.PI * 2),
      hopCycles: rand(3.5, 6),
      hopHeight: rand(7, 16),
      flip: dir.x > 0.15 ? -1 : 1,
      tilt: vertical ? (dir.y > 0 ? 0.28 : -0.28) : 0,
    });
  }

  let remaining = runners.length;
  const startTs = performance.now();
  let dustAccumulator = 0;
  const spawnHerdDust = (x: number, y: number): void => {
    const dust = document.createElement('div');
    dust.className = 'lp-herd-dust';
    const size = rand(34, 72) * unit;
    dust.style.width = `${size.toFixed(1)}px`;
    dust.style.height = `${(size * 0.78).toFixed(1)}px`;
    dust.style.left = `${(x + rand(-16, 16)).toFixed(1)}px`;
    dust.style.top = `${(y + rand(-2, 10)).toFixed(1)}px`;
    dustLayer.appendChild(dust);
    waitAnim(
      dust,
      [
        { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0 },
        { transform: 'translate(-50%, -46%) scale(1)', opacity: 0.78, offset: 0.28 },
        {
          transform: `translate(calc(-50% + ${(-dir.x * rand(10, 28)).toFixed(1)}px), calc(-50% - ${(18 + size * 0.35).toFixed(1)}px)) scale(${rand(1.4, 1.85).toFixed(2)})`,
          opacity: 0,
        },
      ],
      {
        duration: rand(520, 800),
        easing: 'cubic-bezier(0.16, 0.7, 0.3, 1)',
        fill: 'forwards',
      },
    );
  };

  return stage.addTask(
    startTs,
    (elapsed, dt) => {
      if (herdPair.token !== runToken) return false;
      const visible: { x: number; y: number; size: number }[] = [];
      for (const runner of runners) {
        const local = elapsed - runner.delay;
        if (local < 0) continue;
        const u = runner.startU + local / runner.travel;
        if (!runner.el) {
          if (u < -0.03) continue;
          const sprites = getCachedSonicSprites();
          if (sprites) {
            const c = document.createElement('canvas');
            const px = Math.max(1, Math.round(runner.size * 2));
            c.width = px;
            c.height = px;
            c.style.width = `${runner.size}px`;
            c.style.height = `${runner.size}px`;
            c.getContext('2d')?.drawImage(sprites.hero, 0, 0, px, px);
            c.classList.add('lp-pig', 'lp-herd-pig');
            c.style.opacity = '0';
            pigLayer.appendChild(c);
            runner.el = c;
          } else {
            const pig = stage.createPig(runner.size);
            pig.classList.add('lp-herd-pig');
            pig.style.opacity = '0';
            pigLayer.appendChild(pig);
            runner.el = pig;
          }
        }
        const el = runner.el;
        if (!el || !el.isConnected) continue;
        if (u >= 1) {
          el.remove();
          remaining -= 1;
          continue;
        }
        const along = -back + (back + forward) * u;
        const lateral =
          runner.lateral + Math.sin(u * Math.PI * 2.4 + runner.phase * 0.35) * runner.wobble;
        const hop =
          Math.abs(Math.sin(u * Math.PI * runner.hopCycles + runner.phase)) * runner.hopHeight;
        const x = payload.origin.x + dir.x * along + perp.x * lateral;
        const y = payload.origin.y + dir.y * along + perp.y * lateral - hop;
        const edgeFade = smoothstep(0, 0.07, u) * (1 - smoothstep(0.92, 1, u));
        const bounce = 1 + 0.1 * Math.sin(u * Math.PI * runner.hopCycles * 2 + runner.phase);
        const rot = runner.tilt + Math.sin(u * Math.PI * 5 + runner.phase) * 0.1;
        el.style.transform =
          `translate3d(${(x - runner.size / 2).toFixed(1)}px, ${(y - runner.size / 2).toFixed(1)}px, 0) ` +
          `rotate(${rot.toFixed(3)}rad) scale(${(runner.flip * bounce).toFixed(3)}, ${bounce.toFixed(3)})`;
        if (Math.abs(edgeFade - runner.lastOpacity) > 0.01) {
          runner.lastOpacity = edgeFade;
          el.style.opacity = edgeFade.toFixed(3);
        }
        if (edgeFade > 0.18) visible.push({ x, y, size: runner.size });
      }
      dustAccumulator += dt;
      while (dustAccumulator >= 0.05) {
        dustAccumulator -= 0.05;
        for (let n = 0; n < 2 && visible.length > 0; n += 1) {
          const pick = visible[Math.floor(Math.random() * visible.length)];
          const drift = rand(-bandHalf * 0.55, bandHalf * 0.55);
          spawnHerdDust(
            pick.x + dir.x * rand(-42, -6) + perp.x * drift,
            pick.y + pick.size * 0.3 + perp.y * drift,
          );
        }
      }
      return remaining > 0;
    },
    () => {
      if (herdPair.token === runToken) {
        herdPair.token = null;
        dustLayer.replaceChildren();
        pigLayer.replaceChildren();
      }
    },
  );
}
