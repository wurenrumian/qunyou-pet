/**
 * Drag-and-drop feeding for the pet window.
 *
 * External drags (Windows Explorer, browsers, other apps) land on the pig's head zone;
 * this module owns the drop-zone hit test, safe DataTransfer extraction/validation,
 * the hover highlight + hint and the gentle rejection note. The actual nibble animation
 * and morsel rendering stay in renderer.ts so they share the existing feed cleanup path.
 */

/** Max characters fed from a text drop (code points, beyond this the text is truncated with a notice). */
export const MAX_TEXT_CHARS = 200;
/** Max image payload (file size or decoded data URL bytes). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_SIDE = 2048;
export const MAX_IMAGE_PIXELS = MAX_IMAGE_SIDE * MAX_IMAGE_SIDE;
const MAX_HTML_CHARS = 1_500_000;
const MAX_DATA_URL_CHARS = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 512;
const THUMB_MAX = 112;

/** Morsel nibble timeline, compressed from the 2940ms sweet-potato feed animation. */
export const DRAG_FEED_MS = 1900;
const FEED_WALK_MS = 520;
const FEED_BITE_MS = 500;
const FEED_BITE_COUNT = 4;
const FEED_CHOMP_U = 0.42;
const FEED_RETURN_MS = 420;
const FEED_TOTAL_MS = FEED_WALK_MS + FEED_BITE_COUNT * FEED_BITE_MS + FEED_RETURN_MS;

/** Head drop ellipse, in unscaled 220px stage coordinates (unmirrored pig faces left). */
const HEAD = { cx: 76, cy: 112, rx: 50, ry: 48 } as const;
const STAGE_SIZE = 220;

export type DragFeedPipeline = 'text' | 'image';

export type DragFeedPayload =
  | { kind: 'text'; text: string; truncated: boolean; originalLength: number }
  | { kind: 'image'; dataUrl: string; width: number; height: number; name?: string };

export type DragFeedFailureReason = 'unsupported' | 'too-large' | 'unreadable' | 'empty';

export interface DragFeedFailure {
  reason: DragFeedFailureReason;
  message: string;
}

export type DragFeedResult =
  | { ok: true; payload: DragFeedPayload; notice?: string }
  | { ok: false; failure: DragFeedFailure };

const fail = (reason: DragFeedFailureReason, message: string): DragFeedResult => ({
  ok: false,
  failure: { reason, message },
});

const SUPPORTED_IMAGE_MIMES: Record<string, true> = {
  'image/png': true,
  'image/jpeg': true,
  'image/jpg': true,
  'image/gif': true,
  'image/webp': true,
  'image/bmp': true,
  'image/avif': true,
};
const isSupportedImageMime = (mime: string): boolean => SUPPORTED_IMAGE_MIMES[mime] === true;

const MSG_UNSUPPORTED_FILE = '这个文件小猪啃不动，喂我图片或文字吧';
const MSG_UNSUPPORTED_FORMAT = '这种图片格式小猪啃不动，换张常见图片吧';
const MSG_TOO_LARGE = '图片太大啦，换张小一点的吧';
const MSG_UNREADABLE = '这张图片打不开，换一张试试吧';
const MSG_EMPTY = '没有拖到文字或图片，小猪没吃到东西';

/* ---------- Drop-zone geometry ---------- */

export interface HeadPointOptions {
  mirrored: boolean;
  /** Side-docked peek window: only the head/front is visible, so the whole peek responds. */
  docked: boolean;
  /** Stage scale (window CSS pixels per 220px stage pixel). */
  scale: number;
}

export function isHeadDropPoint(clientX: number, clientY: number, opts: HeadPointOptions): boolean {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return false;
  const scale = opts.scale > 0 ? opts.scale : 1;
  if (opts.docked) return true;
  const x = clientX / scale;
  const y = clientY / scale;
  const cx = opts.mirrored ? STAGE_SIZE - HEAD.cx : HEAD.cx;
  const dx = x - cx;
  const dy = y - HEAD.cy;
  return (dx * dx) / (HEAD.rx * HEAD.rx) + (dy * dy) / (HEAD.ry * HEAD.ry) <= 1;
}

