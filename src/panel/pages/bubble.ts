import type { PanelModel } from '../../shared/types';
import {
  AUDITION_ITEMS,
  BUBBLE_CHANCE_DEFAULT,
  BUBBLE_CHANCE_MAX,
  BUBBLE_CHANCE_MIN,
  BUBBLE_CHANCE_STEP,
  BUBBLE_LINES_MAX,
  BUBBLE_LINE_MAX_LENGTH,
  bubbleLineLength,
  BUBBLE_MOUNTS,
  BUBBLE_MOUNT_IDS,
  BUILTIN_BUBBLE_LINE_COUNT,
  CUSTOM_BUBBLE_TRIGGERS,
  VOICE_VOLUME_MAX,
  VOICE_VOLUME_MIN,
  builtinBubbleLineKey,
  normalizeBubbleChance,
  normalizeVoiceVolume,
  validateBubbleLine,
  type AuditionItem,
  type BubbleMountId,
  type BubbleMountSpec,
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
const bubbleCancelButton = el<HTMLButtonElement>('bubbleCancel');
const bubblePreviewButton = el<HTMLButtonElement>('bubblePreview');
const bubbleFeedback = el<HTMLDivElement>('bubbleFeedback');
const bubbleLinesEl = el<HTMLDivElement>('bubbleLines');
const bubbleLinesCard = bubbleLinesEl.closest('.bubble-lines-card') as HTMLDivElement;
const bubbleLinesCount = el<HTMLSpanElement>('bubbleLinesCount');
const bubbleMixCheckbox = el<HTMLInputElement>('bubbleMixBuiltin');
const bubbleBuiltinToggle = el<HTMLButtonElement>('bubbleBuiltinToggle');
const voiceEnabledButton = el<HTMLButtonElement>('voiceEnabled');
const sfxEnabledButton = el<HTMLButtonElement>('sfxEnabled');
const voiceVolumeRow = el<HTMLDivElement>('voiceVolumeRow');
const voiceMuteButton = el<HTMLButtonElement>('voiceMute');
const voiceVolumeSlider = el<HTMLInputElement>('voiceVolume');
const voiceVolumeValue = el<HTMLSpanElement>('voiceVolumeValue');
const voiceClipsEl = el<HTMLDivElement>('voiceClips');

let bubblePane: BubblePane = 'text';
let bubbleBuiltinView = false;
let bubbleLinesSignature = '';
let bubbleMountMenuIndex: number | null = null;
let editingBubbleLineIndex: number | null = null;
let editingBubbleLine: CustomBubbleLine | null = null;
let editingBubbleMountInitial = '';
let voicePreviewTimer: number | null = null;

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
    bubbleEnabledDesc.textContent = bubbleChanceDesc(state.model?.bubbleEnabled ?? true, next);
    setRangeFill(bubbleChanceSlider, bubbleChanceFill(next));
    return next;
  },
  normalizeFlush: (value) => {
    const next = normalizeBubbleChance(value);
    if (next !== null) {
      bubbleEnabledDesc.textContent = bubbleChanceDesc(state.model?.bubbleEnabled ?? true, next);
    }
    return next;
  },
  commit: (chance) => invokeNow({ type: 'set-bubble-chance', chance }),
});

const voiceVolumeControl = bindSliderDebounced(voiceVolumeSlider, {
  delay: 60,
  toPending: (value) => {
    const next = Math.min(VOICE_VOLUME_MAX, Math.max(VOICE_VOLUME_MIN, Math.round(value)));
    voiceVolumeValue.textContent = `${next}%`;
    setRangeFill(voiceVolumeSlider, next);
    return next;
  },
  normalizeFlush: (value) => normalizeVoiceVolume(value),
  commit: (volume) => invokeNow({ type: 'set-voice-volume', volume }),
});

function setBubbleFeedback(text: string, kind: 'ok' | 'error' | '' = ''): void {
  bubbleFeedback.textContent = text;
  if (kind) bubbleFeedback.dataset.kind = kind;
  else delete bubbleFeedback.dataset.kind;
}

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

function lineMounts(line: CustomBubbleLine): BubbleMountId[] {
  return CUSTOM_BUBBLE_TRIGGERS.filter((id) => line.mounts?.includes(id));
}

