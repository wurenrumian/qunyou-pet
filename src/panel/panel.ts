import type {
  ComboAction,
  ComboEffect,
  ComboStep,
  LongPressTuning,
  LongPressTuningKey,
  PanelApi,
  PanelCommand,
  PanelIcon,
  PanelItem,
  PanelModel,
  QuickMusicMode,
} from '../shared/types';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_FOOD_RATIO_MAX,
  CHARGE_BURST_FOOD_RATIO_MIN,
  CHARGE_BURST_FOOD_RATIO_STEP,
  COMBO_EFFECTS,
  COMBO_LABEL_MAX,
  COMBO_LIMIT,
  COMBO_STEPS_MAX,
  EDGE_PEEK_SCALE_MAX,
  EDGE_PEEK_SCALE_MIN,
  FEED_FOOD_CHOICES,
  FEED_FOOD_DEFAULT,
  FOOD_IDS,
  HEART_COUNT_MAX,
  HEART_COUNT_MIN,
  LONG_PRESS_MODE_DEFAULT,
  LONG_PRESS_TUNING_RANGES,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  PET_BASE_SIZE,
  PET_SCALE_MAX,
  PET_SCALE_MIN,
  RANDOM_IDLE_ACTIONS,
  RANDOM_IDLE_SEC_MAX,
  RANDOM_IDLE_SEC_MIN,
  RANDOM_IDLE_SEC_STEP,
  ROUND_ACTION_IDS,
  comboMacroId,
  isChargeBurstEdgeMode,
  isChargeBurstMode,
  isComboEffect,
  isFollowKeyboardStyle,
  isFoodId,
  isHeartStyle,
  isLongPressMode,
  isMenuAction,
  isPetAction,
  isRoundAction,
  petWindowPixels,
  type ChargeBurstEdgeMode,
  type ChargeBurstMode,
  type FeedFoodChoice,
  type FollowKeyboardStyle,
  type FoodId,
  type HeartStyle,
  type LongPressMode,
  type PetAction,
  type RandomIdleAction,
  type RoundAction,
} from '../shared/types';
import { FOOD_META, renderFoodSvg } from '../shared/foods';
import {
  ACCESSORY_IDS,
  ACCESSORY_META,
  type AccessoryId,
} from '../shared/accessories';
import {
  MUSIC_ERROR_TEXT,
  MUSIC_HEADPHONES_LABELS,
  MUSIC_LOOP_LABELS,
  MUSIC_RANDOM_POOL_DEFAULT,
  MUSIC_STATUS_LABELS,
  MUSIC_TRACKS,
  defaultMusicState,
  musicTrackById,
  nextHeadphonesMode,
  nextLoopMode,
  type MusicState,
  type MusicTrackId,
} from '../shared/music';
import {
  AUDITION_ITEMS,
  BUBBLE_CHANCE_DEFAULT,
  BUBBLE_CHANCE_MAX,
  BUBBLE_CHANCE_MIN,
  BUBBLE_CHANCE_STEP,
  BUBBLE_LINES_MAX,
  BUBBLE_LINE_MAX_LENGTH,
  bubbleLineLength,
  BUBBLE_MOUNTS,
  BUBBLE_MOUNT_IDS,
  BUILTIN_BUBBLE_LINE_COUNT,
  CUSTOM_BUBBLE_TRIGGERS,
  VOICE_VOLUME_MAX,
  VOICE_VOLUME_MIN,
  builtinBubbleLineKey,
  normalizeBubbleChance,
  normalizeVoiceVolume,
  validateBubbleLine,
  type AuditionItem,
  type BubbleMountId,
  type BubbleMountSpec,
  type CustomBubbleLine,
} from '../shared/bubble';
import { computeSkyState, moonPhasePath, type SkyState } from '../shared/sky';
import {
  TITLE_MAX_LENGTH,
  TITLE_TIERS,
  progressionFor,
  validateCustomTitle,
  type CustomTitleError,
} from '../shared/progression';
import { iconSvg } from './icons';

declare global {
  interface Window {
    panel: PanelApi;
  }
}

type ActionItem = Extract<PanelItem, { kind: 'action' }>;
type MacroItem = Extract<PanelItem, { kind: 'macro' }>;

interface ActionTileRefs {
  tile: HTMLDivElement;
  toggle: HTMLButtonElement;
}

interface RoundRowRefs {
  row: HTMLDivElement;
  value: HTMLSpanElement;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
}

type ActionsPane = 'ring' | 'rounds' | 'combos';
type InteractPane = 'burst' | 'lock' | 'heart' | 'feed' | 'idle' | 'title';
type SettingsTab = 'actions' | 'living' | 'interact' | 'bubble' | 'music';
type BubblePane = 'text' | 'voice';

const ACTIONS_PANES: readonly ActionsPane[] = ['ring', 'rounds', 'combos'];
const INTERACT_PANES: readonly InteractPane[] = ['burst', 'lock', 'heart', 'feed', 'idle', 'title'];

const ICON_PLAY =
  '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.4 5.6a1 1 0 0 1 1.53-.85l9.4 5.92a1 1 0 0 1 0 1.7l-9.4 5.92a1 1 0 0 1-1.53-.85V5.6Z"/></svg>';
const ICON_UP =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14.5 6-6 6 6"/></svg>';
const ICON_DOWN =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>';
const ICON_REMOVE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';

const api = window.panel;
const app = document.getElementById('app') as HTMLElement;
const backdrop = document.getElementById('backdrop') as HTMLDivElement;
const radialView = document.getElementById('radialView') as HTMLElement;
const radialNav = document.getElementById('radialNav') as HTMLElement;
const radialHint = document.getElementById('radialHint') as HTMLDivElement;
const settingsView = document.getElementById('settingsView') as HTMLElement;
const settingsActions = document.getElementById('settingsActions') as HTMLDivElement;
const settingsMacros = document.getElementById('settingsMacros') as HTMLDivElement;
const settingsRounds = document.getElementById('settingsRounds') as HTMLDivElement;
const pageActions = document.getElementById('pageActions') as HTMLElement;
const pageLiving = document.getElementById('pageLiving') as HTMLElement;
const pageInteract = document.getElementById('pageInteract') as HTMLElement;
const tabActions = document.getElementById('tabActions') as HTMLButtonElement;
const tabLiving = document.getElementById('tabLiving') as HTMLButtonElement;
const tabInteract = document.getElementById('tabInteract') as HTMLButtonElement;
const selectionCount = document.getElementById('selectionCount') as HTMLSpanElement;
const resetRoundsBtn = document.getElementById('resetRoundsBtn') as HTMLButtonElement;
const actionsPaneButtons: Partial<Record<ActionsPane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.subnav-btn[data-actions-pane]').forEach((button) => {
  const pane = button.dataset.actionsPane;
  if (pane === 'ring' || pane === 'rounds' || pane === 'combos') actionsPaneButtons[pane] = button;
});
const actionsPanes: Record<ActionsPane, HTMLElement> = {
  ring: document.getElementById('actionsRingPanel') as HTMLElement,
  rounds: document.getElementById('actionsRoundsPanel') as HTMLElement,
  combos: document.getElementById('actionsCombosPanel') as HTMLElement,
};
const interactPaneButtons: Partial<Record<InteractPane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.interact-tab[data-interact-pane]').forEach((button) => {
  const pane = button.dataset.interactPane;
  if (
    pane === 'burst' ||
    pane === 'lock' ||
    pane === 'heart' ||
    pane === 'feed' ||
    pane === 'idle' ||
    pane === 'title'
  ) {
    interactPaneButtons[pane] = button;
  }
});
const interactPanes: Record<InteractPane, HTMLElement> = {
  burst: document.getElementById('interactBurstPanel') as HTMLElement,
  lock: document.getElementById('interactLockPanel') as HTMLElement,
  heart: document.getElementById('interactHeartPanel') as HTMLElement,
  feed: document.getElementById('interactFeedPanel') as HTMLElement,
  idle: document.getElementById('interactIdlePanel') as HTMLElement,
  title: document.getElementById('interactTitlePanel') as HTMLElement,
};
const titleHero = document.getElementById('titleHero') as HTMLDivElement;
const titleLevelBadge = document.getElementById('titleLevelBadge') as HTMLSpanElement;
const titleCurrentName = document.getElementById('titleCurrentName') as HTMLElement;
const titleCurrentMeta = document.getElementById('titleCurrentMeta') as HTMLSpanElement;
const titleXpBadge = document.getElementById('titleXpBadge') as HTMLSpanElement;
const titleProgress = document.getElementById('titleProgress') as HTMLDivElement;
const titleProgressFill = document.getElementById('titleProgressFill') as HTMLSpanElement;
const titleProgressText = document.getElementById('titleProgressText') as HTMLSpanElement;
const titleNextText = document.getElementById('titleNextText') as HTMLSpanElement;
const titleInput = document.getElementById('customTitleInput') as HTMLInputElement;
const titleCounter = document.getElementById('customTitleCounter') as HTMLSpanElement;
const titleSaveButton = document.getElementById('customTitleSave') as HTMLButtonElement;
const titleResetButton = document.getElementById('customTitleReset') as HTMLButtonElement;
const titleFeedback = document.getElementById('customTitleFeedback') as HTMLDivElement;
const titleTodayText = document.getElementById('titleTodayText') as HTMLSpanElement;
const titleLadder = document.getElementById('titleLadder') as HTMLDivElement;
const autoStartButton = document.getElementById('autoStart') as HTMLButtonElement;
const autoWalkButton = document.getElementById('autoWalk') as HTMLButtonElement;
const followClickButton = document.getElementById('followClick') as HTMLButtonElement;
const followKeyboardButton = document.getElementById('followKeyboard') as HTMLButtonElement;
const kbStyleRow = document.getElementById('kbStyleRow') as HTMLDivElement;
const kbStyleButtons = new Map<FollowKeyboardStyle, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('[data-kb-style]').forEach((button) => {
  const style = button.dataset.kbStyle;
  if (isFollowKeyboardStyle(style)) kbStyleButtons.set(style, button);
});
const mirrorButton = document.getElementById('mirror') as HTMLButtonElement;
const petScaleSlider = document.getElementById('petScale') as HTMLInputElement;
const petScaleValue = document.getElementById('petScaleValue') as HTMLSpanElement;
const edgePeekScaleSlider = document.getElementById('edgePeekScale') as HTMLInputElement;
const edgePeekScaleValue = document.getElementById('edgePeekScaleValue') as HTMLSpanElement;
const accessoryPicker = document.getElementById('accessoryPicker') as HTMLDivElement;
const accessoryChips = new Map<AccessoryId, HTMLButtonElement>();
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
};
const heartCountMinus = document.getElementById('heartCountMinus') as HTMLButtonElement;
const heartCountPlus = document.getElementById('heartCountPlus') as HTMLButtonElement;
const heartCountValue = document.getElementById('heartCountValue') as HTMLSpanElement;
const heartStyleButtons = new Map<HeartStyle, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-heart-style]').forEach((button) => {
  const style = button.dataset.heartStyle;
  if (isHeartStyle(style)) {
    heartStyleButtons.set(style, button);
  }
});
const randomIdleEnabledButton = document.getElementById('randomIdleEnabled') as HTMLButtonElement;
const randomIdleStatus = document.getElementById('randomIdleStatus') as HTMLSpanElement;
const randomIdleActionsEl = document.getElementById('randomIdleActions') as HTMLDivElement;
const randomIdleMinMinus = document.getElementById('randomIdleMinMinus') as HTMLButtonElement;
const randomIdleMinPlus = document.getElementById('randomIdleMinPlus') as HTMLButtonElement;
const randomIdleMaxMinus = document.getElementById('randomIdleMaxMinus') as HTMLButtonElement;
const randomIdleMaxPlus = document.getElementById('randomIdleMaxPlus') as HTMLButtonElement;
const randomIdleMinValue = document.getElementById('randomIdleMinValue') as HTMLSpanElement;
const randomIdleMaxValue = document.getElementById('randomIdleMaxValue') as HTMLSpanElement;
const randomIdleSummary = document.getElementById('randomIdleSummary') as HTMLDivElement;
const lockScreenButton = document.getElementById('lockScreen') as HTMLButtonElement;
const lockCountMinus = document.getElementById('lockCountMinus') as HTMLButtonElement;
const lockCountPlus = document.getElementById('lockCountPlus') as HTMLButtonElement;
const lockCountValue = document.getElementById('lockCountValue') as HTMLSpanElement;
const feedArt = document.getElementById('feedArt') as HTMLSpanElement;
const feedTitle = document.getElementById('feedTitle') as HTMLElement;
const foodPicker = document.getElementById('foodPicker') as HTMLDivElement;
const feedBtnLabel = document.getElementById('feedBtnLabel') as HTMLSpanElement;
const feedSweetPotatoButton = document.getElementById('feedSweetPotato') as HTMLButtonElement;
let bubblePane: BubblePane = 'text';
let bubbleBuiltinView = false;
let bubbleLinesSignature = '';
let bubbleMountMenuIndex: number | null = null;
let bubbleVolumeDragging = false;
let bubbleChanceDragging = false;
let pendingBubbleChance: number | null = null;
let bubbleChanceTimer: number | null = null;
let selectedFood: FeedFoodChoice = FEED_FOOD_DEFAULT;
const foodChips = new Map<FeedFoodChoice, HTMLButtonElement>();
const burstModeButtons = new Map<ChargeBurstMode, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.mode-btn[data-burst-mode]').forEach((button) => {
  const mode = button.dataset.burstMode;
  if (isChargeBurstMode(mode)) burstModeButtons.set(mode, button);
});
const longPressModeButtons = new Map<LongPressMode, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.longpress-btn[data-long-press-mode]').forEach((button) => {
  const mode = button.dataset.longPressMode;
  if (isLongPressMode(mode)) longPressModeButtons.set(mode, button);
});
const interactBurstModes = document.getElementById('interactBurstModes') as HTMLDivElement;
const interactBurstOptions = document.getElementById('interactBurstOptions') as HTMLDivElement;
const longPressTuningEl = document.getElementById('longPressTuning') as HTMLDivElement;
const longPressWalkHint = document.getElementById('longPressWalkHint') as HTMLDivElement;
const burstFoodPicker = document.getElementById('burstFoodPicker') as HTMLDivElement;
const burstFoodMinus = document.getElementById('burstFoodMinus') as HTMLButtonElement;
const burstFoodPlus = document.getElementById('burstFoodPlus') as HTMLButtonElement;
const burstFoodValue = document.getElementById('burstFoodValue') as HTMLSpanElement;
const burstFoodChips = new Map<FoodId, HTMLButtonElement>();
const burstEdgeButtons = new Map<ChargeBurstEdgeMode, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-burst-edge]').forEach((button) => {
  const edgeMode = button.dataset.burstEdge;
  if (isChargeBurstEdgeMode(edgeMode)) burstEdgeButtons.set(edgeMode, button);
});
const comboNewButton = document.getElementById('comboNew') as HTMLButtonElement;
const comboCount = document.getElementById('comboCount') as HTMLSpanElement;
const comboEmptyNew = document.getElementById('comboEmptyNew') as HTMLButtonElement;
const comboList = document.getElementById('comboList') as HTMLDivElement;
const comboEmpty = document.getElementById('comboEmpty') as HTMLDivElement;
const comboEditor = document.getElementById('comboEditor') as HTMLDivElement;
const comboName = document.getElementById('comboName') as HTMLInputElement;
const comboRingToggle = document.getElementById('comboRingToggle') as HTMLButtonElement;
const comboPreview = document.getElementById('comboPreview') as HTMLButtonElement;
const comboDelete = document.getElementById('comboDelete') as HTMLButtonElement;
const comboSteps = document.getElementById('comboSteps') as HTMLDivElement;
const comboAddSelect = document.getElementById('comboAddSelect') as HTMLSelectElement;
const comboAddBtn = document.getElementById('comboAddBtn') as HTMLButtonElement;
const statusChip = document.getElementById('statusChip') as HTMLSpanElement;
const versionText = document.getElementById('versionText') as HTMLSpanElement;
const quitAppButton = document.getElementById('quitApp') as HTMLButtonElement;
const repoLinkButton = document.getElementById('repoLinkBtn') as HTMLButtonElement;
const starRepoButton = document.getElementById('starRepoBtn') as HTMLButtonElement;
const checkUpdateButton = document.getElementById('checkUpdateBtn') as HTMLButtonElement;
const pageMusic = document.getElementById('pageMusic') as HTMLElement;
const tabMusic = document.getElementById('tabMusic') as HTMLButtonElement;
const pageBubble = document.getElementById('pageBubble') as HTMLElement;
const tabBubble = document.getElementById('tabBubble') as HTMLButtonElement;
const bubblePaneButtons: Partial<Record<BubblePane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.subnav-btn[data-bubble-pane]').forEach((button) => {
  const pane = button.dataset.bubblePane;
  if (pane === 'text' || pane === 'voice') bubblePaneButtons[pane] = button;
});
const bubblePanes: Record<BubblePane, HTMLElement> = {
  text: document.getElementById('bubbleTextPane') as HTMLElement,
  voice: document.getElementById('bubbleVoicePane') as HTMLElement,
};
const bubbleEnabledButton = document.getElementById('bubbleEnabled') as HTMLButtonElement;
const bubbleEnabledDesc = document.getElementById('bubbleEnabledDesc') as HTMLSpanElement;
const bubbleChanceRow = document.getElementById('bubbleChanceRow') as HTMLDivElement;
const bubbleChanceSlider = document.getElementById('bubbleChance') as HTMLInputElement;
const bubbleChanceValue = document.getElementById('bubbleChanceValue') as HTMLSpanElement;
const bubbleMountSelect = document.getElementById('bubbleMountSelect') as HTMLSelectElement;
const bubbleInput = document.getElementById('bubbleInput') as HTMLInputElement;
const bubbleInputCounter = document.getElementById('bubbleInputCounter') as HTMLSpanElement;
const bubbleAddButton = document.getElementById('bubbleAdd') as HTMLButtonElement;
const bubbleCancelButton = document.getElementById('bubbleCancel') as HTMLButtonElement;
let editingBubbleLineIndex: number | null = null;
let editingBubbleLine: CustomBubbleLine | null = null;
let editingBubbleMountInitial = '';
const bubblePreviewButton = document.getElementById('bubblePreview') as HTMLButtonElement;
const bubbleFeedback = document.getElementById('bubbleFeedback') as HTMLDivElement;
const bubbleLinesEl = document.getElementById('bubbleLines') as HTMLDivElement;
const bubbleLinesCard = bubbleLinesEl.closest('.bubble-lines-card') as HTMLDivElement;
const bubbleLinesCount = document.getElementById('bubbleLinesCount') as HTMLSpanElement;
const bubbleMixCheckbox = document.getElementById('bubbleMixBuiltin') as HTMLInputElement;
const bubbleBuiltinToggle = document.getElementById('bubbleBuiltinToggle') as HTMLButtonElement;
const voiceEnabledButton = document.getElementById('voiceEnabled') as HTMLButtonElement;
const sfxEnabledButton = document.getElementById('sfxEnabled') as HTMLButtonElement;
const voiceVolumeRow = document.getElementById('voiceVolumeRow') as HTMLDivElement;
const voiceMuteButton = document.getElementById('voiceMute') as HTMLButtonElement;
const voiceVolumeSlider = document.getElementById('voiceVolume') as HTMLInputElement;
const voiceVolumeValue = document.getElementById('voiceVolumeValue') as HTMLSpanElement;
const voiceClipsEl = document.getElementById('voiceClips') as HTMLDivElement;
const musicStatusChip = document.getElementById('musicStatus') as HTMLSpanElement;
const musicNow = document.getElementById('musicNow') as HTMLDivElement;
const musicNowTitle = document.getElementById('musicNowTitle') as HTMLElement;
const musicNowArtist = document.getElementById('musicNowArtist') as HTMLSpanElement;
const musicElapsed = document.getElementById('musicElapsed') as HTMLSpanElement;
const musicDuration = document.getElementById('musicDuration') as HTMLSpanElement;
const musicProgress = document.getElementById('musicProgress') as HTMLInputElement;
const musicPlayButton = document.getElementById('musicPlay') as HTMLButtonElement;
const musicPrevButton = document.getElementById('musicPrev') as HTMLButtonElement;
const musicNextButton = document.getElementById('musicNext') as HTMLButtonElement;
const musicNotesToggleButton = document.getElementById('musicNotesToggle') as HTMLButtonElement;
const musicHoverButton = document.getElementById('musicHoverBtn') as HTMLButtonElement;
const musicHeadphonesButton = document.getElementById('musicHeadphonesBtn') as HTMLButtonElement;
const musicHeadphonesLabel = document.getElementById('musicHeadphonesLabel') as HTMLSpanElement;
const quickMusicModeSeg = document.getElementById('quickMusicModeSeg') as HTMLDivElement;
const quickMusicModeButtons: Record<QuickMusicMode, HTMLButtonElement> = {
  builtin: document.getElementById('quickMusicModeBuiltin') as HTMLButtonElement,
  media: document.getElementById('quickMusicModeMedia') as HTMLButtonElement,
};
const quickMusicModeHint = document.getElementById('quickMusicModeHint') as HTMLSpanElement;
const musicRandomHint = document.getElementById('musicRandomHint') as HTMLSpanElement;
const musicLoopButton = document.getElementById('musicLoop') as HTMLButtonElement;
const musicMuteButton = document.getElementById('musicMute') as HTMLButtonElement;
const musicVolumeSlider = document.getElementById('musicVolume') as HTMLInputElement;
const musicVolumeValue = document.getElementById('musicVolumeValue') as HTMLSpanElement;
const musicVolumeRow = musicVolumeSlider.closest('.music-volume-row') as HTMLDivElement;
const musicPlaylist = document.getElementById('musicPlaylist') as HTMLDivElement;
const penPig = document.getElementById('penPig') as HTMLElement | null;
const penScene = document.getElementById('penScene') as HTMLDivElement;
const sceneSun = penScene.querySelector<SVGGElement>('#sceneSun') as SVGGElement;
const sceneMoon = penScene.querySelector<SVGGElement>('#sceneMoon') as SVGGElement;
const moonPhasePathEl = penScene.querySelector<SVGPathElement>('#moonPhasePath') as SVGPathElement;
const darkThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

