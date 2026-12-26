import type { PanelApi, PanelCommand, PanelItem, PanelModel } from '../shared/types';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_MODES,
  FOOD_IDS,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  MENU_SELECTABLE_ACTIONS,
  ROUND_ACTION_IDS,
  type ChargeBurstMode,
  type FoodId,
  type MenuAction,
  type RoundAction,
} from '../shared/types';
import { FOOD_META, renderFoodSvg } from '../shared/foods';
import { iconSvg } from './icons';

declare global {
  interface Window {
    panel: PanelApi;
  }
}

type ActionItem = Extract<PanelItem, { kind: 'action' }>;

const api = window.panel;
const app = document.getElementById('app') as HTMLElement;
const backdrop = document.getElementById('backdrop') as HTMLDivElement;
const radialView = document.getElementById('radialView') as HTMLElement;
const radialNav = document.getElementById('radialNav') as HTMLElement;
const settingsView = document.getElementById('settingsView') as HTMLElement;
const settingsActions = document.getElementById('settingsActions') as HTMLDivElement;
const roundsList = document.getElementById('roundsList') as HTMLDivElement;
const pageActions = document.getElementById('pageActions') as HTMLElement;
const pageRounds = document.getElementById('pageRounds') as HTMLElement;
const pageLiving = document.getElementById('pageLiving') as HTMLElement;
const pageInteract = document.getElementById('pageInteract') as HTMLElement;
const tabActions = document.getElementById('tabActions') as HTMLButtonElement;
const tabRounds = document.getElementById('tabRounds') as HTMLButtonElement;
const tabLiving = document.getElementById('tabLiving') as HTMLButtonElement;
const tabInteract = document.getElementById('tabInteract') as HTMLButtonElement;
const actionToast = document.getElementById('actionToast') as HTMLSpanElement;
const selectionCount = document.getElementById('selectionCount') as HTMLSpanElement;
const autoStartButton = document.getElementById('autoStart') as HTMLButtonElement;
const autoStartState = document.getElementById('autoStartState') as HTMLSpanElement;
const autoWalkButton = document.getElementById('autoWalk') as HTMLButtonElement;
const autoWalkState = document.getElementById('autoWalkState') as HTMLSpanElement;
const mirrorButton = document.getElementById('mirror') as HTMLButtonElement;
const mirrorState = document.getElementById('mirrorState') as HTMLSpanElement;
const lockScreenButton = document.getElementById('lockScreen') as HTMLButtonElement;
const lockScreenState = document.getElementById('lockScreenState') as HTMLSpanElement;
const lockCountMinus = document.getElementById('lockCountMinus') as HTMLButtonElement;
const lockCountPlus = document.getElementById('lockCountPlus') as HTMLButtonElement;
const lockCountValue = document.getElementById('lockCountValue') as HTMLSpanElement;
const feedArt = document.getElementById('feedArt') as HTMLSpanElement;
const feedTitle = document.getElementById('feedTitle') as HTMLElement;
const foodPicker = document.getElementById('foodPicker') as HTMLDivElement;
const feedBtnLabel = document.getElementById('feedBtnLabel') as HTMLSpanElement;
const feedSweetPotatoButton = document.getElementById('feedSweetPotato') as HTMLButtonElement;
let selectedFood: FoodId = 'sweet-potato';
const foodChips = new Map<FoodId, HTMLButtonElement>();
const burstModeButtons = new Map<ChargeBurstMode, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.mode-btn[data-burst-mode]').forEach((button) => {
  const mode = button.dataset.burstMode;
  if (isChargeBurstMode(mode)) burstModeButtons.set(mode, button);
});
const statusChip = document.getElementById('statusChip') as HTMLSpanElement;
const versionText = document.getElementById('versionText') as HTMLSpanElement;
const penPig = document.getElementById('penPig') as HTMLElement | null;

const CHARGE_BURST_LABELS: Record<ChargeBurstMode, string> = {
  random: '随机',
  all: '四面八方',
  forward: '朝前抛洒',
  fountain: '向上喷泉',
};

const radialButtons = new Map<string, HTMLButtonElement>();
const actionTiles = new Map<string, { tile: HTMLDivElement; toggle: HTMLButtonElement }>();
const roundRows = new Map<
  string,
  { row: HTMLDivElement; value: HTMLSpanElement; minus: HTMLButtonElement; plus: HTMLButtonElement }
>();

let model: PanelModel | null = null;
let busy = false;

function isMenuAction(value: unknown): value is MenuAction {
  return typeof value === 'string' && (MENU_SELECTABLE_ACTIONS as readonly string[]).includes(value);
}

function isRoundAction(value: unknown): value is RoundAction {
  return typeof value === 'string' && (ROUND_ACTION_IDS as readonly string[]).includes(value);
}

