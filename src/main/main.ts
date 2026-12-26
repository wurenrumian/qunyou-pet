import { app, ipcMain, Menu, screen, type MenuItemConstructorOptions } from 'electron';
import path from 'node:path';
import { IPC, type HitEllipse } from '../shared/types';
import { isAutoStartEnabled, setAutoStartEnabled } from './autostart';
import { createPetWindow, PET_WINDOW_SIZE, type PetWindowController } from './pet-window';
import { defaultPosition, isVisibleOnSomeDisplay, loadPosition, savePosition } from './state';
import { createTray, type TrayController } from './tray';

const gotSingleInstanceLock = app.requestSingleInstanceLock();

let pet: PetWindowController | null = null;
let tray: TrayController | null = null;
let isQuitting = false;
let danceActive = false;

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  if (process.platform === 'win32') app.setAppUserModelId('top.qunyou.pet');

  app.on('second-instance', () => {
    pet?.show();
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  // Tray app: hiding/closing the pet window must not quit the process.
  app.on('window-all-closed', () => {
    // Intentionally empty.
  });

  void app.whenReady().then(start);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isHitRegion(value: unknown): value is HitEllipse {
  if (typeof value !== 'object' || value === null) return false;
  const region = value as Record<string, unknown>;
  return (
    isFiniteNumber(region.cx) &&
    isFiniteNumber(region.cy) &&
    isFiniteNumber(region.rx) &&
    isFiniteNumber(region.ry) &&
    region.rx > 0 &&
    region.ry > 0
  );
}

function quit(): void {
  isQuitting = true;
  app.quit();
}

function start(): void {
  const appRoot = app.getAppPath();
  const assetsDir = path.join(appRoot, 'assets');
  const stateFile = path.join(app.getPath('userData'), 'state.json');
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const saved = loadPosition(stateFile);
  const initialPosition =
    saved && isVisibleOnSomeDisplay(displays, saved, PET_WINDOW_SIZE)
      ? saved
      : defaultPosition(primary.workArea, PET_WINDOW_SIZE);

  pet = createPetWindow({
    preloadPath: path.join(__dirname, '../preload/preload.js'),
    htmlPath: path.join(__dirname, '../renderer/index.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
    initialPosition,
    onPositionCommit: (position) => savePosition(stateFile, position),
  });

  pet.window.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    pet?.window.hide();
  });

  tray = createTray({
    iconPath: path.join(assetsDir, 'tray.png'),
    onShow: () => pet?.show(),
    onQuit: quit,
    isAutoStartEnabled,
    setAutoStartEnabled,
  });

  registerIpcHandlers(pet);
}

function registerIpcHandlers(petController: PetWindowController): void {
  const fromPet = (sender: Electron.WebContents): boolean => sender === petController.window.webContents;

  ipcMain.on(IPC.setHitRegion, (event, region: unknown) => {
    if (fromPet(event.sender) && isHitRegion(region)) petController.setHitRegion(region);
  });
  ipcMain.on(IPC.hovered, (event) => {
    if (fromPet(event.sender)) petController.hovered();
  });
  ipcMain.on(IPC.dragStart, (event, x: unknown, y: unknown) => {
    if (fromPet(event.sender) && isFiniteNumber(x) && isFiniteNumber(y)) petController.dragStart(x, y);
  });
  ipcMain.on(IPC.dragMove, (event, x: unknown, y: unknown) => {
    if (fromPet(event.sender) && isFiniteNumber(x) && isFiniteNumber(y)) petController.dragMove(x, y);
  });
  ipcMain.on(IPC.dragEnd, (event) => {
    if (fromPet(event.sender)) petController.dragEnd();
  });
  ipcMain.on(IPC.wake, (event) => {
    if (fromPet(event.sender)) petController.setSleeping(false);
  });
  ipcMain.on(IPC.showMenu, (event) => {
    if (fromPet(event.sender)) showContextMenu();
  });
  ipcMain.on(IPC.setDancing, (event, dancing: unknown) => {
    if (fromPet(event.sender) && typeof dancing === 'boolean') danceActive = dancing;
  });
  ipcMain.on(IPC.cancelWalk, (event) => {
    if (fromPet(event.sender)) petController.cancelWalk();
  });
  ipcMain.handle(IPC.requestWalk, (event) => {
    if (!fromPet(event.sender)) return { walked: false };
    return petController.requestWalk();
  });
}

function showContextMenu(): void {
  if (!pet) return;
  const template: MenuItemConstructorOptions[] = [
    {
      label: pet.isSleeping() ? '起床' : '睡觉',
      click: () => pet?.setSleeping(!pet.isSleeping()),
    },
    { type: 'separator' },
    { label: danceActive ? '停止蹦迪' : '蹦迪', click: () => pet?.sendAction('dance') },
    { label: '生气', click: () => pet?.sendAction('angry') },
    { label: '翻身', click: () => pet?.sendAction('roll') },
    { label: '旋转', click: () => pet?.sendAction('spin') },
    { type: 'separator' },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: isAutoStartEnabled(),
      click: (item) => {
        setAutoStartEnabled(item.checked);
        tray?.refresh();
      },
    },
    { type: 'separator' },
    { label: '退出', click: quit },
  ];

  const menu = Menu.buildFromTemplate(template);
  pet.setMenuOpen(true);
  menu.popup({
    window: pet.window,
    callback: () => pet?.setMenuOpen(false),
  });
}
