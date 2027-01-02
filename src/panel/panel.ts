import type { PanelModel, SettingsPanelModel } from '../shared/types';
import type { MusicState } from '../shared/music';
import { PET_BASE_SIZE, petWindowPixels } from '../shared/types';
import { el } from './core/dom';
import { setPanelModel, state } from './core/model';
import { api, invoke, onModelApplied } from './core/invoke';
import { setForcedDaySky, startSkyUpdates } from './core/sky';
import { setForcedLightTheme, startThemeSync } from './core/theme';
import { initActions, renderActions, syncActions } from './pages/actions';
import {
  handleBubbleEscape,
  initBubble,
  prepareBubbleContent,
  resyncBubblePane,
  syncBubble,
} from './pages/bubble';
import { closeBubbleMountMenu } from './pages/bubble-lines';
import {
  closeTitleLadderModal,
  handleTitleLadderEscape,
  initInteract,
  resyncInteractPane,
  syncInteract,
} from './pages/interact';
import { closeSavesModal, handleSavesModalEscape, initLiving, syncLiving, syncStatusChip } from './pages/living';
import { applyMusic, initMusic, prepareMusicContent, syncMusic } from './pages/music';
import {
  clearQuitArm,
  dismissRadialMenu,
  getRadialButtons,
  hideRadialHint,
  initRadial,
  isQuitArmed,
  setRadialVisible,
  syncRadialView,
} from './pages/radial';

type SettingsTab = 'actions' | 'living' | 'interact' | 'bubble' | 'music';

const app = el<HTMLElement>('app');
const backdrop = el<HTMLDivElement>('backdrop');
const settingsView = el<HTMLElement>('settingsView');
const pageActions = el<HTMLElement>('pageActions');
const pageLiving = el<HTMLElement>('pageLiving');
const pageInteract = el<HTMLElement>('pageInteract');
const tabActions = el<HTMLButtonElement>('tabActions');
const tabLiving = el<HTMLButtonElement>('tabLiving');
const tabInteract = el<HTMLButtonElement>('tabInteract');
const pageMusic = el<HTMLElement>('pageMusic');
const tabMusic = el<HTMLButtonElement>('tabMusic');
const pageBubble = el<HTMLElement>('pageBubble');
const tabBubble = el<HTMLButtonElement>('tabBubble');
const panelToast = el<HTMLDivElement>('panelToast');
const navIndicator = el<HTMLSpanElement>('navIndicator');
const navItemsEl = navIndicator.parentElement as HTMLDivElement;

let panelToastTimer: number | null = null;

function showPanelToast(message: string): void {
  if (!message) return;
  if (panelToastTimer !== null) window.clearTimeout(panelToastTimer);
  panelToast.textContent = message;
  panelToast.hidden = false;
  panelToastTimer = window.setTimeout(() => {
    panelToastTimer = null;
    panelToast.hidden = true;
  }, 4200);
}

const tabButtons: Record<SettingsTab, HTMLButtonElement> = {
  actions: tabActions,
  living: tabLiving,
  interact: tabInteract,
  bubble: tabBubble,
  music: tabMusic,
};

let currentTab: SettingsTab = 'actions';
let navIndicatorTimer: number | null = null;
const dirtyTabs = new Set<SettingsTab>();
let musicTabDirty = false;
let settingsInitialized = false;

function syncTab(tab: SettingsTab, model: SettingsPanelModel): void {
  dirtyTabs.delete(tab);
  switch (tab) {
    case 'actions':
      syncActions(model);
      break;
    case 'living':
      syncLiving(model);
      break;
    case 'interact':
      syncInteract(model);
      break;
    case 'bubble':
      syncBubble(model);
      break;
    case 'music':
      syncMusic(model);
      musicTabDirty = false;
      applyMusic(model.music);
      break;
  }
}

function positionNavIndicator(immediate = false): void {
  const active = tabButtons[currentTab];
  if (!active || active.offsetWidth <= 0) return;
  const width = Math.min(active.offsetWidth, 92);
  const x = active.offsetLeft + (active.offsetWidth - width) / 2;
  if (immediate || !navIndicator.classList.contains('is-ready')) {
    navIndicator.classList.add('is-instant');
    navIndicator.style.width = `${width}px`;
    navIndicator.style.setProperty('--nav-indicator-x', `${x}px`);
    navIndicator.classList.add('is-ready');
    void navIndicator.offsetWidth;
    navIndicator.classList.remove('is-instant');
    return;
  }
  navIndicator.style.width = `${width}px`;
  navIndicator.style.setProperty('--nav-indicator-x', `${x}px`);
}

function syncMusicTheme(view: PanelModel['view'], music: MusicState | null): void {
  const forceLight =
    view === 'settings' &&
    music !== null &&
    music.trackId === 'ni-cong-dan-dong-lai' &&
    music.status === 'playing';
  setForcedLightTheme(forceLight);
  setForcedDaySky(forceLight);
}

