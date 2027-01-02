import type {
  ChargeBurstEdgeMode,
  ChargeBurstMode,
  FeedFoodChoice,
  FoodId,
  HeartStyle,
  LongPressEffectMode,
  LongPressMode,
  LongPressTuning,
  LongPressTuningKey,
  SettingsPanelModel,
  RandomIdleAction,
} from '../../shared/types';
import {
  CHARGE_BURST_FOOD_RATIO_MAX,
  CHARGE_BURST_FOOD_RATIO_MIN,
  CHARGE_BURST_FOOD_RATIO_STEP,
  FEED_FOOD_CHOICES,
  FEED_FOOD_DEFAULT,
  FOOD_IDS,
  HEART_COUNT_MAX,
  HEART_COUNT_MIN,
  LONG_PRESS_EFFECT_MODES,
  LONG_PRESS_MODE_DEFAULT,
  LONG_PRESS_POOL_DEFAULT,
  LONG_PRESS_TUNING_RANGES,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  RANDOM_IDLE_ACTIONS,
  RANDOM_IDLE_SEC_MAX,
  RANDOM_IDLE_SEC_MIN,
  RANDOM_IDLE_SEC_STEP,
  isChargeBurstEdgeMode,
  isChargeBurstMode,
  isHeartStyle,
  isLongPressMode,
  normalizeLongPressPool,
} from '../../shared/types';
import { FOOD_META, renderFoodSvg } from '../../shared/foods';
import {
  LEVEL_MOD_MAX_LEVEL,
  LEVEL_MOD_MAX_XP,
  LEVEL_MOD_MIN_LEVEL,
  TITLE_MAX_LENGTH,
  TITLE_TIERS,
  clampLevelModifierXp,
  progressionFor,
  validateCustomTitle,
  xpForModifierLevel,
  type CustomTitleError,
} from '../../shared/progression';
import { bindStepper, el, setSegmented, setSwitch } from '../core/dom';
import { state } from '../core/model';
import { invoke } from '../core/invoke';
import { initInteractExpression, syncInteractExpression } from './interact-expression';

type InteractPane = 'burst' | 'lock' | 'heart' | 'feed' | 'title' | 'expression' | 'duel';
const INTERACT_PANES: readonly InteractPane[] = ['burst', 'lock', 'heart', 'feed', 'title', 'expression', 'duel'];

type TuningMode = LongPressEffectMode;

interface TuningFieldDef {
  key: LongPressTuningKey;
  label: string;
  format: (value: number) => string;
}

interface TuningRowRefs {
  label: string;
  value: HTMLSpanElement;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
  format: (value: number) => string;
}

