<script lang="ts">
  import Icon from './Icon.svelte';
  import Pig from './Pig.svelte';
  import { REPO_URL, RELEASES_URL } from '../lib/content';
</script>

<section class="hero" id="top">
  <div class="container hero-grid">
    <div class="hero-copy">
      <p class="eyebrow">
        <span class="dot"></span>
        Electron 45 · 跨平台桌面宠物
      </p>
      <h1>
        把一只小猪，<br />
        <span class="accent">养在桌面上。</span>
      </h1>
      <p class="lead">
        群友（QunyouPet）是一只住在桌面上的小猪：会呼吸、会散步、会蹦迪，会跟着音乐摇摆，也会在你拖来文字和图片时张大嘴巴。
      </p>
      <div class="hero-cta">
        <a class="btn btn-primary" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="download" size={18} />
          下载最新版本
        </a>
        <a class="btn btn-ghost" href={REPO_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="github" size={18} />
          在 GitHub 查看源码
        </a>
      </div>
      <ul class="hero-facts" aria-label="产品要点">
        <li>Windows</li>
        <li>macOS</li>
        <li>Linux</li>
        <li>纯本地 · 无账号</li>
      </ul>
      <p class="hero-note">v2.0.0 已发布 · Windows / macOS / Linux 同页下载。</p>
    </div>

    <div class="hero-stage">
      <div class="stage-bg" aria-hidden="true"></div>

      <span class="float-chip chip-music" aria-hidden="true">
        <Icon name="music" size={17} />
      </span>
      <span class="float-chip chip-heart" aria-hidden="true">
        <Icon name="heart" size={15} />
      </span>
      <span class="float-chip chip-spark" aria-hidden="true">
        <Icon name="sparkle" size={15} />
      </span>

      <div class="pig-float">
        <Pig accessories={['halo', 'scarf']} />
      </div>

      <div class="nameplate" aria-label="示例铭牌：Lv.5 小猪历">
        <span class="nameplate-title">Lv.5 · 小猪历</span>
        <span class="nameplate-bar" aria-hidden="true"><i></i></span>
      </div>

      <p class="stage-caption">桌面常驻 · 鼠标穿透 · 安静不打扰</p>
    </div>
  </div>
</section>

<style>
  .hero {
    position: relative;
    overflow: hidden;
    padding: 76px 0 84px;
  }

  .hero::before {
    content: '';
    position: absolute;
    inset: -30% -10% auto;
    height: 130%;
    background:
      radial-gradient(48% 42% at 78% 26%, color-mix(in srgb, var(--gold-soft) 80%, transparent), transparent 70%),
      radial-gradient(42% 40% at 12% 22%, color-mix(in srgb, var(--rose-soft) 75%, transparent), transparent 72%),
      radial-gradient(40% 36% at 52% 92%, color-mix(in srgb, var(--sage-soft) 70%, transparent), transparent 70%);
    pointer-events: none;
  }

  .hero-grid {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1.06fr) minmax(0, 0.94fr);
    align-items: center;
    gap: clamp(32px, 5vw, 64px);
  }

  .hero-copy h1 {
    margin-top: 20px;
    font-size: clamp(2.35rem, 5.2vw, 3.85rem);
    font-weight: 900;
    letter-spacing: -0.025em;
    line-height: 1.18;
  }

  .accent {
    color: var(--terracotta);
    position: relative;
    white-space: nowrap;
  }

  .lead {
    margin-top: 22px;
    max-width: 34em;
    color: var(--muted);
    font-size: clamp(1rem, 1.5vw, 1.12rem);
    line-height: 1.85;
  }

  .hero-cta {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 30px;
  }

  .hero-facts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 26px;
  }

  .hero-facts li {
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.82rem;
    font-weight: 600;
  }

  .hero-note {
    margin-top: 16px;
    color: var(--muted);
    font-size: 0.82rem;
    opacity: 0.9;
  }

  .hero-stage {
    position: relative;
    aspect-ratio: 1 / 0.9;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 38px;
    border: 1px solid var(--border);
    background: linear-gradient(155deg, var(--surface), var(--surface-2));
    box-shadow: var(--shadow);
    isolation: isolate;
  }

  .stage-bg {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    overflow: hidden;
    z-index: -1;
  }

  .stage-bg::before {
    content: '';
    position: absolute;
    width: 78%;
    aspect-ratio: 1;
    left: 50%;
    top: 46%;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: radial-gradient(circle at 38% 32%, #fbe3c6, #f4c9a8 55%, #eab290 100%);
    opacity: 0.9;
    box-shadow: inset 0 0 0 16px rgba(255, 252, 245, 0.28);
  }

  .stage-bg::after {
    content: '';
    position: absolute;
    inset: 18px;
    border-radius: 28px;
    border: 1px dashed color-mix(in srgb, var(--terracotta) 32%, transparent);
    opacity: 0.7;
  }

  .pig-float {
    width: 64%;
    max-width: 330px;
    filter: drop-shadow(0 24px 22px rgba(102, 63, 33, 0.22));
    animation: pig-bob 4.2s ease-in-out infinite;
  }

  .nameplate {
    position: absolute;
    left: 50%;
    bottom: 34px;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 168px;
    padding: 9px 16px 11px;
    border-radius: 16px;
    background: color-mix(in srgb, var(--surface) 88%, transparent);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-soft);
    backdrop-filter: blur(8px);
  }

  .nameplate-title {
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--heading);
    text-align: center;
    white-space: nowrap;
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
    width: 62%;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, var(--sage), var(--gold));
  }

  .stage-caption {
    position: absolute;
    top: 22px;
    left: 50%;
    transform: translateX(-50%);
    padding: 4px 13px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--surface) 86%, transparent);
    border: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    white-space: nowrap;
    backdrop-filter: blur(6px);
  }

  .float-chip {
    position: absolute;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 14px;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-soft);
    animation: chip-float 5s ease-in-out infinite;
  }

  .chip-music {
    top: 20%;
    right: 9%;
    color: var(--sage);
  }

  .chip-heart {
    top: 52%;
    left: 7%;
    color: var(--rose);
    animation-delay: -1.6s;
  }

  .chip-spark {
    bottom: 20%;
    right: 11%;
    color: var(--gold);
    animation-delay: -3s;
  }

  @keyframes pig-bob {
    0%,
    100% {
      transform: translateY(0) rotate(-0.6deg);
    }
    50% {
      transform: translateY(-9px) rotate(0.8deg);
    }
  }

  @keyframes chip-float {
    0%,
    100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-10px);
    }
  }

  @media (max-width: 960px) {
    .hero {
      padding: 56px 0 64px;
    }

    .hero-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .hero-stage {
      max-width: 520px;
      width: 100%;
      margin-inline: auto;
      order: -1;
      aspect-ratio: 1 / 0.82;
    }

    .pig-float {
      width: 54%;
    }

    .nameplate {
      bottom: 22px;
    }
  }

  @media (max-width: 520px) {
    .hero {
      padding-top: 36px;
    }

    .hero-stage {
      border-radius: 28px;
      aspect-ratio: 1 / 0.86;
    }

    .stage-bg::after {
      inset: 12px;
      border-radius: 20px;
    }

    .stage-caption {
      top: 12px;
      font-size: 0.68rem;
      padding: 3px 10px;
    }

    .pig-float {
      width: 58%;
    }

    .nameplate {
      bottom: 16px;
      min-width: 150px;
      padding: 7px 14px 9px;
    }

    .float-chip {
      width: 34px;
      height: 34px;
      border-radius: 12px;
    }

    .chip-heart {
      left: 5%;
    }

    .chip-music {
      right: 5%;
    }
  }
</style>
