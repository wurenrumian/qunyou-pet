import type { SettingsPanelModel } from '../../shared/types';
import {
  BUBBLE_LINE_MAX_LENGTH,
  BUBBLE_MOUNTS,
  CUSTOM_BUBBLE_TRIGGERS,
  bubbleLineLength,
  validateBubbleLine,
  type BubbleMountId,
  type CustomBubbleLine,
} from '../../shared/bubble';
import { el } from '../core/dom';
import { state } from '../core/model';
import { invoke, invokeNow } from '../core/invoke';
import { setBubbleFeedback } from './bubble-feedback';

const bubbleLinesEl = el<HTMLDivElement>('bubbleLines');
const bubbleLinesCard = bubbleLinesEl.closest('.bubble-lines-card') as HTMLDivElement;

let bubbleLinesSignature = '';
let bubbleMountMenuIndex: number | null = null;
let editingBubbleLineIndex: number | null = null;
let editingBubbleDraft = '';
let editingCounterEl: HTMLSpanElement | null = null;
let editingSaveButton: HTMLButtonElement | null = null;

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

function removeBubbleMountMenu(): void {
  bubbleLinesCard.querySelector('.bubble-mount-menu')?.remove();
}

export function closeBubbleMountMenu(): void {
  bubbleMountMenuIndex = null;
  removeBubbleMountMenu();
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
  removeBubbleMountMenu();
  for (const badge of bubbleLinesEl.querySelectorAll<HTMLButtonElement>('.bubble-line-mount')) {
    badge.setAttribute('aria-expanded', String(Number(badge.dataset.lineIndex) === bubbleMountMenuIndex));
  }
  const index = bubbleMountMenuIndex;
  if (index === null || !state.settings) return;
  const line = state.settings.bubbleCustomLines[index];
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
      const current = lineMounts(state.settings?.bubbleCustomLines[index] ?? line);
      const next = checkbox.checked ? [...current, id] : current.filter((mount) => mount !== id);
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
  if (!state.settings) return;
  if (state.busy) {
    renderBubbleMountMenu();
    return;
  }
  const ordered = CUSTOM_BUBBLE_TRIGGERS.filter((id) => mounts.includes(id));
  const lines = state.settings.bubbleCustomLines.map((line, i) => {
    if (i !== index) return line;
    return ordered.length > 0 ? { text: line.text, mounts: ordered } : { text: line.text };
  });
  invoke({ type: 'set-bubble-custom-lines', lines }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (state.settings) renderCustomBubbleLines(state.settings);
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

function clearBubbleEditState(): void {
  editingBubbleLineIndex = null;
  editingBubbleDraft = '';
  editingCounterEl = null;
  editingSaveButton = null;
}

export function finishBubbleLineEdit(): void {
  const wasEditing = editingBubbleLineIndex !== null;
  clearBubbleEditState();
  if (wasEditing && state.settings) renderCustomBubbleLines(state.settings, true);
}

function beginBubbleLineEdit(index: number): void {
  if (state.busy || !state.settings) return;
  const line = state.settings.bubbleCustomLines[index];
  if (!line) return;
  closeBubbleMountMenu();
  editingBubbleLineIndex = index;
  editingBubbleDraft = line.text;
  renderCustomBubbleLines(state.settings, true);
}

function lineErrorMessage(reason: 'empty' | 'invalid' | 'control' | 'too-long'): string {
  if (reason === 'empty') return '请输入台词';
  if (reason === 'too-long') return `最多 ${BUBBLE_LINE_MAX_LENGTH} 个字`;
  if (reason === 'control') return '包含不可用字符';
  return '台词无效';
}

function updateInlineEditorState(): void {
  if (!editingCounterEl || !editingSaveButton) return;
  const text = editingBubbleDraft.trim();
  const chars = bubbleLineLength(text);
  editingCounterEl.textContent = `${chars} / ${BUBBLE_LINE_MAX_LENGTH}`;
  editingCounterEl.classList.toggle('is-over', chars > BUBBLE_LINE_MAX_LENGTH);
  editingSaveButton.disabled =
    state.busy || !state.settings || text === '' || chars > BUBBLE_LINE_MAX_LENGTH;
}

function saveBubbleLineEdit(): void {
  if (state.busy || !state.settings || editingBubbleLineIndex === null) return;
  const result = validateBubbleLine(editingBubbleDraft);
  if (!result.ok) {
    setBubbleFeedback(lineErrorMessage(result.reason), 'error');
    return;
  }
  const editingIndex = editingBubbleLineIndex;
  const current = state.settings.bubbleCustomLines[editingIndex];
  if (!current) {
    finishBubbleLineEdit();
    return;
  }
  if (
    state.settings.bubbleCustomLines.some(
      (line, index) => index !== editingIndex && line.text === result.value,
    )
  ) {
    setBubbleFeedback('这条台词已经有了', 'error');
    return;
  }
  const updated: CustomBubbleLine =
    current.mounts && current.mounts.length > 0
      ? { text: result.value, mounts: [...current.mounts] }
      : { text: result.value };
  const nextLines = state.settings.bubbleCustomLines.map((line, index) =>
    index === editingIndex ? updated : line,
  );
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    finishBubbleLineEdit();
    setBubbleFeedback('已更新台词', 'ok');
  });
}