type TuningMode = Exclude<LongPressMode, 'burst'>;

interface TuningFieldDef {
  key: LongPressTuningKey;
  label: string;
  format: (value: number) => string;
}

interface TuningRowRefs {
  label: string;
  value: HTMLSpanElement;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
  format: (value: number) => string;
}

const TUNING_FIELDS: Record<TuningMode, readonly TuningFieldDef[]> = {
  sonic: [
    { key: 'sonicDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
    { key: 'sonicMaxBounces', label: '最大反弹', format: (v) => `${v} 次` },
    { key: 'sonicGravity', label: '重力', format: (v) => `${v}` },
  ],
  laser: [{ key: 'laserDurationMs', label: '持续时间', format: (v) => `${v} ms` }],
  ram: [{ key: 'ramCrackMs', label: '碎裂停留', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  blessing: [{ key: 'blessingHoldMs', label: '贴纸停留', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  herd: [
    { key: 'herdDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` },
    { key: 'herdCount', label: '猪群数量', format: (v) => `${v} 只` },
  ],
  walk: [],
  fire: [{ key: 'fireDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
  squeal: [{ key: 'squealDurationMs', label: '持续时间', format: (v) => `${(v / 1000).toFixed(1)} 秒` }],
};

const COMBO_EFFECT_LABELS: Record<ComboEffect, string> = {
  hearts: '红心粒子',
  burst: '爆出粒子',
};

const radialButtons = new Map<string, HTMLButtonElement>();
const actionTiles = new Map<string, ActionTileRefs>();
const macroTiles = new Map<string, ActionTileRefs>();
const roundRows = new Map<RoundAction, RoundRowRefs>();
interface RandomIdleChipRefs {
  chip: HTMLButtonElement;
  label: string;
  hint: string;
}
const randomIdleActionChips = new Map<RandomIdleAction, RandomIdleChipRefs>();
const musicTrackRows = new Map<MusicTrackId, HTMLButtonElement>();
const musicPoolButtons = new Map<MusicTrackId, HTMLButtonElement>();

let model: PanelModel | null = null;
let radialSignature = '';
let lastOpenSeq = -1;
let quitArmed = false;
let quitArmTimer: number | null = null;
let voicePreviewTimer: number | null = null;
let pendingVoiceVolume: number | null = null;
let voiceVolumeTimer: number | null = null;
let actionsPane: ActionsPane = 'ring';
let interactPane: InteractPane = 'burst';
let renderedTuningMode: LongPressMode | null = null;
const tuningRows = new Map<LongPressTuningKey, TuningRowRefs>();
let busy = false;
let pendingScale: number | null = null;
let scaleTimer: number | null = null;
let pendingPeekScale: number | null = null;
let peekScaleTimer: number | null = null;
let selectedComboId: string | null = null;
let skyTimer: number | null = null;
let skyInterval: number | null = null;
let lastMoonKey = '';
let musicState: MusicState | null = null;
let musicScrollTrackId: MusicTrackId | null = null;
let musicSeeking = false;
let pendingMusicVolume: number | null = null;
let musicVolumeTimer: number | null = null;

/* T-0050: custom title editor state (draft survives XP pushes; reset on save/restore). */
let titleDraftDirty = false;
let titleSavePending = false;
let pendingTitleNote: { kind: 'saved'; value: string } | { kind: 'reset' } | null = null;
const titleTierEls: { el: HTMLDivElement; rangeEl: HTMLSpanElement; nameEl: HTMLSpanElement }[] = [];
const TITLE_ERROR_TEXT: Record<CustomTitleError, string> = {
  empty: '称号不能为空，也不能只有空格',
  invalid: '称号格式无效',
  control: '不能包含控制字符或零宽字符',
  'too-long': `称号最多 ${TITLE_MAX_LENGTH} 个字符`,
};

function pulsePig(): void {
  if (!penPig) return;
  penPig.classList.remove('is-nudged');
  void penPig.offsetWidth;
  penPig.classList.add('is-nudged');
}

/* ---------- T-0034: local-time sky, sunrise/sunset and moon phase ---------- */

function sunPosition(state: SkyState): { x: number; y: number } {
  if (state.kind === 'day') {
    const progress = state.dayProgress ?? 0.5;
    return { x: 104 + progress * 386, y: 92 - Math.sin(Math.PI * progress) * 58 };
  }
  if (state.kind === 'dawn') return { x: 104, y: 96 };
  if (state.kind === 'dusk') return { x: 490, y: 96 };
  return state.nightProgress < 0.5 ? { x: 490, y: 104 } : { x: 104, y: 104 };
}

function moonPosition(state: SkyState): { x: number; y: number } {
  const progress = Math.max(0, Math.min(1, state.nightProgress));
  return { x: 338 - progress * 28, y: 66 - Math.sin(Math.PI * progress) * 26 };
}

function scheduleSkyUpdate(now: Date, state: SkyState): void {
  if (skyTimer !== null) window.clearTimeout(skyTimer);
  const untilChange = state.nextChange.getTime() - now.getTime() + 300;
  const delay = Math.max(1000, Math.min(60 * 60 * 1000, untilChange));
  skyTimer = window.setTimeout(() => {
    skyTimer = null;
    updateSkyScene();
  }, delay);
}

function updateSkyScene(): void {
  const now = new Date();
  let state: SkyState;
  try {
    state = computeSkyState(now);
  } catch (error) {
    console.error('[panel] sky update failed', error);
    return;
  }
  penScene.dataset.sky = state.kind;
  penScene.dataset.moon = state.moon.key;
  penScene.dataset.locationSource = state.locationSource;
  penScene.dataset.sunrise = state.sunrise ? String(state.sunrise.getTime()) : '';
  penScene.dataset.sunset = state.sunset ? String(state.sunset.getTime()) : '';
  penScene.dataset.moonPhase = state.moon.phase.toFixed(4);
  penScene.dataset.moonIllumination = state.moon.illumination.toFixed(3);
  penScene.dataset.sunAltitude = state.sunAltitude.toFixed(1);

  const sun = sunPosition(state);
  sceneSun.style.transform = `translate(${sun.x.toFixed(1)}px, ${sun.y.toFixed(1)}px)`;
  const moon = moonPosition(state);
  sceneMoon.style.transform = `translate(${moon.x.toFixed(1)}px, ${moon.y.toFixed(1)}px)`;
  const moonKey = `${state.moon.key}:${Math.round(state.moon.phase * 200)}`;
  if (moonKey !== lastMoonKey) {
    lastMoonKey = moonKey;
    moonPhasePathEl.setAttribute('d', moonPhasePath(0, 0, 13, state.moon.phase));
  }

  scheduleSkyUpdate(now, state);
}

function syncTheme(): void {
  document.documentElement.dataset.theme = darkThemeQuery.matches ? 'dark' : 'light';
}

function startThemeSync(): void {
  syncTheme();
  darkThemeQuery.addEventListener('change', syncTheme);
  window.addEventListener(
    'pagehide',
    () => {
      stopSkyUpdates();
      darkThemeQuery.removeEventListener('change', syncTheme);
    },
    { once: true },
  );
}

function stopSkyUpdates(): void {
  if (skyTimer !== null) {
    window.clearTimeout(skyTimer);
    skyTimer = null;
  }
  if (skyInterval !== null) {
    window.clearInterval(skyInterval);
    skyInterval = null;
  }
}

function startSkyUpdates(): void {
  if (skyInterval !== null) return;
  updateSkyScene();
  skyInterval = window.setInterval(updateSkyScene, 60_000);
}

function invoke(command: PanelCommand, onDone?: (next: PanelModel | null) => void): void {
  if (busy) return;
  busy = true;
  void api
    .invoke(command)
    .then((next) => {
      if (next) applyModel(next);
      onDone?.(next ?? null);
    })
    .catch((error) => {
      console.error('[panel] invoke failed', error);
      onDone?.(null);
    })
    .finally(() => {
      busy = false;
    });
}

/** Music commands never queue behind / drop on the shared busy flag; state arrives via onMusic. */
function invokeMusic(command: PanelCommand): void {
  void api.invoke(command).catch((error) => console.error('[panel] music invoke failed', error));
}

function clearQuitArm(): void {
  if (quitArmTimer !== null) {
    window.clearTimeout(quitArmTimer);
    quitArmTimer = null;
  }
  if (!quitArmed) return;
  quitArmed = false;
  const quitBtn = radialButtons.get('quit');
  if (quitBtn) {
    quitBtn.classList.remove('is-armed');
    const label = quitBtn.querySelector<HTMLSpanElement>('.item-label');
    if (label) label.textContent = '退出';
  }
  radialHint.classList.remove('is-warn');
}

function showRadialHint(text: string, warn = false): void {
  radialHint.textContent = text;
  radialHint.classList.toggle('is-warn', warn);
  radialHint.hidden = false;
}

function hideRadialHint(): void {
  radialHint.hidden = true;
  radialHint.classList.remove('is-warn');
}

function triggerRadial(item: PanelItem): void {
  if (item.kind === 'quit') {
    if (!quitArmed) {
      quitArmed = true;
      const quitBtn = radialButtons.get('quit');
      if (quitBtn) {
        quitBtn.classList.add('is-armed');
        const label = quitBtn.querySelector<HTMLSpanElement>('.item-label');
        if (label) label.textContent = '确认退出';
      }
      showRadialHint('再点一次退出群友', true);
      if (quitArmTimer !== null) window.clearTimeout(quitArmTimer);
      quitArmTimer = window.setTimeout(() => {
        clearQuitArm();
        hideRadialHint();
      }, 2600);
      return;
    }
    clearQuitArm();
    invoke({ type: 'quit' });
    return;
  }
  clearQuitArm();
  switch (item.kind) {
    case 'action':
      invoke({ type: 'action', action: item.action });
      break;
    case 'macro':
      invoke({ type: 'macro', macroId: item.macroId });
      break;
    case 'sleep':
      invoke({ type: 'sleep' });
      break;
    case 'settings':
      invoke({ type: 'view', view: 'settings' });
      break;
  }
}

function ringSelectionCount(next: PanelModel): number {
  return next.menuActions.length + next.menuMacros.length;
}

function toggleMenuAction(item: ActionItem): void {
  if (busy || !model || !isMenuAction(item.action)) return;
  const selected = model.menuActions.includes(item.action);
  const count = ringSelectionCount(model);
  if (!selected && count >= MENU_ACTION_LIMIT) return;
  if (selected && model.menuActions.length <= 1) return;
  invoke({ type: 'set-menu-action', action: item.action, enabled: !selected });
}

function toggleMenuMacro(item: MacroItem): void {
  if (busy || !model) return;
  const selected = model.menuMacros.includes(item.macroId);
  const combo = item.macroId.startsWith('combo:')
    ? model.combos.find((entry) => comboMacroId(entry.id) === item.macroId)
    : undefined;
  if (!selected && combo && combo.steps.length === 0) return;
  if (!selected && ringSelectionCount(model) >= MENU_ACTION_LIMIT) return;
  invoke({ type: 'set-menu-macro', macroId: item.macroId, enabled: !selected });
}

function previewAction(item: ActionItem): void {
  if (busy) return;
  pulsePig();
  invoke({ type: 'action', action: item.action, keepOpen: true });
}

function previewMacro(item: MacroItem): void {
  if (busy) return;
  pulsePig();
  invoke({ type: 'macro', macroId: item.macroId, keepOpen: true });
}

function changeRound(item: ActionItem, delta: number): void {
  if (busy || !model || !isRoundAction(item.action)) return;
  const current = model.actionRounds[item.action] ?? 1;
  const next = Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, current + delta));
  if (next === current) return;
  invoke({ type: 'set-action-round', action: item.action, rounds: next });
}

function flushPetScale(): void {
  scaleTimer = null;
  if (pendingScale === null) return;
  if (busy) {
    scaleTimer = window.setTimeout(flushPetScale, 40);
    return;
  }
  const next = pendingScale;
  pendingScale = null;
  if (model && model.petScale === next) return;
  invoke({ type: 'set-pet-scale', scale: next });
}

function schedulePetScale(scale: number): void {
  pendingScale = scale;
  petScaleValue.textContent = `${scale}%`;
  setRangeFill(petScaleSlider, ((scale - PET_SCALE_MIN) / (PET_SCALE_MAX - PET_SCALE_MIN)) * 100);
  if (scaleTimer === null) scaleTimer = window.setTimeout(flushPetScale, 50);
}

function flushPeekScale(): void {
  peekScaleTimer = null;
  if (pendingPeekScale === null) return;
  if (busy) {
    peekScaleTimer = window.setTimeout(flushPeekScale, 40);
    return;
  }
  const next = pendingPeekScale;
  pendingPeekScale = null;
  if (model && model.edgePeekScale === next) return;
  invoke({ type: 'set-edge-peek-scale', scale: next });
}

function schedulePeekScale(scale: number): void {
  pendingPeekScale = scale;
  edgePeekScaleValue.textContent = `${scale}%`;
  setRangeFill(
    edgePeekScaleSlider,
    ((scale - EDGE_PEEK_SCALE_MIN) / (EDGE_PEEK_SCALE_MAX - EDGE_PEEK_SCALE_MIN)) * 100,
  );
  if (peekScaleTimer === null) peekScaleTimer = window.setTimeout(flushPeekScale, 50);
}

function changeHeartStyle(style: HeartStyle): void {
  if (busy || !model || model.heartStyle === style) return;
  invoke({ type: 'set-heart-style', style });
}

function changeHeartCount(delta: number): void {
  if (busy || !model) return;
  const next = Math.min(HEART_COUNT_MAX, Math.max(HEART_COUNT_MIN, model.heartCount + delta));
  if (next === model.heartCount) return;
  invoke({ type: 'set-heart-count', count: next });
}

function chooseLongPressMode(mode: LongPressMode): void {
  if (busy || !model || model.longPressMode === mode) return;
  invoke({ type: 'set-long-press-mode', mode });
}

function changeLongPressTuning(key: LongPressTuningKey, delta: number): void {
  if (busy || !model) return;
  const range = LONG_PRESS_TUNING_RANGES[key];
  const current = model.longPressTuning[key];
  const next = Math.min(range.max, Math.max(range.min, current + delta * range.step));
  if (next === current) return;
  invoke({ type: 'set-long-press-tuning', key, value: next });
}

function renderLongPressTuning(mode: LongPressMode, tuning: LongPressTuning): void {
  if (renderedTuningMode !== mode) {
    renderedTuningMode = mode;
    tuningRows.clear();
    longPressTuningEl.replaceChildren();
    const fields = mode === 'burst' ? [] : TUNING_FIELDS[mode];
    longPressTuningEl.hidden = fields.length === 0;
    for (const field of fields) {
      const row = document.createElement('div');
      row.className = 'option-row tuning-row';
      const label = document.createElement('span');
      label.className = 'option-label';
      label.textContent = field.label;
      const stepper = document.createElement('div');
      stepper.className = 'stepper tuning-stepper';
      stepper.setAttribute('role', 'group');
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'round-btn';
      minus.textContent = '−';
      minus.setAttribute('aria-label', `减少${field.label}`);
      const value = document.createElement('span');
      value.className = 'round-value';
      value.setAttribute('aria-live', 'polite');
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'round-btn';
      plus.textContent = '+';
      plus.setAttribute('aria-label', `增加${field.label}`);
      stepper.append(minus, value, plus);
      row.append(label, stepper);
      longPressTuningEl.append(row);
      minus.addEventListener('click', () => changeLongPressTuning(field.key, -1));
      plus.addEventListener('click', () => changeLongPressTuning(field.key, 1));
      tuningRows.set(field.key, {
        label: field.label,
        value,
        minus,
        plus,
        format: field.format,
      });
    }
  }
  const fields = mode === 'burst' ? [] : TUNING_FIELDS[mode];
  longPressTuningEl.hidden = fields.length === 0;
  longPressWalkHint.hidden = mode !== 'walk';
  for (const field of fields) {
    const refs = tuningRows.get(field.key);
    if (!refs) continue;
    const range = LONG_PRESS_TUNING_RANGES[field.key];
    const current = tuning[field.key];
    const text = refs.format(current);
    refs.value.textContent = text;
    refs.minus.disabled = current <= range.min;
    refs.plus.disabled = current >= range.max;
    refs.value.parentElement?.setAttribute('aria-label', `${refs.label}：${text}`);
  }
}

function chooseChargeBurst(mode: ChargeBurstMode): void {
  if (busy || !model) return;
  invoke({ type: 'set-charge-burst-mode', mode });
}

function toggleAccessory(id: AccessoryId): void {
  if (busy || !model) return;
  invoke({ type: 'set-accessory', id, enabled: !model.accessories.includes(id) });
}

function initAccessoryPicker(): void {
  for (const id of ACCESSORY_IDS) {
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
    accessoryPicker.appendChild(chip);
    accessoryChips.set(id, chip);
  }
}

function toggleChargeBurstFood(food: FoodId): void {
  if (busy || !model) return;
  const enabled = !model.chargeBurstFoods.includes(food);
  invoke({ type: 'set-charge-burst-food', food, enabled });
}

function changeChargeBurstFoodRatio(delta: number): void {
  if (busy || !model) return;
  const next = Math.min(
    CHARGE_BURST_FOOD_RATIO_MAX,
    Math.max(CHARGE_BURST_FOOD_RATIO_MIN, model.chargeBurstFoodRatio + delta),
  );
  if (next === model.chargeBurstFoodRatio) return;
  invoke({ type: 'set-charge-burst-food-ratio', ratio: next });
}

function chooseChargeBurstEdgeMode(edgeMode: ChargeBurstEdgeMode): void {
  if (busy || !model || model.chargeBurstEdgeMode === edgeMode) return;
  invoke({ type: 'set-charge-burst-edge-mode', edgeMode });
}

function initBurstFoodPicker(): void {
  for (const food of FOOD_IDS) {
    const meta = FOOD_META[food];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'burst-food-chip';
    chip.dataset.food = food;
    chip.setAttribute('aria-pressed', 'true');
    chip.setAttribute('aria-label', `${meta.label}：混入爆猪`);
    chip.title = `${meta.label}：混入爆猪`;
    chip.innerHTML = renderFoodSvg(food, 'chip');
    chip.addEventListener('click', () => toggleChargeBurstFood(food));
    burstFoodPicker.appendChild(chip);
    burstFoodChips.set(food, chip);
  }
}

function toggleRandomIdle(): void {
  if (busy || !model) return;
  invoke({ type: 'set-random-idle-enabled', enabled: !model.randomIdleEnabled });
}

function toggleRandomIdleAction(action: RandomIdleAction): void {
  if (busy || !model) return;
  const selected = model.randomIdleActions.includes(action);
  if (selected && model.randomIdleActions.length <= 1) return;
  invoke({ type: 'set-random-idle-action', action, enabled: !selected });
}

function changeRandomIdleInterval(bound: 'min' | 'max', delta: number): void {
  if (busy || !model) return;
  const current = bound === 'min' ? model.randomIdleMinSec : model.randomIdleMaxSec;
  const min = bound === 'min' ? RANDOM_IDLE_SEC_MIN : model.randomIdleMinSec;
  const max = bound === 'min' ? model.randomIdleMaxSec : RANDOM_IDLE_SEC_MAX;
  const next = Math.min(max, Math.max(min, current + delta * RANDOM_IDLE_SEC_STEP));
  if (next === current) return;
  invoke({ type: 'set-random-idle-interval', bound, seconds: next });
}

function ensureRandomIdleChips(next: PanelModel): void {
  if (randomIdleActionChips.size > 0) return;
  for (const action of RANDOM_IDLE_ACTIONS) {
    const item = next.items.find(
      (candidate) => candidate.kind === 'action' && candidate.action === action,
    );
    const label = item?.label ?? action;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'random-chip';
    chip.dataset.idleAction = action;
    chip.textContent = label;
    chip.addEventListener('click', () => toggleRandomIdleAction(action));
    randomIdleActionChips.set(action, { chip, label, hint: item?.hint ?? '' });
    randomIdleActionsEl.appendChild(chip);
  }
}

function toggleLockScreen(): void {
  if (busy || !model) return;
  const enabled = !model.lockScreen;
  invoke({ type: 'set-lock-screen', enabled });
}

function changeLockScreenCount(delta: number): void {
  if (busy || !model) return;
  const next = Math.min(
    LOCK_SCREEN_COUNT_MAX,
    Math.max(LOCK_SCREEN_COUNT_MIN, model.lockScreenCount + delta),
  );
  if (next === model.lockScreenCount) return;
  invoke({ type: 'set-lock-screen-count', count: next });
}

const RANDOM_FOOD_CHIP_SVG =
  '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">' +
  '<rect x="5" y="5" width="22" height="22" rx="6.5" fill="#fff3dc" stroke="#c86841" stroke-width="2.1"/>' +
  '<circle cx="11.2" cy="11.2" r="2" fill="#c86841"/>' +
  '<circle cx="20.8" cy="11.2" r="2" fill="#e59a3e"/>' +
  '<circle cx="16" cy="16" r="2.1" fill="#c86841"/>' +
  '<circle cx="11.2" cy="20.8" r="2" fill="#6b9652"/>' +
  '<circle cx="20.8" cy="20.8" r="2" fill="#c86841"/>' +
  '</svg>';

const RANDOM_FOOD_PANEL_SVG =
  '<svg viewBox="0 0 84 54" fill="none" aria-hidden="true">' +
  '<ellipse cx="42" cy="46.5" rx="22" ry="4.2" fill="rgba(120,76,40,0.14)"/>' +
  '<g transform="rotate(-7 42 26)">' +
  '<rect x="23" y="8" width="38" height="36" rx="10" fill="#fff5e2" stroke="#c86841" stroke-width="2.4"/>' +
  '<circle cx="33.5" cy="18" r="3" fill="#c86841"/>' +
  '<circle cx="50.5" cy="18" r="3" fill="#e59a3e"/>' +
  '<circle cx="42" cy="26" r="3.2" fill="#d9534f"/>' +
  '<circle cx="33.5" cy="34" r="3" fill="#6b9652"/>' +
  '<circle cx="50.5" cy="34" r="3" fill="#c86841"/>' +
  '</g>' +
  '<path d="M67 13l1.6 3.2 3.4 1.6-3.4 1.6L67 22.6l-1.6-3.2-3.4-1.6 3.4-1.6z" fill="#e59a3e"/>' +
  '<circle cx="16" cy="18" r="2.3" fill="#e67e66"/>' +
  '</svg>';

function foodChoiceLabel(food: FeedFoodChoice): string {
  return food === 'random' ? '随机零食' : FOOD_META[food].label;
}

function renderSelectedFood(food: FeedFoodChoice): void {
  selectedFood = food;
  const label = foodChoiceLabel(food);
  feedArt.innerHTML = food === 'random' ? RANDOM_FOOD_PANEL_SVG : renderFoodSvg(food, 'panel');
  feedTitle.textContent = `喂食 · ${label}`;
  feedBtnLabel.textContent = '喂食';
  feedSweetPotatoButton.title =
    food === 'random' ? '随机喂给小猪一种食物' : `喂给小猪${label}`;
  for (const [id, chip] of foodChips) {
    chip.setAttribute('aria-checked', String(id === food));
  }
}

function selectFood(food: FeedFoodChoice, persist = true): void {
  renderSelectedFood(food);
  if (!persist) return;
  invoke({ type: 'set-feed-food', food });
}

function initFoodPicker(): void {
  for (const food of FEED_FOOD_CHOICES) {
    const label = foodChoiceLabel(food);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'food-chip';
    chip.setAttribute('role', 'radio');
    chip.setAttribute('aria-label', label);
    chip.setAttribute('aria-checked', String(food === selectedFood));
    chip.title = food === 'random' ? '随机零食（每次投喂随机抽一种）' : label;
    chip.dataset.food = food;
    chip.innerHTML = food === 'random' ? RANDOM_FOOD_CHIP_SVG : renderFoodSvg(food, 'chip');
    chip.addEventListener('click', () => selectFood(food));
    foodPicker.appendChild(chip);
    foodChips.set(food, chip);
  }
  renderSelectedFood(selectedFood);
}

function feedSelectedFood(): void {
  if (busy || !model) return;
  invoke({ type: 'feed', food: selectedFood });
}

/* ---------- T-0048/50: progression + custom title subpage ---------- */

function initTitleLadder(): void {
  titleLadder.replaceChildren();
  titleTierEls.length = 0;
  TITLE_TIERS.forEach((tier, index) => {
    const item = document.createElement('div');
    item.className = 'title-tier';
    item.dataset.tier = String(index);
    item.setAttribute('role', 'listitem');
    const left = document.createElement('span');
    left.className = 'title-tier-left';
    const dot = document.createElement('span');
    dot.className = 'title-tier-dot';
    dot.setAttribute('aria-hidden', 'true');
    const range = document.createElement('span');
    range.className = 'title-tier-range';
    range.textContent =
      tier.maxLevel === null ? `Lv.${tier.minLevel}+` : `Lv.${tier.minLevel}–${tier.maxLevel}`;
    left.append(dot, range);
    const name = document.createElement('span');
    name.className = 'title-tier-name';
    name.textContent = tier.title;
    item.append(left, name);
    titleLadder.appendChild(item);
    titleTierEls.push({ el: item, rangeEl: range, nameEl: name });
  });
}

function setTitleFeedback(text: string, kind: 'hint' | 'error' | 'ok' = 'hint'): void {
  titleFeedback.textContent = text;
  titleFeedback.dataset.kind = kind;
}

function updateTitleDraftUi(): void {
  const trimmed = titleInput.value.trim();
  const chars = Array.from(trimmed).length;
  titleCounter.textContent = `${chars} / ${TITLE_MAX_LENGTH}`;
  titleCounter.classList.toggle('is-over', chars > TITLE_MAX_LENGTH);
  titleResetButton.disabled = !model || model.customTitle === '';
  titleSaveButton.disabled = !model || trimmed === '' || trimmed === model.customTitle;
}

function syncTitlePanel(next: PanelModel): void {
  const info = progressionFor(next.petXp, next.customTitle);
  const percent = Math.round(info.progress * 100);
  titleHero.dataset.tier = String(info.tierIndex);
  titleLevelBadge.textContent = `Lv.${info.level}`;
  titleCurrentName.textContent = info.title;
  titleCurrentName.classList.toggle('is-custom', info.isCustom);
  const nextTierHint = info.nextTier
    ? `下一称号「${info.nextTier.title}」Lv.${info.nextTier.level}`
    : '已达最高称号';
  titleCurrentMeta.textContent = info.isCustom
    ? `自定义称号 · 默认「${info.defaultTitle}」 · ${nextTierHint}`
    : `默认称号 · ${nextTierHint}`;
  titleXpBadge.textContent = `成长值 ${info.xp}`;
  titleProgressFill.style.width = `${percent}%`;
  titleProgress.setAttribute('aria-valuemax', String(info.levelSpan));
  titleProgress.setAttribute('aria-valuenow', String(info.xpIntoLevel));
  titleProgress.setAttribute(
    'aria-valuetext',
    `Lv.${info.level} ${info.xpIntoLevel}/${info.levelSpan} 成长值`,
  );
  titleProgressText.textContent = `${info.xpIntoLevel} / ${info.levelSpan} 成长值`;
  titleNextText.textContent = `距 Lv.${info.nextLevel} 还差 ${info.xpToNext}`;
  titleTodayText.textContent = `今日成长值 ${next.xpToday} / ${next.xpDailyCap}`;
  titleTierEls.forEach((refs, index) => {
    const current = index === info.tierIndex;
    refs.el.classList.toggle('is-current', current);
    if (current) refs.el.setAttribute('aria-current', 'true');
    else refs.el.removeAttribute('aria-current');
  });

  if (!titleDraftDirty && !titleSavePending) {
    if (titleInput.value !== next.customTitle) titleInput.value = next.customTitle;
  }
  if (pendingTitleNote) {
    if (pendingTitleNote.kind === 'saved' && next.customTitle === pendingTitleNote.value) {
      pendingTitleNote = null;
      titleDraftDirty = false;
      titleInput.value = next.customTitle;
      setTitleFeedback('已保存，悬停小猪时就会显示新称号', 'ok');
    } else if (pendingTitleNote.kind === 'reset' && next.customTitle === '') {
      pendingTitleNote = null;
      titleDraftDirty = false;
      titleInput.value = '';
      setTitleFeedback('已恢复默认称号', 'ok');
    }
  }
  updateTitleDraftUi();
}

function saveCustomTitle(): void {
  if (busy || !model) return;
  const result = validateCustomTitle(titleInput.value);
  if (!result.ok) {
    setTitleFeedback(TITLE_ERROR_TEXT[result.reason], 'error');
    updateTitleDraftUi();
    return;
  }
  if (result.value === model.customTitle) {
    setTitleFeedback(model.customTitle ? '当前已在用这个称号' : '当前使用默认称号', 'hint');
    return;
  }
  titleSavePending = true;
  titleDraftDirty = false;
  pendingTitleNote = { kind: 'saved', value: result.value };
  invoke({ type: 'set-custom-title', title: result.value }, (next) => {
    titleSavePending = false;
    if (!next || next.customTitle !== result.value) {
      pendingTitleNote = null;
      titleDraftDirty = false;
      setTitleFeedback('保存失败，已保留原称号', 'error');
    }
  });
}

function restoreDefaultTitle(): void {
  if (busy || !model) return;
  if (model.customTitle === '') {
    setTitleFeedback('当前已是默认称号', 'hint');
    return;
  }
  titleDraftDirty = false;
  pendingTitleNote = { kind: 'reset' };
  invoke({ type: 'set-custom-title', title: '' }, (next) => {
    if (!next || next.customTitle !== '') {
      pendingTitleNote = null;
      setTitleFeedback('恢复默认失败', 'error');
    }
  });
}

function onTitleInput(): void {
  titleDraftDirty = titleInput.value !== (model?.customTitle ?? '');
  pendingTitleNote = null;
  setTitleFeedback('保存后，悬停小猪和面板都会显示新称号', 'hint');
  updateTitleDraftUi();
}

/* ---------- Action / macro tiles + rounds rows ---------- */

function buildActionTile(item: ActionItem): HTMLDivElement {
  const tile = document.createElement('div');
  tile.className = `action-tile tone-${item.tone}`;
  tile.dataset.id = item.id;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'tile-toggle';
  toggle.title = item.hint;
  toggle.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="tile-label"></span><span class="tile-check" aria-hidden="true"></span>`;
  (toggle.querySelector('.tile-label') as HTMLSpanElement).textContent = item.label;
  toggle.addEventListener('click', () => toggleMenuAction(item));

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'tile-play';
  play.title = `试播「${item.label}」`;
  play.setAttribute('aria-label', `试播：${item.label}`);
  play.innerHTML = ICON_PLAY;
  play.addEventListener('click', () => previewAction(item));

  tile.append(toggle, play);
  actionTiles.set(item.id, { tile, toggle });
  return tile;
}

function buildMacroTile(item: MacroItem): HTMLDivElement {
  const tile = document.createElement('div');
  tile.className = `action-tile tone-${item.tone}`;
  tile.dataset.id = item.id;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'tile-toggle';
  toggle.title = item.hint;
  toggle.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="tile-label"></span><span class="tile-check" aria-hidden="true"></span>`;
  (toggle.querySelector('.tile-label') as HTMLSpanElement).textContent = item.label;
  toggle.addEventListener('click', () => toggleMenuMacro(item));

  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'tile-play';
  play.title = `试播「${item.label}」`;
  play.setAttribute('aria-label', `试播：${item.label}`);
  play.innerHTML = ICON_PLAY;
  play.addEventListener('click', () => previewMacro(item));

  tile.append(toggle, play);
  macroTiles.set(item.id, { tile, toggle });
  return tile;
}

function buildRoundRow(item: ActionItem, action: RoundAction): HTMLDivElement {
  const row = document.createElement('div');
  row.className = `round-row tone-${item.tone}`;
  row.dataset.id = item.id;
  row.title = `${item.label}：${item.hint}`;
  row.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="round-label"></span>`;
  (row.querySelector('.round-label') as HTMLSpanElement).textContent = item.label;

  const stepper = document.createElement('div');
  stepper.className = 'stepper';
  stepper.setAttribute('role', 'group');
  stepper.setAttribute('aria-label', `${item.label}轮数`);

  const minus = document.createElement('button');
  minus.type = 'button';
  minus.className = 'round-btn';
  minus.textContent = '−';
  minus.setAttribute('aria-label', `减少${item.label}轮数`);
  minus.addEventListener('click', () => changeRound(item, -1));

  const value = document.createElement('span');
  value.className = 'round-value';
  value.setAttribute('aria-live', 'polite');

  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'round-btn';
  plus.textContent = '+';
  plus.setAttribute('aria-label', `增加${item.label}轮数`);
  plus.addEventListener('click', () => changeRound(item, 1));

  stepper.append(minus, value, plus);
  row.append(stepper);
  roundRows.set(action, { row, value, minus, plus });
  return row;
}

function buildRadialButton(item: PanelItem): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.id = item.id;
  button.className = `radial-item tone-${item.tone}${item.kind === 'quit' ? ' is-quit' : ''}`;
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  button.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="item-label"></span>`;
  const label = button.querySelector('.item-label') as HTMLSpanElement;
  label.textContent = item.label;
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
  button.classList.toggle('is-active', !!item.active);
  button.addEventListener('click', () => triggerRadial(item));
  const showHint = (): void => {
    const current = model?.items.find((entry) => entry.id === item.id) ?? item;
    if (current.kind === 'quit' && quitArmed) showRadialHint('再点一次退出群友', true);
    else showRadialHint(current.hint, current.kind === 'quit');
  };
  const onLeave = (): void => {
    if (item.kind === 'quit' && quitArmed) clearQuitArm();
    hideRadialHint();
  };
  button.addEventListener('pointerenter', showHint);
  button.addEventListener('focus', showHint);
  button.addEventListener('pointerleave', onLeave);
  button.addEventListener('blur', onLeave);
  return button;
}

function menuItems(next: PanelModel): PanelItem[] {
  return next.items.filter((item) => {
    if (item.kind === 'sleep' || item.kind === 'settings' || item.kind === 'quit') return true;
    if (item.kind === 'action' && isMenuAction(item.action)) {
      return next.menuActions.includes(item.action);
    }
    if (item.kind === 'macro') return next.menuMacros.includes(item.macroId);
    return false;
  });
}

function radialItemsSignature(next: PanelModel): string {
  return menuItems(next)
    .map((item) => `${item.id}:${item.kind}:${item.icon}:${item.tone}`)
    .join('|');
}

function renderRadial(next: PanelModel): void {
  clearQuitArm();
  hideRadialHint();
  radialNav.replaceChildren();
  radialButtons.clear();
  const items = menuItems(next);
  radialSignature = radialItemsSignature(next);
  const count = items.length;
  const radius = count <= 7 ? 138 : count <= 10 ? 141 : count <= 12 ? 144 : 148;
  radialView.style.setProperty('--radius', `${radius}px`);
  items.forEach((item, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(1, count);
    const button = buildRadialButton(item);
    button.style.setProperty('--dx', `${(Math.cos(angle) * radius).toFixed(1)}px`);
    button.style.setProperty('--dy', `${(Math.sin(angle) * radius).toFixed(1)}px`);
    button.style.setProperty('--i', String(index));
    radialNav.appendChild(button);
    radialButtons.set(item.id, button);
  });
}

function replayRadialEntrance(): void {
  const ring = radialView.querySelector<HTMLElement>('.radial-ring');
  if (ring) {
    ring.style.animation = 'none';
    void ring.offsetWidth;
    ring.style.removeProperty('animation');
  }
  for (const button of radialButtons.values()) {
    button.style.animation = 'none';
    void button.offsetWidth;
    button.style.removeProperty('animation');
  }
}

function syncActionsHeader(next: PanelModel): void {
  const isCombos = actionsPane === 'combos';
  selectionCount.hidden = isCombos;
  comboCount.hidden = !isCombos;
  comboNewButton.hidden = !isCombos;
  if (actionsPane === 'rounds') {
    const tuned = Object.values(next.actionRounds).filter((v) => (v ?? 1) > 1).length;
    selectionCount.textContent = tuned > 0 ? `已调 ${tuned} 项` : '全为 1 轮';
    resetRoundsBtn.hidden = false;
    resetRoundsBtn.disabled = tuned === 0;
  } else {
    selectionCount.textContent = `${ringSelectionCount(next)} / ${MENU_ACTION_LIMIT}`;
    resetRoundsBtn.hidden = true;
    if (isCombos) {
      comboCount.textContent = `${next.combos.length} / ${COMBO_LIMIT}`;
      comboNewButton.disabled = next.combos.length >= COMBO_LIMIT;
    }
  }
}

function setActionsPane(pane: ActionsPane): void {
  actionsPane = pane;
  for (const key of ACTIONS_PANES) {
    actionsPaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    actionsPanes[key].hidden = key !== pane;
  }
  if (model) syncActionsHeader(model);
}

function setInteractPane(pane: InteractPane): void {
  interactPane = pane;
  for (const key of INTERACT_PANES) {
    interactPaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    interactPanes[key].hidden = key !== pane;
  }
  if (pane === 'burst' && model) {
    const mode = isLongPressMode(model.longPressMode)
      ? model.longPressMode
      : LONG_PRESS_MODE_DEFAULT;
    renderLongPressTuning(mode, model.longPressTuning);
  }
}

function invokeNow(command: PanelCommand): void {
  void api.invoke(command).catch((error) => console.error('[panel] invoke failed', error));
}

function setBubbleFeedback(text: string, kind: 'ok' | 'error' | '' = ''): void {
  bubbleFeedback.textContent = text;
  if (kind) bubbleFeedback.dataset.kind = kind;
  else delete bubbleFeedback.dataset.kind;
}

function setBubblePane(pane: BubblePane): void {
  bubblePane = pane;
  if (pane !== 'text') closeBubbleMountMenu();
  for (const key of ['text', 'voice'] as const) {
    bubblePaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    bubblePanes[key].hidden = key !== pane;
  }
}

function isCustomBubbleMount(value: string): value is BubbleMountId {
  return CUSTOM_BUBBLE_TRIGGERS.includes(value as BubbleMountId);
}

function selectedBubbleMount(): BubbleMountId | undefined {
  const value = bubbleMountSelect.value;
  return isCustomBubbleMount(value) ? value : undefined;
}

function buildBubbleMountSelect(): void {
  const groups: Array<[string, BubbleMountId[]]> = [
    ['场景', CUSTOM_BUBBLE_TRIGGERS.filter((id) => !BUBBLE_MOUNTS[id].alwaysShow)],
    ['里程碑', CUSTOM_BUBBLE_TRIGGERS.filter((id) => BUBBLE_MOUNTS[id].alwaysShow)],
  ];
  const frag = document.createDocumentFragment();
  const all = document.createElement('option');
  all.value = '';
  all.textContent = '全部场景';
  frag.appendChild(all);
  for (const [label, ids] of groups) {
    if (ids.length === 0) continue;
    const optgroup = document.createElement('optgroup');
    optgroup.label = label;
    for (const id of ids) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = BUBBLE_MOUNTS[id].label;
      optgroup.appendChild(option);
    }
    frag.appendChild(optgroup);
  }
  bubbleMountSelect.replaceChildren(frag);
}

function previewBubbleLine(text?: string): void {
  const mount = selectedBubbleMount();
  if (text) invokeNow({ type: 'preview-bubble', text });
  else if (mount) invokeNow({ type: 'preview-bubble', mount });
  else invokeNow({ type: 'preview-bubble' });
}

function lineMounts(line: CustomBubbleLine): BubbleMountId[] {
  return CUSTOM_BUBBLE_TRIGGERS.filter((id) => line.mounts?.includes(id));
}

function buildLineMountBadge(line: CustomBubbleLine, index: number): HTMLButtonElement {
  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'bubble-line-mount';
  badge.dataset.lineIndex = String(index);
  const mounts = lineMounts(line);
  const labels = mounts.map((id) => BUBBLE_MOUNTS[id].label);
  badge.textContent =
    mounts.length === 0 ? '全部' : mounts.length === 1 ? labels[0] : `${labels[0]}+${mounts.length - 1}`;
  badge.title = mounts.length === 0 ? '全部场景可用' : `适用：${labels.join('、')}`;
  badge.setAttribute('aria-haspopup', 'dialog');
  badge.setAttribute('aria-expanded', String(bubbleMountMenuIndex === index));
  badge.setAttribute(
    'aria-label',
    `台词「${line.text}」的适用场景：${mounts.length === 0 ? '全部场景' : labels.join('、')}`,
  );
  badge.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleBubbleMountMenu(index);
  });
  return badge;
}

function closeBubbleMountMenu(): void {
  bubbleMountMenuIndex = null;
  bubbleLinesCard.querySelector('.bubble-mount-menu')?.remove();
  for (const badge of bubbleLinesEl.querySelectorAll<HTMLButtonElement>('.bubble-line-mount')) {
    badge.setAttribute('aria-expanded', 'false');
  }
}

function toggleBubbleMountMenu(index: number): void {
  if (bubbleMountMenuIndex === index) {
    closeBubbleMountMenu();
    return;
  }
  bubbleMountMenuIndex = index;
  renderBubbleMountMenu();
}

function positionBubbleMountMenu(menu: HTMLElement, badge: HTMLElement): void {
  const cardRect = bubbleLinesCard.getBoundingClientRect();
  const badgeRect = badge.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const gap = 4;
  const pad = 6;
  const maxLeft = Math.max(pad, cardRect.width - menuRect.width - pad);
  const left = Math.min(Math.max(pad, badgeRect.left - cardRect.left), maxLeft);
  let top = badgeRect.bottom - cardRect.top + gap;
  if (top + menuRect.height > cardRect.height - pad) {
    const above = badgeRect.top - cardRect.top - gap - menuRect.height;
    top = above >= pad ? above : Math.max(pad, cardRect.height - menuRect.height - pad);
  }
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
}

function renderBubbleMountMenu(): void {
  bubbleLinesCard.querySelector('.bubble-mount-menu')?.remove();
  for (const badge of bubbleLinesEl.querySelectorAll<HTMLButtonElement>('.bubble-line-mount')) {
    badge.setAttribute('aria-expanded', String(Number(badge.dataset.lineIndex) === bubbleMountMenuIndex));
  }
  const index = bubbleMountMenuIndex;
  if (index === null || !model || bubbleBuiltinView) return;
  const line = model.bubbleCustomLines[index];
  const badge = bubbleLinesEl.querySelector<HTMLButtonElement>(
    `.bubble-line-mount[data-line-index="${index}"]`,
  );
  if (!line || !badge) {
    bubbleMountMenuIndex = null;
    return;
  }
  const mounts = lineMounts(line);
  const menu = document.createElement('div');
  menu.className = 'bubble-mount-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', `台词「${line.text}」的适用场景`);

  const head = document.createElement('div');
  head.className = 'bubble-mount-menu-head';
  const title = document.createElement('span');
  title.textContent = '适用场景';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'bubble-mount-reset';
  reset.textContent = '全部场景';
  reset.title = '不限制场景（全部场景可用）';
  reset.setAttribute('aria-pressed', String(mounts.length === 0));
  reset.addEventListener('click', () => setBubbleLineMounts(index, []));
  head.append(title, reset);

  const list = document.createElement('div');
  list.className = 'bubble-mount-menu-list';
  for (const id of CUSTOM_BUBBLE_TRIGGERS) {
    const option = document.createElement('label');
    option.className = 'bubble-mount-option';
    option.title = `仅在「${BUBBLE_MOUNTS[id].label}」场景使用`;
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = mounts.includes(id);
    checkbox.dataset.mount = id;
    checkbox.addEventListener('change', () => {
      const current = lineMounts(model?.bubbleCustomLines[index] ?? line);
      const next = checkbox.checked
        ? [...current, id]
        : current.filter((mount) => mount !== id);
      setBubbleLineMounts(index, next);
    });
    const label = document.createElement('span');
    label.textContent = BUBBLE_MOUNTS[id].label;
    option.append(checkbox, label);
    list.appendChild(option);
  }
  menu.append(head, list);
  menu.addEventListener('pointerdown', (event) => event.stopPropagation());
  bubbleLinesCard.appendChild(menu);
  positionBubbleMountMenu(menu, badge);
}

function setBubbleLineMounts(index: number, mounts: BubbleMountId[]): void {
  if (!model) return;
  if (busy) {
    renderBubbleMountMenu();
    return;
  }
  const ordered = CUSTOM_BUBBLE_TRIGGERS.filter((id) => mounts.includes(id));
  const lines = model.bubbleCustomLines.map((line, i) => {
    if (i !== index) return line;
    return ordered.length > 0 ? { text: line.text, mounts: ordered } : { text: line.text };
  });
  invoke({ type: 'set-bubble-custom-lines', lines }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (model) syncBubblePanel(model);
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(
      ordered.length === 0
        ? '全部场景'
        : `适用于「${ordered.map((id) => BUBBLE_MOUNTS[id].label).join('、')}」`,
      'ok',
    );
  });
}

function finishBubbleEdit(): void {
  editingBubbleLineIndex = null;
  editingBubbleLine = null;
  editingBubbleMountInitial = '';
  bubbleInput.value = '';
  bubbleInputCounter.textContent = `0 / ${BUBBLE_LINE_MAX_LENGTH}`;
  bubbleInputCounter.classList.remove('is-over');
  bubbleAddButton.textContent = '添加';
  bubbleCancelButton.hidden = true;
  updateBubbleInputState();
}

function beginBubbleEdit(index: number): void {
  if (busy || !model) return;
  const line = model.bubbleCustomLines[index];
  if (!line) return;
  bubbleMountMenuIndex = null;
  editingBubbleLineIndex = index;
  editingBubbleLine = line;
  bubbleInput.value = line.text;
  bubbleMountSelect.value = line.mounts?.length === 1 ? line.mounts[0] : '';
  editingBubbleMountInitial = bubbleMountSelect.value;
  bubbleAddButton.textContent = '保存';
  bubbleCancelButton.hidden = false;
  if (bubbleBuiltinView) {
    bubbleBuiltinView = false;
    bubbleLinesSignature = '';
    syncBubblePanel(model);
  }
  updateBubbleInputState();
  bubbleInput.focus();
  setBubbleFeedback('正在编辑台词，保存后生效', '');
}

function updateBubbleInputState(): void {
  const text = bubbleInput.value.trim();
  const chars = bubbleLineLength(text);
  bubbleInputCounter.textContent = `${chars} / ${BUBBLE_LINE_MAX_LENGTH}`;
  bubbleInputCounter.classList.toggle('is-over', chars > BUBBLE_LINE_MAX_LENGTH);
  const lines = model?.bubbleCustomLines.length ?? 0;
  bubbleAddButton.disabled =
    busy || !model || text === '' || chars > BUBBLE_LINE_MAX_LENGTH || lines >= BUBBLE_LINES_MAX;
}

function addBubbleLine(): void {
  if (busy || !model) return;
  const result = validateBubbleLine(bubbleInput.value);
  if (!result.ok) {
    setBubbleFeedback(
      result.reason === 'empty'
        ? '请输入台词'
        : result.reason === 'too-long'
          ? `最多 ${BUBBLE_LINE_MAX_LENGTH} 个字`
          : result.reason === 'control'
            ? '包含不可用字符'
            : '台词无效',
      'error',
    );
    return;
  }
  if (editingBubbleLineIndex !== null && editingBubbleLine) {
    const editingIndex = editingBubbleLineIndex;
    if (
      model.bubbleCustomLines.some(
        (line, index) => index !== editingIndex && line.text === result.value,
      )
    ) {
      setBubbleFeedback('这条台词已经有了', 'error');
      return;
    }
    const mount = selectedBubbleMount();
    const mountChanged = bubbleMountSelect.value !== editingBubbleMountInitial;
    const mounts = mountChanged
      ? mount
        ? [mount]
        : undefined
      : editingBubbleLine.mounts;
    const updated: CustomBubbleLine =
      mounts && mounts.length > 0
        ? { text: result.value, mounts: [...mounts] }
        : { text: result.value };
    const nextLines = model.bubbleCustomLines.map((line, index) =>
      index === editingIndex ? updated : line,
    );
    invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
      if (!next) {
        setBubbleFeedback('保存失败，请重试', 'error');
        return;
      }
      finishBubbleEdit();
      setBubbleFeedback('已更新台词', 'ok');
    });
    return;
  }
  if (model.bubbleCustomLines.some((line) => line.text === result.value)) {
    setBubbleFeedback('这条台词已经有了', 'error');
    return;
  }
  if (model.bubbleCustomLines.length >= BUBBLE_LINES_MAX) {
    setBubbleFeedback(`最多添加 ${BUBBLE_LINES_MAX} 条台词`, 'error');
    return;
  }
  const mount = selectedBubbleMount();
  const newLine: CustomBubbleLine = mount
    ? { text: result.value, mounts: [mount] }
    : { text: result.value };
  const nextLines = [...model.bubbleCustomLines, newLine];
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    bubbleInput.value = '';
    bubbleInputCounter.textContent = `0 / ${BUBBLE_LINE_MAX_LENGTH}`;
    bubbleInputCounter.classList.remove('is-over');
    setBubbleFeedback(
      mount
        ? `已添加到「${BUBBLE_MOUNTS[mount].label}」`
        : `已添加「${result.value}」`,
      'ok',
    );
    updateBubbleInputState();
  });
}

