import { stopSkyUpdates } from './sky';

const darkThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
let forcedLight = false;

function syncTheme(): void {
  document.documentElement.dataset.theme = forcedLight
    ? 'light'
    : darkThemeQuery.matches
      ? 'dark'
      : 'light';
}

export function setForcedLightTheme(forced: boolean): void {
  if (forcedLight === forced) {
    syncTheme();
    return;
  }
  forcedLight = forced;
  syncTheme();
}

export function startThemeSync(): void {
  syncTheme();
  darkThemeQuery.addEventListener('change', syncTheme);
  window.addEventListener(
    'pagehide',
    () => {
      stopSkyUpdates();
      darkThemeQuery.removeEventListener('change', syncTheme);
    },
    { once: true },
  );
}