function buildLineMountBadge(line: CustomBubbleLine, index: number): HTMLButtonElement {
  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'bubble-line-mount';
  badge.dataset.lineIndex = String(index);
  const mounts = lineMounts(line);
  const labels = mounts.map((id) => BUBBLE_MOUNTS[id].label);
  badge.textContent =
    mounts.length === 0 ? '全部' : mounts.length === 1 ? labels[0] : `${labels[0]}+${mounts.length - 1}`;
  badge.title = mounts.length === 0 ? '全部场景可用' : `适用：${labels.join('、')}`;
  badge.setAttribute('aria-haspopup', 'dialog');
  badge.setAttribute('aria-expanded', String(bubbleMountMenuIndex === index));
  badge.setAttribute(
    'aria-label',
    `台词「${line.text}」的适用场景：${mounts.length === 0 ? '全部场景' : labels.join('、')}`,
  );
  badge.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleBubbleMountMenu(index);
  });
  return badge;
}

export function closeBubbleMountMenu(): void {
  bubbleMountMenuIndex = null;
  bubbleLinesCard.querySelector('.bubble-mount-menu')?.remove();
  for (const badge of bubbleLinesEl.querySelectorAll<HTMLButtonElement>('.bubble-line-mount')) {
    badge.setAttribute('aria-expanded', 'false');
  }
}

function toggleBubbleMountMenu(index: number): void {
  if (bubbleMountMenuIndex === index) {
    closeBubbleMountMenu();
    return;
  }
  bubbleMountMenuIndex = index;
  renderBubbleMountMenu();
}

function positionBubbleMountMenu(menu: HTMLElement, badge: HTMLElement): void {
  const cardRect = bubbleLinesCard.getBoundingClientRect();
  const badgeRect = badge.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const gap = 4;
  const pad = 6;
  const maxLeft = Math.max(pad, cardRect.width - menuRect.width - pad);
  const left = Math.min(Math.max(pad, badgeRect.left - cardRect.left), maxLeft);
  let top = badgeRect.bottom - cardRect.top + gap;
  if (top + menuRect.height > cardRect.height - pad) {
    const above = badgeRect.top - cardRect.top - gap - menuRect.height;
    top = above >= pad ? above : Math.max(pad, cardRect.height - menuRect.height - pad);
  }
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
}

function renderBubbleMountMenu(): void {
  bubbleLinesCard.querySelector('.bubble-mount-menu')?.remove();
  for (const badge of bubbleLinesEl.querySelectorAll<HTMLButtonElement>('.bubble-line-mount')) {
    badge.setAttribute('aria-expanded', String(Number(badge.dataset.lineIndex) === bubbleMountMenuIndex));
  }
  const index = bubbleMountMenuIndex;
  if (index === null || !state.model || bubbleBuiltinView) return;
  const line = state.model.bubbleCustomLines[index];
  const badge = bubbleLinesEl.querySelector<HTMLButtonElement>(
    `.bubble-line-mount[data-line-index="${index}"]`,
  );
  if (!line || !badge) {
    bubbleMountMenuIndex = null;
    return;
  }
  const mounts = lineMounts(line);
  const menu = document.createElement('div');
  menu.className = 'bubble-mount-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', `台词「${line.text}」的适用场景`);

  const head = document.createElement('div');
  head.className = 'bubble-mount-menu-head';
  const title = document.createElement('span');
  title.textContent = '适用场景';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'bubble-mount-reset';
  reset.textContent = '全部场景';
  reset.title = '不限制场景（全部场景可用）';
  reset.setAttribute('aria-pressed', String(mounts.length === 0));
  reset.addEventListener('click', () => setBubbleLineMounts(index, []));
  head.append(title, reset);

  const list = document.createElement('div');
  list.className = 'bubble-mount-menu-list';
  for (const id of CUSTOM_BUBBLE_TRIGGERS) {
    const option = document.createElement('label');
    option.className = 'bubble-mount-option';
    option.title = `仅在「${BUBBLE_MOUNTS[id].label}」场景使用`;
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = mounts.includes(id);
    checkbox.dataset.mount = id;
    checkbox.addEventListener('change', () => {
      const current = lineMounts(state.model?.bubbleCustomLines[index] ?? line);
      const next = checkbox.checked
        ? [...current, id]
        : current.filter((mount) => mount !== id);
      setBubbleLineMounts(index, next);
    });
    const label = document.createElement('span');
    label.textContent = BUBBLE_MOUNTS[id].label;
    option.append(checkbox, label);
    list.appendChild(option);
  }
  menu.append(head, list);
  menu.addEventListener('pointerdown', (event) => event.stopPropagation());
  bubbleLinesCard.appendChild(menu);
  positionBubbleMountMenu(menu, badge);
}

