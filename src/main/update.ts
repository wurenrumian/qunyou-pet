import { app, shell, type WebContents } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
} from 'node:fs';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  IPC,
  type UpdateCheckResult,
  type UpdateDownloadProgress,
  type UpdateDownloadResult,
  type UpdateInstallResult,
} from '../shared/types';
import {
  selectUpdateAsset,
  type LinuxUpdateFormat,
  type UpdateAsset,
} from '../shared/update';

const DEFAULT_RELEASES_API_URL =
  'https://api.github.com/repos/wurenrumian/qunyou-pet/releases/latest';
const RELEASES_PAGE_URL = 'https://github.com/wurenrumian/qunyou-pet/releases/latest';
const RELEASE_CACHE_MS = 60_000;

interface LatestRelease {
  tag: string;
  url: string;
  assets: UpdateAsset[];
}

interface DownloadedUpdate {
  version: string;
  filePath: string;
  fileName: string;
}

class UpdateError extends Error {}

let cachedRelease: { value: LatestRelease; fetchedAt: number } | null = null;
let downloadedUpdate: DownloadedUpdate | null = null;
let downloadInFlight = false;

function isAllowedDownloadUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:') return true;
    const loopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]';
    return url.protocol === 'http:' && loopback;
  } catch {
    return false;
  }
}

function parseAssets(raw: unknown): UpdateAsset[] {
  if (!Array.isArray(raw)) return [];
  const assets: UpdateAsset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    const url =
      typeof record.browser_download_url === 'string' ? record.browser_download_url.trim() : '';
    const size =
      typeof record.size === 'number' && Number.isFinite(record.size) && record.size > 0
        ? Math.floor(record.size)
        : 0;
    if (!name || /[\\/]/.test(name) || name === '.' || name === '..') continue;
    if (!isAllowedDownloadUrl(url)) continue;
    assets.push({ name, url, size });
  }
  return assets;
}

async function fetchLatestRelease(): Promise<LatestRelease> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(
      process.env.QUNYOU_UPDATE_API_URL?.trim() || DEFAULT_RELEASES_API_URL,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'qunyou-pet',
        },
        signal: controller.signal,
      },
    );
    if (!response.ok) throw new UpdateError(`HTTP ${response.status}`);
    const data = (await response.json()) as {
      tag_name?: unknown;
      html_url?: unknown;
      assets?: unknown;
    };
    const tag =
      typeof data.tag_name === 'string' ? data.tag_name.trim().replace(/^v/i, '') : '';
    if (!tag) throw new UpdateError('返回数据异常');
    const url =
      typeof data.html_url === 'string' && data.html_url ? data.html_url : RELEASES_PAGE_URL;
    return { tag, url, assets: parseAssets(data.assets) };
  } catch (error) {
    if (error instanceof UpdateError) throw error;
    throw new UpdateError('网络不可用');
  } finally {
    clearTimeout(timer);
  }
}

async function getCachedOrFetchRelease(): Promise<LatestRelease> {
  if (cachedRelease && Date.now() - cachedRelease.fetchedAt < RELEASE_CACHE_MS) {
    return cachedRelease.value;
  }
  const release = await fetchLatestRelease();
  cachedRelease = { value: release, fetchedAt: Date.now() };
  return release;
}

function detectLinuxFormat(): LinuxUpdateFormat {
  if (process.env.APPIMAGE) return 'appimage';
  try {
    const release = readFileSync('/etc/os-release', 'utf8').toLowerCase();
    if (/(?:^|\n)id(?:_like)?=.*(?:debian|ubuntu)/.test(release)) return 'deb';
    if (/(?:^|\n)id(?:_like)?=.*(?:rhel|fedora|suse|centos|rocky|almalinux)/.test(release)) {
      return 'rpm';
    }
  } catch {
    // Non-Linux or unreadable os-release; fall back to AppImage.
  }
  return 'appimage';
}

function selectAssetForCurrentPlatform(assets: readonly UpdateAsset[]): UpdateAsset | null {
  return selectUpdateAsset(assets, {
    platform: process.platform,
    arch: process.arch,
    env: process.env,
    linuxFormat: process.platform === 'linux' ? detectLinuxFormat() : undefined,
  });
}

export async function checkForUpdate(current: string): Promise<UpdateCheckResult> {
  try {
    const release = await fetchLatestRelease();
    cachedRelease = { value: release, fetchedAt: Date.now() };
    const asset = selectAssetForCurrentPlatform(release.assets);
    return {
      ok: true,
      current,
      latest: release.tag,
      url: release.url,
      asset: asset ? { name: asset.name, size: asset.size } : null,
    };
  } catch (error) {
    return {
      ok: false,
      current,
      latest: null,
      url: null,
      error: error instanceof UpdateError ? error.message : '网络不可用',
    };
  }
}

