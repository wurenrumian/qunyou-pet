import type { MenuPanelModel, PanelItem } from '../../shared/types';
import { isMenuAction } from '../../shared/types';
import { iconSvg } from '../icons';
import { el } from '../core/dom';
import { state } from '../core/model';
import { invoke } from '../core/invoke';

const radialView = el<HTMLElement>('radialView');
const radialNav = el<HTMLElement>('radialNav');
const radialHint = el<HTMLDivElement>('radialHint');
const radialButtons = new Map<string, HTMLButtonElement>();

let radialSignature = '';
let lastOpenSeq = -1;
let quitArmed = false;
let quitArmTimer: number | null = null;

/* Pointer-leave auto-close for the radial menu (only while the menu is visibly open). */
const RING_EXIT_PADDING = 10;
const RING_EXIT_GRACE_MS = 200;
const RING_OPEN_GRACE_MS = 300;
const MENU_CLOSE_ANIMATION_MS = 150;
let menuVisible = false;
let menuParked = false;
let menuClosing = false;
let menuCloseTimer: number | null = null;
let pointerInsideSeen = false;
let pointerInsideRing = false;
let pointerCloseTimer: number | null = null;
let ringOpenedAt = 0;
let guardedOpenSeq: number | null = null;
let cachedHitRects: DOMRect[] | null = null;

function invalidateHitRects(): void {
  cachedHitRects = null;
}

function getHitRects(): DOMRect[] {
  if (cachedHitRects !== null) return cachedHitRects;
  const ring = radialView.querySelector<HTMLElement>('.radial-ring');
  const rects: DOMRect[] = [];
  if (ring) {
    const r = ring.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) rects.push(r);
  }
  for (const button of radialButtons.values()) {
    const r = button.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) rects.push(r);
  }
  if (rects.length > 0 && performance.now() - ringOpenedAt >= 260) {
    cachedHitRects = rects;
  }
  return rects;
}

function cancelPointerClose(): void {
  if (pointerCloseTimer !== null) {
    window.clearTimeout(pointerCloseTimer);
    pointerCloseTimer = null;
  }
}

function resetMenuClosing(): void {
  if (menuCloseTimer !== null) {
    window.clearTimeout(menuCloseTimer);
    menuCloseTimer = null;
  }
  menuClosing = false;
  radialView.classList.remove('is-closing');
}

/** Play the radial exit animation, then ask the main process to hide the menu. */
export function dismissRadialMenu(): void {
  if (!menuVisible || menuParked || menuClosing) return;
  menuClosing = true;
  pointerInsideRing = false;
  cancelPointerClose();
  radialView.classList.add('is-closing');
  menuCloseTimer = window.setTimeout(() => {
    menuCloseTimer = null;
    if (!menuClosing) return;
    invoke({ type: 'close' });
  }, MENU_CLOSE_ANIMATION_MS);
}

function isPointInsideRingArea(clientX: number, clientY: number): boolean {
  const rects = getHitRects();
  for (const rect of rects) {
    if (
      clientX >= rect.left - RING_EXIT_PADDING &&
      clientX <= rect.right + RING_EXIT_PADDING &&
      clientY >= rect.top - RING_EXIT_PADDING &&
      clientY <= rect.bottom + RING_EXIT_PADDING
    ) {
      return true;
    }
  }
  return false;
}

function canAutoClose(): boolean {
  return (
    menuVisible &&
    !menuParked &&
    !menuClosing &&
    document.visibilityState === 'visible' &&
    state.model?.view === 'menu' &&
    !quitArmed
  );
}

function schedulePointerClose(): void {
  pointerInsideRing = false;
  if (pointerCloseTimer !== null || !pointerInsideSeen || !canAutoClose()) return;
  const openRemaining = ringOpenedAt + RING_OPEN_GRACE_MS - performance.now();
  pointerCloseTimer = window.setTimeout(() => {
    pointerCloseTimer = null;
    if (pointerInsideRing || !canAutoClose()) return;
    dismissRadialMenu();
  }, Math.max(RING_EXIT_GRACE_MS, openRemaining));
}

function handlePointerMove(event: PointerEvent): void {
  if (!menuVisible || menuParked || menuClosing || state.model?.view !== 'menu') return;
  if (isPointInsideRingArea(event.clientX, event.clientY)) {
    pointerInsideRing = true;
    pointerInsideSeen = true;
    cancelPointerClose();
    return;
  }
  schedulePointerClose();
}

