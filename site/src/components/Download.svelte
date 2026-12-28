<script lang="ts">
  import Icon from './Icon.svelte';
  import Pig from './Pig.svelte';
  import {
    PLATFORMS,
    README_URL,
    RELEASES_URL,
    REPO_URL
  } from '../lib/content';
  import { reveal } from '../lib/reveal';
</script>

<section class="section download-section" id="download">
  <div class="container">
    <div class="download-panel reveal" {@attach reveal()}>
      <div class="download-copy">
        <span class="eyebrow"><span class="dot"></span>下载</span>
        <h2 class="section-title">把群友领回你的桌面</h2>
        <p class="section-lead">
          前往 GitHub Releases 下载最新版本。Windows、macOS、Linux 三端安装包与校验和都在同一个页面。
        </p>
        <div class="download-cta">
          <a class="btn btn-primary" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
            <Icon name="download" size={18} />
            前往 GitHub Releases
          </a>
          <a class="btn btn-ghost" href={REPO_URL} target="_blank" rel="noopener noreferrer">
            <Icon name="github" size={18} />
            查看源码
          </a>
          <a class="btn btn-ghost" href={README_URL} target="_blank" rel="noopener noreferrer">
            查看文档（README）
          </a>
        </div>
        <p class="download-meta">
          <span class="version-pill">已发布 v1.0.0</span>
          <span>最新版本与更新日志以 Releases 页面为准</span>
        </p>
      </div>

      <div class="download-pig" aria-hidden="true">
        <Pig accessories={['sunglasses', 'wings']} />
      </div>
    </div>

    <div class="platform-grid">
      {#each PLATFORMS as platform, index (platform.id)}
        <article class="platform-card card reveal" {@attach reveal({ delay: index * 70 })}>
          <div class="platform-head">
            <span class="platform-icon" aria-hidden="true">
              <Icon name={platform.icon} size={20} />
            </span>
            <div>
              <h3>{platform.name}</h3>
              <span class="platform-badge">{platform.badge}</span>
            </div>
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
          <a class="platform-link" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
            下载 {platform.name} 版本
            <Icon name="arrow" size={15} />
          </a>
        </article>
      {/each}
    </div>

    <div class="version-note reveal" {@attach reveal()}>
      <span class="note-icon" aria-hidden="true">
        <Icon name="sparkle" size={16} />
      </span>
      <p>
        <strong>版本说明：</strong>v1.0.0 是当前已发布版本。本页介绍的部分内容（如喷火、猪叫、饰品与 18 首曲库）属于最新版本特性，正在
        main 分支持续更新，将随后续版本发布；实际下载内容与更新日志请以
        <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer">GitHub Releases</a>
        为准。
      </p>
    </div>
  </div>
</section>

<style>
  .download-panel {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.75fr);
    align-items: center;
    gap: 28px;
    padding: clamp(28px, 5vw, 52px);
    border-radius: 34px;
    border: 1px solid var(--border);
    background:
      radial-gradient(60% 90% at 100% 100%, color-mix(in srgb, var(--gold-soft) 85%, transparent), transparent 70%),
      radial-gradient(50% 80% at 0% 0%, color-mix(in srgb, var(--rose-soft) 70%, transparent), transparent 72%),
      var(--surface);
    box-shadow: var(--shadow);
    overflow: hidden;
  }

  .download-copy .section-title {
    margin-top: 16px;
  }

  .download-cta {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 26px;
  }

  .download-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 20px;
    color: var(--muted);
    font-size: 0.82rem;
  }

  .version-pill {
    display: inline-flex;
    align-items: center;
    padding: 3px 11px;
    border-radius: 999px;
    background: var(--sage-soft);
    color: var(--sage);
    font-weight: 800;
    font-size: 0.76rem;
  }

  .download-pig {
    width: min(220px, 100%);
    justify-self: center;
    filter: drop-shadow(0 18px 18px rgba(102, 63, 33, 0.2));
    animation: pig-bob 4.6s ease-in-out infinite;
  }

  @keyframes pig-bob {
    0%,
    100% {
      transform: translateY(0) rotate(1deg);
    }
    50% {
      transform: translateY(-8px) rotate(-1deg);
    }
  }

  .platform-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
    margin-top: 22px;
  }

  .platform-card {
    display: flex;
    flex-direction: column;
    padding: 24px 22px 20px;
  }

  .platform-head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .platform-icon {
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border-radius: 14px;
    background: var(--sage-soft);
    color: var(--sage);
    flex: none;
  }

  .platform-head h3 {
    font-size: 1.05rem;
    font-weight: 800;
    line-height: 1.3;
  }

  .platform-badge {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--muted);
  }

  .platform-formats {
    display: grid;
    gap: 8px;
    margin-top: 18px;
  }

  .platform-formats li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-size: 0.87rem;
    font-weight: 600;
    color: var(--text);
    line-height: 1.55;
  }

  .platform-formats :global(svg) {
    flex: none;
    margin-top: 3px;
    color: var(--sage);
  }

  .platform-note {
    margin-top: 12px;
    color: var(--muted);
    font-size: 0.8rem;
    line-height: 1.7;
    flex: 1;
  }

  .platform-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px dashed var(--border);
    color: var(--terracotta);
    font-size: 0.86rem;
    font-weight: 800;
    text-decoration: none;
  }

  .platform-link:hover {
    text-decoration: underline;
  }

  .version-note {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    margin-top: 20px;
    padding: 18px 20px;
    border-radius: 18px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    color: var(--muted);
    font-size: 0.85rem;
    line-height: 1.8;
  }

  .note-icon {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 10px;
    background: var(--gold-soft);
    color: var(--gold);
    flex: none;
    margin-top: 2px;
  }

  .version-note strong {
    color: var(--heading);
  }

  .version-note a {
    color: var(--terracotta);
    font-weight: 700;
  }

  @media (max-width: 900px) {
    .download-panel {
      grid-template-columns: minmax(0, 1fr);
    }

    .download-pig {
      width: 160px;
      order: -1;
      justify-self: start;
    }

    .platform-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 520px) {
    .download-panel {
      border-radius: 26px;
      padding: 24px 20px;
    }

    .download-pig {
      width: 130px;
    }

    .platform-link {
      margin-top: 14px;
    }
  }
</style>
