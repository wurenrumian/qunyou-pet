import { app, net, shell, webContents } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  type Dirent,
  type WriteStream,
} from 'node:fs';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  IPC,
  type UpdateCheckResult,
  type UpdateDownloadEvent,
  type UpdateDownloadProgress,
  type UpdateDownloadResult,
  type UpdateInstallResult,
  type UpdateStatus,
} from '../shared/types';
import {
  WINDOWS_FIXED_SETUP_FILENAME,
  isLegacyWindowsSetupFileName,
  resolveUpdateFileName,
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
let lastDownloadError: string | null = null;
let lastDownloadFallbackUrl: string | null = null;
let lastUpdateEvent: UpdateDownloadEvent = 'idle';
let availableUpdate: UpdateStatus['available'] = null;

export function compareUpdateVersions(a: string, b: string): number {
  const parts = (value: string): number[] =>
    value
      .trim()
      .replace(/^v/i, '')
      .split(/[.+-]/)
      .map((part) => {
        const match = /^\d+/.exec(part);
        return match ? Number(match[0]) : 0;
      });
  const left = parts(a);
  const right = parts(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

interface ActiveDownload {
  latest: string | null;
  received: number;
  total: number;
  cancelRequested: boolean;
  controller: AbortController;
  stream: Readable | null;
  out: WriteStream | null;
}

let activeDownload: ActiveDownload | null = null;

function broadcastToRenderers(channel: string, payload: unknown): void {
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed()) continue;
    try {
      wc.send(channel, payload);
    } catch {
      // Target window closed between the check and send.
    }
  }
}

/** Broadcast progress to every live panel/preload window so a reopened settings panel stays in sync. */
function broadcastProgress(received: number, total: number): void {
  const payload: UpdateDownloadProgress = { received, total };
  broadcastToRenderers(IPC.panelUpdateProgress, payload);
}

/** Broadcast full updater status on lifecycle transitions (start/metadata/complete/error/cancel). */
function broadcastStatus(): void {
  broadcastToRenderers(IPC.panelUpdateStatus, getUpdateStatus());
}

function createTimeoutSignal(
  timeoutMs: number,
  parent?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onParentAbort = (): void => controller.abort();
  if (parent) {
    if (parent.aborted) controller.abort();
    else parent.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', onParentAbort);
    },
  };
}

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

async function fetchLatestRelease(parentSignal?: AbortSignal): Promise<LatestRelease> {
  const { signal, cleanup } = createTimeoutSignal(8000, parentSignal);
  try {
    const response = await net.fetch(
      process.env.QUNYOU_UPDATE_API_URL?.trim() || DEFAULT_RELEASES_API_URL,
      {
        headers: {
          Accept: 'application/vnd.github+json',
        },
        signal,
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
    cleanup();
  }
}

async function getCachedOrFetchRelease(parentSignal?: AbortSignal): Promise<LatestRelease> {
  if (cachedRelease && Date.now() - cachedRelease.fetchedAt < RELEASE_CACHE_MS) {
    return cachedRelease.value;
  }
  const release = await fetchLatestRelease(parentSignal);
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
    availableUpdate =
      compareUpdateVersions(release.tag, current) > 0
        ? { latest: release.tag, hasAsset: Boolean(asset), url: release.url }
        : null;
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

async function fetchChecksum(
  release: LatestRelease,
  assetName: string,
  parentSignal?: AbortSignal,
): Promise<string | null> {
  const sumAsset = release.assets.find(
    (asset) => asset.name.toLowerCase() === 'sha256sums.txt',
  );
  if (!sumAsset) return null;
  const { signal, cleanup } = createTimeoutSignal(8000, parentSignal);
  try {
    const response = await net.fetch(sumAsset.url, { signal });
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
    cleanup();
  }
}

function resolveDownloadDir(): string {
  const override = process.env.QUNYOU_UPDATE_DOWNLOAD_DIR?.trim();
  if (override && path.isAbsolute(override)) return override;
  try {
    return app.getPath('downloads');
  } catch {
    return path.join(os.tmpdir(), 'qunyou-pet-updates');
  }
}

function isFileBusyError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES';
}

/**
 * Atomically replace `finalPath` with `tempPath` without deleting the existing file first.
 * Preserves the previous installer untouched if the target is locked/occupied or rename fails.
 */
export async function replaceFileAtomically(tempPath: string, finalPath: string): Promise<void> {
  try {
    await fs.rename(tempPath, finalPath);
    return;
  } catch (error) {
    if (isFileBusyError(error)) {
      throw new UpdateError('安装包正被占用，请关闭正在运行的安装程序后重试');
    }
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (code !== 'EEXIST') throw error;
  }

  const backupPath = `${finalPath}.bak-${process.pid}-${Date.now()}`;
  try {
    await fs.rename(finalPath, backupPath);
  } catch (error) {
    if (isFileBusyError(error)) {
      throw new UpdateError('安装包正被占用，请关闭正在运行的安装程序后重试');
    }
    throw error;
  }

  try {
    await fs.rename(tempPath, finalPath);
  } catch (error) {
    await fs.rename(backupPath, finalPath).catch(() => {});
    if (isFileBusyError(error)) {
      throw new UpdateError('安装包正被占用，请关闭正在运行的安装程序后重试');
    }
    throw error;
  }

  await fs.rm(backupPath, { force: true }).catch(() => {});
}

/**
 * Remove legacy versioned Windows setup installers (`qunyou-pet-<ver>-setup.exe`)
 * while never touching the active fixed installer, portable builds, or unrelated files.
 */
export async function cleanupLegacyWindowsInstallers(
  dir: string,
  currentFinalPath: string,
): Promise<string[]> {
  const removed: string[] = [];
  const currentResolved = path.resolve(currentFinalPath).toLowerCase();
  const currentFileName = path.basename(currentFinalPath);
  let entries: Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return removed;
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!isLegacyWindowsSetupFileName(entry.name, currentFileName)) continue;
    const candidate = path.join(dir, entry.name);
    if (path.resolve(candidate).toLowerCase() === currentResolved) continue;
    try {
      await fs.rm(candidate, { force: true });
      removed.push(entry.name);
    } catch {
      // Cleanup failures are best-effort and must not fail the update download.
    }
  }
  return removed;
}