function handlePointerLeave(): void {
  if (!menuVisible || menuParked || menuClosing) return;
  cancelPointerClose();
  schedulePointerClose();
}

function handleVisibilityChange(): void {
  if (document.visibilityState === 'hidden') {
    cancelPointerClose();
    resetMenuClosing();
  }
}

export function clearQuitArm(): void {
  if (quitArmTimer !== null) {
    window.clearTimeout(quitArmTimer);
    quitArmTimer = null;
  }
  if (!quitArmed) return;
  quitArmed = false;
  const quitBtn = radialButtons.get('quit');
  if (quitBtn) {
    quitBtn.classList.remove('is-armed');
    const label = quitBtn.querySelector<HTMLSpanElement>('.item-label');
    if (label) label.textContent = '退出';
  }
  radialHint.classList.remove('is-warn');
}

function showRadialHint(text: string, warn = false): void {
  radialHint.textContent = text;
  radialHint.classList.toggle('is-warn', warn);
  radialHint.hidden = false;
}

export function hideRadialHint(): void {
  radialHint.hidden = true;
  radialHint.classList.remove('is-warn');
}

function triggerRadial(item: PanelItem): void {
  if (item.kind === 'quit') {
    if (!quitArmed) {
      cancelPointerClose();
      quitArmed = true;
      const quitBtn = radialButtons.get('quit');
      if (quitBtn) {
        quitBtn.classList.add('is-armed');
        const label = quitBtn.querySelector<HTMLSpanElement>('.item-label');
        if (label) label.textContent = '确认退出';
      }
      showRadialHint('再点一次退出群友', true);
      if (quitArmTimer !== null) window.clearTimeout(quitArmTimer);
      quitArmTimer = window.setTimeout(() => {
        clearQuitArm();
        hideRadialHint();
      }, 2600);
      return;
    }
    clearQuitArm();
    invoke({ type: 'quit' });
    return;
  }
  clearQuitArm();
  switch (item.kind) {
    case 'action':
      invoke({ type: 'action', action: item.action });
      break;
    case 'macro':
      invoke({ type: 'macro', macroId: item.macroId });
      break;
    case 'sleep':
      invoke({ type: 'sleep' });
      break;
    case 'settings':
      invoke({ type: 'view', view: 'settings' });
      break;
  }
}