function setBubbleLineMounts(index: number, mounts: BubbleMountId[]): void {
  if (!state.model) return;
  if (state.busy) {
    renderBubbleMountMenu();
    return;
  }
  const ordered = CUSTOM_BUBBLE_TRIGGERS.filter((id) => mounts.includes(id));
  const lines = state.model.bubbleCustomLines.map((line, i) => {
    if (i !== index) return line;
    return ordered.length > 0 ? { text: line.text, mounts: ordered } : { text: line.text };
  });
  invoke({ type: 'set-bubble-custom-lines', lines }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (state.model) syncBubble(state.model);
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(
      ordered.length === 0
        ? '全部场景'
        : `适用于「${ordered.map((id) => BUBBLE_MOUNTS[id].label).join('、')}」`,
      'ok',
    );
  });
}

function finishBubbleEdit(): void {
  editingBubbleLineIndex = null;
  editingBubbleLine = null;
  editingBubbleMountInitial = '';
  bubbleInput.value = '';
  bubbleInputCounter.textContent = `0 / ${BUBBLE_LINE_MAX_LENGTH}`;
  bubbleInputCounter.classList.remove('is-over');
  bubbleAddButton.textContent = '添加';
  bubbleCancelButton.hidden = true;
  updateBubbleInputState();
}

function beginBubbleEdit(index: number): void {
  if (state.busy || !state.model) return;
  const line = state.model.bubbleCustomLines[index];
  if (!line) return;
  bubbleMountMenuIndex = null;
  editingBubbleLineIndex = index;
  editingBubbleLine = line;
  bubbleInput.value = line.text;
  bubbleMountSelect.value = line.mounts?.length === 1 ? line.mounts[0] : '';
  editingBubbleMountInitial = bubbleMountSelect.value;
  bubbleAddButton.textContent = '保存';
  bubbleCancelButton.hidden = false;
  if (bubbleBuiltinView) {
    bubbleBuiltinView = false;
    bubbleLinesSignature = '';
    syncBubble(state.model);
  }
  updateBubbleInputState();
  bubbleInput.focus();
  setBubbleFeedback('正在编辑台词，保存后生效', '');
}

function updateBubbleInputState(): void {
  const text = bubbleInput.value.trim();
  const chars = bubbleLineLength(text);
  bubbleInputCounter.textContent = `${chars} / ${BUBBLE_LINE_MAX_LENGTH}`;
  bubbleInputCounter.classList.toggle('is-over', chars > BUBBLE_LINE_MAX_LENGTH);
  const lines = state.model?.bubbleCustomLines.length ?? 0;
  bubbleAddButton.disabled =
    state.busy ||
    !state.model ||
    text === '' ||
    chars > BUBBLE_LINE_MAX_LENGTH ||
    lines >= BUBBLE_LINES_MAX;
}

function addBubbleLine(): void {
  if (state.busy || !state.model) return;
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
  if (editingBubbleLineIndex !== null && editingBubbleLine) {
    const editingIndex = editingBubbleLineIndex;
    if (
      state.model.bubbleCustomLines.some(
        (line, index) => index !== editingIndex && line.text === result.value,
      )
    ) {
      setBubbleFeedback('这条台词已经有了', 'error');
      return;
    }
    const mount = selectedBubbleMount();
    const mountChanged = bubbleMountSelect.value !== editingBubbleMountInitial;
    const mounts = mountChanged
      ? mount
        ? [mount]
        : undefined
      : editingBubbleLine.mounts;
    const updated: CustomBubbleLine =
      mounts && mounts.length > 0
        ? { text: result.value, mounts: [...mounts] }
        : { text: result.value };
    const nextLines = state.model.bubbleCustomLines.map((line, index) =>
      index === editingIndex ? updated : line,
    );
    invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
      if (!next) {
        setBubbleFeedback('保存失败，请重试', 'error');
        return;
      }
      finishBubbleEdit();
      setBubbleFeedback('已更新台词', 'ok');
    });
    return;
  }
  if (state.model.bubbleCustomLines.some((line) => line.text === result.value)) {
    setBubbleFeedback('这条台词已经有了', 'error');
    return;
  }
  if (state.model.bubbleCustomLines.length >= BUBBLE_LINES_MAX) {
    setBubbleFeedback(`最多添加 ${BUBBLE_LINES_MAX} 条台词`, 'error');
    return;
  }
  const mount = selectedBubbleMount();
  const newLine: CustomBubbleLine = mount
    ? { text: result.value, mounts: [mount] }
    : { text: result.value };
  const nextLines = [...state.model.bubbleCustomLines, newLine];
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    bubbleInput.value = '';
    bubbleInputCounter.textContent = `0 / ${BUBBLE_LINE_MAX_LENGTH}`;
    bubbleInputCounter.classList.remove('is-over');
    setBubbleFeedback(
      mount
        ? `已添加到「${BUBBLE_MOUNTS[mount].label}」`
        : `已添加「${result.value}」`,
      'ok',
    );
    updateBubbleInputState();
  });
}

