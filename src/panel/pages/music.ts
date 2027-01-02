import type { QuickMusicMode, SettingsPanelModel } from '../../shared/types';
import type { MusicState, MusicTrackId } from '../../shared/music';
import {
  MUSIC_ERROR_TEXT,
  MUSIC_HEADPHONES_LABELS,
  MUSIC_LOOP_LABELS,
  MUSIC_RANDOM_POOL_DEFAULT,
  MUSIC_STATUS_LABELS,
  defaultMusicState,
  isTrackUnlocked,
  musicTrackById,
  nextHeadphonesMode,
  nextLoopMode,
  trackUnlockLabel,
  unlockedTracksCount,
  visibleTracksFor,
} from '../../shared/music';
import { bindSliderDebounced, el, setRangeFill, setPressed } from '../core/dom';
import { setPanelModel, state } from '../core/model';
import { invoke, invokeMusic } from '../core/invoke';
import { syncStatusChip } from './living';

const musicStatusChip = el<HTMLSpanElement>('musicStatus');
const musicNow = el<HTMLDivElement>('musicNow');
const musicNowTitle = el<HTMLElement>('musicNowTitle');
const musicNowArtist = el<HTMLSpanElement>('musicNowArtist');
const musicElapsed = el<HTMLSpanElement>('musicElapsed');
const musicDuration = el<HTMLSpanElement>('musicDuration');
const musicProgress = el<HTMLInputElement>('musicProgress');
const musicPlayButton = el<HTMLButtonElement>('musicPlay');
const musicPrevButton = el<HTMLButtonElement>('musicPrev');
const musicNextButton = el<HTMLButtonElement>('musicNext');
const musicNotesToggleButton = el<HTMLButtonElement>('musicNotesToggle');
const musicHoverButton = el<HTMLButtonElement>('musicHoverBtn');
const musicHeadphonesButton = el<HTMLButtonElement>('musicHeadphonesBtn');
const musicHeadphonesLabel = el<HTMLSpanElement>('musicHeadphonesLabel');
const quickMusicModeSeg = el<HTMLDivElement>('quickMusicModeSeg');
const quickMusicModeButtons: Record<QuickMusicMode, HTMLButtonElement> = {
  builtin: el<HTMLButtonElement>('quickMusicModeBuiltin'),
  media: el<HTMLButtonElement>('quickMusicModeMedia'),
};
const quickMusicModeHint = el<HTMLSpanElement>('quickMusicModeHint');
const musicRandomHint = el<HTMLSpanElement>('musicRandomHint');
const musicLoopButton = el<HTMLButtonElement>('musicLoop');
const musicMuteButton = el<HTMLButtonElement>('musicMute');
const musicVolumeSlider = el<HTMLInputElement>('musicVolume');
const musicVolumeValue = el<HTMLSpanElement>('musicVolumeValue');
const musicVolumeRow = musicVolumeSlider.closest('.music-volume-row') as HTMLDivElement;
const musicPlaylist = el<HTMLDivElement>('musicPlaylist');

const musicTrackRows = new Map<MusicTrackId, HTMLButtonElement>();
const musicPoolButtons = new Map<MusicTrackId, HTMLButtonElement>();
let musicState: MusicState | null = null;
let musicScrollTrackId: MusicTrackId | null = null;
let musicSeeking = false;
let renderedPlaylistKey = '';

const musicVolumeControl = bindSliderDebounced(musicVolumeSlider, {
  delay: 60,
  toPending: (value) => {
    const next = Math.min(100, Math.max(0, Math.round(value)));
    musicVolumeValue.textContent = `${next}%`;
    setRangeFill(musicVolumeSlider, next);
    return next;
  },
  normalizeFlush: (value) => Math.min(100, Math.max(0, Math.round(value))),
  commit: (volume) => invokeMusic({ type: 'music-volume', volume }),
});

