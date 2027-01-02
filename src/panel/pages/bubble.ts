import type { SettingsPanelModel } from '../../shared/types';
import {
  BUBBLE_CHANCE_DEFAULT,
  BUBBLE_CHANCE_MAX,
  BUBBLE_CHANCE_MIN,
  BUBBLE_CHANCE_STEP,
  BUBBLE_LINES_MAX,
  BUBBLE_LINE_MAX_LENGTH,
  bubbleLineLength,
  BUBBLE_MOUNTS,
  BUILTIN_BUBBLE_LINE_COUNT,
  CUSTOM_BUBBLE_TRIGGERS,
  normalizeBubbleChance,
  validateBubbleLine,
  type BubbleMountId,
  type CustomBubbleLine,
} from '../../shared/bubble';
import {
  bindSliderDebounced,
  el,
  setRangeFill,
  setPressed,
  setSwitch,
} from '../core/dom';
import { state } from '../core/model';
import { invoke, invokeNow } from '../core/invoke';
import { setBubbleFeedback } from './bubble-feedback';
import {
  closeBubbleMountMenu,
  finishBubbleLineEdit,
  handleBubbleLinesEscape,
  initBubbleLines,
  invalidateCustomBubbleLines,
  renderCustomBubbleLines,
} from './bubble-lines';
import {
  invalidateBuiltinBubbleDictionary,
  syncBuiltinBubbleDictionary,
} from './bubble-builtin';
import { buildVoiceClips, initBubbleVoice, syncBubbleVoice } from './bubble-voice';

type BubblePane = 'text' | 'voice';

const bubblePaneButtons: Partial<Record<BubblePane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.subnav-btn[data-bubble-pane]').forEach((button) => {
  const pane = button.dataset.bubblePane;
  if (pane === 'text' || pane === 'voice') bubblePaneButtons[pane] = button;
});
const bubblePanes: Record<BubblePane, HTMLElement> = {
  text: el<HTMLElement>('bubbleTextPane'),
  voice: el<HTMLElement>('bubbleVoicePane'),
};
const bubbleEnabledButton = el<HTMLButtonElement>('bubbleEnabled');
const bubbleEnabledDesc = el<HTMLSpanElement>('bubbleEnabledDesc');
const bubbleChanceRow = el<HTMLDivElement>('bubbleChanceRow');
const bubbleChanceSlider = el<HTMLInputElement>('bubbleChance');
const bubbleChanceValue = el<HTMLSpanElement>('bubbleChanceValue');
const bubbleMountSelect = el<HTMLSelectElement>('bubbleMountSelect');
const bubbleInput = el<HTMLInputElement>('bubbleInput');
const bubbleInputCounter = el<HTMLSpanElement>('bubbleInputCounter');
const bubbleAddButton = el<HTMLButtonElement>('bubbleAdd');
const bubblePreviewButton = el<HTMLButtonElement>('bubblePreview');
const bubbleLinesEl = el<HTMLDivElement>('bubbleLines');
const bubbleLinesCount = el<HTMLSpanElement>('bubbleLinesCount');
const bubbleMixCheckbox = el<HTMLInputElement>('bubbleMixBuiltin');
const bubbleBuiltinToggle = el<HTMLButtonElement>('bubbleBuiltinToggle');

let bubblePane: BubblePane = 'text';
let bubbleBuiltinView = false;

function bubbleChanceFill(chance: number): number {
  return ((chance - BUBBLE_CHANCE_MIN) / (BUBBLE_CHANCE_MAX - BUBBLE_CHANCE_MIN)) * 100;
}

function bubbleChanceDesc(enabled: boolean, chance: number): string {
  if (!enabled) return '已关闭（仍可预览）';
  return chance >= 100 ? '每次互动显示' : `互动约 ${chance}% 触发`;
}

const bubbleChanceControl = bindSliderDebounced(bubbleChanceSlider, {
  delay: 60,
  toPending: (value) => {
    const stepped = Math.round(value / BUBBLE_CHANCE_STEP) * BUBBLE_CHANCE_STEP;
    const next = Math.min(BUBBLE_CHANCE_MAX, Math.max(BUBBLE_CHANCE_MIN, stepped));
    bubbleChanceValue.textContent = `${next}%`;
    bubbleEnabledDesc.textContent = bubbleChanceDesc(state.settings?.bubbleEnabled ?? true, next);
    setRangeFill(bubbleChanceSlider, bubbleChanceFill(next));
    return next;
  },
  normalizeFlush: (value) => {
    const next = normalizeBubbleChance(value);
    if (next !== null) {
      bubbleEnabledDesc.textContent = bubbleChanceDesc(state.settings?.bubbleEnabled ?? true, next);
    }
    return next;
  },
  commit: (chance) => invokeNow({ type: 'set-bubble-chance', chance }),
});

