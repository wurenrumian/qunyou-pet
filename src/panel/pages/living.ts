import type { FollowKeyboardStyle, SettingsPanelModel, SaveSlotId, SaveSlotSummary, UpdateStatus } from '../../shared/types';
import {
  EDGE_PEEK_SCALE_MAX,
  EDGE_PEEK_SCALE_MIN,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  SAVE_SLOT_NAME_MAX,
  isFollowKeyboardStyle,
} from '../../shared/types';
import { ACCESSORY_IDS, ACCESSORY_META, type AccessoryId } from '../../shared/accessories';
import { EXPRESSION_META } from '../../shared/expressions';
import {
  bindSliderDebounced,
  el,
  setRangeFill,
  setSegmented,
  setSwitch,
} from '../core/dom';
import { state } from '../core/model';
import { api, invoke, invokeNow } from '../core/invoke';
import { triggerRandomExpression } from './interact-expression';

const statusChip = el<HTMLSpanElement>('statusChip');
const autoStartButton = el<HTMLButtonElement>('autoStart');
const autoWalkButton = el<HTMLButtonElement>('autoWalk');
const followClickButton = el<HTMLButtonElement>('followClick');
const followKeyboardButton = el<HTMLButtonElement>('followKeyboard');
const kbStyleRow = el<HTMLDivElement>('kbStyleRow');
const kbStyleButtons = new Map<FollowKeyboardStyle, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('[data-kb-style]').forEach((button) => {
  const style = button.dataset.kbStyle;
  if (isFollowKeyboardStyle(style)) kbStyleButtons.set(style, button);
});
type ThemeChoice = 'system' | 'light' | 'dark';
const themeButtons = new Map<ThemeChoice, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('[data-theme-pref]').forEach((button) => {
  const pref = button.dataset.themePref;
  if (pref === 'system' || pref === 'light' || pref === 'dark') themeButtons.set(pref, button);
});
const themeHint = el<HTMLSpanElement>('themeHint');
const THEME_HINT_TEXT: Record<ThemeChoice, string> = {
  system: '跟随系统',
  light: '浅色模式',
  dark: '深色模式',
};
const mirrorButton = el<HTMLButtonElement>('mirror');
const petScaleSlider = el<HTMLInputElement>('petScale');
const petScaleValue = el<HTMLSpanElement>('petScaleValue');
const edgePeekScaleSlider = el<HTMLInputElement>('edgePeekScale');
const edgePeekScaleValue = el<HTMLSpanElement>('edgePeekScaleValue');
const dockMotionButton = el<HTMLButtonElement>('dockMotion');
const dockBubbleButton = el<HTMLButtonElement>('dockBubble');
const accessoryPicker = el<HTMLDivElement>('accessoryPicker');
const accessoryCount = el<HTMLSpanElement>('accessoryCount');
const accessoryRandomBtn = el<HTMLButtonElement>('accessoryRandomBtn');
const accessoryRandomExprBtn = el<HTMLButtonElement>('accessoryRandomExprBtn');
const accessoryRandomStyleBtn = el<HTMLButtonElement>('accessoryRandomStyleBtn');
const accessoryClearBtn = el<HTMLButtonElement>('accessoryClearBtn');
const accessoryChips = new Map<AccessoryId, HTMLButtonElement>();
type LivingPane = 'appearance' | 'accessory' | 'behavior' | 'saves' | 'misc';
const LIVING_PANES: readonly LivingPane[] = ['appearance', 'accessory', 'behavior', 'saves', 'misc'];
const livingPaneButtons: Partial<Record<LivingPane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.living-tab[data-living-pane]').forEach((button) => {
  const pane = button.dataset.livingPane;
  if (
    pane === 'appearance' ||
    pane === 'accessory' ||
    pane === 'behavior' ||
    pane === 'saves' ||
    pane === 'misc'
  ) {
    livingPaneButtons[pane] = button;
  }
});
const livingPanes: Record<LivingPane, HTMLElement> = {
  appearance: el<HTMLElement>('livingAppearancePanel'),
  accessory: el<HTMLElement>('livingAccessoryPanel'),
  behavior: el<HTMLElement>('livingBehaviorPanel'),
  saves: el<HTMLElement>('livingSavesPanel'),
  misc: el<HTMLElement>('livingMiscPanel'),
};
const ACCESSORY_ICON_SVG: Record<AccessoryId, string> = {
  halo:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<ellipse cx="12" cy="7.4" rx="7" ry="2.5" />' +
    '<path d="M7.6 13.4c.6 3 2.8 4.8 6.8 4.8" />' +
    '<path d="M19 3.2v2.4M17.8 4.4h2.4" />' +
    '</svg>',
  wings:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M11.4 12.8C8.8 11.4 6 8.8 3.6 5.4c.2 3.2 1.6 5.8 4 7.6c1.2 1 2.6 1.8 3.8 2.2z" />' +
    '<path d="M12.6 12.8c2.6-1.4 5.4-4 7.8-7.4c-.2 3.2-1.6 5.8-4 7.6c-1.2 1-2.6 1.8-3.8 2.2z" />' +
    '</svg>',
  sunglasses:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="7.4" cy="12" r="3.6" />' +
    '<circle cx="16.6" cy="12" r="3.6" />' +
    '<path d="M11 12c.4-.8 1-1.2 2-1.2s1.6.4 2 1.2" />' +
    '<path d="M3.8 11.4 2 10M20.2 11.4 22 10" />' +
    '</svg>',
  scarf:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 7.4c2.6 1.4 5.4 1.4 8 0s5.4-1.4 8 0" />' +
    '<path d="M4.4 11.2c2.4 1.2 4.8 1.2 7.2 0s5-1.2 7.4 0" />' +
    '<path d="M8.8 13.2v5.6M12 12.6v5.8" />' +
    '<path d="M8.8 19.4v1.4M12 19v1.6" />' +
    '</svg>',
  guitar:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M9.2 18V6.6l8.8-1.7v10.9" />' +
    '<circle cx="6.7" cy="18" r="2.4" />' +
    '<circle cx="15.5" cy="15.8" r="2.4" />' +
    '</svg>',
  jersey24:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3.2" y="4.5" width="17.6" height="15" rx="3.4" />' +
    '<path d="M6.8 9.8c0-1.1.9-1.8 2-1.8s2 .7 2 1.7c0 1.4-2.1 2.2-4 4.3h4.2" />' +
    '<path d="M16.6 14V8l-3.4 4.4h4.4" />' +
    '</svg>',
  cards:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="4.2" y="5.6" width="9.8" height="13.4" rx="1.6" transform="rotate(-10 9.1 12.3)" />' +
    '<path d="M14.4 5.2l4.4 1.2a1.5 1.5 0 0 1 1.1 1.9l-2.8 10.4a1.5 1.5 0 0 1-1.9 1.1l-1.9-.5" />' +
    '<path d="M9.6 10.2l1.5 2.1-1.5 2.1-1.5-2.1z" />' +
    '</svg>',
  mic:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="8.6" y="3.2" width="6.8" height="9.4" rx="2.2" />' +
    '<path d="M9.6 6.4h4.8M9.6 9.4h4.8" />' +
    '<path d="M6.4 9.2v1.2a5.6 5.6 0 0 0 11.2 0V9.2" />' +
    '<path d="M12 16v4.6M8.2 20.6h7.6" />' +
    '</svg>',
  rbcap:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4.2 15.2a7.2 7.2 0 0 1 14.3-.6" />' +
    '<path d="M4 15.2h15.8c1 0 1.4.8 1 1.5-.6 1.1-2.5 1.7-5.6 1.7H6.2a2.2 2.2 0 0 1-2.2-2.2v-1z" />' +
    '<path d="M11.4 7.6v.6M8.2 12.6a3.4 3.4 0 0 1 5.6 0" />' +
    '</svg>',
  caishenhat:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6.4 15.6c0-4.4 2.5-7.4 5.6-7.4s5.6 3 5.6 7.4" />' +
    '<path d="M5.4 15.6h13.2v2.2H5.4z" />' +
    '<path d="M5.6 13.8l-3.6-.8v2.6l3.4-.3M18.4 13.8l3.6-.8v2.6l-3.4-.3" />' +
    '<path d="M9.6 12.2c1.1.8 3.7.8 4.8 0" />' +
    '<circle cx="12" cy="7.4" r="1.1" />' +
    '</svg>',
  fusticker:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 2.6L21.4 12 12 21.4 2.6 12z" />' +
    '<text x="12" y="12.6" text-anchor="middle" dominant-baseline="central" fill="currentColor" stroke="none" font-size="9.5" font-weight="800" font-family="KaiTi, STKaiti, Microsoft YaHei, serif">福</text>' +
    '</svg>',
  piggybank:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3.2" y="9.4" width="17.6" height="5.2" rx="2.6" />' +
    '<path d="M7.4 12h9.2" />' +
    '<circle cx="15.4" cy="6.2" r="2.4" />' +
    '</svg>',
  chefhat:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7.2 11.9c-1.5 0-2.7-1.1-2.7-2.5 0-1.3.9-2.3 2.2-2.5C7 5.2 8.4 4.2 10 4.2c.5 0 1 .1 1.4.3.5-.8 1.4-1.3 2.4-1.3 1.5 0 2.7 1.2 2.7 2.7 1.1.2 1.9 1.2 1.9 2.3 0 1.4-1.1 2.5-2.5 2.5" />' +
    '<path d="M7.2 11.9h9.4v5.4a1.2 1.2 0 0 1-1.2 1.2H8.4a1.2 1.2 0 0 1-1.2-1.2z" />' +
    '<path d="M10 14v1.8M12.4 13.8v2.2M14.8 14v1.8" />' +
    '</svg>',
  tophat:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7.6 4.4h8.8l1 11.2H6.6z" />' +
    '<path d="M4.2 16.4c0 1.2 3.5 2.2 7.8 2.2s7.8-1 7.8-2.2c0-.9-2-1.6-4.8-1.8H9c-2.8.2-4.8.9-4.8 1.8z" />' +
    '<path d="M6.8 12.4h10.4" />' +
    '<rect x="10.7" y="11.3" width="2.6" height="2.2" rx="0.5" />' +
    '</svg>',
};
const penPig = el<HTMLElement | null>('penPig');
const versionText = el<HTMLSpanElement>('versionText');
const quitAppButton = el<HTMLButtonElement>('quitApp');
const repoLinkButton = el<HTMLButtonElement>('repoLinkBtn');
const starRepoButton = el<HTMLButtonElement>('starRepoBtn');
const checkUpdateButton = el<HTMLButtonElement>('checkUpdateBtn');
const autoUpdateButton = el<HTMLButtonElement>('autoUpdateBtn');
const updateToast = el<HTMLDivElement>('updateToast');

