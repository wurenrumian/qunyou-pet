import type { MenuItemConstructorOptions } from 'electron';
import {
  MUSIC_LOOP_LABELS,
  MUSIC_LOOP_MODES,
  MUSIC_STATUS_LABELS,
  isTrackUnlocked,
  musicTrackById,
  trackUnlockLabel,
  visibleTracksFor,
  type MusicLoopMode,
  type MusicState,
  type MusicTrackId,
} from '../shared/music';
import type { SaveSlotId, SaveSlotSummary } from '../shared/types';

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
  getAccessoryCount: () => number;
  onRandomizeStyle: () => void;
  onRandomizeAccessories: () => void;
  onRandomizeExpression: () => void;
  onClearAccessories: () => void;
  getSaveSlots: () => SaveSlotSummary[];
  onSwitchSaveSlot: (slotId: SaveSlotId) => void;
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
      ...visibleTracksFor(music.unlockedTracks).map((track): MenuItemConstructorOptions => {
        const unlocked = isTrackUnlocked(track.id, music.unlockedTracks);
        if (!unlocked) {
          const hint = trackUnlockLabel(track);
          return {
            label: hint ? `🔒 ${track.title} — ${hint}` : `🔒 ${track.title}`,
            enabled: false,
          };
        }
        return {
          label: `${track.title} — ${track.artist}`,
          type: 'checkbox',
          checked: track.id === music.trackId,
          click: () => {
            if (!isTrackUnlocked(track.id, options.getMusicState().unlockedTracks)) return;
            options.onMusicSelect(track.id);
            requestRefresh();
          },
        };
      }),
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

  const styleMenu: MenuItemConstructorOptions = {
    label: '换装与表情',
    submenu: [
      {
        label: '随机服饰与表情',
        click: () => {
          options.onRandomizeStyle();
          requestRefresh();
        },
      },
      {
        label: '随机服饰',
        click: () => {
          options.onRandomizeAccessories();
          requestRefresh();
        },
      },
      {
        label: '随机表情',
        click: () => {
          options.onRandomizeExpression();
          requestRefresh();
        },
      },
      { type: 'separator' },
      {
        label: '清空服饰',
        enabled: options.getAccessoryCount() > 0,
        click: () => {
          options.onClearAccessories();
          requestRefresh();
        },
      },
    ],
  };

  const savesMenu: MenuItemConstructorOptions = {
    label: '存档槽',
    submenu: options.getSaveSlots().map(
      (slot): MenuItemConstructorOptions => ({
        label: slot.occupied
          ? `${slot.slotId}. ${slot.name}${slot.summary ? `（Lv.${slot.summary.level}）` : ''}`
          : `${slot.slotId}. 空槽位（新建）`,
        type: 'radio',
        checked: slot.active,
        click: () => {
          options.onSwitchSaveSlot(slot.slotId);
          requestRefresh();
        },
      }),
    ),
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
    savesMenu,
    musicMenu,
    styleMenu,
    { type: 'separator' },
    { label: '退出', click: () => options.onQuit() },
  ];
}
