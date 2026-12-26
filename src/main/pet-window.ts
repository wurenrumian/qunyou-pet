import { BrowserWindow, screen, type Rectangle } from 'electron';
import {
  IPC,
  type ActionRounds,
  type ChargeBurstMode,
  type FoodId,
  type HitEllipse,
  type PetAction,
  type PetCommand,
  type WalkDirection,
  type WalkResult,
} from '../shared/types';
import { clampToDisplay } from './state';

export const PET_WINDOW_SIZE = { width: 220, height: 220 } as const;

const POINTER_POLL_MS = 40;
const HOVER_HINT_TTL_MS = 160;
const WALK_SPEED_PX_PER_S = 68;
const WALK_MIN_DISTANCE = 24;
const WALK_MAX_DISTANCE = 88;
const WALK_TICK_MS = 16;

export interface PetWindowOptions {
  preloadPath: string;
  htmlPath: string;
  iconPath: string;
  initialPosition: { x: number; y: number };
  onPositionCommit: (position: { x: number; y: number }) => void;
}

export interface PetWindowController {
  readonly window: BrowserWindow;
  isSleeping(): boolean;
  setSleeping(sleeping: boolean): void;
  sendAction(action: PetAction): void;
  sendFeed(food: FoodId): void;
  sendConfig(config: { autoWalk: boolean; mirror: boolean; actionRounds: ActionRounds; chargeBurstMode: ChargeBurstMode }): void;
  setHitRegion(region: HitEllipse): void;
  hovered(): void;
  dragStart(x: number, y: number): void;
  dragMove(x: number, y: number): void;
  dragEnd(): void;
  setMenuOpen(open: boolean): void;
  requestWalk(): WalkResult;
  cancelWalk(): void;
  show(): void;
}

interface DragAnchor {
  cursorX: number;
  cursorY: number;
  winX: number;
  winY: number;
}

interface WalkState {
  direction: WalkDirection;
  startX: number;
  startY: number;
  distance: number;
  durationMs: number;
  startedAt: number;
}

function walkSpace(bounds: Rectangle, workArea: Rectangle, direction: WalkDirection): number {
  return direction === 'left'
    ? bounds.x - workArea.x
    : workArea.x + workArea.width - (bounds.x + bounds.width);
}

/**
 * One transparent frameless pet window.
 *
 * Mouse pass-through: the window ignores the mouse everywhere except the reported
 * body ellipse, the dragged/menu-open states. A 40 ms poll of the real cursor makes
 * click-through independent of `forward: true` mousemove delivery.
 */
