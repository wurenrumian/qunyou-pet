<script lang="ts">
  import Icon from './Icon.svelte';
  import Pig from './Pig.svelte';
  import {
    ACCESSORIES,
    type AccessoryId
  } from '../lib/content';
  import { reveal } from '../lib/reveal';

  const PRESETS: { id: string; label: string; items: AccessoryId[] }[] = [
    { id: 'angel', label: '天使', items: ['halo', 'wings'] },
    { id: 'rock', label: '摇滚', items: ['sunglasses', 'guitar'] },
    { id: 'winter', label: '暖冬', items: ['scarf'] }
  ];

  let active = $state<AccessoryId[]>(['halo', 'wings']);
  let lastToggled = $state<AccessoryId | null>(null);
  let hopping = $state(false);

  const currentHint = $derived(
    lastToggled
      ? ACCESSORIES.find((item) => item.id === lastToggled)?.hint ?? ''
      : '点选预设穿搭或自由组合；播放对应曲目时还会自动戴上墨镜或背上电吉他。'
  );

  function applyPreset(items: AccessoryId[]): void {
    lastToggled = null;
    active = [...items];
  }

  function isPresetActive(items: AccessoryId[]): boolean {
    return items.length === active.length && items.every((id) => active.includes(id));
  }

  function toggle(id: AccessoryId): void {
    lastToggled = id;
    active = active.includes(id) ? active.filter((item) => item !== id) : [...active, id];
  }

  function hop(): void {
    if (hopping) return;
    hopping = true;
  }
</script>