function removeBubbleLine(index: number): void {
  if (state.busy || !state.model) return;
  bubbleMountMenuIndex = null;
  const nextLines = state.model.bubbleCustomLines.filter((_, i) => i !== index);
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('删除失败，请重试', 'error');
      return;
    }
    if (editingBubbleLineIndex !== null) {
      if (editingBubbleLineIndex === index) finishBubbleEdit();
      else if (editingBubbleLineIndex > index) editingBubbleLineIndex -= 1;
    }
    setBubbleFeedback(nextLines.length === 0 ? '未添加时使用内置台词' : '已删除', '');
    updateBubbleInputState();
  });
}

function toggleBubbleBuiltinView(): void {
  bubbleBuiltinView = !bubbleBuiltinView;
  bubbleMountMenuIndex = null;
  if (editingBubbleLineIndex !== null && bubbleBuiltinView) finishBubbleEdit();
  if (state.model) {
    bubbleLinesSignature = '';
    syncBubble(state.model);
  }
}

function buildBuiltinLineButton(text: string, mount: BubbleMountId): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bubble-builtin-line';
  button.textContent = text;
  button.title = `试说：${text}`;
  button.addEventListener('click', () => invokeNow({ type: 'preview-bubble', mount, text }));
  return button;
}

function toggleBuiltinLine(key: string, checked: boolean, checkbox: HTMLInputElement): void {
  if (!state.model) return;
  if (state.busy) {
    checkbox.checked = !state.model.bubbleDisabledLines.includes(key);
    return;
  }
  const disabled = state.model.bubbleDisabledLines.filter((item) => item !== key);
  if (!checked) disabled.push(key);
  invoke({ type: 'set-bubble-disabled-lines', keys: disabled }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (state.model) syncBubble(state.model);
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(checked ? '已启用这条内置台词' : '已停用这条内置台词', 'ok');
  });
}

function toggleBuiltinMount(mount: BubbleMountId, enabled: boolean, checkbox: HTMLInputElement): void {
  if (!state.model) return;
  if (state.busy) {
    checkbox.checked = !state.model.bubbleDisabledMounts.includes(mount);
    return;
  }
  const disabled = new Set(state.model.bubbleDisabledMounts);
  if (enabled) disabled.delete(mount);
  else disabled.add(mount);
  const mounts = BUBBLE_MOUNT_IDS.filter((id) => disabled.has(id));
  invoke({ type: 'set-bubble-disabled-mounts', mounts }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (state.model) syncBubble(state.model);
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(
      enabled
        ? `已启用「${BUBBLE_MOUNTS[mount].label}」内置台词`
        : `已停用「${BUBBLE_MOUNTS[mount].label}」内置台词`,
      'ok',
    );
  });
}

function buildBuiltinLineRow(
  text: string,
  key: string,
  mount: BubbleMountId,
  mountDisabled: boolean,
  disabledLines: readonly string[],
): HTMLDivElement {
  const item = document.createElement('div');
  item.className = 'bubble-builtin-item';
  item.dataset.builtinKey = key;
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'bubble-builtin-check';
  checkbox.checked = !mountDisabled && !disabledLines.includes(key);
  checkbox.disabled = mountDisabled;
  checkbox.title = mountDisabled ? '该场景内置台词已停用' : '启用或停用这条内置台词';
  checkbox.setAttribute('aria-label', `启用内置台词：${text}`);
  checkbox.addEventListener('change', () => toggleBuiltinLine(key, checkbox.checked, checkbox));
  item.append(checkbox, buildBuiltinLineButton(text, mount));
  return item;
}

