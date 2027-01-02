import {
  DOCK_BUBBLE_ENABLED_DEFAULT,
  DOCK_MOTION_ENABLED_DEFAULT,
  EDGE_PEEK_SCALE_DEFAULT,
  edgePeekLayout,
  type EdgeDockSide,
  type HitEllipse,
} from '../shared/types';
import { TAP_MS, buildTapFrames } from './action-meta';

/** Inward clip slack so docked tap/bounce reactions never clip the snout at the clip-box edge. */
const DOCK_REACTION_ROOM_PX = 24;
const DOCK_BUBBLE_FIRST_MIN_MS = 1600;
const DOCK_BUBBLE_FIRST_MAX_MS = 3200;
const DOCK_BUBBLE_INTERVAL_MIN_MS = 22_000;
const DOCK_BUBBLE_INTERVAL_MAX_MS = 44_000;
/** Peek-to-full / full-to-peek shared transition duration so dock and expand stay symmetric. */
const EDGE_EXPAND_MS = 300;
/** Sway box inside the 220px stage (keep in sync with `.sway` in style.css). */
const STAGE_PIG_BOX = { left: 16, top: 12, size: 188 };
const EXPAND_PULL = [0, 0.24, 0.58, 1.055, 0.985, 1] as const;
const EXPAND_AT = [0, 0.3, 0.46, 0.62, 0.82, 1] as const;

export interface DockControllerOptions {
  petEl: HTMLElement;
  breatheEl: HTMLElement;
  edgePeekEl: HTMLElement;
  edgeExpandEl: HTMLElement;
  setHitRegion(region: HitEllipse): void;
  applyStageHitRegion(): void;
  applyWholeWindowHitRegion(): void;
  finishDockIpc(side: EdgeDockSide): void;
  cancelDockIpc(): void;
  expandPetIpc(): void;
  showMenuIpc(): void;
  getPetScalePercent(): number;
  getStageScale(): number;
  getMirrored(): boolean;
  getSleeping(): boolean;
  getActivePointerId(): number | null;
  getDragStarted(): boolean;
  setSuppressClick(next: boolean): void;
  getRandomIdleIntervalSec(): { min: number; max: number };
  canDockBubble(): boolean;
  canDockIdle(): boolean;
  onSyncDockActive(docked: boolean): void;
  onTriggerBubble(mount: 'dock' | 'idle'): void;
  onDismissDockBubble(): void;
  onEnsureClonesSynced(): void;
  onDockedEntered(): void;
  onDockedExited(): void;
  onFinishExpandClicks(clicks: number, menu: boolean, playDefaultBounce: boolean): void;
  onStateChanged(): void;
  animateHoofTap(hoof: Element | null): void;
  nextHoofIndex(): number;
}

export interface DockStateSnapshot {
  readonly edgeDocked: EdgeDockSide | null;
  readonly dockEntranceSide: EdgeDockSide | null;
  readonly edgeExpandSide: EdgeDockSide | null;
  readonly dockedExpansionPending: boolean;
  readonly peekScalePercent: number;
  readonly dockMotionEnabled: boolean;
  readonly dockBubbleEnabled: boolean;
}

export interface DockController {
  getState(): DockStateSnapshot;
  isDockMotionAllowed(): boolean;
  setSettings(next: {
    peekScalePercent: number;
    dockMotionEnabled: boolean;
    dockBubbleEnabled: boolean;
    bubbleEnabled: boolean;
    wasBubbleEnabled: boolean;
  }): void;
  setDockedExpansionPending(pending: boolean): void;
  queueExpandClick(): void;
  queueExpandMenu(toggleIfExpanding?: boolean): void;
  expandImmediately(): void;
  applyPeekStyle(side: EdgeDockSide): void;
  syncPresentation(): void;
  syncBubbleTimer(first?: boolean): void;
  syncIdleTimer(): void;
  clearTimersAndReactionsOnHide(): void;
  playDockEntrance(side: EdgeDockSide): void;
  cancelDockEntrance(notifyMain?: boolean): void;
  finishEdgeExpand(flush: boolean): void;
  applyEdgeDocked(
    side: EdgeDockSide | null,
    options?: { expandFrom?: { x: number; y: number }; skipExpandMotion?: boolean },
  ): void;
  consumeSkipNextExpandMotion(): boolean;
  resetSkipNextExpandMotion(): void;
  tapPeekFront(): void;
  tapPeekFrontHoof(): void;
  destroy(): void;
}