const petScaleControl = bindSliderDebounced(petScaleSlider, {
  delay: 50,
  toPending: (scale) => {
    petScaleValue.textContent = `${scale}%`;
    setRangeFill(petScaleSlider, ((scale - PET_SCALE_MIN) / (PET_SCALE_MAX - PET_SCALE_MIN)) * 100);
    return scale;
  },
  commit: (scale) => {
    if (state.settings && state.settings.petScale === scale) return;
    invoke({ type: 'set-pet-scale', scale });
  },
  retryDelay: 40,
  retryWhile: () => state.busy,
});

const edgePeekScaleControl = bindSliderDebounced(edgePeekScaleSlider, {
  delay: 50,
  toPending: (scale) => {
    edgePeekScaleValue.textContent = `${scale}%`;
    setRangeFill(
      edgePeekScaleSlider,
      ((scale - EDGE_PEEK_SCALE_MIN) / (EDGE_PEEK_SCALE_MAX - EDGE_PEEK_SCALE_MIN)) * 100,
    );
    return scale;
  },
  commit: (scale) => {
    if (state.settings && state.settings.edgePeekScale === scale) return;
    invoke({ type: 'set-edge-peek-scale', scale });
  },
  retryDelay: 40,
  retryWhile: () => state.busy,
});

export function pulsePig(): void {
  if (!penPig) return;
  penPig.classList.remove('is-nudged');
  void penPig.offsetWidth;
  penPig.classList.add('is-nudged');
}

