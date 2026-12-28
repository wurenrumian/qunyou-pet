<script lang="ts">
  import Icon from './Icon.svelte';
  import { LONG_PRESS_MODES, type IconName } from '../lib/content';
  import { reveal } from '../lib/reveal';

  let selectedId = $state(LONG_PRESS_MODES[0].id);

  const selected = $derived(
    LONG_PRESS_MODES.find((mode) => mode.id === selectedId) ?? LONG_PRESS_MODES[0]
  );
  const selectedIndex = $derived(LONG_PRESS_MODES.findIndex((mode) => mode.id === selected.id));

  const modeIcons: Record<string, IconName> = {
    burst: 'sparkle',
    sonic: 'bolt',
    laser: 'sparkle',
    ram: 'bolt',
    blessing: 'sparkle',
    herd: 'pig',
    walk: 'cursor',
    fire: 'flame',
    squeak: 'music'
  };
</script>

<section class="section lp-section" id="longpress">
  <div class="container">
    <div class="section-head reveal" {@attach reveal()}>
      <span class="eyebrow"><span class="dot"></span>长按玩法</span>
      <h2 class="section-title">按住，瞄准，松手</h2>
      <p class="section-lead">按住 0.26s 蓄力，移动瞄准，松手释放。参数均可在设置里调。</p>
    </div>

    <div class="lp-layout reveal" {@attach reveal()}>
      <div class="lp-list" role="group" aria-label="选择长按玩法">
        {#each LONG_PRESS_MODES as mode, index (mode.id)}
          <button
            type="button"
            class={['lp-item', { active: selectedId === mode.id }]}
            aria-pressed={selectedId === mode.id}
            onclick={() => (selectedId = mode.id)}
          >
            <span class="lp-num" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <span class="lp-name">{mode.name}</span>
            {#if mode.isNew}
              <span class="new-badge">新</span>
            {/if}
          </button>
        {/each}
      </div>

      <div class="lp-detail card" aria-live="polite">
        {#key selectedId}
          <div class="detail-body">
            <div class="detail-head">
              <span class="detail-icon" aria-hidden="true">
                <Icon name={modeIcons[selected.id] ?? 'sparkle'} size={26} />
              </span>
              <div>
                <p class="detail-index">
                  玩法 {String(selectedIndex + 1).padStart(2, '0')} / {String(LONG_PRESS_MODES.length).padStart(2, '0')}
                  {#if selected.isNew}
                    <span class="new-badge">新玩法</span>
                  {/if}
                </p>
                <h3>{selected.name}</h3>
              </div>
            </div>
            <pre class="ascii-stage" aria-hidden="true">{selected.ascii}</pre>
            <p class="detail-tagline">{selected.tagline}</p>
            <ul class="detail-meta">
              {#each selected.meta as item (item)}
                <li>
                  <Icon name="check" size={14} />
                  {item}
                </li>
              {/each}
            </ul>
          </div>
        {/key}
      </div>
    </div>
  </div>
</section>

<style>
  .lp-section {
    background: var(--bg-soft);
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
  }

  .lp-layout {
    display: grid;
    grid-template-columns: minmax(220px, 280px) minmax(0, 1fr);
    gap: 22px;
    align-items: stretch;
  }

  .lp-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 7px;
    align-content: start;
  }

  .lp-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 13px;
    border-radius: 14px;
    border: 1px solid transparent;
    background: transparent;
    text-align: left;
    cursor: pointer;
    font-weight: 700;
    font-size: 0.93rem;
    color: var(--muted);
    transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;
  }

  .lp-item:hover {
    background: color-mix(in srgb, var(--surface) 65%, transparent);
    color: var(--heading);
  }

  .lp-item.active {
    background: var(--surface);
    border-color: var(--border-strong);
    color: var(--heading);
    box-shadow: var(--shadow-soft);
  }

  .lp-num {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--muted);
    opacity: 0.75;
  }

  .lp-item.active .lp-num {
    color: var(--terracotta);
    opacity: 1;
  }

  .lp-name {
    flex: 1;
    min-width: 0;
  }

  .new-badge {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--terracotta);
    color: var(--on-accent);
    font-size: 0.68rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    line-height: 1.6;
  }

  .lp-detail {
    position: relative;
    overflow: hidden;
    padding: 28px 30px;
    min-height: 318px;
    display: flex;
    align-items: center;
  }

  .detail-body {
    position: relative;
    z-index: 1;
    width: 100%;
    animation: detail-in 0.32s ease both;
  }

  @keyframes detail-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .detail-head {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .detail-icon {
    display: grid;
    place-items: center;
    width: 54px;
    height: 54px;
    border-radius: 18px;
    background: var(--terracotta-soft);
    color: var(--terracotta);
    flex: none;
  }

  .detail-index {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-mono);
    font-size: 0.74rem;
    color: var(--muted);
    letter-spacing: 0.03em;
  }

  .detail-head h3 {
    margin-top: 2px;
    font-size: clamp(1.35rem, 2.4vw, 1.75rem);
    font-weight: 800;
  }

  .ascii-stage {
    margin: 20px 0 0;
    padding: 24px 20px;
    border-radius: 18px;
    border: 1px dashed color-mix(in srgb, var(--terracotta) 36%, var(--border));
    background: var(--bg-soft);
    color: var(--heading);
    font-family: 'Cascadia Mono', 'Consolas', 'SFMono-Regular', 'Liberation Mono', ui-monospace, monospace;
    font-size: clamp(0.76rem, 1.2vw, 0.92rem);
    line-height: 1.34;
    white-space: pre;
    overflow-x: auto;
    min-height: 204px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-variant-ligatures: none;
  }

  .detail-tagline {
    margin-top: 16px;
    font-size: 1rem;
    font-weight: 700;
    color: var(--terracotta);
  }

  .detail-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }

  .detail-meta li {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 11px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface-2);
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--muted);
  }

  .detail-meta :global(svg) {
    color: var(--sage);
  }

  @media (max-width: 900px) {
    .lp-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .lp-list {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .lp-item {
      padding: 9px 10px;
      border-color: var(--border);
      background: color-mix(in srgb, var(--surface) 45%, transparent);
    }
  }

  @media (max-width: 640px) {
    .lp-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .lp-detail {
      padding: 22px 18px;
      min-height: 0;
    }

    .ascii-stage {
      padding: 16px 12px;
      font-size: 0.72rem;
      min-height: 120px;
    }
  }
</style>
