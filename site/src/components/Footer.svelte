<script lang="ts">
  import Icon from './Icon.svelte';
  import { ASSETS_LICENSE_URL, LICENSE_URL, README_URL, RELEASES_URL, REPO_URL } from '../lib/content';
</script>

<footer class="site-footer">
  <div class="container">
    <div class="footer-top">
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
        <strong>群友</strong>
        <span class="brand-en">QunyouPet</span>
      </a>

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
        <li>
          <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer">许可</a>
        </li>
        <li>
          <a href={ASSETS_LICENSE_URL} target="_blank" rel="noopener noreferrer">素材许可</a>
        </li>
      </ul>
    </div>

    <div class="footer-bottom">
      <span>© 2026 群友 QunyouPet · wurenrumian</span>
      <span>纯静态 · 无追踪 · 无外部 CDN</span>
    </div>
  </div>
</footer>

<style>
  .site-footer {
    padding: 40px 0 30px;
    border-top: 1px solid var(--border);
    background: var(--bg-soft);
  }

  .footer-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 14px 24px;
  }

  .brand-row {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    text-decoration: none;
  }

  .brand-mark {
    display: block;
    width: 32px;
    height: 32px;
    border-radius: 10px;
    overflow: hidden;
  }

  .brand-row strong {
    color: var(--heading);
    font-size: 1.02rem;
    font-weight: 800;
  }

  .brand-en {
    color: var(--muted);
    font-size: 0.78rem;
    letter-spacing: 0.04em;
  }

  .footer-links {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
  }

  .footer-links a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 0.86rem;
    text-decoration: none;
    transition: color 0.16s ease;
  }

  .footer-links a:hover {
    color: var(--terracotta);
  }

  .footer-bottom {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.78rem;
  }
</style>
