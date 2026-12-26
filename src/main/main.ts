import { app, ipcMain, screen } from 'electron';
import path from 'node:path';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_MODES,
  DEFAULT_MENU_ACTIONS,
  FOOD_IDS,
  IPC,
  LOCK_SCREEN_COUNT_DEFAULT,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  MENU_SELECTABLE_ACTIONS,
  ROUND_ACTION_IDS,
  type ActionRounds,
  type ChargeBurstMode,
  type ChargeBurstRequest,
  type HitEllipse,
  type MenuAction,
  type PanelCommand,
  type PanelItem,
  type PanelModel,
  type PanelView,
  type RoundAction,
} from '../shared/types';
import { isAutoStartEnabled, setAutoStartEnabled } from './autostart';
import { createEffectsController, type EffectsController } from './effects-window';
import { createLockScreenController, type LockScreenController } from './lockscreen-window';
import { createPanelController, type PanelController } from './panel-window';
import { createPetWindow, PET_WINDOW_SIZE, type PetWindowController } from './pet-window';
import { defaultPosition, isVisibleOnSomeDisplay, loadAppState, saveAppState } from './state';
import { createTray, type TrayController } from './tray';

const gotSingleInstanceLock = app.requestSingleInstanceLock();

let pet: PetWindowController | null = null;
let tray: TrayController | null = null;
let panel: PanelController | null = null;
let effects: EffectsController | null = null;
let lockScreen: LockScreenController | null = null;
let isQuitting = false;
let danceActive = false;
let stateFile = '';
let currentPosition = { x: 0, y: 0 };
let menuActions: MenuAction[] = [...DEFAULT_MENU_ACTIONS];
let autoWalk = true;
let mirror = false;
let actionRounds: ActionRounds = {};
let chargeBurstMode: ChargeBurstMode = 'random';
let lockScreenCount = LOCK_SCREEN_COUNT_DEFAULT;
let lockScreenActive = false;

function isMenuAction(value: unknown): value is MenuAction {
  return typeof value === 'string' && (MENU_SELECTABLE_ACTIONS as readonly string[]).includes(value);
}

function isRoundAction(value: unknown): value is RoundAction {
  return typeof value === 'string' && (ROUND_ACTION_IDS as readonly string[]).includes(value);
}

function persistAppState(): void {
  if (!stateFile) return;
  saveAppState(stateFile, {
    position: currentPosition,
    menuActions,
    autoWalk,
    mirror,
    actionRounds,
    chargeBurstMode,
    lockScreenCount,
  });
}

function currentPetConfig(): {
  autoWalk: boolean;
  mirror: boolean;
  actionRounds: ActionRounds;
  chargeBurstMode: ChargeBurstMode;
} {
  return { autoWalk, mirror, actionRounds: { ...actionRounds }, chargeBurstMode };
}