function setBubblePane(pane: BubblePane): void {
  bubblePane = pane;
  if (pane !== 'text') closeBubbleMountMenu();
  for (const key of ['text', 'voice'] as const) {
    bubblePaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    bubblePanes[key].hidden = key !== pane;
  }
}

function isCustomBubbleMount(value: string): value is BubbleMountId {
  return CUSTOM_BUBBLE_TRIGGERS.includes(value as BubbleMountId);
}

function selectedBubbleMount(): BubbleMountId | undefined {
  const value = bubbleMountSelect.value;
  return isCustomBubbleMount(value) ? value : undefined;
}

function buildBubbleMountSelect(): void {
  const groups: Array<[string, BubbleMountId[]]> = [
    ['场景', CUSTOM_BUBBLE_TRIGGERS.filter((id) => !BUBBLE_MOUNTS[id].alwaysShow)],
    ['里程碑', CUSTOM_BUBBLE_TRIGGERS.filter((id) => BUBBLE_MOUNTS[id].alwaysShow)],
  ];
  const frag = document.createDocumentFragment();
  const all = document.createElement('option');
  all.value = '';
  all.textContent = '全部场景';
  frag.appendChild(all);
  for (const [label, ids] of groups) {
    if (ids.length === 0) continue;
    const optgroup = document.createElement('optgroup');
    optgroup.label = label;
    for (const id of ids) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = BUBBLE_MOUNTS[id].label;
      optgroup.appendChild(option);
    }
    frag.appendChild(optgroup);
  }
  bubbleMountSelect.replaceChildren(frag);
}

function previewBubbleLine(text?: string): void {
  const mount = selectedBubbleMount();
  if (text) invokeNow({ type: 'preview-bubble', text });
  else if (mount) invokeNow({ type: 'preview-bubble', mount });
  else invokeNow({ type: 'preview-bubble' });
}

function updateBubbleAddState(): void {
  const text = bubbleInput.value.trim();
  const chars = bubbleLineLength(text);
  bubbleInputCounter.textContent = `${chars} / ${BUBBLE_LINE_MAX_LENGTH}`;
  bubbleInputCounter.classList.toggle('is-over', chars > BUBBLE_LINE_MAX_LENGTH);
  const lines = state.settings?.bubbleCustomLines.length ?? 0;
  bubbleAddButton.disabled =
    state.busy ||
    !state.settings ||
    text === '' ||
    chars > BUBBLE_LINE_MAX_LENGTH ||
    lines >= BUBBLE_LINES_MAX;
}

function addBubbleLine(): void {
  if (state.busy || !state.settings) return;
  const result = validateBubbleLine(bubbleInput.value);
  if (!result.ok) {
    setBubbleFeedback(
      result.reason === 'empty'
        ? '请输入台词'
        : result.reason === 'too-long'
          ? `最多 ${BUBBLE_LINE_MAX_LENGTH} 个字`
          : result.reason === 'control'
            ? '包含不可用字符'
            : '台词无效',
      'error',
    );
    return;
  }
  if (state.settings.bubbleCustomLines.some((line) => line.text === result.value)) {
    setBubbleFeedback('这条台词已经有了', 'error');
    return;
  }
  if (state.settings.bubbleCustomLines.length >= BUBBLE_LINES_MAX) {
    setBubbleFeedback(`最多添加 ${BUBBLE_LINES_MAX} 条台词`, 'error');
    return;
  }
  const mount = selectedBubbleMount();
  const newLine: CustomBubbleLine = mount
    ? { text: result.value, mounts: [mount] }
    : { text: result.value };
  const nextLines = [...state.settings.bubbleCustomLines, newLine];
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    bubbleInput.value = '';
    bubbleInputCounter.textContent = `0 / ${BUBBLE_LINE_MAX_LENGTH}`;
    bubbleInputCounter.classList.remove('is-over');
    setBubbleFeedback(
      mount ? `已添加到「${BUBBLE_MOUNTS[mount].label}」` : `已添加「${result.value}」`,
      'ok',
    );
    updateBubbleAddState();
  });
}

