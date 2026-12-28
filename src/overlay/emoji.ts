/**
 * Bundled Microsoft Fluent Emoji (3D, MIT) image loader for effect-critical overlay emojis.
 * Falls back cleanly to the matching system emoji glyph if a local PNG fails to load.
 */

export type BundledEmojiId = 'fire' | 'candle' | 'hand_splayed' | 'loudly_crying';

const EMOJI_ASSETS: Record<BundledEmojiId, { file: string; fallback: string }> = {
  fire: { file: 'fire.png', fallback: '🔥' },
  candle: { file: 'candle.png', fallback: '🕯️' },
  hand_splayed: { file: 'hand_splayed.png', fallback: '🖐️' },
  loudly_crying: { file: 'loudly_crying.png', fallback: '😭' },
};

const resolvedUrls: Partial<Record<BundledEmojiId, string>> = {};
const failedIds = new Set<BundledEmojiId>();
let preloaded = false;

export function bundledEmojiUrl(id: BundledEmojiId): string {
  const cached = resolvedUrls[id];
  if (cached) return cached;
  const url = new URL(`../../assets/emoji/${EMOJI_ASSETS[id].file}`, window.location.href).href;
  resolvedUrls[id] = url;
  return url;
}

/** Warm the browser image cache once per overlay window so effects never pop in blank. */
export function preloadBundledEmojis(): void {
  if (preloaded) return;
  preloaded = true;
  for (const id of Object.keys(EMOJI_ASSETS) as BundledEmojiId[]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = bundledEmojiUrl(id);
  }
}

/**
 * Create an `<img>` for a bundled Fluent 3D emoji with automatic system-emoji text fallback
 * if the image fails to load for any reason.
 */
export function createBundledEmojiNode(id: BundledEmojiId, className: string): HTMLElement {
  const fallbackText = EMOJI_ASSETS[id].fallback;
  if (failedIds.has(id)) {
    const span = document.createElement('span');
    span.className = `${className} emoji-fallback`;
    span.textContent = fallbackText;
    span.setAttribute('aria-hidden', 'true');
    return span;
  }
  const img = document.createElement('img');
  img.className = `${className} emoji-img`;
  img.src = bundledEmojiUrl(id);
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.setAttribute('aria-hidden', 'true');
  img.addEventListener(
    'error',
    () => {
      failedIds.add(id);
      if (!img.isConnected) return;
      const span = document.createElement('span');
      span.className = `${className} emoji-fallback`;
      span.textContent = fallbackText;
      span.setAttribute('aria-hidden', 'true');
      img.replaceWith(span);
    },
    { once: true },
  );
  return img;
}
