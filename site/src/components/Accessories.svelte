<script lang="ts">
  import Icon from './Icon.svelte';
  import Pig from './Pig.svelte';
  import { ACCESSORIES, MORE_ACCESSORIES, type AccessoryId } from '../lib/content';

  const PRESETS: { id: string; label: string; items: AccessoryId[] }[] = [
    { id: 'angel', label: '天使', items: ['halo', 'wings'] },
    { id: 'rock', label: '摇滚', items: ['sunglasses', 'guitar'] },
    { id: 'winter', label: '暖冬', items: ['scarf'] }
  ];

  let active = $state<AccessoryId[]>(['halo', 'wings']);
  let lastToggled = $state<AccessoryId | null>(null);
  let hopping = $state(false);
  let nudging = $state(false);

  const currentHint = $derived(
    lastToggled
      ? ACCESSORIES.find((item) => item.id === lastToggled)?.hint ?? ''
      : '以上 5 款可以在网页上试戴；游戏内共 14 款，播《赌神》自动戴墨镜、播 Freebird / 春日影自动背电吉他。'
  );

  function triggerNudge(): void {
    nudging = false;
    requestAnimationFrame(() => {
      nudging = true;
    });
  }

  function applyPreset(items: AccessoryId[]): void {
    lastToggled = null;
    active = [...items];
    triggerNudge();
  }

  function isPresetActive(items: AccessoryId[]): boolean {
    return items.length === active.length && items.every((id) => active.includes(id));
  }

  function toggle(id: AccessoryId): void {
    lastToggled = id;
    active = active.includes(id) ? active.filter((item) => item !== id) : [...active, id];
    triggerNudge();
  }

  function randomize(): void {
    lastToggled = null;
    const picked = ACCESSORIES.filter(() => Math.random() > 0.45).map((item) => item.id);
    active = picked.length > 0 ? picked : [ACCESSORIES[Math.floor(Math.random() * ACCESSORIES.length)].id];
    triggerNudge();
  }

  function hop(): void {
    if (hopping) return;
    hopping = true;
  }
</script>

