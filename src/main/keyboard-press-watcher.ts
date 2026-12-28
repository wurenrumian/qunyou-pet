import { spawn, type ChildProcess } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { ensureWindowsHelper } from './windows-helper';

export interface KeyboardPressWatcher {
  setEnabled(enabled: boolean): void;
  dispose(): void;
}

export interface KeyboardPressWatcherOptions {
  onKeyPress: () => void;
  /** Optional persistent directory for caching the compiled Windows helper binary. */
  cacheDir?: string;
}

const MAX_RESTARTS = 3;
const RESTART_DELAY_MS = 1200;
const PRESS_COALESCE_MS = 45;

/**
 * Tiny C# Win32 low-level keyboard hook (WH_KEYBOARD_LL) that prints "K" on key-down.
 * Compiled once as a windowless winexe and exits with its Electron parent.
 */
const WIN32_KEYBOARD_CS = `
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class QyKeyWatch {
  private const int WH_KEYBOARD_LL = 13;
  private const int WM_KEYDOWN = 0x0100;
  private const int WM_SYSKEYDOWN = 0x0104;

  [StructLayout(LayoutKind.Sequential)]
  private struct KBDLLHOOKSTRUCT {
    public uint vkCode;
    public uint scanCode;
    public uint flags;
    public uint time;
    public IntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  private struct MSG {
    public IntPtr hwnd;
    public uint message;
    public UIntPtr wParam;
    public IntPtr lParam;
    public uint time;
    public int ptX;
    public int ptY;
  }

  private delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);

  [DllImport("user32.dll", SetLastError = true)]
  private static extern IntPtr SetWindowsHookEx(int idHook, HookProc lpfn, IntPtr hMod, uint dwThreadId);
  [DllImport("user32.dll")]
  private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll", SetLastError = true)]
  private static extern bool UnhookWindowsHookEx(IntPtr hhk);
  [DllImport("user32.dll")]
  private static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);
  [DllImport("user32.dll")]
  private static extern bool TranslateMessage(ref MSG lpMsg);
  [DllImport("user32.dll")]
  private static extern IntPtr DispatchMessage(ref MSG lpMsg);
  [DllImport("user32.dll")]
  private static extern bool PostThreadMessage(uint idThread, uint msg, UIntPtr wParam, IntPtr lParam);
  [DllImport("kernel32.dll")]
  private static extern IntPtr GetModuleHandle(string lpModuleName);
  [DllImport("kernel32.dll")]
  private static extern uint GetCurrentThreadId();

  private static HookProc hookProc;
  private static IntPtr hook = IntPtr.Zero;
  private static int parentPid;

  public static void Main(string[] args) {
    if (args.Length > 0) int.TryParse(args[0], out parentPid);
    hookProc = HookCallback;
    hook = SetWindowsHookEx(WH_KEYBOARD_LL, hookProc, GetModuleHandle(null), 0);
    if (hook == IntPtr.Zero) return;
    uint threadId = GetCurrentThreadId();
    var timer = new System.Threading.Timer(_ => {
      if (parentPid <= 0) return;
      try { Process.GetProcessById(parentPid); }
      catch { PostThreadMessage(threadId, 0x0012, UIntPtr.Zero, IntPtr.Zero); }
    }, null, 1200, 1200);
    MSG msg;
    while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
      TranslateMessage(ref msg);
      DispatchMessage(ref msg);
    }
    UnhookWindowsHookEx(hook);
    timer.Dispose();
  }

  private static bool IsModifier(uint vk) {
    return vk == 0x10 || vk == 0x11 || vk == 0x12 || vk == 0x5B || vk == 0x5C || vk == 0x5D;
  }

  private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
    if (nCode >= 0 && ((int)wParam == WM_KEYDOWN || (int)wParam == WM_SYSKEYDOWN)) {
      var info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
      if (!IsModifier(info.vkCode)) {
        Console.Out.WriteLine("K");
        Console.Out.Flush();
      }
    }
    return CallNextHookEx(IntPtr.Zero, nCode, wParam, lParam);
  }
}
`;

/** Global keyboard key-down watcher (Windows low-level hook; safe no-op elsewhere). */
export function createKeyboardPressWatcher(
  options: KeyboardPressWatcherOptions,
): KeyboardPressWatcher {
  const cacheDir = options.cacheDir || path.join(os.tmpdir(), 'qunyou-pet-cache');
  let enabled = false;
  let disposed = false;
  let starting = false;
  let startToken = 0;
  let child: ChildProcess | null = null;
  let restartTimer: NodeJS.Timeout | null = null;
  let restarts = 0;
  let stdoutBuffer = '';
  let lastPressAt = 0;

  function clearRestart(): void {
    if (restartTimer !== null) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  }

  function stopProcess(): void {
    startToken += 1;
    starting = false;
    clearRestart();
    stdoutBuffer = '';
    const proc = child;
    child = null;
    if (!proc) return;
    try {
      proc.kill();
    } catch {
      // Process already exited.
    }
  }

  function attachProcess(proc: ChildProcess): void {
    child = proc;
    proc.stdout?.on('data', (chunk: Buffer) => {
      if (child !== proc || !enabled || disposed) return;
      stdoutBuffer += chunk.toString('utf8');
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? '';
      let pressed = false;
      for (const line of lines) {
        if (line.trim() === 'K') pressed = true;
      }
      if (!pressed) return;
      restarts = 0;
      const now = Date.now();
      if (now - lastPressAt < PRESS_COALESCE_MS) return;
      lastPressAt = now;
      try {
        options.onKeyPress();
      } catch {
        // Ignore callback errors during shutdown.
      }
    });

    proc.on('error', () => {
      if (child === proc) child = null;
    });

    proc.on('exit', () => {
      if (child !== proc) return;
      child = null;
      if (!enabled || disposed) return;
      if (restarts >= MAX_RESTARTS) return;
      restarts += 1;
      restartTimer = setTimeout(() => {
        restartTimer = null;
        startProcess();
      }, RESTART_DELAY_MS);
    });
  }

  function startProcess(): void {
    if (disposed || !enabled || child !== null || starting || process.platform !== 'win32') return;
    clearRestart();
    stdoutBuffer = '';
    starting = true;
    const token = ++startToken;

    void ensureWindowsHelper(cacheDir, 'qy-key-watch', WIN32_KEYBOARD_CS).then((exePath) => {
      if (token !== startToken || disposed || !enabled || child !== null) return;
      starting = false;
      if (!exePath) return;
      const proc = spawn(exePath, [String(process.pid)], {
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
      });
      attachProcess(proc);
    });
  }

  function setEnabled(next: boolean): void {
    const flag = !!next;
    if (flag === enabled) return;
    enabled = flag;
    if (enabled) {
      restarts = 0;
      startProcess();
    } else {
      stopProcess();
    }
  }

  function dispose(): void {
    disposed = true;
    enabled = false;
    stopProcess();
  }

  return { setEnabled, dispose };
}
