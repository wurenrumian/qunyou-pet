import fs from 'node:fs';
import path from 'node:path';
import type { Display, Rectangle } from 'electron';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Read the persisted window position; missing or corrupt file means "no saved position". */
export function loadPosition(file: string): Point | null {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Point>;
    if (typeof raw.x === 'number' && Number.isFinite(raw.x) && typeof raw.y === 'number' && Number.isFinite(raw.y)) {
      return { x: Math.round(raw.x), y: Math.round(raw.y) };
    }
  } catch {
    // First launch or unreadable file: fall back to the default corner.
  }
  return null;
}

export function savePosition(file: string, position: Point): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      JSON.stringify({ x: Math.round(position.x), y: Math.round(position.y) }, null, 2),
      'utf8',
    );
  } catch (error) {
    console.error('[qunyou-pet] failed to save window position:', error);
  }
}

/** Bottom-right corner of the primary work area, with a small margin. */
export function defaultPosition(workArea: Rectangle, size: Size): Point {
  return {
    x: Math.round(workArea.x + workArea.width - size.width - 24),
    y: Math.round(workArea.y + workArea.height - size.height - 12),
  };
}

/** Clamp a window position inside one display's work area (DIP coordinates). */
export function clampToDisplay(display: Display, x: number, y: number, size: Size): Point {
  const { workArea } = display;
  return {
    x: Math.round(Math.min(Math.max(x, workArea.x), workArea.x + Math.max(0, workArea.width - size.width))),
    y: Math.round(Math.min(Math.max(y, workArea.y), workArea.y + Math.max(0, workArea.height - size.height))),
  };
}

/** A restored position is usable when at least 48x48 px of the window intersects some work area. */
export function isVisibleOnSomeDisplay(displays: Display[], position: Point, size: Size): boolean {
  const minOverlap = 48;
  return displays.some(({ workArea }) => {
    const overlapX = Math.min(position.x + size.width, workArea.x + workArea.width) - Math.max(position.x, workArea.x);
    const overlapY = Math.min(position.y + size.height, workArea.y + workArea.height) - Math.max(position.y, workArea.y);
    return overlapX >= minOverlap && overlapY >= minOverlap;
  });
}
