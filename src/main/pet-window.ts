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
  type AccessoryId,
  type ActionRounds,
  type AuditionItemId,
  type BubbleMountId,
  type ChargeBurstMode,
  type ComboStep,
  type CustomBubbleLine,
  type EdgeDockSide,
  type ExpressionId,
  type FollowKeyboardStyle,
  type FoodId,
  type HeartStyle,
  type HitEllipse,
  type LongPressEffectMode,
  type LongPressMode,
  type MusicAudioCommand,
  type MusicHeadphonesMode,
  type PanelView,
  type QuickMusicMode,
  type PetAction,
  type PetCommand,
  type RandomIdleAction,
  type WalkDirection,
  type WalkResult,
} from '../shared/types';
import { clampToDisplay } from './state';
import {
  MEEPO_HIT_JUMP_MS,
  MEEPO_RETURN_MS,
  meepoFightLayout,
  meepoHitSchedule,
  meepoOpeningTimeline,
} from '../shared/meepo';
import {
  sonicChargeOmega,
  sonicFlightOmega,
  sonicLaunchSpeed,
  sonicSpeedIntensity,
} from '../shared/sonic';

const POINTER_POLL_ACTIVE_MS = 40;
const POINTER_POLL_IDLE_MS = 160;
const POINTER_POLL_FAR_MS = 280;
const POINTER_NEAR_MARGIN_PX = 140;
const POINTER_FAR_MARGIN_PX = 340;
const HOVER_HINT_TTL_MS = 160;
const WALK_SPEED_PX_PER_S = 68;
const WALK_MIN_DISTANCE = 24;
const WALK_MAX_DISTANCE = 88;
const WALK_TICK_MS = 16;

export interface PetConfig {
  autoWalk: boolean;
  mirror: boolean;
  followKeyboardStyle: FollowKeyboardStyle;
  petScale: number;
  peekScale: number;
  dockMotionEnabled: boolean;
  dockBubbleEnabled: boolean;
  heartStyle: HeartStyle;
  heartCount: number;
  actionRounds: ActionRounds;
  longPressMode: LongPressMode;
  longPressPool: LongPressEffectMode[];
  sonicDurationMs: number;
  laserDurationMs: number;
  squealDurationMs: number;
  fireDurationMs: number;
  firebreathDurationMs: number;
  railgunDurationMs: number;
  fireworkDurationMs: number;
  fireworkCount: number;
  sandevistanDurationMs: number;
  purpleDurationMs: number;
  purpleChantMs: number;
  meepoDurationMs: number;
  meepoClones: number;
  netDurationMs: number;
  chargeBurstMode: ChargeBurstMode;
  randomIdleEnabled: boolean;
  randomIdleActions: RandomIdleAction[];
  randomIdleMinSec: number;
  randomIdleMaxSec: number;
  petXp: number;
  customTitle: string;
  levelModifierUnlocked: boolean;
  bubbleEnabled: boolean;
  bubbleChance: number;
  bubbleCustomLines: CustomBubbleLine[];
  bubbleMixBuiltin: boolean;
  bubbleDisabledMounts: BubbleMountId[];
  bubbleDisabledLines: string[];
  voiceEnabled: boolean;
  sfxEnabled: boolean;
  voiceVolume: number;
  voiceMuted: boolean;
  musicNotes: boolean;
  musicQuickHover: boolean;
  quickMusicMode: QuickMusicMode;
  musicHeadphones: MusicHeadphonesMode;
  accessories: AccessoryId[];
  expressionEnabled: boolean;
  expressionDurationMs: number | null;
  voiceUrls: Record<string, string>;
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
  /** Drive the real pet window across the display, bouncing with gravity, then glide home. */
  playSonicFlight(options: {
    target: { x: number; y: number };
    charge: number;
    facing: WalkDirection;
    durationMs: number;
    maxBounces: number;
    gravity: number;
    onLaunch?: (intensity: number) => void;
    onBounce?: (point: { x: number; y: number }, intensity: number) => void;
  }): void;
  /** Dash the real pet window to the target, shake there, trigger impact, then glide home. */
  playRamDash(target: { x: number; y: number }, onImpact: () => void): void;
  /** Throw opening Earthbind net from home, run to the snared target, Poof clones + fight, then return home. */
  playMeepoApproach(options: {
    target: { x: number; y: number };
    facing: WalkDirection;
    unit: number;
    fightMs: number;
    cloneCount: number;
    charge: number;
    gopher?: boolean;
    onCast: (safeTarget: { x: number; y: number }) => void;
    onCancel?: () => void;
  }): void;
  /** Begin returning home immediately from an active meepo relay. */
  playMeepoReturn(): void;
  /** Cancel any active flight/relay (sonic, ram, or meepo) and restore home bounds immediately. */
  cancelFlight(): void;
  setSleeping(sleeping: boolean): void;
  sendAction(action: PetAction): void;
  sendFollowClick(): void;
  sendFollowKeyboard(ctrlC?: boolean, key?: '6' | '7'): void;
  sendFeed(food: FoodId): void;
  sendSteps(steps: ComboStep[]): void;
  sendConfig(config: PetConfig): void;
  sendIdleBlockers(blockers: { menuOpen: boolean; lockScreenActive: boolean; duelActive: boolean }): void;
  sendMusic(command: MusicAudioCommand): void;
  sendPreviewVoice(clipId: AuditionItemId): void;
  sendPreviewBubble(mount?: BubbleMountId, text?: string): void;
  sendSpecialBubble(text: string, holdMs?: number): void;
  sendPreviewExpression(expression: ExpressionId, durationMs?: number): void;
  sendTrackUnlocked(count: number): void;
  sendSonicBounce(intensity: number): void;
  setScale(percent: number): void;
  setPeekScale(percent: number): void;
  expand(): void;
  setHitRegion(region: HitEllipse): void;
  hovered(): void;
  setDropHover(active: boolean): void;
  dragStart(x: number, y: number): void;
  dragMove(x: number, y: number): void;
  dragEnd(): boolean;
  setMenuOpen(open: boolean, view?: PanelView | null): void;
  setAiming(active: boolean): void;
  walkTo(target: { x: number; y: number }, facing: WalkDirection): boolean;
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
  /** Bounds at drag release; restored if the dock-in is cancelled mid-animation. */
  origin: Rectangle;
  /** Final full-size window bounds flush against the docked screen edge. */
  flush: Rectangle;
}

