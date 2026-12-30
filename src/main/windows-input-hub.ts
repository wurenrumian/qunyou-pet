import { spawn, type ChildProcess } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { MediaKeyAction } from '../shared/types';
import { ensureWindowsHelper } from './windows-helper';

const MAX_RESTARTS = 3;
const RESTART_DELAY_MS = 1200;

/**
 * Unified, 100% event-driven Windows Win32 input helper (0 Hz idle polling):
 * - WH_MOUSE_LL for global left/right clicks (replaces the 50 Hz GetAsyncKeyState polling loop)
 * - WH_KEYBOARD_LL for global key-downs, Ctrl+C, and top-row 6/7 sequences
 * - Stdin-driven media key delivery via keybd_event (zero cold-spawn latency when running)
 * - Dynamic hook toggle via stdin ("S:m,k") + instant parent-exit shutdown (stdin EOF + Process.Exited)
 * - Single Process handle properly disposed (no handle leak) + forced working-set trim (~2-3 MB WS)
 */
const WIN32_INPUT_HUB_CS = `
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

public static class QyInputHub {
  private const int WH_KEYBOARD_LL = 13;
  private const int WH_MOUSE_LL = 14;
  private const int WM_QUIT = 0x0012;
  private const int WM_USER_SYNC = 0x0401;
  private const int WM_KEYDOWN = 0x0100;
  private const int WM_SYSKEYDOWN = 0x0104;
  private const int WM_LBUTTONDOWN = 0x0201;
  private const int WM_RBUTTONDOWN = 0x0204;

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
  [DllImport("user32.dll")]
  private static extern short GetAsyncKeyState(int vKey);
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
  [DllImport("user32.dll")]
  private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("kernel32.dll")]
  private static extern IntPtr GetModuleHandle(string lpModuleName);
  [DllImport("kernel32.dll")]
  private static extern uint GetCurrentThreadId();
  [DllImport("kernel32.dll")]
  private static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")]
  private static extern bool SetProcessWorkingSetSize(IntPtr proc, IntPtr min, IntPtr max);

  private static HookProc mouseProc;
  private static HookProc keyProc;
  private static IntPtr mouseHook = IntPtr.Zero;
  private static IntPtr keyHook = IntPtr.Zero;
  private static IntPtr modHandle = IntPtr.Zero;
  private static volatile bool wantMouse;
  private static volatile bool wantKey;
  private static uint mainThreadId;
  private static readonly object outLock = new object();

  private static void Emit(string token) {
    lock (outLock) {
      try {
        Console.Out.WriteLine(token);
        Console.Out.Flush();
      } catch {}
    }
  }

  private static void SyncHooks() {
    if (wantMouse && mouseHook == IntPtr.Zero) {
      mouseHook = SetWindowsHookEx(WH_MOUSE_LL, mouseProc, modHandle, 0);
    } else if (!wantMouse && mouseHook != IntPtr.Zero) {
      UnhookWindowsHookEx(mouseHook);
      mouseHook = IntPtr.Zero;
    }
    if (wantKey && keyHook == IntPtr.Zero) {
      keyHook = SetWindowsHookEx(WH_KEYBOARD_LL, keyProc, modHandle, 0);
    } else if (!wantKey && keyHook != IntPtr.Zero) {
      UnhookWindowsHookEx(keyHook);
      keyHook = IntPtr.Zero;
    }
  }

  private static void TrimWorkingSet() {
    try {
      GC.Collect(GC.MaxGeneration, GCCollectionMode.Forced, true);
      SetProcessWorkingSetSize(GetCurrentProcess(), new IntPtr(-1), new IntPtr(-1));
    } catch {}
  }

  private static void SendMedia(string action) {
    byte vk;
    if (action == "prev") vk = 0xB1;
    else if (action == "playPause") vk = 0xB3;
    else if (action == "next") vk = 0xB0;
    else return;
    keybd_event(vk, 0, 0, UIntPtr.Zero);
    keybd_event(vk, 0, 2, UIntPtr.Zero);
  }

  public static void Main(string[] args) {
    int parentPid = 0;
    if (args.Length > 0) int.TryParse(args[0], out parentPid);
    wantMouse = args.Length > 1 && args[1] == "1";
    wantKey = args.Length > 2 && args[2] == "1";

    mainThreadId = GetCurrentThreadId();
    modHandle = GetModuleHandle(null);
    mouseProc = MouseHookCallback;
    keyProc = KeyHookCallback;

    Process parent = null;
    if (parentPid > 0) {
      try {
        parent = Process.GetProcessById(parentPid);
        parent.EnableRaisingEvents = true;
        parent.Exited += delegate {
          PostThreadMessage(mainThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
        };
        if (parent.HasExited) {
          parent.Dispose();
          return;
        }
      } catch {
        if (parent != null) parent.Dispose();
        return;
      }
    }

    SyncHooks();
    if (mouseHook == IntPtr.Zero && keyHook == IntPtr.Zero && (wantMouse || wantKey)) {
      if (parent != null) parent.Dispose();
      return;
    }

    var cmdThread = new Thread(delegate() {
      try {
        string line;
        while ((line = Console.In.ReadLine()) != null) {
          if (line.Length == 0) continue;
          if (line == "Q") break;
          if (line.StartsWith("S:") && line.Length >= 5) {
            wantMouse = line[2] == '1';
            wantKey = line[4] == '1';
            PostThreadMessage(mainThreadId, WM_USER_SYNC, UIntPtr.Zero, IntPtr.Zero);
          } else if (line.StartsWith("P:")) {
            SendMedia(line.Substring(2));
          }
        }
      } catch {}
      PostThreadMessage(mainThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
    });
    cmdThread.IsBackground = true;
    cmdThread.Start();

    TrimWorkingSet();

    MSG msg;
    while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
      if (msg.message == WM_USER_SYNC) {
        SyncHooks();
        continue;
      }
      TranslateMessage(ref msg);
      DispatchMessage(ref msg);
    }

    if (mouseHook != IntPtr.Zero) UnhookWindowsHookEx(mouseHook);
    if (keyHook != IntPtr.Zero) UnhookWindowsHookEx(keyHook);
    if (parent != null) parent.Dispose();
  }

  private static IntPtr MouseHookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
    if (nCode >= 0) {
      int msg = (int)wParam;
      if (msg == WM_LBUTTONDOWN || msg == WM_RBUTTONDOWN) {
        Emit("M");
      }
    }
    return CallNextHookEx(IntPtr.Zero, nCode, wParam, lParam);
  }

  private static bool IsModifier(uint vk) {
    return vk == 0x10 || vk == 0x11 || vk == 0x12 || vk == 0x5B || vk == 0x5C || vk == 0x5D;
  }

  private static IntPtr KeyHookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
    if (nCode >= 0 && ((int)wParam == WM_KEYDOWN || (int)wParam == WM_SYSKEYDOWN)) {
      var info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
      if (!IsModifier(info.vkCode)) {
        bool ctrlDown = (GetAsyncKeyState(0x11) & 0x8000) != 0;
        if (info.vkCode == 0x43 && ctrlDown) {
          Emit("C");
        } else if (info.vkCode == 0x36) {
          Emit("6");
        } else if (info.vkCode == 0x37) {
          Emit("7");
        } else {
          Emit("K");
        }
      }
    }
    return CallNextHookEx(IntPtr.Zero, nCode, wParam, lParam);
  }
}
`;

