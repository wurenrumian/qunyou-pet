<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import Pig from './Pig.svelte';
  import {
    APP_VERSION,
    PLATFORMS,
    REPO_URL,
    type DownloadFormat,
    type Platform
  } from '../lib/content';

  const RELEASE_API = `${REPO_URL.replace('github.com', 'api.github.com')}/releases/latest`;
  const CACHE_KEY = 'qunyou-latest-assets';
  const CACHE_TTL = 10 * 60 * 1000;
  const VERSION = APP_VERSION.replace(/^v/, '');

  interface ReleaseAsset {
    name: string;
    url: string;
  }

  let activeId = $state<Platform['id']>('windows');
  let detectedId = $state<Platform['id']>('windows');
  let macArch = $state<'arm64' | 'x64'>('arm64');
  let assets = $state<ReleaseAsset[] | null>(null);

  const active = $derived(PLATFORMS.find((p) => p.id === activeId) ?? PLATFORMS[0]);

  function detectPlatform(): Platform['id'] {
    const ua = navigator.userAgent;
    const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
    const hint = `${uaData?.platform ?? ''} ${ua}`;
    if (/Windows/i.test(hint)) return 'windows';
    if (/Mac OS X|Macintosh|macOS/i.test(hint)) return 'macos';
    if (/Linux|X11|CrOS/i.test(hint)) return 'linux';
    return 'windows';
  }

  async function detectMacArch(): Promise<void> {
    const uaData = (
      navigator as Navigator & {
        userAgentData?: { getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }> };
      }
    ).userAgentData;
    if (!uaData?.getHighEntropyValues) return;
    try {
      const values = await uaData.getHighEntropyValues(['architecture']);
      macArch = values.architecture === 'x86' ? 'x64' : 'arm64';
    } catch {
      // 无法读取时按 Apple Silicon 默认
    }
  }

  async function loadRelease(): Promise<void> {
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { t: number; assets: ReleaseAsset[] };
        if (Date.now() - parsed.t < CACHE_TTL && Array.isArray(parsed.assets)) {
          assets = parsed.assets;
          return;
        }
      }
      const response = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } });
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as {
        assets?: { name: string; browser_download_url: string }[];
      };
      const list = (data.assets ?? []).map((a) => ({ name: a.name, url: a.browser_download_url }));
      if (list.length === 0) throw new Error('empty');
      assets = list;
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), assets: list }));
    } catch {
      // 接口不可用（限流/离线）时回退到按当前版本拼出的直链
    }
  }

  function primaryFormat(platform: Platform): DownloadFormat {
    if (platform.id === 'macos') {
      const wanted = macArch === 'x64' ? '-mac-x64.dmg' : '-mac-arm64.dmg';
      return platform.formats.find((f) => f.suffix === wanted) ?? platform.formats[0];
    }
    return platform.formats.find((f) => f.primary) ?? platform.formats[0];
  }

  function assetUrl(format: DownloadFormat): string {
    const hit = assets?.find((a) => a.name.endsWith(format.suffix));
    if (hit) return hit.url;
    return `${REPO_URL}/releases/download/v${VERSION}/qunyou-pet-${VERSION}${format.suffix}`;
  }

  const mainUrl = $derived(assetUrl(primaryFormat(active)));

  onMount(() => {
    detectedId = detectPlatform();
    activeId = detectedId;
    if (detectedId === 'macos') void detectMacArch();
    void loadRelease();
  });
</script>

<section class="section download-section" id="download">
  <div class="container">
    <div class="download-panel panel">
      <div class="download-copy">
        <div class="download-title-row">
          <h2 class="section-title">下载</h2>
          <span class="version-pill">{APP_VERSION}</span>
        </div>

        <div class="download-row">
          <a class="download-main btn btn-primary" href={mainUrl} target="_blank" rel="noopener noreferrer">
            <Icon name="download" size={18} />
            下载 {active.name} · {primaryFormat(active).label}
          </a>

          <div class="platform-formats">
            {#each active.formats.filter((f) => f.suffix !== primaryFormat(active).suffix) as format (format.suffix)}
              <a href={assetUrl(format)} target="_blank" rel="noopener noreferrer">{format.label}</a>
            {/each}
          </div>
        </div>

        <div class="platform-switch" role="tablist" aria-label="选择系统">
          {#each PLATFORMS as platform (platform.id)}
            <button
              type="button"
              role="tab"
              aria-selected={activeId === platform.id}
              aria-label={platform.name}
              title={platform.name}
              class={['platform-link', { active: activeId === platform.id }]}
              onclick={() => (activeId = platform.id)}
            >
              <Icon name={platform.icon} size={26} />
            </button>
          {/each}
        </div>
      </div>

      <div class="download-pig" aria-hidden="true">
        <Pig accessories={['sunglasses', 'wings']} />
      </div>
    </div>
  </div>
</section>

<style>
  .download-panel {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.7fr);
    align-items: center;
    gap: 28px;
    padding: clamp(26px, 4.5vw, 44px);
    border-radius: 22px;
    background:
      radial-gradient(56% 90% at 100% 100%, color-mix(in srgb, var(--gold-soft) 72%, transparent), transparent 72%),
      radial-gradient(48% 80% at 0% 0%, color-mix(in srgb, var(--rose-soft) 55%, transparent), transparent 72%),
      var(--surface);
    overflow: hidden;
  }

  .download-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }

  .version-pill {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--sage-soft);
    color: var(--sage);
    font-family: var(--font-mono);
    font-weight: 700;
    font-size: 0.78rem;
  }

  .download-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-top: 26px;
  }

  .download-main {
    min-height: 50px;
    padding: 12px 26px;
    font-size: 1rem;
  }

  .platform-formats {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .platform-formats a {
    display: inline-flex;
    align-items: center;
    min-height: 36px;
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px dashed var(--border-strong);
    color: var(--muted);
    font-size: 0.82rem;
    font-weight: 600;
    text-decoration: none;
    transition: color 0.16s ease, border-color 0.16s ease;
  }

  .platform-formats a:hover {
    color: var(--terracotta);
    border-color: var(--terracotta);
  }

  .platform-switch {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 22px;
  }

  .platform-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    cursor: pointer;
    transition: color 0.16s ease, border-color 0.16s ease, background-color 0.16s ease,
      transform 0.16s ease;
  }

  .platform-link:hover {
    color: var(--heading);
    border-color: var(--border-strong);
    transform: translateY(-1px);
  }

  .platform-link.active {
    color: var(--heading);
    background: var(--sage-soft);
    border-color: transparent;
  }

  .download-pig {
    width: min(200px, 100%);
    justify-self: center;
    animation: pig-bob 4.6s ease-in-out infinite;
  }

  @keyframes pig-bob {
    0%,
    100% {
      transform: translateY(0) rotate(0.8deg);
    }
    50% {
      transform: translateY(-7px) rotate(-0.8deg);
    }
  }

  @media (max-width: 900px) {
    .download-panel {
      grid-template-columns: minmax(0, 1fr);
    }

    .download-pig {
      width: 148px;
      order: -1;
      justify-self: start;
    }
  }

  @media (max-width: 520px) {
    .download-panel {
      border-radius: 18px;
      padding: 22px 18px;
    }

    .download-pig {
      width: 124px;
    }
  }
</style>