const TUNING_FIELDS: Record<TuningMode, readonly TuningFieldDef[]> = {
  sonic: [
    { key: 'sonicDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
    { key: 'sonicMaxBounces', label: '最大反弹', format: (v) => `${v} 次` },
    { key: 'sonicGravity', label: '重力', format: (v) => `${v}` },
  ],
  laser: [{ key: 'laserDurationMs', label: '持续时间', format: (v) => `${v} ms` }],
  ram: [{ key: 'ramCrackMs', label: '碎裂停留', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  blessing: [{ key: 'blessingHoldMs', label: '贴纸停留', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  herd: [
    { key: 'herdDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
    { key: 'herdCount', label: '猪群数量', format: (v) => `${v} 只` },
  ],
  walk: [],
  fire: [{ key: 'fireDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  firebreath: [{ key: 'firebreathDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  squeal: [{ key: 'squealDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  railgun: [{ key: 'railgunDurationMs', label: '满蓄时长', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  firework: [
    { key: 'fireworkDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
    { key: 'fireworkCount', label: '礼花数量', format: (v) => `${v} 枚` },
  ],
  sandevistan: [{ key: 'sandevistanDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  purple: [
    { key: 'purpleChantMs', label: '吟唱时长', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
    { key: 'purpleDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
  ],
  meepo: [
    { key: 'meepoDurationMs', label: '满蓄群殴', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
    { key: 'meepoClones', label: '复制体数', format: (v) => `${v} 只` },
  ],
  net: [{ key: 'netDurationMs', label: '持续时长', format: (v) => `${v} ms` }],
};

interface RandomIdleChipRefs {
  chip: HTMLButtonElement;
  label: string;
  hint: string;
}

const interactPaneButtons: Partial<Record<InteractPane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.interact-tab[data-interact-pane]').forEach((button) => {
  const pane = button.dataset.interactPane;
  if (
    pane === 'burst' ||
    pane === 'lock' ||
    pane === 'heart' ||
    pane === 'feed' ||
    pane === 'title' ||
    pane === 'expression' ||
    pane === 'duel'
  ) {
    interactPaneButtons[pane] = button;
  }
});
const interactPanes: Record<InteractPane, HTMLElement> = {
  burst: el<HTMLElement>('interactBurstPanel'),
  lock: el<HTMLElement>('interactLockPanel'),
  heart: el<HTMLElement>('interactHeartPanel'),
  feed: el<HTMLElement>('interactFeedPanel'),
  title: el<HTMLElement>('interactTitlePanel'),
  expression: el<HTMLElement>('interactExpressionPanel'),
  duel: el<HTMLElement>('interactDuelPanel'),
};
const titleHero = el<HTMLDivElement>('titleHero');
const titleLevelBadge = el<HTMLSpanElement>('titleLevelBadge');
const titleCurrentName = el<HTMLElement>('titleCurrentName');
const titleCurrentMeta = el<HTMLSpanElement>('titleCurrentMeta');
const titleXpBadge = el<HTMLSpanElement>('titleXpBadge');
const titleProgress = el<HTMLDivElement>('titleProgress');
const titleProgressFill = el<HTMLSpanElement>('titleProgressFill');
const titleProgressText = el<HTMLSpanElement>('titleProgressText');
const titleNextText = el<HTMLSpanElement>('titleNextText');
const titleInput = el<HTMLInputElement>('customTitleInput');
const titleCounter = el<HTMLSpanElement>('customTitleCounter');
const titleSaveButton = el<HTMLButtonElement>('customTitleSave');
const titleResetButton = el<HTMLButtonElement>('customTitleReset');
const titleFeedback = el<HTMLDivElement>('customTitleFeedback');
const titleTodayText = el<HTMLSpanElement>('titleTodayText');
const titleLadder = el<HTMLDivElement>('titleLadder');
const titleLadderOpen = el<HTMLButtonElement>('titleLadderOpen');
const titleLadderModal = el<HTMLDivElement>('titleLadderModal');
const titleLadderBackdrop = el<HTMLDivElement>('titleLadderBackdrop');
const titleLadderClose = el<HTMLButtonElement>('titleLadderClose');
const titleLadderDetail = el<HTMLDivElement>('titleLadderDetail');
const levelModHost = el<HTMLDivElement>('levelModHost');
const heartCountMinus = el<HTMLButtonElement>('heartCountMinus');
const heartCountPlus = el<HTMLButtonElement>('heartCountPlus');
const heartCountValue = el<HTMLSpanElement>('heartCountValue');
const heartStyleButtons = new Map<HeartStyle, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-heart-style]').forEach((button) => {
  const style = button.dataset.heartStyle;
  if (isHeartStyle(style)) {
    heartStyleButtons.set(style, button);
  }
});
const randomIdleEnabledButton = el<HTMLButtonElement>('randomIdleEnabled');
const randomIdleStatus = el<HTMLSpanElement>('randomIdleStatus');
const randomIdleActionsEl = el<HTMLDivElement>('randomIdleActions');
const randomIdleMinMinus = el<HTMLButtonElement>('randomIdleMinMinus');
const randomIdleMinPlus = el<HTMLButtonElement>('randomIdleMinPlus');
const randomIdleMaxMinus = el<HTMLButtonElement>('randomIdleMaxMinus');
const randomIdleMaxPlus = el<HTMLButtonElement>('randomIdleMaxPlus');
const randomIdleMinValue = el<HTMLSpanElement>('randomIdleMinValue');
const randomIdleMaxValue = el<HTMLSpanElement>('randomIdleMaxValue');
const randomIdleSummary = el<HTMLDivElement>('randomIdleSummary');
const lockScreenButton = el<HTMLButtonElement>('lockScreen');
const openDuelButton = el<HTMLButtonElement>('openDuel');
const openDuelTutorialButton = el<HTMLButtonElement>('openDuelTutorial');
const lockCountMinus = el<HTMLButtonElement>('lockCountMinus');
const lockCountPlus = el<HTMLButtonElement>('lockCountPlus');
const lockCountValue = el<HTMLSpanElement>('lockCountValue');
const feedArt = el<HTMLSpanElement>('feedArt');
const feedTitle = el<HTMLElement>('feedTitle');
const foodPicker = el<HTMLDivElement>('foodPicker');
const feedBtnLabel = el<HTMLSpanElement>('feedBtnLabel');
const feedSweetPotatoButton = el<HTMLButtonElement>('feedSweetPotato');
const foodChips = new Map<FeedFoodChoice, HTMLButtonElement>();
const burstModeButtons = new Map<ChargeBurstMode, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.mode-btn[data-burst-mode]').forEach((button) => {
  const mode = button.dataset.burstMode;
  if (isChargeBurstMode(mode)) burstModeButtons.set(mode, button);
});
const longPressModeButtons = new Map<LongPressMode, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.longpress-btn[data-long-press-mode]').forEach((button) => {
  const mode = button.dataset.longPressMode;
  if (isLongPressMode(mode)) longPressModeButtons.set(mode, button);
});
const interactBurstModes = el<HTMLDivElement>('interactBurstModes');
const interactBurstOptions = el<HTMLDivElement>('interactBurstOptions');
const longPressTuningEl = el<HTMLDivElement>('longPressTuning');
const longPressWalkHint = el<HTMLDivElement>('longPressWalkHint');
const longPressPoolCard = el<HTMLDivElement>('longPressPoolCard');
const longPressPoolCount = el<HTMLSpanElement>('longPressPoolCount');
const longPressPoolAll = el<HTMLButtonElement>('longPressPoolAll');
const longPressPoolChipsEl = el<HTMLDivElement>('longPressPoolChips');
const longPressPoolChips = new Map<LongPressEffectMode, { chip: HTMLButtonElement; label: string }>();
const burstFoodPicker = el<HTMLDivElement>('burstFoodPicker');
const burstFoodMinus = el<HTMLButtonElement>('burstFoodMinus');
const burstFoodPlus = el<HTMLButtonElement>('burstFoodPlus');
const burstFoodValue = el<HTMLSpanElement>('burstFoodValue');
const burstFoodChips = new Map<FoodId, HTMLButtonElement>();
const burstEdgeButtons = new Map<ChargeBurstEdgeMode, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-burst-edge]').forEach((button) => {
  const edgeMode = button.dataset.burstEdge;
  if (isChargeBurstEdgeMode(edgeMode)) burstEdgeButtons.set(edgeMode, button);
});
const randomIdleActionChips = new Map<RandomIdleAction, RandomIdleChipRefs>();

let selectedFood: FeedFoodChoice = FEED_FOOD_DEFAULT;
let interactPane: InteractPane = 'burst';
let renderedTuningMode: LongPressMode | null = null;
const tuningRows = new Map<LongPressTuningKey, TuningRowRefs>();
let meepoGopherSwitch: HTMLButtonElement | null = null;

/* T-0050: custom title editor state (draft survives XP pushes; reset on save/restore). */
let titleDraftDirty = false;
let titleSavePending = false;
let pendingTitleNote: { kind: 'saved'; value: string } | { kind: 'reset' } | null = null;
const titleTierEls: { el: HTMLButtonElement; rangeEl: HTMLSpanElement; nameEl: HTMLSpanElement }[] = [];


interface LevelModRefs {
  levelInput: HTMLInputElement;
  xpInput: HTMLInputElement;
  preview: HTMLSpanElement;
  applyBtn: HTMLButtonElement;
  feedback: HTMLDivElement;
}

let levelModRefs: LevelModRefs | null = null;
let levelModDirty = false;
let levelModPendingXp = 0;
const TITLE_ERROR_TEXT: Record<CustomTitleError, string> = {
  empty: '称号不能为空，也不能只有空格',
  invalid: '称号格式无效',
  control: '不能包含控制字符或零宽字符',
  'too-long': `称号最多 ${TITLE_MAX_LENGTH} 个字符`,
};

function changeHeartStyle(style: HeartStyle): void {
  if (state.busy || !state.settings || state.settings.heartStyle === style) return;
  invoke({ type: 'set-heart-style', style });
}

function changeHeartCount(delta: number): void {
  if (state.busy || !state.settings) return;
  const next = Math.min(HEART_COUNT_MAX, Math.max(HEART_COUNT_MIN, state.settings.heartCount + delta));
  if (next === state.settings.heartCount) return;
  invoke({ type: 'set-heart-count', count: next });
}

function chooseLongPressMode(mode: LongPressMode): void {
  if (state.busy || !state.settings || state.settings.longPressMode === mode) return;
  invoke({ type: 'set-long-press-mode', mode });
}

function toggleLongPressPoolMode(mode: LongPressEffectMode): void {
  if (state.busy || !state.settings) return;
  const current = normalizeLongPressPool(state.settings.longPressPool);
  const selected = current.includes(mode);
  if (selected && current.length <= 1) return;
  const nextSet = new Set(current);
  if (selected) nextSet.delete(mode);
  else nextSet.add(mode);
  const next = LONG_PRESS_EFFECT_MODES.filter((item) => nextSet.has(item));
  invoke({ type: 'set-long-press-pool', pool: next });
}

function selectAllLongPressPool(): void {
  if (state.busy || !state.settings) return;
  const current = normalizeLongPressPool(state.settings.longPressPool);
  if (current.length === LONG_PRESS_POOL_DEFAULT.length) return;
  invoke({ type: 'set-long-press-pool', pool: [...LONG_PRESS_POOL_DEFAULT] });
}

function initLongPressPoolPicker(): void {
  for (const mode of LONG_PRESS_EFFECT_MODES) {
    const modeBtn = longPressModeButtons.get(mode);
    const label = modeBtn?.textContent?.trim() || mode;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'longpress-pool-chip';
    chip.dataset.longPressPoolMode = mode;
    chip.textContent = label;
    chip.setAttribute('aria-pressed', 'true');
    chip.addEventListener('click', () => toggleLongPressPoolMode(mode));
    longPressPoolChipsEl.appendChild(chip);
    longPressPoolChips.set(mode, { chip, label });
  }
  longPressPoolAll.addEventListener('click', selectAllLongPressPool);
}

function changeLongPressTuning(key: LongPressTuningKey, delta: number): void {
  if (state.busy || !state.settings) return;
  const range = LONG_PRESS_TUNING_RANGES[key];
  const current = state.settings.longPressTuning[key];
  const next = Math.min(range.max, Math.max(range.min, current + delta * range.step));
  if (next === current) return;
  invoke({ type: 'set-long-press-tuning', key, value: next });
}

function toggleMeepoGopher(): void {
  if (state.busy || !state.settings) return;
  invoke({ type: 'set-meepo-gopher', enabled: !state.settings.meepoGopherEnabled });
}

function renderLongPressTuning(
  mode: LongPressMode,
  tuning: LongPressTuning,
  meepoGopherEnabled: boolean,
): void {
  if (renderedTuningMode !== mode) {
    renderedTuningMode = mode;
    tuningRows.clear();
    meepoGopherSwitch = null;
    longPressTuningEl.replaceChildren();
    const fields = mode === 'burst' || mode === 'random' ? [] : TUNING_FIELDS[mode];
    const hasExtras = mode === 'meepo';
    longPressTuningEl.hidden = fields.length === 0 && !hasExtras;
    if (fields.length > 0 || hasExtras) {
      const head = document.createElement('div');
      head.className = 'tuning-head';
      head.textContent = '招式参数';
      longPressTuningEl.append(head);
    }
    for (const field of fields) {
      const row = document.createElement('div');
      row.className = 'option-row tuning-row';
      const label = document.createElement('span');
      label.className = 'option-label';
      label.textContent = field.label;
      const stepper = document.createElement('div');
      stepper.className = 'stepper tuning-stepper';
      stepper.setAttribute('role', 'group');
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'round-btn';
      minus.textContent = '−';
      minus.setAttribute('aria-label', `减少${field.label}`);
      const value = document.createElement('span');
      value.className = 'round-value';
      value.setAttribute('aria-live', 'polite');
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'round-btn';
      plus.textContent = '+';
      plus.setAttribute('aria-label', `增加${field.label}`);
      stepper.append(minus, value, plus);
      row.append(label, stepper);
      longPressTuningEl.append(row);
      minus.addEventListener('click', () => changeLongPressTuning(field.key, -1));
      plus.addEventListener('click', () => changeLongPressTuning(field.key, 1));
      tuningRows.set(field.key, {
        label: field.label,
        value,
        minus,
        plus,
        format: field.format,
      });
    }
    if (mode === 'meepo') {
      const row = document.createElement('div');
      row.className = 'option-row tuning-row';
      row.title = '开启后群殴时显示 Gopher 白眼与门牙表情，关闭则显示普通小猪脸';
      const label = document.createElement('span');
      label.className = 'option-label';
      label.textContent = 'Gopher 表情';
      const toggle = document.createElement('button');
      toggle.id = 'meepoGopherEnabled';
      toggle.type = 'button';
      toggle.className = 'switch';
      toggle.setAttribute('role', 'switch');
      toggle.setAttribute('aria-checked', String(meepoGopherEnabled));
      toggle.setAttribute('aria-label', '群殴 Gopher 表情');
      const knob = document.createElement('span');
      knob.className = 'switch-knob';
      toggle.append(knob);
      toggle.addEventListener('click', toggleMeepoGopher);
      row.append(label, toggle);
      longPressTuningEl.append(row);
      meepoGopherSwitch = toggle;
    }
  }
  const fields = mode === 'burst' || mode === 'random' ? [] : TUNING_FIELDS[mode];
  const hasExtras = mode === 'meepo';
  longPressTuningEl.hidden = fields.length === 0 && !hasExtras;
  longPressWalkHint.hidden = mode !== 'walk';
  for (const field of fields) {
    const refs = tuningRows.get(field.key);
    if (!refs) continue;
    const range = LONG_PRESS_TUNING_RANGES[field.key];
    const current = tuning[field.key];
    const text = refs.format(current);
    refs.value.textContent = text;
    refs.minus.disabled = current <= range.min;
    refs.plus.disabled = current >= range.max;
    refs.value.parentElement?.setAttribute('aria-label', `${refs.label}：${text}`);
  }
  if (meepoGopherSwitch) {
    setSwitch(meepoGopherSwitch, meepoGopherEnabled);
  }
}

function chooseChargeBurst(mode: ChargeBurstMode): void {
  if (state.busy || !state.settings) return;
  invoke({ type: 'set-charge-burst-mode', mode });
}

function toggleChargeBurstFood(food: FoodId): void {
  if (state.busy || !state.settings) return;
  const enabled = !state.settings.chargeBurstFoods.includes(food);
  invoke({ type: 'set-charge-burst-food', food, enabled });
}

function changeChargeBurstFoodRatio(delta: number): void {
  if (state.busy || !state.settings) return;
  const next = Math.min(
    CHARGE_BURST_FOOD_RATIO_MAX,
    Math.max(CHARGE_BURST_FOOD_RATIO_MIN, state.settings.chargeBurstFoodRatio + delta),
  );
  if (next === state.settings.chargeBurstFoodRatio) return;
  invoke({ type: 'set-charge-burst-food-ratio', ratio: next });
}

function chooseChargeBurstEdgeMode(edgeMode: ChargeBurstEdgeMode): void {
  if (state.busy || !state.settings || state.settings.chargeBurstEdgeMode === edgeMode) return;
  invoke({ type: 'set-charge-burst-edge-mode', edgeMode });
}

function initBurstFoodPicker(): void {
  for (const food of FOOD_IDS) {
    const meta = FOOD_META[food];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'burst-food-chip';
    chip.dataset.food = food;
    chip.setAttribute('aria-pressed', 'true');
    chip.setAttribute('aria-label', `${meta.label}：混入爆猪`);
    chip.title = `${meta.label}：混入爆猪`;
    chip.innerHTML = renderFoodSvg(food, 'chip');
    chip.addEventListener('click', () => toggleChargeBurstFood(food));
    burstFoodPicker.appendChild(chip);
    burstFoodChips.set(food, chip);
  }
}

function toggleRandomIdle(): void {
  if (state.busy || !state.settings) return;
  invoke({ type: 'set-random-idle-enabled', enabled: !state.settings.randomIdleEnabled });
}

function toggleRandomIdleAction(action: RandomIdleAction): void {
  if (state.busy || !state.settings) return;
  const selected = state.settings.randomIdleActions.includes(action);
  if (selected && state.settings.randomIdleActions.length <= 1) return;
  invoke({ type: 'set-random-idle-action', action, enabled: !selected });
}

function changeRandomIdleInterval(bound: 'min' | 'max', delta: number): void {
  if (state.busy || !state.settings) return;
  const current = bound === 'min' ? state.settings.randomIdleMinSec : state.settings.randomIdleMaxSec;
  const min = bound === 'min' ? RANDOM_IDLE_SEC_MIN : state.settings.randomIdleMinSec;
  const max = bound === 'min' ? state.settings.randomIdleMaxSec : RANDOM_IDLE_SEC_MAX;
  const next = Math.min(max, Math.max(min, current + delta * RANDOM_IDLE_SEC_STEP));
  if (next === current) return;
  invoke({ type: 'set-random-idle-interval', bound, seconds: next });
}

function ensureRandomIdleChips(next: SettingsPanelModel): void {
  if (randomIdleActionChips.size > 0) return;
  for (const action of RANDOM_IDLE_ACTIONS) {
    const item = next.items.find(
      (candidate) => candidate.kind === 'action' && candidate.action === action,
    );
    const label = item?.label ?? action;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'random-chip';
    chip.dataset.idleAction = action;
    chip.textContent = label;
    chip.addEventListener('click', () => toggleRandomIdleAction(action));
    randomIdleActionChips.set(action, { chip, label, hint: item?.hint ?? '' });
    randomIdleActionsEl.appendChild(chip);
  }
}

function toggleLockScreen(): void {
  if (state.busy || !state.settings) return;
  const enabled = !state.settings.lockScreen;
  invoke({ type: 'set-lock-screen', enabled });
}

function openDuel(tutorial: 'basic' | 'advanced' = 'basic', play = true): void {
  if (state.busy) return;
  invoke({ type: 'open-duel', ...(play ? { tutorial } : {}) });
}

function changeLockScreenCount(delta: number): void {
  if (state.busy || !state.settings) return;
  const next = Math.min(
    LOCK_SCREEN_COUNT_MAX,
    Math.max(LOCK_SCREEN_COUNT_MIN, state.settings.lockScreenCount + delta),
  );
  if (next === state.settings.lockScreenCount) return;
  invoke({ type: 'set-lock-screen-count', count: next });
}

const RANDOM_FOOD_CHIP_SVG =
  '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">' +
  '<rect x="5" y="5" width="22" height="22" rx="6.5" fill="#fff3dc" stroke="#c86841" stroke-width="2.1"/>' +
  '<circle cx="11.2" cy="11.2" r="2" fill="#c86841"/>' +
  '<circle cx="20.8" cy="11.2" r="2" fill="#e59a3e"/>' +
  '<circle cx="16" cy="16" r="2.1" fill="#c86841"/>' +
  '<circle cx="11.2" cy="20.8" r="2" fill="#6b9652"/>' +
  '<circle cx="20.8" cy="20.8" r="2" fill="#c86841"/>' +
  '</svg>';

const RANDOM_FOOD_PANEL_SVG =
  '<svg viewBox="0 0 84 54" fill="none" aria-hidden="true">' +
  '<ellipse cx="42" cy="46.5" rx="22" ry="4.2" fill="rgba(120,76,40,0.14)"/>' +
  '<g transform="rotate(-7 42 26)">' +
  '<rect x="23" y="8" width="38" height="36" rx="10" fill="#fff5e2" stroke="#c86841" stroke-width="2.4"/>' +
  '<circle cx="33.5" cy="18" r="3" fill="#c86841"/>' +
  '<circle cx="50.5" cy="18" r="3" fill="#e59a3e"/>' +
  '<circle cx="42" cy="26" r="3.2" fill="#d9534f"/>' +
  '<circle cx="33.5" cy="34" r="3" fill="#6b9652"/>' +
  '<circle cx="50.5" cy="34" r="3" fill="#c86841"/>' +
  '</g>' +
  '<path d="M67 13l1.6 3.2 3.4 1.6-3.4 1.6L67 22.6l-1.6-3.2-3.4-1.6 3.4-1.6z" fill="#e59a3e"/>' +
  '<circle cx="16" cy="18" r="2.3" fill="#e67e66"/>' +
  '</svg>';

export function foodChoiceLabel(food: FeedFoodChoice): string {
  return food === 'random' ? '随机零食' : FOOD_META[food].label;
}

function renderSelectedFood(food: FeedFoodChoice): void {
  selectedFood = food;
  const label = foodChoiceLabel(food);
  feedArt.innerHTML = food === 'random' ? RANDOM_FOOD_PANEL_SVG : renderFoodSvg(food, 'panel');
  feedTitle.textContent = `喂食 · ${label}`;
  feedBtnLabel.textContent = '喂食';
  feedSweetPotatoButton.title =
    food === 'random' ? '随机喂给小猪一种食物' : `喂给小猪${label}`;
  for (const [id, chip] of foodChips) {
    chip.setAttribute('aria-checked', String(id === food));
  }
}

function selectFood(food: FeedFoodChoice, persist = true): void {
  renderSelectedFood(food);
  if (!persist) return;
  invoke({ type: 'set-feed-food', food });
}

function initFoodPicker(): void {
  for (const food of FEED_FOOD_CHOICES) {
    const label = foodChoiceLabel(food);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'food-chip';
    chip.setAttribute('role', 'radio');
    chip.setAttribute('aria-label', label);
    chip.setAttribute('aria-checked', String(food === selectedFood));
    chip.title = food === 'random' ? '随机零食（每次投喂随机抽一种）' : label;
    chip.dataset.food = food;
    chip.innerHTML = food === 'random' ? RANDOM_FOOD_CHIP_SVG : renderFoodSvg(food, 'chip');
    chip.addEventListener('click', () => selectFood(food));
    foodPicker.appendChild(chip);
    foodChips.set(food, chip);
  }
  renderSelectedFood(selectedFood);
}

function feedSelectedFood(): void {
  if (state.busy || !state.settings) return;
  invoke({ type: 'feed', food: selectedFood });
}

/* ---------- T-0048/50: progression + custom title subpage ---------- */

function inspectTitleTier(index: number): void {
  const tier = TITLE_TIERS[index];
  if (!tier) return;
  titleTierEls.forEach((refs, i) => {
    refs.el.classList.toggle('is-inspected', i === index);
  });
  const levelText =
    tier.maxLevel === null ? `Lv.${tier.minLevel}+` : `Lv.${tier.minLevel}–${tier.maxLevel}`;
  const info = state.settings ? progressionFor(state.settings.petXp, state.settings.customTitle) : null;
  const suffix =
    info && index === info.tierIndex
      ? ` · 当前（${info.isCustom ? `自定义「${info.title}」，默认称号「${tier.title}」` : '默认称号'}）`
      : ` · 达到 Lv.${tier.minLevel} 自动获得`;
  titleLadderDetail.textContent = `${levelText} · ${tier.title}${suffix}`;
}

function initTitleLadder(): void {
  titleLadder.replaceChildren();
  titleTierEls.length = 0;
  TITLE_TIERS.forEach((tier, index) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'title-tier';
    item.dataset.tier = String(index);
    item.setAttribute('role', 'listitem');
    item.title = '点击查看该称号的等级区间';
    const left = document.createElement('span');
    left.className = 'title-tier-left';
    const dot = document.createElement('span');
    dot.className = 'title-tier-dot';
    dot.setAttribute('aria-hidden', 'true');
    const range = document.createElement('span');
    range.className = 'title-tier-range';
    range.textContent =
      tier.maxLevel === null ? `Lv.${tier.minLevel}+` : `Lv.${tier.minLevel}–${tier.maxLevel}`;
    left.append(dot, range);
    const name = document.createElement('span');
    name.className = 'title-tier-name';
    name.textContent = tier.title;
    item.append(left, name);
    item.addEventListener('click', () => inspectTitleTier(index));
    titleLadder.appendChild(item);
    titleTierEls.push({ el: item, rangeEl: range, nameEl: name });
  });
}

function openTitleLadderModal(): void {
  if (state.settings) syncTitlePanel(state.settings);
  titleTierEls.forEach((refs) => refs.el.classList.remove('is-inspected'));
  titleLadderDetail.textContent = '点击称号查看对应等级';
  titleLadderModal.hidden = false;
  titleLadderClose.focus();
}

export function closeTitleLadderModal(): void {
  titleLadderModal.hidden = true;
}

export function handleTitleLadderEscape(): boolean {
  if (titleLadderModal.hidden) return false;
  closeTitleLadderModal();
  return true;
}

function setTitleFeedback(text: string, kind: 'hint' | 'error' | 'ok' = 'hint'): void {
  titleFeedback.textContent = text;
  titleFeedback.dataset.kind = kind;
}

function updateTitleDraftUi(): void {
  const trimmed = titleInput.value.trim();
  const chars = Array.from(trimmed).length;
  titleCounter.textContent = `${chars} / ${TITLE_MAX_LENGTH}`;
  titleCounter.classList.toggle('is-over', chars > TITLE_MAX_LENGTH);
  titleResetButton.disabled = !state.settings || state.settings.customTitle === '';
  titleSaveButton.disabled =
    !state.settings || trimmed === '' || trimmed === state.settings.customTitle;
}

function syncTitlePanel(next: SettingsPanelModel): void {
  const info = progressionFor(next.petXp, next.customTitle);
  const percent = Math.round(info.progress * 100);
  titleHero.dataset.tier = String(info.tierIndex);
  titleLevelBadge.textContent = `Lv.${info.level}`;
  titleCurrentName.textContent = info.title;
  titleCurrentName.classList.toggle('is-custom', info.isCustom);
  const nextTierHint = info.nextTier
    ? `下一称号「${info.nextTier.title}」Lv.${info.nextTier.level}`
    : '已达最高称号';
  titleCurrentMeta.textContent = info.isCustom
    ? `自定义称号 · 默认「${info.defaultTitle}」 · ${nextTierHint}`
    : `默认称号 · ${nextTierHint}`;
  titleXpBadge.textContent = `成长值 ${info.xp}`;
  titleProgressFill.style.width = `${percent}%`;
  titleProgress.setAttribute('aria-valuemax', String(info.levelSpan));
  titleProgress.setAttribute('aria-valuenow', String(info.xpIntoLevel));
  titleProgress.setAttribute(
    'aria-valuetext',
    `Lv.${info.level} ${info.xpIntoLevel}/${info.levelSpan} 成长值`,
  );
  titleProgressText.textContent = `${info.xpIntoLevel} / ${info.levelSpan} 成长值`;
  titleNextText.textContent = `距 Lv.${info.nextLevel} 还差 ${info.xpToNext}`;
  titleTodayText.textContent = `今日成长值 ${next.xpToday} / ${next.xpDailyCap}`;
  titleTierEls.forEach((refs, index) => {
    const current = index === info.tierIndex;
    refs.el.classList.toggle('is-current', current);
    if (current) refs.el.setAttribute('aria-current', 'true');
    else refs.el.removeAttribute('aria-current');
  });

  if (!titleDraftDirty && !titleSavePending) {
    if (titleInput.value !== next.customTitle) titleInput.value = next.customTitle;
  }
  if (pendingTitleNote) {
    if (pendingTitleNote.kind === 'saved' && next.customTitle === pendingTitleNote.value) {
      pendingTitleNote = null;
      titleDraftDirty = false;
      titleInput.value = next.customTitle;
      setTitleFeedback('已保存，悬停小猪时就会显示新称号', 'ok');
    } else if (pendingTitleNote.kind === 'reset' && next.customTitle === '') {
      pendingTitleNote = null;
      titleDraftDirty = false;
      titleInput.value = '';
      setTitleFeedback('已恢复默认称号', 'ok');
    }
  }
  updateTitleDraftUi();
  syncLevelModPanel(next);
}

function updateLevelModPreview(xp: number): void {
  if (!levelModRefs) return;
  const clamped = clampLevelModifierXp(xp);
  levelModPendingXp = clamped;
  const info = progressionFor(clamped);
  levelModRefs.preview.textContent = `预览：Lv.${info.level} · ${info.defaultTitle} · XP ${info.xp}`;
  levelModRefs.applyBtn.disabled = !state.settings || clamped === state.settings.petXp;
}

function ensureLevelModBuilt(initialXp: number): void {
  if (levelModRefs) return;
  levelModHost.replaceChildren();

  const head = document.createElement('div');
  head.className = 'level-mod-head';
  const heading = document.createElement('strong');
  heading.textContent = '等级调节';
  const preview = document.createElement('span');
  preview.className = 'level-mod-preview';
  head.append(heading, preview);

  const row = document.createElement('div');
  row.className = 'level-mod-row';

  const levelField = document.createElement('label');
  levelField.className = 'level-mod-field';
  const levelSpan = document.createElement('span');
  levelSpan.textContent = '等级';
  const levelInput = document.createElement('input');
  levelInput.type = 'number';
  levelInput.className = 'level-mod-input';
  levelInput.min = String(LEVEL_MOD_MIN_LEVEL);
  levelInput.max = String(LEVEL_MOD_MAX_LEVEL);
  levelInput.step = '1';
  levelInput.id = 'levelModLevelInput';
  levelInput.setAttribute('aria-label', '目标等级');
  levelField.append(levelSpan, levelInput);

  const xpField = document.createElement('label');
  xpField.className = 'level-mod-field';
  const xpSpan = document.createElement('span');
  xpSpan.textContent = '成长值';
  const xpInput = document.createElement('input');
  xpInput.type = 'number';
  xpInput.className = 'level-mod-input';
  xpInput.min = '0';
  xpInput.max = String(LEVEL_MOD_MAX_XP);
  xpInput.step = '1';
  xpInput.id = 'levelModXpInput';
  xpInput.setAttribute('aria-label', '目标成长值');
  xpField.append(xpSpan, xpInput);

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.id = 'levelModApplyBtn';
  applyBtn.className = 'level-mod-apply';
  applyBtn.textContent = '应用修改';

  row.append(levelField, xpField, applyBtn);

  const feedback = document.createElement('div');
  feedback.className = 'level-mod-feedback';
  feedback.id = 'levelModFeedback';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  feedback.textContent = '输入等级（1–999）或成长值（0–999999），点击「应用修改」后生效';

  levelInput.addEventListener('input', () => {
    const raw = Number(levelInput.value);
    if (!Number.isFinite(raw)) return;
    levelModDirty = true;
    const xp = xpForModifierLevel(raw);
    xpInput.value = String(xp);
    feedback.dataset.kind = '';
    feedback.textContent = '点击「应用修改」后写入当前存档';
    updateLevelModPreview(xp);
  });

  xpInput.addEventListener('input', () => {
    const raw = Number(xpInput.value);
    if (!Number.isFinite(raw)) return;
    levelModDirty = true;
    const clampedXp = clampLevelModifierXp(raw);
    const info = progressionFor(clampedXp);
    levelInput.value = String(info.level);
    feedback.dataset.kind = '';
    feedback.textContent = '点击「应用修改」后写入当前存档';
    updateLevelModPreview(clampedXp);
  });

  applyBtn.addEventListener('click', () => {
    if (state.busy || !state.settings || !state.settings.levelModifierUnlocked) return;
    const targetXp = clampLevelModifierXp(levelModPendingXp);
    invoke({ type: 'set-level-xp', xp: targetXp }, (next) => {
      if (!next || next.view !== 'settings') return;
      levelModDirty = false;
      const info = progressionFor(next.petXp);
      levelInput.value = String(info.level);
      xpInput.value = String(info.xp);
      updateLevelModPreview(info.xp);
      feedback.dataset.kind = 'ok';
      feedback.textContent = `已应用：Lv.${info.level} · ${info.defaultTitle}（XP ${info.xp}）`;
    });
  });

  levelModHost.append(head, row, feedback);
  levelModRefs = { levelInput, xpInput, preview, applyBtn, feedback };
  const initInfo = progressionFor(initialXp);
  levelInput.value = String(initInfo.level);
  xpInput.value = String(initInfo.xp);
  updateLevelModPreview(initInfo.xp);
}

function syncLevelModPanel(next: SettingsPanelModel): void {
  if (!next.levelModifierUnlocked) {
    levelModHost.hidden = true;
    if (levelModRefs) {
      levelModHost.replaceChildren();
      levelModRefs = null;
      levelModDirty = false;
    }
    return;
  }
  ensureLevelModBuilt(next.petXp);
  levelModHost.hidden = false;
  if (!levelModDirty && levelModRefs) {
    const info = progressionFor(next.petXp);
    if (document.activeElement !== levelModRefs.levelInput) {
      levelModRefs.levelInput.value = String(info.level);
    }
    if (document.activeElement !== levelModRefs.xpInput) {
      levelModRefs.xpInput.value = String(info.xp);
    }
    updateLevelModPreview(info.xp);
  }
}

function saveCustomTitle(): void {
  if (state.busy || !state.settings) return;
  const result = validateCustomTitle(titleInput.value);
  if (!result.ok) {
    setTitleFeedback(TITLE_ERROR_TEXT[result.reason], 'error');
    updateTitleDraftUi();
    return;
  }
  if (result.value === state.settings.customTitle) {
    setTitleFeedback(state.settings.customTitle ? '当前已在用这个称号' : '当前使用默认称号', 'hint');
    return;
  }
  titleSavePending = true;
  titleDraftDirty = false;
  pendingTitleNote = { kind: 'saved', value: result.value };
  invoke({ type: 'set-custom-title', title: result.value }, (next) => {
    titleSavePending = false;
    if (!next || next.view !== 'settings' || next.customTitle !== result.value) {
      pendingTitleNote = null;
      titleDraftDirty = false;
      setTitleFeedback('保存失败，已保留原称号', 'error');
    }
  });
}

function restoreDefaultTitle(): void {
  if (state.busy || !state.settings) return;
  if (state.settings.customTitle === '') {
    setTitleFeedback('当前已是默认称号', 'hint');
    return;
  }
  titleDraftDirty = false;
  pendingTitleNote = { kind: 'reset' };
  invoke({ type: 'set-custom-title', title: '' }, (next) => {
    if (!next || next.view !== 'settings' || next.customTitle !== '') {
      pendingTitleNote = null;
      setTitleFeedback('恢复默认失败', 'error');
    }
  });
}

function onTitleInput(): void {
  titleDraftDirty = titleInput.value !== (state.settings?.customTitle ?? '');
  pendingTitleNote = null;
  setTitleFeedback('保存后，悬停小猪和面板都会显示新称号', 'hint');
  updateTitleDraftUi();
}

function setInteractPane(pane: InteractPane): void {
  if (pane !== 'title') closeTitleLadderModal();
  interactPane = pane;
  for (const key of INTERACT_PANES) {
    interactPaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    interactPanes[key].hidden = key !== pane;
  }
  if (pane === 'burst' && state.settings) {
    const mode = isLongPressMode(state.settings.longPressMode)
      ? state.settings.longPressMode
      : LONG_PRESS_MODE_DEFAULT;
    renderLongPressTuning(mode, state.settings.longPressTuning, state.settings.meepoGopherEnabled);
  }
}

export function resyncInteractPane(): void {
  setInteractPane(interactPane);
}

export function syncInteract(next: SettingsPanelModel): void {
  setSegmented(heartStyleButtons, next.heartStyle);
  heartCountValue.textContent = `${next.heartCount} 颗`;
  heartCountMinus.disabled = next.heartCount <= HEART_COUNT_MIN;
  heartCountPlus.disabled = next.heartCount >= HEART_COUNT_MAX;
  ensureRandomIdleChips(next);
  setSwitch(randomIdleEnabledButton, next.randomIdleEnabled);
  const idleActionCount = next.randomIdleActions.length;
  const idleActionLabels = next.randomIdleActions.map(
    (action) => randomIdleActionChips.get(action)?.label ?? action,
  );
  const idleStatusText = !next.randomIdleEnabled
    ? '已关闭 · 空闲时不会自动触发'
    : idleActionCount === 0
      ? '动作池为空 · 不会触发'
      : `空闲时每 ${next.randomIdleMinSec}–${next.randomIdleMaxSec} 秒随机触发 · 已选 ${idleActionCount} 项`;
  randomIdleStatus.textContent = idleStatusText;
  randomIdleStatus.title = idleStatusText;
  for (const [action, refs] of randomIdleActionChips) {
    const selected = next.randomIdleActions.includes(action);
    refs.chip.setAttribute('aria-pressed', String(selected));
    refs.chip.disabled = selected && idleActionCount <= 1;
    const title =
      selected && idleActionCount <= 1
        ? `${refs.label}：至少保留一个动作`
        : selected
          ? `${refs.label}：已加入随机动作池`
          : `${refs.label}：点击加入随机动作池`;
    refs.chip.title = title;
    refs.chip.setAttribute('aria-label', refs.hint ? `${title}。${refs.hint}` : title);
  }
  randomIdleMinValue.textContent = `${next.randomIdleMinSec} 秒`;
  randomIdleMaxValue.textContent = `${next.randomIdleMaxSec} 秒`;
  randomIdleMinMinus.disabled = next.randomIdleMinSec <= RANDOM_IDLE_SEC_MIN;
  randomIdleMinPlus.disabled = next.randomIdleMinSec >= next.randomIdleMaxSec;
  randomIdleMaxMinus.disabled = next.randomIdleMaxSec <= next.randomIdleMinSec;
  randomIdleMaxPlus.disabled = next.randomIdleMaxSec >= RANDOM_IDLE_SEC_MAX;
  const idleSummary =
    idleActionCount > 0
      ? `当前动作池：${idleActionLabels.join('、')}`
      : '当前动作池：空（勾选动作后才会触发）';
  randomIdleSummary.textContent = idleSummary;
  randomIdleSummary.title = idleSummary;
  setSwitch(lockScreenButton, next.lockScreen);
  lockCountValue.textContent = `${next.lockScreenCount} 只`;
  lockCountMinus.disabled = next.lockScreenCount <= LOCK_SCREEN_COUNT_MIN;
  lockCountPlus.disabled = next.lockScreenCount >= LOCK_SCREEN_COUNT_MAX;
  if (selectedFood !== next.feedFood) renderSelectedFood(next.feedFood);
  const longPressMode = isLongPressMode(next.longPressMode)
    ? next.longPressMode
    : LONG_PRESS_MODE_DEFAULT;
  setSegmented(longPressModeButtons, longPressMode);
  const burstSelected = longPressMode === 'burst';
  const randomSelected = longPressMode === 'random';
  interactBurstModes.hidden = !burstSelected;
  interactBurstOptions.hidden = !burstSelected;
  longPressPoolCard.hidden = !randomSelected;
  const pool = normalizeLongPressPool(next.longPressPool);
  const poolCount = pool.length;
  const poolTotal = LONG_PRESS_POOL_DEFAULT.length;
  longPressPoolCount.textContent = `${poolCount}/${poolTotal}`;
  longPressPoolAll.disabled = poolCount >= poolTotal;
  for (const [mode, refs] of longPressPoolChips) {
    const selected = pool.includes(mode);
    refs.chip.setAttribute('aria-pressed', String(selected));
    refs.chip.disabled = selected && poolCount <= 1;
    refs.chip.title =
      selected && poolCount <= 1
        ? `${refs.label}：至少保留一个招式`
        : selected
          ? `${refs.label}：已加入随机招式池`
          : `${refs.label}：点击加入随机招式池`;
  }
  renderLongPressTuning(longPressMode, next.longPressTuning, next.meepoGopherEnabled);
  setSegmented(burstModeButtons, next.chargeBurstMode);
  for (const [food, chip] of burstFoodChips) {
    const selected = next.chargeBurstFoods.includes(food);
    chip.setAttribute('aria-pressed', String(selected));
    chip.setAttribute('aria-label', `${FOOD_META[food].label}：${selected ? '混入爆猪' : '未混入'}`);
    chip.title = `${FOOD_META[food].label}：${selected ? '混入爆猪' : '未混入'}`;
  }
  burstFoodValue.textContent = `${next.chargeBurstFoodRatio}%`;
  burstFoodMinus.disabled = next.chargeBurstFoodRatio <= CHARGE_BURST_FOOD_RATIO_MIN;
  burstFoodPlus.disabled = next.chargeBurstFoodRatio >= CHARGE_BURST_FOOD_RATIO_MAX;
  setSegmented(burstEdgeButtons, next.chargeBurstEdgeMode);
  syncTitlePanel(next);
  syncInteractExpression(next);
}

export function initInteract(): void {
  for (const [style, button] of heartStyleButtons) {
    button.addEventListener('click', () => changeHeartStyle(style));
  }
  bindStepper(heartCountMinus, heartCountPlus, changeHeartCount);
  for (const [mode, button] of longPressModeButtons) {
    button.addEventListener('click', () => chooseLongPressMode(mode));
  }
  for (const [mode, button] of burstModeButtons) {
    button.addEventListener('click', () => chooseChargeBurst(mode));
  }
  for (const [mode, button] of burstEdgeButtons) {
    button.addEventListener('click', () => chooseChargeBurstEdgeMode(mode));
  }
  bindStepper(burstFoodMinus, burstFoodPlus, (delta) =>
    changeChargeBurstFoodRatio(delta * CHARGE_BURST_FOOD_RATIO_STEP),
  );
  randomIdleEnabledButton.addEventListener('click', toggleRandomIdle);
  bindStepper(randomIdleMinMinus, randomIdleMinPlus, (delta) =>
    changeRandomIdleInterval('min', delta),
  );
  bindStepper(randomIdleMaxMinus, randomIdleMaxPlus, (delta) =>
    changeRandomIdleInterval('max', delta),
  );
  lockScreenButton.addEventListener('click', toggleLockScreen);
  openDuelButton.addEventListener('click', () => openDuel('basic', false));
  openDuelTutorialButton.addEventListener('click', () => openDuel('basic', true));
  bindStepper(lockCountMinus, lockCountPlus, changeLockScreenCount);
  initFoodPicker();
  initBurstFoodPicker();
  initLongPressPoolPicker();
  initTitleLadder();
  titleLadderOpen.addEventListener('click', openTitleLadderModal);
  titleHero.addEventListener('click', openTitleLadderModal);
  titleHero.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openTitleLadderModal();
  });
  titleLadderClose.addEventListener('click', closeTitleLadderModal);
  titleLadderBackdrop.addEventListener('click', closeTitleLadderModal);
  titleInput.addEventListener('input', onTitleInput);
  titleInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    saveCustomTitle();
  });
  titleSaveButton.addEventListener('click', saveCustomTitle);
  titleResetButton.addEventListener('click', restoreDefaultTitle);
  feedSweetPotatoButton.addEventListener('click', feedSelectedFood);
  initInteractExpression();
  for (const pane of INTERACT_PANES) {
    interactPaneButtons[pane]?.addEventListener('click', () => setInteractPane(pane));
  }
}