/** Centre of the head zone in window CSS pixels, used to place the hover hint. */
export function headZoneCenter(opts: HeadPointOptions): { x: number; y: number } {
  const scale = opts.scale > 0 ? opts.scale : 1;
  if (opts.docked) return { x: window.innerWidth / 2, y: 24 };
  return {
    x: (opts.mirrored ? STAGE_SIZE - HEAD.cx : HEAD.cx) * scale,
    y: HEAD.cy * scale,
  };
}

/* ---------- Text ---------- */

function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function limitFeedText(raw: string): { text: string; truncated: boolean; originalLength: number } {
  const normalized = normalizeText(raw);
  const points = Array.from(normalized);
  if (points.length <= MAX_TEXT_CHARS) {
    return { text: normalized, truncated: false, originalLength: points.length };
  }
  return {
    text: `${points.slice(0, MAX_TEXT_CHARS).join('').trimEnd()}…`,
    truncated: true,
    originalLength: points.length,
  };
}

function textResult(raw: string): DragFeedResult {
  const limited = limitFeedText(raw);
  if (!limited.text) return fail('empty', MSG_EMPTY);
  return {
    ok: true,
    payload: { kind: 'text', ...limited },
    notice: limited.truncated ? `太长啦，只啃了前 ${MAX_TEXT_CHARS} 字` : undefined,
  };
}

export interface HtmlContent {
  text: string;
  /** First inline `data:image/...` <img> src, if any. Remote/blob/file images are not fetched. */
  imageDataUrl: string | null;
  imageAlt: string;
}

export function extractHtmlContent(html: string): HtmlContent {
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(html, 'text/html');
  } catch {
    return { text: '', imageDataUrl: null, imageAlt: '' };
  }
  for (const node of doc.querySelectorAll('script, style, noscript, template')) node.remove();
  let imageDataUrl: string | null = null;
  let imageAlt = '';
  for (const img of doc.querySelectorAll('img')) {
    const src = (img.getAttribute('src') ?? '').trim();
    const alt = (img.getAttribute('alt') ?? '').trim();
    if (!imageDataUrl && /^data:image\//i.test(src)) {
      imageDataUrl = src;
      imageAlt = alt;
      break;
    }
    if (!imageAlt && alt) imageAlt = alt;
  }
  const text = (doc.body?.textContent ?? '').trim();
  return { text, imageDataUrl, imageAlt };
}

/* ---------- Image probing / validation ---------- */

function u16be(b: Uint8Array, i: number): number {
  return (b[i] << 8) | b[i + 1];
}
function u16le(b: Uint8Array, i: number): number {
  return b[i] | (b[i + 1] << 8);
}
function u32be(b: Uint8Array, i: number): number {
  return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
}
function u32le(b: Uint8Array, i: number): number {
  return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
}
function ascii(b: Uint8Array, i: number, len: number): string {
  let out = '';
  for (let k = 0; k < len && i + k < b.length; k += 1) out += String.fromCharCode(b[i + k]);
  return out;
}

export interface ImageProbe {
  mime: string | null;
  width: number | null;
  height: number | null;
}

/** Detect the image format from magic bytes and (for common raster formats) read its dimensions. */
export function probeImage(bytes: Uint8Array): ImageProbe {
  // PNG
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', width: u32be(bytes, 16), height: u32be(bytes, 20) };
  }
  // GIF
  if (bytes.length >= 10 && (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a')) {
    return { mime: 'image/gif', width: u16le(bytes, 6), height: u16le(bytes, 8) };
  }
  // BMP
  if (bytes.length >= 26 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    const width = u32le(bytes, 18) | 0;
    const heightRaw = u32le(bytes, 22) | 0;
    return { mime: 'image/bmp', width: Math.abs(width), height: Math.abs(heightRaw) };
  }
  // WEBP
  if (bytes.length >= 16 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === 'VP8X' && bytes.length >= 30) {
      const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return { mime: 'image/webp', width: w, height: h };
    }
    if (chunk === 'VP8 ' && bytes.length >= 30) {
      return {
        mime: 'image/webp',
        width: u16le(bytes, 26) & 0x3fff,
        height: u16le(bytes, 28) & 0x3fff,
      };
    }
    if (chunk === 'VP8L' && bytes.length >= 25) {
      const bits = u32le(bytes, 21);
      return {
        mime: 'image/webp',
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    return { mime: 'image/webp', width: null, height: null };
  }
  // JPEG: scan markers for a Start Of Frame segment.
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 3 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = bytes[i + 1];
      i += 2;
      if (marker === 0xff) {
        i -= 1;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (marker === 0xd9 || marker === 0xda) break;
      if (i + 1 >= bytes.length) break;
      const len = u16be(bytes, i);
      if (len < 2) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && i + 7 < bytes.length) {
        return { mime: 'image/jpeg', height: u16be(bytes, i + 3), width: u16be(bytes, i + 5) };
      }
      i += len;
    }
    return { mime: 'image/jpeg', width: null, height: null };
  }
  // AVIF (ISO BMFF ftyp brand)
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === 'ftyp') {
    const brand = ascii(bytes, 8, 4);
    if (brand === 'avif' || brand === 'avis') {
      return { mime: 'image/avif', width: null, height: null };
    }
    // Some AVIF files list major brand mif1 with avif compatible brand later.
    if (brand === 'mif1' && ascii(bytes, 0, Math.min(bytes.length, 64)).includes('avif')) {
      return { mime: 'image/avif', width: null, height: null };
    }
  }
  return { mime: null, width: null, height: null };
}

