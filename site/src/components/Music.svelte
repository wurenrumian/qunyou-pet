<script lang="ts">
  import { TRACKS } from '../lib/content';
</script>

<section class="section" id="music">
  <div class="container">
    <div class="section-head">
      <h2 class="section-title">内置 {TRACKS.length} 首曲子</h2>
      <p class="section-lead">
        每首都按实测 BPM 跟着拍子摇；带彩蛋的曲目还会自动换装、换表情或冒气泡。
      </p>
    </div>

    <ul class="track-grid">
      {#each TRACKS as track (track.id)}
        <li class="track-row panel">
          <div class="track-main">
            <h3>{track.title}</h3>
            <p>{track.artist}</p>
          </div>
          {#if track.egg}
            <span class="track-egg">{track.egg}</span>
          {/if}
        </li>
      {/each}
    </ul>
  </div>
</section>

<style>
  .track-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .track-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 14px 18px;
  }

  .track-main {
    min-width: 0;
  }

  .track-row h3 {
    font-size: 0.98rem;
    font-weight: 700;
  }

  .track-row p {
    margin-top: 2px;
    color: var(--muted);
    font-size: 0.82rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .track-egg {
    flex: none;
    max-width: 45%;
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--gold-soft);
    color: var(--gold);
    font-size: 0.74rem;
    font-weight: 600;
    line-height: 1.5;
  }

  @media (max-width: 840px) {
    .track-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
