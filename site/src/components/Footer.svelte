<script lang="ts">
  import Icon from './Icon.svelte';
  import { ASSETS_LICENSE_URL, LICENSE_URL, README_URL, RELEASES_URL, REPO_URL } from '../lib/content';
</script>

<footer class="site-footer">
  <div class="container">
    <div class="footer-top">
      <div class="footer-brand">
        <strong>群友</strong>
        <span class="brand-en">QunyouPet</span>
      </div>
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
          <a href={README_URL} target="_blank" rel="noopener noreferrer">README</a>
        </li>
      </ul>
    </div>

    <p class="footer-license">
      源码与文档采用
      <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer">PolyForm Noncommercial 1.0.0</a>，仅限非商业使用。
      内置音乐、动图与歌词版权归原作者所有，仅限个人非商业演示，详见
      <a href={ASSETS_LICENSE_URL} target="_blank" rel="noopener noreferrer">ASSETS-LICENSE.md</a>。
      基础猪图形来自 Google Noto Emoji（Apache-2.0），🔥 🕯️ 🖐️ 😭 来自 Microsoft Fluent Emoji（MIT）。
    </p>

    <div class="footer-bottom">
      <span>© 2026 群友 QunyouPet · wurenrumian</span>
      <span>纯静态 · 无追踪 · 无外部 CDN</span>
    </div>
  </div>
</footer>

<style>
  .site-footer {
    padding: 48px 0 36px;
    border-top: 1px solid var(--border);
    background: var(--bg-soft);
  }

  .footer-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .footer-brand {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  .footer-brand strong {
    color: var(--heading);
    font-size: 1.05rem;
  }

  .brand-en {
    color: var(--muted);
    font-size: 0.82rem;
    letter-spacing: 0.04em;
  }

  .footer-links {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
  }

  .footer-links a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 0.88rem;
    text-decoration: none;
  }

  .footer-links a:hover {
    color: var(--terracotta);
  }

  .footer-license {
    margin-top: 20px;
    max-width: 78ch;
    color: var(--muted);
    font-size: 0.82rem;
    line-height: 1.8;
  }

  .footer-license a {
    color: var(--text);
  }

  .footer-bottom {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    margin-top: 22px;
    padding-top: 18px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.78rem;
  }
</style>