export function createPetWindow(options: PetWindowOptions): PetWindowController {
  const win = new BrowserWindow({
    width: PET_WINDOW_SIZE.width,
    height: PET_WINDOW_SIZE.height,
    x: options.initialPosition.x,
    y: options.initialPosition.y,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    focusable: true,
    title: '群友',
    icon: options.iconPath,
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.on('context-menu', (event) => event.preventDefault());
  // Normalize the initial 3px OS border inflation so the viewport matches PET_WINDOW_SIZE.
  win.setBounds({ x: options.initialPosition.x, y: options.initialPosition.y, ...PET_WINDOW_SIZE }, false);

  let sleeping = false;
  let hitRegion: HitEllipse = { cx: 110, cy: 108, rx: 86, ry: 72 };
  let regionReported = false;
  let interactive = false;
  let hoveredHintAt = 0;
  let dragging = false;
  let dragAnchor: DragAnchor | null = null;
  let menuOpen = false;
  let pointerTimer: NodeJS.Timeout | null = null;
  let walk: WalkState | null = null;
  let walkTimer: NodeJS.Timeout | null = null;

  function sendCommand(command: PetCommand): void {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return;
    win.webContents.send(IPC.command, command);
  }

  function setInteractive(next: boolean): void {
    if (next === interactive) return;
    interactive = next;
    if (!win.isDestroyed()) {
      win.setIgnoreMouseEvents(!next, { forward: true });
    }
  }

  function hitTest(bounds: Rectangle, cursor: { x: number; y: number }): boolean {
    const dx = cursor.x - bounds.x - hitRegion.cx;
    const dy = cursor.y - bounds.y - hitRegion.cy;
    return (dx * dx) / (hitRegion.rx * hitRegion.rx) + (dy * dy) / (hitRegion.ry * hitRegion.ry) <= 1;
  }

  function updatePointer(): void {
    if (win.isDestroyed() || !regionReported) return;
    if (dragging || menuOpen) {
      setInteractive(true);
      return;
    }
    const inside = hitTest(win.getContentBounds(), screen.getCursorScreenPoint());
    const hintFresh = Date.now() - hoveredHintAt < HOVER_HINT_TTL_MS;
    setInteractive(inside || hintFresh);
  }

  function finishWalk(notify = true): void {
    if (walkTimer !== null) {
      clearInterval(walkTimer);
      walkTimer = null;
    }
    if (!walk) return;
    walk = null;
    if (!win.isDestroyed()) {
      const [x, y] = win.getPosition();
      options.onPositionCommit({ x, y });
    }
    if (notify) sendCommand({ type: 'walk-end' });
  }

  function tickWalk(): void {
    if (!walk || win.isDestroyed()) {
      finishWalk(false);
      return;
    }
    const t = Math.min(1, (Date.now() - walk.startedAt) / walk.durationMs);
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
    const dx = Math.round((walk.direction === 'right' ? 1 : -1) * walk.distance * eased);
    // Always pass an explicit size: setPosition re-reads fractional-DPI bounds and accumulates rounding drift.
    win.setBounds({ x: walk.startX + dx, y: walk.startY, ...PET_WINDOW_SIZE }, false);
    if (t >= 1) finishWalk();
  }

  function cancelWalk(): void {
    finishWalk();
  }

  function requestWalk(): WalkResult {
    if (walk || dragging || menuOpen || sleeping || win.isDestroyed() || !win.isVisible()) {
      return { walked: false };
    }
    const bounds = win.getBounds();
    const { workArea } = screen.getDisplayMatching(bounds);
    let direction: WalkDirection = Math.random() < 0.5 ? 'left' : 'right';
    let space = walkSpace(bounds, workArea, direction);
    if (space < WALK_MIN_DISTANCE) {
      direction = direction === 'left' ? 'right' : 'left';
      space = walkSpace(bounds, workArea, direction);
    }
    if (space < WALK_MIN_DISTANCE) return { walked: false };

    const distance = Math.min(
      WALK_MAX_DISTANCE,
      WALK_MIN_DISTANCE + Math.random() * (space - WALK_MIN_DISTANCE),
    );
    const durationMs = Math.max(420, (distance / WALK_SPEED_PX_PER_S) * 1000);
    walk = { direction, startX: bounds.x, startY: bounds.y, distance, durationMs, startedAt: Date.now() };
    walkTimer = setInterval(tickWalk, WALK_TICK_MS);
    return { walked: true, direction };
  }

  function setSleeping(next: boolean): void {
    if (sleeping === next) return;
    sleeping = next;
    if (sleeping) finishWalk();
    sendCommand({ type: 'sleeping', sleeping });
  }

  function sendAction(action: PetAction): void {
    sendCommand({ type: 'action', action });
  }

  function sendFeed(food: FoodId): void {
    sendCommand({ type: 'feed', food });
  }

  function sendConfig(config: { autoWalk: boolean; mirror: boolean; actionRounds: ActionRounds; chargeBurstMode: ChargeBurstMode }): void {
    sendCommand({
      type: 'config',
      autoWalk: config.autoWalk,
      mirror: config.mirror,
      actionRounds: config.actionRounds,
      chargeBurstMode: config.chargeBurstMode,
    });
  }

  function setHitRegion(region: HitEllipse): void {
    if (!(region.rx > 0) || !(region.ry > 0)) return;
    hitRegion = region;
    regionReported = true;
    updatePointer();
  }

  function hovered(): void {
    hoveredHintAt = Date.now();
    setInteractive(true);
  }

  function dragStart(x: number, y: number): void {
    if (win.isDestroyed()) return;
    finishWalk();
    const bounds = win.getBounds();
    dragAnchor = { cursorX: x, cursorY: y, winX: bounds.x, winY: bounds.y };
    dragging = true;
    setInteractive(true);
  }

  function dragMove(x: number, y: number): void {
    if (!dragAnchor || win.isDestroyed()) return;
    const targetX = dragAnchor.winX + (x - dragAnchor.cursorX);
    const targetY = dragAnchor.winY + (y - dragAnchor.cursorY);
    const display = screen.getDisplayNearestPoint({
      x: Math.round(targetX + PET_WINDOW_SIZE.width / 2),
      y: Math.round(targetY + PET_WINDOW_SIZE.height / 2),
    });
    const next = clampToDisplay(display, targetX, targetY, PET_WINDOW_SIZE);
    win.setBounds({ x: next.x, y: next.y, ...PET_WINDOW_SIZE }, false);
  }

  function dragEnd(): void {
    if (!dragAnchor) return;
    dragAnchor = null;
    dragging = false;
    if (!win.isDestroyed()) {
      const [x, y] = win.getPosition();
      options.onPositionCommit({ x, y });
    }
    updatePointer();
  }

  function setMenuOpen(open: boolean): void {
    menuOpen = open;
    if (open) {
      finishWalk();
      setInteractive(true);
    } else {
      updatePointer();
    }
  }

  function show(): void {
    if (win.isDestroyed()) return;
    win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver');
    // Windows recreates the taskbar button asynchronously after show; re-assert once.
    win.setSkipTaskbar(true);
    setTimeout(() => {
      if (!win.isDestroyed()) win.setSkipTaskbar(true);
    }, 0);
  }

  win.once('ready-to-show', () => show());
  // Fallback if ready-to-show never fires for a transparent hidden window.
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      if (!win.isDestroyed() && !win.isVisible()) show();
    }, 400);
  });

  pointerTimer = setInterval(updatePointer, POINTER_POLL_MS);
  win.on('closed', () => {
    if (pointerTimer !== null) {
      clearInterval(pointerTimer);
      pointerTimer = null;
    }
    if (walkTimer !== null) {
      clearInterval(walkTimer);
      walkTimer = null;
    }
    walk = null;
    dragAnchor = null;
  });

  win.loadFile(options.htmlPath).catch((error) => {
    console.error('[qunyou-pet] failed to load renderer:', error);
  });

  return {
    window: win,
    isSleeping: () => sleeping,
    setSleeping,
    sendAction,
    sendFeed,
    sendConfig,
    setHitRegion,
    hovered,
    dragStart,
    dragMove,
    dragEnd,
    setMenuOpen,
    requestWalk,
    cancelWalk,
    show,
  };
}
