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
  toggleLockScreen: 'pet:toggle-lock-screen',
  expandPet: 'pet:expand',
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

/** Global pet size as a percentage of the 220px base window. */
export const PET_BASE_SIZE = 220;
export const PET_SCALE_MIN = 60;
export const PET_SCALE_MAX = 120;
export const PET_SCALE_STEP = 5;
export const PET_SCALE_DEFAULT = 100;

/** Side-docked peek: normal-size pig cropped at the screen edge so only its head/front pokes out. */
export const EDGE_PEEK_BASE_WIDTH = 104;
export const EDGE_PEEK_BASE_HEIGHT = 164;
export const EDGE_PEEK_PIG_BASE = 188;
export const EDGE_PEEK_TOP_BASE = -12;
export const EDGE_PEEK_SCALE_MIN = 60;
export const EDGE_PEEK_SCALE_MAX = 120;
export const EDGE_PEEK_SCALE_STEP = 5;
export const EDGE_PEEK_SCALE_DEFAULT = 100;
export type EdgeDockSide = 'left' | 'right';

export interface EdgePeekLayout {
  width: number;
  height: number;
  pigSize: number;
  top: number;
  left: number;
  factor: number;
}

/** Peek is relative to the current full-pet scale (peekScale 100 = same pig size). */
export function edgePeekLayout(
  petScalePercent: number,
  peekScalePercent: number,
  side: EdgeDockSide,
): EdgePeekLayout {
  const factor = (petScalePercent / 100) * (peekScalePercent / 100);
  const width = Math.max(1, Math.round(EDGE_PEEK_BASE_WIDTH * factor));
  const height = Math.max(1, Math.round(EDGE_PEEK_BASE_HEIGHT * factor));
  const pigSize = EDGE_PEEK_PIG_BASE * factor;
  return {
    width,
    height,
    pigSize,
    top: EDGE_PEEK_TOP_BASE * factor,
    left: side === 'left' ? (EDGE_PEEK_BASE_WIDTH - EDGE_PEEK_PIG_BASE) * factor : 0,
    factor,
  };
}

/** Pixel size of the square pet window for a persisted scale percentage. */
export function petWindowPixels(scalePercent: number): number {
  return Math.max(1, Math.round((PET_BASE_SIZE * scalePercent) / 100));
}

/** Red-heart action styles: hearts replace the eyes, float around the body, or random per run. */
export const HEART_STYLES = ['eyes', 'around', 'random'] as const;
export type HeartStyle = (typeof HEART_STYLES)[number];
export const HEART_COUNT_MIN = 4;
export const HEART_COUNT_MAX = 24;
export const HEART_COUNT_DEFAULT = 12;

