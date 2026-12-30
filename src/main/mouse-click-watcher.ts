import { spawn, type ChildProcess } from 'node:child_process';
import { getWindowsInputHub } from './windows-input-hub';

export interface MouseClickWatcher {
  setEnabled(enabled: boolean): void;
  dispose(): void;
}

export interface MouseClickWatcherOptions {
  onClick: () => void;
  /** Optional persistent directory for caching the compiled Windows helper binary. */
  cacheDir?: string;
}

const MAX_RESTARTS = 3;
const RESTART_DELAY_MS = 1200;

/** Fallback PowerShell command if csc.exe is unavailable on a stripped Windows image. */
function buildPowerShellFallback(parentPid: number): string {
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
public static class QyMouseClickWatch {
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vKey);
  public static void Run(int parentPid) {
    Process parent = null;
    try { parent = Process.GetProcessById(parentPid); } catch { return; }
    bool prevL = (GetAsyncKeyState(0x01) & 0x8000) != 0;
    bool prevR = (GetAsyncKeyState(0x02) & 0x8000) != 0;
    int checks = 0;
    while (true) {
      checks++;
      if (checks >= 25) {
        checks = 0;
        try { if (parent.HasExited) return; } catch { return; }
      }
      bool curL = (GetAsyncKeyState(0x01) & 0x8000) != 0;
      bool curR = (GetAsyncKeyState(0x02) & 0x8000) != 0;
      if ((curL && !prevL) || (curR && !prevR)) {
        Console.Out.WriteLine("C");
        Console.Out.Flush();
      }
      prevL = curL;
      prevR = curR;
      Thread.Sleep(20);
    }
  }
}
"@
[QyMouseClickWatch]::Run(${parentPid})
`;
  return Buffer.from(script, 'utf16le').toString('base64');
}

/**
 * Lightweight global mouse-click watcher. On Windows it shares the unified event-driven
 * Win32 hook helper (`windows-input-hub.ts`, 0 Hz idle polling) and falls back to PowerShell
 * only if `csc.exe` is unavailable; safe no-op on non-Windows platforms.
 */
export function createMouseClickWatcher(options: MouseClickWatcherOptions): MouseClickWatcher {
  const hub = getWindowsInputHub(options.cacheDir);
  let enabled = false;
  let disposed = false;
  let useFallback = false;
  let fallbackChild: ChildProcess | null = null;
  let restartTimer: NodeJS.Timeout | null = null;
  let restarts = 0;
  let stdoutBuffer = '';

  function clearRestart(): void {
    if (restartTimer !== null) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  }

  function stopFallback(): void {
    clearRestart();
    stdoutBuffer = '';
    const proc = fallbackChild;
    fallbackChild = null;
    if (!proc) return;
    try {
      proc.kill();
    } catch {
      // Already exited.
    }
  }

  function startFallback(): void {
    if (disposed || !enabled || fallbackChild !== null || process.platform !== 'win32') return;
    clearRestart();
    stdoutBuffer = '';
    const encoded = buildPowerShellFallback(process.pid);
    const proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
      {
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
      },
    );
    fallbackChild = proc;
    proc.stdout?.on('data', (chunk: Buffer) => {
      if (fallbackChild !== proc || !enabled || disposed) return;
      stdoutBuffer += chunk.toString('utf8');
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? '';
      if (lines.some((line) => line.trim() === 'C')) {
        restarts = 0;
        try {
          options.onClick();
        } catch {
          // Ignore callback errors during shutdown.
        }
      }
    });
    proc.on('error', () => {
      if (fallbackChild === proc) fallbackChild = null;
    });
    proc.on('exit', () => {
      if (fallbackChild !== proc) return;
      fallbackChild = null;
      if (!enabled || disposed || restarts >= MAX_RESTARTS) return;
      restarts += 1;
      restartTimer = setTimeout(() => {
        restartTimer = null;
        startFallback();
      }, RESTART_DELAY_MS);
    });
  }

  hub.setMouseListener(options.onClick);
  const offUnavailable = hub.onUnavailable(() => {
    useFallback = true;
    if (enabled && !disposed) startFallback();
  });

  function setEnabled(next: boolean): void {
    const flag = !!next;
    if (flag === enabled) return;
    enabled = flag;
    if (useFallback) {
      if (enabled) {
        restarts = 0;
        startFallback();
      } else {
        stopFallback();
      }
      return;
    }
    hub.setMouseEnabled(enabled);
  }

  function dispose(): void {
    disposed = true;
    enabled = false;
    offUnavailable();
    stopFallback();
    hub.disposeMouse();
  }

  return { setEnabled, dispose };
}
