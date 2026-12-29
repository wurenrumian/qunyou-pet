/**
 * Lightweight, zero-dependency themed custom select (combobox + fixed listbox).
 *
 * Replaces native `<select>` elements in the settings panel so light/dark theme tokens,
 * option grouping, keyboard navigation, and overflow-safe positioning work consistently.
 */

export interface CustomSelectOption {
  value: string;
  label: string;
  /** Optional shorter/different text shown on the closed trigger button. */
  triggerLabel?: string;
}

export interface CustomSelectGroup {
  /** Omit or leave empty for ungrouped top-level options. */
  label?: string;
  options: CustomSelectOption[];
}

export interface CustomSelectConfig {
  /** Existing trigger `<button>` to enhance; created automatically if omitted. */
  trigger?: HTMLButtonElement;
  className?: string;
  ariaLabel: string;
  groups: CustomSelectGroup[];
  value: string;
  disabled?: boolean;
  /** Optional minimum width (px) for the floating listbox. */
  minMenuWidth?: number;
  /** Optional maximum width (px) for the floating listbox. */
  maxMenuWidth?: number;
  /** Optional dataset attributes to stamp onto the trigger button. */
  dataset?: Record<string, string>;
  onChange?: (value: string) => void;
}

export interface CustomSelectInstance {
  readonly element: HTMLButtonElement;
  getValue(): string;
  setValue(value: string): void;
  setGroups(groups: CustomSelectGroup[]): void;
  setDisabled(disabled: boolean): void;
  open(): void;
  close(restoreFocus?: boolean): void;
}

const CHEVRON_SVG =
  '<svg class="custom-select-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>';

const CHECK_SVG =
  '<svg class="custom-select-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5"/></svg>';

const VIEWPORT_PAD = 8;
const POPUP_GAP = 4;
const POPUP_MAX_HEIGHT = 260;

let idCounter = 0;

interface ActivePopupState {
  instance: CustomSelectInstance;
  trigger: HTMLButtonElement;
  popup: HTMLDivElement;
  optionEls: HTMLButtonElement[];
  optionValues: string[];
  activeIndex: number;
  cleanup: () => void;
}

let activePopup: ActivePopupState | null = null;

function flattenOptions(groups: CustomSelectGroup[]): CustomSelectOption[] {
  const out: CustomSelectOption[] = [];
  for (const group of groups) {
    for (const option of group.options) out.push(option);
  }
  return out;
}

function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

export function closeActiveCustomSelect(restoreFocus = false): void {
  if (!activePopup) return;
  const current = activePopup;
  activePopup = null;
  current.cleanup();
  current.popup.remove();
  current.trigger.setAttribute('aria-expanded', 'false');
  current.trigger.removeAttribute('aria-activedescendant');
  current.trigger.classList.remove('is-open');
  if (restoreFocus && current.trigger.isConnected) {
    current.trigger.focus({ preventScroll: true });
  }
}

function setActiveOption(state: ActivePopupState, index: number, scrollIntoView: boolean): void {
  const count = state.optionEls.length;
  if (count === 0) {
    state.activeIndex = -1;
    state.trigger.removeAttribute('aria-activedescendant');
    return;
  }
  const wrapped = ((index % count) + count) % count;
  if (state.activeIndex >= 0 && state.activeIndex < count) {
    state.optionEls[state.activeIndex]?.classList.remove('is-active');
  }
  state.activeIndex = wrapped;
  const target = state.optionEls[wrapped];
  if (!target) return;
  target.classList.add('is-active');
  state.trigger.setAttribute('aria-activedescendant', target.id);
  if (scrollIntoView) {
    target.scrollIntoView({ block: 'nearest' });
  }
}

function positionPopup(
  trigger: HTMLButtonElement,
  popup: HTMLDivElement,
  minMenuWidth?: number,
  maxMenuWidth?: number,
): void {
  const rect = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxAllowedWidth = Math.max(80, vw - VIEWPORT_PAD * 2);

  popup.style.minWidth = `${Math.min(maxAllowedWidth, Math.max(rect.width, minMenuWidth ?? 0))}px`;
  if (maxMenuWidth !== undefined) {
    popup.style.maxWidth = `${Math.min(maxAllowedWidth, maxMenuWidth)}px`;
  } else {
    popup.style.maxWidth = `${maxAllowedWidth}px`;
  }
  popup.style.maxHeight = `${POPUP_MAX_HEIGHT}px`;
  popup.style.left = '0px';
  popup.style.top = '0px';

  // Measure natural content size (offset* ignores CSS entry transforms) before choosing placement direction.
  const naturalHeight = Math.min(POPUP_MAX_HEIGHT, popup.scrollHeight + 2);
  const measuredWidth = Math.min(maxAllowedWidth, Math.ceil(popup.offsetWidth));

  const spaceBelow = Math.max(0, vh - rect.bottom - POPUP_GAP - VIEWPORT_PAD);
  const spaceAbove = Math.max(0, rect.top - POPUP_GAP - VIEWPORT_PAD);

  let openUp = false;
  if (naturalHeight <= spaceBelow) {
    openUp = false;
  } else if (naturalHeight <= spaceAbove) {
    openUp = true;
  } else {
    openUp = spaceAbove > spaceBelow;
  }

  const availableHeight = openUp ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(48, Math.min(POPUP_MAX_HEIGHT, Math.floor(availableHeight)));
  popup.style.maxHeight = `${maxHeight}px`;
  popup.dataset.placement = openUp ? 'top' : 'bottom';

  const finalHeight = Math.min(maxHeight, Math.ceil(popup.offsetHeight));
  let left = rect.left;
  if (left + measuredWidth > vw - VIEWPORT_PAD) {
    left = vw - VIEWPORT_PAD - measuredWidth;
  }
  left = Math.max(VIEWPORT_PAD, left);

  let top = openUp ? rect.top - POPUP_GAP - finalHeight : rect.bottom + POPUP_GAP;
  top = Math.max(VIEWPORT_PAD, Math.min(vh - VIEWPORT_PAD - finalHeight, top));

  popup.style.left = `${Math.round(left)}px`;
  popup.style.top = `${Math.round(top)}px`;
}

