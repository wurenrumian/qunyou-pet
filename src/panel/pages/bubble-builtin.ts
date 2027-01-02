import type { SettingsPanelModel } from '../../shared/types';
import {
  BUBBLE_MOUNTS,
  BUBBLE_MOUNT_IDS,
  BUBBLE_WEEKDAY_LINES,
  builtinBubbleLineKey,
  type BubbleMountId,
  type BubbleMountSpec,
} from '../../shared/bubble';
import { el } from '../core/dom';
import { state } from '../core/model';
import { invoke, invokeNow } from '../core/invoke';
import { setBubbleFeedback } from './bubble-feedback';

const bubbleLinesEl = el<HTMLDivElement>('bubbleLines');

let builtinSignature = '';

export function invalidateBuiltinBubbleDictionary(): void {
  builtinSignature = '';
}

function toggleBuiltinLine(key: string, checked: boolean, checkbox: HTMLInputElement): void {
  if (!state.settings) return;
  if (state.busy) {
    checkbox.checked = !state.settings.bubbleDisabledLines.includes(key);
    return;
  }
  const disabled = state.settings.bubbleDisabledLines.filter((item) => item !== key);
  if (!checked) disabled.push(key);
  invoke({ type: 'set-bubble-disabled-lines', keys: disabled }, (next) => {
    if (!next) {
      builtinSignature = '';
      if (state.settings) syncBuiltinBubbleDictionary(state.settings);
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(checked ? '已启用这条内置台词' : '已停用这条内置台词', 'ok');
  });
}

function toggleBuiltinMount(mount: BubbleMountId, enabled: boolean, checkbox: HTMLInputElement): void {
  if (!state.settings) return;
  if (state.busy) {
    checkbox.checked = !state.settings.bubbleDisabledMounts.includes(mount);
    return;
  }
  const disabled = new Set(state.settings.bubbleDisabledMounts);
  if (enabled) disabled.delete(mount);
  else disabled.add(mount);
  const mounts = BUBBLE_MOUNT_IDS.filter((id) => disabled.has(id));
  invoke({ type: 'set-bubble-disabled-mounts', mounts }, (next) => {
    if (!next) {
      builtinSignature = '';
      if (state.settings) syncBuiltinBubbleDictionary(state.settings);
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
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'bubble-builtin-line';
  trigger.textContent = text;
  trigger.title = `试说：${text}`;
  trigger.addEventListener('click', () => invokeNow({ type: 'preview-bubble', mount, text }));
  item.append(checkbox, trigger);
  return item;
}

function renderBuiltinDictionary(next: SettingsPanelModel): void {
  const disabledMounts = next.bubbleDisabledMounts;
  const disabledLines = next.bubbleDisabledLines;
  bubbleLinesEl.replaceChildren();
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
    const weekdayLines = Object.values(BUBBLE_WEEKDAY_LINES).flatMap((day) => day?.[id] ?? []);
    if (weekdayLines.length > 0) {
      const variant = document.createElement('div');
      variant.className = 'bubble-builtin-variant';
      const variantLabel = document.createElement('span');
      variantLabel.className = 'bubble-builtin-variant-label';
      variantLabel.textContent = '特殊日期限定';
      variant.appendChild(variantLabel);
      const variantList = document.createElement('div');
      variantList.className = 'bubble-builtin-list';
      for (const line of weekdayLines) {
        variantList.appendChild(
          buildBuiltinLineRow(
            line,
            builtinBubbleLineKey(id, 'base', line),
            id,
            mountDisabled,
            disabledLines,
          ),
        );
      }
      variant.appendChild(variantList);
      group.appendChild(variant);
    }
    bubbleLinesEl.appendChild(group);
  }
}

export function syncBuiltinBubbleDictionary(next: SettingsPanelModel): void {
  const signature = `b|${JSON.stringify(next.bubbleDisabledMounts)}|${JSON.stringify(next.bubbleDisabledLines)}`;
  if (signature === builtinSignature) return;
  builtinSignature = signature;
  renderBuiltinDictionary(next);
}