function buildRadialButton(item: PanelItem): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.id = item.id;
  button.className = `radial-item tone-${item.tone}${item.kind === 'quit' ? ' is-quit' : ''}`;
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  button.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="item-label"></span>`;
  const label = button.querySelector('.item-label') as HTMLSpanElement;
  label.textContent = item.label;
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
  button.classList.toggle('is-active', !!item.active);
  button.addEventListener('click', () => triggerRadial(item));
  const showHint = (): void => {
    const current = state.model?.items.find((entry) => entry.id === item.id) ?? item;
    if (current.kind === 'quit' && quitArmed) showRadialHint('再点一次退出群友', true);
    else showRadialHint(current.hint, current.kind === 'quit');
  };
  const onLeave = (): void => {
    if (item.kind === 'quit' && quitArmed) clearQuitArm();
    hideRadialHint();
  };
  button.addEventListener('pointerenter', showHint);
  button.addEventListener('focus', showHint);
  button.addEventListener('pointerleave', onLeave);
  button.addEventListener('blur', onLeave);
  return button;
}

function menuItems(next: MenuPanelModel): PanelItem[] {
  return next.items.filter((item) => {
    if (item.kind === 'sleep' || item.kind === 'settings' || item.kind === 'quit') return true;
    if (item.kind === 'action' && isMenuAction(item.action)) {
      return next.menuActions.includes(item.action);
    }
    if (item.kind === 'macro') return next.menuMacros.includes(item.macroId);
    return false;
  });
}

function radialItemsSignature(next: MenuPanelModel): string {
  return menuItems(next)
    .map((item) => `${item.id}:${item.kind}:${item.icon}:${item.tone}`)
    .join('|');
}

function renderRadial(next: MenuPanelModel): void {
  clearQuitArm();
  hideRadialHint();
  radialNav.replaceChildren();
  radialButtons.clear();
  const items = menuItems(next);
  radialSignature = radialItemsSignature(next);
  const count = items.length;
  const radius = count <= 7 ? 138 : count <= 10 ? 141 : count <= 12 ? 144 : 148;
  radialView.style.setProperty('--radius', `${radius}px`);
  items.forEach((item, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(1, count);
    const button = buildRadialButton(item);
    button.style.setProperty('--dx', `${(Math.cos(angle) * radius).toFixed(1)}px`);
    button.style.setProperty('--dy', `${(Math.sin(angle) * radius).toFixed(1)}px`);
    button.style.setProperty('--i', String(index));
    radialNav.appendChild(button);
    radialButtons.set(item.id, button);
  });
  invalidateHitRects();
}

function replayRadialEntrance(): void {
  const ring = radialView.querySelector<HTMLElement>('.radial-ring');
  if (ring) ring.style.animation = 'none';
  for (const button of radialButtons.values()) {
    button.style.animation = 'none';
  }
  // Single forced reflow resets CSS entrance animations for the ring and all buttons at once.
  void radialNav.offsetWidth;
  if (ring) ring.style.removeProperty('animation');
  for (const button of radialButtons.values()) {
    button.style.removeProperty('animation');
  }
  invalidateHitRects();
}

function syncRadialButton(button: HTMLButtonElement, item: PanelItem): void {
  const label = button.querySelector('.item-label') as HTMLSpanElement;
  const targetLabel = item.kind === 'quit' && quitArmed ? '确认退出' : item.label;
  if (label.textContent !== targetLabel) label.textContent = targetLabel;
  button.classList.toggle('is-active', !!item.active);
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
}

export function syncRadialState(next: MenuPanelModel): void {
  if (radialButtons.size === 0) return;
  const itemsById = new Map(next.items.map((candidate) => [candidate.id, candidate]));
  for (const [id, button] of radialButtons) {
    const item = itemsById.get(id);
    if (item) syncRadialButton(button, item);
  }
}

export function setRadialVisible(visible: boolean): void {
  radialView.hidden = !visible;
  menuVisible = visible;
  if (!visible) {
    pointerInsideRing = false;
    cancelPointerClose();
  }
}

export function syncRadialView(next: MenuPanelModel, viewChanged: boolean): void {
  const openSeq = typeof next.openSeq === 'number' ? next.openSeq : null;
  if (viewChanged || guardedOpenSeq !== openSeq) {
    guardedOpenSeq = openSeq;
    ringOpenedAt = performance.now();
    pointerInsideSeen = false;
    pointerInsideRing = false;
    cancelPointerClose();
    resetMenuClosing();
  }
  const sig = radialItemsSignature(next);
  const parked = next.menuParked === true;
  menuParked = parked;
  if (parked) cancelPointerClose();
  const wasParked = radialView.classList.contains('is-parked');
  const seqChanged = typeof next.openSeq === 'number' && next.openSeq !== lastOpenSeq;
  if (typeof next.openSeq === 'number') lastOpenSeq = next.openSeq;
  if (parked) {
    clearQuitArm();
    hideRadialHint();
    radialView.classList.add('is-parked');
    if (viewChanged || sig !== radialSignature) renderRadial(next);
  } else {
    const rebuilt = viewChanged || sig !== radialSignature;
    if (rebuilt) renderRadial(next);
    radialView.classList.remove('is-parked');
    if (!rebuilt && (wasParked || seqChanged)) {
      clearQuitArm();
      hideRadialHint();
      replayRadialEntrance();
    }
  }
  syncRadialState(next);
}

export function getRadialButtons(): HTMLButtonElement[] {
  return [...radialButtons.values()];
}

export function isQuitArmed(): boolean {
  return quitArmed;
}

export function initRadial(): void {
  document.documentElement.addEventListener('pointermove', handlePointerMove, { passive: true });
  document.documentElement.addEventListener('mouseleave', handlePointerLeave);
  window.addEventListener('mouseleave', handlePointerLeave);
  window.addEventListener('resize', invalidateHitRects, { passive: true });
  document.addEventListener('visibilitychange', handleVisibilityChange);
  if (document.visibilityState === 'hidden') {
    cancelPointerClose();
    resetMenuClosing();
  }
}