function setSettingsTab(tab: SettingsTab, immediate = false): void {
  currentTab = tab;
  app.dataset.tab = tab;
  if (tab !== 'bubble') closeBubbleMountMenu();
  if (tab !== 'living') closeSavesModal();
  if (tab !== 'interact') closeTitleLadderModal();
  pageActions.hidden = tab !== 'actions';
  pageLiving.hidden = tab !== 'living';
  pageInteract.hidden = tab !== 'interact';
  pageBubble.hidden = tab !== 'bubble';
  pageMusic.hidden = tab !== 'music';
  const tabs: [HTMLButtonElement, boolean][] = [
    [tabActions, tab === 'actions'],
    [tabLiving, tab === 'living'],
    [tabInteract, tab === 'interact'],
    [tabBubble, tab === 'bubble'],
    [tabMusic, tab === 'music'],
  ];
  for (const [button, current] of tabs) {
    button.classList.toggle('is-current', current);
    if (current) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (settingsInitialized && state.settings) {
    if (dirtyTabs.has(tab)) {
      syncTab(tab, state.settings);
    } else if (tab === 'music' && musicTabDirty) {
      musicTabDirty = false;
      applyMusic(state.settings.music);
    }
  }
  positionNavIndicator(immediate);
}

function renderSettings(next: SettingsPanelModel): void {
  renderActions(next);
  resyncBubblePane();
  resyncInteractPane();
  dirtyTabs.clear();
  for (const tab of ['actions', 'living', 'interact', 'bubble', 'music'] as const) {
    dirtyTabs.add(tab);
  }
  musicTabDirty = true;
  setSettingsTab('actions', true);
}

function ensureSettingsInitialized(): void {
  if (settingsInitialized) return;
  settingsInitialized = true;
  initLiving();
  initInteract();
  initActions();
  initBubble();
  initMusic();
  prepareBubbleContent();
  prepareMusicContent();
  startSkyUpdates();
}

function syncSettings(next: SettingsPanelModel): void {
  syncStatusChip(next);
  for (const tab of ['actions', 'living', 'interact', 'bubble', 'music'] as const) {
    if (tab !== currentTab) dirtyTabs.add(tab);
  }
  if (currentTab !== 'music') musicTabDirty = true;
  syncTab(currentTab, next);
}

function applyModel(next: PanelModel): void {
  const viewChanged = !state.model || state.model.view !== next.view;
  setPanelModel(next);
  app.dataset.view = next.view;
  syncMusicTheme(next.view, next.view === 'settings' ? next.music : null);
  setRadialVisible(next.view === 'menu');
  settingsView.hidden = next.view !== 'settings';
  if (next.view === 'menu') {
    syncRadialView(next, viewChanged);
  } else {
    ensureSettingsInitialized();
    if (viewChanged) renderSettings(next);
    syncSettings(next);
    if (viewChanged) {
      if (navIndicatorTimer !== null) window.cancelAnimationFrame(navIndicatorTimer);
      navIndicatorTimer = window.requestAnimationFrame(() => {
        navIndicatorTimer = null;
        positionNavIndicator(true);
      });
    }
  }
  if (viewChanged) api.viewReady();
}

function closeFromUser(): void {
  if (app.dataset.view === 'menu') dismissRadialMenu();
  else invoke({ type: 'close' });
}

backdrop.addEventListener('click', closeFromUser);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.defaultPrevented) {
    event.preventDefault();
    if (handleTitleLadderEscape()) return;
    if (handleSavesModalEscape()) return;
    if (handleBubbleEscape()) return;
    if (isQuitArmed()) {
      clearQuitArm();
      hideRadialHint();
      return;
    }
    closeFromUser();
    return;
  }
  if (app.dataset.view !== 'menu') return;
  const buttons = getRadialButtons();
  if (buttons.length === 0) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault();
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(idx + 1 + buttons.length) % buttons.length]?.focus();
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault();
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
  } else if (event.key === 'Home') {
    event.preventDefault();
    buttons[0]?.focus();
  } else if (event.key === 'End') {
    event.preventDefault();
    buttons[buttons.length - 1]?.focus();
  } else if (/^[1-9]$/.test(event.key)) {
    const target = buttons[Number(event.key) - 1];
    if (target) {
      event.preventDefault();
      target.focus();
      target.click();
    }
  }
});
window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (app.dataset.view !== 'menu') return;
  const menu = state.menu;
  const scale = petWindowPixels(menu?.petScale ?? 100) / PET_BASE_SIZE;
  const cx = menu?.menuPetCenter?.x ?? window.innerWidth / 2;
  const cy = (menu?.menuPetCenter?.y ?? window.innerHeight / 2) - 2 * scale;
  const dx = (event.clientX - cx) / (94 * scale);
  const dy = (event.clientY - cy) / (80 * scale);
  if (dx * dx + dy * dy <= 1) closeFromUser();
});
el<HTMLButtonElement>('settingsClose').addEventListener('click', () => invoke({ type: 'close' }));
tabActions.addEventListener('click', () => setSettingsTab('actions'));
tabLiving.addEventListener('click', () => setSettingsTab('living'));
tabInteract.addEventListener('click', () => setSettingsTab('interact'));
tabBubble.addEventListener('click', () => setSettingsTab('bubble'));
tabMusic.addEventListener('click', () => setSettingsTab('music'));

if (typeof ResizeObserver !== 'undefined') {
  const navResizeObserver = new ResizeObserver(() => {
    if (app.dataset.view === 'settings') positionNavIndicator(true);
  });
  navResizeObserver.observe(navItemsEl);
  window.addEventListener('pagehide', () => navResizeObserver.disconnect(), { once: true });
}

initRadial();

onModelApplied(applyModel);
api.onModel(applyModel);
api.onMusic((next) => {
  if (!state.settings) return;
  const unlockedTracks = Array.isArray(next.unlockedTracks) ? next.unlockedTracks : [];
  const updated: SettingsPanelModel = {
    ...state.settings,
    music: { ...next, unlockedTracks },
    unlockedTracks: [...unlockedTracks],
  };
  setPanelModel(updated);
  syncStatusChip(updated);
  syncMusicTheme('settings', next);
  if (currentTab === 'music') {
    musicTabDirty = false;
    applyMusic(next);
  } else {
    musicTabDirty = true;
  }
});
api.onToast((message) => {
  if (!state.settings) return;
  showPanelToast(message);
});
startThemeSync();
void api.getModel().then((initial) => {
  if (initial) applyModel(initial);
});
