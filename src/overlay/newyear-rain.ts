/**
 * Lightweight festive red-envelope (红包) and gold-ingot (金元宝) rain shown in the effects overlay
 * exclusively while 《恭喜发财》 is actively playing.
 *
 * Pure DOM + CSS keyframes inside an isolated `.ny-rain-layer` container: zero canvas loops,
 * zero JS timers, zero `<defs>` IDs, and `pointer-events: none` throughout so clicks, drags,
 * and long-press effects work undisturbed.
 */

export interface NewYearRainController {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

const ITEM_COUNT = 16;

const RED_ENVELOPE_SVG =
  '<svg viewBox="0 0 36 44" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<rect x="3" y="3" width="30" height="38" rx="4.2" fill="#cf222c" stroke="#8d111a" stroke-width="1.2" />' +
  '<rect x="6" y="6" width="24" height="32" rx="2.6" fill="none" stroke="#f5c956" stroke-width="0.9" opacity="0.7" />' +
  '<path d="M3.6 7.5 Q18 22.5 32.4 7.5 L32.4 5.8 Q32 3.4 29 3.4 L7 3.4 Q4 3.4 3.6 5.8 Z" fill="#e1343c" stroke="#8d111a" stroke-width="0.9" stroke-linejoin="round" />' +
  '<path d="M4.2 8.2 Q18 21.8 31.8 8.2" fill="none" stroke="#ffd866" stroke-width="1.5" stroke-linecap="round" />' +
  '<circle cx="18" cy="18.2" r="5.2" fill="#f5be35" stroke="#9e6208" stroke-width="0.9" />' +
  '<circle cx="18" cy="18.2" r="3.6" fill="none" stroke="#fff3b5" stroke-width="0.7" opacity="0.9" />' +
  '<rect x="16.4" y="16.6" width="3.2" height="3.2" rx="0.4" fill="#cf222c" />' +
  '<path d="M10.5 33.5 H25.5" fill="none" stroke="#ffd866" stroke-width="0.9" stroke-linecap="round" opacity="0.45" />' +
  '</svg>';

const GOLD_INGOT_SVG =
  '<svg viewBox="0 0 44 30" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<ellipse cx="22" cy="11.2" rx="10.2" ry="6.8" fill="#ffd95e" stroke="#9c6106" stroke-width="1.2" />' +
  '<path d="M16.2 9.2 C19.2 6.8 24.8 6.8 27.8 9.2" fill="none" stroke="#fffbe0" stroke-width="1.6" stroke-linecap="round" />' +
  '<path d="M3.2 12.2 C9.2 17.0 15.8 17.8 22 17.8 C28.2 17.8 34.8 17.0 40.8 12.2 C42.0 18.8 37.8 26.2 29.8 27.2 C25.2 27.8 18.8 27.8 14.2 27.2 C6.2 26.2 2.0 18.8 3.2 12.2 Z" fill="#f2b224" stroke="#8f5806" stroke-width="1.25" stroke-linejoin="round" />' +
  '<path d="M5.6 15.2 C11.0 19.0 16.5 19.6 22 19.6 C27.5 19.6 33.0 19.0 38.4 15.2" fill="none" stroke="#ffe98f" stroke-width="1.5" stroke-linecap="round" opacity="0.9" />' +
  '<path d="M10.5 23.8 C16.0 25.4 28.0 25.4 33.5 23.8" fill="none" stroke="#c9800c" stroke-width="1.1" stroke-linecap="round" opacity="0.65" />' +
  '<circle cx="36.2" cy="14.2" r="1.4" fill="#fffbe0" opacity="0.9" />' +
  '</svg>';

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function createNewYearRain(stage: HTMLElement): NewYearRainController {
  let layer: HTMLDivElement | null = null;

  function buildItem(index: number): HTMLDivElement {
    const isIngot = index % 2 === 1;
    const item = document.createElement('div');
    item.className = isIngot ? 'ny-rain-item ny-rain-ingot' : 'ny-rain-item ny-rain-envelope';

    // Stratified horizontal placement across the screen width so items feel airy and balanced.
    const slotWidth = 92 / ITEM_COUNT;
    const leftPct = 4 + index * slotWidth + rand(-slotWidth * 0.34, slotWidth * 0.34);
    const clampedLeft = Math.max(3, Math.min(95, leftPct));
    const dur = rand(7.8, 12.6);
    const delay = -rand(0, dur);
    const swayDur = rand(2.6, 4.2);
    const swayX = rand(14, 28) * (Math.random() < 0.5 ? -1 : 1);
    const rotA = rand(-18, -6);
    const rotB = rand(6, 18);
    const scale = isIngot ? rand(0.84, 1.12) : rand(0.8, 1.08);
    const staticTop = rand(10, 82);

    item.style.left = `${clampedLeft.toFixed(2)}%`;
    item.style.setProperty('--ny-dur', `${dur.toFixed(2)}s`);
    item.style.setProperty('--ny-delay', `${delay.toFixed(2)}s`);
    item.style.setProperty('--ny-sway-dur', `${swayDur.toFixed(2)}s`);
    item.style.setProperty('--ny-sway-x', `${swayX.toFixed(1)}px`);
    item.style.setProperty('--ny-rot-a', `${rotA.toFixed(1)}deg`);
    item.style.setProperty('--ny-rot-b', `${rotB.toFixed(1)}deg`);
    item.style.setProperty('--ny-scale', scale.toFixed(3));
    item.style.setProperty('--ny-static-top', `${staticTop.toFixed(1)}%`);

    const inner = document.createElement('div');
    inner.className = 'ny-rain-inner';
    inner.innerHTML = isIngot ? GOLD_INGOT_SVG : RED_ENVELOPE_SVG;
    item.appendChild(inner);
    return item;
  }

  function start(): void {
    if (layer && layer.isConnected) return;
    stop();
    const nextLayer = document.createElement('div');
    nextLayer.className = 'ny-rain-layer';
    nextLayer.setAttribute('aria-hidden', 'true');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < ITEM_COUNT; i += 1) {
      frag.appendChild(buildItem(i));
    }
    nextLayer.appendChild(frag);
    stage.appendChild(nextLayer);
    layer = nextLayer;
  }

  function stop(): void {
    if (layer) {
      layer.remove();
      layer = null;
    }
    // Also clean any stray layer node if DOM was manipulated externally.
    stage.querySelectorAll('.ny-rain-layer').forEach((node) => node.remove());
  }

  return {
    start,
    stop,
    isRunning: () => layer !== null && layer.isConnected,
  };
}
