<script lang="ts">
  import Icon from './Icon.svelte';
  import { FEATURES } from '../lib/content';
  import { reveal } from '../lib/reveal';

  const tiers = [
    '小猪仔',
    '小猪历',
    '实习猪',
    '打工猪',
    '老猪历',
    '退休猪',
    '猪管家',
    '圈主',
    '猪神'
  ];
</script>

<section class="section" id="features">
  <div class="container">
    <div class="section-head reveal" {@attach reveal()}>
      <span class="eyebrow"><span class="dot"></span>亮点</span>
      <h2 class="section-title">小小一只，浑身是戏</h2>
    </div>

    <div class="feature-grid">
      {#each FEATURES as feature, index (feature.title)}
        <article
          class="feature-card card reveal"
          {@attach reveal({ delay: (index % 3) * 70 })}
          style={`--tone: var(--${feature.tone}); --tone-soft: var(--${feature.tone}-soft);`}
        >
          <div class="feature-head">
            <span class="feature-icon" aria-hidden="true">
              <Icon name={feature.icon} size={20} />
            </span>
            <h3>{feature.title}</h3>
          </div>
          <pre class="feature-ascii" aria-hidden="true">{feature.ascii}</pre>
          <p class="feature-meta">{feature.meta}</p>
        </article>
      {/each}
    </div>

    <div class="tier-strip card reveal" {@attach reveal()}>
      <h3>9 档称号</h3>
      <ol class="tiers" aria-label="成长称号一览">
        {#each tiers as tier, index (tier)}
          <li style={`--step: ${index};`}>{tier}</li>
        {/each}
      </ol>
    </div>
  </div>
</section>

<style>
  .feature-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
  }

  .feature-card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 22px 22px 20px;
  }

  .feature-card:global(.is-visible):hover {
    transform: translateY(-4px);
    box-shadow: var(--shadow);
    border-color: var(--border-strong);
    transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
  }

  .feature-head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .feature-icon {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 12px;
    background: var(--tone-soft);
    color: var(--tone);
    flex: none;
  }

  .feature-card h3 {
    font-size: 1.06rem;
    font-weight: 800;
  }

  .feature-ascii {
    margin: 0;
    padding: 16px 12px;
    border-radius: 14px;
    border: 1px dashed color-mix(in srgb, var(--tone) 32%, var(--border));
    background: var(--bg-soft);
    color: color-mix(in srgb, var(--tone) 75%, var(--heading));
    font-family: 'Cascadia Mono', 'Consolas', 'SFMono-Regular', 'Liberation Mono', ui-monospace, monospace;
    font-size: 0.78rem;
    line-height: 1.32;
    white-space: pre;
    overflow-x: auto;
    min-height: 132px;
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
    flex-wrap: wrap;
    align-items: center;
    gap: 14px 24px;
    margin-top: 20px;
    padding: 18px 24px;
  }

  .tier-strip h3 {
    font-size: 0.94rem;
    font-weight: 800;
    white-space: nowrap;
  }

  .tiers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tiers li {
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 0.8rem;
    font-weight: 700;
    color: color-mix(in srgb, var(--terracotta) 70%, var(--heading));
    background: color-mix(in srgb, var(--terracotta-soft) calc(38% + var(--step) * 6%), transparent);
    border: 1px solid color-mix(in srgb, var(--terracotta) 22%, transparent);
    white-space: nowrap;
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
      padding: 22px 20px;
    }

    .tier-strip {
      padding: 20px;
    }
  }
</style>