interface WalkState {
  direction: WalkDirection;
  startX: number;
  startY: number;
  deltaX: number;
  deltaY: number;
  width: number;
  height: number;
  lastX: number;
  lastY: number;
  distance: number;
  durationMs: number;
  startedAt: number;
  /** True for user-commanded "走过去" strolls (triggers a light arrival settle). */
  commanded: boolean;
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
  const DOCK_GLIDE_MS = 120;
  // Keep the pet window full-size even while docked; transparent space outside the
  // peek clip box stays click-through via hitRegion, so dock/expand swaps never trigger
  // an OS window-origin jump or blank DWM frame.
  const windowSize = (): { width: number; height: number } => {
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
      navigateOnDragDrop: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.on('context-menu', (event) => event.preventDefault());
  // Dropping links/files must never navigate the pet window away from the app.
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.on('will-frame-navigate', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Normalize the initial 3px OS border inflation so the viewport matches the scaled pet size.
  win.setBounds({ x: options.initialPosition.x, y: options.initialPosition.y, ...initialSize }, false);

  let sleeping = false;
  let docking: PendingDock | null = null;
  let dockGlideTimer: NodeJS.Timeout | null = null;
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
  let hoverNotified: 0 | 1 | 2 = 0;
  let dropHover = false;
  let dragging = false;
  let dragAnchor: DragAnchor | null = null;
  let menuOpen = false;
  let menuView: PanelView | null = null;
  let duelActive = false;
  let lockScreenActive = false;
  let aiming = false;
  let pointerTimer: NodeJS.Timeout | null = null;
  let cachedContentBounds: Rectangle | null = null;
  let lastDragBounds: { x: number; y: number } | null = null;
  let walk: WalkState | null = null;
  let walkTimer: NodeJS.Timeout | null = null;
  let flightTimer: NodeJS.Timeout | null = null;
  let flying = false;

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

  /**
   * Top-center quick-music controls rendered above the pig (hidden while docked):
   * built-in note (padded 23px circle) or the 3-key media capsule (~80x26 at top 4px).
   */
  function quickMusicHitTest(bounds: Rectangle, cursor: { x: number; y: number }): boolean {
    if (docked || docking) return false;
    const cx = bounds.x + bounds.width / 2;
    const dx = cursor.x - cx;
    const dy = cursor.y - (bounds.y + 19);
    if (dx * dx + dy * dy <= 23 * 23) return true;
    return Math.abs(dx) <= 42 && cursor.y >= bounds.y && cursor.y <= bounds.y + 36;
  }

  /** Tell the renderer whether the title bubble may show (pig hovered and idle enough).
   *  `onPig` distinguishes the pig body from the quick-music capsule above it. */
  function notifyHover(active: boolean, onPig = false): void {
    const state: 0 | 1 | 2 = active ? (onPig ? 2 : 1) : 0;
    if (state === hoverNotified) return;
    hoverNotified = state;
    sendCommand({ type: 'hover', active: state !== 0, onPig: state === 2 });
  }

  function invalidateBoundsCache(): void {
    cachedContentBounds = null;
  }

  function getCachedContentBounds(): Rectangle {
    if (cachedContentBounds === null) {
      cachedContentBounds = win.getContentBounds();
    }
    return cachedContentBounds;
  }

  function stopPointerPoll(): void {
    if (pointerTimer !== null) {
      clearTimeout(pointerTimer);
      pointerTimer = null;
    }
  }

  function schedulePointerPoll(delayMs: number): void {
    if (win.isDestroyed() || !win.isVisible()) {
      stopPointerPoll();
      return;
    }
    stopPointerPoll();
    pointerTimer = setTimeout(() => {
      pointerTimer = null;
      updatePointer(true);
    }, delayMs);
  }

  function updatePointer(fromTimer = false): void {
    if (win.isDestroyed() || !regionReported) {
      if (fromTimer && !win.isDestroyed() && win.isVisible()) {
        schedulePointerPoll(POINTER_POLL_IDLE_MS);
      }
      return;
    }
    if (!win.isVisible()) {
      stopPointerPoll();
      return;
    }
    if (flying) {
      if (dropHover) {
        dropHover = false;
        sendCommand({ type: 'drop-hover-end' });
      }
      setInteractive(false);
      notifyHover(false);
      schedulePointerPoll(POINTER_POLL_IDLE_MS);
      return;
    }
    // During an active walk, avoid querying OS bounds while setBounds is animating;
    // keep the window interactive when hovered/hinted so the user can still grab or click it.
    if (walk !== null && !dragging && !menuOpen && !aiming && !dropHover) {
      notifyHover(false);
      const hintFresh = Date.now() - hoveredHintAt < HOVER_HINT_TTL_MS;
      if (hintFresh) {
        setInteractive(true);
      } else {
        const cursor = screen.getCursorScreenPoint();
        const inside = hitTest(
          { x: walk.lastX, y: walk.lastY, width: walk.width, height: walk.height },
          cursor,
        );
        setInteractive(inside);
      }
      schedulePointerPoll(POINTER_POLL_ACTIVE_MS);
      return;
    }
    const cursor = screen.getCursorScreenPoint();
    const bounds = getCachedContentBounds();
    const insidePig = hitTest(bounds, cursor);
    const insideMusic = quickMusicHitTest(bounds, cursor);
    const inside = insidePig || insideMusic;
    const hoverAllowed =
      inside &&
      !dragging &&
      !menuOpen &&
      !aiming &&
      !docking &&
      !docked &&
      !sleeping &&
      walk === null &&
      !dropHover;
    notifyHover(hoverAllowed, insidePig);
    if (dropHover) {
      // Safety net for a missed dragleave: once the OS cursor leaves the window, release the
      // hover pin and restore the regular click-through hit testing.
      const margin = 12;
      const insideWindow =
        cursor.x >= bounds.x - margin &&
        cursor.x <= bounds.x + bounds.width + margin &&
        cursor.y >= bounds.y - margin &&
        cursor.y <= bounds.y + bounds.height + margin;
      if (!insideWindow) {
        dropHover = false;
        sendCommand({ type: 'drop-hover-end' });
      }
    }
    if (dragging || menuOpen || aiming || dropHover) {
      setInteractive(true);
      schedulePointerPoll(POINTER_POLL_ACTIVE_MS);
      return;
    }
    const hintFresh = Date.now() - hoveredHintAt < HOVER_HINT_TTL_MS;
    setInteractive(inside || hintFresh);
    const nearWindow =
      inside ||
      hintFresh ||
      interactive ||
      docking !== null ||
      (cursor.x >= bounds.x - POINTER_NEAR_MARGIN_PX &&
        cursor.x <= bounds.x + bounds.width + POINTER_NEAR_MARGIN_PX &&
        cursor.y >= bounds.y - POINTER_NEAR_MARGIN_PX &&
        cursor.y <= bounds.y + bounds.height + POINTER_NEAR_MARGIN_PX);
    if (nearWindow) {
      schedulePointerPoll(POINTER_POLL_ACTIVE_MS);
      return;
    }
    const midWindow =
      cursor.x >= bounds.x - POINTER_FAR_MARGIN_PX &&
      cursor.x <= bounds.x + bounds.width + POINTER_FAR_MARGIN_PX &&
      cursor.y >= bounds.y - POINTER_FAR_MARGIN_PX &&
      cursor.y <= bounds.y + bounds.height + POINTER_FAR_MARGIN_PX;
    schedulePointerPoll(midWindow ? POINTER_POLL_IDLE_MS : POINTER_POLL_FAR_MS);
  }

  function finishWalk(notify = true, arrived = false): void {
    if (walkTimer !== null) {
      clearTimeout(walkTimer);
      walkTimer = null;
    }
    if (!walk) return;
    const wasCommanded = walk.commanded;
    walk = null;
    if (!win.isDestroyed()) {
      const [x, y] = win.getPosition();
      options.onPositionCommit({ x, y }, docked);
    }
    if (notify) sendCommand({ type: 'walk-end', arrived: arrived && wasCommanded });
    updatePointer();
  }

  function scheduleWalkTick(): void {
    if (walkTimer !== null) clearTimeout(walkTimer);
    walkTimer = setTimeout(tickWalk, WALK_TICK_MS);
  }

  function tickWalk(): void {
    walkTimer = null;
    if (!walk || win.isDestroyed()) {
      finishWalk(false);
      return;
    }
    const t = Math.min(1, (performance.now() - walk.startedAt) / walk.durationMs);
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
    const nextX = Math.round(walk.startX + walk.deltaX * eased);
    const nextY = Math.round(walk.startY + walk.deltaY * eased);
    // Only issue a Win32 SetWindowPos when the integer position actually changed;
    // always pass explicit size so fractional-DPI bounds never drift.
    if (nextX !== walk.lastX || nextY !== walk.lastY) {
      walk.lastX = nextX;
      walk.lastY = nextY;
      win.setBounds(
        {
          x: nextX,
          y: nextY,
          width: walk.width,
          height: walk.height,
        },
        false,
      );
    }
    if (t >= 1) {
      finishWalk(true, true);
      return;
    }
    scheduleWalkTick();
  }

  function cancelWalk(): void {
    finishWalk(true, false);
  }

  function requestWalk(): WalkResult {
    if (
      walk ||
      dragging ||
      menuOpen ||
      sleeping ||
      duelActive ||
      lockScreenActive ||
      docked !== null ||
      docking !== null ||
      flying ||
      win.isDestroyed() ||
      !win.isVisible()
    ) {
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
    const size = windowSize();
    walk = {
      direction,
      startX: bounds.x,
      startY: bounds.y,
      deltaX: direction === 'right' ? distance : -distance,
      deltaY: 0,
      width: size.width,
      height: size.height,
      lastX: bounds.x,
      lastY: bounds.y,
      distance,
      durationMs,
      startedAt: performance.now(),
      commanded: false,
    };
    scheduleWalkTick();
    updatePointer();
    return { walked: true, direction };
  }

  /** Long-press "走过去": stroll smoothly to the pointer target and settle there. */
  function walkTo(target: { x: number; y: number }, facing: WalkDirection): boolean {
    if (
      walk ||
      flying ||
      dragging ||
      menuOpen ||
      sleeping ||
      docking ||
      docked ||
      win.isDestroyed() ||
      !win.isVisible() ||
      !Number.isFinite(target.x) ||
      !Number.isFinite(target.y)
    ) {
      return false;
    }
    const bounds = win.getBounds();
    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;
    if (Math.hypot(target.x - centerX, target.y - centerY) < 26) return false;
    const display = screen.getDisplayNearestPoint({
      x: Math.round(target.x),
      y: Math.round(target.y),
    });
    const wa = display.workArea;
    const size = windowSize();
    const targetX = Math.min(wa.x + wa.width - size.width, Math.max(wa.x, Math.round(target.x - size.width / 2)));
    const targetY = Math.min(wa.y + wa.height - size.height, Math.max(wa.y, Math.round(target.y - size.height / 2)));
    const dx = targetX - bounds.x;
    const dy = targetY - bounds.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 12) return false;
    const direction: WalkDirection = Math.abs(dx) > 6 ? (dx > 0 ? 'right' : 'left') : facing;
    const scale = scalePercent / 100;
    // Brisk, responsive stroll (~185 px/s) capped at 2.4s so long cross-screen walks stay snappy.
    const durationMs = Math.max(260, Math.min(2400, (distance / (185 * scale)) * 1000));
    walk = {
      direction,
      startX: bounds.x,
      startY: bounds.y,
      deltaX: dx,
      deltaY: dy,
      width: size.width,
      height: size.height,
      lastX: bounds.x,
      lastY: bounds.y,
      distance,
      durationMs,
      startedAt: performance.now(),
      commanded: true,
    };
    sendCommand({ type: 'walk-start', direction });
    scheduleWalkTick();
    updatePointer();
    return true;
  }

  function setSleeping(next: boolean): void {
    if (sleeping === next) return;
    sleeping = next;
    if (sleeping) finishWalk();
    sendCommand({ type: 'sleeping', sleeping });
    updatePointer();
  }

  function sendAction(action: PetAction): void {
    sendCommand({ type: 'action', action });
  }

  /** Trigger a lightweight tap reaction for a global mouse click (docked peeks lunge in place; never on the pig itself). */
  function sendFollowClick(): void {
    if (
      win.isDestroyed() ||
      !win.isVisible() ||
      docking !== null ||
      sleeping ||
      dragging ||
      menuOpen ||
      duelActive ||
      lockScreenActive ||
      aiming ||
      flying ||
      walk !== null
    ) {
      return;
    }
    const cursor = screen.getCursorScreenPoint();
    const bounds = getCachedContentBounds();
    if (hitTest(bounds, cursor) || quickMusicHitTest(bounds, cursor)) return;
    sendCommand({ type: 'follow-click' });
  }

  function sendFollowKeyboard(ctrlC = false, key?: '6' | '7'): void {
    if (
      win.isDestroyed() ||
      !win.isVisible() ||
      sleeping ||
      dragging ||
      menuOpen ||
      duelActive ||
      lockScreenActive ||
      aiming ||
      flying ||
      walk !== null
    ) {
      return;
    }
    sendCommand({
      type: 'follow-keyboard',
      ...(ctrlC ? { ctrlC: true } : {}),
      ...(key ? { key } : {}),
    });
  }

  function sendFeed(food: FoodId): void {
    sendCommand({ type: 'feed', food });
  }

  function sendSteps(steps: ComboStep[]): void {
    sendCommand({ type: 'run-steps', steps });
  }

  function sendMusic(command: MusicAudioCommand): void {
    sendCommand({ type: 'music', command });
  }

  function sendPreviewVoice(clipId: AuditionItemId): void {
    if (win.isDestroyed()) return;
    sendCommand({ type: 'preview-voice', clipId });
  }

  function sendPreviewBubble(mount?: BubbleMountId, text?: string): void {
    if (win.isDestroyed()) return;
    sendCommand({ type: 'preview-bubble', mount, text });
  }

  function sendSpecialBubble(text: string, holdMs?: number): void {
    if (win.isDestroyed()) return;
    sendCommand({ type: 'special-bubble', text, holdMs });
  }

  function sendPreviewExpression(expression: ExpressionId, durationMs?: number): void {
    if (win.isDestroyed()) return;
    sendCommand({ type: 'preview-expression', expression, durationMs });
  }

  function sendTrackUnlocked(count: number): void {
    if (win.isDestroyed()) return;
    sendCommand({ type: 'track-unlocked', count });
  }

  function sendConfig(config: PetConfig): void {
    sendCommand({
      type: 'config',
      autoWalk: config.autoWalk,
      mirror: config.mirror,
      followKeyboardStyle: config.followKeyboardStyle,
      petScale: config.petScale,
      peekScale: config.peekScale,
      dockMotionEnabled: config.dockMotionEnabled,
      dockBubbleEnabled: config.dockBubbleEnabled,
      heartStyle: config.heartStyle,
      heartCount: config.heartCount,
      actionRounds: config.actionRounds,
      longPressMode: config.longPressMode,
      longPressPool: [...config.longPressPool],
      sonicDurationMs: config.sonicDurationMs,
      laserDurationMs: config.laserDurationMs,
      squealDurationMs: config.squealDurationMs,
      fireDurationMs: config.fireDurationMs,
      firebreathDurationMs: config.firebreathDurationMs,
      railgunDurationMs: config.railgunDurationMs,
      fireworkDurationMs: config.fireworkDurationMs,
      fireworkCount: config.fireworkCount,
      sandevistanDurationMs: config.sandevistanDurationMs,
      purpleDurationMs: config.purpleDurationMs,
      purpleChantMs: config.purpleChantMs,
      meepoDurationMs: config.meepoDurationMs,
      meepoClones: config.meepoClones,
      netDurationMs: config.netDurationMs,
      chargeBurstMode: config.chargeBurstMode,
      randomIdleEnabled: config.randomIdleEnabled,
      randomIdleActions: [...config.randomIdleActions],
      randomIdleMinSec: config.randomIdleMinSec,
      randomIdleMaxSec: config.randomIdleMaxSec,
      petXp: config.petXp,
      customTitle: config.customTitle,
      levelModifierUnlocked: config.levelModifierUnlocked,
      bubbleEnabled: config.bubbleEnabled,
      bubbleChance: config.bubbleChance,
      bubbleCustomLines: config.bubbleCustomLines.map((line) => ({ ...line })),
      bubbleMixBuiltin: config.bubbleMixBuiltin,
      bubbleDisabledMounts: [...config.bubbleDisabledMounts],
      bubbleDisabledLines: [...config.bubbleDisabledLines],
      voiceEnabled: config.voiceEnabled,
      sfxEnabled: config.sfxEnabled,
      voiceVolume: config.voiceVolume,
      voiceMuted: config.voiceMuted,
      musicNotes: config.musicNotes,
      musicQuickHover: config.musicQuickHover,
      quickMusicMode: config.quickMusicMode,
      musicHeadphones: config.musicHeadphones,
      accessories: [...config.accessories],
      expressionEnabled: config.expressionEnabled,
      expressionDurationMs: config.expressionDurationMs,
      voiceUrls: { ...config.voiceUrls },
    });
  }

  function sendIdleBlockers(blockers: { menuOpen: boolean; lockScreenActive: boolean; duelActive: boolean }): void {
    const nextDuelActive = !!blockers.duelActive;
    const nextLockScreenActive = !!blockers.lockScreenActive;
    duelActive = nextDuelActive;
    lockScreenActive = nextLockScreenActive;
    if ((duelActive || lockScreenActive) && walk && !walk.commanded) {
      finishWalk(true, false);
    }
    sendCommand({
      type: 'idle-blockers',
      menuOpen: !!blockers.menuOpen,
      lockScreenActive: nextLockScreenActive,
      duelActive: nextDuelActive,
    });
  }

  function setScale(percent: number): void {
    const next = normalizeScale(percent);
    if (next === scalePercent || win.isDestroyed()) return;
    if (flying) abortFlight();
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
    const size = windowSize();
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
    if (flying) abortFlight();
    if (docking) cancelPendingDock(true);
    peekScalePercent = next;
    // Window stays full-size when docked; renderer updates the peek clip box & hitRegion in place.
    updatePointer();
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
    schedulePointerPoll(POINTER_POLL_ACTIVE_MS);
  }

  /** Drag hovering the head: keep the window drop-capable until cleared. */
  function setDropHover(active: boolean): void {
    if (win.isDestroyed()) return;
    dropHover = active;
    if (active) hoveredHintAt = Date.now();
    updatePointer();
  }

  function dragStart(x: number, y: number): void {
    if (win.isDestroyed()) return;
    if (flying) abortFlight();
    if (docking) cancelPendingDock(true);
    finishWalk();
    const bounds = win.getBounds();
    dragAnchor = { cursorX: x, cursorY: y, winX: bounds.x, winY: bounds.y };
    lastDragBounds = { x: bounds.x, y: bounds.y };
    dragging = true;
    setInteractive(true);
    notifyHover(false);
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
    if (lastDragBounds && next.x === lastDragBounds.x && next.y === lastDragBounds.y) return;
    lastDragBounds = { x: next.x, y: next.y };
    invalidateBoundsCache();
    win.setBounds({ x: next.x, y: next.y, ...size }, false);
  }

  function stopDockGlide(): void {
    if (dockGlideTimer === null) return;
    clearInterval(dockGlideTimer);
    dockGlideTimer = null;
  }

  function sameRect(a: Rectangle, b: Rectangle): boolean {
    return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
  }

  /**
   * Start the symmetric dock-in: keep the window full-size so finishDock() never jumps
   * window origin or clips the backbuffer. If the user released 1–24px from the edge,
   * smoothly glide the window flush over the first 120ms while the ghost dives inward.
   */
  function startDockAnimation(
    side: EdgeDockSide,
    display: Electron.Display,
    current: Rectangle,
  ): void {
    if (docking) cancelPendingDock(true);
    stopDockGlide();
    const wa = display.workArea;
    const size = windowSize();
    const rawX = side === 'left' ? wa.x : wa.x + wa.width - size.width;
    const placed = clampToDisplay(display, rawX, current.y, size);
    const flushRect: Rectangle = { x: placed.x, y: placed.y, ...size };
    docking = { side, origin: current, flush: flushRect };
    sendCommand({ type: 'edge-dock-start', side });
    if (!sameRect(current, flushRect)) {
      const startedAt = performance.now();
      const dx = flushRect.x - current.x;
      const dy = flushRect.y - current.y;
      dockGlideTimer = setInterval(() => {
        if (!docking || win.isDestroyed()) {
          stopDockGlide();
          return;
        }
        const u = Math.min(1, (performance.now() - startedAt) / DOCK_GLIDE_MS);
        const ease = 1 - Math.pow(1 - u, 3);
        win.setBounds(
          {
            x: Math.round(current.x + dx * ease),
            y: Math.round(current.y + dy * ease),
            width: flushRect.width,
            height: flushRect.height,
          },
          false,
        );
        if (u >= 1) stopDockGlide();
      }, WALK_TICK_MS);
    }
    hoveredHintAt = Date.now();
    updatePointer();
  }

  /** Renderer finished the dock-in ghost animation and atomically swapped to the static peek. */
  function finishDock(side: EdgeDockSide): void {
    if (!docking || docking.side !== side || win.isDestroyed()) return;
    stopDockGlide();
    const pending = docking;
    docking = null;
    docked = pending.side;
    if (!sameRect(win.getBounds(), pending.flush)) {
      win.setBounds(pending.flush, false);
    }
    sendCommand({ type: 'edge-docked', side: pending.side });
    options.onPositionCommit({ x: pending.flush.x, y: pending.flush.y }, pending.side);
    hoveredHintAt = Date.now();
    updatePointer();
  }

  function cancelPendingDock(notifyRenderer: boolean): void {
    stopDockGlide();
    if (!docking) return;
    const pending = docking;
    docking = null;
    if (win.isDestroyed()) return;
    if (notifyRenderer) sendCommand({ type: 'edge-dock-cancel' });
    if (!sameRect(win.getBounds(), pending.origin)) {
      win.setBounds({ x: pending.origin.x, y: pending.origin.y, ...windowSize() }, false);
    }
    options.onPositionCommit({ x: pending.origin.x, y: pending.origin.y }, null);
    hoveredHintAt = Date.now();
    updatePointer();
  }

  /** Renderer cancelled its dock-in animation (pointerdown/right-click/Esc/blur). */
  function cancelDock(): void {
    cancelPendingDock(false);
  }

  let flightHome: Rectangle | null = null;
  let flightKind: 'sonic' | 'ram' | 'meepo' | null = null;
  let flightCancelCb: (() => void) | null = null;
  let triggerMeepoReturn: (() => void) | null = null;

  function stopFlightTimer(): void {
    if (flightTimer === null) return;
    clearTimeout(flightTimer);
    flightTimer = null;
  }

  /** Stop any pet-window flight and put the real pig back at its persisted home bounds. */
  function abortFlight(): void {
    if (!flying) return;
    stopFlightTimer();
    const cancelCb = flightCancelCb;
    flightCancelCb = null;
    triggerMeepoReturn = null;
    flightKind = null;
    flying = false;
    const home = flightHome;
    flightHome = null;
    if (cancelCb) {
      try {
        cancelCb();
      } catch (error) {
        console.error('[qunyou-pet] flight cancel failed:', error);
      }
    }
    if (home && !win.isDestroyed()) win.setBounds(home, false);
    if (!win.isDestroyed()) sendCommand({ type: 'long-press-flight', mode: null });
    updatePointer();
  }

  /**
   * Sonic: the real pet window (not a clone) spins across the display with gravity and
   * wall/floor bounces; when the duration or bounce cap is reached it glides back home,
   * leaving the persisted window position untouched.
   */
  function playSonicFlight(options: {
    target: { x: number; y: number };
    charge: number;
    facing: WalkDirection;
    durationMs: number;
    maxBounces: number;
    gravity: number;
    onLaunch?: (intensity: number) => void;
    onBounce?: (point: { x: number; y: number }, intensity: number) => void;
  }): void {
    if (win.isDestroyed() || flying || docking) return;
    const home = win.getBounds();
    const width = home.width;
    const height = home.height;
    const halfW = width / 2;
    const halfH = height / 2;
    const homeX = home.x + halfW;
    const homeY = home.y + halfH;
    const display = screen.getDisplayNearestPoint({ x: Math.round(homeX), y: Math.round(homeY) });
    const db = display.bounds;
    const minX = db.x + halfW;
    const maxX = db.x + db.width - halfW;
    const minY = db.y + halfH;
    const maxY = db.y + db.height - halfH;
    let x = Math.min(maxX, Math.max(minX, homeX));
    let y = Math.min(maxY, Math.max(minY, homeY));
    let lastWinX = home.x;
    let lastWinY = home.y;
    const dx = options.target.x - homeX;
    const dy = options.target.y - homeY;
    const distance = Math.hypot(dx, dy);
    const dir =
      distance < 0.5
        ? { x: options.facing === 'right' ? 1 : -1, y: 0 }
        : { x: dx / distance, y: dy / distance };
    const displayDiag = Math.hypot(db.width, db.height);
    const launchSpeed = sonicLaunchSpeed(options.charge, distance, displayDiag);
    const scaleFactor = width / PET_BASE_SIZE;
    let vx = dir.x * launchSpeed;
    let vy = dir.y * launchSpeed;
    let spinReserve = sonicChargeOmega(options.charge);
    let spinDir: -1 | 1 =
      Math.abs(dx) > 12 ? (dx >= 0 ? 1 : -1) : options.facing === 'right' ? 1 : -1;
    const life = Math.min(6, Math.max(0.5, options.durationMs / 1000));
    const maxBounces = Math.max(1, Math.round(options.maxBounces));
    let elapsed = 0;
    let bounces = 0;
    let fadeStartAt = -1;
    let phase: 'fly' | 'return' = 'fly';
    let returnStart = 0;
    let returnFromX = x;
    let returnFromY = y;
    let last = performance.now();
    let lastTelemetryAt = 0;
    let lastSentOmega = Number.NaN;
    let lastSentGlow = Number.NaN;

    const pushSpinTelemetry = (now: number, force = false): void => {
      if (!force && now - lastTelemetryAt < 60) return;
      const curSpeed = Math.hypot(vx, vy);
      const omega = spinDir * sonicFlightOmega(spinReserve, curSpeed, scaleFactor);
      const glow = sonicSpeedIntensity(curSpeed);
      if (
        !force &&
        Math.abs(omega - lastSentOmega) < 0.35 &&
        Math.abs(glow - lastSentGlow) < 0.04
      ) {
        return;
      }
      lastTelemetryAt = now;
      lastSentOmega = omega;
      lastSentGlow = glow;
      sendCommand({ type: 'long-press-flight', mode: 'sonic', phase: 'fly', omega, glow });
    };

    flightHome = home;
    flightKind = 'sonic';
    flightCancelCb = null;
    triggerMeepoReturn = null;
    flying = true;
    stopFlightTimer();
    updatePointer();
    pushSpinTelemetry(last, true);
    try {
      options.onLaunch?.(sonicSpeedIntensity(launchSpeed));
    } catch {
      // Ignore overlay callback errors during teardown.
    }

    const step = (): void => {
      flightTimer = null;
      if (!flying) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (phase === 'fly') {
        elapsed += dt;
        const capEnd = fadeStartAt >= 0 ? Math.min(life, fadeStartAt + 0.28) : life;
        if (elapsed >= capEnd) {
          phase = 'return';
          returnStart = now;
          returnFromX = x;
          returnFromY = y;
          sendCommand({ type: 'long-press-flight', mode: 'sonic', phase: 'return', omega: 0, glow: 0.2 });
        } else {
          const airDrag = Math.exp(-0.07 * dt);
          vx *= airDrag;
          vy = vy * airDrag + options.gravity * dt;
          spinReserve *= Math.exp(-0.18 * dt);
          x += vx * dt;
          y += vy * dt;
          let bounced = false;
          let hitX = x;
          let hitY = y;
          const impactSpeed = Math.hypot(vx, vy);
          // Below this normal speed a contact is floor/wall settling, not a visible bounce:
          // clamp and kill the normal velocity instead of emitting micro-bounce shockwaves/SFX.
          const MIN_BOUNCE_SPEED = 65;
          const canBounce = bounces < maxBounces;
          if (x < minX) {
            x = minX;
            hitX = db.x + 12;
            if (canBounce && Math.abs(vx) >= MIN_BOUNCE_SPEED) {
              vx = Math.abs(vx) * 0.92;
              spinReserve *= 0.88;
              if (Math.abs(vx) > 35) spinDir = 1;
              bounced = true;
            } else {
              vx = 0;
            }
          } else if (x > maxX) {
            x = maxX;
            hitX = db.x + db.width - 12;
            if (canBounce && Math.abs(vx) >= MIN_BOUNCE_SPEED) {
              vx = -Math.abs(vx) * 0.92;
              spinReserve *= 0.88;
              if (Math.abs(vx) > 35) spinDir = -1;
              bounced = true;
            } else {
              vx = 0;
            }
          }
          if (y < minY) {
            y = minY;
            hitY = db.y + 12;
            if (canBounce && Math.abs(vy) >= MIN_BOUNCE_SPEED) {
              vy = Math.abs(vy) * 0.92;
              spinReserve *= 0.9;
              bounced = true;
            } else {
              vy = 0;
            }
          } else if (y > maxY) {
            y = maxY;
            hitY = db.y + db.height - 12;
            if (canBounce && Math.abs(vy) >= MIN_BOUNCE_SPEED) {
              vy = -Math.abs(vy) * 0.84;
              vx *= 0.95;
              spinReserve *= 0.86;
              bounced = true;
            } else {
              vy = 0;
            }
          }
          if (bounced) {
            bounces += 1;
            if (bounces >= maxBounces) {
              if (fadeStartAt < 0) fadeStartAt = elapsed;
              vx = 0;
              vy = 0;
            }
            pushSpinTelemetry(now, true);
            try {
              options.onBounce?.({ x: hitX, y: hitY }, sonicSpeedIntensity(impactSpeed));
            } catch {
              // Ignore overlay callback errors during teardown.
            }
          } else {
            pushSpinTelemetry(now, false);
          }
          const nextWinX = Math.round(x - halfW);
          const nextWinY = Math.round(y - halfH);
          if (nextWinX !== lastWinX || nextWinY !== lastWinY) {
            lastWinX = nextWinX;
            lastWinY = nextWinY;
            win.setBounds({ x: nextWinX, y: nextWinY, width, height }, false);
          }
        }
      }
      if (phase === 'return') {
        const u = Math.min(1, (now - returnStart) / 280);
        const ease = u * u * (3 - 2 * u);
        x = returnFromX + (homeX - returnFromX) * ease;
        y = returnFromY + (homeY - returnFromY) * ease;
        const nextWinX = Math.round(x - halfW);
        const nextWinY = Math.round(y - halfH);
        if (nextWinX !== lastWinX || nextWinY !== lastWinY) {
          lastWinX = nextWinX;
          lastWinY = nextWinY;
          win.setBounds({ x: nextWinX, y: nextWinY, width, height }, false);
        }
        if (u >= 1) {
          abortFlight();
          return;
        }
      }
      flightTimer = setTimeout(step, 16);
    };
    step();
  }

  /**
   * Ram: the real pet window dashes to the target, shakes there while the overlay cracks the
   * screen, then glides back to its persisted home bounds.
   */
  function playRamDash(target: { x: number; y: number }, onImpact: () => void): void {
    if (win.isDestroyed() || flying || docking) return;
    const home = win.getBounds();
    const width = home.width;
    const height = home.height;
    const halfW = width / 2;
    const halfH = height / 2;
    const homeX = home.x + halfW;
    const homeY = home.y + halfH;
    const display = screen.getDisplayNearestPoint({ x: Math.round(homeX), y: Math.round(homeY) });
    const db = display.bounds;
    const targetX = Math.min(db.x + db.width - halfW, Math.max(db.x + halfW, target.x));
    const targetY = Math.min(db.y + db.height - halfH, Math.max(db.y + halfH, target.y));
    const DASH_MS = 120;
    const SHAKE_MS = 320;
    const RETURN_MS = 260;
    const awayLength = Math.hypot(homeX - targetX, homeY - targetY);
    const awayX = awayLength > 0.5 ? (homeX - targetX) / awayLength : 0;
    const awayY = awayLength > 0.5 ? (homeY - targetY) / awayLength : 0;
    let phase: 'dash' | 'shake' | 'return' = 'dash';
    let phaseStart = performance.now();
    let impacted = false;

    flightHome = home;
    flightKind = 'ram';
    flightCancelCb = null;
    triggerMeepoReturn = null;
    flying = true;
    stopFlightTimer();
    updatePointer();
    sendCommand({ type: 'long-press-flight', mode: 'ram' });

    let lastSetX = home.x;
    let lastSetY = home.y;
    const moveRamWindow = (cx: number, cy: number): void => {
      const rx = Math.round(cx - halfW);
      const ry = Math.round(cy - halfH);
      if (rx === lastSetX && ry === lastSetY) return;
      lastSetX = rx;
      lastSetY = ry;
      win.setBounds({ x: rx, y: ry, width, height }, false);
    };

    const step = (): void => {
      flightTimer = null;
      if (!flying) return;
      const now = performance.now();
      if (phase === 'dash') {
        const u = Math.min(1, (now - phaseStart) / DASH_MS);
        const ease = u * u * u;
        const x = homeX + (targetX - homeX) * ease;
        const y = homeY + (targetY - homeY) * ease;
        moveRamWindow(x, y);
        if (u >= 1) {
          phase = 'shake';
          phaseStart = now;
          if (!impacted) {
            impacted = true;
            try {
              onImpact();
            } catch (error) {
              console.error('[qunyou-pet] ram impact failed:', error);
            }
          }
        }
      } else if (phase === 'shake') {
        const u = Math.min(1, (now - phaseStart) / SHAKE_MS);
        // A sharp knockback pulse away from the impact, then a decaying high-amplitude rattle.
        const knockback = Math.sin(Math.min(1, u * 1.35) * Math.PI) * 26 * (1 - u * 0.35);
        const amp = 18 * (1 - u * 0.82);
        const x = targetX + awayX * knockback + (Math.random() * 2 - 1) * amp;
        const y = targetY + awayY * knockback + (Math.random() * 2 - 1) * amp;
        moveRamWindow(x, y);
        if (u >= 1) {
          phase = 'return';
          phaseStart = now;
        }
      } else {
        const u = Math.min(1, (now - phaseStart) / RETURN_MS);
        const ease = u * u * (3 - 2 * u);
        const x = targetX + (homeX - targetX) * ease;
        const y = targetY + (homeY - targetY) * ease;
        moveRamWindow(x, y);
        if (u >= 1) {
          abortFlight();
          return;
        }
      }
      flightTimer = setTimeout(step, 16);
    };
    step();
  }

  /**
   * Meepo gang relay:
   * 1) Real pig stays at home and whips the opening Earthbind net onto the target (`cast`).
   * 2) Once the net snares the target, real pig dashes over to its ring slot (`run`).
   * 3) On arrival, real pig triggers Poof to summon clones and joins the gang-beat (`supervise`).
   * 4) After cleanup, real pig glides smoothly back home (`return`).
   */
  function playMeepoApproach(meepoOptions: {
    target: { x: number; y: number };
    facing: WalkDirection;
    unit: number;
    fightMs: number;
    cloneCount: number;
    charge: number;
    gopher?: boolean;
    onCast: (safeTarget: { x: number; y: number }) => void;
    onCancel?: () => void;
  }): void {
    // Matches sonic/ram: the settings panel deliberately stays open while the user tests
    // long-press modes directly on the pet, so `menuOpen` must not silently veto the gang fight.
    if (win.isDestroyed() || flying || docking) return;
    finishWalk();
    const home = win.getBounds();
    const width = home.width;
    const height = home.height;
    const halfW = width / 2;
    const halfH = height / 2;
    const homeX = home.x + halfW;
    const homeY = home.y + halfH;
    const display = screen.getDisplayNearestPoint({
      x: Math.round(homeX),
      y: Math.round(homeY),
    });
    const layout = meepoFightLayout(
      meepoOptions.cloneCount,
      meepoOptions.unit,
      display.bounds,
      meepoOptions.target,
    );
    const schedule = meepoHitSchedule(
      layout.actors.length,
      meepoOptions.charge,
      meepoOptions.fightMs,
    );
    const safeFightMs = schedule.fightMs;
    const { cloneSize, ringRadius } = layout;
    const realSlot = layout.actors[0];
    const standoffX = Math.round(realSlot.x);
    const standoffY = Math.round(realSlot.y);
    const opening = meepoOpeningTimeline(
      { x: homeX, y: homeY },
      { x: standoffX, y: standoffY },
      layout.center,
      meepoOptions.facing === 'right',
    );
    const { openingNetFlightMs, moveStartMs, approachMs } = opening;
    const castFacing: WalkDirection = opening.castFaceRight ? 'right' : 'left';
    const moveFacing: WalkDirection =
      Math.abs(standoffX - homeX) >= 6
        ? standoffX > homeX
          ? 'right'
          : 'left'
        : castFacing;
    const fightFacing: WalkDirection = realSlot.faceRight ? 'right' : 'left';
    const gopher = meepoOptions.gopher !== false;
    const realHits = schedule.hits.filter((hit) => hit.actorIndex === 0);

    let phase: 'cast' | 'run' | 'supervise' | 'return' = 'cast';
    let phaseStart = performance.now();
    let returnFromX = standoffX;
    let returnFromY = standoffY;
    let arrivedOnce = false;
    let finishedCleanly = false;
    let appliedCenterX = Math.round(homeX);
    let appliedCenterY = Math.round(homeY);

    const setCenter = (x: number, y: number): void => {
      const rx = Math.round(x);
      const ry = Math.round(y);
      if (rx === appliedCenterX && ry === appliedCenterY) return;
      appliedCenterX = rx;
      appliedCenterY = ry;
      win.setBounds({ x: Math.round(rx - halfW), y: Math.round(ry - halfH), width, height }, false);
    };

    flightHome = home;
    flightKind = 'meepo';
    flightCancelCb = () => {
      if (!finishedCleanly) meepoOptions.onCancel?.();
    };
    triggerMeepoReturn = () => {
      if (!flying || flightKind !== 'meepo' || phase === 'return') return;
      phase = 'return';
      phaseStart = performance.now();
      const cur = win.isDestroyed() ? home : win.getBounds();
      returnFromX = cur.x + halfW;
      returnFromY = cur.y + halfH;
      sendCommand({ type: 'long-press-flight', mode: 'meepo', phase: 'return', facing: fightFacing, gopher });
      stopFlightTimer();
      step();
    };
    flying = true;
    stopFlightTimer();
    updatePointer();

    const emitArrive = (): void => {
      if (arrivedOnce || !flying || flightKind !== 'meepo') return;
      arrivedOnce = true;
      sendCommand({
        type: 'long-press-flight',
        mode: 'meepo',
        phase: 'supervise',
        approachMs,
        fightMs: safeFightMs,
        cloneCount: meepoOptions.cloneCount,
        charge: meepoOptions.charge,
        facing: fightFacing,
        gopher,
      });
    };

    const step = (): void => {
      flightTimer = null;
      if (!flying || flightKind !== 'meepo' || win.isDestroyed()) return;
      const now = performance.now();
      if (phase === 'cast') {
        const elapsed = now - phaseStart;
        // Quick tail-whip hop at home while flinging the opening Earthbind net.
        const hopU = Math.min(1, elapsed / 150);
        const hopY = hopU < 1 ? Math.sin(hopU * Math.PI) * 5.5 : 0;
        setCenter(homeX, homeY - hopY);
        if (elapsed >= moveStartMs) {
          setCenter(homeX, homeY);
          if (approachMs > 0) {
            phase = 'run';
            phaseStart = now;
            sendCommand({
              type: 'long-press-flight',
              mode: 'meepo',
              phase: 'fly',
              approachMs,
              fightMs: safeFightMs,
              cloneCount: meepoOptions.cloneCount,
              charge: meepoOptions.charge,
              facing: moveFacing,
              gopher,
            });
          } else {
            setCenter(standoffX, standoffY);
            phase = 'supervise';
            phaseStart = now;
            emitArrive();
          }
        }
        flightTimer = setTimeout(step, 16);
      } else if (phase === 'run') {
        const u = Math.min(1, (now - phaseStart) / Math.max(1, approachMs));
        const ease = 1 - Math.pow(1 - u, 3);
        const bounces = approachMs >= 260 ? 3 : 2;
        const bob = Math.sin(u * Math.PI * bounces) * 2.5 * (1 - u * 0.25);
        const x = homeX + (standoffX - homeX) * ease;
        const y = homeY + (standoffY - homeY) * ease - Math.abs(bob);
        setCenter(x, y);
        if (u >= 1) {
          setCenter(standoffX, standoffY);
          phase = 'supervise';
          phaseStart = now;
          emitArrive();
        }
        flightTimer = setTimeout(step, 16);
      } else if (phase === 'supervise') {
        const elapsed = now - phaseStart;
        const remaining = safeFightMs + 30 - elapsed;
        if (remaining <= 0) {
          setCenter(standoffX, standoffY);
          phase = 'return';
          phaseStart = now;
          returnFromX = standoffX;
          returnFromY = standoffY;
          sendCommand({ type: 'long-press-flight', mode: 'meepo', phase: 'return', facing: fightFacing, gopher });
          flightTimer = setTimeout(step, 16);
        } else {
          // Real pig lunges on its own turns (actorIndex 0), matching the overlay clones' beat.
          let lx = 0;
          let ly = 0;
          for (const hit of realHits) {
            const u = (elapsed - hit.atMs) / MEEPO_HIT_JUMP_MS;
            if (u <= 0 || u >= 1) continue;
            const dist = ringRadius * 0.28 + (hit.index % 3) * cloneSize * 0.045;
            let k: number;
            if (u <= 0.42) {
              const t = u / 0.42;
              k = 1 - Math.pow(1 - t, 3);
            } else {
              const t = (u - 0.42) / 0.58;
              k = 1 - t * t * (3 - 2 * t);
            }
            lx = realSlot.dirX * dist * k;
            ly = realSlot.dirY * dist * k - 4 * k;
            break;
          }
          setCenter(standoffX + lx, standoffY + ly);
          flightTimer = setTimeout(step, 16);
        }
      } else {
        const u = Math.min(1, (now - phaseStart) / MEEPO_RETURN_MS);
        const ease = u * u * (3 - 2 * u);
        const x = returnFromX + (homeX - returnFromX) * ease;
        const y = returnFromY + (homeY - returnFromY) * ease;
        setCenter(x, y);
        if (u >= 1) {
          finishedCleanly = true;
          abortFlight();
          return;
        }
        flightTimer = setTimeout(step, 16);
      }
    };

    // Start immediately with the opening Earthbind cast from home.
    sendCommand({
      type: 'long-press-flight',
      mode: 'meepo',
      phase: 'cast',
      openingNetFlightMs,
      approachMs,
      fightMs: safeFightMs,
      cloneCount: meepoOptions.cloneCount,
      charge: meepoOptions.charge,
      facing: castFacing,
      gopher,
    });
    try {
      meepoOptions.onCast({ x: meepoOptions.target.x, y: meepoOptions.target.y });
    } catch (error) {
      console.error('[qunyou-pet] meepo cast failed:', error);
    }
    step();
  }

  function playMeepoReturn(): void {
    triggerMeepoReturn?.();
  }

  function cancelFlight(): void {
    abortFlight();
  }

  function expand(): void {
    if (flying) abortFlight();
    if (!docked || win.isDestroyed()) return;
    const prevSide = docked;
    const cur = win.getBounds();
    const display = screen.getDisplayNearestPoint({
      x: Math.round(cur.x + cur.width / 2),
      y: Math.round(cur.y + cur.height / 2),
    });
    docked = null;
    const nextSize = windowSize();
    const placed = clampToDisplay(display, cur.x, cur.y, nextSize);
    const nextRect: Rectangle = { x: placed.x, y: placed.y, ...nextSize };
    if (!sameRect(cur, nextRect)) {
      win.setBounds(nextRect, false);
    }
    const layout = edgePeekLayout(scalePercent, peekScalePercent, prevSide);
    sendCommand({
      type: 'edge-docked',
      side: null,
      from: { x: layout.boxX, y: layout.boxY },
    });
    options.onPositionCommit(placed, null);
    // Keep the window interactive across the expand until the renderer reports its full hit ellipse.
    hoveredHintAt = Date.now();
    updatePointer();
  }

  function dragEnd(): boolean {
    if (!dragAnchor) return false;
    dragAnchor = null;
    lastDragBounds = null;
    dragging = false;
    let startedDock = false;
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
        startedDock = true;
      } else if (docked) {
        docked = null;
        sendCommand({ type: 'edge-docked', side: null });
        options.onPositionCommit({ x: bounds.x, y: bounds.y }, null);
      } else {
        options.onPositionCommit({ x: bounds.x, y: bounds.y }, null);
      }
    }
    updatePointer();
    return startedDock;
  }