function decodeBase64(body: string): Uint8Array | null {
  try {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

interface ParsedDataUrl {
  mime: string;
  bytes: Uint8Array;
}

export function parseImageDataUrl(url: string): ParsedDataUrl | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!/^data:/i.test(trimmed)) return null;
  const comma = trimmed.indexOf(',');
  if (comma < 0) return null;
  const header = trimmed.slice(5, comma);
  const parts = header.split(';');
  const mime = (parts[0] ?? '').trim().toLowerCase();
  if (!mime.startsWith('image/')) return null;
  const isBase64 = parts.slice(1).some((part) => part.trim().toLowerCase() === 'base64');
  if (!isBase64) return null;
  const body = trimmed.slice(comma + 1);
  if (body.length === 0 || body.length > MAX_DATA_URL_CHARS) return null;
  const bytes = decodeBase64(body.replace(/\s+/g, ''));
  if (!bytes || bytes.length === 0) return null;
  return { mime, bytes };
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  const { promise, resolve, reject } = Promise.withResolvers<HTMLImageElement>();
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('decode failed'));
  img.src = src;
  return promise;
}

function withinLimits(width: number, height: number): boolean {
  return (
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0 &&
    width <= MAX_IMAGE_SIDE &&
    height <= MAX_IMAGE_SIDE &&
    width * height <= MAX_IMAGE_PIXELS
  );
}

