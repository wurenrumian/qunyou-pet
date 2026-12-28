import { el } from '../core/dom';

export type BubbleFeedbackKind = 'ok' | 'error' | '';

const bubbleFeedbackEl = el<HTMLDivElement>('bubbleFeedback');

export function setBubbleFeedback(text: string, kind: BubbleFeedbackKind = ''): void {
  bubbleFeedbackEl.textContent = text;
  if (kind) bubbleFeedbackEl.dataset.kind = kind;
  else delete bubbleFeedbackEl.dataset.kind;
}