async function closeDownloadStreams(body: Readable | null, out: WriteStream | null): Promise<void> {
  if (body) {
    try {
      body.destroy();
    } catch {
      // Already destroyed.
    }
  }
  if (out && !out.closed) {
    const { promise, resolve } = Promise.withResolvers<void>();
    const timer = setTimeout(resolve, 500);
    out.once('close', () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      out.destroy();
    } catch {
      clearTimeout(timer);
      resolve();
    }
    await promise;
  }
}

async function downloadFile(
  asset: UpdateAsset,
  expectedHash: string,
  tempPath: string,
  job: ActiveDownload,
): Promise<number> {
  let body: Readable | null = null;
  let out: WriteStream | null = null;
  try {
    const response = await net.fetch(asset.url, { redirect: 'follow', signal: job.controller.signal });
    if (job.cancelRequested) throw new UpdateError('已取消下载');
    if (!response.ok || !response.body) {
      throw new UpdateError(`下载失败（HTTP ${response.status}）`);
    }

    const headerLength = Number(response.headers.get('content-length'));
    const total = Number.isFinite(headerLength) && headerLength > 0 ? headerLength : asset.size;
    if (total > 0) job.total = total;
    const hash = createHash('sha256');
    let lastSentAt = 0;
    const sendProgress = (force = false): void => {
      const now = Date.now();
      if (!force && now - lastSentAt < 120) return;
      lastSentAt = now;
      broadcastProgress(job.received, job.total);
    };

    body = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
    job.stream = body;
    out = createWriteStream(tempPath);
    job.out = out;
    const writer = out;
    const stream = body;
    const { promise: finished, resolve, reject } = Promise.withResolvers<void>();
    let settled = false;
    const fail = (error: unknown): void => {
      if (settled) return;
      settled = true;
      writer.destroy();
      stream.destroy();
      reject(
        job.cancelRequested
          ? new UpdateError('已取消下载')
          : error instanceof Error
            ? error
            : new UpdateError('下载失败'),
      );
    };
    stream.on('data', (chunk: Buffer) => {
      if (job.cancelRequested) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      job.received += buffer.length;
      hash.update(buffer);
      sendProgress();
    });
    stream.on('error', fail);
    writer.on('error', fail);
    stream.on('close', () => {
      if (settled || stream.readableEnded) return;
      fail(new UpdateError(job.cancelRequested ? '已取消下载' : '下载中断'));
    });
    writer.on('close', () => {
      if (settled || writer.writableFinished) return;
      fail(new UpdateError(job.cancelRequested ? '已取消下载' : '下载中断'));
    });
    writer.on('finish', () => {
      if (settled) return;
      settled = true;
      resolve();
    });
    sendProgress(true);
    stream.pipe(writer);
    await finished;
    sendProgress(true);
    if (job.cancelRequested) throw new UpdateError('已取消下载');

    if (asset.size > 0 && job.received !== asset.size) throw new UpdateError('文件大小不符');
    if (hash.digest('hex') !== expectedHash) throw new UpdateError('文件校验失败');
    return job.received;
  } catch (error) {
    await closeDownloadStreams(body, out);
    if (job.cancelRequested) throw new UpdateError('已取消下载');
    if (error instanceof UpdateError) throw error;
    throw new UpdateError(error instanceof Error ? error.message : '下载失败');
  } finally {
    job.stream = null;
    job.out = null;
  }
}

