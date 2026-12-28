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
      <span class="eyebrow"><span class="dot"></span>功能亮点</span>
      <h2 class="section-title">小小一只，浑身是戏</h2>
      <p class="section-lead">
        从安静的桌面陪伴到一整套长按玩法、饰品和内置曲库，群友把能想到的可爱都塞进了 188 像素的小猪身体里。
      </p>
    </div>

    <div class="feature-grid">
      {#each FEATURES as feature, index (feature.title)}
        <article
          class="feature-card card reveal"
          {@attach reveal({ delay: (index % 3) * 70 })}
          style={`--tone: var(--${feature.tone}); --tone-soft: var(--${feature.tone}-soft);`}
        >
          <span class="feature-icon" aria-hidden="true">
            <Icon name={feature.icon} size={22} />
          </span>
          <h3>{feature.title}</h3>
          <p class="feature-summary">{feature.summary}</p>
          <ul class="feature-points">
            {#each feature.points as point (point)}
              <li>
                <span class="point-mark" aria-hidden="true"></span>
                {point}
              </li>
            {/each}
          </ul>
        </article>
      {/each}
    </div>

    <div class="tier-strip card reveal" {@attach reveal()}>
      <div class="tier-copy">
        <h3>9 档成长称号</h3>
        <p>点击、动作、投喂、长按都能攒成长值；待机时把鼠标停在猪身上，就能看到等级与进度铭牌。</p>
      </div>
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
    padding: 26px 24px 24px;
  }

  .feature-card:global(.is-visible):hover {
    transform: translateY(-4px);
    box-shadow: var(--shadow);
    border-color: var(--border-strong);
    transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
  }

  .feature-icon {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border-radius: 15px;
    background: var(--tone-soft);
    color: var(--tone);
    margin-bottom: 18px;
  }

  .feature-card h3 {
    font-size: 1.12rem;
    font-weight: 800;
  }

  .feature-summary {
    margin-top: 8px;
    color: var(--muted);
    font-size: 0.92rem;
    line-height: 1.7;
  }

  .feature-points {
    display: grid;
    gap: 8px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px dashed var(--border);
  }

  .feature-points li {
    position: relative;
    padding-left: 16px;
    font-size: 0.86rem;
    line-height: 1.65;
    color: var(--text);
  }

  .point-mark {
    position: absolute;
    left: 0;
    top: 0.62em;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--tone);
    opacity: 0.85;
  }

  .tier-strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 20px 32px;
    margin-top: 20px;
    padding: 22px 26px;
  }

  .tier-copy {
    flex: 1 1 280px;
    min-width: 0;
  }

  .tier-copy h3 {
    font-size: 1rem;
    font-weight: 800;
  }

  .tier-copy p {
    margin-top: 4px;
    color: var(--muted);
    font-size: 0.86rem;
    line-height: 1.7;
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
