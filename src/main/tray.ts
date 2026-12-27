import { Menu, nativeImage, Tray, type MenuItemConstructorOptions } from 'electron';

export interface TrayOptions {
  iconPath: string;
  onShow: () => void;
  onQuit: () => void;
  isAutoStartEnabled: () => boolean;
  setAutoStartEnabled: (enabled: boolean) => boolean;
  isLockScreenActive: () => boolean;
  setLockScreenActive: (enabled: boolean) => void;
}

export interface TrayController {
  refresh(): void;
  destroy(): void;
}

export function createTray(options: TrayOptions): TrayController {
  const icon = nativeImage.createFromPath(options.iconPath);
  if (icon.isEmpty()) {
    console.error('[qunyou-pet] tray icon missing or unreadable:', options.iconPath);
  }
  // Keep a crisp 32px source for scaled Windows taskbars (125%/150%/200% DPI)
  // instead of forcing the badge down to a blurry 16px bitmap up front.
  const tray = new Tray(icon.resize({ width: 32, height: 32, quality: 'best' }));
  tray.setToolTip('群友');

  const refresh = (): void => {
    const template: MenuItemConstructorOptions[] = [
      { label: '显示', click: () => options.onShow() },
      {
        label: '开机自启',
        type: 'checkbox',
        checked: options.isAutoStartEnabled(),
        click: (item) => {
          options.setAutoStartEnabled(item.checked);
          refresh();
        },
      },
      {
        label: '猪猪锁屏',
        type: 'checkbox',
        checked: options.isLockScreenActive(),
        click: (item) => {
          options.setLockScreenActive(item.checked);
          refresh();
        },
      },
      { type: 'separator' },
      { label: '退出', click: () => options.onQuit() },
    ];
    tray.setContextMenu(Menu.buildFromTemplate(template));
  };

  refresh();
  tray.on('click', () => options.onShow());

  return {
    refresh,
    destroy: () => tray.destroy(),
  };
}
