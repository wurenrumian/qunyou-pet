import type { EdgeDockSide, PanelView } from '../shared/types';

/**
 * Pure activity admission model for the desktop pet renderer.
 * Reads directly from existing runtime state (no mirror booleans, no IPC, no timers).
 */
export type ActivityKind =
  | 'randomIdle'
  | 'idleWalk'
  | 'rhythm'
  | 'passiveReaction'
  | 'dockFollowClick'
  | 'dockFollowKeyboard'
  | 'dockBubble'
  | 'dockIdle'
  | 'hoverHud';

export type ActivityBlockReason =
  | 'document-hidden'
  | 'window-hidden'
  | 'panel-open'
  | 'menu-open'
  | 'lock-screen'
  | 'duel-active'
  | 'drop-hover'
  | 'sleeping'
  | 'dancing'
  | 'transient'
  | 'intro-cue'
  | 'idle-walk-pending'
  | 'music-sun'
  | 'dragging'
  | 'pointer-active'
  | 'walking'
  | 'charging'
  | 'charge-hold'
  | 'feeding'
  | 'docked'
  | 'not-docked'
  | 'edge-expanding'
  | 'dock-entering'
  | 'dock-expand-pending'
  | 'sequence-active'
  | 'flight-active'
  | 'burst-recoil'
  | 'fx-busy'
  | 'auto-cooldown'
  | 'auto-walk-disabled'
  | 'dock-motion-disabled'
  | 'dock-bubble-disabled'
  | 'bubble-disabled'
  | 'random-idle-disabled'
  | 'not-hovered';

export interface ActivitySnapshot {
  readonly window: {
    readonly documentHidden: boolean;
    readonly windowHidden: boolean;
    readonly panelOpen: boolean;
    readonly panelView: PanelView | null;
    readonly hoverInside: boolean;
    readonly dropHovering: boolean;
  };
  readonly pointer: {
    readonly active: boolean;
    readonly dragging: boolean;
    readonly chargeHoldPending: boolean;
  };
  readonly posture: {
    readonly sleeping: boolean;
    readonly edgeDocked: EdgeDockSide | null;
    readonly edgeExpanding: boolean;
    readonly dockEntering: boolean;
    readonly dockExpandPending: boolean;
  };
  readonly active: {
    readonly dancing: boolean;
    readonly transient: boolean;
    readonly introCue: boolean;
    readonly idleWalkPending: boolean;
    readonly musicSun: boolean;
    readonly walking: boolean;
    readonly charging: boolean;
    readonly feeding: boolean;
    readonly sequence: boolean;
    readonly flight: boolean;
    readonly burstRecoil: boolean;
  };
  readonly blockers: {
    readonly menuOpen: boolean;
    readonly lockScreenActive: boolean;
    readonly duelActive: boolean;
  };
  readonly settings: {
    readonly autoWalk: boolean;
    readonly dockMotionAllowed: boolean;
    readonly dockBubbleEnabled: boolean;
    readonly bubbleEnabled: boolean;
    readonly randomIdleEnabled: boolean;
  };
  readonly deadlines: {
    readonly fxBusyUntil: number;
    readonly autoCooldownUntil: number;
  };
}

/**
 * Return the first blocking reason for `activity`, or `null` when permitted.
 * Pure function: caller passes a single sampled `now` (e.g. `performance.now()`).
 */
