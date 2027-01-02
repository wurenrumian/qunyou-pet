import { petWindowPixels, type PetAction } from '../shared/types';

const DRAG_THRESHOLD_PX = 5;
const CHARGE_HOLD_MS = 260;
const FLING_SPEED_PX_PER_S = 1500;

export interface PointerControllerOptions {
  petEl: HTMLElement;
  edgePeekEl: HTMLElement;
  isInsideHit(clientX: number, clientY: number): boolean;
  getPetScalePercent(): number;
  getFlightActive(): boolean;
  getDockState(): {
    edgeDocked: 'left' | 'right' | null;
    dockEntranceSide: 'left' | 'right' | null;
    edgeExpandSide: 'left' | 'right' | null;
    dockedExpansionPending: boolean;
  };
  setDockedExpansionPending(pending: boolean): void;
  cancelDockEntrance(): void;
  finishEdgeExpand(flush: boolean): void;
  queueExpandClick(): void;
  queueExpandMenu(toggleIfExpanding?: boolean): void;
  expandPetIpc(): void;
  getSleeping(): boolean;
  wakeFromSleep(): void;
  wakeIpc(): void;
  applySleepingFalse(): void;
  clearDropHover(): void;
  cancelActionSequence(): void;
  cancelFeed(): void;
  stopHoofTaps(): void;
  isCharging(): boolean;
  beginCharge(): void;
  updateChargeAim(screenX: number, screenY: number): void;
  cancelCharge(): void;
  releaseCharge(): void;
  onDragStart(): void;
  dragStartIpc(x: number, y: number): void;
  dragMoveIpc(x: number, y: number): void;
  dragEndIpc(): Promise<{ docked: boolean }>;
  onDragFinished(action: PetAction | null): void;
  onClick(): void;
  onContextMenuOpen(): void;
  onHoveredIpc(): void;
  onStateChanged(): void;
  scheduleIdleWalk(): void;
}

export interface PointerStateSnapshot {
  readonly activePointerId: number | null;
  readonly dragStarted: boolean;
  readonly chargeHoldPending: boolean;
  readonly pointerScreen: { readonly x: number; readonly y: number };
}

export interface PointerController {
  getState(): PointerStateSnapshot;
  setSuppressClick(next: boolean): void;
  /** Idempotent abort for blur, window-hidden, Escape, or save-slot reset (never fires click reward). */
  cancelActiveInteraction(): void;
  destroy(): void;
}

/**
 * Owns pointer gesture discrimination (click / double-click / long-press hold / drag / fling),
 * pointer capture handoff, hover move hints, contextmenu, and idempotent cancellation.
 */