function removeBubbleLine(index: number): void {
  if (busy || !model) return;
  bubbleMountMenuIndex = null;
  const nextLines = model.bubbleCustomLines.filter((_, i) => i !== index);
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('删除失败，请重试', 'error');
      return;
    }
    if (editingBubbleLineIndex !== null) {
      if (editingBubbleLineIndex === index) finishBubbleEdit();
      else if (editingBubbleLineIndex > index) editingBubbleLineIndex -= 1;
    }
    setBubbleFeedback(nextLines.length === 0 ? '未添加时使用内置台词' : '已删除', '');
    updateBubbleInputState();
  });
}

function toggleBubbleBuiltinView(): void {
  bubbleBuiltinView = !bubbleBuiltinView;
  bubbleMountMenuIndex = null;
  if (editingBubbleLineIndex !== null && bubbleBuiltinView) finishBubbleEdit();
  if (model) {
    bubbleLinesSignature = '';
    syncBubblePanel(model);
  }
}

function buildBuiltinLineButton(text: string, mount: BubbleMountId): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bubble-builtin-line';
  button.textContent = text;
  button.title = `试说：${text}`;
  button.addEventListener('click', () => invokeNow({ type: 'preview-bubble', mount, text }));
  return button;
}

function toggleBuiltinLine(key: string, checked: boolean, checkbox: HTMLInputElement): void {
  if (!model) return;
  if (busy) {
    checkbox.checked = !model.bubbleDisabledLines.includes(key);
    return;
  }
  const disabled = model.bubbleDisabledLines.filter((item) => item !== key);
  if (!checked) disabled.push(key);
  invoke({ type: 'set-bubble-disabled-lines', keys: disabled }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (model) syncBubblePanel(model);
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(checked ? '已启用这条内置台词' : '已停用这条内置台词', 'ok');
  });
}

