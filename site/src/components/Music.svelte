<script lang="ts">
  import Icon from './Icon.svelte';
  import { TRACKS, TRACK_TAGS, type Track, type TrackTag } from '../lib/content';
  import { reveal } from '../lib/reveal';

  type Filter = '全部' | TrackTag;

  const filters: Filter[] = ['全部', ...TRACK_TAGS];

  let activeFilter = $state<Filter>('全部');
  let selectedId = $state('bangyou');

  function matchesFilter(track: Track, filter: Filter): boolean {
    return filter === '全部' || track.tags.includes(filter);
  }

  const visibleTracks = $derived(TRACKS.filter((track) => matchesFilter(track, activeFilter)));

  const selected = $derived(TRACKS.find((track) => track.id === selectedId) ?? TRACKS[0]);
  const selectedIndex = $derived(TRACKS.findIndex((track) => track.id === selected.id));

  const musicPerks = [
    '18 首全部跟随音乐自然摇动 / 律动',
    '《皇后大道东（伴奏）》逐句时间戳歌词气泡',
    '音符哼唱、耳机佩戴模式：播放时 / 常戴 / 关闭',
    '默认随机池 4 首可自定义：勾选想被随机到的曲目'
  ];

  function selectFilter(filter: Filter): void {
    activeFilter = filter;
    const next = TRACKS.filter((track) => matchesFilter(track, filter));
    if (next.length > 0 && !next.some((track) => track.id === selectedId)) {
      selectedId = next[0].id;
    }
  }
</script>

