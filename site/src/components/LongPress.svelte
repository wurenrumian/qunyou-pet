<script lang="ts">
  import { LONG_PRESS_MODES } from '../lib/content';
</script>

<section class="section" id="longpress">
  <div class="container">
    <div class="section-head">
      <h2 class="section-title">长按玩法</h2>
      <p class="section-lead">按住小猪约 0.26 秒开始蓄力，移动鼠标瞄准，松手触发。</p>
    </div>

    <ul class="lp-grid">
      {#each LONG_PRESS_MODES as mode, index (mode.id)}
        <li class="lp-card panel">
          <span class="lp-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <div class="lp-text">
            <h3>{mode.name}</h3>
            <p>{mode.tagline}</p>
          </div>
        </li>
      {/each}
    </ul>
  </div>
</section>

<style>
  .lp-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }

  .lp-card {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 16px 18px;
  }

  .lp-index {
    color: var(--terracotta);
    font-family: var(--font-mono);
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    flex: none;
  }

  .lp-text {
    min-width: 0;
  }

  .lp-card h3 {
    font-size: 1rem;
    font-weight: 800;
  }

  .lp-card p {
    margin-top: 3px;
    color: var(--muted);
    font-size: 0.86rem;
    line-height: 1.6;
  }

  @media (max-width: 960px) {
    .lp-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .lp-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