function toggleBuiltinMount(mount: BubbleMountId, enabled: boolean, checkbox: HTMLInputElement): void {
  if (!model) return;
  if (busy) {
    checkbox.checked = !model.bubbleDisabledMounts.includes(mount);
    return;
  }
  const disabled = new Set(model.bubbleDisabledMounts);
  if (enabled) disabled.delete(mount);
  else disabled.add(mount);
  const mounts = BUBBLE_MOUNT_IDS.filter((id) => disabled.has(id));
  invoke({ type: 'set-bubble-disabled-mounts', mounts }, (next) => {
    if (!next) {
      bubbleLinesSignature = '';
      if (model) syncBubblePanel(model);
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(
      enabled
        ? `已启用「${BUBBLE_MOUNTS[mount].label}」内置台词`
        : `已停用「${BUBBLE_MOUNTS[mount].label}」内置台词`,
      'ok',
    );
  });
}

function buildBuiltinLineRow(
  text: string,
  key: string,
  mount: BubbleMountId,
  mountDisabled: boolean,
  disabledLines: readonly string[],
): HTMLDivElement {
  const item = document.createElement('div');
  item.className = 'bubble-builtin-item';
  item.dataset.builtinKey = key;
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'bubble-builtin-check';
  checkbox.checked = !mountDisabled && !disabledLines.includes(key);
  checkbox.disabled = mountDisabled;
  checkbox.title = mountDisabled ? '该场景内置台词已停用' : '启用或停用这条内置台词';
  checkbox.setAttribute('aria-label', `启用内置台词：${text}`);
  checkbox.addEventListener('change', () => toggleBuiltinLine(key, checkbox.checked, checkbox));
  item.append(checkbox, buildBuiltinLineButton(text, mount));
  return item;
}

function renderBuiltinDictionary(next: PanelModel): void {
  const disabledMounts = next.bubbleDisabledMounts;
  const disabledLines = next.bubbleDisabledLines;
  for (const id of BUBBLE_MOUNT_IDS) {
    const spec: BubbleMountSpec = BUBBLE_MOUNTS[id];
    const mountDisabled = disabledMounts.includes(id);
    const group = document.createElement('div');
    group.className = `bubble-builtin-group${mountDisabled ? ' is-mount-disabled' : ''}`;
    const head = document.createElement('div');
    head.className = 'bubble-builtin-head';
    const name = document.createElement('strong');
    name.textContent = spec.label;
    const info = document.createElement('span');
    info.className = 'bubble-builtin-info';
    info.textContent = spec.alwaysShow
      ? '里程碑 · 必显'
      : spec.allowCustom
        ? '可自定义'
        : '固定台词';
    const meta = document.createElement('span');
    meta.className = 'bubble-builtin-meta';
    const enabledBase = spec.builtinLines.filter(
      (line) => !disabledLines.includes(builtinBubbleLineKey(id, 'base', line)),
    ).length;
    meta.textContent = mountDisabled ? '已停用' : `启用 ${enabledBase}/${spec.builtinLines.length}`;
    const mountToggle = document.createElement('label');
    mountToggle.className = 'bubble-builtin-mount';
    mountToggle.title = '启用该场景的内置台词';
    const mountCheckbox = document.createElement('input');
    mountCheckbox.type = 'checkbox';
    mountCheckbox.dataset.builtinMount = id;
    mountCheckbox.checked = !mountDisabled;
    mountCheckbox.setAttribute('aria-label', `启用「${spec.label}」的内置台词`);
    mountCheckbox.addEventListener('change', () =>
      toggleBuiltinMount(id, mountCheckbox.checked, mountCheckbox),
    );
    const mountLabel = document.createElement('span');
    mountLabel.textContent = '内置';
    mountToggle.append(mountCheckbox, mountLabel);
    head.append(name, info, meta, mountToggle);
    group.appendChild(head);
    const list = document.createElement('div');
    list.className = 'bubble-builtin-list';
    for (const line of spec.builtinLines) {
      list.appendChild(
        buildBuiltinLineRow(line, builtinBubbleLineKey(id, 'base', line), id, mountDisabled, disabledLines),
      );
    }
    group.appendChild(list);
    if (spec.variants) {
      for (const [kind, lines] of Object.entries(spec.variants)) {
        const pool = kind === 'text' || kind === 'image' ? kind : null;
        if (!pool) continue;
        const variant = document.createElement('div');
        variant.className = 'bubble-builtin-variant';
        const variantLabel = document.createElement('span');
        variantLabel.className = 'bubble-builtin-variant-label';
        variantLabel.textContent = pool === 'text' ? '拖拽喂食·文字' : '拖拽喂食·图片';
        variant.appendChild(variantLabel);
        const variantList = document.createElement('div');
        variantList.className = 'bubble-builtin-list';
        for (const line of lines) {
          variantList.appendChild(
            buildBuiltinLineRow(
              line,
              builtinBubbleLineKey(id, pool, line),
              id,
              mountDisabled,
              disabledLines,
            ),
          );
        }
        variant.appendChild(variantList);
        group.appendChild(variant);
      }
    }
    bubbleLinesEl.appendChild(group);
  }
}

function renderBubbleLines(next: PanelModel): void {
  bubbleLinesEl.replaceChildren();
  bubbleLinesCard.querySelector('.bubble-mount-menu')?.remove();
  if (bubbleBuiltinView) {
    bubbleMountMenuIndex = null;
    renderBuiltinDictionary(next);
    return;
  }
  if (
    editingBubbleLineIndex !== null &&
    editingBubbleLineIndex >= next.bubbleCustomLines.length
  ) {
    finishBubbleEdit();
  }
  if (next.bubbleCustomLines.length === 0) {
    bubbleMountMenuIndex = null;
    const empty = document.createElement('span');
    empty.className = 'bubble-empty';
    empty.textContent = '还没有自定义台词，互动时使用内置梗';
    bubbleLinesEl.appendChild(empty);
    return;
  }
  if (bubbleMountMenuIndex !== null && bubbleMountMenuIndex >= next.bubbleCustomLines.length) {
    bubbleMountMenuIndex = null;
  }
  next.bubbleCustomLines.forEach((line, index) => {
    const row = document.createElement('div');
    row.className = 'bubble-line';
    row.setAttribute('role', 'listitem');
    const text = document.createElement('button');
    text.type = 'button';
    text.className = 'bubble-line-text';
    text.textContent = line.text;
    text.title = `点击试说：${line.text}`;
    text.addEventListener('click', () => invokeNow({ type: 'preview-bubble', text: line.text }));
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'bubble-line-edit';
    edit.textContent = '✎';
    edit.setAttribute('aria-label', `编辑台词：${line.text}`);
    edit.title = '编辑台词';
    edit.addEventListener('click', () => beginBubbleEdit(index));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'bubble-line-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `删除台词：${line.text}`);
    remove.title = '删除台词';
    remove.addEventListener('click', () => removeBubbleLine(index));
    row.append(buildLineMountBadge(line, index), text, edit, remove);
    bubbleLinesEl.appendChild(row);
  });
  if (bubbleMountMenuIndex !== null) renderBubbleMountMenu();
}

function auditionItemTag(item: AuditionItem): string {
  if (item.id === 'burp') return '投喂彩蛋';
  if (item.id === 'long-squeal') return '长按特效';
  return item.triggers.map((t) => BUBBLE_MOUNTS[t].label).join('·');
}

function buildVoiceClips(): void {
  voiceClipsEl.replaceChildren();
  for (const item of AUDITION_ITEMS) {
    const tagText = auditionItemTag(item);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'voice-clip';
    button.dataset.clipId = item.id;
    button.dataset.kind = item.kind;
    button.title = `试听：${item.text}（${tagText}）`;
    button.setAttribute('aria-label', `试听${item.kind === 'sfx' ? '特效音效' : '叫声'}：${item.label}（${tagText}）— ${item.text}`);
    button.innerHTML =
      '<span class="voice-clip-dot" aria-hidden="true"></span><span class="voice-clip-copy"><span class="voice-clip-top"><strong></strong><span class="voice-clip-tag"></span></span><span></span></span>';
    (button.querySelector('strong') as HTMLElement).textContent = item.label;
    (button.querySelector('.voice-clip-tag') as HTMLElement).textContent = tagText;
    (button.querySelector('.voice-clip-copy > span:last-child') as HTMLElement).textContent =
      item.text;
    button.addEventListener('click', () => {
      for (const el of voiceClipsEl.querySelectorAll('.voice-clip.is-playing')) {
        el.classList.remove('is-playing');
      }
      button.classList.add('is-playing');
      if (voicePreviewTimer !== null) window.clearTimeout(voicePreviewTimer);
      voicePreviewTimer = window.setTimeout(() => {
        voicePreviewTimer = null;
        button.classList.remove('is-playing');
      }, 780);
      invokeNow({ type: 'preview-voice', clipId: item.id });
    });
    voiceClipsEl.appendChild(button);
  }
}

function scheduleVoiceVolume(value: number): void {
  const next = Math.min(VOICE_VOLUME_MAX, Math.max(VOICE_VOLUME_MIN, Math.round(value)));
  pendingVoiceVolume = next;
  voiceVolumeValue.textContent = `${next}%`;
  setRangeFill(voiceVolumeSlider, next);
  if (voiceVolumeTimer !== null) return;
  voiceVolumeTimer = window.setTimeout(() => {
    voiceVolumeTimer = null;
    const pending = pendingVoiceVolume;
    pendingVoiceVolume = null;
    if (pending !== null) invokeNow({ type: 'set-voice-volume', volume: pending });
  }, 60);
}

function flushVoiceVolume(value: number): void {
  if (voiceVolumeTimer !== null) {
    window.clearTimeout(voiceVolumeTimer);
    voiceVolumeTimer = null;
  }
  pendingVoiceVolume = null;
  const next = normalizeVoiceVolume(value);
  if (next !== null) invokeNow({ type: 'set-voice-volume', volume: next });
}

function bubbleChanceFill(chance: number): number {
  return ((chance - BUBBLE_CHANCE_MIN) / (BUBBLE_CHANCE_MAX - BUBBLE_CHANCE_MIN)) * 100;
}

function bubbleChanceDesc(enabled: boolean, chance: number): string {
  if (!enabled) return '已关闭（仍可预览）';
  return chance >= 100 ? '每次互动显示' : `互动约 ${chance}% 触发`;
}

function scheduleBubbleChance(value: number): void {
  const stepped = Math.round(value / BUBBLE_CHANCE_STEP) * BUBBLE_CHANCE_STEP;
  const next = Math.min(BUBBLE_CHANCE_MAX, Math.max(BUBBLE_CHANCE_MIN, stepped));
  pendingBubbleChance = next;
  bubbleChanceValue.textContent = `${next}%`;
  bubbleEnabledDesc.textContent = bubbleChanceDesc(model?.bubbleEnabled ?? true, next);
  setRangeFill(bubbleChanceSlider, bubbleChanceFill(next));
  if (bubbleChanceTimer !== null) return;
  bubbleChanceTimer = window.setTimeout(() => {
    bubbleChanceTimer = null;
    const pending = pendingBubbleChance;
    pendingBubbleChance = null;
    if (pending !== null) invokeNow({ type: 'set-bubble-chance', chance: pending });
  }, 60);
}

function flushBubbleChance(value: number): void {
  if (bubbleChanceTimer !== null) {
    window.clearTimeout(bubbleChanceTimer);
    bubbleChanceTimer = null;
  }
  pendingBubbleChance = null;
  const next = normalizeBubbleChance(value);
  if (next !== null) {
    bubbleEnabledDesc.textContent = bubbleChanceDesc(model?.bubbleEnabled ?? true, next);
    invokeNow({ type: 'set-bubble-chance', chance: next });
  }
}

function syncBubblePanel(next: PanelModel): void {
  bubbleEnabledButton.setAttribute('aria-checked', String(next.bubbleEnabled));
  bubbleEnabledButton.title = next.bubbleEnabled ? '互动时显示气泡文字' : '已关闭气泡文字';
  const chance = normalizeBubbleChance(next.bubbleChance) ?? BUBBLE_CHANCE_DEFAULT;
  bubbleEnabledDesc.textContent = bubbleChanceDesc(next.bubbleEnabled, chance);
  bubbleEnabledDesc.title = '升级 / 睡觉 / 太阳等里程碑始终显示';
  bubbleChanceRow.dataset.disabled = String(!next.bubbleEnabled);
  bubbleChanceSlider.disabled = !next.bubbleEnabled;
  if (!bubbleChanceDragging && pendingBubbleChance === null && bubbleChanceTimer === null) {
    bubbleChanceSlider.value = String(chance);
    bubbleChanceValue.textContent = `${chance}%`;
    setRangeFill(bubbleChanceSlider, bubbleChanceFill(chance));
  }

  voiceEnabledButton.setAttribute('aria-checked', String(next.voiceEnabled));
  voiceEnabledButton.title = next.voiceEnabled ? '互动时播放日常叫声' : '已关闭日常叫声';
  sfxEnabledButton.setAttribute('aria-checked', String(next.sfxEnabled));
  sfxEnabledButton.title = next.sfxEnabled
    ? '长按猪叫与投喂小嗝等特效音效已开启'
    : '已关闭特效音效';
  voiceMuteButton.setAttribute('aria-pressed', String(next.voiceMuted));
  const muteLabel = next.voiceMuted ? '取消静音' : '静音';
  voiceMuteButton.setAttribute('aria-label', muteLabel);
  voiceMuteButton.title = muteLabel;
  const anyAudio = next.voiceEnabled || next.sfxEnabled;
  voiceVolumeRow.dataset.muted = String(next.voiceMuted);
  voiceVolumeRow.dataset.disabled = String(!anyAudio);
  if (!bubbleVolumeDragging && pendingVoiceVolume === null && voiceVolumeTimer === null) {
    const volume = normalizeVoiceVolume(next.voiceVolume) ?? 75;
    voiceVolumeSlider.value = String(volume);
    voiceVolumeValue.textContent = `${volume}%`;
    setRangeFill(voiceVolumeSlider, volume);
  }

  bubbleLinesCount.textContent = `${next.bubbleCustomLines.length}/${BUBBLE_LINES_MAX}`;
  bubbleMixCheckbox.checked = next.bubbleMixBuiltin;
  bubbleMixCheckbox.disabled = bubbleBuiltinView;
  bubbleBuiltinToggle.textContent = bubbleBuiltinView
    ? '返回我的台词 ▸'
    : `查看内置台词 (${BUILTIN_BUBBLE_LINE_COUNT}) ▸`;
  bubbleBuiltinToggle.setAttribute('aria-pressed', String(bubbleBuiltinView));
  bubbleLinesEl.setAttribute('aria-label', bubbleBuiltinView ? '内置台词词典' : '自定义台词');
  const signature = bubbleBuiltinView
    ? `b|${JSON.stringify(next.bubbleDisabledMounts)}|${JSON.stringify(next.bubbleDisabledLines)}`
    : `c|${JSON.stringify(next.bubbleCustomLines)}`;
  if (signature !== bubbleLinesSignature) {
    bubbleLinesSignature = signature;
    renderBubbleLines(next);
  }
  updateBubbleInputState();
}

function setSettingsTab(tab: SettingsTab): void {
  app.dataset.tab = tab;
  if (tab !== 'bubble') closeBubbleMountMenu();
  pageActions.hidden = tab !== 'actions';
  pageLiving.hidden = tab !== 'living';
  pageInteract.hidden = tab !== 'interact';
  pageBubble.hidden = tab !== 'bubble';
  pageMusic.hidden = tab !== 'music';
  const tabs: [HTMLButtonElement, boolean][] = [
    [tabActions, tab === 'actions'],
    [tabLiving, tab === 'living'],
    [tabInteract, tab === 'interact'],
    [tabBubble, tab === 'bubble'],
    [tabMusic, tab === 'music'],
  ];
  for (const [button, current] of tabs) {
    button.classList.toggle('is-current', current);
    if (current) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

function renderSettings(next: PanelModel): void {
  settingsActions.replaceChildren();
  settingsMacros.replaceChildren();
  settingsRounds.replaceChildren();
  actionTiles.clear();
  macroTiles.clear();
  roundRows.clear();
  const actions = next.items.filter((item): item is ActionItem => item.kind === 'action');
  actions.forEach((item) => settingsActions.appendChild(buildActionTile(item)));
  const macros = next.items.filter(
    (item): item is MacroItem =>
      item.kind === 'macro' && !item.macroId.startsWith('combo:'),
  );
  macros.forEach((item) => settingsMacros.appendChild(buildMacroTile(item)));
  for (const action of ROUND_ACTION_IDS) {
    const item = actions.find((candidate) => candidate.action === action);
    if (item) settingsRounds.appendChild(buildRoundRow(item, action));
  }
  if (!selectedComboId || !next.combos.some((combo) => combo.id === selectedComboId)) {
    selectedComboId = next.combos[0]?.id ?? null;
  }
  setActionsPane(actionsPane);
  setBubblePane(bubblePane);
  setInteractPane(interactPane);
  setSettingsTab('actions');
}

/* ---------- Combo builder ---------- */

function cloneCombos(combos: readonly ComboAction[]): ComboAction[] {
  return combos.map((combo) => ({
    ...combo,
    steps: combo.steps.map((step) => ({ ...step })),
  }));
}

function makeComboId(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function makeStepId(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function actionLabel(action: PetAction): string {
  return model?.items.find((item) => item.kind === 'action' && item.action === action)?.label ?? action;
}

function stepLabel(step: ComboStep): string {
  if (step.type === 'action') return actionLabel(step.action);
  if (step.type === 'charge') return '蓄力爆猪';
  if (step.type === 'feed') return `喂食 · ${foodChoiceLabel(step.food)}`;
  return '猪猪锁屏';
}

function stepIcon(step: ComboStep): PanelIcon {
  if (step.type === 'action') {
    const item = model?.items.find(
      (entry) => entry.kind === 'action' && entry.action === step.action,
    );
    return item?.icon ?? 'music';
  }
  if (step.type === 'charge') return 'charge';
  if (step.type === 'feed') return 'food';
  return 'screen';
}

function selectedCombo(next: PanelModel): ComboAction | null {
  if (!selectedComboId) return null;
  return next.combos.find((combo) => combo.id === selectedComboId) ?? null;
}

function commitCombos(next: ComboAction[]): void {
  invoke({ type: 'set-combos', combos: next });
}

function updateCombo(
  comboId: string,
  updater: (combo: ComboAction) => void,
): void {
  if (!model) return;
  const combos = cloneCombos(model.combos);
  const combo = combos.find((entry) => entry.id === comboId);
  if (!combo) return;
  updater(combo);
  commitCombos(combos);
}

function createCombo(): void {
  if (busy || !model) return;
  if (model.combos.length >= COMBO_LIMIT) return;
  const combo: ComboAction = {
    id: makeComboId(),
    label: `组合 ${model.combos.length + 1}`,
    steps: [
      {
        id: makeStepId(),
        type: 'feed',
        food: FEED_FOOD_DEFAULT,
      },
    ],
  };
  selectedComboId = combo.id;
  commitCombos([...cloneCombos(model.combos), combo]);
}

function createComboTemplate(kind: 'celebrate' | 'disco'): void {
  if (busy || !model || model.combos.length >= COMBO_LIMIT) return;
  const combo: ComboAction =
    kind === 'celebrate'
      ? {
          id: makeComboId(),
          label: '干饭庆祝',
          steps: [
            { id: makeStepId(), type: 'feed', food: FEED_FOOD_DEFAULT },
            { id: makeStepId(), type: 'action', action: 'hop', effect: 'hearts' },
          ],
        }
      : {
          id: makeComboId(),
          label: '旋转蹦迪',
          steps: [
            { id: makeStepId(), type: 'action', action: 'spin' },
            { id: makeStepId(), type: 'action', action: 'dance', effect: 'burst' },
          ],
        };
  selectedComboId = combo.id;
  commitCombos([...cloneCombos(model.combos), combo]);
}

function deleteSelectedCombo(): void {
  if (busy || !model || !selectedComboId) return;
  const remaining = cloneCombos(model.combos).filter((combo) => combo.id !== selectedComboId);
  selectedComboId = remaining[0]?.id ?? null;
  commitCombos(remaining);
}

function addComboStep(comboId: string, value: string): void {
  if (!model) return;
  let step: ComboStep;
  const id = makeStepId();
  if (value.startsWith('action:')) {
    const action = value.slice('action:'.length);
    if (!isPetAction(action)) return;
    step = { id, type: 'action', action };
  } else if (value === 'charge') {
    step = { id, type: 'charge' };
  } else if (value === 'lockScreen') {
    step = { id, type: 'lockScreen' };
  } else if (value.startsWith('feed:')) {
    const food = value.slice('feed:'.length);
    if (food !== 'random' && !isFoodId(food)) return;
    step = { id, type: 'feed', food };
  } else {
    return;
  }
  updateCombo(comboId, (combo) => {
    if (combo.steps.length < COMBO_STEPS_MAX) combo.steps.push(step);
  });
}

function populateComboAddSelect(): void {
  const previous = comboAddSelect.value;
  comboAddSelect.replaceChildren();
  const actionGroup = document.createElement('optgroup');
  actionGroup.label = '小猪动作';
  for (const item of model?.items ?? []) {
    if (item.kind !== 'action') continue;
    const option = document.createElement('option');
    option.value = `action:${item.action}`;
    option.textContent = item.label;
    actionGroup.appendChild(option);
  }
  comboAddSelect.appendChild(actionGroup);

  const macroGroup = document.createElement('optgroup');
  macroGroup.label = '互动玩法';
  const chargeOption = document.createElement('option');
  chargeOption.value = 'charge';
  chargeOption.textContent = '蓄力爆猪';
  macroGroup.appendChild(chargeOption);
  for (const food of FEED_FOOD_CHOICES) {
    const option = document.createElement('option');
    option.value = `feed:${food}`;
    option.textContent = `喂食 · ${foodChoiceLabel(food)}`;
    macroGroup.appendChild(option);
  }
  const lockOption = document.createElement('option');
  lockOption.value = 'lockScreen';
  lockOption.textContent = '猪猪锁屏';
  macroGroup.appendChild(lockOption);
  comboAddSelect.appendChild(macroGroup);
  if (previous && [...comboAddSelect.options].some((option) => option.value === previous)) {
    comboAddSelect.value = previous;
  }
}

function renderComboList(next: PanelModel): void {
  comboList.replaceChildren();
  comboList.hidden = next.combos.length === 0;
  for (const combo of next.combos) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'combo-chip';
    chip.setAttribute('role', 'tab');
    chip.setAttribute('aria-selected', String(combo.id === selectedComboId));
    chip.textContent = combo.label;
    chip.title = `${combo.label} · ${combo.steps.length} 步`;
    chip.addEventListener('click', () => {
      selectedComboId = combo.id;
      if (model) renderCombos(model);
    });
    comboList.appendChild(chip);
  }
}

function renderCombos(next: PanelModel): void {
  comboCount.textContent = `${next.combos.length} / ${COMBO_LIMIT}`;
  comboNewButton.disabled = next.combos.length >= COMBO_LIMIT;
  if (!selectedComboId || !next.combos.some((combo) => combo.id === selectedComboId)) {
    selectedComboId = next.combos[0]?.id ?? null;
  }
  renderComboList(next);
  const combo = selectedCombo(next);
  comboEmpty.hidden = next.combos.length > 0;
  comboEditor.hidden = !combo;
  if (!combo) return;

  if (document.activeElement !== comboName && comboName.value !== combo.label) {
    comboName.value = combo.label;
  }
  const macroId = comboMacroId(combo.id);
  const inRing = next.menuMacros.includes(macroId);
  comboRingToggle.setAttribute('aria-pressed', String(inRing));
  comboRingToggle.textContent = inRing ? '已在圆环' : '放进圆环';
  comboRingToggle.disabled = combo.steps.length === 0;
  comboRingToggle.title = combo.steps.length === 0 ? '先添加步骤' : '';
  comboPreview.disabled = combo.steps.length === 0;

  populateComboAddSelect();
  comboAddBtn.disabled = combo.steps.length >= COMBO_STEPS_MAX;
  comboSteps.replaceChildren();
  if (combo.steps.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'combo-steps-empty';
    empty.textContent = '从下方选动作并添加步骤';
    comboSteps.appendChild(empty);
    return;
  }
  combo.steps.forEach((step, index) => {
    const row = document.createElement('div');
    row.className = 'combo-step';
    row.dataset.index = String(index);

    const indexEl = document.createElement('span');
    indexEl.className = 'combo-step-index';
    indexEl.textContent = String(index + 1);

    const iconEl = document.createElement('span');
    iconEl.className = 'item-icon combo-step-icon';
    iconEl.setAttribute('aria-hidden', 'true');
    iconEl.innerHTML = iconSvg(stepIcon(step));

    const copy = document.createElement('div');
    copy.className = 'combo-step-copy';
    const label = document.createElement('strong');
    label.textContent = stepLabel(step);
    copy.append(label);

    const effectSelect = document.createElement('select');
    effectSelect.className = 'combo-effect-select';
    effectSelect.setAttribute('aria-label', `第 ${index + 1} 步附带粒子`);
    const noneOption = document.createElement('option');
    noneOption.value = '';
    noneOption.textContent = '无粒子';
    effectSelect.appendChild(noneOption);
    for (const effect of COMBO_EFFECTS) {
      const option = document.createElement('option');
      option.value = effect;
      option.textContent = COMBO_EFFECT_LABELS[effect];
      effectSelect.appendChild(option);
    }
    effectSelect.value = step.effect ?? '';
    effectSelect.addEventListener('change', () => {
      const value = effectSelect.value;
      updateCombo(combo.id, (draft) => {
        const target = draft.steps[index];
        if (!target) return;
        if (isComboEffect(value)) target.effect = value;
        else delete target.effect;
      });
    });

    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'combo-step-btn';
    up.title = '上移';
    up.innerHTML = ICON_UP;
    up.setAttribute('aria-label', `上移第 ${index + 1} 步`);
    up.disabled = index === 0;
    up.addEventListener('click', () => {
      updateCombo(combo.id, (draft) => {
        if (index <= 0) return;
        const [moved] = draft.steps.splice(index, 1);
        draft.steps.splice(index - 1, 0, moved);
      });
    });

    const down = document.createElement('button');
    down.type = 'button';
    down.className = 'combo-step-btn';
    down.title = '下移';
    down.innerHTML = ICON_DOWN;
    down.setAttribute('aria-label', `下移第 ${index + 1} 步`);
    down.disabled = index === combo.steps.length - 1;
    down.addEventListener('click', () => {
      updateCombo(combo.id, (draft) => {
        if (index >= draft.steps.length - 1) return;
        const [moved] = draft.steps.splice(index, 1);
        draft.steps.splice(index + 1, 0, moved);
      });
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'combo-step-btn combo-step-remove';
    remove.title = '删除';
    remove.innerHTML = ICON_REMOVE;
    remove.setAttribute('aria-label', `删除第 ${index + 1} 步`);
    remove.addEventListener('click', () => {
      updateCombo(combo.id, (draft) => {
        draft.steps.splice(index, 1);
      });
    });

    row.append(indexEl, iconEl, copy, effectSelect, up, down, remove);
    comboSteps.appendChild(row);
  });
}

function syncRadialButton(button: HTMLButtonElement, item: PanelItem): void {
  const label = button.querySelector('.item-label') as HTMLSpanElement;
  const targetLabel = item.kind === 'quit' && quitArmed ? '确认退出' : item.label;
  if (label.textContent !== targetLabel) label.textContent = targetLabel;
  button.classList.toggle('is-active', !!item.active);
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
}

function syncStatusChip(next: PanelModel): void {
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

function syncState(next: PanelModel): void {
  syncStatusChip(next);

  autoStartButton.setAttribute('aria-checked', String(next.autoStart));
  autoWalkButton.setAttribute('aria-checked', String(next.autoWalk));
  followClickButton.setAttribute('aria-checked', String(next.followClick));
  followKeyboardButton.setAttribute('aria-checked', String(next.followKeyboard));
  kbStyleRow.dataset.disabled = String(!next.followKeyboard);
  for (const [style, button] of kbStyleButtons) {
    button.disabled = !next.followKeyboard;
    button.setAttribute('aria-pressed', String(next.followKeyboardStyle === style));
  }
  mirrorButton.setAttribute('aria-checked', String(next.mirror));
  musicNotesToggleButton.setAttribute('aria-pressed', String(next.musicNotes));
  musicNotesToggleButton.setAttribute(
    'aria-label',
    `播放时冒出音符：${next.musicNotes ? '开启' : '关闭'}`,
  );
  musicNotesToggleButton.title = next.musicNotes
    ? '播放音乐时在猪身上冒出音符特效（点击关闭）'
    : '播放音乐时在猪身上冒出音符特效（默认关闭，点击开启）';
  musicHoverButton.setAttribute('aria-pressed', String(next.musicQuickHover));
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
  if (pendingScale === null && scaleTimer === null) {
    petScaleSlider.value = String(next.petScale);
    petScaleValue.textContent = `${next.petScale}%`;
    setRangeFill(
      petScaleSlider,
      ((next.petScale - PET_SCALE_MIN) / (PET_SCALE_MAX - PET_SCALE_MIN)) * 100,
    );
  }
  if (pendingPeekScale === null && peekScaleTimer === null) {
    edgePeekScaleSlider.value = String(next.edgePeekScale);
    edgePeekScaleValue.textContent = `${next.edgePeekScale}%`;
    setRangeFill(
      edgePeekScaleSlider,
      ((next.edgePeekScale - EDGE_PEEK_SCALE_MIN) /
        (EDGE_PEEK_SCALE_MAX - EDGE_PEEK_SCALE_MIN)) *
        100,
    );
  }
  for (const [style, button] of heartStyleButtons) {
    button.setAttribute('aria-pressed', String(next.heartStyle === style));
  }
  heartCountValue.textContent = `${next.heartCount} 颗`;
  heartCountMinus.disabled = next.heartCount <= HEART_COUNT_MIN;
  heartCountPlus.disabled = next.heartCount >= HEART_COUNT_MAX;
  ensureRandomIdleChips(next);
  randomIdleEnabledButton.setAttribute('aria-checked', String(next.randomIdleEnabled));
  const idleActionCount = next.randomIdleActions.length;
  const idleActionLabels = next.randomIdleActions.map(
    (action) => randomIdleActionChips.get(action)?.label ?? action,
  );
  const idleStatusText = !next.randomIdleEnabled
    ? '已关闭 · 空闲时不会自动触发'
    : idleActionCount === 0
      ? '动作池为空 · 不会触发'
      : `空闲时每 ${next.randomIdleMinSec}–${next.randomIdleMaxSec} 秒随机触发 · 已选 ${idleActionCount} 项`;
  randomIdleStatus.textContent = idleStatusText;
  randomIdleStatus.title = idleStatusText;
  for (const [action, refs] of randomIdleActionChips) {
    const selected = next.randomIdleActions.includes(action);
    refs.chip.setAttribute('aria-pressed', String(selected));
    refs.chip.disabled = selected && idleActionCount <= 1;
    const title =
      selected && idleActionCount <= 1
        ? `${refs.label}：至少保留一个动作`
        : selected
          ? `${refs.label}：已加入随机动作池`
          : `${refs.label}：点击加入随机动作池`;
    refs.chip.title = title;
    refs.chip.setAttribute('aria-label', refs.hint ? `${title}。${refs.hint}` : title);
  }
  randomIdleMinValue.textContent = `${next.randomIdleMinSec} 秒`;
  randomIdleMaxValue.textContent = `${next.randomIdleMaxSec} 秒`;
  randomIdleMinMinus.disabled = next.randomIdleMinSec <= RANDOM_IDLE_SEC_MIN;
  randomIdleMinPlus.disabled = next.randomIdleMinSec >= next.randomIdleMaxSec;
  randomIdleMaxMinus.disabled = next.randomIdleMaxSec <= next.randomIdleMinSec;
  randomIdleMaxPlus.disabled = next.randomIdleMaxSec >= RANDOM_IDLE_SEC_MAX;
  const idleSummary =
    idleActionCount > 0
      ? `当前动作池：${idleActionLabels.join('、')}`
      : '当前动作池：空（勾选动作后才会触发）';
  randomIdleSummary.textContent = idleSummary;
  randomIdleSummary.title = idleSummary;
  lockScreenButton.setAttribute('aria-checked', String(next.lockScreen));
  lockCountValue.textContent = `${next.lockScreenCount} 只`;
  lockCountMinus.disabled = next.lockScreenCount <= LOCK_SCREEN_COUNT_MIN;
  lockCountPlus.disabled = next.lockScreenCount >= LOCK_SCREEN_COUNT_MAX;
  if (selectedFood !== next.feedFood) renderSelectedFood(next.feedFood);
  const longPressMode = isLongPressMode(next.longPressMode)
    ? next.longPressMode
    : LONG_PRESS_MODE_DEFAULT;
  for (const [mode, button] of longPressModeButtons) {
    button.setAttribute('aria-pressed', String(longPressMode === mode));
  }
  const burstSelected = longPressMode === 'burst';
  interactBurstModes.hidden = !burstSelected;
  interactBurstOptions.hidden = !burstSelected;
  renderLongPressTuning(longPressMode, next.longPressTuning);
  for (const [mode, button] of burstModeButtons) {
    button.setAttribute('aria-pressed', String(next.chargeBurstMode === mode));
  }
  for (const [id, chip] of accessoryChips) {
    const meta = ACCESSORY_META[id];
    const selected = next.accessories.includes(id);
    chip.setAttribute('aria-pressed', String(selected));
    chip.setAttribute('aria-label', `${meta.label}：${meta.hint}`);
    chip.title = `${meta.label}：${meta.hint}${selected ? '（点击摘下）' : '（点击佩戴）'}`;
  }
  for (const [food, chip] of burstFoodChips) {
    const selected = next.chargeBurstFoods.includes(food);
    chip.setAttribute('aria-pressed', String(selected));
    chip.setAttribute('aria-label', `${FOOD_META[food].label}：${selected ? '混入爆猪' : '未混入'}`);
    chip.title = `${FOOD_META[food].label}：${selected ? '混入爆猪' : '未混入'}`;
  }
  burstFoodValue.textContent = `${next.chargeBurstFoodRatio}%`;
  burstFoodMinus.disabled = next.chargeBurstFoodRatio <= CHARGE_BURST_FOOD_RATIO_MIN;
  burstFoodPlus.disabled = next.chargeBurstFoodRatio >= CHARGE_BURST_FOOD_RATIO_MAX;
  for (const [mode, button] of burstEdgeButtons) {
    button.setAttribute('aria-pressed', String(next.chargeBurstEdgeMode === mode));
  }
  penPig?.classList.toggle('is-mirrored', next.mirror);
  versionText.textContent = `群友 v${next.version}`;
  syncActionsHeader(next);

  for (const [id, refs] of actionTiles) {
    const item = next.items.find((candidate) => candidate.id === id);
    if (!item || item.kind !== 'action') continue;
    const selected = isMenuAction(item.action) && next.menuActions.includes(item.action);
    refs.tile.classList.toggle('is-picked', selected);
    refs.toggle.setAttribute('aria-pressed', String(selected));
    refs.toggle.setAttribute(
      'aria-label',
      `${selected ? '移出圆环' : '放进圆环'}：${item.label}。${item.hint}`,
    );
  }
  for (const [id, refs] of macroTiles) {
    const item = next.items.find((candidate) => candidate.id === id);
    if (!item || item.kind !== 'macro') continue;
    const selected = next.menuMacros.includes(item.macroId);
    const hint =
      item.macroId === 'feed'
        ? `喂给小猪当前食物 · ${foodChoiceLabel(next.feedFood)}`
        : item.hint;
    refs.tile.classList.toggle('is-picked', selected);
    refs.toggle.setAttribute('aria-pressed', String(selected));
    refs.toggle.title = hint;
    refs.toggle.setAttribute(
      'aria-label',
      `${selected ? '移出圆环' : '放进圆环'}：${item.label}。${hint}`,
    );
  }
  for (const [action, refs] of roundRows) {
    const item = next.items.find(
      (candidate) => candidate.kind === 'action' && candidate.action === action,
    );
    if (!item) continue;
    const rounds = next.actionRounds[action] ?? 1;
    refs.value.textContent = `${rounds} 轮`;
    refs.minus.disabled = rounds <= ACTION_ROUND_MIN;
    refs.plus.disabled = rounds >= ACTION_ROUND_MAX;
    refs.row.setAttribute('aria-label', `${item.label}：${rounds} 轮`);
  }
  for (const [id, button] of radialButtons) {
    const item = next.items.find((candidate) => candidate.id === id);
    if (item) syncRadialButton(button, item);
  }
  syncTitlePanel(next);
  syncBubblePanel(next);
  renderCombos(next);
  applyMusic(next.music);
}

/* ---------- Music page (incremental updates only: progress ticks never rebuild lists/focus) ---------- */

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function setRangeFill(input: HTMLInputElement, percent: number): void {
  const clamped = Math.min(100, Math.max(0, percent));
  input.style.setProperty('--range-fill', `${clamped.toFixed(2)}%`);
}

function buildMusicPlaylist(): void {
  musicPlaylist.replaceChildren();
  musicTrackRows.clear();
  musicPoolButtons.clear();
  MUSIC_TRACKS.forEach((track, index) => {
    const item = document.createElement('div');
    item.className = 'music-track-item';

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'music-track';
    row.dataset.trackId = track.id;
    row.title = `${track.title} · ${track.artist}`;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', 'false');

    const indexEl = document.createElement('span');
    indexEl.className = 'music-track-index';
    indexEl.textContent = String(index + 1);

    const copy = document.createElement('span');
    copy.className = 'music-track-copy';
    const titleRow = document.createElement('span');
    titleRow.className = 'music-track-title-row';
    const title = document.createElement('strong');
    title.textContent = track.title;
    titleRow.appendChild(title);
    if (track.rhythm) {
      const badge = document.createElement('span');
      badge.className = 'music-rhythm-badge';
      badge.textContent = '踩点律动';
      badge.title = '踩点律动';
      titleRow.appendChild(badge);
    }
    const artist = document.createElement('span');
    artist.textContent = track.artist;
    copy.append(titleRow, artist);

    const bars = document.createElement('span');
    bars.className = 'music-track-bars';
    bars.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i += 1) bars.appendChild(document.createElement('i'));

    const duration = document.createElement('span');
    duration.className = 'music-track-duration';
    duration.textContent = formatClock(track.durationMs);

    row.append(indexEl, copy, bars, duration);
    row.addEventListener('click', () => {
      if (!musicState) return;
      if (musicState.trackId === track.id) invokeMusic({ type: 'music-toggle' });
      else invokeMusic({ type: 'music-select', trackId: track.id });
    });

    const poolBtn = document.createElement('button');
    poolBtn.type = 'button';
    poolBtn.className = 'music-pool-btn';
    poolBtn.dataset.trackId = track.id;
    poolBtn.setAttribute('aria-pressed', 'true');
    poolBtn.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4.5 7.5h3.2c1.4 0 2.3.8 3.1 2l2.4 3.5c.8 1.2 1.7 2 3.1 2h3.4" />' +
      '<path d="m17.3 12.4 2.5 2.6-2.5 2.6" />' +
      '<path d="M4.5 16.5h3.2c1.3 0 2.2-.7 3-1.8" />' +
      '<path d="M13.4 9.6c.8-1.3 1.6-2.1 3-2.1h3.2" />' +
      '<path d="m17.3 4.9 2.5 2.6-2.5 2.6" />' +
      '</svg>';
    poolBtn.addEventListener('click', () => {
      const currentPool = musicState?.randomPool ?? [];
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

function applyMusic(next: MusicState): void {
  musicState = next;
  if (model) {
    model = { ...model, music: next };
    syncStatusChip(model);
  }
  const track = musicTrackById(next.trackId);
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

  musicMuteButton.setAttribute('aria-pressed', String(next.muted));
  const muteLabel = next.muted ? '取消静音' : '静音';
  musicMuteButton.setAttribute('aria-label', muteLabel);
  musicMuteButton.title = muteLabel;
  musicVolumeRow.dataset.muted = String(next.muted);

  const volumeBusy = pendingMusicVolume !== null || musicVolumeTimer !== null;
  if (!volumeBusy) {
    musicVolumeSlider.value = String(next.volume);
    musicVolumeValue.textContent = `${next.volume}%`;
    setRangeFill(musicVolumeSlider, next.volume);
  }

  const durationMs = next.durationMs > 0 ? next.durationMs : track.durationMs;
  const maxMs = Math.max(1000, Math.floor(durationMs / 1000) * 1000);
  musicProgress.max = String(maxMs);
  musicProgress.disabled = next.status === 'error';
  musicDuration.textContent = formatClock(durationMs);
  if (!musicSeeking) {
    const position = Math.min(durationMs, Math.max(0, next.positionMs));
    musicProgress.value = String(Math.min(maxMs, Math.round(position)));
    musicElapsed.textContent = formatClock(position);
    setRangeFill(musicProgress, (position / Math.max(1, durationMs)) * 100);
  }

  const pool = Array.isArray(next.randomPool) && next.randomPool.length > 0
    ? next.randomPool
    : [...MUSIC_RANDOM_POOL_DEFAULT];
  const poolHint = `小按钮随机范围 ${pool.length}/${MUSIC_TRACKS.length}`;
  if (musicRandomHint.textContent !== poolHint) musicRandomHint.textContent = poolHint;

  if (musicScrollTrackId !== next.trackId) {
    musicScrollTrackId = next.trackId;
    musicTrackRows.get(next.trackId)?.scrollIntoView({ block: 'nearest' });
  }
  for (const [id, row] of musicTrackRows) {
    const selected = id === next.trackId;
    const meta = musicTrackById(id);
    row.setAttribute('aria-selected', String(selected));
    row.dataset.playing = String(selected && next.status === 'playing');
    row.setAttribute('aria-label', `${selected ? '当前曲目' : '播放'}：${meta.title} — ${meta.artist}`);
    row.title = selected
      ? `当前曲目：${meta.title}（点击${next.status === 'playing' ? '暂停' : '播放'}）`
      : `点击切歌：${meta.title}`;
    const poolBtn = musicPoolButtons.get(id);
    if (poolBtn) {
      const inPool = pool.includes(id);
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

function flushMusicVolume(value: number): void {
  if (musicVolumeTimer !== null) {
    window.clearTimeout(musicVolumeTimer);
    musicVolumeTimer = null;
  }
  pendingMusicVolume = null;
  const next = Math.min(100, Math.max(0, Math.round(value)));
  invokeMusic({ type: 'music-volume', volume: next });
}

function scheduleMusicVolume(value: number): void {
  const next = Math.min(100, Math.max(0, Math.round(value)));
  pendingMusicVolume = next;
  musicVolumeValue.textContent = `${next}%`;
  setRangeFill(musicVolumeSlider, next);
  if (musicVolumeTimer !== null) return;
  musicVolumeTimer = window.setTimeout(() => {
    musicVolumeTimer = null;
    const pending = pendingMusicVolume;
    pendingMusicVolume = null;
    if (pending !== null) invokeMusic({ type: 'music-volume', volume: pending });
  }, 60);
}

let settingsInitialized = false;

function ensureSettingsInitialized(): void {
  if (settingsInitialized) return;
  settingsInitialized = true;
  buildBubbleMountSelect();
  buildVoiceClips();
  buildMusicPlaylist();
  applyMusic(defaultMusicState());
  startSkyUpdates();
}

function syncRadialState(next: PanelModel): void {
  for (const [id, button] of radialButtons) {
    const item = next.items.find((candidate) => candidate.id === id);
    if (item) syncRadialButton(button, item);
  }
}

function applyModel(next: PanelModel): void {
  const viewChanged = !model || model.view !== next.view;
  model = next;
  app.dataset.view = next.view;
  radialView.hidden = next.view !== 'menu';
  settingsView.hidden = next.view !== 'settings';
  if (next.view === 'menu') {
    const sig = radialItemsSignature(next);
    const parked = next.menuParked === true;
    const wasParked = radialView.classList.contains('is-parked');
    const seqChanged = typeof next.openSeq === 'number' && next.openSeq !== lastOpenSeq;
    if (typeof next.openSeq === 'number') lastOpenSeq = next.openSeq;
    if (parked) {
      clearQuitArm();
      hideRadialHint();
      radialView.classList.add('is-parked');
      if (viewChanged || sig !== radialSignature) renderRadial(next);
    } else {
      const rebuilt = viewChanged || sig !== radialSignature;
      if (rebuilt) renderRadial(next);
      radialView.classList.remove('is-parked');
      if (!rebuilt && (wasParked || seqChanged)) {
        clearQuitArm();
        hideRadialHint();
        replayRadialEntrance();
      }
    }
    syncRadialState(next);
  } else {
    ensureSettingsInitialized();
    if (viewChanged) renderSettings(next);
    syncState(next);
  }
  if (viewChanged) api.viewReady();
}

backdrop.addEventListener('click', () => invoke({ type: 'close' }));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.defaultPrevented) {
    event.preventDefault();
    if (bubbleMountMenuIndex !== null) {
      closeBubbleMountMenu();
      return;
    }
    if (quitArmed) {
      clearQuitArm();
      hideRadialHint();
      return;
    }
    invoke({ type: 'close' });
    return;
  }
  if (app.dataset.view !== 'menu') return;
  const buttons = [...radialButtons.values()];
  if (buttons.length === 0) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault();
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(idx + 1 + buttons.length) % buttons.length]?.focus();
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault();
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
  } else if (event.key === 'Home') {
    event.preventDefault();
    buttons[0]?.focus();
  } else if (event.key === 'End') {
    event.preventDefault();
    buttons[buttons.length - 1]?.focus();
  } else if (/^[1-9]$/.test(event.key)) {
    const target = buttons[Number(event.key) - 1];
    if (target) {
      event.preventDefault();
      target.focus();
      target.click();
    }
  }
});
penPig?.addEventListener('click', () => {
  pulsePig();
  if (model?.voiceEnabled && !model.voiceMuted) {
    invokeNow({ type: 'preview-voice', clipId: 'oink-soft' });
  }
});
resetRoundsBtn.addEventListener('click', () => {
  if (busy || !model) return;
  invoke({ type: 'reset-action-rounds' });
});
comboEmptyNew.addEventListener('click', createCombo);
document.querySelectorAll<HTMLButtonElement>('[data-combo-tpl]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const kind = btn.dataset.comboTpl;
    if (kind === 'celebrate' || kind === 'disco') createComboTemplate(kind);
  });
});
autoStartButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-autostart', enabled: !model.autoStart });
});
autoWalkButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-auto-walk', enabled: !model.autoWalk });
});
followClickButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-follow-click', enabled: !model.followClick });
});
followKeyboardButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-follow-keyboard', enabled: !model.followKeyboard });
});
for (const [style, button] of kbStyleButtons) {
  button.addEventListener('click', () => {
    if (!model || busy || !model.followKeyboard || model.followKeyboardStyle === style) return;
    invoke({ type: 'set-follow-keyboard-style', style });
  });
}
mirrorButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-mirror', enabled: !model.mirror });
});
petScaleSlider.addEventListener('input', () => {
  schedulePetScale(Number(petScaleSlider.value));
});
edgePeekScaleSlider.addEventListener('input', () => {
  schedulePeekScale(Number(edgePeekScaleSlider.value));
});
for (const [style, button] of heartStyleButtons) {
  button.addEventListener('click', () => changeHeartStyle(style));
}
heartCountMinus.addEventListener('click', () => changeHeartCount(-1));
heartCountPlus.addEventListener('click', () => changeHeartCount(1));
window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (app.dataset.view !== 'menu') return;
  const scale = petWindowPixels(model?.petScale ?? 100) / PET_BASE_SIZE;
  const cx = model?.menuPetCenter?.x ?? window.innerWidth / 2;
  const cy = (model?.menuPetCenter?.y ?? window.innerHeight / 2) - 2 * scale;
  const dx = (event.clientX - cx) / (94 * scale);
  const dy = (event.clientY - cy) / (80 * scale);
  if (dx * dx + dy * dy <= 1) invoke({ type: 'close' });
});
document.getElementById('settingsClose')?.addEventListener('click', () => invoke({ type: 'close' }));
quitAppButton.addEventListener('click', () => invoke({ type: 'quit' }));

