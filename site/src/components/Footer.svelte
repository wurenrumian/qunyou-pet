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
            <svg viewBox="0 0 64 64" width="34" height="34">
              <rect width="64" height="64" rx="18" fill="var(--rose-soft)" />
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
        <p class="footer-tagline">一只住在桌面上的小猪。轻量、可爱、可交互。</p>
        <ul class="footer-links">
          <li>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
              <Icon name="github" size={15} />
              GitHub 仓库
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
              文档（README）
            </a>
          </li>
        </ul>
      </div>

      <section class="license-block" aria-labelledby="license-title">
        <h2 id="license-title">许可与素材声明</h2>
        <ul>
          <li>
            <strong>源码与文档：</strong>采用
            <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer">PolyForm Noncommercial License 1.0.0</a>，仅允许个人学习、业余爱好、研究与非商业组织使用，<strong>不授予商业使用许可</strong>；再分发须附带许可证全文。
          </li>
          <li>
            <strong>第三方表情包、动图与内置音乐：</strong>版权归各自原作者 / 权利人所有，仅用于个人非商业演示，<strong>不授予任何商业使用许可</strong>，详见
            <a href={ASSETS_LICENSE_URL} target="_blank" rel="noopener noreferrer">ASSETS-LICENSE.md</a>。
          </li>
          <li>
            <strong>Noto Emoji：</strong>基础侧身猪图形来自 Google Noto Emoji（Copyright 2013 Google, Inc.），该部分保留
            <strong>Apache License 2.0</strong> 授权；小猪叫声为本项目从零合成的原创音效。
          </li>
          <li>
            <strong>Fluent Emoji 3D：</strong>喷火与金太阳使用的 🔥 🕯️ 🖐️ 😭 素材来自 Microsoft Fluent Emoji（Copyright Microsoft Corporation），按
            <strong>MIT License</strong> 授权。
          </li>
        </ul>
      </section>
    </div>

    <div class="footer-bottom">
      <span>© 2026 群友 QunyouPet · wurenrumian</span>
      <span>静态展示站点 · 无追踪脚本 · 无外部 CDN</span>
    </div>
  </div>
</footer>

<style>
  .site-footer {
    padding: 58px 0 28px;
    background: var(--bg-soft);
    border-top: 1px solid var(--border);
  }

  .footer-grid {
    display: grid;
    grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.28fr);
    gap: clamp(28px, 5vw, 64px);
  }

  .brand-row {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
  }

  .brand-mark {
    display: block;
    width: 34px;
    height: 34px;
    border-radius: 11px;
    overflow: hidden;
  }

  .brand-row strong {
    font-size: 1.05rem;
    font-weight: 800;
    color: var(--heading);
    margin-right: 6px;
  }

  .brand-en {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.04em;
  }

  .footer-tagline {
    margin-top: 14px;
    color: var(--muted);
    font-size: 0.88rem;
    line-height: 1.75;
    max-width: 24em;
  }

  .footer-links {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
    margin-top: 18px;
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
    padding: 22px 24px;
    border-radius: var(--radius-md);
    border: 1px solid var(--border);
    background: var(--surface);
  }

  .license-block h2 {
    font-size: 0.98rem;
    font-weight: 800;
    margin-bottom: 12px;
  }

  .license-block ul {
    display: grid;
    gap: 9px;
  }

  .license-block li {
    position: relative;
    padding-left: 15px;
    color: var(--text);
    font-size: 0.84rem;
    line-height: 1.82;
  }

  .license-block li::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0.7em;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--rose);
    opacity: 0.85;
  }

  .license-block strong {
    color: var(--heading);
    font-weight: 700;
  }

  .license-block a {
    color: var(--terracotta);
    font-weight: 700;
  }

  .footer-bottom {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 20px;
    margin-top: 34px;
    padding-top: 20px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.78rem;
  }

  @media (max-width: 760px) {
    .footer-grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 26px;
    }

    .license-block {
      padding: 18px 18px;
    }
  }
</style>
