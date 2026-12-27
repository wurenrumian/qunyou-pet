import type { MenuItemConstructorOptions } from 'electron';
import {
  MUSIC_LOOP_LABELS,
  MUSIC_LOOP_MODES,
  MUSIC_STATUS_LABELS,
  MUSIC_TRACKS,
  musicTrackById,
  type MusicLoopMode,
  type MusicState,
  type MusicTrackId,
} from '../shared/music';

export interface TrayMenuActions {
  onShow: () => void;
  onQuit: () => void;
  isAutoStartEnabled: () => boolean;
  setAutoStartEnabled: (enabled: boolean) => boolean;
  isLockScreenActive: () => boolean;
  setLockScreenActive: (enabled: boolean) => void;
  getMusicState: () => MusicState;
  onMusicToggle: () => void;
  onMusicPrev: () => void;
  onMusicNext: () => void;
  onMusicSelect: (trackId: MusicTrackId) => void;
  onMusicLoop: (loop: MusicLoopMode) => void;
}

/** Pure tray context-menu template so the music submenu can be verified without OS clicks. */
export function buildTrayTemplate(
  options: TrayMenuActions,
  requestRefresh: () => void = () => {},
): MenuItemConstructorOptions[] {
  const music = options.getMusicState();
  const current = musicTrackById(music.trackId);
  const playing = music.status === 'playing' || music.status === 'loading';
  const musicMenu: MenuItemConstructorOptions = {
    label: '音乐',
    submenu: [
      {
        label: `${MUSIC_STATUS_LABELS[music.status]}：${current.title} — ${current.artist}`,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: playing ? '暂停' : '播放',
        click: () => {
          options.onMusicToggle();
          requestRefresh();
        },
      },
      {
        label: '上一首',
        click: () => {
          options.onMusicPrev();
          requestRefresh();
        },
      },
      {
        label: '下一首',
        click: () => {
          options.onMusicNext();
          requestRefresh();
        },
      },
      { type: 'separator' },
      ...MUSIC_TRACKS.map(
        (track): MenuItemConstructorOptions => ({
          label: `${track.title} — ${track.artist}`,
          type: 'checkbox',
          checked: track.id === music.trackId,
          click: () => {
            options.onMusicSelect(track.id);
            requestRefresh();
          },
        }),
      ),
      { type: 'separator' },
      {
        label: `循环：${MUSIC_LOOP_LABELS[music.loop]}`,
        submenu: MUSIC_LOOP_MODES.map(
          (mode): MenuItemConstructorOptions => ({
            label: MUSIC_LOOP_LABELS[mode],
            type: 'radio',
            checked: music.loop === mode,
            click: () => {
              options.onMusicLoop(mode);
              requestRefresh();
            },
          }),
        ),
      },
    ],
  };

  return [
    { label: '显示', click: () => options.onShow() },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: options.isAutoStartEnabled(),
      click: (item) => {
        options.setAutoStartEnabled(item.checked);
        requestRefresh();
      },
    },
    {
      label: '猪猪锁屏',
      type: 'checkbox',
      checked: options.isLockScreenActive(),
      click: (item) => {
        options.setLockScreenActive(item.checked);
        requestRefresh();
      },
    },
    musicMenu,
    { type: 'separator' },
    { label: '退出', click: () => options.onQuit() },
  ];
}