const REPO_URL = 'https://github.com/wurenrumian/qunyou-pet';
let updateCheckBusy = false;
let updateResetTimer: number | null = null;
let updateReleaseUrl: string | null = null;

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

function resetCheckUpdateButton(delay: number): void {
  if (updateResetTimer !== null) window.clearTimeout(updateResetTimer);
  updateResetTimer = window.setTimeout(() => {
    updateResetTimer = null;
    if (updateCheckBusy) return;
    updateReleaseUrl = null;
    setCheckUpdateButton('检查更新', '从 GitHub Releases 检查最新版本');
  }, delay);
}

repoLinkButton.addEventListener('click', () => {
  void api.openExternal(REPO_URL);
});
starRepoButton.addEventListener('click', () => {
  void api.openExternal(REPO_URL);
});
checkUpdateButton.addEventListener('click', async () => {
  if (updateCheckBusy) return;
  if (updateReleaseUrl) {
    const url = updateReleaseUrl;
    updateReleaseUrl = null;
    void api.openExternal(url);
    resetCheckUpdateButton(1200);
    return;
  }
  if (updateResetTimer !== null) {
    window.clearTimeout(updateResetTimer);
    updateResetTimer = null;
  }
  updateCheckBusy = true;
  checkUpdateButton.disabled = true;
  setCheckUpdateButton('检查中…', '正在检查 GitHub Releases 最新版本');
  try {
    const result = await api.checkUpdate();
    if (!result.ok) {
      setCheckUpdateButton('检查失败', `检查更新失败：${result.error ?? '网络不可用'}`);
      resetCheckUpdateButton(2400);
    } else if (result.latest && compareVersions(result.latest, result.current) > 0) {
      updateReleaseUrl = result.url ?? `${REPO_URL}/releases/latest`;
      setCheckUpdateButton(
        `发现 v${result.latest}`,
        `发现新版本 v${result.latest}（当前 v${result.current}），点击打开下载页`,
      );
    } else {
      setCheckUpdateButton(
        `已是最新 v${result.latest ?? result.current}`,
        '当前已是最新版本',
      );
      resetCheckUpdateButton(2600);
    }
  } catch {
    setCheckUpdateButton('检查失败', '检查更新失败：网络不可用');
    resetCheckUpdateButton(2400);
  } finally {
    updateCheckBusy = false;
    checkUpdateButton.disabled = false;
  }
});
for (const [mode, button] of longPressModeButtons) {
  button.addEventListener('click', () => chooseLongPressMode(mode));
}
for (const [mode, button] of burstModeButtons) {
  button.addEventListener('click', () => chooseChargeBurst(mode));
}
for (const [mode, button] of burstEdgeButtons) {
  button.addEventListener('click', () => chooseChargeBurstEdgeMode(mode));
}
burstFoodMinus.addEventListener('click', () => changeChargeBurstFoodRatio(-CHARGE_BURST_FOOD_RATIO_STEP));
burstFoodPlus.addEventListener('click', () => changeChargeBurstFoodRatio(CHARGE_BURST_FOOD_RATIO_STEP));
randomIdleEnabledButton.addEventListener('click', toggleRandomIdle);
randomIdleMinMinus.addEventListener('click', () => changeRandomIdleInterval('min', -1));
randomIdleMinPlus.addEventListener('click', () => changeRandomIdleInterval('min', 1));
randomIdleMaxMinus.addEventListener('click', () => changeRandomIdleInterval('max', -1));
randomIdleMaxPlus.addEventListener('click', () => changeRandomIdleInterval('max', 1));
lockScreenButton.addEventListener('click', toggleLockScreen);
lockCountMinus.addEventListener('click', () => changeLockScreenCount(-1));
lockCountPlus.addEventListener('click', () => changeLockScreenCount(1));
initFoodPicker();
initBurstFoodPicker();
initAccessoryPicker();
initTitleLadder();
titleInput.addEventListener('input', onTitleInput);
titleInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  saveCustomTitle();
});
titleSaveButton.addEventListener('click', saveCustomTitle);
titleResetButton.addEventListener('click', restoreDefaultTitle);
feedSweetPotatoButton.addEventListener('click', feedSelectedFood);
tabActions.addEventListener('click', () => setSettingsTab('actions'));
tabLiving.addEventListener('click', () => setSettingsTab('living'));
tabInteract.addEventListener('click', () => setSettingsTab('interact'));
tabBubble.addEventListener('click', () => setSettingsTab('bubble'));
tabMusic.addEventListener('click', () => setSettingsTab('music'));
bubbleEnabledButton.addEventListener('click', () => {
  if (!model || busy) return;
  invoke({ type: 'set-bubble-enabled', enabled: !model.bubbleEnabled });
});
bubbleChanceSlider.addEventListener('input', () => {
  bubbleChanceDragging = true;
  scheduleBubbleChance(Number(bubbleChanceSlider.value));
});
bubbleChanceSlider.addEventListener('change', () => {
  bubbleChanceDragging = false;
  flushBubbleChance(pendingBubbleChance ?? Number(bubbleChanceSlider.value));
});
voiceEnabledButton.addEventListener('click', () => {
  if (!model || busy) return;
  invoke({ type: 'set-voice-enabled', enabled: !model.voiceEnabled });
});
sfxEnabledButton.addEventListener('click', () => {
  if (!model || busy) return;
  invoke({ type: 'set-sfx-enabled', enabled: !model.sfxEnabled });
});
voiceMuteButton.addEventListener('click', () => {
  if (!model || busy) return;
  invoke({ type: 'set-voice-toggle-mute' });
});
bubbleMixCheckbox.addEventListener('change', () => {
  if (!model || busy) {
    bubbleMixCheckbox.checked = model?.bubbleMixBuiltin ?? true;
    return;
  }
  invoke({ type: 'set-bubble-mix-builtin', enabled: bubbleMixCheckbox.checked }, (next) => {
    if (!next) bubbleMixCheckbox.checked = model?.bubbleMixBuiltin ?? true;
  });
});
bubbleBuiltinToggle.addEventListener('click', toggleBubbleBuiltinView);
document.addEventListener('pointerdown', (event) => {
  if (bubbleMountMenuIndex === null) return;
  const target = event.target as Element | null;
  if (target?.closest('.bubble-mount-menu') || target?.closest('.bubble-line-mount')) return;
  closeBubbleMountMenu();
});
bubbleInput.addEventListener('input', () => {
  updateBubbleInputState();
  const count = model?.bubbleCustomLines.length ?? 0;
  setBubbleFeedback(
    count >= BUBBLE_LINES_MAX ? `已满 ${BUBBLE_LINES_MAX} 条` : `已添加 ${count}/${BUBBLE_LINES_MAX} 条`,
    '',
  );
});
bubbleInput.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && editingBubbleLineIndex !== null) {
    event.preventDefault();
    event.stopPropagation();
    finishBubbleEdit();
    setBubbleFeedback('已取消编辑', '');
    return;
  }
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  addBubbleLine();
});
bubbleAddButton.addEventListener('click', addBubbleLine);
bubbleCancelButton.addEventListener('click', () => {
  finishBubbleEdit();
  setBubbleFeedback('已取消编辑', '');
});
bubblePreviewButton.addEventListener('click', () => previewBubbleLine());
for (const pane of ['text', 'voice'] as const) {
  bubblePaneButtons[pane]?.addEventListener('click', () => setBubblePane(pane));
}
voiceVolumeSlider.addEventListener('input', () => {
  bubbleVolumeDragging = true;
  scheduleVoiceVolume(Number(voiceVolumeSlider.value));
});
voiceVolumeSlider.addEventListener('change', () => {
  bubbleVolumeDragging = false;
  flushVoiceVolume(pendingVoiceVolume ?? Number(voiceVolumeSlider.value));
});