export function syncStatusChip(next: SettingsPanelModel): void {
  const sleeping = next.items.find((item) => item.kind === 'sleep')?.active;
  const dancing = next.items.find(
    (item) => item.kind === 'action' && item.action === 'dance',
  )?.active;
  const playingMusic = next.music.status === 'playing';
  statusChip.textContent = sleeping
    ? '打盹中'
    : dancing
      ? '蹦迪中'
      : next.lockScreen
        ? '锁屏中'
        : playingMusic
          ? '听歌中'
          : next.edgeDocked
            ? '探头中'
            : '发呆中';
}

export function syncLiving(next: SettingsPanelModel): void {
  setSwitch(autoStartButton, next.autoStart);
  setSwitch(autoWalkButton, next.autoWalk);
  autoUpdateButton.setAttribute('aria-pressed', String(next.autoCheckUpdate));
  autoUpdateButton.title = next.autoCheckUpdate
    ? '自动检查更新：开（启动后与每 6 小时检查一次）'
    : '自动检查更新：关（点击开启）';
  setSwitch(followClickButton, next.followClick);
  setSwitch(followKeyboardButton, next.followKeyboard);
  kbStyleRow.dataset.disabled = String(!next.followKeyboard);
  setSegmented(kbStyleButtons, next.followKeyboardStyle, !next.followKeyboard);
  setSegmented(themeButtons, next.themePreference);
  themeHint.textContent = THEME_HINT_TEXT[next.themePreference];
  setSwitch(mirrorButton, next.mirror);
  setSwitch(dockMotionButton, next.dockMotionEnabled);
  setSwitch(dockBubbleButton, next.dockBubbleEnabled);
  if (!petScaleControl.isPending()) {
    petScaleSlider.value = String(next.petScale);
    petScaleValue.textContent = `${next.petScale}%`;
    setRangeFill(
      petScaleSlider,
      ((next.petScale - PET_SCALE_MIN) / (PET_SCALE_MAX - PET_SCALE_MIN)) * 100,
    );
  }
  if (!edgePeekScaleControl.isPending()) {
    edgePeekScaleSlider.value = String(next.edgePeekScale);
    edgePeekScaleValue.textContent = `${next.edgePeekScale}%`;
    setRangeFill(
      edgePeekScaleSlider,
      ((next.edgePeekScale - EDGE_PEEK_SCALE_MIN) /
        (EDGE_PEEK_SCALE_MAX - EDGE_PEEK_SCALE_MIN)) *
        100,
    );
  }
  for (const [id, chip] of accessoryChips) {
    const meta = ACCESSORY_META[id];
    const selected = next.accessories.includes(id);
    chip.setAttribute('aria-pressed', String(selected));
    chip.setAttribute('aria-label', `${meta.label}：${meta.hint}`);
    chip.title = `${meta.label}：${meta.hint}${selected ? '（点击摘下）' : '（点击佩戴）'}`;
  }
  const hasAccessories = next.accessories.length > 0;
  accessoryCount.textContent = hasAccessories
    ? `已戴 ${next.accessories.length}/${ACCESSORY_IDS.length}`
    : '未佩戴';
  accessoryCount.classList.toggle('has-active', hasAccessories);
  accessoryClearBtn.disabled = !hasAccessories;
  accessoryClearBtn.title = hasAccessories ? '摘下全部手动饰品' : '当前未佩戴手动饰品';
  const sleepingNow = next.items.some((item) => item.kind === 'sleep' && item.active === true);
  accessoryRandomExprBtn.title = sleepingNow
    ? '小猪正在睡觉，叫醒后可试看表情'
    : '随机试看一个小猪表情';
  accessoryRandomStyleBtn.title = sleepingNow
    ? '随机搭配饰品（小猪叫醒后同时切换表情）'
    : '同时随机搭配饰品并切换一个表情';
  penPig?.classList.toggle('is-mirrored', next.mirror);
  versionText.textContent = `群友 v${next.version}`;
  syncSavesUi(next);
}

function toggleAccessory(id: AccessoryId): void {
  if (state.busy || !state.settings) return;
  invoke({ type: 'set-accessory', id, enabled: !state.settings.accessories.includes(id) });
}

const ACCESSORY_GROUPS: readonly { title: string; ids: readonly AccessoryId[] }[] = [
  { title: '头饰与帽子', ids: ['halo', 'rbcap', 'caishenhat', 'chefhat', 'tophat'] },
  { title: '穿戴与印记', ids: ['sunglasses', 'scarf', 'wings', 'jersey24', 'fusticker', 'piggybank'] },
  { title: '手持道具', ids: ['guitar', 'cards', 'mic'] },
];

function createAccessoryChip(id: AccessoryId): HTMLButtonElement {
  const meta = ACCESSORY_META[id];
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'accessory-chip';
  chip.dataset.accessory = id;
  chip.setAttribute('aria-pressed', 'false');
  const icon = document.createElement('span');
  icon.className = 'accessory-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = ACCESSORY_ICON_SVG[id];
  const name = document.createElement('span');
  name.className = 'accessory-name';
  name.textContent = meta.label;
  chip.append(icon, name);
  chip.addEventListener('click', () => toggleAccessory(id));
  accessoryChips.set(id, chip);
  return chip;
}

function initAccessoryPicker(): void {
  const seen = new Set<AccessoryId>();
  for (const group of ACCESSORY_GROUPS) {
    const section = document.createElement('div');
    section.className = 'accessory-group';
    const heading = document.createElement('span');
    heading.className = 'accessory-group-title';
    heading.textContent = group.title;
    const grid = document.createElement('div');
    grid.className = 'accessory-grid';
    for (const id of group.ids) {
      if (!ACCESSORY_IDS.includes(id) || seen.has(id)) continue;
      seen.add(id);
      grid.appendChild(createAccessoryChip(id));
    }
    if (grid.childElementCount > 0) {
      section.append(heading, grid);
      accessoryPicker.appendChild(section);
    }
  }
  const rest = ACCESSORY_IDS.filter((id) => !seen.has(id));
  if (rest.length > 0) {
    const section = document.createElement('div');
    section.className = 'accessory-group';
    const heading = document.createElement('span');
    heading.className = 'accessory-group-title';
    heading.textContent = '其他';
    const grid = document.createElement('div');
    grid.className = 'accessory-grid';
    for (const id of rest) grid.appendChild(createAccessoryChip(id));
    section.append(heading, grid);
    accessoryPicker.appendChild(section);
  }
}

