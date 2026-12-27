import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

/**
 * Tiny C# Win32 click watcher polling GetAsyncKeyState at 50 Hz (20ms) with no global hooks.
 * Compiled once as a windowless winexe (zero conhost.exe, ~10 MB vs ~63 MB for powershell.exe)
 * and trims its own JIT working set after initialization.
 */
const WIN32_WATCHER_CS = `
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

public static class QyMouseClickWatch {
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vKey);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] static extern bool SetProcessWorkingSetSize(IntPtr proc, IntPtr min, IntPtr max);

  public static void Main(string[] args) {
    int parentPid = 0;
    if (args.Length > 0) int.TryParse(args[0], out parentPid);
    Process parent = null;
    if (parentPid > 0) {
      try { parent = Process.GetProcessById(parentPid); } catch { return; }
    }
    bool prevL = (GetAsyncKeyState(0x01) & 0x8000) != 0;
    bool prevR = (GetAsyncKeyState(0x02) & 0x8000) != 0;
    try {
      GC.Collect(GC.MaxGeneration, GCCollectionMode.Forced, true);
      SetProcessWorkingSetSize(GetCurrentProcess(), new IntPtr(-1), new IntPtr(-1));
    } catch {}
    int checks = 0;
    while (true) {
      checks++;
      if (parent != null && checks >= 25) {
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
`;

const WATCHER_HASH = createHash('sha256').update(WIN32_WATCHER_CS).digest('hex').slice(0, 12);

/** Locate the OS built-in .NET Framework 4.x C# compiler on Windows. */
function findWindowsCsc(): string | null {
  const windir = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    path.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Ignore permission/stat errors.
    }
  }
  return null;
}

/**
 * Compile and cache the tiny winexe helper asynchronously so the main thread never blocks.
 * Returns null if csc.exe is missing or compilation fails (caller falls back to PowerShell).
 */
function ensureWin32WatcherExe(cacheDir: string): Promise<string | null> {
  const exePath = path.join(cacheDir, `qy-click-watch-${WATCHER_HASH}.exe`);
  try {
    if (fs.existsSync(exePath) && fs.statSync(exePath).size > 0) {
      return Promise.resolve(exePath);
    }
  } catch {
    // Recompile below.
  }

  const csc = findWindowsCsc();
  if (!csc) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
    } catch {
      resolve(null);
      return;
    }
    const srcPath = path.join(cacheDir, `qy-click-watch-${WATCHER_HASH}.cs`);
    const tmpExe = path.join(cacheDir, `qy-click-watch-${WATCHER_HASH}.${process.pid}.tmp.exe`);
    try {
      fs.writeFileSync(srcPath, WIN32_WATCHER_CS, 'utf8');
    } catch {
      resolve(null);
      return;
    }
    execFile(
      csc,
      ['/nologo', '/optimize+', '/target:winexe', `/out:${tmpExe}`, srcPath],
      { windowsHide: true, timeout: 15_000 },
      (error) => {
        try {
          fs.unlinkSync(srcPath);
        } catch {
          // Best-effort cleanup.
        }
        if (error) {
          try {
            fs.unlinkSync(tmpExe);
          } catch {
            // Best-effort cleanup.
          }
          resolve(null);
          return;
        }
        try {
          fs.renameSync(tmpExe, exePath);
          resolve(exePath);
        } catch {
          // Another instance may have won the rename race.
          try {
            fs.unlinkSync(tmpExe);
          } catch {
            // Ignore.
          }
          resolve(fs.existsSync(exePath) ? exePath : null);
        }
      },
    );
  });
}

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
 * Lightweight global mouse-click watcher (Windows win32 via cached native-like winexe with
 * PowerShell fallback; safe no-op on non-Windows platforms). Spawns lazily only when enabled
 * and shuts down cleanly on disable or app exit.
 */
export function createMouseClickWatcher(options: MouseClickWatcherOptions): MouseClickWatcher {
  const cacheDir = options.cacheDir || path.join(os.tmpdir(), 'qunyou-pet-cache');
  let enabled = false;
  let disposed = false;
  let starting = false;
  let startToken = 0;
  let child: ChildProcess | null = null;
  let restartTimer: NodeJS.Timeout | null = null;
  let restarts = 0;
  let stdoutBuffer = '';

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
      let clicked = false;
      for (const line of lines) {
        if (line.trim() === 'C') clicked = true;
      }
      if (clicked) {
        restarts = 0;
        try {
          options.onClick();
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

    void ensureWin32WatcherExe(cacheDir).then((exePath) => {
      if (token !== startToken || disposed || !enabled || child !== null) return;
      starting = false;
      if (exePath) {
        const proc = spawn(exePath, [String(process.pid)], {
          stdio: ['ignore', 'pipe', 'ignore'],
          windowsHide: true,
        });
        attachProcess(proc);
        return;
      }
      const encoded = buildPowerShellFallback(process.pid);
      const proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
        {
          stdio: ['ignore', 'pipe', 'ignore'],
          windowsHide: true,
        },
      );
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