function renderBuiltinDictionary(next: PanelModel): void {
  const disabledMounts = next.bubbleDisabledMounts;
  const disabledLines = next.bubbleDisabledLines;
  for (const id of BUBBLE_MOUNT_IDS) {
    const spec: BubbleMountSpec = BUBBLE_MOUNTS[id];
    const mountDisabled = disabledMounts.includes(id);
    const group = document.createElement('div');
    group.className = `bubble-builtin-group${mountDisabled ? ' is-mount-disabled' : ''}`;
    const head = document.createElement('div');
    head.className = 'bubble-builtin-head';
    const name = document.createElement('strong');
    name.textContent = spec.label;
    const info = document.createElement('span');
    info.className = 'bubble-builtin-info';
    info.textContent = spec.alwaysShow
      ? '里程碑 · 必显'
      : spec.allowCustom
        ? '可自定义'
        : '固定台词';
    const meta = document.createElement('span');
    meta.className = 'bubble-builtin-meta';
    const enabledBase = spec.builtinLines.filter(
      (line) => !disabledLines.includes(builtinBubbleLineKey(id, 'base', line)),
    ).length;
    meta.textContent = mountDisabled ? '已停用' : `启用 ${enabledBase}/${spec.builtinLines.length}`;
    const mountToggle = document.createElement('label');
    mountToggle.className = 'bubble-builtin-mount';
    mountToggle.title = '启用该场景的内置台词';
    const mountCheckbox = document.createElement('input');
    mountCheckbox.type = 'checkbox';
    mountCheckbox.dataset.builtinMount = id;
    mountCheckbox.checked = !mountDisabled;
    mountCheckbox.setAttribute('aria-label', `启用「${spec.label}」的内置台词`);
    mountCheckbox.addEventListener('change', () =>
      toggleBuiltinMount(id, mountCheckbox.checked, mountCheckbox),
    );
    const mountLabel = document.createElement('span');
    mountLabel.textContent = '内置';
    mountToggle.append(mountCheckbox, mountLabel);
    head.append(name, info, meta, mountToggle);
    group.appendChild(head);
    const list = document.createElement('div');
    list.className = 'bubble-builtin-list';
    for (const line of spec.builtinLines) {
      list.appendChild(
        buildBuiltinLineRow(line, builtinBubbleLineKey(id, 'base', line), id, mountDisabled, disabledLines),
      );
    }
    group.appendChild(list);
    if (spec.variants) {
      for (const [kind, lines] of Object.entries(spec.variants)) {
        const pool = kind === 'text' || kind === 'image' ? kind : null;
        if (!pool) continue;
        const variant = document.createElement('div');
        variant.className = 'bubble-builtin-variant';
        const variantLabel = document.createElement('span');
        variantLabel.className = 'bubble-builtin-variant-label';
        variantLabel.textContent = pool === 'text' ? '拖拽喂食·文字' : '拖拽喂食·图片';
        variant.appendChild(variantLabel);
        const variantList = document.createElement('div');
        variantList.className = 'bubble-builtin-list';
        for (const line of lines) {
          variantList.appendChild(
            buildBuiltinLineRow(
              line,
              builtinBubbleLineKey(id, pool, line),
              id,
              mountDisabled,
              disabledLines,
            ),
          );
        }
        variant.appendChild(variantList);
        group.appendChild(variant);
      }
    }
    bubbleLinesEl.appendChild(group);
  }
}

