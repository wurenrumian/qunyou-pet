import { stopSkyUpdates } from './sky';

const darkThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

function syncTheme(): void {
  document.documentElement.dataset.theme = darkThemeQuery.matches ? 'dark' : 'light';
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