musicPlayButton.addEventListener('click', () => invokeMusic({ type: 'music-toggle' }));
musicPrevButton.addEventListener('click', () => invokeMusic({ type: 'music-prev' }));
musicNextButton.addEventListener('click', () => invokeMusic({ type: 'music-next' }));
musicMuteButton.addEventListener('click', () => invokeMusic({ type: 'music-toggle-mute' }));
musicNotesToggleButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-music-notes', enabled: !model.musicNotes });
});
musicHoverButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-music-quick-hover', enabled: !model.musicQuickHover });
});
for (const mode of Object.keys(quickMusicModeButtons) as QuickMusicMode[]) {
  quickMusicModeButtons[mode].addEventListener('click', () => {
    if (!model || !model.mediaKeysSupported || model.quickMusicMode === mode) return;
    invoke({ type: 'set-quick-music-mode', mode });
  });
}
musicHeadphonesButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-music-headphones', mode: nextHeadphonesMode(model.musicHeadphones) });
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
musicVolumeSlider.addEventListener('input', () => {
  scheduleMusicVolume(Number(musicVolumeSlider.value));
});
musicVolumeSlider.addEventListener('change', () => {
  const value = pendingMusicVolume ?? Number(musicVolumeSlider.value);
  flushMusicVolume(value);
});
for (const pane of ACTIONS_PANES) {
  actionsPaneButtons[pane]?.addEventListener('click', () => setActionsPane(pane));
}
for (const pane of INTERACT_PANES) {
  interactPaneButtons[pane]?.addEventListener('click', () => setInteractPane(pane));
}

