import type {
  ComboAction,
  ComboEffect,
  ComboStep,
  ComboStepExtra,
  PanelIcon,
  PanelItem,
  SettingsPanelModel,
  PetAction,
  RoundAction,
} from '../../shared/types';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  COMBO_EFFECTS,
  COMBO_LABEL_MAX,
  COMBO_LIMIT,
  COMBO_STEPS_MAX,
  COMBO_WAIT_MS_DEFAULT,
  COMBO_WAIT_MS_MAX,
  COMBO_WAIT_MS_MIN,
  COMBO_WAIT_MS_STEP,
  FEED_FOOD_CHOICES,
  FEED_FOOD_DEFAULT,
  MENU_ACTION_LIMIT,
  ROUND_ACTION_IDS,
  cloneCombos,
  comboMacroId,
  isFoodId,
  isMenuAction,
  isPetAction,
  isRoundAction,
} from '../../shared/types';
import {
  BUBBLE_MOUNTS,
  BUBBLE_MOUNT_IDS,
  COMBO_SOUND_ITEMS,
  isBubbleMountId,
  isComboSoundId,
  validateBubbleLine,
} from '../../shared/bubble';
import {
  EXPRESSION_IDS,
  EXPRESSION_META,
  expressionIdFromMacroId,
  isExpressionId,
} from '../../shared/expressions';
import { iconSvg } from '../icons';
import { bindStepper, el, setPressed } from '../core/dom';
import {
  closeActiveCustomSelect,
  createCustomSelect,
  type CustomSelectGroup,
} from '../core/custom-select';
import { state } from '../core/model';
import { invoke } from '../core/invoke';
import { pulsePig } from './living';
import { foodChoiceLabel } from './interact';

type ActionItem = Extract<PanelItem, { kind: 'action' }>;
type MacroItem = Extract<PanelItem, { kind: 'macro' }>;

interface ActionTileRefs {
  tile: HTMLDivElement;
  toggle: HTMLButtonElement;
}

interface RoundRowRefs {
  row: HTMLDivElement;
  value: HTMLSpanElement;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
}

type ActionsPane = 'ring' | 'rounds' | 'combos';
const ACTIONS_PANES: readonly ActionsPane[] = ['ring', 'rounds', 'combos'];

const ICON_PLAY =
  '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.4 5.6a1 1 0 0 1 1.53-.85l9.4 5.92a1 1 0 0 1 0 1.7l-9.4 5.92a1 1 0 0 1-1.53-.85V5.6Z"/></svg>';
const ICON_UP =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14.5 6-6 6 6"/></svg>';
const ICON_DOWN =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>';
const ICON_REMOVE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';

const COMBO_EFFECT_LABELS: Record<ComboEffect, string> = {
  hearts: '红心',
  burst: '爆猪',
};

const COMBO_BUBBLE_TEXT_DEFAULT = '看我表演！';

function readStepExtras(step: ComboStep): ComboStepExtra[] {
  if (step.extras && step.extras.length > 0) return step.extras.map((extra) => ({ ...extra }));
  if (step.effect) return [{ kind: 'fx', effect: step.effect }];
  return [];
}

function writeStepExtras(step: ComboStep, extras: ComboStepExtra[]): void {
  delete step.effect;
  if (extras.length > 0) step.extras = extras;
  else delete step.extras;
}

const settingsActions = el<HTMLDivElement>('settingsActions');
const settingsMacros = el<HTMLDivElement>('settingsMacros');
const settingsExpressions = el<HTMLDivElement>('settingsExpressions');
const settingsRounds = el<HTMLDivElement>('settingsRounds');
const selectionCount = el<HTMLSpanElement>('selectionCount');
const resetRoundsBtn = el<HTMLButtonElement>('resetRoundsBtn');
const actionsPaneButtons: Partial<Record<ActionsPane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.subnav-btn[data-actions-pane]').forEach((button) => {
  const pane = button.dataset.actionsPane;
  if (pane === 'ring' || pane === 'rounds' || pane === 'combos') actionsPaneButtons[pane] = button;
});
const actionsPanes: Record<ActionsPane, HTMLElement> = {
  ring: el<HTMLElement>('actionsRingPanel'),
  rounds: el<HTMLElement>('actionsRoundsPanel'),
  combos: el<HTMLElement>('actionsCombosPanel'),
};
const comboNewButton = el<HTMLButtonElement>('comboNew');
const comboCount = el<HTMLSpanElement>('comboCount');
const comboEmptyNew = el<HTMLButtonElement>('comboEmptyNew');
const comboList = el<HTMLDivElement>('comboList');
const comboEmpty = el<HTMLDivElement>('comboEmpty');
const comboEditor = el<HTMLDivElement>('comboEditor');
const comboName = el<HTMLInputElement>('comboName');
const comboRingToggle = el<HTMLButtonElement>('comboRingToggle');
const comboPreview = el<HTMLButtonElement>('comboPreview');
const comboDelete = el<HTMLButtonElement>('comboDelete');
const comboSteps = el<HTMLDivElement>('comboSteps');
const comboAddSelectBtn = el<HTMLButtonElement>('comboAddSelect');
const comboAddBtn = el<HTMLButtonElement>('comboAddBtn');
const comboAddSelect = createCustomSelect({
  trigger: comboAddSelectBtn,
  className: 'combo-add-select',
  ariaLabel: '选择要添加的步骤',
  groups: [],
  value: '',
  minMenuWidth: 180,
});