/* ---------- Music page (incremental updates only: progress ticks never rebuild lists/focus) ---------- */

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function buildMusicPlaylist(unlockedTracks: readonly string[]): void {
  const visible = visibleTracksFor(unlockedTracks);
  renderedPlaylistKey = visible
    .map((track) => `${track.id}:${isTrackUnlocked(track.id, unlockedTracks) ? 1 : 0}`)
    .join(',');
  musicPlaylist.replaceChildren();
  musicTrackRows.clear();
  musicPoolButtons.clear();
  visible.forEach((track, index) => {
    const unlocked = isTrackUnlocked(track.id, unlockedTracks);
    const unlockLabel = !unlocked && track.unlock?.mode === 'milestone'
      ? trackUnlockLabel(track)
      : null;

    const item = document.createElement('div');
    item.className = unlocked ? 'music-track-item' : 'music-track-item is-locked';

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'music-track';
    row.dataset.trackId = track.id;
    row.dataset.locked = String(!unlocked);
    row.disabled = !unlocked;
    if (!unlocked) {
      row.setAttribute('aria-disabled', 'true');
      row.title = unlockLabel
        ? `${track.title} · ${track.artist}（${unlockLabel}）`
        : `${track.title} · ${track.artist}`;
    } else {
      row.title = `${track.title} · ${track.artist}`;
    }
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', 'false');

    const indexEl = document.createElement('span');
    indexEl.className = 'music-track-index';
    indexEl.textContent = String(index + 1);

    const copy = document.createElement('span');
    copy.className = 'music-track-copy';
    const titleRow = document.createElement('span');
    titleRow.className = 'music-track-title-row';
    if (!unlocked) {
      const lockIcon = document.createElement('span');
      lockIcon.className = 'music-track-lock';
      lockIcon.setAttribute('aria-hidden', 'true');
      lockIcon.innerHTML =
        '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="5" y="11" width="14" height="9.5" rx="2.2" />' +
        '<path d="M8 11V8a4 4 0 0 1 8 0v3" />' +
        '</svg>';
      titleRow.appendChild(lockIcon);
    }
    const title = document.createElement('strong');
    title.textContent = track.title;
    titleRow.appendChild(title);
    if (unlocked && track.rhythm) {
      const badge = document.createElement('span');
      badge.className = 'music-rhythm-badge';
      badge.textContent = '踩点律动';
      badge.title = '踩点律动';
      titleRow.appendChild(badge);
    }
    const subtitle = document.createElement('span');
    subtitle.textContent = !unlocked && unlockLabel ? unlockLabel : track.artist;
    copy.append(titleRow, subtitle);

    const bars = document.createElement('span');
    bars.className = 'music-track-bars';
    bars.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i += 1) bars.appendChild(document.createElement('i'));

    const duration = document.createElement('span');
    duration.className = 'music-track-duration';
    duration.textContent = formatClock(track.durationMs);

    row.append(indexEl, copy, bars, duration);
    row.addEventListener('click', () => {
      if (!musicState || !isTrackUnlocked(track.id, musicState.unlockedTracks)) return;
      if (musicState.trackId === track.id) invokeMusic({ type: 'music-toggle' });
      else invokeMusic({ type: 'music-select', trackId: track.id });
    });

    const poolBtn = document.createElement('button');
    poolBtn.type = 'button';
    poolBtn.className = 'music-pool-btn';
    poolBtn.dataset.trackId = track.id;
    poolBtn.disabled = !unlocked;
    poolBtn.setAttribute('aria-pressed', 'false');
    poolBtn.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4.5 7.5h3.2c1.4 0 2.3.8 3.1 2l2.4 3.5c.8 1.2 1.7 2 3.1 2h3.4" />' +
      '<path d="m17.3 12.4 2.5 2.6-2.5 2.6" />' +
      '<path d="M4.5 16.5h3.2c1.3 0 2.2-.7 3-1.8" />' +
      '<path d="M13.4 9.6c.8-1.3 1.6-2.1 3-2.1h3.2" />' +
      '<path d="m17.3 4.9 2.5 2.6-2.5 2.6" />' +
      '</svg>';
    poolBtn.addEventListener('click', () => {
      if (!musicState || !isTrackUnlocked(track.id, musicState.unlockedTracks)) return;
      const currentPool = musicState.randomPool ?? [];
      const enabled = !currentPool.includes(track.id);
      if (!enabled && currentPool.length <= 1) return;
      invokeMusic({ type: 'music-random-track', trackId: track.id, enabled });
    });

    item.append(row, poolBtn);
    musicPlaylist.appendChild(item);
    musicTrackRows.set(track.id, row);
    musicPoolButtons.set(track.id, poolBtn);
  });
}

