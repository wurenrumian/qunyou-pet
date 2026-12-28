<script lang="ts">
  import Icon from './Icon.svelte';
  import { FEATURES, TITLE_TIERS, tierRangeLabel } from '../lib/content';

  let activeTierIndex = $state(1);
</script>

<section class="section" id="features">
  <div class="container">
    <div class="section-head">
      <h2 class="section-title">里面有什么</h2>
    </div>

    <div class="feature-grid">
      {#each FEATURES as feature (feature.title)}
        <article
          class="feature-card panel"
          style={`--tone: var(--${feature.tone}); --tone-soft: var(--${feature.tone}-soft);`}
        >
          <div class="feature-head">
            <span class="feature-icon" aria-hidden="true">
              <Icon name={feature.icon} size={18} />
            </span>
            <h3>{feature.title}</h3>
          </div>
          <pre class="feature-ascii" aria-hidden="true">{feature.ascii}</pre>
          <p class="feature-meta">{feature.meta}</p>
        </article>
      {/each}
    </div>

    <div class="tier-strip panel">
      <div class="tier-head">
        <h3>9 档成长称号</h3>
        <span class="tier-preview" aria-live="polite">
          {tierRangeLabel(TITLE_TIERS[activeTierIndex])} · {TITLE_TIERS[activeTierIndex].title}
        </span>
      </div>
      <ol class="tiers" aria-label="成长称号一览">
        {#each TITLE_TIERS as tier, index (tier.title)}
          <li>
            <button
              type="button"
              class={['tier-pill', { active: activeTierIndex === index }]}
              aria-pressed={activeTierIndex === index}
              onclick={() => (activeTierIndex = index)}
              onmouseenter={() => (activeTierIndex = index)}
            >
              <span class="tier-lv">{tierRangeLabel(tier)}</span>
              <span>{tier.title}</span>
            </button>
          </li>
        {/each}
      </ol>
    </div>
  </div>
</section>

<style>
  .feature-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
  }

  .feature-card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 20px;
    transition: border-color 0.18s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 0.2s ease;
  }

  .feature-card:hover {
    transform: translateY(-2px);
    border-color: var(--border-strong);
    box-shadow: var(--shadow-lift);
  }

  .feature-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .feature-icon {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: var(--tone-soft);
    color: var(--tone);
    flex: none;
  }

  .feature-card h3 {
    font-size: 1.04rem;
    font-weight: 800;
  }

  .feature-ascii {
    margin: 0;
    padding: 15px 12px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    color: color-mix(in srgb, var(--tone) 32%, var(--heading));
    font-family: var(--font-mono);
    font-size: 0.78rem;
    line-height: 1.34;
    white-space: pre;
    overflow-x: auto;
    min-height: 126px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-variant-ligatures: none;
  }

  .feature-meta {
    color: var(--muted);
    font-size: 0.84rem;
    font-weight: 600;
    line-height: 1.5;
  }

  .tier-strip {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 18px;
    padding: 18px 20px;
  }

  .tier-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }

  .tier-head h3 {
    font-size: 0.94rem;
    font-weight: 800;
  }

  .tier-preview {
    font-family: var(--font-mono);
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--terracotta);
    font-variant-numeric: tabular-nums;
  }

  .tiers {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .tier-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    color: var(--text);
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
  }

  .tier-pill:hover {
    border-color: var(--border-strong);
    color: var(--heading);
  }

  .tier-pill.active {
    background: var(--terracotta-soft);
    border-color: color-mix(in srgb, var(--terracotta) 42%, transparent);
    color: var(--heading);
  }

  .tier-lv {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .tier-pill.active .tier-lv {
    color: var(--terracotta);
  }

  @media (max-width: 960px) {
    .feature-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .feature-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .feature-card {
      padding: 18px;
    }

    .tier-strip {
      padding: 16px 18px;
    }
  }
</style>