function isChargeBurstMode(value: unknown): value is ChargeBurstMode {
  return typeof value === 'string' && (CHARGE_BURST_MODES as readonly string[]).includes(value);
}

function setToast(text: string): void {
  actionToast.textContent = text;
}

function pulsePig(): void {
  if (!penPig) return;
  penPig.classList.remove('is-nudged');
  void penPig.offsetWidth;
  penPig.classList.add('is-nudged');
}

function invoke(command: PanelCommand): void {
  if (busy) return;
  busy = true;
  void api
    .invoke(command)
    .then((next) => {
      if (next) applyModel(next);
    })
    .catch((error) => console.error('[panel] invoke failed', error))
    .finally(() => {
      busy = false;
    });
}

function triggerRadial(item: PanelItem): void {
  switch (item.kind) {
    case 'action':
      invoke({ type: 'action', action: item.action });
      break;
    case 'sleep':
      invoke({ type: 'sleep' });
      break;
    case 'settings':
      invoke({ type: 'view', view: 'settings' });
      break;
    case 'quit':
      invoke({ type: 'quit' });
      break;
  }
}

function toggleMenuAction(item: ActionItem): void {
  if (busy || !model || !isMenuAction(item.action)) return;
  const selected = model.menuActions.includes(item.action);
  const count = model.menuActions.length;
  if (!selected && count >= MENU_ACTION_LIMIT) {
    setToast(`圆环最多放 ${MENU_ACTION_LIMIT} 个动作`);
    return;
  }
  if (selected && count <= 1) {
    setToast('圆环里至少留一个动作');
    return;
  }
  setToast(selected ? `「${item.label}」已移出圆环` : `「${item.label}」已放进圆环`);
  invoke({ type: 'set-menu-action', action: item.action, enabled: !selected });
}

function previewAction(item: ActionItem): void {
  if (busy) return;
  setToast(`群友做了「${item.label}」`);
  pulsePig();
  invoke({ type: 'action', action: item.action, keepOpen: true });
}

function changeRound(item: ActionItem, delta: number): void {
  if (busy || !model || !isRoundAction(item.action)) return;
  const current = model.actionRounds[item.action] ?? 1;
  const next = Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, current + delta));
  if (next === current) return;
  setToast(`${item.label}：${next} 轮`);
  invoke({ type: 'set-action-round', action: item.action, rounds: next });
}

function chooseChargeBurst(mode: ChargeBurstMode): void {
  if (busy || !model) return;
  setToast(`蓄力爆发：${CHARGE_BURST_LABELS[mode]}`);
  invoke({ type: 'set-charge-burst-mode', mode });
}

function toggleLockScreen(): void {
  if (busy || !model) return;
  const enabled = !model.lockScreen;
  setToast(enabled ? '猪猪锁屏：已开启' : '猪猪锁屏：已关闭');
  invoke({ type: 'set-lock-screen', enabled });
}

function changeLockScreenCount(delta: number): void {
  if (busy || !model) return;
  const next = Math.min(LOCK_SCREEN_COUNT_MAX, Math.max(LOCK_SCREEN_COUNT_MIN, model.lockScreenCount + delta));
  if (next === model.lockScreenCount) return;
  setToast(`锁屏猪猪：${next} 只`);
  invoke({ type: 'set-lock-screen-count', count: next });
}

function selectFood(food: FoodId): void {
  selectedFood = food;
  const meta = FOOD_META[food];
  feedArt.innerHTML = renderFoodSvg(food, 'panel');
  feedTitle.textContent = `喂食 · ${meta.label}`;
  feedBtnLabel.textContent = '喂食';
  feedSweetPotatoButton.title = `喂给小猪${meta.label}`;
  for (const [id, chip] of foodChips) {
    chip.setAttribute('aria-checked', String(id === food));
  }
}

function initFoodPicker(): void {
  for (const food of FOOD_IDS) {
    const meta = FOOD_META[food];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'food-chip';
    chip.setAttribute('role', 'radio');
    chip.setAttribute('aria-label', meta.label);
    chip.setAttribute('aria-checked', String(food === selectedFood));
    chip.title = meta.label;
    chip.dataset.food = food;
    chip.innerHTML = renderFoodSvg(food, 'chip');
    chip.addEventListener('click', () => selectFood(food));
    foodPicker.appendChild(chip);
    foodChips.set(food, chip);
  }
  selectFood(selectedFood);
}

function feedSelectedFood(): void {
  if (busy || !model) return;
  setToast(FOOD_META[selectedFood].toast);
  invoke({ type: 'feed', food: selectedFood });
}

