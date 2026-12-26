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

export type PetAction = 'dance' | 'bounce' | 'angry' | 'roll' | 'spin';

export type PetCommand =
  | { type: 'sleeping'; sleeping: boolean }
  | { type: 'walk-end' }
  | { type: 'action'; action: PetAction };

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
  onCommand(listener: (command: PetCommand) => void): () => void;
}
