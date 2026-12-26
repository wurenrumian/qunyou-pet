import { app } from 'electron';

/**
 * Windows login items need the exact executable + arguments used at login.
 * Packaged: the installed exe. Dev (`electron .`): electron binary + app directory.
 */
function loginItem(): { path: string; args: string[] } {
  if (app.isPackaged) {
    return { path: app.getPath('exe'), args: [] };
  }
  return { path: process.execPath, args: [app.getAppPath()] };
}

export function isAutoStartEnabled(): boolean {
  try {
    const item = loginItem();
    return app.getLoginItemSettings({ path: item.path, args: item.args }).openAtLogin;
  } catch (error) {
    console.error('[qunyou-pet] failed to read login item:', error);
    return false;
  }
}

/** Returns the state Windows reports after the change, not the requested value. */
export function setAutoStartEnabled(enabled: boolean): boolean {
  try {
    const item = loginItem();
    app.setLoginItemSettings({ openAtLogin: enabled, path: item.path, args: item.args });
  } catch (error) {
    console.error('[qunyou-pet] failed to update login item:', error);
  }
  return isAutoStartEnabled();
}
