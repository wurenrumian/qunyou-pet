<script lang="ts">
  import Icon from './Icon.svelte';
  import AsciiArt from './AsciiArt.svelte';
  import { LONG_PRESS_MODES, type IconName } from '../lib/content';

  let selectedId = $state(LONG_PRESS_MODES[0].id);

  const selected = $derived(
    LONG_PRESS_MODES.find((mode) => mode.id === selectedId) ?? LONG_PRESS_MODES[0]
  );

  const modeIcons: Record<string, IconName> = {
    burst: 'sparkle',
    sonic: 'bolt',
    laser: 'sparkle',
    ram: 'bolt',
    blessing: 'sparkle',
    herd: 'pig',
    walk: 'cursor',
    fire: 'flame',
    firebreath: 'flame',
    squeal: 'wave',
    railgun: 'bolt',
    firework: 'sparkle',
    sandevistan: 'bolt',
    purple: 'sparkle',
    meepo: 'pig',
    net: 'sparkle',
    random: 'shuffle'
  };

  function onListKeydown(event: KeyboardEvent): void {
    const current = LONG_PRESS_MODES.findIndex((m) => m.id === selectedId);
    let next = current;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      next = (current + 1) % LONG_PRESS_MODES.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      next = (current - 1 + LONG_PRESS_MODES.length) % LONG_PRESS_MODES.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = LONG_PRESS_MODES.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    selectedId = LONG_PRESS_MODES[next].id;
    const btn = document.getElementById(`lp-tab-${selectedId}`);
    btn?.focus();
  }
</script>

<section class="section lp-section" id="longpress">
  <div class="container">
    <div class="section-head">
      <h2 class="section-title">长按玩法</h2>
      <p class="section-lead">
        按住 0.26 秒开始蓄力，移动鼠标瞄准，松手触发，一共 {LONG_PRESS_MODES.length} 种。
      </p>
    </div>

    <div class="lp-layout">
      <div
        class="lp-list"
        role="tablist"
        aria-label="选择长按玩法"
        aria-orientation="vertical"
        tabindex="-1"
        onkeydown={onListKeydown}
      >
        {#each LONG_PRESS_MODES as mode (mode.id)}
          <button
            id={`lp-tab-${mode.id}`}
            type="button"
            role="tab"
            aria-selected={selectedId === mode.id}
            tabindex={selectedId === mode.id ? 0 : -1}
            class={['lp-item', { active: selectedId === mode.id }]}
            onclick={() => (selectedId = mode.id)}
          >
            <span class="lp-icon" aria-hidden="true">
              <Icon name={modeIcons[mode.id] ?? 'sparkle'} size={15} />
            </span>
            <span class="lp-name">{mode.name}</span>
            {#if mode.isNew}
              <span class="new-badge">新</span>
            {/if}
          </button>
        {/each}
      </div>

      <div class="lp-detail panel" role="tabpanel" aria-labelledby={`lp-tab-${selected.id}`} aria-live="polite">
        {#key selectedId}
          <div class="detail-body">
            <div class="detail-head">
              <span class="detail-icon" aria-hidden="true">
                <Icon name={modeIcons[selected.id] ?? 'sparkle'} size={24} />
              </span>
              <div class="detail-titles">
                <div class="detail-title-row">
                  <h3>{selected.name}</h3>
                  {#if selected.isNew}
                    <span class="new-badge">新玩法</span>
                  {/if}
                </div>
                <p class="detail-tagline">{selected.tagline}</p>
              </div>
            </div>

            <AsciiArt
              art={selected.ascii}
              mask={selected.asciiMask}
              label={selected.asciiTag}
              class="ascii-stage"
            />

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
    grid-template-columns: minmax(210px, 250px) minmax(0, 1fr);
    gap: 20px;
    align-items: stretch;
  }

  .lp-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    align-content: start;
  }

  .lp-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 9px 12px;
    border-radius: 12px;
    border: 1px solid transparent;
    background: transparent;
    text-align: left;
    cursor: pointer;
    font-weight: 700;
    font-size: 0.92rem;
    color: var(--muted);
    transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
  }

  .lp-item:hover {
    background: color-mix(in srgb, var(--surface) 72%, transparent);
    color: var(--heading);
  }

  .lp-item.active {
    background: var(--surface);
    border-color: var(--border-strong);
    color: var(--heading);
  }

  .lp-icon {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 8px;
    background: var(--surface-2);
    color: var(--muted);
    flex: none;
    transition: background-color 0.16s ease, color 0.16s ease;
  }

  .lp-item.active .lp-icon {
    background: var(--terracotta-soft);
    color: var(--terracotta);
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
    letter-spacing: 0.03em;
    line-height: 1.55;
  }

  .lp-detail {
    padding: 26px 28px;
    display: flex;
    align-items: center;
  }

  .detail-body {
    width: 100%;
    animation: detail-in 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  @keyframes detail-in {
    from {
      opacity: 0.4;
      transform: translateY(4px);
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
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: var(--terracotta-soft);
    color: var(--terracotta);
    flex: none;
  }

  .detail-titles {
    min-width: 0;
  }

  .detail-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .detail-head h3 {
    font-size: clamp(1.3rem, 2.2vw, 1.65rem);
    font-weight: 800;
  }

  .detail-tagline {
    margin-top: 3px;
    font-size: 0.94rem;
    font-weight: 600;
    color: var(--muted);
  }

  :global(.ascii-stage) {
    margin: 20px 0 0;
    padding: 28px 20px 24px;
    border-radius: 14px;
    min-height: 236px;
  }

  :global(.ascii-stage .ascii-pre) {
    font-size: clamp(0.74rem, 1.08vw, 0.88rem);
    line-height: 1.34;
  }

  .detail-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
  }

  .detail-meta li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--text);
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
      padding: 8px 10px;
      border-color: var(--border);
      background: color-mix(in srgb, var(--surface) 55%, transparent);
    }
  }

  @media (max-width: 600px) {
    .lp-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .lp-detail {
      padding: 20px 16px;
    }

    :global(.ascii-stage) {
      padding: 22px 10px 16px;
      min-height: 164px;
    }

    :global(.ascii-stage .ascii-pre) {
      font-size: 0.66rem;
    }
  }
</style>