function removeBubbleLine(index: number): void {
  if (state.busy || !state.settings) return;
  closeBubbleMountMenu();
  clearBubbleEditState();
  const nextLines = state.settings.bubbleCustomLines.filter((_, i) => i !== index);
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (state.settings) renderCustomBubbleLines(state.settings, true);
      setBubbleFeedback('删除失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(nextLines.length === 0 ? '未添加时使用内置台词' : '已删除', '');
  });
}

function buildBubbleLineRow(line: CustomBubbleLine, index: number): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'bubble-line';
  row.setAttribute('role', 'listitem');
  const badge = buildLineMountBadge(line, index);
  if (editingBubbleLineIndex !== index) {
    const text = document.createElement('span');
    text.className = 'bubble-line-text';
    text.textContent = line.text;
    text.title = line.text;

    const preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'bubble-line-preview';
    preview.textContent = '试说';
    preview.title = `试说：${line.text}`;
    preview.setAttribute('aria-label', `试说台词：${line.text}`);
    preview.addEventListener('click', () => invokeNow({ type: 'preview-bubble', text: line.text }));

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'bubble-line-edit';
    edit.textContent = '✎';
    edit.setAttribute('aria-label', `编辑台词：${line.text}`);
    edit.title = '在列表中编辑';
    edit.addEventListener('click', () => beginBubbleLineEdit(index));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'bubble-line-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `删除台词：${line.text}`);
    remove.title = '删除台词';
    remove.addEventListener('click', () => removeBubbleLine(index));
    row.append(badge, text, preview, edit, remove);
    return row;
  }

  row.classList.add('is-editing');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'title-input bubble-line-input';
  input.value = editingBubbleDraft;
  input.placeholder = `输入 1–${BUBBLE_LINE_MAX_LENGTH} 个字`;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', '编辑台词');
  input.addEventListener('input', () => {
    editingBubbleDraft = input.value;
    updateInlineEditorState();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finishBubbleLineEdit();
      setBubbleFeedback('已取消编辑', '');
      return;
    }
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    saveBubbleLineEdit();
  });

  const counter = document.createElement('span');
  counter.className = 'title-counter bubble-line-counter';
  editingCounterEl = counter;

  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'round-pill title-save-btn bubble-line-save';
  save.textContent = '保存';
  save.addEventListener('click', saveBubbleLineEdit);
  editingSaveButton = save;

  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'round-pill bubble-line-cancel';
  cancel.textContent = '取消';
  cancel.addEventListener('click', () => {
    finishBubbleLineEdit();
    setBubbleFeedback('已取消编辑', '');
  });

  row.append(badge, input, counter, save, cancel);
  updateInlineEditorState();
  return row;
}

function renderBubbleLines(next: SettingsPanelModel): void {
  bubbleLinesEl.replaceChildren();
  removeBubbleMountMenu();
  if (editingBubbleLineIndex !== null && editingBubbleLineIndex >= next.bubbleCustomLines.length) {
    clearBubbleEditState();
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
    bubbleLinesEl.appendChild(buildBubbleLineRow(line, index));
  });
  if (editingBubbleLineIndex !== null) {
    const input = bubbleLinesEl.querySelector<HTMLInputElement>('.bubble-line-input');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      input.scrollIntoView({ block: 'nearest' });
    }
  }
  if (bubbleMountMenuIndex !== null) renderBubbleMountMenu();
}

export function invalidateCustomBubbleLines(): void {
  bubbleLinesSignature = '';
  bubbleMountMenuIndex = null;
}

export function renderCustomBubbleLines(next: SettingsPanelModel, force = false): void {
  const signature = `c|${JSON.stringify(next.bubbleCustomLines)}`;
  if (!force && signature === bubbleLinesSignature) return;
  bubbleLinesSignature = signature;
  renderBubbleLines(next);
}

export function handleBubbleLinesEscape(): boolean {
  if (bubbleMountMenuIndex !== null) {
    closeBubbleMountMenu();
    return true;
  }
  if (editingBubbleLineIndex !== null) {
    finishBubbleLineEdit();
    setBubbleFeedback('已取消编辑', '');
    return true;
  }
  return false;
}

export function initBubbleLines(): void {
  document.addEventListener('pointerdown', (event) => {
    if (bubbleMountMenuIndex === null) return;
    const target = event.target as Element | null;
    if (target?.closest('.bubble-mount-menu') || target?.closest('.bubble-line-mount')) return;
    closeBubbleMountMenu();
  });
}