  function setMenuOpen(open: boolean, view: PanelView | null = null): void {
    const nextView = open ? view : null;
    const changed = menuOpen !== open || menuView !== nextView;
    menuOpen = open;
    menuView = nextView;
    if (changed) sendCommand({ type: 'panel', open, view: nextView });
    if (open) finishWalk();
    updatePointer();
  }

  /** Keep the capturing pet window interactive while a long-press aim is held off-body. */
  function setAiming(active: boolean): void {
    if (aiming === active) return;
    aiming = active;
    updatePointer();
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

  win.on('move', invalidateBoundsCache);
  win.on('resize', invalidateBoundsCache);
  const onDisplayMetricsChanged = (): void => invalidateBoundsCache();
  screen.on('display-metrics-changed', onDisplayMetricsChanged);

  win.on('hide', () => {
    if (flying) abortFlight();
    stopPointerPoll();
    notifyHover(false);
    sendCommand({ type: 'window-hidden', hidden: true });
    if (dropHover) {
      dropHover = false;
      setInteractive(false);
      sendCommand({ type: 'drop-hover-end' });
    }
  });
  win.on('show', () => {
    invalidateBoundsCache();
    sendCommand({ type: 'window-hidden', hidden: false });
    updatePointer();
  });
  win.once('ready-to-show', () => show());
  // Fallback if ready-to-show never fires for a transparent hidden window.
  win.webContents.once('did-finish-load', () => {
    sendCommand({ type: 'edge-docked', side: docked });
    setTimeout(() => {
      if (!win.isDestroyed() && !win.isVisible()) show();
    }, 400);
  });

  win.on('closed', () => {
    stopPointerPoll();
    screen.removeListener('display-metrics-changed', onDisplayMetricsChanged);
    if (walkTimer !== null) {
      clearTimeout(walkTimer);
      walkTimer = null;
    }
    walk = null;
    dragAnchor = null;
    lastDragBounds = null;
    stopDockGlide();
    docking = null;
    dropHover = false;
    stopFlightTimer();
    flightCancelCb = null;
    triggerMeepoReturn = null;
    flightKind = null;
    flying = false;
    flightHome = null;
  });

  win.loadFile(options.htmlPath).catch((error) => {
    console.error('[qunyou-pet] failed to load renderer:', error);
  });

  return {
    window: win,
    isSleeping: () => sleeping,
    finishDock,
    cancelDock,
    playSonicFlight,
    playRamDash,
    playMeepoApproach,
    playMeepoReturn,
    cancelFlight,
    setSleeping,
    sendAction,
    sendFollowClick,
    sendFollowKeyboard,
    sendFeed,
    sendSteps,
    sendConfig,
    sendIdleBlockers,
    sendMusic,
    sendPreviewVoice,
    sendPreviewBubble,
    sendSpecialBubble,
    sendPreviewExpression,
    sendTrackUnlocked,
    sendSonicBounce: (intensity: number) => {
      if (win.isDestroyed()) return;
      const safe = Number.isFinite(intensity) ? Math.min(1, Math.max(0, intensity)) : 0.6;
      sendCommand({ type: 'sonic-bounce', intensity: safe });
    },
    setScale,
    setPeekScale,
    expand,
    setHitRegion,
    hovered,
    setDropHover,
    dragStart,
    dragMove,
    dragEnd,
    setMenuOpen,
    setAiming,
    walkTo,
    requestWalk,
    cancelWalk,
    show,
  };
}
