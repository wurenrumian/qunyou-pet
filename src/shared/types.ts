/** IPC channel names shared by main, preload and renderer. */
export const IPC = {
  setHitRegion: 'pet:set-hit-region',
  hovered: 'pet:hovered',
  dragStart: 'pet:drag-start',
  dragMove: 'pet:drag-move',
  dragEnd: 'pet:drag-end',
  wake: 'pet:wake',
  showMenu: 'pet:show-menu',
  setDancing: 'pet:set-dancing',
  requestWalk: 'pet:request-walk',
  cancelWalk: 'pet:cancel-walk',
  command: 'pet:command',
  panelModel: 'panel:model',
  panelInvoke: 'panel:invoke',
  panelModelChanged: 'panel:model-changed',
  panelViewReady: 'panel:view-ready',
  chargeBurst: 'pet:charge-burst',
  effectsBurst: 'effects:burst',
  lockScreenState: 'lockscreen:state',
} as const;

/** Clickable ellipse of the pig, in window CSS pixels. */
export interface HitEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export type WalkDirection = 'left' | 'right';

export interface WalkResult {
  walked: boolean;
  direction?: WalkDirection;
}

export const PET_ACTIONS = [
  'dance',
  'dance2',
  'bounce',
  'shake',
  'tremble',
  'roll',
  'spin',
  'spinReverse',
  'hang',
  'revive',
  'fall',
  'wiggle',
  'side',
  'duo',
  'turn',
  'dead',
] as const;

export type PetAction = (typeof PET_ACTIONS)[number];

/** Actions that can be placed on the radial action ring (all except the click bounce). */
export const MENU_SELECTABLE_ACTIONS = [
  'dance',
  'dance2',
  'shake',
  'tremble',
  'spin',
  'spinReverse',
  'roll',
  'wiggle',
  'side',
  'duo',
  'turn',
  'hang',
  'revive',
  'fall',
  'dead',
] as const;

export type MenuAction = (typeof MENU_SELECTABLE_ACTIONS)[number];

/** Default ring: sleeps + these five actions + settings = 7 buttons. */
export const DEFAULT_MENU_ACTIONS: readonly MenuAction[] = ['dance', 'turn', 'roll', 'spin', 'wiggle'];
export const MENU_ACTION_LIMIT = 10;

/** Timed actions that accept a repeat-count setting; dead is persistent instead. */
export const ROUND_ACTION_IDS = [
  'dance',
  'dance2',
  'shake',
  'tremble',
  'spin',
  'spinReverse',
  'roll',
  'wiggle',
  'side',
  'duo',
  'turn',
  'hang',
  'revive',
  'fall',
] as const;

export type RoundAction = (typeof ROUND_ACTION_IDS)[number];
export type ActionRounds = Partial<Record<RoundAction, number>>;

export const ACTION_ROUND_MIN = 1;
export const ACTION_ROUND_MAX = 6;

/** Long-press charge burst styles. `random` picks one of the three concrete modes per burst. */
export const CHARGE_BURST_MODES = ['random', 'all', 'forward', 'fountain'] as const;
export type ChargeBurstMode = (typeof CHARGE_BURST_MODES)[number];
export type ResolvedChargeBurstMode = Exclude<ChargeBurstMode, 'random'>;

export interface ChargeBurstRequest {
  mode: ResolvedChargeBurstMode;
  facing: WalkDirection;
}

export const FOOD_IDS = [
  'sweet-potato',
  'big-sweet-potato',
  'corn',
  'carrot',
  'apple',
  'watermelon',
] as const;
export type FoodId = (typeof FOOD_IDS)[number];

/** Runtime pig-lock overlay population bounds and default. */
export const LOCK_SCREEN_COUNT_MIN = 1;
export const LOCK_SCREEN_COUNT_MAX = 20;
export const LOCK_SCREEN_COUNT_DEFAULT = 5;

/** Line-icon names available to the pastoral radial menu / settings panel. */
export type PanelIcon =
  | 'moon'
  | 'sun'
  | 'music'
  | 'roll'
  | 'spin'
  | 'spinReverse'
  | 'charge'
  | 'settings'
  | 'exit'
  | 'rope'
  | 'revive'
  | 'fall'
  | 'wiggle'
  | 'blush'
  | 'duo'
  | 'nod'
  | 'dead';

export type PanelTone = 'sage' | 'rose' | 'terracotta' | 'gold' | 'sky' | 'moss' | 'ink';

export type PanelView = 'menu' | 'settings';

export interface PanelItemBase {
  id: string;
  label: string;
  hint: string;
  icon: PanelIcon;
  tone: PanelTone;
  active?: boolean;
  selected?: boolean;
}

export type PanelItem =
  | (PanelItemBase & { kind: 'action'; action: PetAction })
  | (PanelItemBase & { kind: 'sleep' })
  | (PanelItemBase & { kind: 'settings' })
  | (PanelItemBase & { kind: 'quit' });

export interface PanelModel {
  view: PanelView;
  version: string;
  autoStart: boolean;
  autoWalk: boolean;
  mirror: boolean;
  chargeBurstMode: ChargeBurstMode;
  /** Runtime-only lock-screen overlay state (not persisted). */
  lockScreen: boolean;
  /** Number of pet-sized pigs in the lock-screen overlay (persisted setting). */
  lockScreenCount: number;
  items: PanelItem[];
  menuActions: MenuAction[];
  actionRounds: ActionRounds;
}

export type PanelCommand =
  | { type: 'action'; action: PetAction; keepOpen?: boolean }
  | { type: 'sleep'; keepOpen?: boolean }
  | { type: 'set-autostart'; enabled: boolean }
  | { type: 'set-menu-action'; action: MenuAction; enabled: boolean }
  | { type: 'set-auto-walk'; enabled: boolean }
  | { type: 'set-mirror'; enabled: boolean }
  | { type: 'set-action-round'; action: RoundAction; rounds: number }
  | { type: 'set-charge-burst-mode'; mode: ChargeBurstMode }
  | { type: 'set-lock-screen'; enabled: boolean }
  | { type: 'set-lock-screen-count'; count: number }
  | { type: 'feed'; food: FoodId }
  | { type: 'view'; view: PanelView }
  | { type: 'quit' }
  | { type: 'close' };

export interface PanelApi {
  getModel(): Promise<PanelModel | null>;
  invoke(command: PanelCommand): Promise<PanelModel | null>;
  onModel(listener: (model: PanelModel) => void): () => void;
  viewReady(): void;
}

export type PetCommand =
  | { type: 'sleeping'; sleeping: boolean }
  | { type: 'walk-end' }
  | { type: 'config'; autoWalk: boolean; mirror: boolean; actionRounds: ActionRounds; chargeBurstMode: ChargeBurstMode }
  | { type: 'action'; action: PetAction }
  | { type: 'feed'; food: FoodId };

/** API exposed to the renderer through contextBridge as `window.pet`. */
export interface PetApi {
  setHitRegion(region: HitEllipse): void;
  hovered(): void;
  dragStart(x: number, y: number): void;
  dragMove(x: number, y: number): void;
  dragEnd(): void;
  wake(): void;
  showMenu(): void;
  setDancing(dancing: boolean): void;
  requestWalk(): Promise<WalkResult>;
  cancelWalk(): void;
  chargeBurst(request: ChargeBurstRequest): void;
  onCommand(listener: (command: PetCommand) => void): () => void;
}
