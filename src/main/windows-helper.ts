import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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
 * Compile and cache a tiny C# winexe helper asynchronously so the main thread never blocks.
 * Returns null if csc.exe is missing or compilation fails.
 */
export function ensureWindowsHelper(
  cacheDir: string,
  name: string,
  source: string,
): Promise<string | null> {
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  const base = `${name}-${hash}`;
  const exePath = path.join(cacheDir, `${base}.exe`);
  try {
    if (fs.existsSync(exePath) && fs.statSync(exePath).size > 0) {
      return Promise.resolve(exePath);
    }
  } catch {
    // Recompile below.
  }

  const csc = findWindowsCsc();
  if (!csc) return Promise.resolve(null);

  const { promise, resolve } = Promise.withResolvers<string | null>();
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
  } catch {
    resolve(null);
    return promise;
  }
  const srcPath = path.join(cacheDir, `${base}.cs`);
  const tmpExe = path.join(cacheDir, `${base}.${process.pid}.tmp.exe`);
  try {
    fs.writeFileSync(srcPath, source, 'utf8');
  } catch {
    resolve(null);
    return promise;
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
  return promise;
}