function buildRoundRow(item: ActionItem): HTMLDivElement {
  const row = document.createElement('div');
  row.className = `round-row tone-${item.tone}`;
  row.dataset.id = item.id;
  row.title = `${item.label}：${item.hint}`;

  const icon = document.createElement('span');
  icon.className = 'item-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = iconSvg(item.icon);

  const label = document.createElement('span');
  label.className = 'round-label';
  label.textContent = item.label;

  const stepper = document.createElement('div');
  stepper.className = 'stepper';
  stepper.setAttribute('role', 'group');
  stepper.setAttribute('aria-label', `${item.label}轮数`);

  const minus = document.createElement('button');
  minus.type = 'button';
  minus.className = 'round-btn';
  minus.textContent = '−';
  minus.setAttribute('aria-label', `减少${item.label}轮数`);
  minus.addEventListener('click', () => changeRound(item, -1));

  const value = document.createElement('span');
  value.className = 'round-value';
  value.setAttribute('aria-live', 'polite');

  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'round-btn';
  plus.textContent = '+';
  plus.setAttribute('aria-label', `增加${item.label}轮数`);
  plus.addEventListener('click', () => changeRound(item, 1));

  stepper.append(minus, value, plus);
  row.append(icon, label, stepper);
  roundRows.set(item.id, { row, value, minus, plus });
  return row;
}

function buildRadialButton(item: PanelItem): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.id = item.id;
  button.className = `radial-item tone-${item.tone}`;
  button.title = item.hint;
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  button.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="item-label"></span>`;
  const label = button.querySelector('.item-label') as HTMLSpanElement;
  label.textContent = item.label;
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
  button.classList.toggle('is-active', !!item.active);
  button.addEventListener('click', () => triggerRadial(item));
  return button;
}

function buildActionTile(item: ActionItem): HTMLDivElement {
  const tile = document.createElement('div');
  tile.dataset.id = item.id;
  tile.className = `action-tile tone-${item.tone}`;
  tile.classList.toggle('is-picked', !!item.selected);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'tile-toggle';
  toggle.title = item.hint;
  toggle.setAttribute('aria-pressed', String(!!item.selected));
  toggle.setAttribute(
    'aria-label',
    `${item.selected ? '已在圆环：' : '加入圆环：'}${item.label}。${item.hint}`,
  );
  toggle.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="item-label"></span><span class="tile-check" aria-hidden="true"></span>`;
  const label = toggle.querySelector('.item-label') as HTMLSpanElement;
  label.textContent = item.label;
  toggle.addEventListener('click', () => toggleMenuAction(item));

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'tile-play';
  play.textContent = '试';
  play.title = `试一下「${item.label}」`;
  play.setAttribute('aria-label', `试一下：${item.label}`);
  play.addEventListener('click', () => previewAction(item));

  tile.append(toggle, play);
  actionTiles.set(item.id, { tile, toggle });
  return tile;
}

function menuItems(next: PanelModel): PanelItem[] {
  return next.items.filter((item) => {
    if (item.kind === 'sleep' || item.kind === 'settings') return true;
    if (item.kind !== 'action' || !isMenuAction(item.action)) return false;
    return next.menuActions.includes(item.action);
  });
}

function renderRadial(next: PanelModel): void {
  radialNav.replaceChildren();
  radialButtons.clear();
  const items = menuItems(next);
  const count = items.length;
  // Keep the inner hole wider than the idle pig silhouette (~110 CSS px max radius),
  // even when the 48px buttons scale on hover: button centre - 24 * 1.08 > 110.
  const radius = count <= 7 ? 136 : count <= 10 ? 138 : 140;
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
}

