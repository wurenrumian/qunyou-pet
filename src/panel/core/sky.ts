import { computeSkyState, moonPhasePath, type SkyState } from '../../shared/sky';
import { el } from './dom';

/* ---------- T-0034: local-time sky, sunrise/sunset and moon phase ---------- */

const penScene = el<HTMLDivElement>('penScene');
const sceneSun = penScene.querySelector<SVGGElement>('#sceneSun') as SVGGElement;
const sceneMoon = penScene.querySelector<SVGGElement>('#sceneMoon') as SVGGElement;
const moonPhasePathEl = penScene.querySelector<SVGPathElement>('#moonPhasePath') as SVGPathElement;

let skyTimer: number | null = null;
let skyRunning = false;
let lastMoonKey = '';
let forcedDay = false;

function sunPosition(state: SkyState): { x: number; y: number } {
  if (state.kind === 'day') {
    const progress = state.dayProgress ?? 0.5;
    return { x: 104 + progress * 386, y: 92 - Math.sin(Math.PI * progress) * 58 };
  }
  if (state.kind === 'dawn') return { x: 104, y: 96 };
  if (state.kind === 'dusk') return { x: 490, y: 96 };
  return state.nightProgress < 0.5 ? { x: 490, y: 104 } : { x: 104, y: 104 };
}

function applyForcedDaySky(): void {
  penScene.dataset.sky = 'day';
  const sun = sunPosition({ kind: 'day', dayProgress: 0.5 } as SkyState);
  sceneSun.style.transform = `translate(${sun.x.toFixed(1)}px, ${sun.y.toFixed(1)}px)`;
}

function moonPosition(state: SkyState): { x: number; y: number } {
  const progress = Math.max(0, Math.min(1, state.nightProgress));
  return { x: 338 - progress * 28, y: 66 - Math.sin(Math.PI * progress) * 26 };
}

function scheduleSkyUpdate(now: Date, state?: SkyState): void {
  if (skyTimer !== null) window.clearTimeout(skyTimer);
  if (!skyRunning) return;
  const untilChange = state ? state.nextChange.getTime() - now.getTime() + 300 : 60_000;
  const delay = Math.max(1000, Math.min(60_000, untilChange));
  skyTimer = window.setTimeout(() => {
    skyTimer = null;
    updateSkyScene();
  }, delay);
}

function updateSkyScene(): void {
  if (document.hidden) return;
  const now = new Date();
  if (forcedDay) {
    applyForcedDaySky();
    scheduleSkyUpdate(now);
    return;
  }
  let state: SkyState;
  try {
    state = computeSkyState(now);
  } catch (error) {
    console.error('[panel] sky update failed', error);
    return;
  }
  penScene.dataset.sky = state.kind;
  penScene.dataset.moon = state.moon.key;
  penScene.dataset.locationSource = state.locationSource;
  penScene.dataset.sunrise = state.sunrise ? String(state.sunrise.getTime()) : '';
  penScene.dataset.sunset = state.sunset ? String(state.sunset.getTime()) : '';
  penScene.dataset.moonPhase = state.moon.phase.toFixed(4);
  penScene.dataset.moonIllumination = state.moon.illumination.toFixed(3);
  penScene.dataset.sunAltitude = state.sunAltitude.toFixed(1);

  const sun = sunPosition(state);
  sceneSun.style.transform = `translate(${sun.x.toFixed(1)}px, ${sun.y.toFixed(1)}px)`;
  const moon = moonPosition(state);
  sceneMoon.style.transform = `translate(${moon.x.toFixed(1)}px, ${moon.y.toFixed(1)}px)`;
  const moonKey = `${state.moon.key}:${Math.round(state.moon.phase * 200)}`;
  if (moonKey !== lastMoonKey) {
    lastMoonKey = moonKey;
    moonPhasePathEl.setAttribute('d', moonPhasePath(0, 0, 13, state.moon.phase));
  }

  scheduleSkyUpdate(now, state);
}

export function setForcedDaySky(forced: boolean): void {
  if (forcedDay === forced) {
    if (forced) applyForcedDaySky();
    return;
  }
  forcedDay = forced;
  if (forced) {
    applyForcedDaySky();
    return;
  }
  updateSkyScene();
}

const onVisibilityChange = (): void => {
  if (!skyRunning) return;
  if (document.hidden) {
    if (skyTimer !== null) {
      window.clearTimeout(skyTimer);
      skyTimer = null;
    }
  } else {
    updateSkyScene();
  }
};

export function stopSkyUpdates(): void {
  skyRunning = false;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  if (skyTimer !== null) {
    window.clearTimeout(skyTimer);
    skyTimer = null;
  }
}

export function startSkyUpdates(): void {
  if (skyRunning) return;
  skyRunning = true;
  document.addEventListener('visibilitychange', onVisibilityChange);
  updateSkyScene();
}
