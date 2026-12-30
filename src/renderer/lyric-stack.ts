import {
  LYRIC_BURST_MAX_VISIBLE,
  LYRIC_BURST_TTL_MS,
} from '../shared/lyrics';

interface ActiveBurstItem {
  el: HTMLDivElement;
  removeTimer: number | null;
}

export interface LyricStackOptions {
  maxVisible?: number;
  defaultTtlMs?: number;
}

/**
 * Lightweight floating lyric callout overlay (independent of `#speechBubble`).
 * Each callout pops above the pig near the centre, drifts upward with a small random
 * horizontal offset / tilt, fades out over its TTL and self-removes. At most
 * `maxVisible` callouts live at once; the oldest is evicted when the cap is reached.
 */
export class LyricStackController {
  private readonly container: HTMLElement;
  private readonly maxVisible: number;
  private readonly defaultTtlMs: number;
  private readonly items: ActiveBurstItem[] = [];
  private disposed = false;

  constructor(container: HTMLElement, options: LyricStackOptions = {}) {
    this.container = container;
    this.maxVisible = Math.max(1, Math.round(options.maxVisible ?? LYRIC_BURST_MAX_VISIBLE));
    this.defaultTtlMs = Math.max(100, Math.round(options.defaultTtlMs ?? LYRIC_BURST_TTL_MS));
  }

  push(text: string, ttlMs?: number): void {
    if (this.disposed || !text) return;
    const life =
      typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs > 0
        ? Math.round(ttlMs)
        : this.defaultTtlMs;

    while (this.items.length >= this.maxVisible) {
      this.removeItem(this.items[0]);
    }

    const el = document.createElement('div');
    el.className = 'lyric-burst-item';
    el.style.setProperty('--lb-ttl', `${life}ms`);
    el.style.setProperty('--lb-dx', `${((Math.random() * 2 - 1) * 14).toFixed(1)}px`);
    el.style.setProperty('--lb-rot', `${((Math.random() * 2 - 1) * 4).toFixed(1)}deg`);

    const pill = document.createElement('span');
    pill.className = 'lyric-burst-pill';
    pill.textContent = text;
    el.appendChild(pill);

    const item: ActiveBurstItem = { el, removeTimer: null };
    this.items.push(item);
    this.container.appendChild(el);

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
      this.clearItemTimer(item);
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
    this.clearItemTimer(item);
    item.el.remove();
  }

  private clearItemTimer(item: ActiveBurstItem): void {
    if (item.removeTimer !== null) {
      window.clearTimeout(item.removeTimer);
      item.removeTimer = null;
    }
  }
}
