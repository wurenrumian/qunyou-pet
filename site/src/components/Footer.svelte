<script lang="ts">
  import Icon from './Icon.svelte';
  import {
    ASSETS_LICENSE_URL,
    LICENSE_URL,
    README_URL,
    RELEASES_URL,
    REPO_URL
  } from '../lib/content';
</script>

<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-brand">
        <a class="brand-row" href="#top" aria-label="回到顶部">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="32" height="32">
              <rect width="64" height="64" rx="16" fill="var(--rose-soft)" />
              <path
                d="M15 25c0-6 4-10 9-10 2 0 4 1 5 3h6c1-2 3-3 5-3 5 0 9 4 9 10v12c0 9-7 16-17 16S15 46 15 37V25z"
                fill="var(--pig-body)"
              />
              <path
                d="M18 20c-3-2-5-1-6 1-1 3 0 6 3 8M46 20c3-2 5-1 6 1 1 3 0 6-3 8"
                fill="none"
                stroke="var(--pig-ear)"
                stroke-width="4"
                stroke-linecap="round"
              />
              <ellipse cx="32" cy="39" rx="12" ry="9" fill="var(--pig-snout)" />
              <ellipse cx="28" cy="39" rx="2.2" ry="3" fill="var(--pig-ink)" />
              <ellipse cx="36" cy="39" rx="2.2" ry="3" fill="var(--pig-ink)" />
              <circle cx="23" cy="30" r="2.4" fill="var(--pig-ink)" />
              <circle cx="41" cy="30" r="2.4" fill="var(--pig-ink)" />
            </svg>
          </span>
          <span>
            <strong>群友</strong>
            <span class="brand-en">QunyouPet</span>
          </span>
        </a>
        <p class="footer-tagline">桌面小猪。</p>
        <ul class="footer-links">
          <li>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
              <Icon name="github" size={15} />
              GitHub
            </a>
          </li>
          <li>
            <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
              <Icon name="download" size={15} />
              Releases
            </a>
          </li>
          <li>
            <a href={README_URL} target="_blank" rel="noopener noreferrer">
              README
            </a>
          </li>
        </ul>
      </div>

      <section class="license-block panel" aria-labelledby="license-title">
        <h2 id="license-title">许可声明</h2>
        <dl class="license-list">
          <div>
            <dt>源码</dt>
            <dd>
              <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer">PolyForm Noncommercial 1.0.0</a>，仅限非商业使用，<strong>不授予商用许可</strong>。
            </dd>
          </div>
          <div>
            <dt>第三方素材</dt>
            <dd>
              表情包 / 动图 / 音乐版权归原作者所有，仅限个人非商业演示，详见 <a href={ASSETS_LICENSE_URL} target="_blank" rel="noopener noreferrer">ASSETS-LICENSE.md</a>。
            </dd>
          </div>
          <div>
            <dt>Noto Emoji</dt>
            <dd>基础猪图形来自 Google Noto Emoji（<strong>Apache-2.0</strong>）；叫声为原创合成。</dd>
          </div>
          <div>
            <dt>Fluent 3D</dt>
            <dd>🔥 🕯️ 🖐️ 😭 来自 Microsoft Fluent Emoji（<strong>MIT</strong>）。</dd>
          </div>
        </dl>
      </section>
    </div>

    <div class="footer-bottom">
      <span>© 2026 群友 QunyouPet · wurenrumian</span>
      <span>纯静态 · 无追踪 · 无外部 CDN</span>
    </div>
  </div>
</footer>

<style>
  .site-footer {
    padding: 54px 0 28px;
    background: var(--bg-soft);
    border-top: 1px solid var(--border);
  }

  .footer-grid {
    display: grid;
    grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.28fr);
    gap: clamp(28px, 5vw, 56px);
  }

  .brand-row {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
  }

  .brand-mark {
    display: block;
    width: 32px;
    height: 32px;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--border);
  }

  .brand-row strong {
    font-size: 1.04rem;
    font-weight: 800;
    color: var(--heading);
    margin-right: 6px;
  }

  .brand-en {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.03em;
  }

  .footer-tagline {
    margin-top: 12px;
    color: var(--muted);
    font-size: 0.88rem;
  }

  .footer-links {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
    margin-top: 16px;
  }

  .footer-links a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 0.84rem;
    font-weight: 600;
    text-decoration: none;
  }

  .footer-links a:hover {
    color: var(--heading);
    text-decoration: underline;
  }

  .license-block {
    padding: 20px 22px;
  }

  .license-block h2 {
    font-size: 0.94rem;
    font-weight: 800;
    margin-bottom: 12px;
  }

  .license-list {
    display: grid;
    gap: 8px;
    margin: 0;
  }

  .license-list > div {
    display: grid;
    grid-template-columns: 78px minmax(0, 1fr);
    gap: 10px;
    font-size: 0.84rem;
    line-height: 1.72;
  }

  .license-list dt {
    color: var(--muted);
    font-weight: 700;
  }

  .license-list dd {
    margin: 0;
    color: var(--text);
  }

  .license-list strong {
    color: var(--heading);
    font-weight: 700;
  }

  .license-list a {
    color: var(--terracotta);
    font-weight: 700;
  }

  .footer-bottom {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 20px;
    margin-top: 30px;
    padding-top: 18px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.78rem;
  }

  @media (max-width: 760px) {
    .footer-grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }

    .license-block {
      padding: 18px;
    }

    .license-list > div {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }
  }
</style>