const REPO_URL = 'https://github.com/wurenrumian/qunyou-pet';
let updateCheckBusy = false;
let updateDownloading = false;
let updateCancelling = false;
let updateInstalling = false;
let updateResetTimer: number | null = null;
let updateCancelCheckTimer: number | null = null;
let updateReleaseUrl: string | null = null;
let pendingUpdate: { latest: string; hasAsset: boolean } | null = null;
let downloadedUpdate: { latest: string; fileName: string } | null = null;
let downloadingLatest: string | null = null;
let updateToastTimer: number | null = null;
let updateProgressUnsub: (() => void) | null = null;
let updateStatusUnsub: (() => void) | null = null;
let updateUnloadBound = false;

function clearUpdateCancelCheckTimer(): void {
  if (updateCancelCheckTimer !== null) {
    window.clearTimeout(updateCancelCheckTimer);
    updateCancelCheckTimer = null;
  }
}

function cleanupUpdateListeners(): void {
  clearUpdateResetTimer();
  clearUpdateCancelCheckTimer();
  hideUpdateToast();
  updateProgressUnsub?.();
  updateProgressUnsub = null;
  updateStatusUnsub?.();
  updateStatusUnsub = null;
}

function hideUpdateToast(): void {
  if (updateToastTimer !== null) {
    window.clearTimeout(updateToastTimer);
    updateToastTimer = null;
  }
  updateToast.hidden = true;
}

function showUpdateToast(message: string, isError = false): void {
  if (updateToastTimer !== null) window.clearTimeout(updateToastTimer);
  updateToast.textContent = message;
  updateToast.classList.toggle('is-error', isError);
  updateToast.hidden = false;
  updateToastTimer = window.setTimeout(() => {
    updateToastTimer = null;
    updateToast.hidden = true;
  }, 4200);
}

function applyDownloadButton(received: number, total: number): void {
  if (updateCancelling) {
    checkUpdateButton.classList.add('is-update');
    checkUpdateButton.disabled = true;
    setCheckUpdateButton('取消中…', '正在取消下载更新安装包');
    return;
  }
  const percent =
    total > 0 ? Math.max(0, Math.min(100, Math.round((received / total) * 100))) : null;
  const toMb = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  const detail =
    total > 0 ? `${toMb(received)} / ${toMb(total)}` : toMb(received);
  checkUpdateButton.classList.add('is-update');
  checkUpdateButton.disabled = false;
  if (received === 0 && total === 0) {
    setCheckUpdateButton(
      '准备下载…',
      `正在下载${downloadingLatest ? ` v${downloadingLatest}` : ''} 安装包（点击取消下载）`,
    );
    return;
  }
  setCheckUpdateButton(
    percent === null ? '下载中…' : `下载 ${percent}%`,
    `正在下载${downloadingLatest ? ` v${downloadingLatest}` : ''} 安装包：${detail}（点击取消下载）`,
  );
}

function applyIdleUpdateStatus(status: UpdateStatus): void {
  if (status.downloaded) {
    downloadedUpdate = {
      latest: status.downloaded.latest,
      fileName: status.downloaded.fileName,
    };
    pendingUpdate = null;
    showDownloadedUpdateButton();
    return;
  }
  downloadedUpdate = null;
  if (status.available) {
    pendingUpdate = { latest: status.available.latest, hasAsset: status.available.hasAsset };
    updateReleaseUrl = status.available.url ?? `${REPO_URL}/releases/latest`;
    showPendingUpdateButton();
  } else if (pendingUpdate) {
    showPendingUpdateButton();
  } else {
    showDefaultUpdateButton();
  }
}

function handleUpdateStatusPush(status: UpdateStatus): void {
  if (status.downloading) {
    clearUpdateResetTimer();
    updateDownloading = true;
    downloadingLatest = status.latest;
    applyDownloadButton(status.received, status.total);
    return;
  }

  const wasActive = updateDownloading || updateCancelling;
  clearUpdateCancelCheckTimer();
  updateDownloading = false;
  updateCancelling = false;
  downloadingLatest = null;
  checkUpdateButton.disabled = false;

  if (!wasActive) {
    applyIdleUpdateStatus(status);
    return;
  }

  if (status.lastEvent === 'downloaded' && status.downloaded) {
    downloadedUpdate = {
      latest: status.downloaded.latest,
      fileName: status.downloaded.fileName,
    };
    pendingUpdate = null;
    showDownloadedUpdateButton();
    showUpdateToast(`v${status.downloaded.latest} 安装包已下载`);
    return;
  }

  if (status.lastEvent === 'cancelled') {
    applyIdleUpdateStatus(status);
    showUpdateToast('已取消下载');
    return;
  }

  if (status.lastEvent === 'error') {
    if (status.fallbackUrl) {
      const latest = status.available?.latest ?? pendingUpdate?.latest ?? status.latest;
      if (latest) pendingUpdate = { latest, hasAsset: false };
      updateReleaseUrl = status.fallbackUrl;
      showPendingUpdateButton();
      showUpdateToast(status.error ?? '当前系统暂无对应安装包');
      return;
    }
    if (status.available) {
      pendingUpdate = { latest: status.available.latest, hasAsset: status.available.hasAsset };
      updateReleaseUrl = status.available.url ?? `${REPO_URL}/releases/latest`;
    }
    const message = status.error ?? '网络不可用';
    setCheckUpdateButton('下载失败', `下载更新失败：${message}（点击重试）`);
    showUpdateToast(`下载失败：${message}`, true);
    resetCheckUpdateButton(3200);
    return;
  }

  applyIdleUpdateStatus(status);
}

async function refreshUpdateStatus(showError = false): Promise<void> {
  try {
    const status = await api.getUpdateStatus();
    if (status.downloading) {
      updateDownloading = true;
      downloadingLatest = status.latest;
      applyDownloadButton(status.received, status.total);
      return;
    }
    clearUpdateCancelCheckTimer();
    updateDownloading = false;
    updateCancelling = false;
    downloadingLatest = null;
    checkUpdateButton.disabled = false;
    applyIdleUpdateStatus(status);
    if (showError && status.error) showUpdateToast(`上次下载失败：${status.error}`, true);
  } catch {
    // Status query is best-effort; keep the default button when the panel reconnects.
  }
}