let lastMusicMetaSig = '';
let lastDurationText = '';
let lastElapsedText = '';
let lastProgressMax = '';

export function applyMusic(next: MusicState): void {
  const unlockedTracks = Array.isArray(next.unlockedTracks) ? next.unlockedTracks : [];
  musicState = { ...next, unlockedTracks };
  if (state.settings) {
    const updated: SettingsPanelModel = {
      ...state.settings,
      music: musicState,
      unlockedTracks: [...unlockedTracks],
    };
    setPanelModel(updated);
    syncStatusChip(updated);
  }
  const track = musicTrackById(next.trackId);
  const durationMs = next.durationMs > 0 ? next.durationMs : track.durationMs;
  const maxMs = Math.max(1000, Math.floor(durationMs / 1000) * 1000);
  const maxStr = String(maxMs);
  if (lastProgressMax !== maxStr) {
    lastProgressMax = maxStr;
    musicProgress.max = maxStr;
  }
  const durText = formatClock(durationMs);
  if (lastDurationText !== durText) {
    lastDurationText = durText;
    musicDuration.textContent = durText;
  }
  if (!musicSeeking) {
    const position = Math.min(durationMs, Math.max(0, next.positionMs));
    musicProgress.value = String(Math.min(maxMs, Math.round(position)));
    const elapsedText = formatClock(position);
    if (lastElapsedText !== elapsedText) {
      lastElapsedText = elapsedText;
      musicElapsed.textContent = elapsedText;
    }
    setRangeFill(musicProgress, (position / Math.max(1, durationMs)) * 100);
  }

  const poolRaw = Array.isArray(next.randomPool) ? next.randomPool.join(',') : '';
  const unlockedRaw = unlockedTracks.join(',');
  const metaSig = `${next.trackId}|${next.status}|${next.loop}|${next.muted ? 1 : 0}|${next.volume}|${poolRaw}|${unlockedRaw}`;
  if (metaSig === lastMusicMetaSig && renderedPlaylistKey !== '') {
    return;
  }
  lastMusicMetaSig = metaSig;

  const nextKey = visibleTracksFor(unlockedTracks)
    .map((t) => `${t.id}:${isTrackUnlocked(t.id, unlockedTracks) ? 1 : 0}`)
    .join(',');
  if (renderedPlaylistKey !== nextKey) {
    buildMusicPlaylist(unlockedTracks);
  }
  musicNow.dataset.playing = String(next.status === 'playing');
  musicNow.dataset.error = String(next.status === 'error');
  musicStatusChip.dataset.status = next.status;
  const statusText = MUSIC_STATUS_LABELS[next.status] ?? MUSIC_STATUS_LABELS.idle;
  if (musicStatusChip.textContent !== statusText) musicStatusChip.textContent = statusText;
  if (musicNowTitle.textContent !== track.title) musicNowTitle.textContent = track.title;
  const subtitle = next.status === 'error' ? MUSIC_ERROR_TEXT : track.artist;
  if (musicNowArtist.textContent !== subtitle) musicNowArtist.textContent = subtitle;

  const active = next.status === 'playing' || next.status === 'loading';
  musicPlayButton.dataset.playing = String(active);
  const playLabel = active ? '暂停' : '播放';
  musicPlayButton.setAttribute('aria-label', playLabel);
  musicPlayButton.title = playLabel;

  musicLoopButton.dataset.loop = next.loop;
  const loopLabel = MUSIC_LOOP_LABELS[next.loop];
  musicLoopButton.setAttribute('aria-label', `循环模式：${loopLabel}`);
  musicLoopButton.title = `点击切换循环模式（当前：${loopLabel}）`;

  setPressed(musicMuteButton, next.muted);
  const muteLabel = next.muted ? '取消静音' : '静音';
  musicMuteButton.setAttribute('aria-label', muteLabel);
  musicMuteButton.title = muteLabel;
  musicVolumeRow.dataset.muted = String(next.muted);

  if (!musicVolumeControl.isPending()) {
    musicVolumeSlider.value = String(next.volume);
    musicVolumeValue.textContent = `${next.volume}%`;
    setRangeFill(musicVolumeSlider, next.volume);
  }

  musicProgress.disabled = next.status === 'error';

  const pool = Array.isArray(next.randomPool) && next.randomPool.length > 0
    ? next.randomPool.filter((id) => isTrackUnlocked(id, unlockedTracks))
    : MUSIC_RANDOM_POOL_DEFAULT.filter((id) => isTrackUnlocked(id, unlockedTracks));
  const playableTotal = unlockedTracksCount(unlockedTracks);
  const poolHint = `小按钮随机范围 ${pool.length}/${playableTotal}`;
  if (musicRandomHint.textContent !== poolHint) musicRandomHint.textContent = poolHint;

  if (musicScrollTrackId !== next.trackId) {
    musicScrollTrackId = next.trackId;
    musicTrackRows.get(next.trackId)?.scrollIntoView({ block: 'nearest' });
  }
  const poolSet = new Set(pool);
  for (const [id, row] of musicTrackRows) {
    const unlocked = isTrackUnlocked(id, unlockedTracks);
    const selected = unlocked && id === next.trackId;
    const meta = musicTrackById(id);
    const unlockLabel = !unlocked && meta.unlock?.mode === 'milestone'
      ? trackUnlockLabel(meta)
      : null;
    row.disabled = !unlocked;
    row.dataset.locked = String(!unlocked);
    row.setAttribute('aria-selected', String(selected));
    row.dataset.playing = String(selected && next.status === 'playing');
    if (!unlocked) {
      row.setAttribute('aria-disabled', 'true');
      row.setAttribute('aria-label', `${meta.title}（${unlockLabel ?? '未解锁'}）`);
      row.title = unlockLabel
        ? `${meta.title} · ${meta.artist}（${unlockLabel}）`
        : `${meta.title} · ${meta.artist}（未解锁）`;
    } else {
      row.removeAttribute('aria-disabled');
      row.setAttribute('aria-label', `${selected ? '当前曲目' : '播放'}：${meta.title} — ${meta.artist}`);
      row.title = selected
        ? `当前曲目：${meta.title}（点击${next.status === 'playing' ? '暂停' : '播放'}）`
        : `点击切歌：${meta.title}`;
    }
    const poolBtn = musicPoolButtons.get(id);
    if (poolBtn) {
      if (!unlocked) {
        poolBtn.disabled = true;
        poolBtn.setAttribute('aria-pressed', 'false');
        poolBtn.setAttribute('aria-label', `${meta.title}：未解锁，暂不可加入随机范围`);
        poolBtn.title = unlockLabel ? `${unlockLabel}后可加入随机范围` : '未解锁';
        continue;
      }
      const inPool = poolSet.has(id);
      const isLast = inPool && pool.length <= 1;
      poolBtn.setAttribute('aria-pressed', String(inPool));
      poolBtn.disabled = isLast;
      poolBtn.setAttribute(
        'aria-label',
        `${meta.title}：${inPool ? '已纳入小音乐按钮随机范围' : '未纳入小音乐按钮随机范围'}`,
      );
      poolBtn.title = isLast
        ? '小按钮随机范围至少保留 1 首曲目'
        : inPool
          ? '已纳入小音乐按钮随机范围（点击移出）'
          : '未纳入小音乐按钮随机范围（点击加入）';
    }
  }
}

