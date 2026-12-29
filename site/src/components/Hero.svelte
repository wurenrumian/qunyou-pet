<script lang="ts">
  import Icon from './Icon.svelte';
  import Pig from './Pig.svelte';
  import { APP_VERSION, HERO_BUBBLES, REPO_URL, RELEASES_URL, titleForLevel } from '../lib/content';

  let pokes = $state(0);
  let bubbleIndex = $state(-1);
  let poking = $state(false);
  let bubbleTimer: ReturnType<typeof setTimeout> | null = null;

  const xpPercent = $derived(((62 + pokes * 13) % 100) || 100);
  const level = $derived(5 + Math.floor((62 + pokes * 13) / 100));
  const titleName = $derived(titleForLevel(level));
  const activeBubble = $derived(bubbleIndex >= 0 ? HERO_BUBBLES[bubbleIndex] : '');

  function pokePig(): void {
    pokes += 1;
    bubbleIndex = (bubbleIndex + 1) % HERO_BUBBLES.length;
    poking = false;
    requestAnimationFrame(() => {
      poking = true;
    });
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      bubbleIndex = -1;
    }, 3200);
  }
</script>

<section class="hero" id="top">
  <div class="container hero-grid">
    <div class="hero-copy">
      <h1>
        它是一只<span class="accent">小猪</span>
      </h1>
      <p class="lead">
        会呼吸、散步、蹦迪、跟着音乐摇，把文字或图片拖给它还能直接喂。
      </p>
      <div class="hero-cta">
        <a class="btn btn-primary" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="download" size={17} />
          下载
        </a>
        <a class="btn btn-ghost" href={REPO_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="github" size={17} />
          GitHub 源码
        </a>
      </div>
      <p class="hero-meta">
        <span class="version-tag">{APP_VERSION}</span>
        <span>Windows · macOS · Linux · 本地运行</span>
      </p>
    </div>

    <div class="hero-stage">
      <div class="stage-glow" aria-hidden="true"></div>

      {#if activeBubble}
        <div class="speech-bubble" role="status" aria-live="polite">
          {activeBubble}
        </div>
      {/if}

      <button
        type="button"
        class={['pig-trigger', { poking }]}
        onclick={pokePig}
        onanimationend={() => (poking = false)}
        aria-label="戳一戳小猪试试气泡互动"
      >
        <span class="pig-art">
          <Pig accessories={['halo', 'scarf']} />
        </span>
        <span class="hoof-shadow" aria-hidden="true"></span>
      </button>

      <div class="stage-footer">
        <div class="nameplate" aria-label={`示例铭牌：Lv.${level} ${titleName}`}>
          <div class="nameplate-row">
            <span class="nameplate-title">Lv.{level} · {titleName}</span>
            {#if pokes === 0}
              <span class="poke-hint">戳一下</span>
            {:else}
              <span class="poke-count">+{pokes * 2} XP</span>
            {/if}
          </div>
          <span class="nameplate-bar" aria-hidden="true">
            <i style={`width: ${xpPercent}%`}></i>
          </span>
        </div>
      </div>
    </div>
  </div>
</section>

<style>
  .hero {
    position: relative;
    overflow: hidden;
    padding: 68px 0 80px;
  }

  .hero::before {
    content: '';
    position: absolute;
    inset: -24% -8% auto;
    height: 120%;
    background:
      radial-gradient(46% 44% at 76% 30%, color-mix(in srgb, var(--gold-soft) 72%, transparent), transparent 72%),
      radial-gradient(38% 36% at 14% 24%, color-mix(in srgb, var(--rose-soft) 60%, transparent), transparent 72%);
    pointer-events: none;
  }

  .hero-grid {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
    align-items: center;
    gap: clamp(32px, 5vw, 64px);
  }

  .hero-copy h1 {
    font-size: clamp(2.4rem, 5.2vw, 3.75rem);
    font-weight: 900;
    letter-spacing: -0.03em;
    line-height: 1.15;
  }

  .accent {
    color: var(--terracotta);
    white-space: nowrap;
  }

  .lead {
    margin-top: 20px;
    max-width: 26em;
    color: var(--muted);
    font-size: clamp(1rem, 1.45vw, 1.1rem);
    line-height: 1.8;
  }

  .hero-cta {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 28px;
  }

  .hero-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 22px;
    color: var(--muted);
    font-size: 0.85rem;
    font-weight: 600;
  }

  .version-tag {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px;
    border-radius: 999px;
    background: var(--sage-soft);
    color: var(--sage);
    font-family: var(--font-mono);
    font-size: 0.76rem;
    font-weight: 700;
  }

  .hero-stage {
    position: relative;
    aspect-ratio: 1 / 0.88;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px;
    border-radius: 24px;
    border: 1px solid var(--border);
    background: linear-gradient(160deg, var(--surface) 0%, var(--surface-2) 100%);
    isolation: isolate;
    overflow: hidden;
  }

  .stage-glow {
    position: absolute;
    width: 74%;
    aspect-ratio: 1;
    left: 50%;
    top: 44%;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: radial-gradient(
      circle at 38% 34%,
      color-mix(in srgb, var(--gold-soft) 92%, var(--surface)),
      color-mix(in srgb, var(--terracotta-soft) 72%, transparent) 58%,
      transparent 74%
    );
    z-index: -1;
    pointer-events: none;
  }

  .speech-bubble {
    position: absolute;
    top: 18px;
    left: 50%;
    transform: translateX(-50%);
    max-width: calc(100% - 40px);
    padding: 8px 14px;
    border-radius: 14px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--heading);
    font-size: 0.86rem;
    font-weight: 700;
    line-height: 1.4;
    text-align: center;
    z-index: 3;
    box-shadow: var(--shadow-lift);
    animation: bubble-pop 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .speech-bubble::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -6px;
    width: 10px;
    height: 10px;
    transform: translateX(-50%) rotate(45deg);
    background: var(--surface);
    border-right: 1px solid var(--border-strong);
    border-bottom: 1px solid var(--border-strong);
  }

  @keyframes bubble-pop {
    from {
      opacity: 0;
      transform: translate(-50%, 6px) scale(0.95);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
  }

  .pig-trigger {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 62%;
    max-width: 286px;
    margin-bottom: 34px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    transform-origin: 50% 88%;
  }

  .pig-art {
    display: block;
    width: 100%;
    animation: pig-bob 4.2s ease-in-out infinite;
  }

  .pig-trigger:hover .pig-art {
    filter: brightness(1.02);
  }

  .pig-trigger.poking {
    animation: pig-poke 0.42s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .hoof-shadow {
    display: block;
    width: 58%;
    height: 14px;
    margin-top: -10px;
    border-radius: 50%;
    background: radial-gradient(ellipse at center, rgba(64, 44, 18, 0.22) 0%, transparent 72%);
    animation: shadow-bob 4.2s ease-in-out infinite;
  }

  @keyframes pig-bob {
    0%,
    100% {
      transform: translateY(0) rotate(-0.4deg);
    }
    50% {
      transform: translateY(-7px) rotate(0.6deg);
    }
  }

  @keyframes shadow-bob {
    0%,
    100% {
      transform: scale(1);
      opacity: 0.9;
    }
    50% {
      transform: scale(0.92);
      opacity: 0.65;
    }
  }

  @keyframes pig-poke {
    0% {
      transform: scale(1, 1);
    }
    24% {
      transform: scale(1.08, 0.9);
    }
    55% {
      transform: translateY(-10px) scale(0.96, 1.05);
    }
    100% {
      transform: scale(1, 1);
    }
  }

  .stage-footer {
    position: absolute;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    z-index: 2;
  }

  .nameplate {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 188px;
    padding: 9px 14px 10px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--surface) 92%, transparent);
    border: 1px solid var(--border-strong);
    backdrop-filter: blur(8px);
  }

  .nameplate-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-variant-numeric: tabular-nums;
  }

  .nameplate-title {
    font-size: 0.8rem;
    font-weight: 800;
    color: var(--heading);
    white-space: nowrap;
  }

  .poke-hint,
  .poke-count {
    font-size: 0.72rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .poke-hint {
    color: var(--muted);
  }

  .poke-count {
    color: var(--sage);
    font-family: var(--font-mono);
  }

  .nameplate-bar {
    display: block;
    height: 5px;
    border-radius: 999px;
    background: var(--surface-2);
    overflow: hidden;
  }

  .nameplate-bar i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--sage);
    transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  }

  @media (max-width: 920px) {
    .hero {
      padding: 44px 0 58px;
    }

    .hero-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .hero-stage {
      max-width: 500px;
      width: 100%;
      margin-inline: auto;
      order: -1;
      aspect-ratio: 1 / 0.82;
    }

    .pig-trigger {
      width: 52%;
      margin-bottom: 30px;
    }
  }

  @media (max-width: 520px) {
    .hero {
      padding-top: 28px;
    }

    .hero-stage {
      border-radius: 20px;
      aspect-ratio: 1 / 0.86;
      padding: 18px;
    }

    .pig-trigger {
      width: 56%;
    }

    .stage-footer {
      bottom: 14px;
    }

    .nameplate {
      min-width: 168px;
      padding: 8px 12px 9px;
    }
  }
</style>