async function cancelActiveDownload(): Promise<void> {
  if (updateCancelling) return;
  updateCancelling = true;
  clearUpdateCancelCheckTimer();
  applyDownloadButton(0, 0);
  showUpdateToast('正在取消下载…');
  const cancelled = await api.cancelUpdateDownload().catch(() => false);
  if (!cancelled) {
    updateCancelling = false;
    checkUpdateButton.disabled = false;
    await refreshUpdateStatus();
    return;
  }
  // Safety fallback in case the terminal broadcast was missed while window was busy.
  updateCancelCheckTimer = window.setTimeout(() => {
    updateCancelCheckTimer = null;
    if (updateCancelling) void refreshUpdateStatus();
  }, 1500);
}

function parseVersionParts(version: string): number[] {
  return version
    .trim()
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .map((part) => {
      const match = /^\d+/.exec(part);
      return match ? Number(match[0]) : 0;
    });
}

function compareVersions(a: string, b: string): number {
  const left = parseVersionParts(a);
  const right = parseVersionParts(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function setCheckUpdateButton(label: string, title: string): void {
  checkUpdateButton.textContent = label;
  checkUpdateButton.title = title;
}

function clearUpdateResetTimer(): void {
  if (updateResetTimer !== null) {
    window.clearTimeout(updateResetTimer);
    updateResetTimer = null;
  }
}

function showDefaultUpdateButton(): void {
  checkUpdateButton.classList.remove('is-update');
  setCheckUpdateButton('检查更新', '从 GitHub Releases 检查最新版本');
}

function showPendingUpdateButton(): void {
  if (!pendingUpdate) return;
  checkUpdateButton.classList.add('is-update');
  if (pendingUpdate.hasAsset) {
    setCheckUpdateButton(
      `下载 v${pendingUpdate.latest}`,
      `发现新版本 v${pendingUpdate.latest}，点击下载安装包`,
    );
  } else {
    setCheckUpdateButton(
      `发现 v${pendingUpdate.latest}`,
      '当前系统暂无自动安装包，点击打开下载页',
    );
  }
}

function showDownloadedUpdateButton(): void {
  if (!downloadedUpdate) return;
  checkUpdateButton.classList.add('is-update');
  setCheckUpdateButton(
    `安装 v${downloadedUpdate.latest}`,
    `安装包已下载${downloadedUpdate.fileName ? `（${downloadedUpdate.fileName}）` : ''}，点击启动安装程序`,
  );
}

function resetCheckUpdateButton(delay: number): void {
  clearUpdateResetTimer();
  updateResetTimer = window.setTimeout(() => {
    updateResetTimer = null;
    if (updateCheckBusy || updateDownloading || updateInstalling) return;
    if (downloadedUpdate) {
      showDownloadedUpdateButton();
      return;
    }
    if (pendingUpdate) {
      showPendingUpdateButton();
      return;
    }
    updateReleaseUrl = null;
    showDefaultUpdateButton();
  }, delay);
}

async function startUpdateDownload(): Promise<void> {
  if (!pendingUpdate || updateDownloading || updateCancelling || updateInstalling) return;
  const latest = pendingUpdate.latest;
  clearUpdateResetTimer();
  hideUpdateToast();
  updateDownloading = true;
  updateCancelling = false;
  downloadingLatest = latest;
  applyDownloadButton(0, 0);
  try {
    const result = await api.downloadUpdate();
    if (!result.ok) {
      updateDownloading = false;
      downloadingLatest = null;
      if (result.error === '正在下载中') {
        await refreshUpdateStatus();
        return;
      }
      if (result.fallbackUrl) {
        pendingUpdate = { latest, hasAsset: false };
        updateReleaseUrl = result.fallbackUrl;
        showPendingUpdateButton();
        showUpdateToast(result.error ?? '当前系统暂无对应安装包');
      } else {
        const message = result.error ?? '网络不可用';
        setCheckUpdateButton('下载失败', `下载更新失败：${message}（点击重试）`);
        showUpdateToast(`下载失败：${message}`, true);
        resetCheckUpdateButton(3200);
      }
      return;
    }
    // Main process runs the download independently; progress & terminal states arrive via IPC events.
    if (result.latest && updateDownloading && !downloadingLatest) {
      downloadingLatest = result.latest;
    }
  } catch {
    updateDownloading = false;
    downloadingLatest = null;
    setCheckUpdateButton('下载失败', '下载更新失败：网络不可用（点击重试）');
    showUpdateToast('下载失败：网络不可用', true);
    resetCheckUpdateButton(3200);
  }
}

async function startUpdateInstall(): Promise<void> {
  if (!downloadedUpdate || updateInstalling || updateDownloading) return;
  const latest = downloadedUpdate.latest;
  clearUpdateResetTimer();
  updateInstalling = true;
  checkUpdateButton.disabled = true;
  setCheckUpdateButton('正在启动…', `正在启动 v${latest} 安装程序`);
  try {
    const result = await api.installUpdate();
    if (result.ok) {
      if (result.action === 'launched') {
        setCheckUpdateButton('正在安装…', `正在安装 v${latest}，应用将自动重启`);
      } else if (result.action === 'revealed') {
        setCheckUpdateButton('已定位安装包', `已在文件管理器中显示 v${latest} 安装包`);
        resetCheckUpdateButton(2200);
      } else {
        setCheckUpdateButton('已打开安装包', `已启动 v${latest} 安装程序`);
        resetCheckUpdateButton(2200);
      }
    } else {
      const message = result.error ?? '未知错误';
      setCheckUpdateButton('安装失败', `启动安装程序失败：${message}`);
      showUpdateToast(`安装失败：${message}`, true);
      resetCheckUpdateButton(2400);
    }
  } catch {
    setCheckUpdateButton('安装失败', '启动安装程序失败');
    showUpdateToast('安装失败：启动安装程序失败', true);
    resetCheckUpdateButton(2400);
  } finally {
    updateInstalling = false;
    checkUpdateButton.disabled = false;
  }
}

async function startUpdateCheck(): Promise<void> {
  clearUpdateResetTimer();
  hideUpdateToast();
  updateCheckBusy = true;
  checkUpdateButton.disabled = true;
  setCheckUpdateButton('检查中…', '正在检查 GitHub Releases 最新版本');
  try {
    const result = await api.checkUpdate();
    if (!result.ok) {
      const message = result.error ?? '网络不可用';
      setCheckUpdateButton('检查失败', `检查更新失败：${message}`);
      showUpdateToast(`检查失败：${message}`, true);
      resetCheckUpdateButton(2400);
    } else if (result.latest && compareVersions(result.latest, result.current) > 0) {
      updateReleaseUrl = result.url ?? `${REPO_URL}/releases/latest`;
      pendingUpdate = { latest: result.latest, hasAsset: Boolean(result.asset) };
      showPendingUpdateButton();
      checkUpdateButton.title = pendingUpdate.hasAsset
        ? `发现新版本 v${result.latest}（当前 v${result.current}），点击下载安装包`
        : `发现新版本 v${result.latest}（当前 v${result.current}），当前系统暂无自动安装包，点击打开下载页`;
    } else {
      pendingUpdate = null;
      setCheckUpdateButton(
        `已是最新 v${result.latest ?? result.current}`,
        '当前已是最新版本',
      );
      resetCheckUpdateButton(2600);
    }
  } catch {
    setCheckUpdateButton('检查失败', '检查更新失败：网络不可用');
    showUpdateToast('检查失败：网络不可用', true);
    resetCheckUpdateButton(2400);
  } finally {
    updateCheckBusy = false;
    checkUpdateButton.disabled = false;
  }
}

function setLivingPane(pane: LivingPane): void {
  for (const key of LIVING_PANES) {
    livingPaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    livingPanes[key].hidden = key !== pane;
  }
}

export function initLiving(): void {
  for (const pane of LIVING_PANES) {
    livingPaneButtons[pane]?.addEventListener('click', () => setLivingPane(pane));
  }
  autoStartButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-autostart', enabled: !state.settings.autoStart });
  });
  autoWalkButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-auto-walk', enabled: !state.settings.autoWalk });
  });
  autoUpdateButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-auto-check-update', enabled: !state.settings.autoCheckUpdate });
  });
  followClickButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-follow-click', enabled: !state.settings.followClick });
  });
  followKeyboardButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-follow-keyboard', enabled: !state.settings.followKeyboard });
  });
  for (const [pref, button] of themeButtons) {
    button.addEventListener('click', () => {
      if (!state.settings || state.busy || state.settings.themePreference === pref) return;
      invoke({ type: 'set-theme-preference', preference: pref });
    });
  }
  for (const [style, button] of kbStyleButtons) {
    button.addEventListener('click', () => {
      if (
        !state.settings ||
        state.busy ||
        !state.settings.followKeyboard ||
        state.settings.followKeyboardStyle === style
      ) {
        return;
      }
      invoke({ type: 'set-follow-keyboard-style', style });
    });
  }
  mirrorButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-mirror', enabled: !state.settings.mirror });
  });
  dockMotionButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-dock-motion', enabled: !state.settings.dockMotionEnabled });
  });
  dockBubbleButton.addEventListener('click', () => {
    if (!state.settings) return;
    invoke({ type: 'set-dock-bubble', enabled: !state.settings.dockBubbleEnabled });
  });
  penPig?.addEventListener('click', () => {
    pulsePig();
    if (state.settings?.voiceEnabled && !state.settings.voiceMuted) {
      invokeNow({ type: 'preview-voice', clipId: 'oink-soft' });
    }
  });
  quitAppButton.addEventListener('click', () => invoke({ type: 'quit' }));
  repoLinkButton.addEventListener('click', () => {
    void api.openExternal(REPO_URL);
  });
  starRepoButton.addEventListener('click', () => {
    void api.openExternal(REPO_URL);
  });
  checkUpdateButton.addEventListener('click', async () => {
    if (updateCheckBusy || updateInstalling) return;
    if (updateDownloading) {
      await cancelActiveDownload();
      return;
    }
    if (downloadedUpdate) {
      await startUpdateInstall();
      return;
    }
    if (pendingUpdate) {
      if (pendingUpdate.hasAsset) {
        await startUpdateDownload();
      } else {
        const url = updateReleaseUrl ?? `${REPO_URL}/releases/latest`;
        clearUpdateResetTimer();
        pendingUpdate = null;
        updateReleaseUrl = null;
        void api.openExternal(url);
        showDefaultUpdateButton();
      }
      return;
    }
    await startUpdateCheck();
  });
  updateProgressUnsub?.();
  updateProgressUnsub = api.onUpdateProgress((progress) => {
    if (!updateDownloading) return;
    applyDownloadButton(progress.received, progress.total);
  });
  updateStatusUnsub?.();
  updateStatusUnsub = api.onUpdateStatus(handleUpdateStatusPush);
  if (!updateUnloadBound) {
    updateUnloadBound = true;
    window.addEventListener('beforeunload', cleanupUpdateListeners, { once: true });
  }
  void refreshUpdateStatus(true);
  initAccessoryPicker();
  accessoryRandomBtn.addEventListener('click', () => {
    if (state.busy || !state.settings) return;
    pulsePig();
    invoke({ type: 'randomize-accessories' });
  });
  accessoryRandomExprBtn.addEventListener('click', () => {
    if (!state.settings) return;
    const picked = triggerRandomExpression();
    if (picked) {
      accessoryRandomExprBtn.title = `随机试看一个小猪表情 · 刚刚「${EXPRESSION_META[picked].label}」`;
    } else {
      accessoryRandomExprBtn.title = '小猪正在睡觉，叫醒后可试看表情';
    }
  });
  accessoryRandomStyleBtn.addEventListener('click', () => {
    if (state.busy || !state.settings) return;
    pulsePig();
    invoke({ type: 'randomize-style' });
  });
  accessoryClearBtn.addEventListener('click', () => {
    if (state.busy || !state.settings || state.settings.accessories.length === 0) return;
    pulsePig();
    invoke({ type: 'clear-accessories' });
  });
  initSavesModal();
}

