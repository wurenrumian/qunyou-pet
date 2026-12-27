import { BrowserWindow, screen, type Rectangle } from 'electron';
import {
  EDGE_PEEK_SCALE_DEFAULT,
  EDGE_PEEK_SCALE_MAX,
  EDGE_PEEK_SCALE_MIN,
  IPC,
  PET_BASE_SIZE,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  PET_SCALE_STEP,
  edgePeekLayout,
  petWindowPixels,
  type ActionRounds,
  type ChargeBurstMode,
  type ComboStep,
  type EdgeDockSide,
  type FoodId,
  type HeartStyle,
  type HitEllipse,
  type LongPressMode,
  type PetAction,
  type PetCommand,
  type WalkDirection,
  type WalkResult,
} from '../shared/types';
import { clampToDisplay } from './state';

const POINTER_POLL_MS = 40;
const HOVER_HINT_TTL_MS = 160;
const WALK_SPEED_PX_PER_S = 68;
const WALK_MIN_DISTANCE = 24;
const WALK_MAX_DISTANCE = 88;
const WALK_TICK_MS = 16;

export interface PetConfig {
  autoWalk: boolean;
  mirror: boolean;
  petScale: number;
  peekScale: number;
  heartStyle: HeartStyle;
  heartCount: number;
  actionRounds: ActionRounds;
  longPressMode: LongPressMode;
  chargeBurstMode: ChargeBurstMode;
}

export interface PetWindowOptions {
  preloadPath: string;
  htmlPath: string;
  iconPath: string;
  initialPosition: { x: number; y: number };
  initialScalePercent?: number;
  initialPeekScale?: number;
  initialDocked?: EdgeDockSide | null;
  onPositionCommit: (position: { x: number; y: number }, edgeDocked: EdgeDockSide | null) => void;
}