<section class="section music-section" id="music">
  <div class="container">
    <div class="section-head reveal" {@attach reveal()}>
      <span class="eyebrow"><span class="dot"></span>内置音乐</span>
      <h2 class="section-title">18 首曲库，每一首都跟着摇</h2>
      <p class="section-lead">
        内置播放器支持列表循环、单曲循环与随机播放；歌一响，小猪就会跟着节奏自然摇摆。踩点与专属彩蛋，都藏在具体曲目里。
      </p>
    </div>

    <ul class="perks reveal" {@attach reveal()}>
      {#each musicPerks as perk (perk)}
        <li>
          <span class="perk-icon" aria-hidden="true"><Icon name="check" size={13} /></span>
          {perk}
        </li>
      {/each}
    </ul>

    <div class="music-layout reveal" {@attach reveal()}>
      <div class="track-panel card">
        <div class="track-filters" role="group" aria-label="按分类筛选曲目">
          {#each filters as filter (filter)}
            <button
              type="button"
              class={['filter-chip', { active: activeFilter === filter }]}
              aria-pressed={activeFilter === filter}
              onclick={() => selectFilter(filter)}
            >
              {filter}
            </button>
          {/each}
        </div>

        <p class="track-count" aria-live="polite">
          共 {visibleTracks.length} 首{activeFilter === '全部' ? '' : ` · ${activeFilter}`}
        </p>

        <ul class="track-list">
          {#each visibleTracks as track (track.id)}
            <li>
              <button
                type="button"
                class={['track-row', { active: selectedId === track.id }]}
                aria-pressed={selectedId === track.id}
                onclick={() => (selectedId = track.id)}
              >
                <span class="track-index" aria-hidden="true">
                  {String(TRACKS.findIndex((item) => item.id === track.id) + 1).padStart(2, '0')}
                </span>
                <span class="track-main">
                  <span class="track-title">{track.title}</span>
                  <span class="track-artist">{track.artist}</span>
                </span>
                {#if track.egg}
                  <span class="track-egg">{track.egg}</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      </div>

      <div class="track-detail-wrap">
        <div class="track-detail card" aria-live="polite">
          {#key selectedId}
            <div class="detail-body">
              <div class="detail-top">
                <span class="detail-icon" aria-hidden="true">
                  <Icon name="music" size={22} />
                </span>
                <span class="detail-num">
                  {String(selectedIndex + 1).padStart(2, '0')} / {String(TRACKS.length).padStart(2, '0')}
                </span>
              </div>
              <h3>{selected.title}</h3>
              <p class="detail-artist">{selected.artist}</p>
              <ul class="detail-tags">
                {#each selected.tags as tag (tag)}
                  <li>{tag}</li>
                {/each}
              </ul>
              <p class="detail-note">{selected.note}</p>
              {#if selected.egg}
                <div class="egg-callout">
                  <span class="egg-label">
                    <Icon name="sparkle" size={14} />
                    专属彩蛋
                  </span>
                  <strong>{selected.egg}</strong>
                </div>
              {:else}
                <div class="plain-callout">
                  <span class="plain-dot" aria-hidden="true"></span>
                  播放时小猪会跟随节奏自然摇摆
                </div>
              {/if}
            </div>
          {/key}
        </div>

        <p class="music-footnote">
          小提示：《邦友的酒》按实测 129.95 BPM 踩点 Q 弹；《赌神》自动戴墨镜；Freebird 自动背吉他；《33 Max Verstappen》从「嘟嘟嘟嘟」起播并拱四下；《皇后大道东（伴奏）》按时间戳逐句显示歌词气泡；播放《春日影》会冒出气泡「なんで「春日影」やったの！？」。
        </p>
      </div>
    </div>
  </div>
</section>

<style>
  .music-section {
    background: var(--bg-soft);
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
  }

  .perks {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 22px;
    margin-bottom: 24px;
  }

  .perks li {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--muted);
  }

  .perk-icon {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--sage-soft);
    color: var(--sage);
    flex: none;
  }

  .music-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: 20px;
    align-items: start;
  }

  .track-panel {
    padding: 20px;
  }

  .track-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }

  .filter-chip {
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--muted);
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
    transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;
  }

  .filter-chip:hover {
    color: var(--heading);
    border-color: var(--border-strong);
  }

  .filter-chip.active {
    background: var(--sage);
    border-color: var(--sage);
    color: var(--on-accent);
  }

  .track-count {
    margin: 12px 2px 8px;
    font-size: 0.76rem;
    color: var(--muted);
    font-weight: 600;
  }

  .track-list {
    display: grid;
    gap: 3px;
    max-height: 454px;
    overflow-y: auto;
    padding-right: 4px;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--border-strong) transparent;
  }

  .track-list::-webkit-scrollbar {
    width: 6px;
  }

  .track-list::-webkit-scrollbar-thumb {
    background: var(--border-strong);
    border-radius: 999px;
  }

  .track-row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 9px 11px;
    border: 1px solid transparent;
    border-radius: 12px;
    background: transparent;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.16s ease, border-color 0.16s ease;
  }

  .track-row:hover {
    background: var(--surface-2);
  }

  .track-row.active {
    background: var(--accent-row, var(--sage-soft));
    border-color: color-mix(in srgb, var(--sage) 38%, transparent);
  }

  .track-index {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--muted);
    opacity: 0.75;
    flex: none;
    width: 20px;
  }

  .track-row.active .track-index {
    color: var(--sage);
    opacity: 1;
  }

  .track-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
    gap: 1px;
  }

  .track-title {
    font-size: 0.88rem;
    font-weight: 700;
    color: var(--heading);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .track-artist {
    font-size: 0.73rem;
    color: var(--muted);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .track-egg {
    flex: none;
    max-width: 42%;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--gold-soft);
    color: var(--gold);
    font-size: 0.68rem;
    font-weight: 800;
    line-height: 1.6;
    text-align: center;
  }

  .track-detail-wrap {
    position: sticky;
    top: 90px;
  }

  .track-detail {
    position: relative;
    overflow: hidden;
    padding: 28px;
    min-height: 270px;
    background: linear-gradient(150deg, var(--surface), var(--surface-2));
  }

  .track-detail::after {
    content: '';
    position: absolute;
    width: 180px;
    height: 180px;
    right: -70px;
    top: -70px;
    border-radius: 50%;
    background: radial-gradient(circle, var(--gold-soft), transparent 70%);
    pointer-events: none;
  }

  .detail-body {
    position: relative;
    z-index: 1;
    animation: detail-in 0.32s ease both;
  }

  @keyframes detail-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .detail-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .detail-icon {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border-radius: 15px;
    background: var(--gold-soft);
    color: var(--gold);
  }

  .detail-num {
    font-family: var(--font-mono);
    font-size: 0.74rem;
    color: var(--muted);
    letter-spacing: 0.04em;
  }

  .track-detail h3 {
    margin-top: 18px;
    font-size: 1.32rem;
    font-weight: 800;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .detail-artist {
    margin-top: 4px;
    color: var(--muted);
    font-size: 0.86rem;
  }

  .detail-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 14px;
  }

  .detail-tags li {
    padding: 2px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface) 70%, transparent);
    color: var(--muted);
    font-size: 0.74rem;
    font-weight: 700;
  }

  .detail-note {
    margin-top: 16px;
    color: var(--text);
    font-size: 0.92rem;
    line-height: 1.8;
  }

  .egg-callout {
    margin-top: 18px;
    padding: 13px 15px;
    border-radius: 14px;
    background: var(--gold-soft);
    border: 1px solid color-mix(in srgb, var(--gold) 35%, transparent);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .egg-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.74rem;
    font-weight: 800;
    color: var(--gold);
    letter-spacing: 0.03em;
  }

  .egg-callout strong {
    font-size: 0.95rem;
    color: var(--heading);
  }

  .plain-callout {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 18px;
    padding: 12px 15px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--sage-soft) 80%, transparent);
    color: var(--muted);
    font-size: 0.84rem;
    font-weight: 600;
  }

  .plain-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--sage);
    flex: none;
  }

  .music-footnote {
    margin-top: 14px;
    padding: 0 4px;
    color: var(--muted);
    font-size: 0.8rem;
    line-height: 1.75;
  }

  @media (max-width: 900px) {
    .music-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .track-detail-wrap {
      position: static;
    }

    .track-list {
      max-height: 360px;
    }
  }

  @media (max-width: 520px) {
    .track-panel {
      padding: 14px;
    }

    .track-detail {
      padding: 22px 20px;
      min-height: 0;
    }

    .track-row {
      gap: 8px;
      padding: 9px 8px;
    }

    .track-egg {
      max-width: 38%;
      font-size: 0.64rem;
      padding: 2px 6px;
    }
  }
</style>
