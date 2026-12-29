import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC,
  type MusicState,
  type PanelApi,
  type PanelModel,
  type UpdateCheckResult,
  type UpdateDownloadProgress,
  type UpdateDownloadResult,
  type UpdateInstallResult,
  type UpdateStatus,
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
  onToast: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, message: string) => listener(message);
    ipcRenderer.on(IPC.panelToast, wrapped);
    return () => ipcRenderer.removeListener(IPC.panelToast, wrapped);
  },
  viewReady: () => ipcRenderer.send(IPC.panelViewReady),
  openExternal: (url: string) => ipcRenderer.invoke(IPC.panelOpenExternal, url) as Promise<boolean>,
  checkUpdate: () => ipcRenderer.invoke(IPC.panelCheckUpdate) as Promise<UpdateCheckResult>,
  onUpdateProgress: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, progress: UpdateDownloadProgress) =>
      listener(progress);
    ipcRenderer.on(IPC.panelUpdateProgress, wrapped);
    return () => ipcRenderer.removeListener(IPC.panelUpdateProgress, wrapped);
  },
  onUpdateStatus: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, status: UpdateStatus) =>
      listener(status);
    ipcRenderer.on(IPC.panelUpdateStatus, wrapped);
    return () => ipcRenderer.removeListener(IPC.panelUpdateStatus, wrapped);
  },
  downloadUpdate: () =>
    ipcRenderer.invoke(IPC.panelDownloadUpdate) as Promise<UpdateDownloadResult>,
  getUpdateStatus: () => ipcRenderer.invoke(IPC.panelUpdateStatus) as Promise<UpdateStatus>,
  cancelUpdateDownload: () =>
    ipcRenderer.invoke(IPC.panelCancelUpdate) as Promise<boolean>,
  installUpdate: () => ipcRenderer.invoke(IPC.panelInstallUpdate) as Promise<UpdateInstallResult>,
};

contextBridge.exposeInMainWorld('panel', api);