function renderBubbleLines(next: PanelModel): void {
  bubbleLinesEl.replaceChildren();
  bubbleLinesCard.querySelector('.bubble-mount-menu')?.remove();
  if (bubbleBuiltinView) {
    bubbleMountMenuIndex = null;
    renderBuiltinDictionary(next);
    return;
  }
  if (
    editingBubbleLineIndex !== null &&
    editingBubbleLineIndex >= next.bubbleCustomLines.length
  ) {
    finishBubbleEdit();
  }
  if (next.bubbleCustomLines.length === 0) {
    bubbleMountMenuIndex = null;
    const empty = document.createElement('span');
    empty.className = 'bubble-empty';
    empty.textContent = '还没有自定义台词，互动时使用内置梗';
    bubbleLinesEl.appendChild(empty);
    return;
  }
  if (bubbleMountMenuIndex !== null && bubbleMountMenuIndex >= next.bubbleCustomLines.length) {
    bubbleMountMenuIndex = null;
  }
  next.bubbleCustomLines.forEach((line, index) => {
    const row = document.createElement('div');
    row.className = 'bubble-line';
    row.setAttribute('role', 'listitem');
    const text = document.createElement('button');
    text.type = 'button';
    text.className = 'bubble-line-text';
    text.textContent = line.text;
    text.title = `点击试说：${line.text}`;
    text.addEventListener('click', () => invokeNow({ type: 'preview-bubble', text: line.text }));
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'bubble-line-edit';
    edit.textContent = '✎';
    edit.setAttribute('aria-label', `编辑台词：${line.text}`);
    edit.title = '编辑台词';
    edit.addEventListener('click', () => beginBubbleEdit(index));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'bubble-line-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `删除台词：${line.text}`);
    remove.title = '删除台词';
    remove.addEventListener('click', () => removeBubbleLine(index));
    row.append(buildLineMountBadge(line, index), text, edit, remove);
    bubbleLinesEl.appendChild(row);
  });
  if (bubbleMountMenuIndex !== null) renderBubbleMountMenu();
}

function auditionItemTag(item: AuditionItem): string {
  if (item.id === 'burp') return '投喂彩蛋';
  if (item.id === 'long-squeal') return '长按特效';
  return item.triggers.map((t) => BUBBLE_MOUNTS[t].label).join('·');
}

function buildVoiceClips(): void {
  voiceClipsEl.replaceChildren();
  for (const item of AUDITION_ITEMS) {
    const tagText = auditionItemTag(item);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'voice-clip';
    button.dataset.clipId = item.id;
    button.dataset.kind = item.kind;
    button.title = `试听：${item.text}（${tagText}）`;
    button.setAttribute('aria-label', `试听${item.kind === 'sfx' ? '特效音效' : '叫声'}：${item.label}（${tagText}）— ${item.text}`);
    button.innerHTML =
      '<span class="voice-clip-dot" aria-hidden="true"></span><span class="voice-clip-copy"><span class="voice-clip-top"><strong></strong><span class="voice-clip-tag"></span></span><span></span></span>';
    (button.querySelector('strong') as HTMLElement).textContent = item.label;
    (button.querySelector('.voice-clip-tag') as HTMLElement).textContent = tagText;
    (button.querySelector('.voice-clip-copy > span:last-child') as HTMLElement).textContent =
      item.text;
    button.addEventListener('click', () => {
      for (const clip of voiceClipsEl.querySelectorAll('.voice-clip.is-playing')) {
        clip.classList.remove('is-playing');
      }
      button.classList.add('is-playing');
      if (voicePreviewTimer !== null) window.clearTimeout(voicePreviewTimer);
      voicePreviewTimer = window.setTimeout(() => {
        voicePreviewTimer = null;
        button.classList.remove('is-playing');
      }, 780);
      invokeNow({ type: 'preview-voice', clipId: item.id });
    });
    voiceClipsEl.appendChild(button);
  }
}

