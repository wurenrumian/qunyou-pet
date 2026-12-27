import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/types';

/**
 * `roam` (default): five pet-sized pigs airdrop in, then wander the whole screen in 2D.
 * `rain`: the earlier many-small-pigs ground stroll, kept selectable.
 */
export type LockScreenMode = 'roam' | 'rain';

/** Payload pushed by main to every pig-lock overlay window, in CSS px relative to that window. */
export interface LockScreenState {
  active: boolean;
  /** Scene mode; omitted means `roam`. */
  mode?: LockScreenMode;
  /** Overlay viewport size (equals display.bounds size in DIP). */
  width: number;
  height: number;
  /** Bottom of the work area relative to the display.bounds top: where piglets land and roam. */
  groundY: number;
  /** Walkable x range: workArea x relative to display.bounds left. */
  workLeft: number;
  /** Walkable x range: workArea right edge relative to display.bounds left. */
  workRight: number;
  /** Roam mode population count requested by the persisted setting. */
  pigCount?: number;
  /** Main pet size scale percentage (60..120) so roam pigs match the main pet's size. */
  petScale?: number;
}

export interface LockScreenApi {
  onState(listener: (state: LockScreenState) => void): () => void;
}

declare global {
  interface Window {
    lockScreen: LockScreenApi;
  }
}

const api: LockScreenApi = {
  onState: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, state: LockScreenState) => listener(state);
    ipcRenderer.on(IPC.lockScreenState, wrapped);
    return () => ipcRenderer.removeListener(IPC.lockScreenState, wrapped);
  },
};

contextBridge.exposeInMainWorld('lockScreen', api);