export interface WindowsInputHubClient {
  setMouseEnabled(enabled: boolean): void;
  setKeyboardEnabled(enabled: boolean): void;
  setMouseListener(fn: (() => void) | null): void;
  setKeyboardListeners(
    onKey: ((key?: '6' | '7') => void) | null,
    onCtrlC: (() => void) | null,
  ): void;
  /** Sends a media key directly through the warm helper process if it is running. */
  trySendMediaKey(action: MediaKeyAction): boolean;
  /** Invoked if csc.exe failed and the hub cannot start, so mouse watcher may fall back. */
  onUnavailable(fn: () => void): () => void;
  disposeMouse(): void;
  disposeKeyboard(): void;
}

interface HubInstance extends WindowsInputHubClient {
  readonly cacheDir: string;
}

const hubsByCacheDir = new Map<string, HubInstance>();

function createHub(cacheDir: string): HubInstance {
  let mouseEnabled = false;
  let keyboardEnabled = false;
  let mouseListener: (() => void) | null = null;
  let keyListener: ((key?: '6' | '7') => void) | null = null;
  let ctrlCListener: (() => void) | null = null;
  const unavailableListeners = new Set<() => void>();

  let child: ChildProcess | null = null;
  let starting = false;
  let startToken = 0;
  let restartTimer: NodeJS.Timeout | null = null;
  let restarts = 0;
  let stdoutBuffer = '';
  let unavailable = false;

  const PRESS_COALESCE_MS = 45;
  let lastKeyAt = 0;
  let lastKeyToken = '';

  function clearRestart(): void {
    if (restartTimer !== null) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  }

  function wantRunning(): boolean {
    return mouseEnabled || keyboardEnabled;
  }

  function sendSyncCommand(): void {
    if (!child || !child.stdin || child.stdin.destroyed || !child.stdin.writable) return;
    try {
      child.stdin.write(`S:${mouseEnabled ? 1 : 0},${keyboardEnabled ? 1 : 0}\n`);
    } catch {
      // Child closing.
    }
  }

  function stopProcess(): void {
    startToken += 1;
    starting = false;
    clearRestart();
    stdoutBuffer = '';
    lastKeyToken = '';
    const proc = child;
    child = null;
    if (!proc) return;
    try {
      if (proc.stdin && !proc.stdin.destroyed && proc.stdin.writable) {
        proc.stdin.write('Q\n');
        proc.stdin.end();
      }
    } catch {
      // Ignore write error on exit.
    }
    try {
      proc.kill();
    } catch {
      // Process already exited.
    }
  }

  function notifyUnavailable(): void {
    unavailable = true;
    for (const fn of [...unavailableListeners]) {
      try {
        fn();
      } catch {
        // Ignore callback failure.
      }
    }
  }

  function attachProcess(proc: ChildProcess): void {
    child = proc;
    proc.stdout?.on('data', (chunk: Buffer) => {
      if (child !== proc) return;
      stdoutBuffer += chunk.toString('utf8');
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? '';
      let clicked = false;
      for (const line of lines) {
        const token = line.trim();
        if (!token) continue;
        restarts = 0;
        if (token === 'M') {
          if (mouseEnabled) clicked = true;
          continue;
        }
        if (!keyboardEnabled) continue;
        if (token !== 'K' && token !== 'C' && token !== '6' && token !== '7') continue;
        const now = Date.now();
        // Coalesce repeated key-repeat bursts of the same token, but never an alternating 6/7 pair.
        if (token === lastKeyToken && now - lastKeyAt < PRESS_COALESCE_MS) continue;
        lastKeyToken = token;
        lastKeyAt = now;
        try {
          if (token === 'C') ctrlCListener?.();
          else if (token === '6' || token === '7') keyListener?.(token);
          else keyListener?.();
        } catch {
          // Ignore callback errors during shutdown.
        }
      }
      if (clicked && mouseEnabled) {
        try {
          mouseListener?.();
        } catch {
          // Ignore callback errors during shutdown.
        }
      }
    });

    proc.on('error', () => {
      if (child === proc) child = null;
    });

    proc.on('exit', () => {
      if (child !== proc) return;
      child = null;
      if (!wantRunning()) return;
      if (restarts >= MAX_RESTARTS) return;
      restarts += 1;
      restartTimer = setTimeout(() => {
        restartTimer = null;
        ensureRunning();
      }, RESTART_DELAY_MS);
    });
  }

  function ensureRunning(): void {
    if (process.platform !== 'win32' || unavailable) return;
    if (!wantRunning()) {
      stopProcess();
      return;
    }
    if (child !== null) {
      sendSyncCommand();
      return;
    }
    if (starting) return;
    clearRestart();
    stdoutBuffer = '';
    starting = true;
    const token = ++startToken;

    void ensureWindowsHelper(cacheDir, 'qy-input-watch', WIN32_INPUT_HUB_CS).then((exePath) => {
      if (token !== startToken) return;
      starting = false;
      if (!wantRunning() || child !== null) return;
      if (!exePath) {
        notifyUnavailable();
        return;
      }
      const proc = spawn(
        exePath,
        [String(process.pid), mouseEnabled ? '1' : '0', keyboardEnabled ? '1' : '0'],
        {
          stdio: ['pipe', 'pipe', 'ignore'],
          windowsHide: true,
        },
      );
      attachProcess(proc);
    });
  }

  return {
    cacheDir,
    setMouseEnabled(enabled: boolean): void {
      const flag = !!enabled;
      if (flag === mouseEnabled) return;
      mouseEnabled = flag;
      if (flag) restarts = 0;
      ensureRunning();
    },
    setKeyboardEnabled(enabled: boolean): void {
      const flag = !!enabled;
      if (flag === keyboardEnabled) return;
      keyboardEnabled = flag;
      if (!flag) lastKeyToken = '';
      if (flag) restarts = 0;
      ensureRunning();
    },
    setMouseListener(fn: (() => void) | null): void {
      mouseListener = fn;
    },
    setKeyboardListeners(
      onKey: ((key?: '6' | '7') => void) | null,
      onCtrlC: (() => void) | null,
    ): void {
      keyListener = onKey;
      ctrlCListener = onCtrlC;
    },
    trySendMediaKey(action: MediaKeyAction): boolean {
      if (!child || !child.stdin || child.stdin.destroyed || !child.stdin.writable) return false;
      try {
        child.stdin.write(`P:${action}\n`);
        return true;
      } catch {
        return false;
      }
    },
    onUnavailable(fn: () => void): () => void {
      unavailableListeners.add(fn);
      if (unavailable) fn();
      return () => {
        unavailableListeners.delete(fn);
      };
    },
    disposeMouse(): void {
      mouseListener = null;
      mouseEnabled = false;
      if (!wantRunning()) {
        stopProcess();
        if (!mouseListener && !keyListener) hubsByCacheDir.delete(cacheDir);
      } else {
        sendSyncCommand();
      }
    },
    disposeKeyboard(): void {
      keyListener = null;
      ctrlCListener = null;
      keyboardEnabled = false;
      if (!wantRunning()) {
        stopProcess();
        if (!mouseListener && !keyListener) hubsByCacheDir.delete(cacheDir);
      } else {
        sendSyncCommand();
      }
    },
  };
}

export function getWindowsInputHub(cacheDir?: string): WindowsInputHubClient {
  const resolved = path.resolve(cacheDir || path.join(os.tmpdir(), 'qunyou-pet-cache'));
  let hub = hubsByCacheDir.get(resolved);
  if (!hub) {
    hub = createHub(resolved);
    hubsByCacheDir.set(resolved, hub);
  }
  return hub;
}
