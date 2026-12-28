<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import { REPO_URL } from '../lib/content';

  let theme = $state<'light' | 'dark'>('light');
  let activeSection = $state<string>('');

  const navItems = [
    { id: 'features', href: '#features', label: '特色' },
    { id: 'longpress', href: '#longpress', label: '长按玩法' },
    { id: 'accessories', href: '#accessories', label: '饰品' },
    { id: 'music', href: '#music', label: '音乐' },
    { id: 'download', href: '#download', label: '下载' }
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

    const sections = navItems
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);

    const observer =
      typeof IntersectionObserver !== 'undefined' && sections.length > 0
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries
                .filter((entry) => entry.isIntersecting)
                .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
              if (visible[0]) {
                activeSection = visible[0].target.id;
              }
            },
            { rootMargin: '-22% 0px -58% 0px', threshold: [0.05, 0.25, 0.5] }
          )
        : null;

    for (const section of sections) observer?.observe(section);

    return () => {
      media.removeEventListener('change', onChange);
      observer?.disconnect();
    };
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
    <a class="brand" href="#top" aria-label="群友 QunyouPet 首页" onclick={() => (activeSection = '')}>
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
      <span class="brand-text">
        <strong>群友</strong>
        <span class="brand-sub">QunyouPet</span>
      </span>
    </a>

    <nav class="main-nav" aria-label="主导航">
      {#each navItems as item (item.id)}
        <a
          href={item.href}
          class={{ active: activeSection === item.id }}
          aria-current={activeSection === item.id ? 'location' : undefined}
        >
          {item.label}
        </a>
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
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
      </button>
      <a
        class="icon-btn"
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="GitHub 仓库"
        title="GitHub 仓库"
      >
        <Icon name="github" size={17} />
      </a>
      <a class="btn btn-primary header-cta" href="#download">
        <Icon name="download" size={15} />
        <span>下载</span>
      </a>
    </div>
  </div>

  <nav class="mobile-nav" aria-label="快速跳转">
    <div class="container mobile-nav-inner">
      {#each navItems as item (item.id)}
        <a
          href={item.href}
          class={{ active: activeSection === item.id }}
          aria-current={activeSection === item.id ? 'location' : undefined}
        >
          {item.label}
        </a>
      {/each}
    </div>
  </nav>
</header>

<style>
  .site-header {
    position: sticky;
    top: 0;
    z-index: 50;
    background: var(--header-bg);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
  }

  .header-inner {
    display: flex;
    align-items: center;
    gap: 20px;
    min-height: 62px;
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
    width: 32px;
    height: 32px;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--border);
  }

  .brand-text {
    display: flex;
    align-items: baseline;
    gap: 7px;
    white-space: nowrap;
  }

  .brand-text strong {
    font-size: 1.04rem;
    font-weight: 800;
    color: var(--heading);
  }

  .brand-sub {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.03em;
  }

  .main-nav {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: 8px;
  }

  .main-nav a {
    padding: 6px 12px;
    border-radius: 999px;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--muted);
    text-decoration: none;
    transition: color 0.16s ease, background-color 0.16s ease;
    white-space: nowrap;
  }

  .main-nav a:hover {
    color: var(--heading);
    background: var(--surface-2);
  }

  .main-nav a.active {
    color: var(--heading);
    background: var(--sage-soft);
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
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    cursor: pointer;
    text-decoration: none;
    transition: color 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
  }

  .icon-btn:hover {
    color: var(--heading);
    border-color: var(--border-strong);
    background: var(--surface-2);
  }

  .header-cta {
    min-height: 36px;
    padding: 6px 15px;
    font-size: 0.88rem;
  }

  .mobile-nav {
    display: none;
    border-top: 1px solid var(--border);
  }

  .mobile-nav-inner {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .mobile-nav-inner::-webkit-scrollbar {
    display: none;
  }

  .mobile-nav a {
    flex: none;
    padding: 4px 11px;
    border-radius: 999px;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--muted);
    text-decoration: none;
    white-space: nowrap;
  }

  .mobile-nav a.active {
    color: var(--heading);
    background: var(--sage-soft);
  }

  @media (max-width: 860px) {
    .main-nav {
      display: none;
    }

    .mobile-nav {
      display: block;
    }
  }

  @media (max-width: 480px) {
    .header-inner {
      gap: 10px;
      min-height: 56px;
    }

    .brand-sub {
      display: none;
    }

    .header-actions {
      gap: 6px;
    }

    .header-cta {
      padding: 6px 13px;
    }
  }
</style>
