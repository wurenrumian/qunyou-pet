<script lang="ts">
  import Icon from './Icon.svelte';
  import Pig from './Pig.svelte';
  import { APP_VERSION, PLATFORMS, README_URL, RELEASES_URL, REPO_URL } from '../lib/content';
</script>

<section class="section download-section" id="download">
  <div class="container">
    <div class="download-panel panel">
      <div class="download-copy">
        <div class="download-title-row">
          <h2 class="section-title">下载</h2>
          <span class="version-pill">{APP_VERSION}</span>
        </div>
        <p class="section-lead">安装包和 SHA256SUMS 都在 GitHub Releases。</p>
        <div class="download-cta">
          <a class="btn btn-primary" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
            <Icon name="download" size={17} />
            去 Releases 下载
          </a>
          <a class="btn btn-ghost" href={REPO_URL} target="_blank" rel="noopener noreferrer">
            <Icon name="github" size={17} />
            GitHub 源码
          </a>
          <a class="btn btn-ghost" href={README_URL} target="_blank" rel="noopener noreferrer">
            README
          </a>
        </div>
      </div>

      <div class="download-pig" aria-hidden="true">
        <Pig accessories={['sunglasses', 'wings']} />
      </div>
    </div>

    <div class="platform-grid">
      {#each PLATFORMS as platform (platform.id)}
        <article class="platform-card panel">
          <div class="platform-head">
            <span class="platform-icon" aria-hidden="true">
              <Icon name={platform.icon} size={19} />
            </span>
            <div class="platform-meta">
              <h3>{platform.name}</h3>
              <span class="platform-badge">{platform.badge}</span>
            </div>
            <a
              class="platform-go"
              href={RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`前往下载 ${platform.name} 版本`}
            >
              <Icon name="arrow" size={16} />
            </a>
          </div>
          <ul class="platform-formats">
            {#each platform.formats as format (format)}
              <li>
                <Icon name="check" size={14} />
                {format}
              </li>
            {/each}
          </ul>
          <p class="platform-note">{platform.note}</p>
        </article>
      {/each}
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

  .download-cta {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 24px;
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

  .platform-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
    margin-top: 18px;
  }

  .platform-card {
    display: flex;
    flex-direction: column;
    padding: 20px;
    transition: border-color 0.18s ease;
  }

  .platform-card:hover {
    border-color: var(--border-strong);
  }

  .platform-head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .platform-icon {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 11px;
    background: var(--sage-soft);
    color: var(--sage);
    flex: none;
  }

  .platform-meta {
    flex: 1;
    min-width: 0;
  }

  .platform-head h3 {
    font-size: 1.02rem;
    font-weight: 800;
    line-height: 1.25;
  }

  .platform-badge {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--muted);
  }

  .platform-go {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 1px solid var(--border);
    color: var(--muted);
    transition: color 0.16s ease, border-color 0.16s ease, background-color 0.16s ease,
      transform 0.16s ease;
  }

  .platform-go:hover {
    color: var(--terracotta);
    border-color: var(--border-strong);
    background: var(--surface-2);
    transform: translateX(2px);
  }

  .platform-formats {
    display: grid;
    gap: 7px;
    margin-top: 16px;
  }

  .platform-formats li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-size: 0.87rem;
    font-weight: 600;
    color: var(--text);
    line-height: 1.5;
  }

  .platform-formats :global(svg) {
    flex: none;
    margin-top: 3px;
    color: var(--sage);
  }

  .platform-note {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.8rem;
    line-height: 1.6;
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

    .platform-grid {
      grid-template-columns: minmax(0, 1fr);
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
