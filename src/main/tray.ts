import { Menu, nativeImage, Tray } from 'electron';
import { buildTrayTemplate, type TrayMenuActions } from './tray-menu';

export interface TrayOptions extends TrayMenuActions {
  iconPath: string;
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
    const template = buildTrayTemplate(options, refresh);
    // Debug-only hook (QUNYOU_TRAY_DEBUG=1) so automated runs can inspect/invoke the live template.
    if (process.env.QUNYOU_TRAY_DEBUG === '1') {
      (globalThis as Record<string, unknown>).__qunyouTrayTemplate = template;
    }
    tray.setContextMenu(Menu.buildFromTemplate(template));
  };

  refresh();
  tray.on('click', () => options.onShow());

  return {
    refresh,
    destroy: () => tray.destroy(),
  };
}
