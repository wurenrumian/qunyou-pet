<script lang="ts">
  import Icon from './Icon.svelte';
  import { FEATURES } from '../lib/content';
</script>

<section class="section" id="features">
  <div class="container">
    <div class="section-head">
      <h2 class="section-title">里面有什么</h2>
      <p class="section-lead">一只常驻桌面的小猪，以及围绕它的一整套玩法。</p>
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
          <p class="feature-desc">{feature.desc}</p>
          {#if feature.chips}
            <ul class="feature-chips" aria-label={`${feature.title}列表`}>
              {#each feature.chips as chip (chip)}
                <li>{chip}</li>
              {/each}
            </ul>
          {/if}
        </article>
      {/each}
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
    padding: 22px 22px 24px;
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
    font-size: 1.08rem;
    font-weight: 800;
  }

  .feature-desc {
    color: var(--muted);
    font-size: 0.94rem;
    line-height: 1.75;
  }

  .feature-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 2px;
  }

  .feature-chips li {
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text);
    font-size: 0.76rem;
    line-height: 1.5;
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
  }
</style>