/* ---------- 4 Save Slots & Fork Modal ---------- */

const sceneSavesBtn = el<HTMLButtonElement>('sceneSavesBtn');
const sceneSavesLabel = el<HTMLSpanElement>('sceneSavesLabel');
const savesRowHint = el<HTMLSpanElement>('savesRowHint');
const savesOpenBtn = el<HTMLButtonElement>('savesOpenBtn');
const savesOpenLabel = el<HTMLSpanElement>('savesOpenLabel');
const savesModal = el<HTMLDivElement>('savesModal');
const savesModalBackdrop = el<HTMLDivElement>('savesModalBackdrop');
const savesModalClose = el<HTMLButtonElement>('savesModalClose');
const savesModalBadge = el<HTMLSpanElement>('savesModalBadge');
const savesModalFeedback = el<HTMLDivElement>('savesModalFeedback');
const savesSlotList = el<HTMLDivElement>('savesSlotList');
const savesActionBar = el<HTMLDivElement>('savesActionBar');

type SavesPendingForm =
  | { kind: 'fork'; targetSlotId: SaveSlotId; name: string; switchTo: boolean }
  | { kind: 'rename'; slotId: SaveSlotId; name: string }
  | { kind: 'delete'; slotId: SaveSlotId; slotName: string }
  | null;

