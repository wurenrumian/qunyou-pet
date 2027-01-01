<script lang="ts">
  import Icon from './Icon.svelte';
  import { TRACKS, TRACK_TAGS, type Track, type TrackTag } from '../lib/content';

  type Filter = '全部' | TrackTag;

  const filters: Filter[] = ['全部', ...TRACK_TAGS];

  let activeFilter = $state<Filter>('全部');
  let selectedId = $state('bangyou');

  function matchesFilter(track: Track, filter: Filter): boolean {
    return filter === '全部' || track.tags.includes(filter);
  }

  const visibleTracks = $derived(TRACKS.filter((track) => matchesFilter(track, activeFilter)));
  const selected = $derived(TRACKS.find((track) => track.id === selectedId) ?? TRACKS[0]);
  const beatSeconds = $derived((60 / selected.bpm).toFixed(3));

  const musicPerks = ['按实测 BPM 跟着摇', '时间戳歌词气泡', '专属配饰 / 表情彩蛋', '耳机 / 音符 / 随机池'];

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
    <div class="section-head">
      <h2 class="section-title">内置 {TRACKS.length} 首曲子</h2>
    </div>

    <ul class="perks">
      {#each musicPerks as perk (perk)}
        <li>
          <span class="perk-icon" aria-hidden="true"><Icon name="check" size={12} /></span>
          {perk}
        </li>
      {/each}
    </ul>

    <div class="music-layout">
      <div class="track-panel panel">
        <div class="track-top">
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
          <span class="track-count" aria-live="polite">
            {visibleTracks.length} 首
          </span>
        </div>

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
                <span class="track-dur">{track.duration}</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>

      <div class="track-detail panel" aria-live="polite">
        {#key selectedId}
          <div class="detail-body">
            <div class="detail-top">
              <span class="detail-icon" aria-hidden="true">
                <Icon name="music" size={20} />
              </span>
              <div class="bpm-meter" style={`--beat: ${beatSeconds}s`} title={`实测节拍：${selected.bpm} BPM`}>
                <span class="bpm-bars" aria-hidden="true">
                  <i></i><i></i><i></i><i></i>
                </span>
                <span class="bpm-text">{selected.bpm} BPM</span>
              </div>
            </div>

            <h3>{selected.title}</h3>
            <p class="detail-artist">{selected.artist} · {selected.duration}</p>

            <ul class="detail-tags">
              {#each selected.tags as tag (tag)}
                <li>{tag}</li>
              {/each}
            </ul>

            {#if selected.note}
              <p class="detail-note">{selected.note}</p>
            {:else}
              <p class="detail-note muted-note">实测 {selected.bpm} BPM，播放时会跟着拍子摇。</p>
            {/if}

            {#if selected.egg}
              <div class="egg-callout">
                <span class="egg-label">
                  <Icon name="sparkle" size={14} />
                  专属彩蛋
                </span>
                <strong>{selected.egg}</strong>
              </div>
            {/if}
          </div>
        {/key}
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
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    gap: 20px;
    margin: -22px 0 24px;
  }

  .perks::-webkit-scrollbar {
    display: none;
  }

  .perks li {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
    flex: none;
  }

  .perk-icon {
    display: grid;
    place-items: center;
    width: 19px;
    height: 19px;
    border-radius: 50%;
    background: var(--sage-soft);
    color: var(--sage);
    flex: none;
  }

  .music-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
    gap: 18px;
    align-items: stretch;
  }

  .track-panel {
    padding: 18px;
    display: flex;
    flex-direction: column;
  }

  .track-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
  }

  .track-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .filter-chip {
    padding: 4px 11px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--muted);
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
    transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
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
    flex: none;
    font-family: var(--font-mono);
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .track-list {
    display: grid;
    gap: 3px;
    max-height: 416px;
    overflow-y: auto;
    padding-right: 4px;
    overscroll-behavior: contain;
  }

  .track-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }

  .track-row:hover {
    background: var(--surface-2);
  }

  .track-row.active {
    background: var(--sage-soft);
    border-color: color-mix(in srgb, var(--sage) 36%, transparent);
  }

  .track-index {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    flex: none;
    width: 20px;
  }

  .track-row.active .track-index {
    color: var(--sage);
    font-weight: 700;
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
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .track-artist {
    font-size: 0.74rem;
    color: var(--muted);
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .track-egg {
    flex: none;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--gold-soft);
    color: var(--gold);
    font-size: 0.68rem;
    font-weight: 800;
    line-height: 1.5;
    white-space: nowrap;
  }

  .track-dur {
    flex: none;
    font-family: var(--font-mono);
    font-size: 0.74rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .track-detail {
    padding: 26px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    background: linear-gradient(160deg, var(--surface), var(--surface-2));
  }

  .detail-body {
    animation: detail-in 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  @keyframes detail-in {
    from {
      opacity: 0.45;
      transform: translateY(4px);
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
    width: 42px;
    height: 42px;
    border-radius: 12px;
    background: var(--gold-soft);
    color: var(--gold);
  }

  .bpm-meter {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
  }

  .bpm-bars {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 12px;
  }

  .bpm-bars i {
    display: block;
    width: 2.5px;
    height: 100%;
    border-radius: 999px;
    background: var(--sage);
    transform-origin: bottom;
    animation: beat-bar var(--beat, 0.5s) ease-in-out infinite alternate;
  }

  .bpm-bars i:nth-child(2) {
    animation-delay: -0.15s;
  }

  .bpm-bars i:nth-child(3) {
    animation-delay: -0.3s;
  }

  .bpm-bars i:nth-child(4) {
    animation-delay: -0.45s;
  }

  @keyframes beat-bar {
    from {
      transform: scaleY(0.32);
    }
    to {
      transform: scaleY(1);
    }
  }

  .bpm-text {
    font-family: var(--font-mono);
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--heading);
    font-variant-numeric: tabular-nums;
  }

  .track-detail h3 {
    margin-top: 20px;
    font-size: 1.38rem;
    font-weight: 800;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .detail-artist {
    margin-top: 6px;
    color: var(--muted);
    font-size: 0.88rem;
    font-variant-numeric: tabular-nums;
  }

  .detail-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 14px;
  }

  .detail-tags li {
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted);
    font-size: 0.74rem;
    font-weight: 700;
  }

  .detail-note {
    margin-top: 16px;
    color: var(--text);
    font-size: 0.92rem;
    line-height: 1.75;
  }

  .muted-note {
    color: var(--muted);
  }

  .egg-callout {
    margin-top: 18px;
    padding: 13px 15px;
    border-radius: 12px;
    background: var(--gold-soft);
    border: 1px solid color-mix(in srgb, var(--gold) 34%, transparent);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .egg-label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.74rem;
    font-weight: 800;
    color: var(--gold);
  }

  .egg-callout strong {
    font-size: 0.96rem;
    color: var(--heading);
  }

  @media (max-width: 900px) {
    .music-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .track-list {
      max-height: 340px;
    }
  }

  @media (max-width: 520px) {
    .track-panel {
      padding: 14px;
    }

    .track-detail {
      padding: 20px 18px;
    }

    .track-egg {
      display: none;
    }
  }
</style>
