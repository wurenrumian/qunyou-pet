<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { REPO_URL } from '../lib/content';

  let theme = $state<'light' | 'dark'>('light');

  const navItems = [
    { href: '#features', label: '特色' },
    { href: '#longpress', label: '长按玩法' },
    { href: '#accessories', label: '饰品' },
    { href: '#music', label: '音乐' },
    { href: '#download', label: '下载' }
  ];

  function resolvedInitial(): 'light' | 'dark' {
    try {
      const saved = localStorage.getItem('qunyou-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  $effect(() => {
    document.documentElement.dataset.theme = theme;
  });

  onMount(() => {
    theme = resolvedInitial();

    // 仅在用户未手动选择时跟随系统主题
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      try {
        if (localStorage.getItem('qunyou-theme')) return;
      } catch {
        // ignore
      }
      theme = media.matches ? 'dark' : 'light';
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  });

  function toggleTheme(): void {
    theme = theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('qunyou-theme', theme);
    } catch {
      // ignore
    }
  }
</script>

<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="#top" aria-label="群友 QunyouPet 首页">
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
      <span class="brand-text">
        <strong>群友</strong>
        <span class="brand-sub">QunyouPet</span>
      </span>
    </a>

    <nav class="main-nav" aria-label="主导航">
      {#each navItems as item (item.href)}
        <a href={item.href}>{item.label}</a>
      {/each}
    </nav>

    <div class="header-actions">
      <button
        class="icon-btn"
        type="button"
        onclick={toggleTheme}
        aria-label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
        title={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
      </button>
      <a
        class="icon-btn"
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="GitHub 仓库"
        title="GitHub 仓库"
      >
        <Icon name="github" size={18} />
      </a>
      <a class="btn btn-primary header-cta" href="#download">
        <Icon name="download" size={16} />
        <span>下载</span>
      </a>
    </div>
  </div>
</header>

<style>
  .site-header {
    position: sticky;
    top: 0;
    z-index: 50;
    background: var(--header-bg);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--border);
  }

  .header-inner {
    display: flex;
    align-items: center;
    gap: 24px;
    min-height: 66px;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    flex: none;
  }

  .brand-mark {
    display: block;
    width: 34px;
    height: 34px;
    border-radius: 11px;
    overflow: hidden;
    box-shadow: 0 4px 10px -6px rgba(74, 52, 24, 0.45);
  }

  .brand-text {
    display: flex;
    align-items: baseline;
    gap: 7px;
    white-space: nowrap;
  }

  .brand-text strong {
    font-size: 1.06rem;
    font-weight: 800;
    color: var(--heading);
    letter-spacing: 0.01em;
  }

  .brand-sub {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.04em;
  }

  .main-nav {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: 12px;
  }

  .main-nav a {
    padding: 7px 12px;
    border-radius: 999px;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--muted);
    text-decoration: none;
    transition: color 0.18s ease, background-color 0.18s ease;
    white-space: nowrap;
  }

  .main-nav a:hover {
    color: var(--heading);
    background: var(--surface-2);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    cursor: pointer;
    text-decoration: none;
    transition: color 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
  }

  .icon-btn:hover {
    color: var(--heading);
    border-color: var(--border-strong);
    transform: translateY(-1px);
  }

  .header-cta {
    min-height: 38px;
    padding: 7px 16px;
    font-size: 0.9rem;
  }

  @media (max-width: 900px) {
    .main-nav {
      display: none;
    }
  }

  @media (max-width: 480px) {
    .header-inner {
      gap: 10px;
      min-height: 60px;
    }

    .brand-sub {
      display: none;
    }

    .header-actions {
      gap: 6px;
    }

    .icon-btn {
      width: 36px;
      height: 36px;
    }

    .header-cta {
      padding: 7px 13px;
    }
  }
</style>