async function runBackgroundDownload(job: ActiveDownload): Promise<void> {
  let tempPath: string | null = null;
  try {
    const release = await getCachedOrFetchRelease(job.controller.signal);
    if (job.cancelRequested) throw new UpdateError('已取消下载');
    job.latest = release.tag;
    const asset = selectAssetForCurrentPlatform(release.assets);
    if (!asset) {
      availableUpdate = { latest: release.tag, hasAsset: false, url: release.url };
      lastDownloadFallbackUrl = release.url;
      lastDownloadError = '当前系统暂无对应安装包';
      lastUpdateEvent = 'error';
      return;
    }
    job.total = asset.size;
    broadcastStatus();

    const expectedHash = await fetchChecksum(release, asset.name, job.controller.signal);
    if (job.cancelRequested) throw new UpdateError('已取消下载');
    if (!expectedHash) throw new UpdateError('缺少 SHA256SUMS.txt，无法校验安装包');

    const dir = resolveDownloadDir();
    mkdirSync(dir, { recursive: true });
    const fileName = resolveUpdateFileName(asset.name, process.platform);
    const finalPath = path.join(dir, fileName);
    tempPath = `${finalPath}.download`;

    await downloadFile(asset, expectedHash, tempPath, job);
    if (job.cancelRequested) throw new UpdateError('已取消下载');

    await replaceFileAtomically(tempPath, finalPath);
    tempPath = null;

    if (process.platform === 'win32' && fileName === WINDOWS_FIXED_SETUP_FILENAME) {
      await cleanupLegacyWindowsInstallers(dir, finalPath);
    }

    downloadedUpdate = { version: release.tag, filePath: finalPath, fileName };
    availableUpdate = null;
    lastDownloadError = null;
    lastDownloadFallbackUrl = null;
    lastUpdateEvent = 'downloaded';
  } catch (error) {
    const message = error instanceof Error ? error.message : '下载失败';
    if (job.cancelRequested || message === '已取消下载') {
      lastDownloadError = null;
      lastDownloadFallbackUrl = null;
      lastUpdateEvent = 'cancelled';
    } else {
      lastDownloadError = message;
      lastDownloadFallbackUrl = null;
      lastUpdateEvent = 'error';
    }
  } finally {
    activeDownload = null;
    if (tempPath) await fs.rm(tempPath, { force: true }).catch(() => {});
    downloadInFlight = false;
    broadcastStatus();
  }
}

/**
 * Start a background update download decoupled from any settings window lifecycle.
 * Returns immediately with start confirmation or a synchronous error (e.g. already downloading).
 */
export function downloadUpdate(): UpdateDownloadResult {
  if (downloadInFlight) return { ok: false, error: '正在下载中' };
  const initialLatest = cachedRelease?.value.tag ?? availableUpdate?.latest ?? null;
  const job: ActiveDownload = {
    latest: initialLatest,
    received: 0,
    total: 0,
    cancelRequested: false,
    controller: new AbortController(),
    stream: null,
    out: null,
  };
  downloadInFlight = true;
  lastDownloadError = null;
  lastDownloadFallbackUrl = null;
  lastUpdateEvent = 'downloading';
  activeDownload = job;
  broadcastStatus();
  void runBackgroundDownload(job).catch((error) => {
    activeDownload = null;
    downloadInFlight = false;
    lastDownloadError = error instanceof Error ? error.message : '下载失败';
    lastUpdateEvent = 'error';
    broadcastStatus();
  });
  return { ok: true, started: true, ...(initialLatest ? { latest: initialLatest } : {}) };
}

/** Return the main-process update state so a reopened settings panel can resume or cancel. */
export function getUpdateStatus(): UpdateStatus {
  const job = activeDownload;
  return {
    downloading: downloadInFlight,
    latest: job?.latest ?? downloadedUpdate?.version ?? availableUpdate?.latest ?? null,
    received: job?.received ?? 0,
    total: job?.total ?? 0,
    downloaded: downloadedUpdate
      ? { latest: downloadedUpdate.version, fileName: downloadedUpdate.fileName }
      : null,
    available: availableUpdate,
    error: lastDownloadError,
    fallbackUrl: lastDownloadFallbackUrl,
    lastEvent: lastUpdateEvent,
  };
}

/** Abort the active update download; returns true when a download was in flight. */
export function cancelUpdateDownload(): boolean {
  const job = activeDownload;
  if (!job) return false;
  job.cancelRequested = true;
  try {
    job.controller.abort();
  } catch {
    // Controller already aborted.
  }
  try {
    job.stream?.destroy();
  } catch {
    // Stream already closed.
  }
  try {
    job.out?.destroy();
  } catch {
    // Write stream already closed.
  }
  return true;
}

export async function installDownloadedUpdate(): Promise<UpdateInstallResult> {
  const pending = downloadedUpdate;
  if (!pending) return { ok: false, error: '请先下载更新' };
  if (!existsSync(pending.filePath)) {
    downloadedUpdate = null;
    lastUpdateEvent = 'idle';
    broadcastStatus();
    return { ok: false, error: '安装包不存在，请重新下载' };
  }
  try {
    if (process.platform === 'win32') {
      if (!/\.exe$/i.test(pending.fileName)) return { ok: false, error: '安装包格式不支持' };
      const child = spawn(pending.filePath, ['/S', '--updated', '--force-run'], {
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
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (code === 'ENOENT') {
      downloadedUpdate = null;
      lastUpdateEvent = 'idle';
      broadcastStatus();
      return { ok: false, error: '安装包不存在，请重新下载' };
    }
    if (isFileBusyError(error)) {
      return { ok: false, error: '安装包正被占用或无权限运行，请稍后重试' };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : '启动安装程序失败',
    };
  }
}