const actionTiles = new Map<string, ActionTileRefs>();
const macroTiles = new Map<string, ActionTileRefs>();
const roundRows = new Map<RoundAction, RoundRowRefs>();
let actionsPane: ActionsPane = 'ring';
let selectedComboId: string | null = null;
let combosSignature = '';

function ringSelectionCount(next: SettingsPanelModel): number {
  return next.menuActions.length + next.menuMacros.length;
}

function toggleMenuAction(item: ActionItem): void {
  if (state.busy || !state.settings || !isMenuAction(item.action)) return;
  const selected = state.settings.menuActions.includes(item.action);
  const count = ringSelectionCount(state.settings);
  if (!selected && count >= MENU_ACTION_LIMIT) return;
  if (selected && state.settings.menuActions.length <= 1) return;
  invoke({ type: 'set-menu-action', action: item.action, enabled: !selected });
}

function toggleMenuMacro(item: MacroItem): void {
  if (state.busy || !state.settings) return;
  const selected = state.settings.menuMacros.includes(item.macroId);
  const combo = item.macroId.startsWith('combo:')
    ? state.settings.combos.find((entry) => comboMacroId(entry.id) === item.macroId)
    : undefined;
  if (!selected && combo && combo.steps.length === 0) return;
  if (!selected && ringSelectionCount(state.settings) >= MENU_ACTION_LIMIT) return;
  invoke({ type: 'set-menu-macro', macroId: item.macroId, enabled: !selected });
}

function previewAction(item: ActionItem): void {
  if (state.busy) return;
  pulsePig();
  invoke({ type: 'action', action: item.action, keepOpen: true });
}

function previewMacro(item: MacroItem): void {
  if (state.busy) return;
  pulsePig();
  invoke({ type: 'macro', macroId: item.macroId, keepOpen: true });
}

function changeRound(item: ActionItem, delta: number): void {
  if (state.busy || !state.settings || !isRoundAction(item.action)) return;
  const current = state.settings.actionRounds[item.action] ?? 1;
  const next = Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, current + delta));
  if (next === current) return;
  invoke({ type: 'set-action-round', action: item.action, rounds: next });
}

/* ---------- Action / macro tiles + rounds rows ---------- */

function buildActionTile(item: ActionItem): HTMLDivElement {
  const tile = document.createElement('div');
  tile.className = `action-tile tone-${item.tone}`;
  tile.dataset.id = item.id;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'tile-toggle';
  toggle.title = item.hint;
  toggle.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="tile-label"></span><span class="tile-check" aria-hidden="true"></span>`;
  (toggle.querySelector('.tile-label') as HTMLSpanElement).textContent = item.label;
  toggle.addEventListener('click', () => toggleMenuAction(item));

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'tile-play';
  play.title = `试播「${item.label}」`;
  play.setAttribute('aria-label', `试播：${item.label}`);
  play.innerHTML = ICON_PLAY;
  play.addEventListener('click', () => previewAction(item));

  tile.append(toggle, play);
  actionTiles.set(item.id, { tile, toggle });
  return tile;
}

function buildMacroTile(item: MacroItem): HTMLDivElement {
  const tile = document.createElement('div');
  tile.className = `action-tile tone-${item.tone}`;
  tile.dataset.id = item.id;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'tile-toggle';
  toggle.title = item.hint;
  toggle.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="tile-label"></span><span class="tile-check" aria-hidden="true"></span>`;
  (toggle.querySelector('.tile-label') as HTMLSpanElement).textContent = item.label;
  toggle.addEventListener('click', () => toggleMenuMacro(item));

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'tile-play';
  play.title = `试播「${item.label}」`;
  play.setAttribute('aria-label', `试播：${item.label}`);
  play.innerHTML = ICON_PLAY;
  play.addEventListener('click', () => previewMacro(item));

  tile.append(toggle, play);
  macroTiles.set(item.id, { tile, toggle });
  return tile;
}