let savesPendingForm: SavesPendingForm = null;
let savesLastShownError: string | null = null;
let savesUiSignature = '';

function formatSaveTime(ts: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '未保存';
  const d = new Date(ts);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function setSavesFeedback(text: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
  if (!text) {
    savesModalFeedback.hidden = true;
    savesModalFeedback.textContent = '';
    return;
  }
  savesModalFeedback.hidden = false;
  savesModalFeedback.dataset.kind = kind;
  savesModalFeedback.textContent = text;
}

function closeSavesActionBar(): void {
  savesPendingForm = null;
  savesActionBar.hidden = true;
  savesActionBar.replaceChildren();
}

function openSavesModal(): void {
  if (state.settings) syncSavesUi(state.settings);
  closeSavesActionBar();
  if (state.settings?.savesError) {
    setSavesFeedback(state.settings.savesError, 'error');
  } else {
    setSavesFeedback('', 'info');
  }
  savesModal.hidden = false;
  savesModalClose.focus();
}

export function closeSavesModal(): void {
  closeSavesActionBar();
  savesModal.hidden = true;
}

export function handleSavesModalEscape(): boolean {
  if (savesModal.hidden) return false;
  if (savesPendingForm !== null) {
    closeSavesActionBar();
    return true;
  }
  closeSavesModal();
  return true;
}

function renderSavesActionBar(): void {
  const form = savesPendingForm;
  if (!form) {
    savesActionBar.hidden = true;
    savesActionBar.replaceChildren();
    return;
  }
  savesActionBar.hidden = false;
  savesActionBar.replaceChildren();

  const title = document.createElement('div');
  title.className = 'saves-action-bar-title';

  if (form.kind === 'delete') {
    title.textContent = `确认删除「${form.slotName}」（槽位 ${form.slotId}）？删除后不可恢复。`;
    const row = document.createElement('div');
    row.className = 'saves-action-bar-row';
    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'saves-btn is-danger';
    confirmBtn.textContent = '确认删除';
    confirmBtn.addEventListener('click', () => {
      if (state.busy) return;
      invoke({ type: 'save-delete', slotId: form.slotId }, (next) => {
        if (!next || next.view !== 'settings') return;
        if (next.savesError) {
          setSavesFeedback(next.savesError, 'error');
        } else {
          setSavesFeedback(`已删除槽位 ${form.slotId}`, 'ok');
        }
        closeSavesActionBar();
      });
    });
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'saves-btn';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', closeSavesActionBar);
    row.append(confirmBtn, cancelBtn);
    savesActionBar.append(title, row);
    return;
  }

  const isFork = form.kind === 'fork';
  title.textContent = isFork
    ? `Fork 当前存档到槽位 ${form.targetSlotId}（完整复制并独立隔离）`
    : `重命名槽位 ${form.slotId}`;

  const row = document.createElement('div');
  row.className = 'saves-action-bar-row';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'saves-action-input';
  input.maxLength = SAVE_SLOT_NAME_MAX;
  input.value = form.name;
  input.placeholder = `输入 1–${SAVE_SLOT_NAME_MAX} 个字符`;
  input.setAttribute('aria-label', isFork ? '副本名称' : '存档名称');

  const submit = (): void => {
    if (state.busy) return;
    const trimmed = input.value.trim();
    if (!trimmed) {
      setSavesFeedback('存档名称不能为空', 'error');
      input.focus();
      return;
    }
    if (Array.from(trimmed).length > SAVE_SLOT_NAME_MAX) {
      setSavesFeedback(`存档名称最多 ${SAVE_SLOT_NAME_MAX} 个字符`, 'error');
      input.focus();
      return;
    }
    if (isFork) {
      const switchTo = form.switchTo;
      const targetSlotId = form.targetSlotId;
      invoke(
        { type: 'save-fork', targetSlotId, name: trimmed, switchTo },
        (next) => {
          if (!next || next.view !== 'settings') return;
          if (next.savesError) {
            setSavesFeedback(next.savesError, 'error');
          } else {
            setSavesFeedback(
              switchTo
                ? `已 Fork 到槽位 ${targetSlotId}「${trimmed}」并切换`
                : `已 Fork 到槽位 ${targetSlotId}「${trimmed}」`,
              'ok',
            );
          }
          closeSavesActionBar();
        },
      );
    } else {
      const slotId = form.slotId;
      invoke({ type: 'save-rename', slotId, name: trimmed }, (next) => {
        if (!next || next.view !== 'settings') return;
        if (next.savesError) {
          setSavesFeedback(next.savesError, 'error');
        } else {
          setSavesFeedback(`已将槽位 ${slotId} 重命名为「${trimmed}」`, 'ok');
        }
        closeSavesActionBar();
      });
    }
  };

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      submit();
    }
  });

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'saves-btn is-primary';
  confirmBtn.textContent = isFork ? '确认 Fork' : '保存名称';
  confirmBtn.addEventListener('click', submit);

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'saves-btn';
  cancelBtn.textContent = '取消';
  cancelBtn.addEventListener('click', closeSavesActionBar);

  row.append(input, confirmBtn, cancelBtn);
  savesActionBar.append(title, row);

  if (isFork) {
    const label = document.createElement('label');
    label.className = 'saves-action-check';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = form.switchTo;
    checkbox.addEventListener('change', () => {
      if (savesPendingForm?.kind === 'fork') {
        savesPendingForm.switchTo = checkbox.checked;
      }
    });
    const text = document.createElement('span');
    text.textContent = 'Fork 后立即切换到该副本';
    label.append(checkbox, text);
    savesActionBar.append(label);
  }

  window.requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