export const PET_ACTIONS = [
  'dance',
  'dance2',
  'bounce',
  'hop',
  'heart',
  'shake',
  'tap',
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
  'hop',
  'heart',
  'shake',
  'tap',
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
  'hop',
  'heart',
  'shake',
  'tap',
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

/** Charge burst mixed-in food settings. */
export const CHARGE_BURST_FOODS_DEFAULT: readonly FoodId[] = FOOD_IDS;
/** Mixed-in food share relative to the piglet count, in percent. */
export const CHARGE_BURST_FOOD_RATIO_MIN = 0;
export const CHARGE_BURST_FOOD_RATIO_MAX = 100;
export const CHARGE_BURST_FOOD_RATIO_STEP = 5;
export const CHARGE_BURST_FOOD_RATIO_DEFAULT = 15;

/** How charge-burst particles behave at the display/work-area borders. */
export const CHARGE_BURST_EDGE_MODES = ['fall', 'bounce'] as const;
export type ChargeBurstEdgeMode = (typeof CHARGE_BURST_EDGE_MODES)[number];
export const CHARGE_BURST_EDGE_DEFAULT: ChargeBurstEdgeMode = 'bounce';

/** Built-in reaction macros that can be placed on the radial ring or used in combos. */
export const BUILTIN_MACRO_IDS = ['charge', 'feed', 'lockScreen'] as const;
export type BuiltinMacroId = (typeof BUILTIN_MACRO_IDS)[number];

/** Particle effects that can run alongside any combo step. */
export const COMBO_EFFECTS = ['hearts', 'burst'] as const;
export type ComboEffect = (typeof COMBO_EFFECTS)[number];

export const COMBO_LIMIT = 12;
export const COMBO_STEPS_MAX = 12;
export const COMBO_LABEL_MAX = 24;

export interface ComboStepBase {
  id: string;
  /** Optional particle effect launched concurrently with this step. */
  effect?: ComboEffect;
}

export type ComboStep =
  | (ComboStepBase & { type: 'action'; action: PetAction })
  | (ComboStepBase & { type: 'charge' })
  | (ComboStepBase & { type: 'feed'; food: FoodId })
  | (ComboStepBase & { type: 'lockScreen' });

export interface ComboAction {
  id: string;
  label: string;
  steps: ComboStep[];
}

/** Ring macro id for a user combo. */
export function comboMacroId(comboId: string): string {
  return `combo:${comboId}`;
}

export function isBuiltinMacroId(value: unknown): value is BuiltinMacroId {
  return typeof value === 'string' && (BUILTIN_MACRO_IDS as readonly string[]).includes(value);
}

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
  | 'shake'
  | 'tap'
  | 'hop'
  | 'heart'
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
  | 'dead'
  | 'food'
  | 'screen'
  | 'combo';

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
  | (PanelItemBase & { kind: 'macro'; macroId: string })
  | (PanelItemBase & { kind: 'sleep' })
  | (PanelItemBase & { kind: 'settings' })
  | (PanelItemBase & { kind: 'quit' });

export interface PanelModel {
  view: PanelView;
  version: string;
  autoStart: boolean;
  autoWalk: boolean;
  mirror: boolean;
  petScale: number;
  heartStyle: HeartStyle;
  heartCount: number;
  chargeBurstMode: ChargeBurstMode;
  chargeBurstFoods: FoodId[];
  chargeBurstFoodRatio: number;
  chargeBurstEdgeMode: ChargeBurstEdgeMode;
  /** Food used by the built-in ring feed macro and the feed card. */
  feedFood: FoodId;
  /** User-composed action sequences. */
  combos: ComboAction[];
  /** Ring macros: built-in ids and combo macro ids. */
  menuMacros: string[];
  /** Runtime-only lock-screen overlay state (not persisted). */
  lockScreen: boolean;
  /** Number of pet-sized pigs in the lock-screen overlay (persisted setting). */
  lockScreenCount: number;
  /** Docked peek size relative to the full pig, 60–120% (persisted setting). */
  edgePeekScale: number;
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
  | { type: 'set-pet-scale'; scale: number }
  | { type: 'set-edge-peek-scale'; scale: number }
  | { type: 'set-heart-style'; style: HeartStyle }
  | { type: 'set-heart-count'; count: number }
  | { type: 'set-action-round'; action: RoundAction; rounds: number }
  | { type: 'set-charge-burst-mode'; mode: ChargeBurstMode }
  | { type: 'set-charge-burst-food'; food: FoodId; enabled: boolean }
  | { type: 'set-charge-burst-food-ratio'; ratio: number }
  | { type: 'set-charge-burst-edge-mode'; edgeMode: ChargeBurstEdgeMode }
  | { type: 'set-feed-food'; food: FoodId }
  | { type: 'set-menu-macro'; macroId: string; enabled: boolean }
  | { type: 'set-combos'; combos: ComboAction[] }
  | { type: 'macro'; macroId: string; keepOpen?: boolean }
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
  | {
      type: 'config';
      autoWalk: boolean;
      mirror: boolean;
      petScale: number;
      peekScale: number;
      heartStyle: HeartStyle;
      heartCount: number;
      actionRounds: ActionRounds;
      chargeBurstMode: ChargeBurstMode;
    }
  | { type: 'action'; action: PetAction }
  | { type: 'feed'; food: FoodId }
  | { type: 'run-steps'; steps: ComboStep[] }
  | {
      type: 'edge-docked';
      side: EdgeDockSide | null;
      /** Expanding from a side peek: old peek window top-left in new-window CSS pixels. */
      from?: { x: number; y: number };
    };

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
  toggleLockScreen(): void;
  expandPet(): void;
  onCommand(listener: (command: PetCommand) => void): () => void;
}
