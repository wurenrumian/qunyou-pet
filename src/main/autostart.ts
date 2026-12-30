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

const CACHE_TTL_MS = 30_000;
let cachedEnabled: boolean | null = null;
let cachedAt = 0;

function readAutoStartFromOs(): boolean {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return false;
  try {
    if (process.platform === 'darwin') {
      return app.getLoginItemSettings().openAtLogin;
    }
    const item = loginItem();
    return app.getLoginItemSettings({ path: item.path, args: item.args }).openAtLogin;
  } catch (error) {
    console.error('[qunyou-pet] failed to read login item:', error);
    return false;
  }
}

export function isAutoStartEnabled(): boolean {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return false;
  const now = Date.now();
  if (cachedEnabled !== null && now - cachedAt < CACHE_TTL_MS) {
    return cachedEnabled;
  }
  cachedEnabled = readAutoStartFromOs();
  cachedAt = now;
  return cachedEnabled;
}

/** Returns the state the OS reports after the change, not the requested value. */
export function setAutoStartEnabled(enabled: boolean): boolean {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return false;
  try {
    if (process.platform === 'darwin') {
      app.setLoginItemSettings({ openAtLogin: enabled });
    } else {
      const item = loginItem();
      app.setLoginItemSettings({ openAtLogin: enabled, path: item.path, args: item.args });
    }
  } catch (error) {
    console.error('[qunyou-pet] failed to update login item:', error);
  }
  cachedEnabled = readAutoStartFromOs();
  cachedAt = Date.now();
  return cachedEnabled;
}