async function fetchChecksum(release: LatestRelease, assetName: string): Promise<string | null> {
  const sumAsset = release.assets.find(
    (asset) => asset.name.toLowerCase() === 'sha256sums.txt',
  );
  if (!sumAsset) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(sumAsset.url, {
      headers: { 'User-Agent': 'qunyou-pet' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const text = await response.text();
    for (const line of text.split(/\r?\n/)) {
      const match = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line.trim());
      if (match && match[2] === assetName) return match[1].toLowerCase();
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function resolveDownloadDir(): string {
  try {
    return app.getPath('downloads');
  } catch {
    return path.join(os.tmpdir(), 'qunyou-pet-updates');
  }
}

async function downloadFile(
  asset: UpdateAsset,
  expectedHash: string | null,
  tempPath: string,
  sender: WebContents,
): Promise<number> {
  const response = await fetch(asset.url, {
    headers: { 'User-Agent': 'qunyou-pet' },
    redirect: 'follow',
  });
  if (!response.ok || !response.body) {
    throw new Error(`下载失败（HTTP ${response.status}）`);
  }

  const headerLength = Number(response.headers.get('content-length'));
  const total = Number.isFinite(headerLength) && headerLength > 0 ? headerLength : asset.size;
  let received = 0;
  let lastSentAt = 0;
  const hash = createHash('sha256');
  const sendProgress = (force = false): void => {
    if (sender.isDestroyed()) return;
    const now = Date.now();
    if (!force && now - lastSentAt < 120) return;
    lastSentAt = now;
    const payload: UpdateDownloadProgress = { received, total };
    sender.send(IPC.panelUpdateProgress, payload);
  };

  sendProgress(true);
  try {
    const body = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
    const out = createWriteStream(tempPath);
    const { promise: finished, resolve, reject } = Promise.withResolvers<void>();
    let settled = false;
    const fail = (error: unknown): void => {
      if (settled) return;
      settled = true;
      out.destroy();
      body.destroy();
      reject(error instanceof Error ? error : new Error('下载失败'));
    };
    body.on('data', (chunk: Buffer) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      received += buffer.length;
      hash.update(buffer);
      sendProgress();
    });
    body.on('error', fail);
    out.on('error', fail);
    out.on('finish', () => {
      if (settled) return;
      settled = true;
      resolve();
    });
    body.pipe(out);
    await finished;
    sendProgress(true);

    if (asset.size > 0 && received !== asset.size) throw new Error('文件大小不符');
    if (expectedHash && hash.digest('hex') !== expectedHash) throw new Error('文件校验失败');
    return received;
  } catch (error) {
    await fs.rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
}

export async function downloadUpdate(sender: WebContents): Promise<UpdateDownloadResult> {
  if (downloadInFlight) return { ok: false, error: '正在下载中' };
  downloadInFlight = true;
  let tempPath: string | null = null;
  try {
    const release = await getCachedOrFetchRelease();
    const asset = selectAssetForCurrentPlatform(release.assets);
    if (!asset) {
      return {
        ok: false,
        error: '当前系统暂无对应安装包',
        fallbackUrl: release.url,
      };
    }
    const expectedHash = await fetchChecksum(release, asset.name);
    const dir = resolveDownloadDir();
    mkdirSync(dir, { recursive: true });
    const fileName = path.basename(asset.name);
    const finalPath = path.join(dir, fileName);
    tempPath = `${finalPath}.download`;
    const size = await downloadFile(asset, expectedHash, tempPath, sender);
    await fs.rm(finalPath, { force: true }).catch(() => {});
    await fs.rename(tempPath, finalPath);
    tempPath = null;
    downloadedUpdate = { version: release.tag, filePath: finalPath, fileName };
    return { ok: true, latest: release.tag, fileName, size };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '下载失败',
    };
  } finally {
    if (tempPath) await fs.rm(tempPath, { force: true }).catch(() => {});
    downloadInFlight = false;
  }
}

export async function installDownloadedUpdate(): Promise<UpdateInstallResult> {
  const pending = downloadedUpdate;
  if (!pending) return { ok: false, error: '请先下载更新' };
  if (!existsSync(pending.filePath)) {
    downloadedUpdate = null;
    return { ok: false, error: '安装包不存在，请重新下载' };
  }
  try {
    if (process.platform === 'win32') {
      if (!/\.exe$/i.test(pending.fileName)) return { ok: false, error: '安装包格式不支持' };
      const child = spawn(pending.filePath, ['/S', '--updated'], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      const started = Promise.withResolvers<void>();
      const timer = setTimeout(() => started.reject(new Error('启动安装程序超时')), 5000);
      child.once('spawn', () => {
        clearTimeout(timer);
        started.resolve();
      });
      child.once('error', (error) => {
        clearTimeout(timer);
        started.reject(error);
      });
      await started.promise;
      child.unref();
      setTimeout(() => app.quit(), 700);
      return { ok: true, action: 'launched' };
    }

    if (process.platform === 'darwin' && /\.zip$/i.test(pending.fileName)) {
      shell.showItemInFolder(pending.filePath);
      return { ok: true, action: 'revealed' };
    }
    if (process.platform === 'linux' && /\.AppImage$/i.test(pending.fileName)) {
      try {
        chmodSync(pending.filePath, 0o755);
      } catch {
        // Best-effort executable bit; xdg-open may still handle it.
      }
    }
    const error = await shell.openPath(pending.filePath);
    if (!error) return { ok: true, action: 'opened' };
    shell.showItemInFolder(pending.filePath);
    return { ok: true, action: 'revealed' };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '启动安装程序失败',
    };
  }
}
