import type { EffectsExecutePayload } from '../preload/effects';
import { createBundledEmojiNode } from './emoji';
import { buildCandle, candlePose } from './fire-fx';
import {
  aimDirection,
  clamp,
  rand,
  smoothstep,
  type FxCancelHandle,
  type LongPressStage,
} from './longpress-shared';

/** 红蜡烛: 🕯️ candle + 🔥 emoji flames sprayed toward the aim point. */
export function runCandleFx(
  stage: LongPressStage,
  payload: EffectsExecutePayload,
): FxCancelHandle {
  const layer = stage.createLayer('fire');
  const unit = clamp(payload.unit, 0.55, 1.4);
  const charge = clamp(payload.charge, 0, 1);
  const total = clamp(payload.durationMs, 300, 8000) / 1000;
  const fadeTail = Math.min(0.22, total * 0.28);
  layer.dataset.tint = 'red';
  const pose = candlePose(payload, charge);
  const candle = buildCandle(pose, false);

  const target = payload.target;
  const targetDist = Math.hypot(target.x - pose.wickX, target.y - pose.wickY);
  const travelDir = aimDirection({ x: pose.wickX, y: pose.wickY }, payload);
  const perp = { x: -travelDir.y, y: travelDir.x };
  const spread = (44 + 42 * charge) * unit;
  const stopRadius = clamp(targetDist * 0.24, 24 * unit, (72 + 58 * charge) * unit);
  const spacing = 1 / (11 + 1.5 * charge);

  const wickFlare = document.createElement('div');
  wickFlare.className = 'lp-fire-wick';
  const flareSize = (32 + 12 * charge) * unit;
  wickFlare.style.width = `${flareSize.toFixed(1)}px`;
  wickFlare.style.height = `${flareSize.toFixed(1)}px`;
  wickFlare.style.left = `${pose.wickX.toFixed(1)}px`;
  wickFlare.style.top = `${pose.wickY.toFixed(1)}px`;
  layer.appendChild(wickFlare);
  layer.appendChild(candle);

  interface Flame {
    el: HTMLDivElement;
    born: number;
    life: number;
    flight: number;
    startX: number;
    startY: number;
    ctrlX: number;
    ctrlY: number;
    stopX: number;
    stopY: number;
    rot0: number;
    rot1: number;
    floatAmp: number;
    floatPhase: number;
  }
  const flames: Flame[] = [];

  const spawnFlame = (born: number): void => {
    const size = clamp((34 + 16 * charge) * unit * rand(0.84, 1.18), 22, 66);
    const startX = pose.wickX + rand(-5, 5) * unit;
    const startY = pose.wickY + rand(-5, 5) * unit;
    const el = document.createElement('div');
    el.className = 'lp-fire-emoji';
    el.style.width = `${(size * 1.4).toFixed(1)}px`;
    el.style.height = `${(size * 1.4).toFixed(1)}px`;
    el.style.fontSize = `${size.toFixed(1)}px`;
    el.style.opacity = '0';
    el.style.transform = `translate3d(${startX.toFixed(1)}px, ${startY.toFixed(1)}px, 0) translate(-50%, -50%) scale(0.5)`;
    const glyph = createBundledEmojiNode('fire', 'lp-fire-emoji-glyph');
    el.appendChild(glyph);
    layer.appendChild(el);

    const stopAngle = rand(0, Math.PI * 2);
    const stopDist = Math.sqrt(Math.random()) * stopRadius;
    const stopX = target.x + Math.cos(stopAngle) * stopDist;
    const stopY = target.y + Math.sin(stopAngle) * stopDist;
    const lateral = rand(-1, 1) * spread;
    const alongBias = rand(0.42, 0.62);
    const ctrlX = startX + (stopX - startX) * alongBias + perp.x * lateral;
    const ctrlY = startY + (stopY - startY) * alongBias + perp.y * lateral;
    const dist = Math.hypot(stopX - startX, stopY - startY);
    const speed = (540 + 140 * charge) * unit;
    const flight = clamp(dist / speed, 0.34, 0.82);
    const linger = rand(0.55, 0.95);
    const remaining = Math.max(0.08, total - born);
    const life = Math.min(flight + linger, remaining);
    const rot0 = rand(-18, 18);
    const rot1 = clamp(rot0 + rand(-12, 12), -18, 18);
    flames.push({
      el,
      born,
      life,
      flight,
      startX,
      startY,
      ctrlX,
      ctrlY,
      stopX,
      stopY,
      rot0,
      rot1,
      floatAmp: rand(1.5, 4) * unit,
      floatPhase: rand(0, Math.PI * 2),
    });
  };

  const updateFlame = (flame: Flame, elapsed: number): boolean => {
    const age = elapsed - flame.born;
    if (age >= flame.life) {
      flame.el.remove();
      return false;
    }
    if (age < 0) return true;
    const u = clamp(age / flame.flight, 0, 1);
    const p = 1 - Math.pow(1 - u, 3);
    const inv = 1 - p;
    let x = inv * inv * flame.startX + 2 * inv * p * flame.ctrlX + p * p * flame.stopX;
    let y = inv * inv * flame.startY + 2 * inv * p * flame.ctrlY + p * p * flame.stopY;
    if (u >= 1) {
      const lingerAge = age - flame.flight;
      x += Math.sin(lingerAge * 2.6 + flame.floatPhase) * flame.floatAmp;
      y +=
        Math.cos(lingerAge * 2.1 + flame.floatPhase * 1.7) * flame.floatAmp * 0.75 -
        lingerAge * 5 * unit;
    }
    const lifeFrac = clamp(age / flame.life, 0, 1);
    const fadeIn = clamp(age / 0.05, 0, 1);
    const fadeOut = 1 - Math.pow(lifeFrac, 1.25);
    const opacity = fadeIn * fadeOut * (0.94 + 0.06 * Math.sin(age * 19 + flame.floatPhase));
    const pop = 0.6 + 0.42 * (1 - Math.pow(1 - clamp(age / 0.24, 0, 1), 2));
    const shrink = 1 - 0.2 * smoothstep(0.55, 1, lifeFrac);
    const scale = pop * shrink * (1 + 0.03 * Math.sin(age * 14 + flame.floatPhase));
    const rot =
      flame.rot0 + (flame.rot1 - flame.rot0) * p + Math.sin(age * 2.4 + flame.floatPhase) * 2.5;
    flame.el.style.transform =
      `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) ` +
      `rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    flame.el.style.opacity = opacity.toFixed(3);
    return true;
  };

  let spawnAcc = spacing;
  const startTs = performance.now();
  return stage.addTask(
    startTs,
    (elapsed, dt) => {
      if (elapsed >= total) return false;
      const fade = elapsed > total - fadeTail ? clamp((total - elapsed) / fadeTail, 0, 1) : 1;
      layer.style.opacity = fade.toFixed(3);
      const sway = pose.deg + Math.sin(elapsed * 19) * 2.4;
      const pulse = 1 + 0.035 * Math.sin(elapsed * 23);
      candle.style.transform = `translate(-50%, -50%) rotate(${sway.toFixed(2)}deg) scale(${((0.94 + 0.12 * charge) * pulse).toFixed(3)})`;
      const flarePulse =
        0.86 + 0.12 * Math.sin(elapsed * 31) + 0.09 * Math.sin(elapsed * 47 + 1.1);
      wickFlare.style.transform = `translate(-50%, -50%) scale(${flarePulse.toFixed(3)})`;
      wickFlare.style.opacity = (0.5 + 0.14 * Math.sin(elapsed * 37)).toFixed(3);
      spawnAcc += dt;
      while (spawnAcc >= spacing) {
        spawnAcc -= spacing;
        if (elapsed <= total - 0.1) {
          spawnFlame(elapsed);
          if (Math.random() < 0.18 + 0.22 * charge) spawnFlame(elapsed + 0.02);
        }
      }
      for (let i = flames.length - 1; i >= 0; i -= 1) {
        if (!updateFlame(flames[i], elapsed)) flames.splice(i, 1);
      }
      return true;
    },
    () => {
      for (const flame of flames) flame.el.remove();
      flames.length = 0;
      layer.remove();
    },
  );
}