function renderSaveSlotRow(slot: SaveSlotSummary, activeSlotId: SaveSlotId): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'saves-slot-row';
  row.dataset.slotId = String(slot.slotId);
  row.setAttribute('role', 'listitem');
  if (slot.active) row.classList.add('is-active');
  if (!slot.occupied) row.classList.add('is-empty');

  const num = document.createElement('span');
  num.className = 'saves-slot-num';
  num.textContent = String(slot.slotId);

  const copy = document.createElement('div');
  copy.className = 'saves-slot-copy';

  const nameLine = document.createElement('div');
  nameLine.className = 'saves-slot-name-line';
  const name = document.createElement('span');
  name.className = 'saves-slot-name';
  name.textContent = slot.occupied ? slot.name : '空槽位';
  nameLine.append(name);
  if (slot.active) {
    const tag = document.createElement('span');
    tag.className = 'saves-slot-tag';
    tag.textContent = '当前';
    nameLine.append(tag);
  }

  const meta = document.createElement('span');
  meta.className = 'saves-slot-meta';
  if (slot.occupied && slot.summary) {
    meta.textContent = `Lv.${slot.summary.level} · ${slot.summary.title} · 成长值 ${slot.summary.xp} · ${formatSaveTime(slot.updatedAt)}`;
  } else if (slot.occupied) {
    meta.textContent = `已保存 · ${formatSaveTime(slot.updatedAt)}`;
  } else {
    meta.textContent = '空槽位 · 可新建默认存档或 Fork 当前存档到此';
  }
  copy.append(nameLine, meta);

  const actions = document.createElement('div');
  actions.className = 'saves-slot-actions';

  if (!slot.active) {
    const switchBtn = document.createElement('button');
    switchBtn.type = 'button';
    switchBtn.className = 'saves-btn is-primary';
    switchBtn.textContent = slot.occupied ? '切换' : '新建';
    switchBtn.addEventListener('click', () => {
      if (state.busy) return;
      invoke({ type: 'save-switch', slotId: slot.slotId }, (next) => {
        if (!next || next.view !== 'settings') return;
        if (next.savesError) {
          setSavesFeedback(next.savesError, 'error');
        } else {
          setSavesFeedback(
            slot.occupied
              ? `已切换到槽位 ${slot.slotId}「${slot.name}」`
              : `已在槽位 ${slot.slotId} 创建并切换至新存档`,
            'ok',
          );
        }
        closeSavesActionBar();
      });
    });
    actions.append(switchBtn);

    const forkBtn = document.createElement('button');
    forkBtn.type = 'button';
    forkBtn.className = 'saves-btn';
    forkBtn.textContent = slot.occupied ? '覆盖Fork' : 'Fork到此';
    forkBtn.addEventListener('click', () => {
      savesPendingForm = {
        kind: 'fork',
        targetSlotId: slot.slotId,
        name: `存档 ${activeSlotId} 副本`,
        switchTo: false,
      };
      renderSavesActionBar();
    });
    actions.append(forkBtn);
  }

  if (slot.occupied) {
    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.className = 'saves-btn';
    renameBtn.textContent = '重命名';
    renameBtn.addEventListener('click', () => {
      savesPendingForm = {
        kind: 'rename',
        slotId: slot.slotId,
        name: slot.name,
      };
      renderSavesActionBar();
    });
    actions.append(renameBtn);
  }

  if (slot.occupied && !slot.active) {
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'saves-btn is-danger';
    deleteBtn.textContent = '删除';
    deleteBtn.addEventListener('click', () => {
      savesPendingForm = {
        kind: 'delete',
        slotId: slot.slotId,
        slotName: slot.name,
      };
      renderSavesActionBar();
    });
    actions.append(deleteBtn);
  }

  row.append(num, copy, actions);
  return row;
}

function syncSavesUi(next: SettingsPanelModel): void {
  const signature = JSON.stringify({ active: next.activeSlotId, slots: next.saveSlots });
  if (signature !== savesUiSignature) {
    savesUiSignature = signature;
    syncSavesPanelContent(next);
  }
  if (next.savesError && next.savesError !== savesLastShownError) {
    savesLastShownError = next.savesError;
    setSavesFeedback(next.savesError, 'error');
  } else if (!next.savesError) {
    savesLastShownError = null;
  }
}

function syncSavesPanelContent(next: SettingsPanelModel): void {
  const active = next.saveSlots.find((s) => s.slotId === next.activeSlotId);
  const shortLabel = active ? `存档 ${active.slotId}` : `存档 ${next.activeSlotId}`;
  savesOpenLabel.textContent = shortLabel;
  sceneSavesLabel.textContent = shortLabel;
  const savesTitle = active
    ? `当前存档：${active.name}（槽位 ${active.slotId}）· 点击管理或 Fork`
    : '管理 4 个本地存档槽与 Fork 副本';
  savesOpenBtn.title = savesTitle;
  sceneSavesBtn.title = savesTitle;
  savesRowHint.textContent = active
    ? `当前：${active.name} · 4 个本地槽位与 Fork 副本`
    : '4 个本地槽位与 Fork 副本';
  savesModalBadge.textContent = active
    ? `当前：${active.name}（${active.slotId}）`
    : `当前：存档 ${next.activeSlotId}`;

  savesSlotList.replaceChildren(
    ...next.saveSlots.map((slot) => renderSaveSlotRow(slot, next.activeSlotId)),
  );
}

function initSavesModal(): void {
  sceneSavesBtn.addEventListener('click', openSavesModal);
  savesOpenBtn.addEventListener('click', openSavesModal);
  savesModalClose.addEventListener('click', closeSavesModal);
  savesModalBackdrop.addEventListener('click', closeSavesModal);
}