export function createPointerController(options: PointerControllerOptions): PointerController {
  let activePointerId: number | null = null;
  let dragStarted = false;
  let suppressClick = false;
  let chargeHoldTimer: number | null = null;
  let pointerDownAt = { x: 0, y: 0 };
  let pointerScreen = { x: 0, y: 0 };
  let dragSamples: { t: number; x: number; y: number }[] = [];
  let lastHoverReportAt = 0;

  function clearChargeHoldTimer(): void {
    if (chargeHoldTimer === null) return;
    window.clearTimeout(chargeHoldTimer);
    chargeHoldTimer = null;
  }

  function sampledSpeed(): number {
    const now = performance.now();
    const recent = dragSamples.filter((s) => now - s.t <= 130);
    if (recent.length < 2) return 0;
    const first = recent[0];
    const last = recent[recent.length - 1];
    const dt = Math.max(1, last.t - first.t) / 1000;
    return Math.hypot(last.x - first.x, last.y - first.y) / dt;
  }

  function isInsideQuickMusic(clientX: number, clientY: number): boolean {
    const dock = options.getDockState();
    if (dock.edgeDocked || dock.dockEntranceSide !== null) return false;
    const cx = (window.innerWidth || petWindowPixels(options.getPetScalePercent())) / 2;
    const dx = clientX - cx;
    const dy = clientY - 19;
    if (dx * dx + dy * dy <= 23 * 23) return true;
    return Math.abs(dx) <= 42 && clientY >= 0 && clientY <= 36;
  }

  function cancelActiveInteraction(): void {
    clearChargeHoldTimer();
    const wasCharging = options.isCharging();
    if (wasCharging) {
      options.cancelCharge();
    }
    const wasDragging = dragStarted;
    const pointerId = activePointerId;
    if (pointerId !== null) {
      suppressClick = true;
      activePointerId = null;
      dragStarted = false;
      options.setDockedExpansionPending(false);
      for (const surface of [options.petEl, options.edgePeekEl]) {
        try {
          surface.releasePointerCapture(pointerId);
        } catch {
          // Capture already lost or on the other surface.
        }
      }
      if (wasDragging) {
        void options.dragEndIpc().then(({ docked }) => {
          if (!docked) options.petEl.classList.remove('dragging');
          options.scheduleIdleWalk();
        });
      }
    }
    const dock = options.getDockState();
    if (dock.dockEntranceSide !== null) options.cancelDockEntrance();
    if (dock.edgeExpandSide !== null) options.finishEdgeExpand(false);
    options.onStateChanged();
  }

  function onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 || activePointerId !== null) return;
    if (options.getFlightActive()) return;
    if (!options.isInsideHit(e.clientX, e.clientY)) return;
    e.preventDefault();
    options.clearDropHover();
    const dock = options.getDockState();
    if (dock.dockEntranceSide !== null) options.cancelDockEntrance();
    if (dock.edgeDocked) {
      if (options.getSleeping()) {
        options.wakeIpc();
        options.applySleepingFalse();
      }
      activePointerId = e.pointerId;
      dragStarted = false;
      suppressClick = false;
      options.setDockedExpansionPending(true);
      pointerDownAt = { x: e.screenX, y: e.screenY };
      pointerScreen = { x: e.screenX, y: e.screenY };
      dragSamples = [{ t: performance.now(), x: e.screenX, y: e.screenY }];
      try {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      } catch {
        // Pointer already released.
      }
      options.expandPetIpc();
      options.onStateChanged();
      options.scheduleIdleWalk();
      return;
    }
    if (options.getSleeping()) options.wakeFromSleep();
    options.cancelActionSequence();
    options.cancelFeed();
    options.stopHoofTaps();
    activePointerId = e.pointerId;
    dragStarted = false;
    suppressClick = false;
    pointerDownAt = { x: e.screenX, y: e.screenY };
    pointerScreen = { x: e.screenX, y: e.screenY };
    dragSamples = [{ t: performance.now(), x: e.screenX, y: e.screenY }];
    options.onStateChanged();
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // Pointer already released; pointerup/pointercancel will clean up.
    }
    clearChargeHoldTimer();
    chargeHoldTimer = window.setTimeout(() => {
      chargeHoldTimer = null;
      options.beginCharge();
    }, CHARGE_HOLD_MS);
    options.scheduleIdleWalk();
  }

  function onPointerMove(e: PointerEvent): void {
    if (e.pointerId !== activePointerId) return;
    const dock = options.getDockState();
    if (dock.dockedExpansionPending) return;
    pointerScreen = { x: e.screenX, y: e.screenY };
    if (options.isCharging()) {
      options.updateChargeAim(e.screenX, e.screenY);
      return;
    }
    const now = performance.now();
    if (!dragStarted) {
      const dx = e.screenX - pointerDownAt.x;
      const dy = e.screenY - pointerDownAt.y;
      if (Math.hypot(dx, dy) <= DRAG_THRESHOLD_PX) return;
      dragStarted = true;
      clearChargeHoldTimer();
      if (dock.edgeExpandSide !== null) options.finishEdgeExpand(false);
      suppressClick = false;
      options.onDragStart();
      options.onStateChanged();
      dragSamples = [{ t: now, x: e.screenX, y: e.screenY }];
      options.dragStartIpc(pointerDownAt.x, pointerDownAt.y);
      options.dragMoveIpc(e.screenX, e.screenY);
      return;
    }
    dragSamples.push({ t: now, x: e.screenX, y: e.screenY });
    if (dragSamples.length > 16) dragSamples.shift();
    options.dragMoveIpc(e.screenX, e.screenY);
  }

  function finishPointer(e: PointerEvent, cancelled: boolean): void {
    if (e.pointerId !== activePointerId) return;
    const wasDragging = dragStarted;
    const wasCharging = options.isCharging();
    const wasSuppressed = suppressClick;
    activePointerId = null;
    dragStarted = false;
    suppressClick = false;
    clearChargeHoldTimer();
    options.onStateChanged();
    try {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    } catch {
      // Capture already lost.
    }
    if (wasDragging) {
      const speed = cancelled ? 0 : sampledSpeed();
      void options.dragEndIpc().then(({ docked }) => {
        if (docked) return;
        options.petEl.classList.remove('dragging');
        const dock = options.getDockState();
        if (
          !cancelled &&
          !dock.edgeDocked &&
          dock.dockEntranceSide === null &&
          activePointerId === null &&
          !dragStarted
        ) {
          options.onDragFinished(speed > FLING_SPEED_PX_PER_S ? 'spin' : 'bounce');
        }
        options.scheduleIdleWalk();
      });
      return;
    }
    if (wasCharging) {
      if (cancelled) options.cancelCharge();
      else options.releaseCharge();
      options.scheduleIdleWalk();
      return;
    }
    if (cancelled || wasSuppressed) {
      options.scheduleIdleWalk();
      return;
    }
    const dock = options.getDockState();
    if (dock.edgeDocked) {
      options.queueExpandClick();
      options.expandPetIpc();
      options.scheduleIdleWalk();
      return;
    }
    if (dock.edgeExpandSide !== null) {
      options.queueExpandClick();
      options.scheduleIdleWalk();
      return;
    }
    options.onClick();
  }

  const onPointerUp = (e: PointerEvent): void => finishPointer(e, false);
  const onPointerCancel = (e: PointerEvent): void => finishPointer(e, true);
  const onLostPointerCapture = (e: PointerEvent): void => finishPointer(e, true);

  for (const surface of [options.petEl, options.edgePeekEl]) {
    surface.addEventListener('pointerdown', onPointerDown);
    surface.addEventListener('pointermove', onPointerMove);
    surface.addEventListener('pointerup', onPointerUp);
    surface.addEventListener('pointercancel', onPointerCancel);
  }
  options.petEl.addEventListener('lostpointercapture', onLostPointerCapture);

  const onMouseMove = (e: MouseEvent): void => {
    const now = performance.now();
    if (now - lastHoverReportAt < 60) return;
    if (options.isInsideHit(e.clientX, e.clientY) || isInsideQuickMusic(e.clientX, e.clientY)) {
      lastHoverReportAt = now;
      options.onHoveredIpc();
    }
  };
  const onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    if (options.getFlightActive()) return;
    const dock = options.getDockState();
    if (dock.dockEntranceSide !== null) options.cancelDockEntrance();
    if (dock.edgeDocked) {
      options.cancelActionSequence();
      options.queueExpandMenu(false);
      options.expandPetIpc();
      return;
    }
    if (dock.edgeExpandSide !== null) {
      options.queueExpandMenu(true);
      return;
    }
    options.cancelActionSequence();
    options.cancelCharge();
    options.cancelFeed();
    options.clearDropHover();
    if (activePointerId !== null) {
      suppressClick = true;
      return;
    }
    options.onContextMenuOpen();
  };
  const onDragStart = (e: DragEvent): void => e.preventDefault();
  const onBlur = (): void => cancelActiveInteraction();
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    const dock = options.getDockState();
    if (dock.dockEntranceSide !== null) {
      options.cancelDockEntrance();
      return;
    }
    if (dock.edgeExpandSide !== null) {
      options.finishEdgeExpand(false);
      return;
    }
    if (options.isCharging()) {
      cancelActiveInteraction();
    }
  };

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('dragstart', onDragStart);
  window.addEventListener('blur', onBlur);
  window.addEventListener('keydown', onKeyDown);

  return {
    getState: () => ({
      activePointerId,
      dragStarted,
      chargeHoldPending: chargeHoldTimer !== null,
      pointerScreen: { x: pointerScreen.x, y: pointerScreen.y },
    }),
    setSuppressClick: (next) => {
      suppressClick = next;
    },
    cancelActiveInteraction,
    destroy: () => {
      clearChargeHoldTimer();
      for (const surface of [options.petEl, options.edgePeekEl]) {
        surface.removeEventListener('pointerdown', onPointerDown);
        surface.removeEventListener('pointermove', onPointerMove);
        surface.removeEventListener('pointerup', onPointerUp);
        surface.removeEventListener('pointercancel', onPointerCancel);
      }
      options.petEl.removeEventListener('lostpointercapture', onLostPointerCapture);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