<section class="section" id="accessories">
  <div class="container">
    <div class="acc-layout">
      <div class="acc-copy reveal" {@attach reveal()}>
        <span class="eyebrow"><span class="dot"></span>饰品试衣间</span>
        <h2 class="section-title">给小猪换身行头</h2>
        <p class="section-lead">
          光环、小翅膀、墨镜、围巾、吉他，五件饰品可以自由叠戴，混搭出只属于你的群友。
        </p>

        <div class="acc-presets" role="group" aria-label="穿搭预设">
          {#each PRESETS as preset (preset.id)}
            <button
              type="button"
              class={['acc-preset', { on: isPresetActive(preset.items) }]}
              aria-pressed={isPresetActive(preset.items)}
              onclick={() => applyPreset(preset.items)}
            >
              {preset.label}
            </button>
          {/each}
        </div>

        <div class="acc-toggles" role="group" aria-label="选择饰品">
          {#each ACCESSORIES as item (item.id)}
            <button
              type="button"
              class={['acc-toggle', { on: active.includes(item.id) }]}
              aria-pressed={active.includes(item.id)}
              onclick={() => toggle(item.id)}
            >
              <span class="toggle-check" aria-hidden="true">
                {#if active.includes(item.id)}
                  <Icon name="check" size={13} />
                {/if}
              </span>
              {item.name}
            </button>
          {/each}
        </div>

        <p class="acc-hint" aria-live="polite">{currentHint}</p>

        <div class="acc-actions">
          <button type="button" class="btn btn-primary" onclick={hop} disabled={hopping}>
            <Icon name="bolt" size={17} />
            让小猪蹦一下
          </button>
          <span class="acc-count">已佩戴 {active.length} / {ACCESSORIES.length} 件</span>
        </div>
      </div>

      <div class="acc-stage reveal" {@attach reveal({ delay: 120 })}>
        <div class="acc-stage-bg" aria-hidden="true"></div>
        <span class="acc-deco deco-note" aria-hidden="true">
          <Icon name="music" size={16} />
        </span>
        <span class="acc-deco deco-heart" aria-hidden="true">
          <Icon name="heart" size={14} />
        </span>
        <span class="acc-deco deco-spark" aria-hidden="true">
          <Icon name="sparkle" size={14} />
        </span>

        <div
          class={['pig-holder', { hopping }]}
          onanimationend={(event) => {
            if (event.target === event.currentTarget) hopping = false;
          }}
        >
          <Pig accessories={active} />
        </div>

        <p class="stage-label">
          {active.length === 0 ? '素颜群友' : '换装完成 · 还挺精神'}
        </p>
      </div>
    </div>
  </div>
</section>

<style>
  .acc-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 0.86fr);
    align-items: center;
    gap: clamp(28px, 5vw, 64px);
  }

  .acc-copy .section-title {
    margin-top: 16px;
  }

  .acc-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 22px;
  }

  .acc-preset {
    padding: 5px 14px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--muted);
    font-size: 0.82rem;
    font-weight: 700;
    cursor: pointer;
    transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
  }

  .acc-preset:hover {
    color: var(--heading);
  }

  .acc-preset.on {
    background: var(--terracotta);
    border-color: var(--terracotta);
    color: #fff;
  }

  .acc-toggles {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
  }

  .acc-toggle {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 42px;
    padding: 8px 16px 8px 12px;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--muted);
    font-weight: 700;
    font-size: 0.9rem;
    cursor: pointer;
    transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease,
      transform 0.18s ease;
  }

  .acc-toggle:hover {
    transform: translateY(-1px);
    color: var(--heading);
  }

  .acc-toggle.on {
    background: var(--sage-soft);
    border-color: color-mix(in srgb, var(--sage) 55%, transparent);
    color: var(--heading);
  }

  .toggle-check {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 1.5px solid var(--border-strong);
    color: var(--on-accent);
    flex: none;
  }

  .acc-toggle.on .toggle-check {
    background: var(--sage);
    border-color: var(--sage);
  }

  .acc-hint {
    margin-top: 18px;
    padding: 12px 16px;
    border-radius: 14px;
    background: var(--surface-2);
    color: var(--muted);
    font-size: 0.88rem;
    line-height: 1.7;
    min-height: 48px;
  }

  .acc-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
    margin-top: 22px;
  }

  .acc-actions .btn:disabled {
    opacity: 0.7;
    cursor: default;
  }

  .acc-count {
    font-size: 0.82rem;
    color: var(--muted);
    font-weight: 600;
  }

  .acc-stage {
    position: relative;
    aspect-ratio: 1 / 0.94;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 34px;
    border: 1px solid var(--border);
    background: linear-gradient(160deg, var(--surface), var(--surface-2));
    box-shadow: var(--shadow);
    overflow: hidden;
    isolation: isolate;
  }

  .acc-stage-bg {
    position: absolute;
    inset: 0;
    z-index: -1;
  }

  .acc-stage-bg::before {
    content: '';
    position: absolute;
    width: 72%;
    aspect-ratio: 1;
    left: 50%;
    top: 47%;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: radial-gradient(circle at 36% 30%, #f8e6cc, #f1d2b2 58%, #e6bb99 100%);
    opacity: 0.85;
  }

  .acc-stage-bg::after {
    content: '';
    position: absolute;
    inset: 18px;
    border-radius: 24px;
    border: 1px dashed color-mix(in srgb, var(--sage) 38%, transparent);
  }

  .pig-holder {
    width: 64%;
    max-width: 300px;
    filter: drop-shadow(0 20px 18px rgba(102, 63, 33, 0.2));
    transform-origin: 50% 92%;
  }

  .pig-holder.hopping {
    animation: pig-hop 0.72s cubic-bezier(0.28, 0.84, 0.42, 1);
  }

  @keyframes pig-hop {
    0% {
      transform: translateY(0) scale(1, 1);
    }
    18% {
      transform: translateY(4px) scale(1.06, 0.92);
    }
    48% {
      transform: translateY(-34px) scale(0.96, 1.05);
    }
    72% {
      transform: translateY(2px) scale(1.05, 0.94);
    }
    100% {
      transform: translateY(0) scale(1, 1);
    }
  }

  .acc-deco {
    position: absolute;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 13px;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-soft);
    animation: deco-float 5.4s ease-in-out infinite;
  }

  .deco-note {
    top: 16%;
    left: 9%;
    color: var(--sage);
  }

  .deco-heart {
    top: 56%;
    right: 8%;
    color: var(--rose);
    animation-delay: -1.8s;
  }

  .deco-spark {
    bottom: 14%;
    left: 12%;
    color: var(--gold);
    animation-delay: -3.2s;
  }

  @keyframes deco-float {
    0%,
    100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-8px);
    }
  }

  .stage-label {
    position: absolute;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    padding: 4px 13px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--surface) 88%, transparent);
    border: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.76rem;
    font-weight: 700;
    white-space: nowrap;
  }

  @media (max-width: 900px) {
    .acc-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .acc-stage {
      width: 100%;
      max-width: 520px;
      margin-inline: auto;
      order: -1;
    }
  }

  @media (max-width: 520px) {
    .acc-stage {
      border-radius: 26px;
    }

    .acc-stage-bg::after {
      inset: 12px;
      border-radius: 18px;
    }

    .pig-holder {
      width: 60%;
    }

    .acc-deco {
      width: 32px;
      height: 32px;
      border-radius: 11px;
    }
  }
</style>
