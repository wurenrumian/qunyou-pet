import { spawn } from 'node:child_process';
import type { MediaKeyAction } from '../shared/types';
import { ensureWindowsHelper } from './windows-helper';
import { getWindowsInputHub } from './windows-input-hub';

/** Cooldown between delivered media keys so rapid clicks don't double-toggle. */
const MEDIA_KEY_DEBOUNCE_MS = 150;

/**
 * Tiny C# winexe: sends one media key press + release via Win32 keybd_event and exits.
 * VK_MEDIA_PREV_TRACK 0xB1, VK_MEDIA_PLAY_PAUSE 0xB3, VK_MEDIA_NEXT_TRACK 0xB0.
 * Compiled once by the OS csc.exe and cached under userData/cache (windows-helper).
 */
const WIN32_MEDIA_KEY_CS = `
using System;
using System.Runtime.InteropServices;

public static class QyMediaKey {
  [DllImport("user32.dll")] static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

  public static void Main(string[] args) {
    if (args.Length < 1) return;
    byte vk;
    if (args[0] == "prev") vk = 0xB1;
    else if (args[0] == "playPause") vk = 0xB3;
    else if (args[0] == "next") vk = 0xB0;
    else return;
    keybd_event(vk, 0, 0, UIntPtr.Zero);
    keybd_event(vk, 0, 2, UIntPtr.Zero);
  }
}
`;

export interface MediaKeysController {
  /** Deliver one OS media key; no-op on non-Windows, while debounced, or if the helper fails. */
  sendMediaKey(action: MediaKeyAction): boolean;
  /** Compile the helper ahead of the first click when media mode is selected. */
  warmUp(): void;
}

export interface MediaKeysOptions {
  /** Persistent cache directory for the compiled helper (same folder as the other watchers). */
  cacheDir: string;
  debounceMs?: number;
}

export function createMediaKeys(options: MediaKeysOptions): MediaKeysController {
  const supported = process.platform === 'win32';
  const debounceMs = options.debounceMs ?? MEDIA_KEY_DEBOUNCE_MS;
  let helperPromise: Promise<string | null> | null = null;
  let lastSentAt = 0;
  let warned = false;

  function helper(): Promise<string | null> {
    if (!supported) return Promise.resolve(null);
    if (!helperPromise) {
      helperPromise = ensureWindowsHelper(
        options.cacheDir,
        'media-key',
        WIN32_MEDIA_KEY_CS,
      ).then((exe) => {
        if (!exe && !warned) {
          warned = true;
          console.warn('[qunyou-pet] media key helper unavailable (csc.exe missing or failed)');
        }
        return exe;
      });
    }
    return helperPromise;
  }

  function warmUp(): void {
    if (supported) void helper();
  }

  function sendMediaKey(action: MediaKeyAction): boolean {
    if (!supported) return false;
    const now = Date.now();
    if (now - lastSentAt < debounceMs) return false;
    lastSentAt = now;
    // Fast path: reuse the already-running unified input helper (0ms spawn overhead).
    if (getWindowsInputHub(options.cacheDir).trySendMediaKey(action)) {
      return true;
    }
    void helper().then((exe) => {
      if (!exe) return;
      try {
        const child = spawn(exe, [action], {
          windowsHide: true,
          stdio: 'ignore',
          detached: false,
        });
        child.on('error', () => {});
        child.unref();
      } catch {
        // Spawn failed; drop the click.
      }
    });
    return true;
  }

  return { sendMediaKey, warmUp };
}
