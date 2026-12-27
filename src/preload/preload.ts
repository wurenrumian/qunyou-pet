import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC,
  type ChargeBurstRequest,
  type HitEllipse,
  type PetApi,
  type PetCommand,
  type WalkResult,
} from '../shared/types';

const api: PetApi = {
  setHitRegion: (region: HitEllipse) => ipcRenderer.send(IPC.setHitRegion, region),
  hovered: () => ipcRenderer.send(IPC.hovered),
  dragStart: (x, y) => ipcRenderer.send(IPC.dragStart, x, y),
  dragMove: (x, y) => ipcRenderer.send(IPC.dragMove, x, y),
  dragEnd: () => ipcRenderer.send(IPC.dragEnd),
  wake: () => ipcRenderer.send(IPC.wake),
  showMenu: () => ipcRenderer.send(IPC.showMenu),
  setDancing: (dancing: boolean) => ipcRenderer.send(IPC.setDancing, dancing),
  requestWalk: () => ipcRenderer.invoke(IPC.requestWalk) as Promise<WalkResult>,
  cancelWalk: () => ipcRenderer.send(IPC.cancelWalk),
  chargeBurst: (request: ChargeBurstRequest) => ipcRenderer.send(IPC.chargeBurst, request),
  toggleLockScreen: () => ipcRenderer.send(IPC.toggleLockScreen),
  expandPet: () => ipcRenderer.send(IPC.expandPet),
  onCommand: (listener: (command: PetCommand) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, command: PetCommand) => listener(command);
    ipcRenderer.on(IPC.command, wrapped);
    return () => ipcRenderer.removeListener(IPC.command, wrapped);
  },
};

contextBridge.exposeInMainWorld('pet', api);