function buildExpandKeyframes(
  startTx: number,
  startTy: number,
  startSx: number,
  startSy: number,
  startOpacity: number,
  scaleK: number,
  endFlip: number,
): Keyframe[] {
  const startFlip = startSx < 0 ? -1 : 1;
  const flipping = startFlip !== endFlip;
  const frames: Keyframe[] = [];
  for (let i = 0; i < EXPAND_AT.length; i += 1) {
    const q = EXPAND_PULL[i];
    const t = EXPAND_AT[i];
    const base = scaleK + (1 - scaleK) * q;
    let sx: number;
    let sy: number;
    if (i === 0) {
      sx = startSx;
      sy = startSy;
    } else if (i === EXPAND_AT.length - 1) {
      sx = endFlip;
      sy = 1;
    } else if (flipping) {
      const sign = i <= 2 ? startFlip : endFlip;
      const kx = i === 1 ? 1.055 : i === 2 ? 0.18 : i === 3 ? 1.085 : 0.972;
      const ky = i === 1 ? 0.95 : i === 2 ? 1.04 : i === 3 ? 0.925 : 1.028;
      sx = sign * base * kx;
      sy = base * ky;
    } else {
      const kx = i === 1 ? 1.06 : i === 2 ? 0.965 : i === 3 ? 1.055 : 0.975;
      const ky = i === 1 ? 0.95 : i === 2 ? 1.03 : i === 3 ? 0.955 : 1.025;
      sx = endFlip * base * kx;
      sy = base * ky;
    }
    const opacity =
      i === 0 ? startOpacity : i === 1 ? Math.min(1, startOpacity + 0.7 * (1 - startOpacity)) : 1;
    frames.push({
      offset: t,
      transform: `translate(${(startTx * (1 - q)).toFixed(2)}px, ${(startTy * (1 - q)).toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
      opacity: opacity.toFixed(3),
      ...(i < EXPAND_AT.length - 1
        ? {
            easing:
              i === 0
                ? 'cubic-bezier(0.28, 0.62, 0.36, 1)'
                : i === 1
                  ? 'cubic-bezier(0.4, 0, 0.6, 1)'
                  : i === 2
                    ? 'cubic-bezier(0.18, 0.72, 0.32, 1)'
                    : i === 3
                      ? 'cubic-bezier(0.36, 0, 0.42, 1)'
                      : 'cubic-bezier(0.25, 0.4, 0.4, 1)',
          }
        : {}),
    });
  }
  return frames;
}

function reverseEasing(easing: string | undefined): string | undefined {
  if (!easing) return undefined;
  const match = easing.match(
    /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/,
  );
  if (!match) return easing;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  const fmt = (value: number): string => Number(value.toFixed(4)).toString();
  return `cubic-bezier(${fmt(1 - x2)}, ${fmt(1 - y2)}, ${fmt(1 - x1)}, ${fmt(1 - y1)})`;
}

function buildDockKeyframes(
  peekTx: number,
  peekTy: number,
  peekFlip: number,
  scaleK: number,
  endFlip: number,
  fromX: number,
  fromY: number,
): Keyframe[] {
  const forward = buildExpandKeyframes(
    peekTx,
    peekTy,
    peekFlip * scaleK,
    scaleK,
    1,
    scaleK,
    endFlip,
  );
  const frames: Keyframe[] = [];
  const count = forward.length;
  for (let j = 0; j < count; j += 1) {
    const src = forward[count - 1 - j];
    const srcOffset = typeof src.offset === 'number' ? src.offset : 1 - j / (count - 1);
    const offset = 1 - srcOffset;
    const transform = String(src.transform ?? '');
    const match = transform.match(
      /^translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\((-?[\d.]+),\s*(-?[\d.]+)\)$/,
    );
    let nextTransform = transform;
    if (match) {
      const tx = Number(match[1]) + fromX * (1 - offset);
      const ty = Number(match[2]) + fromY * (1 - offset);
      nextTransform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${match[3]}, ${match[4]})`;
    }
    const easing =
      j < count - 1
        ? reverseEasing(String(forward[count - 2 - j].easing ?? '') || undefined)
        : undefined;
    frames.push({
      offset,
      transform: nextTransform,
      opacity: src.opacity,
      ...(easing ? { easing } : {}),
    });
  }
  return frames;
}

/**
 * Owns edge-docked peek/expand SVG clones, symmetric dock/expand WAAPI transitions,
 * docked bubble/idle/reaction timers, and idempotent cancellation.
 */
export function createDockController(options: DockControllerOptions): DockController {
  const expandPigEl = document.createElement('div');
  expandPigEl.className = 'expand-pig';

  let edgeDocked: EdgeDockSide | null = null;
  let dockedExpansionPending = false;
  let peekScalePercent = EDGE_PEEK_SCALE_DEFAULT;
  let dockMotionEnabled = DOCK_MOTION_ENABLED_DEFAULT;
  let dockBubbleEnabled = DOCK_BUBBLE_ENABLED_DEFAULT;
  let dockBubbleTimer: number | null = null;
  let dockIdleTimer: number | null = null;
  let dockReactionTimer: number | null = null;
  let dockTapAnim: Animation | null = null;
  let dockEntranceSide: EdgeDockSide | null = null;
  let dockEntranceAnim: Animation | null = null;
  let dockEntranceToken = 0;
  let edgeExpandSide: EdgeDockSide | null = null;
  let edgeExpandAnim: Animation | null = null;
  let edgeExpandToken = 0;
  let pendingExpandClicks = 0;
  let pendingExpandMenu = false;
  let skipNextExpandMotion = false;
  let peekPigBuilt = false;

  function ensurePeekPigBuilt(): void {
    if (peekPigBuilt) return;
    const source = document.getElementById('pig');
    if (!source) return;
    peekPigBuilt = true;
    const peek = source.cloneNode(true) as SVGSVGElement;
    peek.removeAttribute('id');
    peek.removeAttribute('aria-label');
    peek.setAttribute('aria-hidden', 'true');
    peek.classList.remove('sprite', 'pig-svg');
    peek.classList.add('peek-pig');
    options.edgePeekEl.replaceChildren(peek);
    const ghost = peek.cloneNode(true) as SVGSVGElement;
    ghost.classList.remove('peek-pig');
    ghost.classList.add('expand-svg');
    const micSource = document.querySelector<SVGGElement>('#pet .acc-mic-stand .acc-mic');
    if (micSource) {
      peek.appendChild(micSource.cloneNode(true));
      ghost.appendChild(micSource.cloneNode(true));
    }
    expandPigEl.replaceChildren(ghost);
    options.edgeExpandEl.replaceChildren(expandPigEl);
    options.onEnsureClonesSynced();
  }

  function isDockMotionAllowed(): boolean {
    return (
      edgeDocked !== null &&
      dockMotionEnabled &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function applyPeekStyle(side: EdgeDockSide): void {
    const layout = edgePeekLayout(options.getPetScalePercent(), peekScalePercent, side);
    const room =
      side === 'right' ? Math.min(DOCK_REACTION_ROOM_PX, layout.boxX) : DOCK_REACTION_ROOM_PX;
    const boxX = side === 'right' ? layout.boxX - room : layout.boxX;
    const pigLeft = side === 'right' ? layout.left + room : layout.left;
    options.edgePeekEl.style.setProperty('--peek-box-x', `${boxX}px`);
    options.edgePeekEl.style.setProperty('--peek-box-y', `${layout.boxY}px`);
    options.edgePeekEl.style.setProperty('--peek-window-w', `${layout.width + room}px`);
    options.edgePeekEl.style.setProperty('--peek-window-h', `${layout.height}px`);
    options.edgePeekEl.style.setProperty('--peek-size', `${layout.pigSize}px`);
    options.edgePeekEl.style.setProperty('--peek-top', `${layout.top}px`);
    options.edgePeekEl.style.setProperty('--peek-left', `${pigLeft}px`);
    options.setHitRegion({
      cx: layout.boxX + layout.width / 2,
      cy: layout.boxY + layout.height / 2,
      rx: layout.width / 2,
      ry: layout.height / 2,
    });
  }

  function syncPresentation(): void {
    const docked = edgeDocked !== null;
    document.body.classList.toggle('dock-motion', dockMotionEnabled);
    document.body.classList.toggle('dock-sleeping', docked && options.getSleeping());
    if (docked && edgeDocked) {
      document.body.dataset.dockSide = edgeDocked;
    } else {
      delete document.body.dataset.dockSide;
    }
  }

  function clearDockBubbleTimer(): void {
    if (dockBubbleTimer === null) return;
    window.clearTimeout(dockBubbleTimer);
    dockBubbleTimer = null;
  }

  function scheduleDockBubble(first: boolean): void {
    clearDockBubbleTimer();
    if (!options.canDockBubble()) return;
    const min = first ? DOCK_BUBBLE_FIRST_MIN_MS : DOCK_BUBBLE_INTERVAL_MIN_MS;
    const max = first ? DOCK_BUBBLE_FIRST_MAX_MS : DOCK_BUBBLE_INTERVAL_MAX_MS;
    const delay = min + Math.random() * (max - min);
    dockBubbleTimer = window.setTimeout(() => {
      dockBubbleTimer = null;
      if (!options.canDockBubble()) return;
      options.onTriggerBubble('dock');
      scheduleDockBubble(false);
    }, delay);
  }

  function syncBubbleTimer(first = false): void {
    if (!options.canDockBubble()) {
      clearDockBubbleTimer();
      return;
    }
    if (dockBubbleTimer !== null) return;
    scheduleDockBubble(first);
  }

  function stopDockTap(): void {
    if (dockTapAnim === null) return;
    try {
      dockTapAnim.cancel();
    } catch {
      // Already finished or cancelled.
    }
    dockTapAnim = null;
  }

  function clearDockReaction(): void {
    if (dockReactionTimer !== null) {
      window.clearTimeout(dockReactionTimer);
      dockReactionTimer = null;
    }
    stopDockTap();
    options.edgePeekEl.querySelector('.peek-pig')?.classList.remove('dock-react-idle');
  }

  function playDockReaction(durationMs: number): void {
    if (!isDockMotionAllowed()) return;
    const pig = options.edgePeekEl.querySelector<SVGElement>('.peek-pig');
    if (!pig) return;
    clearDockReaction();
    void pig.clientWidth;
    pig.classList.add('dock-react-idle');
    dockReactionTimer = window.setTimeout(() => {
      dockReactionTimer = null;
      pig.classList.remove('dock-react-idle');
    }, durationMs);
  }

  function clearDockIdleTimer(): void {
    if (dockIdleTimer === null) return;
    window.clearTimeout(dockIdleTimer);
    dockIdleTimer = null;
  }

  function scheduleDockIdle(): void {
    clearDockIdleTimer();
    if (!options.canDockIdle()) return;
    const { min, max } = options.getRandomIdleIntervalSec();
    const minMs = Math.max(1000, min * 1000);
    const maxMs = Math.max(minMs, max * 1000);
    const delay = minMs + Math.random() * (maxMs - minMs);
    dockIdleTimer = window.setTimeout(() => {
      dockIdleTimer = null;
      if (!options.canDockIdle()) return;
      playDockReaction(1600);
      options.onTriggerBubble('idle');
      scheduleDockIdle();
    }, delay);
  }

  function syncIdleTimer(): void {
    if (!options.canDockIdle()) {
      clearDockIdleTimer();
      return;
    }
    if (dockIdleTimer !== null) return;
    scheduleDockIdle();
  }

  function clearPendingExpand(): void {
    pendingExpandClicks = 0;
    pendingExpandMenu = false;
  }

  function stopEdgeExpand(clearPending: boolean): void {
    edgeExpandToken += 1;
    edgeExpandSide = null;
    if (edgeExpandAnim) {
      try {
        edgeExpandAnim.cancel();
      } catch {
        // Already finished or cancelled.
      }
      edgeExpandAnim = null;
    }
    options.edgeExpandEl.hidden = true;
    document.body.classList.remove('edge-expanding');
    if (clearPending) clearPendingExpand();
    options.onStateChanged();
  }

  function restartBreathe(): void {
    options.breatheEl.style.animation = 'none';
    void options.breatheEl.offsetWidth;
    options.breatheEl.style.removeProperty('animation');
  }

  function finishEdgeExpand(flush: boolean): void {
    const wasActive = edgeExpandSide !== null;
    const clicks = flush ? pendingExpandClicks : 0;
    const menu = flush ? pendingExpandMenu : false;
    stopEdgeExpand(true);
    if (!wasActive) return;
    options.applyStageHitRegion();
    restartBreathe();
    if (!flush) {
      if (options.getActivePointerId() !== null && !options.getDragStarted()) {
        options.setSuppressClick(true);
      }
      return;
    }
    options.onFinishExpandClicks(
      clicks,
      menu,
      clicks === 0 && !options.getSleeping() && options.getActivePointerId() === null,
    );
    options.onStateChanged();
  }

  function clearDockVisuals(): void {
    dockEntranceToken += 1;
    if (dockEntranceAnim) {
      try {
        dockEntranceAnim.cancel();
      } catch {
        // Already finished or cancelled.
      }
      dockEntranceAnim = null;
    }
    dockEntranceSide = null;
    options.edgeExpandEl.hidden = true;
    document.body.classList.remove('edge-docking');
  }

  function cancelDockEntrance(notifyMain = true): void {
    if (dockEntranceSide === null && dockEntranceAnim === null) return;
    const hadSide = dockEntranceSide !== null;
    clearDockVisuals();
    if (hadSide && notifyMain) options.cancelDockIpc();
    if (!edgeDocked && edgeExpandSide === null) options.applyStageHitRegion();
    options.onStateChanged();
  }

  function playDockEntrance(side: EdgeDockSide): void {
    ensurePeekPigBuilt();
    if (edgeExpandSide !== null) finishEdgeExpand(false);
    clearDockVisuals();
    options.petEl.classList.remove('dragging');
    const stageScale = options.getStageScale();
    const layout = edgePeekLayout(options.getPetScalePercent(), peekScalePercent, side);
    const boxSize = STAGE_PIG_BOX.size * stageScale;
    const boxX = STAGE_PIG_BOX.left * stageScale;
    const boxY = STAGE_PIG_BOX.top * stageScale;
    const peekCenterX = layout.boxX + layout.left + layout.pigSize / 2;
    const peekCenterY = layout.boxY + layout.top + layout.pigSize / 2;
    const peekTx = peekCenterX - (boxX + boxSize / 2);
    const peekTy = peekCenterY - (boxY + boxSize / 2);
    const scaleK = layout.pigSize / boxSize;
    const peekFlip = side === 'left' ? -1 : 1;
    const endFlip = options.getMirrored() ? -1 : 1;

    options.edgePeekEl.hidden = true;
    expandPigEl.style.left = `${boxX}px`;
    expandPigEl.style.top = `${boxY}px`;
    expandPigEl.style.width = `${boxSize}px`;
    expandPigEl.style.height = `${boxSize}px`;
    options.edgeExpandEl.hidden = false;
    document.body.classList.add('edge-docking');
    dockEntranceSide = side;
    options.applyWholeWindowHitRegion();
    options.onStateChanged();
    const token = dockEntranceToken;
    const animation = expandPigEl.animate(
      buildDockKeyframes(peekTx, peekTy, peekFlip, scaleK, endFlip, 0, 0),
      { duration: EDGE_EXPAND_MS, easing: 'linear', fill: 'forwards' },
    );
    animation.id = 'peek-enter';
    dockEntranceAnim = animation;
    animation.finished.then(
      () => {
        if (token !== dockEntranceToken || dockEntranceSide !== side) return;
        applyEdgeDocked(side);
        options.finishDockIpc(side);
      },
      () => {
        // Cancelled by pointerdown / right-click / Esc / blur / a newer transition.
      },
    );
  }

  function playEdgeExpand(side: EdgeDockSide, from: { x: number; y: number }): void {
    ensurePeekPigBuilt();
    const stageScale = options.getStageScale();
    const layout = edgePeekLayout(options.getPetScalePercent(), peekScalePercent, side);
    const peekPig = options.edgePeekEl.querySelector<SVGElement>('.peek-pig');
    let matrix = new DOMMatrixReadOnly();
    let opacity = 1;
    let bobX = 0;
    let bobY = 0;
    if (peekPig) {
      const cs = getComputedStyle(peekPig);
      if (cs.transform && cs.transform !== 'none') matrix = new DOMMatrixReadOnly(cs.transform);
      const readOpacity = Number.parseFloat(cs.opacity);
      if (Number.isFinite(readOpacity)) opacity = readOpacity;
      if (cs.translate && cs.translate !== 'none') {
        const parts = cs.translate.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
        if (parts && parts.length >= 2) {
          bobX = Number.parseFloat(parts[0]);
          bobY = Number.parseFloat(parts[1]);
        }
      }
    }
    const boxSize = STAGE_PIG_BOX.size * stageScale;
    const boxX = STAGE_PIG_BOX.left * stageScale;
    const boxY = STAGE_PIG_BOX.top * stageScale;
    const peekCenterX = from.x + layout.left + layout.pigSize / 2;
    const peekCenterY = from.y + layout.top + layout.pigSize / 2;
    const startTx = peekCenterX - (boxX + boxSize / 2) + matrix.e + bobX;
    const startTy = peekCenterY - (boxY + boxSize / 2) + matrix.f + bobY;
    const scaleK = layout.pigSize / boxSize;
    const startSx = matrix.a * scaleK;
    const startSy = matrix.d * scaleK;
    const endFlip = options.getMirrored() ? -1 : 1;

    clearDockVisuals();
    stopEdgeExpand(false);
    options.edgePeekEl.hidden = true;
    expandPigEl.style.left = `${boxX}px`;
    expandPigEl.style.top = `${boxY}px`;
    expandPigEl.style.width = `${boxSize}px`;
    expandPigEl.style.height = `${boxSize}px`;
    options.edgeExpandEl.hidden = false;
    document.body.classList.add('edge-expanding');
    edgeExpandSide = side;
    options.applyWholeWindowHitRegion();
    const token = edgeExpandToken;
    const animation = expandPigEl.animate(
      buildExpandKeyframes(startTx, startTy, startSx, startSy, opacity, scaleK, endFlip),
      { duration: EDGE_EXPAND_MS, easing: 'linear', fill: 'forwards' },
    );
    animation.id = 'edge-expand';
    edgeExpandAnim = animation;
    animation.finished.then(
      () => {
        if (token !== edgeExpandToken || edgeExpandSide === null) return;
        finishEdgeExpand(true);
      },
      () => {
        // Cancelled by drag, blur, re-dock or immediate landing.
      },
    );
    options.onStateChanged();
  }

  function applyEdgeDocked(
    side: EdgeDockSide | null,
    opts: { expandFrom?: { x: number; y: number }; skipExpandMotion?: boolean } = {},
  ): void {
    const { expandFrom, skipExpandMotion = false } = opts;
    const previous = edgeDocked;
    if (side !== null && previous === side && dockEntranceSide === null && edgeExpandSide === null) {
      applyPeekStyle(side);
      return;
    }
    if (side !== null) {
      ensurePeekPigBuilt();
      if (edgeExpandSide !== null) finishEdgeExpand(false);
    }
    const expandsMotion =
      side === null && previous !== null && expandFrom !== undefined && !skipExpandMotion;
    if (expandsMotion) {
      playEdgeExpand(previous, expandFrom);
    }
    edgeDocked = side;
    const docked = side !== null;
    document.body.classList.toggle('edge-docked', docked);
    if (docked) {
      options.onSyncDockActive(true);
    } else {
      clearDockBubbleTimer();
      clearDockIdleTimer();
      clearDockReaction();
      options.onSyncDockActive(false);
    }
    syncPresentation();
    if (side) options.edgePeekEl.dataset.side = side;
    else delete options.edgePeekEl.dataset.side;
    if (docked) {
      clearDockVisuals();
      clearDockReaction();
      options.edgePeekEl.hidden = false;
      options.onDockedEntered();
      applyPeekStyle(side);
      syncBubbleTimer(true);
      syncIdleTimer();
      options.onStateChanged();
      return;
    }
    const wasPending = dockedExpansionPending;
    if (wasPending) {
      dockedExpansionPending = false;
      const pointerId = options.getActivePointerId();
      if (pointerId !== null) {
        try {
          options.petEl.setPointerCapture(pointerId);
        } catch {
          // Pointer ended while window was expanding.
        }
      }
    }
    if (!expandsMotion && edgeExpandSide === null) {
      if (previous !== null) clearDockVisuals();
      options.edgePeekEl.hidden = true;
      document.body.classList.remove('edge-expanding');
      options.applyStageHitRegion();
      if (skipExpandMotion) {
        clearPendingExpand();
      } else {
        const clicks = pendingExpandClicks;
        const menu = pendingExpandMenu;
        clearPendingExpand();
        options.onFinishExpandClicks(
          clicks,
          menu,
          clicks === 0 && previous !== null && !wasPending && !options.getSleeping(),
        );
      }
    }
    options.onDockedExited();
    options.onStateChanged();
  }

  function tapPeekFront(): void {
    if (!isDockMotionAllowed() || edgeDocked === null) return;
    const pig = options.edgePeekEl.querySelector<SVGElement>('.peek-pig');
    if (!pig) return;
    stopDockTap();
    const flip = edgeDocked === 'left' ? -1 : 1;
    const dir = edgeDocked === 'left' ? 1 : -1;
    const animation = pig.animate(buildTapFrames(dir, flip), {
      duration: TAP_MS,
      easing: 'linear',
      fill: 'none',
    });
    animation.id = 'dock-tap';
    animation.finished.catch(() => {});
    dockTapAnim = animation;
    animation.addEventListener('finish', () => {
      if (dockTapAnim === animation) dockTapAnim = null;
    });
  }

  function tapPeekFrontHoof(): void {
    if (!isDockMotionAllowed()) return;
    const pig = options.edgePeekEl.querySelector('.peek-pig');
    if (!pig) return;
    const hoof = pig.querySelector(
      options.nextHoofIndex() % 2 === 0 ? '.front-hoof-a' : '.front-hoof-b',
    );
    options.animateHoofTap(hoof);
  }

  return {
    getState: () => ({
      edgeDocked,
      dockEntranceSide,
      edgeExpandSide,
      dockedExpansionPending,
      peekScalePercent,
      dockMotionEnabled,
      dockBubbleEnabled,
    }),
    isDockMotionAllowed,
    setSettings: (next) => {
      const dockBubbleEnabledNow = next.dockBubbleEnabled && !dockBubbleEnabled;
      peekScalePercent = next.peekScalePercent;
      dockMotionEnabled = next.dockMotionEnabled;
      dockBubbleEnabled = next.dockBubbleEnabled;
      syncPresentation();
      if (!dockBubbleEnabled || !next.bubbleEnabled) {
        clearDockBubbleTimer();
        options.onDismissDockBubble();
      } else {
        syncBubbleTimer(edgeDocked !== null && (!next.wasBubbleEnabled || dockBubbleEnabledNow));
      }
      syncIdleTimer();
    },
    setDockedExpansionPending: (pending) => {
      dockedExpansionPending = pending;
    },
    queueExpandClick: () => {
      pendingExpandClicks += 1;
    },
    queueExpandMenu: (toggleIfExpanding = false) => {
      if (toggleIfExpanding && edgeExpandSide !== null) {
        pendingExpandMenu = !pendingExpandMenu;
      } else {
        pendingExpandMenu = true;
      }
    },
    expandImmediately: () => {
      if (!edgeDocked) return;
      skipNextExpandMotion = true;
      options.expandPetIpc();
    },
    applyPeekStyle,
    syncPresentation,
    syncBubbleTimer,
    syncIdleTimer,
    clearTimersAndReactionsOnHide: () => {
      clearDockBubbleTimer();
      clearDockIdleTimer();
      clearDockReaction();
      options.onDismissDockBubble();
    },
    playDockEntrance,
    cancelDockEntrance,
    finishEdgeExpand,
    applyEdgeDocked,
    consumeSkipNextExpandMotion: () => {
      const skip = skipNextExpandMotion;
      skipNextExpandMotion = false;
      return skip;
    },
    resetSkipNextExpandMotion: () => {
      skipNextExpandMotion = false;
    },
    tapPeekFront,
    tapPeekFrontHoof,
    destroy: () => {
      clearDockBubbleTimer();
      clearDockIdleTimer();
      clearDockReaction();
      clearDockVisuals();
      stopEdgeExpand(true);
    },
  };
}
