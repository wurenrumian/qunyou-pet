import fs from 'node:fs';
import path from 'node:path';
import type { Display, Rectangle } from 'electron';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_MODES,
  LOCK_SCREEN_COUNT_DEFAULT,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  MENU_SELECTABLE_ACTIONS,
  ROUND_ACTION_IDS,
  type ActionRounds,
  type ChargeBurstMode,
  type MenuAction,
  type RoundAction,
} from '../shared/types';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface PersistedState {
  position: Point | null;
  menuActions: MenuAction[] | null;
  autoWalk: boolean | null;
  mirror: boolean | null;
  actionRounds: ActionRounds | null;
  chargeBurstMode: ChargeBurstMode | null;
  lockScreenCount: number | null;
}

function isMenuAction(value: unknown): value is MenuAction {
  return typeof value === 'string' && (MENU_SELECTABLE_ACTIONS as readonly string[]).includes(value);
}

function isRoundAction(value: unknown): value is RoundAction {
  return typeof value === 'string' && (ROUND_ACTION_IDS as readonly string[]).includes(value);
}

function isChargeBurstMode(value: unknown): value is ChargeBurstMode {
  return typeof value === 'string' && (CHARGE_BURST_MODES as readonly string[]).includes(value);
}

function normalizeLockScreenCount(value: unknown): number | null {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < LOCK_SCREEN_COUNT_MIN ||
    value > LOCK_SCREEN_COUNT_MAX
  ) {
    return null;
  }
  return value;
}

function normalizeActionRounds(raw: unknown): ActionRounds | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const rounds: ActionRounds = {};
  for (const action of ROUND_ACTION_IDS) {
    const value = source[action];
    if (!isRoundAction(action) || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const count = Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, Math.round(value)));
    if (count > 1) rounds[action] = count;
  }
  return Object.keys(rounds).length ? rounds : null;
}

/** Keep only real, unique ring actions in the canonical ring order. */
function normalizeMenuActions(raw: unknown): MenuAction[] | null {
  if (!Array.isArray(raw)) return null;
  // The old "angry" action was removed; an existing ring slot becomes 鼓劲 (turn).
  const migrated = raw.map((value) => (value === 'angry' ? 'turn' : value));
  const picked = new Set(migrated.filter(isMenuAction));
  if (picked.size === 0) return null;
  return MENU_SELECTABLE_ACTIONS.filter((action) => picked.has(action)).slice(0, MENU_ACTION_LIMIT);
}

/** Read persisted position + ring selection; missing/corrupt fields fall back independently. */
export function loadAppState(file: string): PersistedState {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    const position =
      typeof raw.x === 'number' &&
      Number.isFinite(raw.x) &&
      typeof raw.y === 'number' &&
      Number.isFinite(raw.y)
        ? { x: Math.round(raw.x), y: Math.round(raw.y) }
        : null;
    return {
      position,
      menuActions: normalizeMenuActions(raw.menuActions),
      autoWalk: typeof raw.autoWalk === 'boolean' ? raw.autoWalk : null,
      mirror: typeof raw.mirror === 'boolean' ? raw.mirror : null,
      actionRounds: normalizeActionRounds(raw.actionRounds),
      chargeBurstMode: isChargeBurstMode(raw.chargeBurstMode) ? raw.chargeBurstMode : null,
      lockScreenCount: normalizeLockScreenCount(raw.lockScreenCount),
    };
  } catch {
    // First launch or unreadable file: caller falls back to defaults.
    return {
      position: null,
      menuActions: null,
      autoWalk: null,
      mirror: null,
      actionRounds: null,
      chargeBurstMode: null,
      lockScreenCount: null,
    };
  }
}

export function saveAppState(
  file: string,
  state: {
    position: Point;
    menuActions: readonly MenuAction[];
    autoWalk: boolean;
    mirror: boolean;
    actionRounds: ActionRounds;
    chargeBurstMode: ChargeBurstMode;
    lockScreenCount: number;
  },
): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      JSON.stringify(
        {
          x: Math.round(state.position.x),
          y: Math.round(state.position.y),
          menuActions: normalizeMenuActions(state.menuActions) ?? [],
          autoWalk: state.autoWalk,
          mirror: state.mirror,
          actionRounds: normalizeActionRounds(state.actionRounds) ?? {},
          chargeBurstMode: isChargeBurstMode(state.chargeBurstMode) ? state.chargeBurstMode : 'random',
          lockScreenCount: normalizeLockScreenCount(state.lockScreenCount) ?? LOCK_SCREEN_COUNT_DEFAULT,
        },
        null,
        2,
      ),
      'utf8',
    );
  } catch (error) {
    console.error('[qunyou-pet] failed to save state:', error);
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
