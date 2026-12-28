import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC,
  type MusicState,
  type PanelApi,
  type PanelModel,
  type UpdateCheckResult,
} from '../shared/types';

const api: PanelApi = {
  getModel: () => ipcRenderer.invoke(IPC.panelModel) as Promise<PanelModel | null>,
  invoke: (command) => ipcRenderer.invoke(IPC.panelInvoke, command) as Promise<PanelModel | null>,
  onModel: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, model: PanelModel) => listener(model);
    ipcRenderer.on(IPC.panelModelChanged, wrapped);
    return () => ipcRenderer.removeListener(IPC.panelModelChanged, wrapped);
  },
  onMusic: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, music: MusicState) => listener(music);
    ipcRenderer.on(IPC.panelMusic, wrapped);
    return () => ipcRenderer.removeListener(IPC.panelMusic, wrapped);
  },
  viewReady: () => ipcRenderer.send(IPC.panelViewReady),
  openExternal: (url: string) => ipcRenderer.invoke(IPC.panelOpenExternal, url) as Promise<boolean>,
  checkUpdate: () => ipcRenderer.invoke(IPC.panelCheckUpdate) as Promise<UpdateCheckResult>,
};

contextBridge.exposeInMainWorld('panel', api);