function toggleBubbleBuiltinView(): void {
  bubbleBuiltinView = !bubbleBuiltinView;
  if (bubbleBuiltinView) {
    closeBubbleMountMenu();
    finishBubbleLineEdit();
    invalidateBuiltinBubbleDictionary();
  } else {
    invalidateCustomBubbleLines();
  }
  if (state.settings) syncBubble(state.settings);
}

export function syncBubble(next: SettingsPanelModel): void {
  setSwitch(bubbleEnabledButton, next.bubbleEnabled);
  bubbleEnabledButton.title = next.bubbleEnabled ? '互动时显示气泡文字' : '已关闭气泡文字';
  const chance = normalizeBubbleChance(next.bubbleChance) ?? BUBBLE_CHANCE_DEFAULT;
  bubbleEnabledDesc.textContent = bubbleChanceDesc(next.bubbleEnabled, chance);
  bubbleEnabledDesc.title = '升级 / 睡觉 / 太阳等里程碑始终显示';
  bubbleChanceRow.dataset.disabled = String(!next.bubbleEnabled);
  bubbleChanceSlider.disabled = !next.bubbleEnabled;
  if (!bubbleChanceControl.isDragging() && !bubbleChanceControl.isPending()) {
    bubbleChanceSlider.value = String(chance);
    bubbleChanceValue.textContent = `${chance}%`;
    setRangeFill(bubbleChanceSlider, bubbleChanceFill(chance));
  }

  syncBubbleVoice(next);

  bubbleLinesCount.textContent = `${next.bubbleCustomLines.length}/${BUBBLE_LINES_MAX}`;
  bubbleMixCheckbox.checked = next.bubbleMixBuiltin;
  bubbleMixCheckbox.disabled = bubbleBuiltinView;
  bubbleBuiltinToggle.textContent = bubbleBuiltinView
    ? '返回我的台词 ▸'
    : `查看内置台词 (${BUILTIN_BUBBLE_LINE_COUNT}) ▸`;
  setPressed(bubbleBuiltinToggle, bubbleBuiltinView);
  bubbleLinesEl.setAttribute('aria-label', bubbleBuiltinView ? '内置台词词典' : '自定义台词');
  if (bubbleBuiltinView) {
    syncBuiltinBubbleDictionary(next);
  } else {
    renderCustomBubbleLines(next);
  }
  updateBubbleAddState();
}

export function prepareBubbleContent(): void {
  buildBubbleMountSelect();
  buildVoiceClips();
}

export function resyncBubblePane(): void {
  setBubblePane(bubblePane);
}

export function handleBubbleEscape(): boolean {
  return handleBubbleLinesEscape();
}

export function initBubble(): void {
  bubbleEnabledButton.addEventListener('click', () => {
    if (!state.settings || state.busy) return;
    invoke({ type: 'set-bubble-enabled', enabled: !state.settings.bubbleEnabled });
  });
  bubbleMixCheckbox.addEventListener('change', () => {
    if (!state.settings || state.busy) {
      bubbleMixCheckbox.checked = state.settings?.bubbleMixBuiltin ?? true;
      return;
    }
    invoke({ type: 'set-bubble-mix-builtin', enabled: bubbleMixCheckbox.checked }, (next) => {
      if (!next) bubbleMixCheckbox.checked = state.settings?.bubbleMixBuiltin ?? true;
    });
  });
  bubbleBuiltinToggle.addEventListener('click', toggleBubbleBuiltinView);
  bubbleInput.addEventListener('input', () => {
    updateBubbleAddState();
    const count = state.settings?.bubbleCustomLines.length ?? 0;
    setBubbleFeedback(
      count >= BUBBLE_LINES_MAX ? `已满 ${BUBBLE_LINES_MAX} 条` : `已添加 ${count}/${BUBBLE_LINES_MAX} 条`,
      '',
    );
  });
  bubbleInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    addBubbleLine();
  });
  bubbleAddButton.addEventListener('click', addBubbleLine);
  bubblePreviewButton.addEventListener('click', () => previewBubbleLine());
  for (const pane of ['text', 'voice'] as const) {
    bubblePaneButtons[pane]?.addEventListener('click', () => setBubblePane(pane));
  }
  initBubbleLines();
  initBubbleVoice();
}
