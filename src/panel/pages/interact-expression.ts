import {
  EXPRESSION_DURATION_DEFAULT_MS,
  EXPRESSION_DURATION_MAX_MS,
  EXPRESSION_DURATION_MIN_MS,
  EXPRESSION_DURATION_STEP_MS,
  EXPRESSION_IDS,
  EXPRESSION_META,
  EXPRESSION_PREVIEW_MS,
  pickRandomExpression,
  resolveExpressionDuration,
  type ExpressionId,
} from '../../shared/expressions';
import type { SettingsPanelModel } from '../../shared/types';
import { el, setSwitch } from '../core/dom';
import { state } from '../core/model';
import { invoke, invokeNow } from '../core/invoke';
import { pulsePig } from './living';

const DEFAULT_HINT = '点击下方表情可试看；关闭总开关后仍可试看';
const SLEEPING_HINT = '小猪正在睡觉，叫醒后可试看表情';

const expressionEnabledButton = el<HTMLButtonElement>('expressionEnabled');
const expressionRandomButton = el<HTMLButtonElement>('expressionRandomBtn');
const expressionFeedback = el<HTMLDivElement>('expressionFeedback');
const expressionGrid = el<HTMLDivElement>('expressionGrid');
const expressionDurationMinus = el<HTMLButtonElement>('expressionDurationMinus');
const expressionDurationPlus = el<HTMLButtonElement>('expressionDurationPlus');
const expressionDurationValue = el<HTMLSpanElement>('expressionDurationValue');
const expressionDurationReset = el<HTMLButtonElement>('expressionDurationReset');

const cardButtons = new Map<ExpressionId, HTMLButtonElement>();
let previewActiveId: ExpressionId | null = null;
let lastRandomExpression: ExpressionId | null = null;
let previewHighlightTimer: number | null = null;

function isPetSleeping(model: SettingsPanelModel | null): boolean {
  if (!model) return false;
  return model.items.some((item) => item.kind === 'sleep' && item.active === true);
}

function setFeedback(text: string, tone: 'hint' | 'active' | 'warn' = 'hint'): void {
  expressionFeedback.textContent = text;
  expressionFeedback.dataset.tone = tone;
}

function clearPreviewHighlight(): void {
  if (previewHighlightTimer !== null) {
    window.clearTimeout(previewHighlightTimer);
    previewHighlightTimer = null;
  }
  if (previewActiveId) {
    const prev = cardButtons.get(previewActiveId);
    prev?.classList.remove('is-previewing');
    prev?.setAttribute('aria-pressed', 'false');
    previewActiveId = null;
  }
}

function toggleExpressionEnabled(): void {
  if (state.busy || !state.settings) return;
  invoke({ type: 'set-expression-enabled', enabled: !state.settings.expressionEnabled });
}

function adjustExpressionDuration(delta: number): void {
  if (state.busy || !state.settings) return;
  const current = state.settings.expressionDurationMs;
  const base = current ?? EXPRESSION_DURATION_DEFAULT_MS;
  const next = Math.min(
    EXPRESSION_DURATION_MAX_MS,
    Math.max(EXPRESSION_DURATION_MIN_MS, base + delta * EXPRESSION_DURATION_STEP_MS),
  );
  if (next === current) return;
  invoke({ type: 'set-expression-duration', durationMs: next });
}

function resetExpressionDuration(): void {
  if (state.busy || !state.settings || state.settings.expressionDurationMs === null) return;
  invoke({ type: 'set-expression-duration', durationMs: null });
}

export function previewExpression(id: ExpressionId): boolean {
  if (isPetSleeping(state.settings)) {
    clearPreviewHighlight();
    setFeedback(SLEEPING_HINT, 'warn');
    return false;
  }
  const meta = EXPRESSION_META[id];
  clearPreviewHighlight();
  previewActiveId = id;
  lastRandomExpression = id;
  const button = cardButtons.get(id);
  button?.classList.add('is-previewing');
  button?.setAttribute('aria-pressed', 'true');
  setFeedback(`正在试看「${meta.label}」…`, 'active');
  pulsePig();
  invokeNow({ type: 'preview-expression', expression: id });
  const previewDurationMs = resolveExpressionDuration(
    state.settings?.expressionDurationMs ?? null,
    id,
    EXPRESSION_PREVIEW_MS,
  );
  previewHighlightTimer = window.setTimeout(() => {
    previewHighlightTimer = null;
    if (previewActiveId === id) {
      button?.classList.remove('is-previewing');
      button?.setAttribute('aria-pressed', 'false');
      previewActiveId = null;
      if (isPetSleeping(state.settings)) {
        setFeedback(SLEEPING_HINT, 'warn');
      } else {
        setFeedback(DEFAULT_HINT, 'hint');
      }
    }
  }, previewDurationMs);
  return true;
}

export function triggerRandomExpression(): ExpressionId | null {
  if (isPetSleeping(state.settings)) {
    clearPreviewHighlight();
    setFeedback(SLEEPING_HINT, 'warn');
    return null;
  }
  const picked = pickRandomExpression(previewActiveId ?? lastRandomExpression);
  return previewExpression(picked) ? picked : null;
}

function buildExpressionCards(): void {
  if (cardButtons.size > 0) return;
  expressionGrid.replaceChildren();
  for (const id of EXPRESSION_IDS) {
    const meta = EXPRESSION_META[id];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'expr-card';
    button.dataset.expression = id;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `试看表情「${meta.label}」：${meta.triggerSummary}`);
    button.title = `点击试看「${meta.label}」（${meta.triggerSummary}）`;

    const head = document.createElement('span');
    head.className = 'expr-card-head';
    const label = document.createElement('strong');
    label.textContent = meta.label;
    const badge = document.createElement('span');
    badge.className = 'expr-card-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = meta.glyph;
    head.append(label, badge);

    const summary = document.createElement('span');
    summary.className = 'expr-card-summary';
    summary.textContent = meta.triggerSummary;

    button.append(head, summary);
    button.addEventListener('click', () => previewExpression(id));
    cardButtons.set(id, button);
    expressionGrid.appendChild(button);
  }
}

export function syncInteractExpression(next: SettingsPanelModel): void {
  buildExpressionCards();
  setSwitch(expressionEnabledButton, next.expressionEnabled);
  const override = next.expressionDurationMs;
  expressionDurationValue.textContent =
    override === null ? '默认' : `${(override / 1000).toFixed(1)} 秒`;
  expressionDurationMinus.disabled = override !== null && override <= EXPRESSION_DURATION_MIN_MS;
  expressionDurationPlus.disabled = override !== null && override >= EXPRESSION_DURATION_MAX_MS;
  expressionDurationReset.hidden = override === null;
  const sleeping = isPetSleeping(next);
  expressionRandomButton.title = sleeping ? SLEEPING_HINT : '随机试看一个小猪表情';
  if (sleeping) {
    clearPreviewHighlight();
    setFeedback(SLEEPING_HINT, 'warn');
  } else if (!previewActiveId) {
    setFeedback(DEFAULT_HINT, 'hint');
  }
}

export function initInteractExpression(): void {
  buildExpressionCards();
  expressionEnabledButton.addEventListener('click', toggleExpressionEnabled);
  expressionDurationMinus.addEventListener('click', () => adjustExpressionDuration(-1));
  expressionDurationPlus.addEventListener('click', () => adjustExpressionDuration(1));
  expressionDurationReset.addEventListener('click', resetExpressionDuration);
  expressionRandomButton.addEventListener('click', () => {
    triggerRandomExpression();
  });
}
