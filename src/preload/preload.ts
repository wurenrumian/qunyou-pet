import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC,
  type ChargeBurstRequest,
  type EdgeDockSide,
  type HitEllipse,
  type LongPressAimRequest,
  type LongPressExecuteRequest,
  type MusicAudioEvent,
  type PetApi,
  type PetCommand,
  type WalkResult,
} from '../shared/types';

const api: PetApi = {
  setHitRegion: (region: HitEllipse) => ipcRenderer.send(IPC.setHitRegion, region),
  hovered: () => ipcRenderer.send(IPC.hovered),
  awardXp: (source) => ipcRenderer.send(IPC.awardXp, source),
  dropHover: (active: boolean) => ipcRenderer.send(IPC.dropHover, active),
  dragStart: (x, y) => ipcRenderer.send(IPC.dragStart, x, y),
  dragMove: (x, y) => ipcRenderer.send(IPC.dragMove, x, y),
  dragEnd: () => ipcRenderer.invoke(IPC.dragEnd) as Promise<{ docked: boolean }>,
  readVoiceAsset: async (key: string) => {
    const data = (await ipcRenderer.invoke(IPC.voiceAsset, key)) as Uint8Array;
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  },
  wake: () => ipcRenderer.send(IPC.wake),
  showMenu: () => ipcRenderer.send(IPC.showMenu),
  setDancing: (dancing: boolean) => ipcRenderer.send(IPC.setDancing, dancing),
  requestWalk: () => ipcRenderer.invoke(IPC.requestWalk) as Promise<WalkResult>,
  cancelWalk: () => ipcRenderer.send(IPC.cancelWalk),
  chargeBurst: (request: ChargeBurstRequest) => ipcRenderer.send(IPC.chargeBurst, request),
  chargeBurstPrewarm: () => ipcRenderer.send(IPC.chargeBurstPrewarm),
  sunStart: (durationMs: number) => ipcRenderer.send(IPC.sunStart, durationMs),
  sunEnd: () => ipcRenderer.send(IPC.sunEnd),
  longPressAim: (request: LongPressAimRequest) => ipcRenderer.send(IPC.longPressAim, request),
  longPressAimEnd: () => ipcRenderer.send(IPC.longPressAimEnd),
  longPressExecute: (request: LongPressExecuteRequest) =>
    ipcRenderer.send(IPC.longPressExecute, request),
  toggleLockScreen: () => ipcRenderer.send(IPC.toggleLockScreen),
  expandPet: () => ipcRenderer.send(IPC.expandPet),
  finishDock: (side: EdgeDockSide) => ipcRenderer.send(IPC.finishDock, side),
  cancelDock: () => ipcRenderer.send(IPC.cancelDock),
  musicEvent: (event: MusicAudioEvent) => ipcRenderer.send(IPC.musicEvent, event),
  musicRandom: () => ipcRenderer.send(IPC.musicRandom),
  mediaKey: (action) => ipcRenderer.send(IPC.mediaKey, action),
  unlockLevelModifier: () => ipcRenderer.invoke(IPC.unlockLevelModifier) as Promise<boolean>,
  onCommand: (listener: (command: PetCommand) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, command: PetCommand) => listener(command);
    ipcRenderer.on(IPC.command, wrapped);
    return () => ipcRenderer.removeListener(IPC.command, wrapped);
  },
};

contextBridge.exposeInMainWorld('pet', api);