function buildRoundRow(item: ActionItem, action: RoundAction): HTMLDivElement {
  const row = document.createElement('div');
  row.className = `round-row tone-${item.tone}`;
  row.dataset.id = item.id;
  row.title = `${item.label}：${item.hint}`;
  row.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="round-label"></span>`;
  (row.querySelector('.round-label') as HTMLSpanElement).textContent = item.label;

  const stepper = document.createElement('div');
  stepper.className = 'stepper';
  stepper.setAttribute('role', 'group');
  stepper.setAttribute('aria-label', `${item.label}轮数`);

  const minus = document.createElement('button');
  minus.type = 'button';
  minus.className = 'round-btn';
  minus.textContent = '−';
  minus.setAttribute('aria-label', `减少${item.label}轮数`);

  const value = document.createElement('span');
  value.className = 'round-value';
  value.setAttribute('aria-live', 'polite');

  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'round-btn';
  plus.textContent = '+';
  plus.setAttribute('aria-label', `增加${item.label}轮数`);

  bindStepper(minus, plus, (delta) => changeRound(item, delta));
  stepper.append(minus, value, plus);
  row.append(stepper);
  roundRows.set(action, { row, value, minus, plus });
  return row;
}

function syncActionsHeader(next: SettingsPanelModel): void {
  const isCombos = actionsPane === 'combos';
  selectionCount.hidden = isCombos;
  comboCount.hidden = !isCombos;
  comboNewButton.hidden = !isCombos;
  if (actionsPane === 'rounds') {
    const tuned = Object.values(next.actionRounds).filter((v) => (v ?? 1) > 1).length;
    selectionCount.textContent = tuned > 0 ? `已调 ${tuned} 项` : '全为 1 轮';
    resetRoundsBtn.hidden = false;
    resetRoundsBtn.disabled = tuned === 0;
  } else {
    selectionCount.textContent = `${ringSelectionCount(next)} / ${MENU_ACTION_LIMIT}`;
    resetRoundsBtn.hidden = true;
    if (isCombos) {
      comboCount.textContent = `${next.combos.length} / ${COMBO_LIMIT}`;
      comboNewButton.disabled = next.combos.length >= COMBO_LIMIT;
    }
  }
}

function setActionsPane(pane: ActionsPane): void {
  closeActiveCustomSelect();
  actionsPane = pane;
  for (const key of ACTIONS_PANES) {
    actionsPaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    actionsPanes[key].hidden = key !== pane;
  }
  if (state.settings) syncActionsHeader(state.settings);
}

/* ---------- Combo builder ---------- */

function makeComboId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function makeStepId(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function actionLabel(action: PetAction): string {
  return (
    state.settings?.items.find((item) => item.kind === 'action' && item.action === action)?.label ??
    action
  );
}

function stepLabel(step: ComboStep): string {
  if (step.type === 'action') return actionLabel(step.action);
  if (step.type === 'charge') return '蓄力爆猪';
  if (step.type === 'feed') return `喂食 · ${foodChoiceLabel(step.food)}`;
  if (step.type === 'wait') return '停顿';
  return '猪猪锁屏';
}

function stepIcon(step: ComboStep): PanelIcon {
  if (step.type === 'action') {
    const item = state.settings?.items.find(
      (entry) => entry.kind === 'action' && entry.action === step.action,
    );
    return item?.icon ?? 'music';
  }
  if (step.type === 'charge') return 'charge';
  if (step.type === 'feed') return 'food';
  if (step.type === 'wait') return 'combo';
  return 'screen';
}

function selectedCombo(next: SettingsPanelModel): ComboAction | null {
  if (!selectedComboId) return null;
  return next.combos.find((combo) => combo.id === selectedComboId) ?? null;
}

function commitCombos(next: ComboAction[]): void {
  invoke({ type: 'set-combos', combos: next });
}

function updateCombo(comboId: string, updater: (combo: ComboAction) => void): void {
  if (!state.settings) return;
  const combos = cloneCombos(state.settings.combos);
  const combo = combos.find((entry) => entry.id === comboId);
  if (!combo) return;
  updater(combo);
  commitCombos(combos);
}

function createCombo(): void {
  if (state.busy || !state.settings) return;
  if (state.settings.combos.length >= COMBO_LIMIT) return;
  const combo: ComboAction = {
    id: makeComboId(),
    label: `组合 ${state.settings.combos.length + 1}`,
    steps: [
      {
        id: makeStepId(),
        type: 'feed',
        food: FEED_FOOD_DEFAULT,
      },
    ],
  };
  selectedComboId = combo.id;
  commitCombos([...cloneCombos(state.settings.combos), combo]);
}

function createComboTemplate(kind: 'celebrate' | 'disco'): void {
  if (state.busy || !state.settings || state.settings.combos.length >= COMBO_LIMIT) return;
  const combo: ComboAction =
    kind === 'celebrate'
      ? {
          id: makeComboId(),
          label: '干饭庆祝',
          steps: [
            { id: makeStepId(), type: 'feed', food: FEED_FOOD_DEFAULT },
            {
              id: makeStepId(),
              type: 'action',
              action: 'hop',
              extras: [
                { kind: 'fx', effect: 'hearts' },
                { kind: 'expression', id: 'happy' },
              ],
            },
          ],
        }
      : {
          id: makeComboId(),
          label: '旋转蹦迪',
          steps: [
            { id: makeStepId(), type: 'action', action: 'spin' },
            {
              id: makeStepId(),
              type: 'action',
              action: 'dance',
              extras: [{ kind: 'fx', effect: 'burst' }],
            },
          ],
        };
  selectedComboId = combo.id;
  commitCombos([...cloneCombos(state.settings.combos), combo]);
}

function deleteSelectedCombo(): void {
  if (state.busy || !state.settings || !selectedComboId) return;
  const remaining = cloneCombos(state.settings.combos).filter((combo) => combo.id !== selectedComboId);
  selectedComboId = remaining[0]?.id ?? null;
  commitCombos(remaining);
}

function addComboStep(comboId: string, value: string): void {
  if (!state.settings) return;
  let step: ComboStep;
  const id = makeStepId();
  if (value.startsWith('action:')) {
    const action = value.slice('action:'.length);
    if (!isPetAction(action)) return;
    step = { id, type: 'action', action };
  } else if (value === 'charge') {
    step = { id, type: 'charge' };
  } else if (value === 'lockScreen') {
    step = { id, type: 'lockScreen' };
  } else if (value === 'wait') {
    step = { id, type: 'wait', durationMs: COMBO_WAIT_MS_DEFAULT };
  } else if (value.startsWith('feed:')) {
    const food = value.slice('feed:'.length);
    if (food !== 'random' && !isFoodId(food)) return;
    step = { id, type: 'feed', food };
  } else {
    return;
  }
  updateCombo(comboId, (combo) => {
    if (combo.steps.length < COMBO_STEPS_MAX) combo.steps.push(step);
  });
}

function populateComboAddSelect(): void {
  const previous = comboAddSelect.getValue();
  const actionOptions = (state.settings?.items ?? [])
    .filter((item): item is ActionItem => item.kind === 'action')
    .map((item) => ({
      value: `action:${item.action}`,
      label: item.label,
    }));

  const macroOptions = [
    { value: 'charge', label: '蓄力爆猪' },
    ...FEED_FOOD_CHOICES.map((food) => ({
      value: `feed:${food}`,
      label: `喂食 · ${foodChoiceLabel(food)}`,
    })),
    { value: 'lockScreen', label: '猪猪锁屏' },
  ];

  const pauseOptions = [{ value: 'wait', label: '停顿 1 秒' }];

  const groups: CustomSelectGroup[] = [
    { label: '小猪动作', options: actionOptions },
    { label: '互动玩法', options: macroOptions },
    { label: '停顿', options: pauseOptions },
  ];

  const validValues = new Set(groups.flatMap((group) => group.options.map((opt) => opt.value)));
  comboAddSelect.setGroups(groups);
  if (previous && validValues.has(previous)) {
    comboAddSelect.setValue(previous);
  }
}

function renderComboList(next: SettingsPanelModel): void {
  comboList.replaceChildren();
  comboList.hidden = next.combos.length === 0;
  for (const combo of next.combos) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'combo-chip';
    chip.setAttribute('role', 'tab');
    chip.setAttribute('aria-selected', String(combo.id === selectedComboId));
    chip.textContent = combo.label;
    chip.title = `${combo.label} · ${combo.steps.length} 步`;
    chip.addEventListener('click', () => {
      selectedComboId = combo.id;
      if (state.settings) renderCombos(state.settings);
    });
    comboList.appendChild(chip);
  }
}

function renderCombos(next: SettingsPanelModel): void {
  const signature = JSON.stringify({
    selected: selectedComboId,
    combos: next.combos,
    comboMacros: next.menuMacros.filter((id) => id.startsWith('combo:')),
    food: next.feedFood,
    items: next.items.map((item) => [item.id, item.label, item.hint]),
  });
  if (signature === combosSignature) return;
  combosSignature = signature;
  closeActiveCustomSelect();
  comboCount.textContent = `${next.combos.length} / ${COMBO_LIMIT}`;
  comboNewButton.disabled = next.combos.length >= COMBO_LIMIT;
  if (!selectedComboId || !next.combos.some((combo) => combo.id === selectedComboId)) {
    selectedComboId = next.combos[0]?.id ?? null;
  }
  renderComboList(next);
  const combo = selectedCombo(next);
  comboEmpty.hidden = next.combos.length > 0;
  comboEditor.hidden = !combo;
  if (!combo) return;

  if (document.activeElement !== comboName && comboName.value !== combo.label) {
    comboName.value = combo.label;
  }
  const macroId = comboMacroId(combo.id);
  const inRing = next.menuMacros.includes(macroId);
  setPressed(comboRingToggle, inRing);
  comboRingToggle.textContent = inRing ? '已在圆环' : '放进圆环';
  comboRingToggle.disabled = combo.steps.length === 0;
  comboRingToggle.title = combo.steps.length === 0 ? '先添加步骤' : '';
  comboPreview.disabled = combo.steps.length === 0;

  populateComboAddSelect();
  comboAddBtn.disabled = combo.steps.length >= COMBO_STEPS_MAX;

  let restoreExtraFocus: { index: string; kind: string } | null = null;
  const activeEl = document.activeElement;
  if (activeEl instanceof HTMLButtonElement && comboSteps.contains(activeEl)) {
    const stepRow = activeEl.closest<HTMLElement>('.combo-step');
    const kind = activeEl.dataset.extraKind;
    if (stepRow?.dataset.index && kind) {
      restoreExtraFocus = { index: stepRow.dataset.index, kind };
    }
  }

  comboSteps.replaceChildren();
  if (combo.steps.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'combo-steps-empty';
    empty.textContent = '从下方选动作并添加步骤';
    comboSteps.appendChild(empty);
    return;
  }
  combo.steps.forEach((step, index) => {
    const row = document.createElement('div');
    row.className = 'combo-step';
    row.dataset.index = String(index);

    const mainRow = document.createElement('div');
    mainRow.className = 'combo-step-main';

    const indexEl = document.createElement('span');
    indexEl.className = 'combo-step-index';
    indexEl.textContent = String(index + 1);

    const iconEl = document.createElement('span');
    iconEl.className = 'item-icon combo-step-icon';
    iconEl.setAttribute('aria-hidden', 'true');
    iconEl.innerHTML = iconSvg(stepIcon(step));

    const copy = document.createElement('div');
    copy.className = 'combo-step-copy';
    const label = document.createElement('strong');
    label.textContent = stepLabel(step);
    copy.append(label);

    const mainParts: HTMLElement[] = [indexEl, iconEl, copy];

    if (step.type === 'wait') {
      const stepper = document.createElement('div');
      stepper.className = 'stepper combo-wait-stepper';
      stepper.setAttribute('role', 'group');
      stepper.setAttribute('aria-label', `第 ${index + 1} 步停顿时长`);

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'round-btn';
      minus.textContent = '−';
      minus.setAttribute('aria-label', `减少第 ${index + 1} 步停顿时长`);
      minus.disabled = step.durationMs <= COMBO_WAIT_MS_MIN;

      const value = document.createElement('span');
      value.className = 'round-value';
      value.textContent = `${(step.durationMs / 1000).toFixed(1)} 秒`;

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'round-btn';
      plus.textContent = '+';
      plus.setAttribute('aria-label', `增加第 ${index + 1} 步停顿时长`);
      plus.disabled = step.durationMs >= COMBO_WAIT_MS_MAX;

      bindStepper(minus, plus, (delta) => {
        updateCombo(combo.id, (draft) => {
          const target = draft.steps[index];
          if (!target || target.type !== 'wait') return;
          target.durationMs = Math.min(
            COMBO_WAIT_MS_MAX,
            Math.max(COMBO_WAIT_MS_MIN, target.durationMs + delta * COMBO_WAIT_MS_STEP),
          );
        });
      });

      stepper.append(minus, value, plus);
      mainParts.push(stepper);
    }

    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'combo-step-btn';
    up.title = '上移';
    up.innerHTML = ICON_UP;
    up.setAttribute('aria-label', `上移第 ${index + 1} 步`);
    up.disabled = index === 0;
    up.addEventListener('click', () => {
      updateCombo(combo.id, (draft) => {
        if (index <= 0) return;
        const [moved] = draft.steps.splice(index, 1);
        draft.steps.splice(index - 1, 0, moved);
      });
    });

    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'combo-step-btn';
    down.title = '下移';
    down.innerHTML = ICON_DOWN;
    down.setAttribute('aria-label', `下移第 ${index + 1} 步`);
    down.disabled = index === combo.steps.length - 1;
    down.addEventListener('click', () => {
      updateCombo(combo.id, (draft) => {
        if (index >= draft.steps.length - 1) return;
        const [moved] = draft.steps.splice(index, 1);
        draft.steps.splice(index + 1, 0, moved);
      });
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'combo-step-btn combo-step-remove';
    remove.title = '删除';
    remove.innerHTML = ICON_REMOVE;
    remove.setAttribute('aria-label', `删除第 ${index + 1} 步`);
    remove.addEventListener('click', () => {
      updateCombo(combo.id, (draft) => {
        draft.steps.splice(index, 1);
      });
    });

    mainRow.append(...mainParts, up, down, remove);

    /* ---------- Compact parallel extras row ---------- */
    const extras = readStepExtras(step);
    const extrasRow = document.createElement('div');
    extrasRow.className = 'combo-step-extras';

    for (const effect of COMBO_EFFECTS) {
      const active = extras.some((extra) => extra.kind === 'fx' && extra.effect === effect);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'combo-extra-chip';
      chip.dataset.fx = effect;
      chip.setAttribute('aria-pressed', String(active));
      chip.setAttribute(
        'aria-label',
        `第 ${index + 1} 步${active ? '取消' : '附带'}${COMBO_EFFECT_LABELS[effect]}粒子`,
      );
      chip.textContent = COMBO_EFFECT_LABELS[effect];
      chip.addEventListener('click', () => {
        updateCombo(combo.id, (draft) => {
          const target = draft.steps[index];
          if (!target) return;
          const nextExtras = readStepExtras(target);
          const pos = nextExtras.findIndex((extra) => extra.kind === 'fx' && extra.effect === effect);
          if (pos >= 0) nextExtras.splice(pos, 1);
          else nextExtras.push({ kind: 'fx', effect });
          writeStepExtras(target, nextExtras);
        });
      });
      extrasRow.appendChild(chip);
    }

    const exprExtra = extras.find(
      (extra): extra is Extract<ComboStepExtra, { kind: 'expression' }> =>
        extra.kind === 'expression',
    );
    const exprGroups: CustomSelectGroup[] = [
      { options: [{ value: '', label: '无表情' }] },
      {
        label: '表情',
        options: EXPRESSION_IDS.map((exprId) => ({
          value: exprId,
          label: EXPRESSION_META[exprId].label,
        })),
      },
    ];
    const exprSelect = createCustomSelect({
      className: 'combo-extra-select',
      dataset: { extraKind: 'expression' },
      ariaLabel: `第 ${index + 1} 步附带表情`,
      groups: exprGroups,
      value: exprExtra?.id ?? '',
      minMenuWidth: 140,
      onChange(value) {
        updateCombo(combo.id, (draft) => {
          const target = draft.steps[index];
          if (!target) return;
          const nextExtras: ComboStepExtra[] = readStepExtras(target).filter(
            (extra) => extra.kind !== 'expression',
          );
          if (isExpressionId(value)) nextExtras.push({ kind: 'expression', id: value });
          writeStepExtras(target, nextExtras);
        });
      },
    }).element;

    const soundExtra = extras.find(
      (extra): extra is Extract<ComboStepExtra, { kind: 'sound' }> => extra.kind === 'sound',
    );
    const soundGroups: CustomSelectGroup[] = [
      { options: [{ value: '', label: '无音效' }] },
      {
        label: '配音',
        options: COMBO_SOUND_ITEMS.filter((item) => item.kind === 'voice').map((item) => ({
          value: item.id,
          label: item.label,
        })),
      },
      {
        label: '音效',
        options: COMBO_SOUND_ITEMS.filter((item) => item.kind === 'sfx').map((item) => ({
          value: item.id,
          label: item.label,
        })),
      },
    ];
    const soundSelect = createCustomSelect({
      className: 'combo-extra-select',
      dataset: { extraKind: 'sound' },
      ariaLabel: `第 ${index + 1} 步附带音效`,
      groups: soundGroups,
      value: soundExtra?.id ?? '',
      minMenuWidth: 148,
      onChange(value) {
        updateCombo(combo.id, (draft) => {
          const target = draft.steps[index];
          if (!target) return;
          const nextExtras: ComboStepExtra[] = readStepExtras(target).filter(
            (extra) => extra.kind !== 'sound',
          );
          if (isComboSoundId(value)) nextExtras.push({ kind: 'sound', id: value });
          writeStepExtras(target, nextExtras);
        });
      },
    }).element;

    const bubbleExtra = extras.find(
      (extra): extra is Extract<ComboStepExtra, { kind: 'bubble' }> => extra.kind === 'bubble',
    );
    const bubbleGroups: CustomSelectGroup[] = [
      {
        options: [
          { value: '', label: '无气泡' },
          { value: 'text', label: '自定义台词' },
        ],
      },
      {
        label: '气泡·安装位',
        options: BUBBLE_MOUNT_IDS.map((mountId) => ({
          value: `mount:${mountId}`,
          label: BUBBLE_MOUNTS[mountId].label,
          triggerLabel: `气泡·${BUBBLE_MOUNTS[mountId].label}`,
        })),
      },
    ];
    const bubbleSelect = createCustomSelect({
      className: 'combo-extra-select',
      dataset: { extraKind: 'bubble' },
      ariaLabel: `第 ${index + 1} 步附带气泡`,
      groups: bubbleGroups,
      value:
        bubbleExtra?.mode === 'text'
          ? 'text'
          : bubbleExtra?.mode === 'mount'
            ? `mount:${bubbleExtra.mount}`
            : '',
      minMenuWidth: 156,
      onChange(value) {
        updateCombo(combo.id, (draft) => {
          const target = draft.steps[index];
          if (!target) return;
          const nextExtras: ComboStepExtra[] = readStepExtras(target).filter(
            (extra) => extra.kind !== 'bubble',
          );
          if (value === 'text') {
            nextExtras.push({ kind: 'bubble', mode: 'text', text: COMBO_BUBBLE_TEXT_DEFAULT });
          } else if (value.startsWith('mount:')) {
            const mount = value.slice('mount:'.length);
            if (isBubbleMountId(mount)) {
              nextExtras.push({ kind: 'bubble', mode: 'mount', mount });
            }
          }
          writeStepExtras(target, nextExtras);
        });
      },
    }).element;

    extrasRow.append(exprSelect, soundSelect, bubbleSelect);

    if (bubbleExtra?.mode === 'text') {
      const textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.className = 'combo-bubble-input';
      textInput.value = bubbleExtra.text;
      textInput.placeholder = '输入自定义台词（1–24 字）';
      textInput.setAttribute('aria-label', `第 ${index + 1} 步自定义台词`);
      const commitText = (): void => {
        const trimmed = textInput.value.trim();
        if (!trimmed) {
          updateCombo(combo.id, (draft) => {
            const target = draft.steps[index];
            if (!target) return;
            const nextExtras: ComboStepExtra[] = readStepExtras(target).filter(
          (extra) => extra.kind !== 'bubble',
        );
            writeStepExtras(target, nextExtras);
          });
          return;
        }
        const checked = validateBubbleLine(trimmed);
        if (!checked.ok) {
          textInput.value = bubbleExtra.text;
          return;
        }
        if (checked.value === bubbleExtra.text) return;
        updateCombo(combo.id, (draft) => {
          const target = draft.steps[index];
          if (!target) return;
          const nextExtras: ComboStepExtra[] = readStepExtras(target).filter(
          (extra) => extra.kind !== 'bubble',
        );
          nextExtras.push({ kind: 'bubble', mode: 'text', text: checked.value });
          writeStepExtras(target, nextExtras);
        });
      };
      textInput.addEventListener('change', commitText);
      textInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) textInput.blur();
      });
      extrasRow.appendChild(textInput);
    }

    row.append(mainRow, extrasRow);
    comboSteps.appendChild(row);
  });

  if (restoreExtraFocus) {
    const nextTrigger = comboSteps.querySelector<HTMLButtonElement>(
      `.combo-step[data-index="${restoreExtraFocus.index}"] .combo-extra-select[data-extra-kind="${restoreExtraFocus.kind}"]`,
    );
    nextTrigger?.focus({ preventScroll: true });
  }
}

export function renderActions(next: SettingsPanelModel): void {
  settingsActions.replaceChildren();
  settingsMacros.replaceChildren();
  settingsExpressions.replaceChildren();
  settingsRounds.replaceChildren();
  actionTiles.clear();
  macroTiles.clear();
  roundRows.clear();
  const actions = next.items.filter((item): item is ActionItem => item.kind === 'action');
  actions.forEach((item) => settingsActions.appendChild(buildActionTile(item)));
  const macros = next.items.filter(
    (item): item is MacroItem =>
      item.kind === 'macro' &&
      !item.macroId.startsWith('combo:') &&
      expressionIdFromMacroId(item.macroId) === null,
  );
  macros.forEach((item) => settingsMacros.appendChild(buildMacroTile(item)));
  const exprMacros = next.items.filter(
    (item): item is MacroItem => item.kind === 'macro' && expressionIdFromMacroId(item.macroId) !== null,
  );
  exprMacros.forEach((item) => settingsExpressions.appendChild(buildMacroTile(item)));
  for (const action of ROUND_ACTION_IDS) {
    const item = actions.find((candidate) => candidate.action === action);
    if (item) settingsRounds.appendChild(buildRoundRow(item, action));
  }
  if (!selectedComboId || !next.combos.some((combo) => combo.id === selectedComboId)) {
    selectedComboId = next.combos[0]?.id ?? null;
  }
  setActionsPane(actionsPane);
}

export function syncActions(next: SettingsPanelModel): void {
  syncActionsHeader(next);
  const itemsById = new Map<string, PanelItem>();
  const itemsByAction = new Map<string, PanelItem>();
  for (const candidate of next.items) {
    itemsById.set(candidate.id, candidate);
    if (candidate.kind === 'action') itemsByAction.set(candidate.action, candidate);
  }
  const menuActionSet = new Set(next.menuActions);
  const menuMacroSet = new Set(next.menuMacros);
  for (const [id, refs] of actionTiles) {
    const item = itemsById.get(id);
    if (!item || item.kind !== 'action') continue;
    const selected = isMenuAction(item.action) && menuActionSet.has(item.action);
    refs.tile.classList.toggle('is-picked', selected);
    setPressed(refs.toggle, selected);
    refs.toggle.setAttribute(
      'aria-label',
      `${selected ? '移出圆环' : '放进圆环'}：${item.label}。${item.hint}`,
    );
  }
  for (const [id, refs] of macroTiles) {
    const item = itemsById.get(id);
    if (!item || item.kind !== 'macro') continue;
    const selected = menuMacroSet.has(item.macroId);
    const hint =
      item.macroId === 'feed'
        ? `喂给小猪当前食物 · ${foodChoiceLabel(next.feedFood)}`
        : item.hint;
    refs.tile.classList.toggle('is-picked', selected);
    setPressed(refs.toggle, selected);
    refs.toggle.title = hint;
    refs.toggle.setAttribute(
      'aria-label',
      `${selected ? '移出圆环' : '放进圆环'}：${item.label}。${hint}`,
    );
  }
  for (const [action, refs] of roundRows) {
    const item = itemsByAction.get(action);
    if (!item) continue;
    const rounds = next.actionRounds[action] ?? 1;
    refs.value.textContent = `${rounds} 轮`;
    refs.minus.disabled = rounds <= ACTION_ROUND_MIN;
    refs.plus.disabled = rounds >= ACTION_ROUND_MAX;
    refs.row.setAttribute('aria-label', `${item.label}：${rounds} 轮`);
  }
  renderCombos(next);
}

export function initActions(): void {
  resetRoundsBtn.addEventListener('click', () => {
    if (state.busy || !state.settings) return;
    invoke({ type: 'reset-action-rounds' });
  });
  for (const pane of ACTIONS_PANES) {
    actionsPaneButtons[pane]?.addEventListener('click', () => setActionsPane(pane));
  }
  comboEmptyNew.addEventListener('click', createCombo);
  document.querySelectorAll<HTMLButtonElement>('[data-combo-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.comboTpl;
      if (kind === 'celebrate' || kind === 'disco') createComboTemplate(kind);
    });
  });
  comboNewButton.addEventListener('click', createCombo);
  comboName.addEventListener('change', () => {
    if (state.busy || !state.settings || !selectedComboId) return;
    const label = comboName.value.trim().slice(0, COMBO_LABEL_MAX) || '我的组合';
    comboName.value = label;
    updateCombo(selectedComboId, (combo) => {
      combo.label = label;
    });
  });
  comboName.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') comboName.blur();
  });
  comboRingToggle.addEventListener('click', () => {
    if (!state.settings || !selectedComboId) return;
    const combo = selectedCombo(state.settings);
    if (!combo) return;
    const macroId = comboMacroId(combo.id);
    toggleMenuMacro({
      kind: 'macro',
      id: `macro-${macroId}`,
      macroId,
      label: combo.label,
      hint: '组合动作',
      icon: 'combo',
      tone: 'sage',
    });
  });
  comboPreview.addEventListener('click', () => {
    if (state.busy || !state.settings || !selectedComboId) return;
    const combo = selectedCombo(state.settings);
    if (!combo || combo.steps.length === 0) return;
    pulsePig();
    invoke({ type: 'macro', macroId: comboMacroId(combo.id), keepOpen: true });
  });
  comboDelete.addEventListener('click', deleteSelectedCombo);
  comboAddBtn.addEventListener('click', () => {
    if (!selectedComboId) return;
    addComboStep(selectedComboId, comboAddSelect.getValue());
  });
}
