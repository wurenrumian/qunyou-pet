import type { EffectsExecutePayload } from '../preload/effects';
import {
  clamp,
  directionOf,
  spawnSparks,
  waitAnim,
  type FxCancelHandle,
  type LongPressStage,
  type Point,
} from './longpress-shared';

const BLESSING_FADE_MS = 340;
const STICKER_SIZE = 108;

/** Blessing: throw the ㊗️ sticker and stick it on the target. */
export function runBlessingFx(
  stage: LongPressStage,
  payload: EffectsExecutePayload,
): FxCancelHandle {
  const layer = stage.createLayer('blessing');
  const dir = directionOf(payload);
  const unit = clamp(payload.unit, 0.8, 1.25);
  const size = STICKER_SIZE * unit;
  const start: Point = {
    x: clamp(payload.origin.x + dir.x * 30 * unit, 0, payload.width),
    y: clamp(payload.origin.y - 8 * unit, 0, payload.height),
  };
  const end: Point = { x: payload.target.x, y: payload.target.y };
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  const lift = Math.min(150, 52 + distance * 0.2);
  const control: Point = {
    x: (start.x + end.x) / 2,
    y: Math.min(start.y, end.y) - lift,
  };
  const flight = 0.4 + 0.12 * payload.charge;
  const spin = Math.PI * 4 * (dir.x >= 0 ? 1 : -1);
  const sticker = document.createElement('div');
  sticker.className = 'lp-sticker';
  sticker.style.width = `${size.toFixed(1)}px`;
  sticker.style.height = `${size.toFixed(1)}px`;
  const emoji = document.createElement('canvas');
  emoji.className = 'lp-sticker-emoji';
  emoji.setAttribute('aria-hidden', 'true');
  const pixelRatio = Math.min(2, (window.devicePixelRatio || 1) * 1.3);
  emoji.width = Math.max(1, Math.round(size * pixelRatio));
  emoji.height = Math.max(1, Math.round(size * pixelRatio));
  const ctx = emoji.getContext('2d');
  if (ctx) {
    ctx.scale(pixelRatio, pixelRatio);
    ctx.font = `${(size * 0.82).toFixed(1)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const glyph = '㊗️';
    const metrics = ctx.measureText(glyph);
    const inkWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
    const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    if (Number.isFinite(inkWidth) && Number.isFinite(inkHeight) && inkWidth > 0 && inkHeight > 0) {
      const originX =
        size / 2 - (metrics.actualBoundingBoxRight - metrics.actualBoundingBoxLeft) / 2;
      const originY =
        size / 2 - (metrics.actualBoundingBoxDescent - metrics.actualBoundingBoxAscent) / 2;
      ctx.fillText(glyph, originX, originY);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, size / 2, size / 2);
    }
  }
  sticker.appendChild(emoji);
  layer.appendChild(sticker);

  let landed = false;
  let lastTrailAt = 0;
  const startTs = performance.now();
  return stage.addTask(
    startTs,
    (elapsed) => {
      const hold = clamp(payload.durationMs / 1000, 0.2, 8);
      const fade = BLESSING_FADE_MS / 1000;
      const total = flight + hold + fade;
      if (elapsed >= total) return false;
      let x: number;
      let y: number;
      let rot: number;
      let scale: number;
      let opacity = 1;
      if (elapsed < flight) {
        const t = clamp(elapsed / flight, 0, 1);
        const e = t * t * (3 - 2 * t);
        const inv = 1 - e;
        x = inv * inv * start.x + 2 * inv * e * control.x + e * e * end.x;
        y = inv * inv * start.y + 2 * inv * e * control.y + e * e * end.y;
        rot = spin * e;
        scale = 0.42 + 0.66 * e;
        if (elapsed - lastTrailAt >= 0.042) {
          lastTrailAt = elapsed;
          spawnSparks(layer, x, y, 2, ['#ffe580', '#ff8c7a', '#fff7d6'], 8, 28, 3, 6, 320);
        }
      } else {
        const after = elapsed - flight;
        if (!landed) {
          landed = true;
          spawnSparks(
            layer,
            end.x,
            end.y,
            14,
            ['#ffe066', '#ff6b6b', '#ffb24a', '#fff4c9'],
            24,
            86,
            3.5,
            8,
            480,
          );
          const pop = document.createElement('div');
          pop.className = 'lp-blessing-pop';
          pop.style.left = `${end.x.toFixed(1)}px`;
          pop.style.top = `${end.y.toFixed(1)}px`;
          layer.appendChild(pop);
          waitAnim(
            pop,
            [
              { transform: 'translate(-50%, -50%) scale(0.45)', opacity: 0.95 },
              { transform: 'translate(-50%, -50%) scale(1.65)', opacity: 0 },
            ],
            { duration: 380, easing: 'ease-out', fill: 'forwards' },
          );
          const outer = document.createElement('div');
          outer.className = 'lp-blessing-pop lp-blessing-pop-outer';
          outer.style.left = `${end.x.toFixed(1)}px`;
          outer.style.top = `${end.y.toFixed(1)}px`;
          layer.appendChild(outer);
          waitAnim(
            outer,
            [
              { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0.85 },
              { transform: 'translate(-50%, -50%) scale(2.2)', opacity: 0 },
            ],
            { duration: 480, delay: 55, easing: 'ease-out', fill: 'forwards' },
          );
        }
        x = end.x;
        y = end.y;
        const settle = Math.exp(-after * 13) * Math.cos(after * 30);
        rot = (-0.15 + 0.12 * settle) * (dir.x >= 0 ? 1 : -1);
        scale = 1 + 0.27 * settle;
        if (after > hold) {
          const f = clamp(1 - (after - hold) / fade, 0, 1);
          opacity = f;
          scale = 1 + 0.05 * (1 - f);
          rot += 0.1 * (1 - f);
        }
      }
      sticker.style.transform =
        `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px, 0) ` +
        `rotate(${rot.toFixed(4)}rad) scale(${scale.toFixed(3)})`;
      sticker.style.opacity = opacity.toFixed(3);
      return true;
    },
    () => layer.remove(),
  );
}