export function syncBubble(next: PanelModel): void {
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

  setSwitch(voiceEnabledButton, next.voiceEnabled);
  voiceEnabledButton.title = next.voiceEnabled ? '互动时播放日常叫声' : '已关闭日常叫声';
  setSwitch(sfxEnabledButton, next.sfxEnabled);
  sfxEnabledButton.title = next.sfxEnabled
    ? '长按猪叫与投喂小嗝等特效音效已开启'
    : '已关闭特效音效';
  setPressed(voiceMuteButton, next.voiceMuted);
  const muteLabel = next.voiceMuted ? '取消静音' : '静音';
  voiceMuteButton.setAttribute('aria-label', muteLabel);
  voiceMuteButton.title = muteLabel;
  const anyAudio = next.voiceEnabled || next.sfxEnabled;
  voiceVolumeRow.dataset.muted = String(next.voiceMuted);
  voiceVolumeRow.dataset.disabled = String(!anyAudio);
  if (!voiceVolumeControl.isDragging() && !voiceVolumeControl.isPending()) {
    const volume = normalizeVoiceVolume(next.voiceVolume) ?? 75;
    voiceVolumeSlider.value = String(volume);
    voiceVolumeValue.textContent = `${volume}%`;
    setRangeFill(voiceVolumeSlider, volume);
  }

  bubbleLinesCount.textContent = `${next.bubbleCustomLines.length}/${BUBBLE_LINES_MAX}`;
  bubbleMixCheckbox.checked = next.bubbleMixBuiltin;
  bubbleMixCheckbox.disabled = bubbleBuiltinView;
  bubbleBuiltinToggle.textContent = bubbleBuiltinView
    ? '返回我的台词 ▸'
    : `查看内置台词 (${BUILTIN_BUBBLE_LINE_COUNT}) ▸`;
  setPressed(bubbleBuiltinToggle, bubbleBuiltinView);
  bubbleLinesEl.setAttribute('aria-label', bubbleBuiltinView ? '内置台词词典' : '自定义台词');
  const signature = bubbleBuiltinView
    ? `b|${JSON.stringify(next.bubbleDisabledMounts)}|${JSON.stringify(next.bubbleDisabledLines)}`
    : `c|${JSON.stringify(next.bubbleCustomLines)}`;
  if (signature !== bubbleLinesSignature) {
    bubbleLinesSignature = signature;
    renderBubbleLines(next);
  }
  updateBubbleInputState();
}

export function prepareBubbleContent(): void {
  buildBubbleMountSelect();
  buildVoiceClips();
}

export function resyncBubblePane(): void {
  setBubblePane(bubblePane);
}

export function handleBubbleEscape(): boolean {
  if (bubbleMountMenuIndex === null) return false;
  closeBubbleMountMenu();
  return true;
}

export function initBubble(): void {
  bubbleEnabledButton.addEventListener('click', () => {
    if (!state.model || state.busy) return;
    invoke({ type: 'set-bubble-enabled', enabled: !state.model.bubbleEnabled });
  });
  voiceEnabledButton.addEventListener('click', () => {
    if (!state.model || state.busy) return;
    invoke({ type: 'set-voice-enabled', enabled: !state.model.voiceEnabled });
  });
  sfxEnabledButton.addEventListener('click', () => {
    if (!state.model || state.busy) return;
    invoke({ type: 'set-sfx-enabled', enabled: !state.model.sfxEnabled });
  });
  voiceMuteButton.addEventListener('click', () => {
    if (!state.model || state.busy) return;
    invoke({ type: 'set-voice-toggle-mute' });
  });
  bubbleMixCheckbox.addEventListener('change', () => {
    if (!state.model || state.busy) {
      bubbleMixCheckbox.checked = state.model?.bubbleMixBuiltin ?? true;
      return;
    }
    invoke({ type: 'set-bubble-mix-builtin', enabled: bubbleMixCheckbox.checked }, (next) => {
      if (!next) bubbleMixCheckbox.checked = state.model?.bubbleMixBuiltin ?? true;
    });
  });
  bubbleBuiltinToggle.addEventListener('click', toggleBubbleBuiltinView);
  document.addEventListener('pointerdown', (event) => {
    if (bubbleMountMenuIndex === null) return;
    const target = event.target as Element | null;
    if (target?.closest('.bubble-mount-menu') || target?.closest('.bubble-line-mount')) return;
    closeBubbleMountMenu();
  });
  bubbleInput.addEventListener('input', () => {
    updateBubbleInputState();
    const count = state.model?.bubbleCustomLines.length ?? 0;
    setBubbleFeedback(
      count >= BUBBLE_LINES_MAX ? `已满 ${BUBBLE_LINES_MAX} 条` : `已添加 ${count}/${BUBBLE_LINES_MAX} 条`,
      '',
    );
  });
  bubbleInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && editingBubbleLineIndex !== null) {
      event.preventDefault();
      event.stopPropagation();
      finishBubbleEdit();
      setBubbleFeedback('已取消编辑', '');
      return;
    }
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    addBubbleLine();
  });
  bubbleAddButton.addEventListener('click', addBubbleLine);
  bubbleCancelButton.addEventListener('click', () => {
    finishBubbleEdit();
    setBubbleFeedback('已取消编辑', '');
  });
  bubblePreviewButton.addEventListener('click', () => previewBubbleLine());
  for (const pane of ['text', 'voice'] as const) {
    bubblePaneButtons[pane]?.addEventListener('click', () => setBubblePane(pane));
  }
}
