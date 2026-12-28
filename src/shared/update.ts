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