async function prepareImage(
  bytes: Uint8Array,
  declaredMime: string,
  name?: string,
): Promise<DragFeedResult> {
  const normalizedMime = declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
  if (!isSupportedImageMime(declaredMime) && !isSupportedImageMime(normalizedMime)) {
    return fail('unsupported', MSG_UNSUPPORTED_FORMAT);
  }
  if (bytes.length > MAX_IMAGE_BYTES) return fail('too-large', MSG_TOO_LARGE);
  const probed = probeImage(bytes);
  if (probed.width !== null && probed.height !== null && !withinLimits(probed.width, probed.height)) {
    return fail('too-large', MSG_TOO_LARGE);
  }
  let img: HTMLImageElement;
  try {
    img = await loadImageElement(bytesToDataUrl(bytes, normalizedMime));
  } catch {
    return fail('unreadable', MSG_UNREADABLE);
  }
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (width <= 0 || height <= 0) return fail('unreadable', MSG_UNREADABLE);
  if (!withinLimits(width, height)) return fail('too-large', MSG_TOO_LARGE);
  let thumb: string;
  try {
    const ratio = Math.min(1, THUMB_MAX / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    thumb = canvas.toDataURL('image/png');
  } catch {
    return fail('unreadable', MSG_UNREADABLE);
  }
  if (!thumb.startsWith('data:image/png;base64,') || thumb.length > 400_000) {
    return fail('unreadable', MSG_UNREADABLE);
  }
  return {
    ok: true,
    payload: { kind: 'image', dataUrl: thumb, width, height, name },
  };
}

type FileFailure = Extract<DragFeedResult, { ok: false }>;

async function prepareImageFile(file: File): Promise<DragFeedResult | null> {
  const declared = (file.type || '').toLowerCase();
  const name = file.name || undefined;
  if (file.size === 0) {
    return declared.startsWith('image/') ? fail('unreadable', MSG_UNREADABLE) : null;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return declared.startsWith('image/') ? fail('too-large', MSG_TOO_LARGE) : null;
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return declared.startsWith('image/') ? fail('unreadable', MSG_UNREADABLE) : null;
  }
  if (bytes.length > MAX_IMAGE_BYTES) return fail('too-large', MSG_TOO_LARGE);
  const probed = probeImage(bytes);
  const mime = probed.mime ?? (isSupportedImageMime(declared) ? declared : null);
  if (!mime) {
    return declared.startsWith('image/') ? fail('unsupported', MSG_UNSUPPORTED_FORMAT) : null;
  }
  return prepareImage(bytes, mime, name);
}

interface TransferSnapshot {
  files: File[];
  html: string;
  plain: string;
  hasFilesType: boolean;
}

function snapshotTransfer(data: DataTransfer): TransferSnapshot {
  let files: File[] = [];
  try {
    files = Array.from(data.files ?? []);
  } catch {
    files = [];
  }
  const read = (type: string): string => {
    try {
      return data.getData(type) ?? '';
    } catch {
      return '';
    }
  };
  let hasFilesType = false;
  try {
    hasFilesType = Array.from(data.types ?? []).includes('Files');
  } catch {
    hasFilesType = files.length > 0;
  }
  return { files, html: read('text/html'), plain: read('text/plain'), hasFilesType };
}

/**
 * Extract a feed payload from a drop's DataTransfer.
 *
 * Priority: supported image file(s) > inline data-URL image from text/html > text/plain >
 * text (or img alt) extracted from text/html. Never rejects; failures carry a gentle message.
 */
export async function extractFeedPayload(data: DataTransfer): Promise<DragFeedResult> {
  // Snapshot synchronously: the OS clears DataTransfer once the drop event returns.
  let snapshot: TransferSnapshot;
  try {
    snapshot = snapshotTransfer(data);
  } catch {
    return fail('empty', MSG_EMPTY);
  }
  try {
    if (snapshot.files.length > 0) {
      let sawImage = false;
      let lastImageFailure: FileFailure | null = null;
      for (const file of snapshot.files) {
        const declared = (file.type || '').toLowerCase();
        const result = await prepareImageFile(file);
        if (result === null) continue;
        if (result.ok) return result;
        sawImage = true;
        lastImageFailure = result;
        if (declared.startsWith('image/')) {
          // keep scanning: a later valid image can still be fed
        }
      }
      if (sawImage && lastImageFailure) return lastImageFailure;
      return fail('unsupported', MSG_UNSUPPORTED_FILE);
    }

    let html = snapshot.html;
    let htmlTooLarge = false;
    if (html.length > MAX_HTML_CHARS) {
      htmlTooLarge = true;
      html = '';
    }
    const parsedHtml = html ? extractHtmlContent(html) : { text: '', imageDataUrl: null, imageAlt: '' };

    if (parsedHtml.imageDataUrl) {
      const hasTextFallback = Boolean(snapshot.plain.trim() || parsedHtml.text || parsedHtml.imageAlt);
      if (parsedHtml.imageDataUrl.length <= MAX_DATA_URL_CHARS) {
        const parsed = parseImageDataUrl(parsedHtml.imageDataUrl);
        if (parsed) {
          if (!isSupportedImageMime(parsed.mime)) {
            if (!hasTextFallback) return fail('unsupported', MSG_UNSUPPORTED_FORMAT);
          } else {
            const prepared = await prepareImage(parsed.bytes, parsed.mime);
            if (prepared.ok) return prepared;
            if (!hasTextFallback) return prepared;
          }
        } else if (!hasTextFallback) {
          return fail('unreadable', MSG_UNREADABLE);
        }
      } else if (!hasTextFallback) {
        return fail('too-large', MSG_TOO_LARGE);
      }
    }

    const plainText = normalizeText(snapshot.plain);
    if (plainText) return textResult(plainText);

    const htmlText = normalizeText(parsedHtml.text) || normalizeText(parsedHtml.imageAlt);
    if (htmlText) return textResult(htmlText);

    if (htmlTooLarge) return fail('too-large', '太大啦，换小段文字或图片吧');
    if (snapshot.html || snapshot.hasFilesType) {
      return fail('unsupported', '这个内容小猪啃不动，换段文字或图片吧');
    }
    return fail('empty', MSG_EMPTY);
  } catch {
    return fail('unreadable', '这个小猪啃不动，换段文字或图片吧');
  }
}

/* ---------- Morsel DOM + frames ---------- */

export function buildMorselElement(payload: DragFeedPayload, mirrored: boolean): HTMLElement {
  const el = document.createElement('div');
  el.className = `feed-morsel feed-morsel-${payload.kind}${mirrored ? ' mirrored' : ''}`;
  el.dataset.kind = payload.kind;
  if (payload.kind === 'text') {
    const text = document.createElement('span');
    text.className = 'feed-morsel-text';
    // User text is always rendered as text, never as markup.
    text.textContent = payload.text;
    el.appendChild(text);
  } else {
    const img = document.createElement('img');
    img.className = 'feed-morsel-img';
    img.alt = '';
    img.draggable = false;
    img.src = payload.dataUrl;
    el.appendChild(img);
  }
  return el;
}

/** Pop-in, four chomps shrinking toward the mouth, then swallow/fade. Offsets match buildFeedFrames. */
export function buildMorselFrames(): Keyframe[] {
  const frames: Keyframe[] = [];
  const push = (tMs: number, transform: string, opacity: number): void => {
    const offset = Math.min(1, Math.max(0, tMs / FEED_TOTAL_MS));
    const last = frames[frames.length - 1];
    if (last && offset <= (last.offset as number)) return;
    frames.push({ offset, transform, opacity });
  };
  push(0, 'scale(0.22) translateY(10px) rotate(-12deg)', 0);
  push(140, 'scale(1.08) translateY(-2px) rotate(5deg)', 1);
  push(230, 'scale(1) translateY(0) rotate(0deg)', 1);
  for (let k = 0; k < FEED_BITE_COUNT; k += 1) {
    const chompAt = FEED_WALK_MS + (k + FEED_CHOMP_U) * FEED_BITE_MS;
    const before = 1 - k / FEED_BITE_COUNT;
    const after = 1 - (k + 1) / FEED_BITE_COUNT;
    const wobble = k % 2 === 0 ? 6 : -6;
    push(chompAt - 90, `scale(${(before * 1.04).toFixed(3)}) rotate(${wobble}deg)`, 1);
    push(chompAt, `scale(${Math.max(0.08, after * 0.92).toFixed(3)}) rotate(${-wobble}deg)`, 1);
    if (k === FEED_BITE_COUNT - 1) {
      push(chompAt + 70, 'scale(0.03) rotate(8deg)', 0);
    } else {
      push(chompAt + 90, `scale(${after.toFixed(3)}) rotate(0deg)`, 1);
    }
  }
  push(FEED_TOTAL_MS, 'scale(0.03) rotate(8deg)', 0);
  return frames;
}

/* ---------- Drop-zone controller ---------- */

export interface DragFeedOptions {
  petEl: HTMLElement;
  swayEl: HTMLElement;
  getMirrored: () => boolean;
  getDocked: () => boolean;
  getScale: () => number;
  /** True while a pointer gesture/charge/flight owns the window; drag hover waits it out. */
  isBlocked: () => boolean;
  onFeed: (payload: DragFeedPayload) => void;
  /** Tell main whether a drop hover is active (pins interactivity; cleared on leave/Esc/blur/drop). */
  onHoverChange: (hovering: boolean) => void;
}

export interface DragFeedController {
  isHovering(): boolean;
  /** Clear hover highlight/hint immediately (drop, Esc, blur, pointerdown, main pass-through restore). */
  clearHover(): void;
  /** Show a gentle feedback bubble near the top of the pet for ~1.9s. */
  showNote(message: string): void;
}

const NOTE_MS = 1900;

export function createDragFeed(options: DragFeedOptions): DragFeedController {
  const { petEl, swayEl } = options;
  const mouthEl = document.createElement('div');
  mouthEl.className = 'drop-mouth';
  mouthEl.setAttribute('aria-hidden', 'true');
  swayEl.appendChild(mouthEl);

  const hintEl = document.createElement('div');
  hintEl.className = 'drop-hint';
  hintEl.setAttribute('aria-hidden', 'true');
  hintEl.textContent = '松手喂给小猪';
  hintEl.hidden = true;
  document.body.appendChild(hintEl);

  const noteEl = document.createElement('div');
  noteEl.className = 'drop-note';
  noteEl.setAttribute('role', 'status');
  noteEl.hidden = true;
  document.body.appendChild(noteEl);

  let hover = false;
  let noteTimer: number | null = null;
  let dropToken = 0;

  const headOpts = (): HeadPointOptions => ({
    mirrored: options.getMirrored(),
    docked: options.getDocked(),
    scale: options.getScale(),
  });

  function placeHint(): void {
    const width = window.innerWidth || STAGE_SIZE;
    hintEl.style.top = '4px';
    hintEl.style.left = '0px';
    hintEl.style.transform = '';
    if (options.getDocked()) {
      hintEl.style.left = '50%';
      hintEl.style.transform = 'translateX(-50%)';
      return;
    }
    const center = headZoneCenter(headOpts());
    const hintWidth = hintEl.offsetWidth || 92;
    const left = Math.min(width - hintWidth - 4, Math.max(4, center.x - hintWidth / 2));
    hintEl.style.left = `${Math.round(left)}px`;
  }

  function setHover(next: boolean): void {
    if (next && options.isBlocked()) next = false;
    if (next === hover) return;
    hover = next;
    petEl.classList.toggle('drop-open', next);
    document.body.classList.toggle('drop-hover', next);
    hintEl.hidden = !next;
    if (next) placeHint();
    options.onHoverChange(next);
  }

  function showNote(message: string): void {
    noteEl.textContent = message;
    noteEl.hidden = false;
    if (noteTimer !== null) window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => {
      noteTimer = null;
      noteEl.hidden = true;
    }, NOTE_MS);
  }

  function insideHead(clientX: number, clientY: number): boolean {
    if (clientX < 0 || clientY < 0 || clientX > window.innerWidth || clientY > window.innerHeight) {
      return false;
    }
    return isHeadDropPoint(clientX, clientY, headOpts());
  }

  function preventDragDefault(event: Event): void {
    if (event.cancelable) event.preventDefault();
  }

  function onDragEnter(event: DragEvent): void {
    preventDragDefault(event);
    if (insideHead(event.clientX, event.clientY)) setHover(true);
    else setHover(false);
  }

  function onDragOver(event: DragEvent): void {
    preventDragDefault(event);
    if (insideHead(event.clientX, event.clientY)) {
      if (event.dataTransfer) {
        try {
          event.dataTransfer.dropEffect = 'copy';
        } catch {
          // Some synthetic DataTransfers are read-only; default drop effect is fine.
        }
      }
      setHover(true);
    } else {
      setHover(false);
    }
  }

  function onDragLeave(event: DragEvent): void {
    const related = event.relatedTarget as Node | null;
    if (related === null) {
      // Left the window entirely (or the drag was cancelled).
      setHover(false);
      return;
    }
    if (!insideHead(event.clientX, event.clientY)) setHover(false);
  }

  function onDrop(event: DragEvent): void {
    preventDragDefault(event);
    const accepted = insideHead(event.clientX, event.clientY) && !options.isBlocked();
    setHover(false);
    if (!accepted) return;
    const data = event.dataTransfer;
    if (!data) {
      showNote(MSG_EMPTY);
      return;
    }
    const token = ++dropToken;
    void extractFeedPayload(data)
      .then((result) => {
        if (token !== dropToken) return;
        if (result.ok) {
          options.onFeed(result.payload);
          if (result.notice) showNote(result.notice);
        } else {
          showNote(result.failure.message);
        }
      })
      .catch(() => {
        if (token === dropToken) showNote('这个小猪啃不动，换段文字或图片吧');
      });
  }

  const onDragEnd = (): void => setHover(false);
  const onWindowBlur = (): void => setHover(false);
  const onVisibility = (): void => {
    if (document.hidden) setHover(false);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') setHover(false);
  };
  const onPageHide = (): void => setHover(false);

  window.addEventListener('dragenter', onDragEnter);
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('dragleave', onDragLeave);
  window.addEventListener('drop', onDrop);
  window.addEventListener('dragend', onDragEnd);
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    isHovering: () => hover,
    clearHover: () => setHover(false),
    showNote,
  };
}