export function createCustomSelect(config: CustomSelectConfig): CustomSelectInstance {
  const trigger = config.trigger ?? document.createElement('button');
  trigger.type = 'button';
  trigger.classList.add('custom-select-trigger');
  if (config.className) {
    for (const token of config.className.split(/\s+/)) {
      if (token) trigger.classList.add(token);
    }
  }
  if (config.dataset) {
    for (const [key, val] of Object.entries(config.dataset)) {
      trigger.dataset[key] = val;
    }
  }

  const listboxId = nextId('custom-select-list');
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', listboxId);
  trigger.setAttribute('aria-label', config.ariaLabel);

  const labelEl = document.createElement('span');
  labelEl.className = 'custom-select-label';
  const chevronWrap = document.createElement('span');
  chevronWrap.className = 'custom-select-arrow';
  chevronWrap.setAttribute('aria-hidden', 'true');
  chevronWrap.innerHTML = CHEVRON_SVG;
  trigger.replaceChildren(labelEl, chevronWrap);

  let groups: CustomSelectGroup[] = config.groups;
  let currentValue = config.value;
  let onChange = config.onChange;

  function syncTrigger(): void {
    const flat = flattenOptions(groups);
    const matched = flat.find((opt) => opt.value === currentValue) ?? flat[0];
    if (matched) {
      currentValue = matched.value;
      labelEl.textContent = matched.triggerLabel ?? matched.label;
      trigger.title = matched.triggerLabel ?? matched.label;
    } else {
      currentValue = '';
      labelEl.textContent = '';
      trigger.title = '';
    }
    trigger.dataset.value = currentValue;
  }

  function commitValue(nextValue: string): void {
    const changed = nextValue !== currentValue;
    currentValue = nextValue;
    syncTrigger();
    closeActiveCustomSelect(true);
    if (changed) onChange?.(nextValue);
  }

  function openMenu(preferEdge?: 'first' | 'last'): void {
    if (trigger.disabled) return;
    const flat = flattenOptions(groups);
    if (flat.length === 0) return;
    closeActiveCustomSelect(false);
    if (document.activeElement !== trigger) {
      trigger.focus({ preventScroll: true });
    }

    const popup = document.createElement('div');
    popup.id = listboxId;
    popup.className = 'custom-select-popup';
    popup.setAttribute('role', 'listbox');
    popup.setAttribute('aria-label', config.ariaLabel);
    popup.tabIndex = -1;

    const optionEls: HTMLButtonElement[] = [];
    const optionValues: string[] = [];

    for (const group of groups) {
      if (group.options.length === 0) continue;
      let container: HTMLElement = popup;
      if (group.label) {
        const groupEl = document.createElement('div');
        groupEl.className = 'custom-select-group';
        groupEl.setAttribute('role', 'group');
        const headId = nextId('custom-select-group');
        groupEl.setAttribute('aria-labelledby', headId);
        const head = document.createElement('div');
        head.id = headId;
        head.className = 'custom-select-group-label';
        head.setAttribute('role', 'presentation');
        head.textContent = group.label;
        groupEl.appendChild(head);
        popup.appendChild(groupEl);
        container = groupEl;
      }
      for (const option of group.options) {
        const optionIndex = optionEls.length;
        const optEl = document.createElement('button');
        optEl.type = 'button';
        optEl.id = nextId('custom-select-opt');
        optEl.className = 'custom-select-option';
        optEl.setAttribute('role', 'option');
        const selected = option.value === currentValue;
        optEl.setAttribute('aria-selected', String(selected));
        optEl.dataset.value = option.value;
        optEl.tabIndex = -1;
        if (selected) optEl.classList.add('is-selected');

        const textSpan = document.createElement('span');
        textSpan.className = 'custom-select-option-label';
        textSpan.textContent = option.label;
        const checkSpan = document.createElement('span');
        checkSpan.className = 'custom-select-option-check';
        checkSpan.setAttribute('aria-hidden', 'true');
        checkSpan.innerHTML = CHECK_SVG;

        optEl.append(textSpan, checkSpan);
        optEl.addEventListener('pointerenter', () => {
          if (activePopup && activePopup.popup === popup) {
            setActiveOption(activePopup, optionIndex, false);
          }
        });
        optEl.addEventListener('click', (event) => {
          event.stopPropagation();
          commitValue(option.value);
        });
        container.appendChild(optEl);
        optionEls.push(optEl);
        optionValues.push(option.value);
      }
    }

    // Prevent clicking inside the popup from stealing focus prematurely before click fires.
    popup.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      event.preventDefault();
    });

    const onDocPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (target && (popup.contains(target) || trigger.contains(target))) return;
      closeActiveCustomSelect(false);
    };

    const onDocScroll = (event: Event): void => {
      const target = event.target as Node | null;
      if (target && popup.contains(target)) return;
      closeActiveCustomSelect(false);
    };

    const onWindowBlur = (): void => {
      closeActiveCustomSelect(false);
    };

    const onWindowResize = (): void => {
      closeActiveCustomSelect(false);
    };

    const onDocKeyDown = (event: KeyboardEvent): void => {
      if (!activePopup || activePopup.popup !== popup) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeActiveCustomSelect(true);
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        setActiveOption(activePopup, activePopup.activeIndex + 1, true);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        setActiveOption(activePopup, activePopup.activeIndex - 1, true);
        return;
      }
      if (event.key === 'Home') {
        event.preventDefault();
        event.stopPropagation();
        setActiveOption(activePopup, 0, true);
        return;
      }
      if (event.key === 'End') {
        event.preventDefault();
        event.stopPropagation();
        setActiveOption(activePopup, activePopup.optionEls.length - 1, true);
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        const val = activePopup.optionValues[activePopup.activeIndex];
        if (val !== undefined) commitValue(val);
        else closeActiveCustomSelect(true);
        return;
      }
      if (event.key === 'Tab') {
        closeActiveCustomSelect(false);
      }
    };

    // Close automatically if any ancestor panel/tab becomes hidden.
    const observers: MutationObserver[] = [];
    let ancestor: HTMLElement | null = trigger;
    while (ancestor) {
      const currentAncestor = ancestor;
      const obs = new MutationObserver(() => {
        if (!trigger.isConnected || currentAncestor.hidden) {
          closeActiveCustomSelect(false);
        }
      });
      obs.observe(currentAncestor, { attributes: true, attributeFilter: ['hidden'] });
      observers.push(obs);
      ancestor = ancestor.parentElement;
    }

    const cleanup = (): void => {
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      document.removeEventListener('scroll', onDocScroll, true);
      document.removeEventListener('keydown', onDocKeyDown, true);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onWindowResize);
      for (const obs of observers) obs.disconnect();
    };

    document.body.appendChild(popup);
    positionPopup(trigger, popup, config.minMenuWidth, config.maxMenuWidth);
    trigger.setAttribute('aria-expanded', 'true');
    trigger.classList.add('is-open');

    const selectedIdx = optionValues.indexOf(currentValue);
    const initialIdx =
      selectedIdx >= 0
        ? selectedIdx
        : preferEdge === 'last'
          ? optionEls.length - 1
          : 0;

    const popupState: ActivePopupState = {
      instance,
      trigger,
      popup,
      optionEls,
      optionValues,
      activeIndex: -1,
      cleanup,
    };
    activePopup = popupState;
    setActiveOption(popupState, initialIdx, true);

    // Animate in after initial layout so positioning is never skewed by transform.
    requestAnimationFrame(() => {
      if (activePopup === popupState) {
        popup.classList.add('is-visible');
      }
    });

    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('scroll', onDocScroll, true);
    document.addEventListener('keydown', onDocKeyDown, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onWindowResize);
  }

  const instance: CustomSelectInstance = {
    element: trigger,
    getValue: () => currentValue,
    setValue(next: string) {
      currentValue = next;
      syncTrigger();
    },
    setGroups(nextGroups: CustomSelectGroup[]) {
      groups = nextGroups;
      syncTrigger();
    },
    setDisabled(disabled: boolean) {
      trigger.disabled = disabled;
      if (disabled && activePopup?.instance === instance) {
        closeActiveCustomSelect(false);
      }
    },
    open() {
      openMenu();
    },
    close(restoreFocus = false) {
      if (activePopup?.instance === instance) {
        closeActiveCustomSelect(restoreFocus);
      }
    },
  };

  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    if (activePopup?.instance === instance) {
      closeActiveCustomSelect(true);
    } else {
      openMenu();
    }
  });

  trigger.addEventListener('keydown', (event) => {
    if (activePopup?.instance === instance) return;
    if (
      event.key === 'Enter' ||
      event.key === ' ' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp'
    ) {
      event.preventDefault();
      event.stopPropagation();
      openMenu(event.key === 'ArrowUp' ? 'last' : 'first');
    }
  });

  if (config.disabled !== undefined) trigger.disabled = config.disabled;
  syncTrigger();
  return instance;
}