export interface PetWindowController {
  readonly window: BrowserWindow;
  isSleeping(): boolean;
  finishDock(side: EdgeDockSide): void;
  cancelDock(): void;
  setSleeping(sleeping: boolean): void;
  sendAction(action: PetAction): void;
  sendFeed(food: FoodId): void;
  sendSteps(steps: ComboStep[]): void;
  sendConfig(config: PetConfig): void;
  setScale(percent: number): void;
  setPeekScale(percent: number): void;
  expand(): void;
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

interface PendingDock {
  side: EdgeDockSide;
  displayId: number;
  peek: Rectangle;
  full: Rectangle;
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
  const normalizeScale = (value: number): number => {
    if (!Number.isFinite(value)) return 100;
    const stepped = Math.round(value / PET_SCALE_STEP) * PET_SCALE_STEP;
    return Math.min(PET_SCALE_MAX, Math.max(PET_SCALE_MIN, stepped));
  };
  let scalePercent = normalizeScale(options.initialScalePercent ?? 100);
  const normalizePeekScale = (value: number): number => {
    if (!Number.isFinite(value)) return EDGE_PEEK_SCALE_DEFAULT;
    return Math.min(EDGE_PEEK_SCALE_MAX, Math.max(EDGE_PEEK_SCALE_MIN, Math.round(value)));
  };
  let peekScalePercent = normalizePeekScale(options.initialPeekScale ?? EDGE_PEEK_SCALE_DEFAULT);
  let docked: EdgeDockSide | null = options.initialDocked ?? null;
  const EDGE_DOCK_SNAP = 24;
  const peekSize = (): { width: number; height: number } => {
    const layout = edgePeekLayout(scalePercent, peekScalePercent, docked ?? 'left');
    return { width: layout.width, height: layout.height };
  };
  const windowSize = (): { width: number; height: number } => {
    if (docked) return peekSize();
    const pixels = petWindowPixels(scalePercent);
    return { width: pixels, height: pixels };
  };
  const initialSize = windowSize();
  const win = new BrowserWindow({
    width: initialSize.width,
    height: initialSize.height,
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
  // Normalize the initial 3px OS border inflation so the viewport matches the scaled pet size.
  win.setBounds({ x: options.initialPosition.x, y: options.initialPosition.y, ...initialSize }, false);

  let sleeping = false;
  let docking: PendingDock | null = null;
  const initialRatio = petWindowPixels(scalePercent) / PET_BASE_SIZE;
  let hitRegion: HitEllipse = {
    cx: 110 * initialRatio,
    cy: 108 * initialRatio,
    rx: 86 * initialRatio,
    ry: 72 * initialRatio,
  };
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
      options.onPositionCommit({ x, y }, docked);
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
    win.setBounds({ x: walk.startX + dx, y: walk.startY, ...windowSize() }, false);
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
    const scale = scalePercent / 100;
    const minDistance = Math.max(14, WALK_MIN_DISTANCE * scale);
    const maxDistance = Math.max(minDistance, WALK_MAX_DISTANCE * scale);
    let direction: WalkDirection = Math.random() < 0.5 ? 'left' : 'right';
    let space = walkSpace(bounds, workArea, direction);
    if (space < minDistance) {
      direction = direction === 'left' ? 'right' : 'left';
      space = walkSpace(bounds, workArea, direction);
    }
    if (space < minDistance) return { walked: false };

    const distance = Math.min(maxDistance, minDistance + Math.random() * (space - minDistance));
    const durationMs = Math.max(420, (distance / (WALK_SPEED_PX_PER_S * scale)) * 1000);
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

  function sendSteps(steps: ComboStep[]): void {
    sendCommand({ type: 'run-steps', steps });
  }

  function sendConfig(config: PetConfig): void {
    sendCommand({
      type: 'config',
      autoWalk: config.autoWalk,
      mirror: config.mirror,
      petScale: config.petScale,
      peekScale: config.peekScale,
      heartStyle: config.heartStyle,
      heartCount: config.heartCount,
      actionRounds: config.actionRounds,
      longPressMode: config.longPressMode,
      chargeBurstMode: config.chargeBurstMode,
    });
  }

  function setScale(percent: number): void {
    const next = normalizeScale(percent);
    if (next === scalePercent || win.isDestroyed()) return;
    if (docking) cancelPendingDock(true);
    if (docked) {
      scalePercent = next;
      resizeDockedWindow();
      return;
    }
    const oldBounds = win.getBounds();
    const ratio = next / scalePercent;
    hitRegion = {
      cx: hitRegion.cx * ratio,
      cy: hitRegion.cy * ratio,
      rx: hitRegion.rx * ratio,
      ry: hitRegion.ry * ratio,
    };
    scalePercent = next;
    const nextSize = windowSize();
    const centerX = oldBounds.x + oldBounds.width / 2;
    const centerY = oldBounds.y + oldBounds.height / 2;
    const display = screen.getDisplayNearestPoint({
      x: Math.round(centerX),
      y: Math.round(centerY),
    });
    const placed = clampToDisplay(
      display,
      centerX - nextSize.width / 2,
      centerY - nextSize.height / 2,
      nextSize,
    );
    win.setBounds({ x: placed.x, y: placed.y, ...nextSize }, false);
    options.onPositionCommit(placed, docked);
    updatePointer();
  }

  function resizeDockedWindow(): void {
    if (!docked || win.isDestroyed()) return;
    const old = win.getBounds();
    const display = screen.getDisplayNearestPoint({
      x: Math.round(old.x + old.width / 2),
      y: Math.round(old.y + old.height / 2),
    });
    const size = peekSize();
    const wa = display.workArea;
    const rawX = docked === 'left' ? wa.x : wa.x + wa.width - size.width;
    const rawY = Math.round(old.y + old.height / 2 - size.height / 2);
    const placed = clampToDisplay(display, rawX, rawY, size);
    win.setBounds({ x: placed.x, y: placed.y, ...size }, false);
    options.onPositionCommit(placed, docked);
    updatePointer();
  }

  function setPeekScale(percent: number): void {
    const next = normalizePeekScale(percent);
    if (next === peekScalePercent || win.isDestroyed()) return;
    if (docking) cancelPendingDock(true);
    peekScalePercent = next;
    if (docked) resizeDockedWindow();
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
    if (docking) cancelPendingDock(true);
    finishWalk();
    const bounds = win.getBounds();
    dragAnchor = { cursorX: x, cursorY: y, winX: bounds.x, winY: bounds.y };
    dragging = true;
    setInteractive(true);
  }

  function dragMove(x: number, y: number): void {
    if (!dragAnchor || win.isDestroyed()) return;
    const size = windowSize();
    const targetX = dragAnchor.winX + (x - dragAnchor.cursorX);
    const targetY = dragAnchor.winY + (y - dragAnchor.cursorY);
    const display = screen.getDisplayNearestPoint({
      x: Math.round(targetX + size.width / 2),
      y: Math.round(targetY + size.height / 2),
    });
    const next = clampToDisplay(display, targetX, targetY, size);
    win.setBounds({ x: next.x, y: next.y, ...size }, false);
  }

  /**
   * Start the symmetric dock-in: the window stays full-size at the screen edge while the
   * renderer plays the mirrored ghost animation; only finishDock() shrinks it to the peek.
   */
  function startDockAnimation(
    side: EdgeDockSide,
    display: Electron.Display,
    current: Rectangle,
  ): void {
    if (docking) cancelPendingDock(true);
    const wa = display.workArea;
    const targetSize = peekSize();
    const rawX = side === 'left' ? wa.x : wa.x + wa.width - targetSize.width;
    const rawY = Math.round(current.y + current.height / 2 - targetSize.height / 2);
    const placedPeek = clampToDisplay(display, rawX, rawY, targetSize);
    const peekRect: Rectangle = { x: placedPeek.x, y: placedPeek.y, ...targetSize };
    const fullSize = windowSize();
    const fullRect: Rectangle = {
      x: side === 'left' ? wa.x : wa.x + wa.width - fullSize.width,
      y: current.y,
      width: fullSize.width,
      height: fullSize.height,
    };
    docking = { side, displayId: display.id, peek: peekRect, full: fullRect };
    win.setBounds(fullRect, false);
    sendCommand({
      type: 'edge-dock-start',
      side,
      from: { x: current.x - fullRect.x, y: current.y - fullRect.y },
      peekOffset: { x: peekRect.x - fullRect.x, y: peekRect.y - fullRect.y },
    });
    hoveredHintAt = Date.now();
    updatePointer();
  }

  /** Renderer finished the dock-in ghost animation: land on the exact peek window. */
  function finishDock(side: EdgeDockSide): void {
    if (!docking || docking.side !== side || win.isDestroyed()) return;
    const pending = docking;
    docking = null;
    docked = pending.side;
    win.setBounds(pending.peek, false);
    sendCommand({ type: 'edge-docked', side: pending.side });
    options.onPositionCommit({ x: pending.peek.x, y: pending.peek.y }, pending.side);
    hoveredHintAt = Date.now();
    updatePointer();
  }

  function cancelPendingDock(notifyRenderer: boolean): void {
    if (!docking) return;
    docking = null;
    if (win.isDestroyed()) return;
    if (notifyRenderer) sendCommand({ type: 'edge-dock-cancel' });
    const bounds = win.getBounds();
    options.onPositionCommit({ x: bounds.x, y: bounds.y }, null);
    hoveredHintAt = Date.now();
    updatePointer();
  }

  /** Renderer cancelled its dock-in animation (pointerdown/right-click/Esc/blur). */
  function cancelDock(): void {
    cancelPendingDock(false);
  }

  function expand(): void {
    if (!docked || win.isDestroyed()) return;
    const old = win.getBounds();
    const centerX = old.x + old.width / 2;
    const centerY = old.y + old.height / 2;
    const display = screen.getDisplayNearestPoint({
      x: Math.round(centerX),
      y: Math.round(centerY),
    });
    docked = null;
    const nextSize = windowSize();
    const placed = clampToDisplay(
      display,
      Math.round(centerX - nextSize.width / 2),
      Math.round(centerY - nextSize.height / 2),
      nextSize,
    );
    win.setBounds({ x: placed.x, y: placed.y, ...nextSize }, false);
    sendCommand({ type: 'edge-docked', side: null, from: { x: old.x - placed.x, y: old.y - placed.y } });
    options.onPositionCommit(placed, null);
    // Keep the window interactive across the resize until the renderer reports its expand hit box.
    hoveredHintAt = Date.now();
    updatePointer();
  }

  function dragEnd(): void {
    if (!dragAnchor) return;
    dragAnchor = null;
    dragging = false;
    if (!win.isDestroyed()) {
      const bounds = win.getBounds();
      const centerX = bounds.x + bounds.width / 2;
      const centerY = bounds.y + bounds.height / 2;
      const display = screen.getDisplayNearestPoint({
        x: Math.round(centerX),
        y: Math.round(centerY),
      });
      const wa = display.workArea;
      const nearLeft = bounds.x - wa.x <= EDGE_DOCK_SNAP;
      const nearRight = wa.x + wa.width - (bounds.x + bounds.width) <= EDGE_DOCK_SNAP;
      if (nearLeft || nearRight) {
        startDockAnimation(nearLeft ? 'left' : 'right', display, bounds);
      } else if (docked) {
        // Dragged away from the screen side: restore the full pig around the pointer.
        docked = null;
        const nextSize = windowSize();
        const placed = clampToDisplay(
          display,
          Math.round(centerX - nextSize.width / 2),
          Math.round(centerY - nextSize.height / 2),
          nextSize,
        );
        win.setBounds({ x: placed.x, y: placed.y, ...nextSize }, false);
        sendCommand({ type: 'edge-docked', side: null });
        options.onPositionCommit(placed, null);
      } else {
        options.onPositionCommit({ x: bounds.x, y: bounds.y }, null);
      }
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
    sendCommand({ type: 'edge-docked', side: docked });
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
    docking = null;
  });

  win.loadFile(options.htmlPath).catch((error) => {
    console.error('[qunyou-pet] failed to load renderer:', error);
  });

  return {
    window: win,
    isSleeping: () => sleeping,
    finishDock,
    cancelDock,
    setSleeping,
    sendAction,
    sendFeed,
    sendSteps,
    sendConfig,
    setScale,
    setPeekScale,
    expand,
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
