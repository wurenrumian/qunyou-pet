import { BrowserWindow, nativeTheme, screen } from 'electron';

export interface DuelController {
  /** 打开独立的「猪圈」窗口；已打开时聚焦（不重复创建）。tutorial 指定重播的新手教程轨（基础/进阶）。 */
  open(tutorial?: 'basic' | 'advanced'): void;
  close(): void;
  /** 窗口是否仍存在（用于窗口复用判断；最小化时仍为 true）。 */
  isOpen(): boolean;
  /** 窗口是否可见且未最小化（用于桌宠自动行为阻塞判断；短暂失焦不算退出）。 */
  isActive(): boolean;
  destroy(): void;
}

export interface DuelControllerOptions {
  htmlPath: string;
  iconPath: string;
  /** 窗口创建/关闭时通知主进程刷新面板状态。 */
  onOpenChange?: (open: boolean) => void;
  /** 窗口活跃态（可见且非最小化）变化时通知主进程刷新阻塞状态。 */
  onActiveChange?: (active: boolean) => void;
}

/** 全屏猪圈场地（1340×760 逻辑画布，useContentSize 确保底栏栅栏不被系统标题栏裁切）。 */
export const DUEL_WINDOW_SIZE = { width: 1340, height: 760 } as const;

/**
 * 按需创建、关闭即销毁的独立「猪圈」常规窗口（Phase 0 木桩测试场演示）。
 * 平时零窗口、零进程、零 rAF；渲染层自带引擎循环，不需要 preload/IPC。
 */
export function createDuelController(options: DuelControllerOptions): DuelController {
  let win: BrowserWindow | null = null;
  let lastActive = false;

  function computeActive(): boolean {
    return win !== null && !win.isDestroyed() && win.isVisible() && !win.isMinimized();
  }

  function syncActive(expected?: BrowserWindow): void {
    if (expected && win !== null && win !== expected) return;
    const next = computeActive();
    if (next === lastActive) return;
    lastActive = next;
    options.onActiveChange?.(next);
  }

  function open(tutorial?: 'basic' | 'advanced'): void {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      syncActive(win);
      if (tutorial) {
        void win.webContents
          .executeJavaScript(
            `window.dispatchEvent(new CustomEvent('qunyou:replay-tutorial', { detail: '${tutorial}' }))`,
          )
          .catch(() => undefined);
      }
      return;
    }
    // 打开在鼠标所在显示器并居中（用真实外框尺寸校正，避免窗口底边贴桌面底部）。
    const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const width = Math.min(DUEL_WINDOW_SIZE.width, workArea.width - 24);
    const height = Math.min(DUEL_WINDOW_SIZE.height, workArea.height - 96);
    const created = new BrowserWindow({
      x: workArea.x,
      y: workArea.y,
      width,
      height,
      useContentSize: true,
      show: false,
      resizable: true,
      maximizable: true,
      minWidth: 960,
      minHeight: 545,
      autoHideMenuBar: true,
      title: '猪圈',
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#182b1a' : '#5e963c',
      icon: options.iconPath,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
      },
    });
    win = created;
    created.setMenu(null);
    created.webContents.on('context-menu', (event) => event.preventDefault());
    created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    created.webContents.on('will-navigate', (event) => event.preventDefault());
    created.once('ready-to-show', () => {
      if (created.isDestroyed() || win !== created) return;
      // 外框尺寸（含标题栏）居中到工作区；更便于观察效果与反馈。
      const bounds = created.getBounds();
      const x = Math.round(workArea.x + Math.max(0, (workArea.width - bounds.width) / 2));
      const y = Math.round(workArea.y + Math.max(0, (workArea.height - bounds.height) / 2));
      created.setPosition(x, y);
      created.show();
      syncActive(created);
    });
    created.on('show', () => syncActive(created));
    created.on('hide', () => syncActive(created));
    created.on('minimize', () => syncActive(created));
    created.on('restore', () => syncActive(created));
    created.webContents.on('did-fail-load', () => {
      if (win === created && !created.isDestroyed()) {
        created.destroy();
      }
      syncActive(created);
    });
    created.on('closed', () => {
      const wasCurrent = win === created;
      if (wasCurrent) win = null;
      syncActive();
      if (wasCurrent) options.onOpenChange?.(false);
    });
    void created
      .loadFile(options.htmlPath, tutorial ? { query: { tutorial } } : { query: { scene: 'courtyard' } })
      .catch((error) => {
      console.error('[qunyou-pet] failed to load duel arena window:', error);
      if (win === created) win = null;
      if (!created.isDestroyed()) created.destroy();
      syncActive();
      options.onOpenChange?.(false);
    });
    options.onOpenChange?.(true);
  }

  function close(): void {
    const current = win;
    win = null;
    if (current && !current.isDestroyed()) current.close();
    syncActive();
  }

  function destroy(): void {
    const current = win;
    win = null;
    if (current && !current.isDestroyed()) current.destroy();
    syncActive();
  }

  return {
    open,
    close,
    destroy,
    isOpen: () => win !== null && !win.isDestroyed(),
    isActive: computeActive,
  };
}
