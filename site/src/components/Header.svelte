<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';

  const faviconUrl = `${import.meta.env.BASE_URL}favicon.png`;
  let activeSection = $state<string>('');

  const navItems = [
    { id: 'features', href: '#features', label: '特色' },
    { id: 'longpress', href: '#longpress', label: '长按玩法' },
    { id: 'accessories', href: '#accessories', label: '饰品' },
    { id: 'music', href: '#music', label: '音乐' },
    { id: 'download', href: '#download', label: '下载' }
  ];

  onMount(() => {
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
      observer?.disconnect();
    };
  });
</script>

<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="#top" aria-label="群友 QunyouPet 首页" onclick={() => (activeSection = '')}>
      <span class="brand-mark" aria-hidden="true">
        <img src={faviconUrl} width="32" height="32" alt="" />
      </span>
      <strong>群友</strong>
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

    <a class="btn btn-primary header-cta" href="#download">
      <Icon name="download" size={15} />
      <span>下载</span>
    </a>
  </div>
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
    flex-wrap: wrap;
    gap: 10px 20px;
    padding: 10px 0;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    flex: none;
  }

  .brand strong {
    font-size: 1.04rem;
    font-weight: 800;
    color: var(--heading);
    white-space: nowrap;
  }

  .brand-mark {
    display: block;
    width: 32px;
    height: 32px;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--border);
  }

  .main-nav {
    display: flex;
    align-items: center;
    gap: 2px;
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

  .header-cta {
    margin-left: auto;
    min-height: 36px;
    padding: 6px 15px;
    font-size: 0.88rem;
  }

  @media (max-width: 860px) {
    .main-nav {
      order: 3;
      flex-basis: 100%;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .main-nav::-webkit-scrollbar {
      display: none;
    }
  }
</style>