function setSettingsTab(tab: 'actions' | 'rounds' | 'living' | 'interact'): void {
  app.dataset.tab = tab;
  pageActions.hidden = tab !== 'actions';
  pageRounds.hidden = tab !== 'rounds';
  pageLiving.hidden = tab !== 'living';
  pageInteract.hidden = tab !== 'interact';
  const tabs: [HTMLButtonElement, boolean][] = [
    [tabActions, tab === 'actions'],
    [tabRounds, tab === 'rounds'],
    [tabLiving, tab === 'living'],
    [tabInteract, tab === 'interact'],
  ];
  for (const [button, current] of tabs) {
    button.classList.toggle('is-current', current);
    if (current) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  setToast('');
}

function renderSettings(next: PanelModel): void {
  settingsActions.replaceChildren();
  actionTiles.clear();
  roundsList.replaceChildren();
  roundRows.clear();
  const actions = next.items.filter((item): item is ActionItem => item.kind === 'action');
  actions.forEach((item) => settingsActions.appendChild(buildActionTile(item)));
  actions.filter((item) => isRoundAction(item.action)).forEach((item) => roundsList.appendChild(buildRoundRow(item)));
  setSettingsTab('actions');
}

function syncRadialButton(button: HTMLButtonElement, item: PanelItem): void {
  const label = button.querySelector('.item-label') as HTMLSpanElement;
  if (label.textContent !== item.label) label.textContent = item.label;
  button.classList.toggle('is-active', !!item.active);
  button.title = item.hint;
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
}

function syncState(next: PanelModel): void {
  const sleeping = next.items.find((item) => item.kind === 'sleep')?.active;
  const dancing = next.items.find(
    (item) => item.kind === 'action' && item.action === 'dance',
  )?.active;
  statusChip.textContent = sleeping ? '打盹中' : dancing ? '蹦迪中' : '发呆中';

  autoStartButton.setAttribute('aria-checked', String(next.autoStart));
  autoStartState.textContent = next.autoStart ? '已开启' : '已关闭';
  autoWalkButton.setAttribute('aria-checked', String(next.autoWalk));
  autoWalkState.textContent = next.autoWalk ? '已开启' : '已关闭';
  mirrorButton.setAttribute('aria-checked', String(next.mirror));
  mirrorState.textContent = next.mirror ? '已开启' : '已关闭';
  lockScreenButton.setAttribute('aria-checked', String(next.lockScreen));
  lockScreenState.textContent = next.lockScreen ? '已开启' : '已关闭';
  lockCountValue.textContent = `${next.lockScreenCount} 只`;
  lockCountMinus.disabled = next.lockScreenCount <= LOCK_SCREEN_COUNT_MIN;
  lockCountPlus.disabled = next.lockScreenCount >= LOCK_SCREEN_COUNT_MAX;
  for (const [mode, button] of burstModeButtons) {
    button.setAttribute('aria-pressed', String(next.chargeBurstMode === mode));
  }
  penPig?.classList.toggle('is-mirrored', next.mirror);
  versionText.textContent = `群友 v${next.version}`;
  selectionCount.textContent = `${next.menuActions.length} / ${MENU_ACTION_LIMIT}`;

  for (const [id, { row, value, minus, plus }] of roundRows) {
    const item = next.items.find((candidate) => candidate.id === id);
    if (!item || item.kind !== 'action' || !isRoundAction(item.action)) continue;
    const rounds = next.actionRounds[item.action] ?? 1;
    value.textContent = `${rounds} 轮`;
    minus.disabled = rounds <= ACTION_ROUND_MIN;
    plus.disabled = rounds >= ACTION_ROUND_MAX;
    row.setAttribute('aria-label', `${item.label}：${rounds} 轮`);
  }
  for (const [id, button] of radialButtons) {
    const item = next.items.find((candidate) => candidate.id === id);
    if (item) syncRadialButton(button, item);
  }
  for (const [id, { tile, toggle }] of actionTiles) {
    const item = next.items.find((candidate) => candidate.id === id);
    if (!item || item.kind !== 'action') continue;
    tile.classList.toggle('is-picked', !!item.selected);
    toggle.setAttribute('aria-pressed', String(!!item.selected));
    toggle.setAttribute(
      'aria-label',
      `${item.selected ? '已在圆环：' : '加入圆环：'}${item.label}。${item.hint}`,
    );
  }
}

function applyModel(next: PanelModel): void {
  const viewChanged = !model || model.view !== next.view;
  model = next;
  app.dataset.view = next.view;
  radialView.hidden = next.view !== 'menu';
  settingsView.hidden = next.view !== 'settings';
  if (viewChanged) {
    if (next.view === 'menu') renderRadial(next);
    else renderSettings(next);
  }
  syncState(next);
  if (viewChanged) api.viewReady();
}

backdrop.addEventListener('click', () => invoke({ type: 'close' }));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    invoke({ type: 'close' });
  }
});
autoStartButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-autostart', enabled: !model.autoStart });
});
autoWalkButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-auto-walk', enabled: !model.autoWalk });
});
mirrorButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-mirror', enabled: !model.mirror });
});
document.getElementById('settingsClose')?.addEventListener('click', () => invoke({ type: 'close' }));
for (const [mode, button] of burstModeButtons) {
  button.addEventListener('click', () => chooseChargeBurst(mode));
}
 lockScreenButton.addEventListener('click', toggleLockScreen);
 lockCountMinus.addEventListener('click', () => changeLockScreenCount(-1));
 lockCountPlus.addEventListener('click', () => changeLockScreenCount(1));
initFoodPicker();
feedSweetPotatoButton.addEventListener('click', feedSelectedFood);
tabActions.addEventListener('click', () => setSettingsTab('actions'));
tabRounds.addEventListener('click', () => setSettingsTab('rounds'));
tabLiving.addEventListener('click', () => setSettingsTab('living'));
tabInteract.addEventListener('click', () => setSettingsTab('interact'));

api.onModel(applyModel);
void api.getModel().then((initial) => {
  if (initial) applyModel(initial);
});