<section class="section" id="accessories">
  <div class="container">
    <div class="acc-layout">
      <div class="acc-copy">
        <h2 class="section-title">饰品</h2>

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
          <button type="button" class="acc-preset subtle" onclick={randomize}>
            <Icon name="shuffle" size={13} />
            随机
          </button>
          {#if active.length > 0}
            <button type="button" class="acc-preset subtle" onclick={() => applyPreset([])}>
              清空
            </button>
          {/if}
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
                  <Icon name="check" size={12} />
                {/if}
              </span>
              {item.name}
            </button>
          {/each}
        </div>

        <ul class="acc-more" aria-label="游戏内其余饰品">
          {#each MORE_ACCESSORIES as name (name)}
            <li>{name}</li>
          {/each}
        </ul>

        <p class="acc-hint" aria-live="polite">{currentHint}</p>

        <div class="acc-actions">
          <button type="button" class="btn btn-primary" onclick={hop} disabled={hopping}>
            <Icon name="bolt" size={16} />
            让小猪蹦一下
          </button>
          <span class="acc-count">已佩戴 {active.length} / {ACCESSORIES.length} 件</span>
        </div>
      </div>

      <div class="acc-stage panel">
        <div class="acc-backdrop" aria-hidden="true"></div>

        <div
          class={['pig-holder', { hopping, nudging }]}
          onanimationend={(event) => {
            if (event.target !== event.currentTarget) return;
            hopping = false;
            nudging = false;
          }}
        >
          <Pig accessories={active} />
          <span class="stage-ground" aria-hidden="true"></span>
        </div>

        <div class="stage-bar">
          <span class="stage-status">
            {active.length === 0
              ? '什么都没戴'
              : active.map((id) => ACCESSORIES.find((a) => a.id === id)?.name).join(' · ')}
          </span>
        </div>
      </div>
    </div>
  </div>
</section>

<style>
  .acc-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.88fr);
    align-items: center;
    gap: clamp(28px, 5vw, 56px);
  }

  .acc-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 24px;
  }

  .acc-preset {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 13px;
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
    border-color: var(--border-strong);
  }

  .acc-preset.subtle {
    background: transparent;
  }

  .acc-preset.on {
    background: var(--terracotta);
    border-color: var(--terracotta);
    color: var(--on-accent);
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
    min-height: 40px;
    padding: 7px 15px 7px 11px;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--muted);
    font-weight: 700;
    font-size: 0.9rem;
    cursor: pointer;
    transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease,
      transform 0.16s ease;
  }

  .acc-toggle:hover {
    transform: translateY(-1px);
    color: var(--heading);
  }

  .acc-toggle.on {
    background: var(--sage-soft);
    border-color: color-mix(in srgb, var(--sage) 52%, transparent);
    color: var(--heading);
  }

  .toggle-check {
    display: grid;
    place-items: center;
    width: 19px;
    height: 19px;
    border-radius: 50%;
    border: 1.5px solid var(--border-strong);
    color: var(--on-accent);
    flex: none;
  }

  .acc-toggle.on .toggle-check {
    background: var(--sage);
    border-color: var(--sage);
  }

  .acc-more {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 12px;
  }

  .acc-more li {
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px dashed var(--border-strong);
    color: var(--muted);
    font-size: 0.76rem;
    line-height: 1.5;
  }

  .acc-hint {
    margin-top: 18px;
    padding: 12px 15px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--bg-soft);
    color: var(--text);
    font-size: 0.88rem;
    line-height: 1.65;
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
    opacity: 0.72;
    cursor: default;
  }

  .acc-count {
    font-size: 0.82rem;
    color: var(--muted);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .acc-stage {
    position: relative;
    aspect-ratio: 1 / 0.9;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-radius: 22px;
    background: linear-gradient(175deg, var(--surface) 0%, var(--bg-soft) 100%);
    overflow: hidden;
    isolation: isolate;
  }

  .acc-backdrop {
    position: absolute;
    inset: 0;
    z-index: -1;
    background: radial-gradient(
      62% 58% at 50% 46%,
      color-mix(in srgb, var(--sage-soft) 72%, var(--surface)),
      transparent 72%
    );
  }

  .pig-holder {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 60%;
    max-width: 280px;
    margin-bottom: 24px;
    transform-origin: 50% 90%;
  }

  .stage-ground {
    display: block;
    width: 56%;
    height: 13px;
    margin-top: -10px;
    border-radius: 50%;
    background: radial-gradient(ellipse at center, rgba(64, 44, 18, 0.22) 0%, transparent 72%);
  }

  .pig-holder.hopping {
    animation: pig-hop 0.68s cubic-bezier(0.28, 0.84, 0.42, 1);
  }

  .pig-holder.nudging {
    animation: pig-nudge 0.34s cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes pig-hop {
    0% {
      transform: translateY(0) scale(1, 1);
    }
    18% {
      transform: translateY(4px) scale(1.06, 0.92);
    }
    48% {
      transform: translateY(-32px) scale(0.96, 1.05);
    }
    74% {
      transform: translateY(2px) scale(1.04, 0.95);
    }
    100% {
      transform: translateY(0) scale(1, 1);
    }
  }

  @keyframes pig-nudge {
    0% {
      transform: scale(1, 1);
    }
    40% {
      transform: scale(1.04, 0.96);
    }
    100% {
      transform: scale(1, 1);
    }
  }

  .stage-bar {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: 16px;
    display: flex;
    justify-content: center;
  }

  .stage-status {
    padding: 5px 13px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--surface) 92%, transparent);
    border: 1px solid var(--border);
    color: var(--muted);
    font-size: 0.78rem;
    font-weight: 700;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 900px) {
    .acc-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .acc-stage {
      width: 100%;
      max-width: 500px;
      margin-inline: auto;
      order: -1;
    }
  }

  @media (max-width: 520px) {
    .acc-stage {
      border-radius: 18px;
    }

    .pig-holder {
      width: 58%;
    }
  }
</style>