function pushPetConfig(): void {
  pet?.sendConfig(currentPetConfig());
}

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  if (process.platform === 'win32') app.setAppUserModelId('top.qunyou.pet');

  app.on('second-instance', () => {
    pet?.show();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    effects?.close();
    lockScreen?.close();
    lockScreenActive = false;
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
  effects?.close();
  lockScreen?.close();
  lockScreenActive = false;
  panel?.close();
  app.quit();
}

function setLockScreenActive(enabled: boolean): void {
  const next = !!enabled;
  lockScreenActive = next;
  lockScreen?.setActive(next);
  panel?.refresh();
}

function start(): void {
  const appRoot = app.getAppPath();
  const assetsDir = path.join(appRoot, 'assets');
  stateFile = path.join(app.getPath('userData'), 'state.json');
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const savedState = loadAppState(stateFile);
  const saved = savedState.position;
  currentPosition =
    saved && isVisibleOnSomeDisplay(displays, saved, PET_WINDOW_SIZE)
      ? saved
      : defaultPosition(primary.workArea, PET_WINDOW_SIZE);
  menuActions = savedState.menuActions ? [...savedState.menuActions] : [...DEFAULT_MENU_ACTIONS];
  autoWalk = savedState.autoWalk ?? true;
  mirror = savedState.mirror ?? false;
  actionRounds = savedState.actionRounds ? { ...savedState.actionRounds } : {};
  chargeBurstMode = savedState.chargeBurstMode ?? 'random';
  lockScreenCount = savedState.lockScreenCount ?? LOCK_SCREEN_COUNT_DEFAULT;
  lockScreenActive = false;

  pet = createPetWindow({
    preloadPath: path.join(__dirname, '../preload/preload.js'),
    htmlPath: path.join(__dirname, '../renderer/index.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
    initialPosition: currentPosition,
    onPositionCommit: (position) => {
      currentPosition = position;
      persistAppState();
    },
  });
  pet.window.webContents.once('did-finish-load', () => pushPetConfig());

  pet.window.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    pet?.window.hide();
  });

  effects = createEffectsController({
    preloadPath: path.join(__dirname, '../preload/effects.js'),
    htmlPath: path.join(__dirname, '../overlay/overlay.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
  });
  lockScreen = createLockScreenController({
    preloadPath: path.join(__dirname, '../preload/lockscreen.js'),
    htmlPath: path.join(__dirname, '../lockscreen/lockscreen.html'),
    iconPath: path.join(assetsDir, 'tray.png'),
    count: lockScreenCount,
  });

  tray = createTray({
    iconPath: path.join(assetsDir, 'tray.png'),
    onShow: () => pet?.show(),
    onQuit: quit,
    isAutoStartEnabled,
    setAutoStartEnabled,
    isLockScreenActive: () => lockScreenActive,
    setLockScreenActive,
  });

  registerIpcHandlers(pet);
  panel = createPanelController({
    preloadPath: path.join(__dirname, '../preload/panel.js'),
    htmlPath: path.join(__dirname, '../panel/panel.html'),
    petWindow: pet.window,
    buildModel: buildPanelModel,
    onCommand: handlePanelCommand,
    onOpenChange: (open) => pet?.setMenuOpen(open),
  });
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
    if (!fromPet(event.sender) || !panel) return;
    if (panel.isOpen()) panel.close();
    else panel.open();
  });
  ipcMain.on(IPC.setDancing, (event, dancing: unknown) => {
    if (fromPet(event.sender) && typeof dancing === 'boolean') {
      danceActive = dancing;
      panel?.refresh();
    }
  });
  ipcMain.on(IPC.cancelWalk, (event) => {
    if (fromPet(event.sender)) petController.cancelWalk();
  });
  ipcMain.on(IPC.chargeBurst, (event, request: unknown) => {
    if (!fromPet(event.sender) || !isChargeBurstRequest(request)) return;
    const bounds = petController.window.getBounds();
    effects?.burst(request, {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    });
  });
  ipcMain.handle(IPC.requestWalk, (event) => {
    if (!fromPet(event.sender)) return { walked: false };
    return petController.requestWalk();
  });
}

function isChargeBurstRequest(value: unknown): value is ChargeBurstRequest {
  if (typeof value !== 'object' || value === null) return false;
  const request = value as Record<string, unknown>;
  return (
    (request.mode === 'all' || request.mode === 'forward' || request.mode === 'fountain') &&
    (request.facing === 'left' || request.facing === 'right')
  );
}

function buildPanelItems(): PanelItem[] {
  const sleeping = pet?.isSleeping() ?? false;
  const items: PanelItem[] = [
    {
      kind: 'sleep',
      id: 'sleep',
      label: sleeping ? '起床' : '睡觉',
      hint: sleeping ? '叫醒群友，伸个懒腰' : '拉上小被子，打个盹',
      icon: sleeping ? 'sun' : 'moon',
      tone: 'sky',
      active: sleeping,
    },
    {
      kind: 'action',
      id: 'dance1',
      action: 'dance',
      label: '蹦迪1',
      hint: danceActive ? '正在蹦迪1，再点一下停下' : '跟着节拍跳一段',
      icon: 'music',
      tone: 'rose',
      active: danceActive,
    },
    {
      kind: 'action',
      id: 'dance2',
      action: 'dance2',
      label: '蹦迪2',
      hint: '原版彩虹蹦迪，颜色闪得飞快',
      icon: 'music',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'shake',
      action: 'shake',
      label: '定向抖',
      hint: '沿着小猪面朝的方向前后抖动',
      icon: 'wiggle',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'tremble',
      action: 'tremble',
      label: '蓄力抖',
      hint: '朝不规则方向越抖越厉害，像在蓄力',
      icon: 'charge',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'spin',
      action: 'spin',
      label: '旋转',
      hint: '绕着自己转一圈',
      icon: 'spin',
      tone: 'moss',
    },
    {
      kind: 'action',
      id: 'spinReverse',
      action: 'spinReverse',
      label: '反向旋转',
      hint: '反方向绕自己转一圈',
      icon: 'spinReverse',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'roll',
      action: 'roll',
      label: '翻身',
      hint: '骨碌碌翻个身',
      icon: 'roll',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'wiggle',
      action: 'wiggle',
      label: '奔跑',
      hint: '撒开腿原地小跑一阵',
      icon: 'wiggle',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'side',
      action: 'side',
      label: '畏缩',
      hint: '缩起身子，再慢慢爬起来',
      icon: 'blush',
      tone: 'rose',
    },
    {
      kind: 'action',
      id: 'duo',
      action: 'duo',
      label: '双猪',
      hint: '两只小猪凑在一起贴贴',
      icon: 'duo',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'turn',
      action: 'turn',
      label: '鼓劲',
      hint: '伏下身再仰起来，给自己打打气',
      icon: 'nod',
      tone: 'moss',
    },
    {
      kind: 'action',
      id: 'hang',
      action: 'hang',
      label: '吊着',
      hint: '被绳子吊着，晃来晃去',
      icon: 'rope',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'revive',
      action: 'revive',
      label: '复活',
      hint: '灰猪翻起身，重新变回粉色',
      icon: 'revive',
      tone: 'sage',
    },
    {
      kind: 'action',
      id: 'fall',
      action: 'fall',
      label: '倒地',
      hint: '站着站着，一头栽倒',
      icon: 'fall',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'dead',
      action: 'dead',
      label: '阵亡',
      hint: '一动不动，躺平装死',
      icon: 'dead',
      tone: 'ink',
    },
    {
      kind: 'settings',
      id: 'settings',
      label: '设置',
      hint: '打开小院，调一调群友的日常',
      icon: 'settings',
      tone: 'sage',
    },
    {
      kind: 'quit',
      id: 'quit',
      label: '退出',
      hint: '让群友先回家休息',
      icon: 'exit',
      tone: 'ink',
    },
  ];
  return items.map((item) =>
    item.kind === 'action' && isMenuAction(item.action)
      ? { ...item, selected: menuActions.includes(item.action) }
      : item,
  );
}