export function blockedBy(
  activity: ActivityKind,
  snapshot: ActivitySnapshot,
  now: number,
): ActivityBlockReason | null {
  const { window: win, pointer, posture, active, blockers, settings, deadlines } = snapshot;

  switch (activity) {
    case 'randomIdle':
      if (win.documentHidden) return 'document-hidden';
      if (win.windowHidden) return 'window-hidden';
      if (win.panelOpen) return 'panel-open';
      if (win.dropHovering) return 'drop-hover';
      if (posture.sleeping) return 'sleeping';
      if (active.dancing) return 'dancing';
      if (active.transient) return 'transient';
      if (active.introCue) return 'intro-cue';
      if (active.idleWalkPending) return 'idle-walk-pending';
      if (active.musicSun) return 'music-sun';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (active.walking) return 'walking';
      if (active.charging) return 'charging';
      if (pointer.chargeHoldPending) return 'charge-hold';
      if (active.feeding) return 'feeding';
      if (posture.edgeDocked !== null) return 'docked';
      if (posture.edgeExpanding) return 'edge-expanding';
      if (posture.dockEntering) return 'dock-entering';
      if (posture.dockExpandPending) return 'dock-expand-pending';
      if (active.sequence) return 'sequence-active';
      if (active.flight) return 'flight-active';
      if (active.burstRecoil) return 'burst-recoil';
      if (blockers.menuOpen) return 'menu-open';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      if (now < deadlines.fxBusyUntil) return 'fx-busy';
      if (now < deadlines.autoCooldownUntil) return 'auto-cooldown';
      return null;

    case 'idleWalk':
      if (!settings.autoWalk) return 'auto-walk-disabled';
      if (win.documentHidden) return 'document-hidden';
      if (win.windowHidden) return 'window-hidden';
      if (win.panelOpen) return 'panel-open';
      if (win.dropHovering) return 'drop-hover';
      if (posture.sleeping) return 'sleeping';
      if (active.dancing) return 'dancing';
      if (active.transient) return 'transient';
      if (active.introCue) return 'intro-cue';
      if (active.musicSun) return 'music-sun';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (active.walking) return 'walking';
      if (active.charging) return 'charging';
      if (pointer.chargeHoldPending) return 'charge-hold';
      if (active.feeding) return 'feeding';
      if (posture.edgeDocked !== null) return 'docked';
      if (posture.edgeExpanding) return 'edge-expanding';
      if (posture.dockEntering) return 'dock-entering';
      if (posture.dockExpandPending) return 'dock-expand-pending';
      if (active.sequence) return 'sequence-active';
      if (active.flight) return 'flight-active';
      if (blockers.menuOpen) return 'menu-open';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      if (now < deadlines.autoCooldownUntil) return 'auto-cooldown';
      return null;

    case 'rhythm':
      // Settings open keeps rhythm playing for live preview; radial menu pauses it.
      if (win.panelOpen && win.panelView !== 'settings') return 'panel-open';
      if (posture.sleeping) return 'sleeping';
      if (active.dancing) return 'dancing';
      if (active.transient) return 'transient';
      if (active.introCue) return 'intro-cue';
      if (active.charging) return 'charging';
      if (active.feeding) return 'feeding';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (pointer.chargeHoldPending) return 'charge-hold';
      if (active.burstRecoil) return 'burst-recoil';
      if (active.walking) return 'walking';
      if (posture.edgeDocked !== null) return 'docked';
      if (posture.edgeExpanding) return 'edge-expanding';
      if (posture.dockEntering) return 'dock-entering';
      if (active.sequence) return 'sequence-active';
      if (active.flight) return 'flight-active';
      if (blockers.menuOpen) return 'menu-open';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      if (win.dropHovering) return 'drop-hover';
      return null;

    case 'passiveReaction':
      if (win.documentHidden) return 'document-hidden';
      if (win.windowHidden) return 'window-hidden';
      if (posture.sleeping) return 'sleeping';
      if (active.dancing) return 'dancing';
      if (active.charging) return 'charging';
      if (active.feeding) return 'feeding';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (active.flight) return 'flight-active';
      if (posture.edgeDocked !== null) return 'docked';
      if (posture.edgeExpanding) return 'edge-expanding';
      if (posture.dockEntering) return 'dock-entering';
      if (active.sequence) return 'sequence-active';
      if (active.walking) return 'walking';
      if (win.panelOpen) return 'panel-open';
      if (blockers.menuOpen) return 'menu-open';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      return null;

    case 'dockFollowClick':
      if (posture.edgeDocked === null) return 'not-docked';
      if (!settings.dockMotionAllowed) return 'dock-motion-disabled';
      if (posture.sleeping) return 'sleeping';
      if (win.windowHidden) return 'window-hidden';
      if (win.documentHidden) return 'document-hidden';
      if (win.panelOpen) return 'panel-open';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      if (posture.edgeExpanding) return 'edge-expanding';
      if (posture.dockEntering) return 'dock-entering';
      return null;

    case 'dockFollowKeyboard':
      if (posture.edgeDocked === null) return 'not-docked';
      if (posture.sleeping) return 'sleeping';
      if (win.windowHidden) return 'window-hidden';
      if (win.documentHidden) return 'document-hidden';
      if (win.panelOpen) return 'panel-open';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      if (posture.edgeExpanding) return 'edge-expanding';
      if (posture.dockEntering) return 'dock-entering';
      return null;

    case 'dockBubble':
      if (posture.edgeDocked === null) return 'not-docked';
      if (!settings.dockBubbleEnabled) return 'dock-bubble-disabled';
      if (!settings.bubbleEnabled) return 'bubble-disabled';
      if (win.windowHidden) return 'window-hidden';
      if (win.documentHidden) return 'document-hidden';
      if (posture.sleeping) return 'sleeping';
      if (win.panelOpen) return 'panel-open';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      return null;

    case 'dockIdle':
      if (posture.edgeDocked === null) return 'not-docked';
      if (!settings.dockMotionAllowed) return 'dock-motion-disabled';
      if (!settings.randomIdleEnabled) return 'random-idle-disabled';
      if (win.windowHidden) return 'window-hidden';
      if (win.documentHidden) return 'document-hidden';
      if (posture.sleeping) return 'sleeping';
      if (win.panelOpen) return 'panel-open';
      if (blockers.lockScreenActive) return 'lock-screen';
      if (blockers.duelActive) return 'duel-active';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (posture.dockEntering) return 'dock-entering';
      if (posture.edgeExpanding) return 'edge-expanding';
      return null;

    case 'hoverHud':
      if (!win.hoverInside) return 'not-hovered';
      if (posture.sleeping) return 'sleeping';
      if (active.dancing) return 'dancing';
      if (active.transient) return 'transient';
      if (active.walking) return 'walking';
      if (active.charging) return 'charging';
      if (active.feeding) return 'feeding';
      if (pointer.dragging) return 'dragging';
      if (pointer.active) return 'pointer-active';
      if (posture.edgeDocked !== null) return 'docked';
      if (posture.edgeExpanding) return 'edge-expanding';
      if (posture.dockEntering) return 'dock-entering';
      if (active.flight) return 'flight-active';
      if (win.panelOpen) return 'panel-open';
      if (win.dropHovering) return 'drop-hover';
      return null;
  }
}

export interface ActivityBlockRecord {
  readonly activity: ActivityKind;
  readonly reason: ActivityBlockReason;
  readonly atMs: number;
}

/** Lightweight on-demand diagnostic record (contains only activity/reason/time, never user input). */
export class ActivityDiagnostics {
  private readonly lastByActivity = new Map<ActivityKind, ActivityBlockRecord>();

  evaluate(
    activity: ActivityKind,
    snapshot: ActivitySnapshot,
    now: number,
  ): ActivityBlockReason | null {
    const reason = blockedBy(activity, snapshot, now);
    if (reason !== null) {
      this.lastByActivity.set(activity, { activity, reason, atMs: Math.round(now) });
    } else {
      this.lastByActivity.delete(activity);
    }
    return reason;
  }

  snapshot(): Partial<Record<ActivityKind, ActivityBlockRecord>> {
    const out: Partial<Record<ActivityKind, ActivityBlockRecord>> = {};
    for (const [key, value] of this.lastByActivity) {
      out[key] = value;
    }
    return out;
  }
}