export function syncMusic(next: SettingsPanelModel): void {
  setPressed(musicNotesToggleButton, next.musicNotes);
  musicNotesToggleButton.setAttribute(
    'aria-label',
    `播放时冒出音符：${next.musicNotes ? '开启' : '关闭'}`,
  );
  musicNotesToggleButton.title = next.musicNotes
    ? '播放音乐时在猪身上冒出音符特效（点击关闭）'
    : '播放音乐时在猪身上冒出音符特效（默认关闭，点击开启）';
  setPressed(musicHoverButton, next.musicQuickHover);
  musicHoverButton.setAttribute(
    'aria-label',
    `悬停显示随机播放按钮：${next.musicQuickHover ? '开启' : '关闭'}`,
  );
  musicHoverButton.title = next.musicQuickHover
    ? '悬停小猪时显示顶部随机播放音乐按钮（点击关闭）'
    : '悬停小猪时不显示顶部随机播放音乐按钮（点击开启）';
  const mediaKeysSupported = next.mediaKeysSupported === true;
  const quickMusicMode: QuickMusicMode = mediaKeysSupported ? next.quickMusicMode : 'builtin';
  quickMusicModeSeg.dataset.disabled = String(!mediaKeysSupported);
  quickMusicModeHint.hidden = mediaKeysSupported;
  for (const mode of Object.keys(quickMusicModeButtons) as QuickMusicMode[]) {
    const button = quickMusicModeButtons[mode];
    button.disabled = !mediaKeysSupported;
    button.setAttribute('aria-pressed', String(quickMusicMode === mode));
    button.title =
      mode === 'media' && !mediaKeysSupported
        ? '系统媒体键暂不支持当前平台（仅 Windows）'
        : mode === 'media'
          ? '顶部按钮发送上一首 / 播放暂停 / 下一首系统媒体键'
          : '顶部按钮随机播放内置曲库';
  }
  musicHeadphonesButton.dataset.mode = next.musicHeadphones;
  const hpLabel = MUSIC_HEADPHONES_LABELS[next.musicHeadphones];
  if (musicHeadphonesLabel.textContent !== hpLabel) musicHeadphonesLabel.textContent = hpLabel;
  musicHeadphonesButton.setAttribute('aria-label', `耳机：${hpLabel}`);
  musicHeadphonesButton.title =
    next.musicHeadphones === 'always'
      ? '耳机：常戴（点击切换为关闭）'
      : next.musicHeadphones === 'off'
        ? '耳机：关闭（点击切换为播放时佩戴）'
        : '耳机：播放音乐时佩戴（点击切换为常戴）';
}