function buildPanelModel(view: PanelView): PanelModel {
  return {
    view,
    version: app.getVersion(),
    autoStart: isAutoStartEnabled(),
    autoWalk,
    mirror,
    chargeBurstMode,
    lockScreen: lockScreenActive,
    lockScreenCount,
    items: buildPanelItems(),
    menuActions: [...menuActions],
    actionRounds: { ...actionRounds },
  };
}

function handlePanelCommand(
  command: PanelCommand,
  _view: PanelView,
): { close?: boolean; view?: PanelView } {
  switch (command.type) {
    case 'action':
      pet?.sendAction(command.action);
      return command.keepOpen ? {} : { close: true };
    case 'sleep':
      pet?.setSleeping(!pet.isSleeping());
      return command.keepOpen ? {} : { close: true };
    case 'set-autostart':
      setAutoStartEnabled(command.enabled);
      tray?.refresh();
      return {};
    case 'set-menu-action': {
      if (!isMenuAction(command.action)) return {};
      const already = menuActions.includes(command.action);
      if (command.enabled) {
        if (already) return {};
        if (menuActions.length >= MENU_ACTION_LIMIT) return {};
        menuActions = MENU_SELECTABLE_ACTIONS.filter(
          (action) => action === command.action || menuActions.includes(action),
        );
      } else {
        if (!already || menuActions.length <= 1) return {};
        menuActions = menuActions.filter((action) => action !== command.action);
      }
      persistAppState();
      return {};
    }
    case 'set-auto-walk':
      autoWalk = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-mirror':
      mirror = command.enabled;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-action-round': {
      if (!isRoundAction(command.action)) return {};
      if (!Number.isFinite(command.rounds)) return {};
      const rounds = Math.min(
        ACTION_ROUND_MAX,
        Math.max(ACTION_ROUND_MIN, Math.round(command.rounds)),
      );
      const next: ActionRounds = { ...actionRounds };
      if (rounds <= ACTION_ROUND_MIN) delete next[command.action];
      else next[command.action] = rounds;
      actionRounds = next;
      persistAppState();
      pushPetConfig();
      return {};
    }
    case 'set-charge-burst-mode':
      if (!(CHARGE_BURST_MODES as readonly string[]).includes(command.mode)) return {};
      chargeBurstMode = command.mode;
      persistAppState();
      pushPetConfig();
      return {};
    case 'set-lock-screen':
      if (typeof command.enabled !== 'boolean') return {};
      setLockScreenActive(command.enabled);
      return {};
    case 'set-lock-screen-count': {
      if (
        typeof command.count !== 'number' ||
        !Number.isInteger(command.count) ||
        command.count < LOCK_SCREEN_COUNT_MIN ||
        command.count > LOCK_SCREEN_COUNT_MAX
      ) {
        return {};
      }
      lockScreenCount = command.count;
      persistAppState();
      lockScreen?.setCount(lockScreenCount);
      return {};
    }
    case 'feed':
      if (!(FOOD_IDS as readonly string[]).includes(command.food)) return {};
      pet?.sendFeed(command.food);
      return { close: true };
    case 'view':
      return { view: command.view };
    case 'quit':
      setImmediate(() => quit());
      return { close: true };
    case 'close':
      return { close: true };
  }
}
