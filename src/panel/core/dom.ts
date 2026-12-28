/** Small DOM helpers shared by the settings panel pages. */

export function el<T = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function setSwitch(button: HTMLButtonElement, checked: boolean): void {
  button.setAttribute('aria-checked', String(checked));
}

export function setPressed(button: HTMLButtonElement, pressed: boolean): void {
  button.setAttribute('aria-pressed', String(pressed));
}

export function setSegmented<K>(
  entries: Iterable<readonly [K, HTMLButtonElement]>,
  current: K,
  disabled?: boolean,
): void {
  for (const [key, button] of entries) {
    if (disabled !== undefined) button.disabled = disabled;
    button.setAttribute('aria-pressed', String(key === current));
  }
}

export function bindStepper(
  minus: HTMLButtonElement,
  plus: HTMLButtonElement,
  onChange: (delta: number) => void,
): void {
  minus.addEventListener('click', () => onChange(-1));
  plus.addEventListener('click', () => onChange(1));
}

export function setRangeFill(input: HTMLInputElement, percent: number): void {
  const clamped = Math.min(100, Math.max(0, percent));
  input.style.setProperty('--range-fill', `${clamped.toFixed(2)}%`);
}

export interface DebouncedSlider {
  isPending(): boolean;
  isDragging(): boolean;
}

export interface DebouncedSliderOptions {
  delay: number;
  toPending: (raw: number) => number;
  commit: (value: number) => void;
  normalizeFlush?: (value: number) => number | null;
  retryDelay?: number;
  retryWhile?: () => boolean;
  onDrag?: (dragging: boolean) => void;
}

/**
 * Collapses the repeated slider "pending value + timer + flush on change" template.
 * `toPending` applies the local preview; `commit` sends the command.
 */
export function bindSliderDebounced(
  input: HTMLInputElement,
  options: DebouncedSliderOptions,
): DebouncedSlider {
  let pending: number | null = null;
  let timer: number | null = null;
  let dragging = false;
  const flush = (): void => {
    timer = null;
    if (pending === null) return;
    if (options.retryWhile?.()) {
      timer = window.setTimeout(flush, options.retryDelay ?? 40);
      return;
    }
    const next = pending;
    pending = null;
    options.commit(next);
  };
  const clearPending = (): void => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    pending = null;
  };
  if (options.normalizeFlush) {
    const normalizeFlush = options.normalizeFlush;
    input.addEventListener('change', () => {
      dragging = false;
      options.onDrag?.(false);
      const value = pending ?? Number(input.value);
      clearPending();
      const next = normalizeFlush(value);
      if (next !== null) options.commit(next);
    });
  }
  input.addEventListener('input', () => {
    dragging = true;
    options.onDrag?.(true);
    pending = options.toPending(Number(input.value));
    if (timer === null) timer = window.setTimeout(flush, options.delay);
  });
  return {
    isPending: () => pending !== null || timer !== null,
    isDragging: () => dragging,
  };
}
