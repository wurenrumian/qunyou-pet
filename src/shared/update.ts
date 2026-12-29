export interface UpdateAsset {
  name: string;
  url: string;
  size: number;
}

export type LinuxUpdateFormat = 'appimage' | 'deb' | 'rpm';

export interface SelectUpdateAssetOptions {
  platform: string;
  arch: string;
  env?: Record<string, string | undefined>;
  linuxFormat?: LinuxUpdateFormat;
}

function normalizeArch(arch: string): 'x64' | 'arm64' | null {
  if (arch === 'x64' || arch === 'amd64') return 'x64';
  if (arch === 'arm64' || arch === 'aarch64') return 'arm64';
  return null;
}

function findAsset(assets: readonly UpdateAsset[], suffixes: readonly string[]): UpdateAsset | null {
  for (const suffix of suffixes) {
    const match = assets.find((asset) => asset.name.toLowerCase().endsWith(suffix.toLowerCase()));
    if (match) return match;
  }
  return null;
}

export const WINDOWS_FIXED_SETUP_FILENAME = 'qunyou-pet-setup.exe';
export const LEGACY_WINDOWS_SETUP_PATTERN = /^qunyou-pet-.+-setup\.exe$/i;

/** Determine whether a release asset is a Windows NSIS setup executable (never portable). */
export function isWindowsSetupAssetName(name: string): boolean {
  const base = name.split(/[\\/]/).pop() ?? name;
  if (/portable/i.test(base)) return false;
  return LEGACY_WINDOWS_SETUP_PATTERN.test(base) || /setup.*\.exe$/i.test(base);
}

/**
 * Local filename used to save a downloaded update asset.
 * Windows NSIS setup installers use a fixed filename so updates overwrite in place
 * instead of accumulating versioned Setup.exe files; other platforms/assets keep their basename.
 */
export function resolveUpdateFileName(assetName: string, platform: string): string {
  const base = assetName.split(/[\\/]/).pop() ?? assetName;
  if (platform === 'win32' && isWindowsSetupAssetName(base)) {
    return WINDOWS_FIXED_SETUP_FILENAME;
  }
  return base;
}

/** Return true when a directory entry is a legacy versioned Windows setup installer to prune. */
export function isLegacyWindowsSetupFileName(fileName: string, currentFileName: string): boolean {
  if (fileName.toLowerCase() === currentFileName.toLowerCase()) return false;
  return LEGACY_WINDOWS_SETUP_PATTERN.test(fileName);
}

/** Pick the GitHub release asset matching the current platform/arch, or null when unavailable. */
export function selectUpdateAsset(
  assets: readonly UpdateAsset[],
  options: SelectUpdateAssetOptions,
): UpdateAsset | null {
  const arch = normalizeArch(options.arch);
  if (!arch) return null;

  if (options.platform === 'win32') {
    if (arch !== 'x64') return null;
    return (
      findAsset(assets, ['-setup.exe']) ??
      assets.find((asset) => /setup.*\.exe$/i.test(asset.name) && !/portable/i.test(asset.name)) ??
      null
    );
  }

  if (options.platform === 'darwin') {
    const suffix = `-mac-${arch}`;
    return findAsset(assets, [`${suffix}.dmg`, `${suffix}.zip`]);
  }

  if (options.platform === 'linux') {
    const env = options.env ?? {};
    const format: LinuxUpdateFormat = env.APPIMAGE
      ? 'appimage'
      : (options.linuxFormat ?? 'appimage');
    if (format === 'appimage') {
      const tokens = arch === 'x64' ? ['x86_64', 'amd64'] : ['arm64', 'aarch64'];
      return findAsset(
        assets,
        tokens.map((token) => `-linux-${token}.AppImage`),
      );
    }
    if (format === 'deb') {
      const token = arch === 'x64' ? 'amd64' : 'arm64';
      return findAsset(assets, [`-linux-${token}.deb`]);
    }
    const token = arch === 'x64' ? 'x86_64' : 'aarch64';
    return findAsset(assets, [`-linux-${token}.rpm`]);
  }

  return null;
}