comboNewButton.addEventListener('click', createCombo);
comboName.addEventListener('change', () => {
  if (busy || !model || !selectedComboId) return;
  const label = comboName.value.trim().slice(0, COMBO_LABEL_MAX) || '我的组合';
  comboName.value = label;
  updateCombo(selectedComboId, (combo) => {
    combo.label = label;
  });
});
comboName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') comboName.blur();
});
comboRingToggle.addEventListener('click', () => {
  if (!model || !selectedComboId) return;
  const combo = selectedCombo(model);
  if (!combo) return;
  const macroId = comboMacroId(combo.id);
  toggleMenuMacro({
    kind: 'macro',
    id: `macro-${macroId}`,
    macroId,
    label: combo.label,
    hint: '组合动作',
    icon: 'combo',
    tone: 'sage',
  });
});
comboPreview.addEventListener('click', () => {
  if (busy || !model || !selectedComboId) return;
  const combo = selectedCombo(model);
  if (!combo || combo.steps.length === 0) return;
  pulsePig();
  invoke({ type: 'macro', macroId: comboMacroId(combo.id), keepOpen: true });
});
comboDelete.addEventListener('click', deleteSelectedCombo);
comboAddBtn.addEventListener('click', () => {
  if (!selectedComboId) return;
  addComboStep(selectedComboId, comboAddSelect.value);
});

api.onModel(applyModel);
api.onMusic((next) => {
  if (model?.view !== 'settings') return;
  applyMusic(next);
});
startThemeSync();
void api.getModel().then((initial) => {
  if (initial) applyModel(initial);
});
