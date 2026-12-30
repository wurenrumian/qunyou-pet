import { getWindowsInputHub } from './windows-input-hub';

export interface KeyboardPressWatcher {
  setEnabled(enabled: boolean): void;
  dispose(): void;
}

export interface KeyboardPressWatcherOptions {
  /** Fires for regular key-downs; `key` is set for the top-row 6/7 keys used by sequences. */
  onKeyPress: (key?: '6' | '7') => void;
  /** Fires when the user presses Ctrl+C (Windows only); replaces onKeyPress for that chord. */
  onCtrlC?: () => void;
  /** Optional persistent directory for caching the compiled Windows helper binary. */
  cacheDir?: string;
}

/**
 * Global keyboard key-down watcher. On Windows it shares the unified event-driven Win32 hook
 * helper (`windows-input-hub.ts`) with the mouse click watcher so only a single trimmed helper
 * process runs; safe no-op elsewhere.
 */
export function createKeyboardPressWatcher(
  options: KeyboardPressWatcherOptions,
): KeyboardPressWatcher {
  const hub = getWindowsInputHub(options.cacheDir);
  let enabled = false;

  hub.setKeyboardListeners(options.onKeyPress, options.onCtrlC ?? null);

  function setEnabled(next: boolean): void {
    const flag = !!next;
    if (flag === enabled) return;
    enabled = flag;
    hub.setKeyboardEnabled(enabled);
  }

  function dispose(): void {
    enabled = false;
    hub.disposeKeyboard();
  }

  return { setEnabled, dispose };
}