export function prepareMusicContent(): void {
  buildMusicPlaylist([]);
  applyMusic(defaultMusicState());
}

export function initMusic(): void {
  musicPlayButton.addEventListener('click', () => invokeMusic({ type: 'music-toggle' }));
  musicPrevButton.addEventListener('click', () => invokeMusic({ type: 'music-prev' }));
  musicNextButton.addEventListener('click', () => invokeMusic({ type: 'music-next' }));
  musicMuteButton.addEventListener('click', () => invokeMusic({ type: 'music-toggle-mute' }));
  musicNotesToggleButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-music-notes', enabled: !state.settings.musicNotes });
  });
  musicHoverButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-music-quick-hover', enabled: !state.settings.musicQuickHover });
  });
  for (const mode of Object.keys(quickMusicModeButtons) as QuickMusicMode[]) {
    quickMusicModeButtons[mode].addEventListener('click', () => {
      if (
        !state.settings ||
        !state.settings.mediaKeysSupported ||
        state.settings.quickMusicMode === mode
      ) {
        return;
      }
      invoke({ type: 'set-quick-music-mode', mode });
    });
  }
  musicHeadphonesButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({
      type: 'set-music-headphones',
      mode: nextHeadphonesMode(state.settings.musicHeadphones),
    });
  });
  musicLoopButton.addEventListener('click', () => {
    invokeMusic({ type: 'music-loop', loop: nextLoopMode(musicState?.loop ?? 'list') });
  });
  musicProgress.addEventListener('pointerdown', () => {
    musicSeeking = true;
  });
  musicProgress.addEventListener('input', () => {
    musicSeeking = true;
    const value = Number(musicProgress.value);
    if (!musicState) return;
    const track = musicTrackById(musicState.trackId);
    const durationMs = musicState.durationMs > 0 ? musicState.durationMs : track.durationMs;
    musicElapsed.textContent = formatClock(value);
    setRangeFill(musicProgress, (value / Math.max(1, durationMs)) * 100);
  });
  musicProgress.addEventListener('change', () => {
    const positionMs = Math.max(0, Math.round(Number(musicProgress.value)));
    musicSeeking = false;
    invokeMusic({ type: 'music-seek', positionMs });
  });
  musicProgress.addEventListener('blur', () => {
    musicSeeking = false;
  });
}
