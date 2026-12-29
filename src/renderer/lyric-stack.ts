import {
  LYRIC_BURST_FADE_MS,
  LYRIC_BURST_MAX_VISIBLE,
  LYRIC_BURST_TTL_MS,
} from '../shared/lyrics';

interface ActiveBurstItem {
  el: HTMLDivElement;
  fadeTimer: number | null;
  removeTimer: number | null;
}

export interface LyricStackOptions {
  maxVisible?: number;
  defaultTtlMs?: number;
  fadeMs?: number;
}

/**
 * Lightweight stacked lyric callout overlay (independent of `#speechBubble`).
 * Items stack upward from slot 0 (newest) by CSS `--stack-index`, evict the oldest when
 * exceeding `maxVisible`, fade out over the final `fadeMs` of their TTL, and self-remove.
 */
export class LyricStackController {
  private readonly container: HTMLElement;
  private readonly maxVisible: number;
  private readonly defaultTtlMs: number;
  private readonly fadeMs: number;
  private readonly items: ActiveBurstItem[] = [];
  private disposed = false;

  constructor(container: HTMLElement, options: LyricStackOptions = {}) {
    this.container = container;
    this.maxVisible = Math.max(1, Math.round(options.maxVisible ?? LYRIC_BURST_MAX_VISIBLE));
    this.defaultTtlMs = Math.max(100, Math.round(options.defaultTtlMs ?? LYRIC_BURST_TTL_MS));
    this.fadeMs = Math.max(0, Math.round(options.fadeMs ?? LYRIC_BURST_FADE_MS));
  }

  push(text: string, ttlMs?: number): void {
    if (this.disposed || !text) return;
    const life =
      typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs > 0
        ? Math.round(ttlMs)
        : this.defaultTtlMs;
    const fade = Math.min(this.fadeMs, life);

    while (this.items.length >= this.maxVisible) {
      this.removeItem(this.items[0]);
    }

    const el = document.createElement('div');
    el.className = 'lyric-burst-item is-pop';
    el.dataset.slot = '0';
    el.style.setProperty('--stack-index', '0');

    const pill = document.createElement('span');
    pill.className = 'lyric-burst-pill';
    pill.textContent = text;
    el.appendChild(pill);

    const item: ActiveBurstItem = { el, fadeTimer: null, removeTimer: null };
    this.items.push(item);
    this.container.appendChild(el);
    this.layout();

    const fadeDelay = Math.max(0, life - fade);
    if (fade > 0) {
      item.fadeTimer = window.setTimeout(() => {
        item.fadeTimer = null;
        item.el.classList.remove('is-pop');
        item.el.classList.add('is-leaving');
      }, fadeDelay);
    }
    item.removeTimer = window.setTimeout(() => {
      item.removeTimer = null;
      this.removeItem(item);
    }, life);
  }

  count(): number {
    return this.items.length;
  }

  clear(): void {
    while (this.items.length > 0) {
      const item = this.items.pop()!;
      this.clearItemTimers(item);
      item.el.remove();
    }
    this.container.replaceChildren();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
  }

  private removeItem(item: ActiveBurstItem): void {
    const idx = this.items.indexOf(item);
    if (idx < 0) return;
    this.items.splice(idx, 1);
    this.clearItemTimers(item);
    item.el.remove();
    this.layout();
  }

  private clearItemTimers(item: ActiveBurstItem): void {
    if (item.fadeTimer !== null) {
      window.clearTimeout(item.fadeTimer);
      item.fadeTimer = null;
    }
    if (item.removeTimer !== null) {
      window.clearTimeout(item.removeTimer);
      item.removeTimer = null;
    }
  }

  private layout(): void {
    const last = this.items.length - 1;
    for (let i = 0; i < this.items.length; i += 1) {
      const slot = last - i;
      const item = this.items[i];
      item.el.dataset.slot = String(slot);
      item.el.style.setProperty('--stack-index', String(slot));
    }
  }
}
