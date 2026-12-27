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
} from '../shared/types';
import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_EDGE_MODES,
  CHARGE_BURST_FOOD_RATIO_MAX,
  CHARGE_BURST_FOOD_RATIO_MIN,
  CHARGE_BURST_FOOD_RATIO_STEP,
  CHARGE_BURST_MODES,
  COMBO_EFFECTS,
  COMBO_LABEL_MAX,
  COMBO_LIMIT,
  COMBO_STEPS_MAX,
  FOOD_IDS,
  HEART_COUNT_MAX,
  HEART_COUNT_MIN,
  HEART_STYLES,
  LONG_PRESS_MODES,
  LONG_PRESS_MODE_DEFAULT,
  LONG_PRESS_TUNING_RANGES,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  MENU_SELECTABLE_ACTIONS,
  PET_ACTIONS,
  PET_BASE_SIZE,
  RANDOM_IDLE_ACTIONS,
  RANDOM_IDLE_SEC_MAX,
  RANDOM_IDLE_SEC_MIN,
  RANDOM_IDLE_SEC_STEP,
  ROUND_ACTION_IDS,
  comboMacroId,
  petWindowPixels,
  type ChargeBurstEdgeMode,
  type ChargeBurstMode,
  type FoodId,
  type HeartStyle,
  type LongPressMode,
  type MenuAction,
  type PetAction,
  type RandomIdleAction,
  type RoundAction,
} from '../shared/types';
import { FOOD_META, renderFoodSvg } from '../shared/foods';
import {
  MUSIC_ERROR_TEXT,
  MUSIC_LOOP_LABELS,
  MUSIC_STATUS_LABELS,
  MUSIC_TRACKS,
  defaultMusicState,
  musicTrackById,
  nextLoopMode,
  type MusicState,
  type MusicTrackId,
} from '../shared/music';
import {
  BUBBLE_LINES_MAX,
  BUBBLE_LINE_MAX_LENGTH,
  VOICE_CLIPS,
  VOICE_VOLUME_MAX,
  VOICE_VOLUME_MIN,
  normalizeVoiceVolume,
  validateBubbleLine,
  type VoiceClipId,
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

type ActionsPane = 'ring' | 'rounds';
type InteractPane = 'burst' | 'lock' | 'heart' | 'feed' | 'idle' | 'title';
type SettingsTab = 'actions' | 'combos' | 'living' | 'interact' | 'bubble' | 'music';
type BubblePane = 'text' | 'voice';

const ACTIONS_PANES: readonly ActionsPane[] = ['ring', 'rounds'];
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
const settingsView = document.getElementById('settingsView') as HTMLElement;
const settingsActions = document.getElementById('settingsActions') as HTMLDivElement;
const settingsMacros = document.getElementById('settingsMacros') as HTMLDivElement;
const settingsRounds = document.getElementById('settingsRounds') as HTMLDivElement;
const pageActions = document.getElementById('pageActions') as HTMLElement;
const pageCombos = document.getElementById('pageCombos') as HTMLElement;
const pageLiving = document.getElementById('pageLiving') as HTMLElement;
const pageInteract = document.getElementById('pageInteract') as HTMLElement;
const tabActions = document.getElementById('tabActions') as HTMLButtonElement;
const tabCombos = document.getElementById('tabCombos') as HTMLButtonElement;
const tabLiving = document.getElementById('tabLiving') as HTMLButtonElement;
const tabInteract = document.getElementById('tabInteract') as HTMLButtonElement;
const selectionCount = document.getElementById('selectionCount') as HTMLSpanElement;
const actionsPaneButtons: Partial<Record<ActionsPane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.subnav-btn[data-actions-pane]').forEach((button) => {
  const pane = button.dataset.actionsPane;
  if (pane === 'ring' || pane === 'rounds') actionsPaneButtons[pane] = button;
});
const actionsPanes: Record<ActionsPane, HTMLElement> = {
  ring: document.getElementById('actionsRingPanel') as HTMLElement,
  rounds: document.getElementById('actionsRoundsPanel') as HTMLElement,
};
const interactPaneButtons: Partial<Record<InteractPane, HTMLButtonElement>> = {};
document.querySelectorAll<HTMLButtonElement>('.subnav-btn[data-interact-pane]').forEach((button) => {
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
const longPressCard = document.getElementById('longPressCard') as HTMLDivElement;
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
const mirrorButton = document.getElementById('mirror') as HTMLButtonElement;
const petScaleSlider = document.getElementById('petScale') as HTMLInputElement;
const petScaleValue = document.getElementById('petScaleValue') as HTMLSpanElement;
const edgePeekScaleSlider = document.getElementById('edgePeekScale') as HTMLInputElement;
const edgePeekScaleValue = document.getElementById('edgePeekScaleValue') as HTMLSpanElement;
const heartCountMinus = document.getElementById('heartCountMinus') as HTMLButtonElement;
const heartCountPlus = document.getElementById('heartCountPlus') as HTMLButtonElement;
const heartCountValue = document.getElementById('heartCountValue') as HTMLSpanElement;
const heartStyleButtons = new Map<HeartStyle, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-heart-style]').forEach((button) => {
  const style = button.dataset.heartStyle;
  if (style && (HEART_STYLES as readonly string[]).includes(style)) {
    heartStyleButtons.set(style as HeartStyle, button);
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
let bubbleLinesSignature = '';
let bubbleVolumeDragging = false;
let selectedFood: FoodId = 'sweet-potato';
const foodChips = new Map<FoodId, HTMLButtonElement>();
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
const pageMusic = document.getElementById('pageMusic') as HTMLElement;
const tabMusic = document.getElementById('tabMusic') as HTMLButtonElement;
const pageBubble = document.getElementById('pageBubble') as HTMLElement;
const tabBubble = document.getElementById('tabBubble') as HTMLButtonElement;
const bubbleStatusChip = document.getElementById('bubbleStatus') as HTMLSpanElement;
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
const bubbleInput = document.getElementById('bubbleInput') as HTMLInputElement;
const bubbleInputCounter = document.getElementById('bubbleInputCounter') as HTMLSpanElement;
const bubbleAddButton = document.getElementById('bubbleAdd') as HTMLButtonElement;
const bubblePreviewButton = document.getElementById('bubblePreview') as HTMLButtonElement;
const bubbleFeedback = document.getElementById('bubbleFeedback') as HTMLDivElement;
const bubbleLinesEl = document.getElementById('bubbleLines') as HTMLDivElement;
const voiceEnabledButton = document.getElementById('voiceEnabled') as HTMLButtonElement;
const voiceStatus = document.getElementById('voiceStatus') as HTMLSpanElement;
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
const musicLoopButton = document.getElementById('musicLoop') as HTMLButtonElement;
const musicLoopLabel = document.getElementById('musicLoopLabel') as HTMLSpanElement;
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

let model: PanelModel | null = null;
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

function isMenuAction(value: unknown): value is MenuAction {
  return typeof value === 'string' && (MENU_SELECTABLE_ACTIONS as readonly string[]).includes(value);
}

function isRoundAction(value: unknown): value is RoundAction {
  return typeof value === 'string' && (ROUND_ACTION_IDS as readonly string[]).includes(value);
}

function isChargeBurstMode(value: unknown): value is ChargeBurstMode {
  return typeof value === 'string' && (CHARGE_BURST_MODES as readonly string[]).includes(value);
}

function isLongPressMode(value: unknown): value is LongPressMode {
  return typeof value === 'string' && (LONG_PRESS_MODES as readonly string[]).includes(value);
}

function isChargeBurstEdgeMode(value: unknown): value is ChargeBurstEdgeMode {
  return typeof value === 'string' && (CHARGE_BURST_EDGE_MODES as readonly string[]).includes(value);
}

function isPetAction(value: unknown): value is PetAction {
  return typeof value === 'string' && (PET_ACTIONS as readonly string[]).includes(value);
}

function isFoodId(value: unknown): value is FoodId {
  return typeof value === 'string' && (FOOD_IDS as readonly string[]).includes(value);
}

function isComboEffect(value: unknown): value is ComboEffect {
  return typeof value === 'string' && (COMBO_EFFECTS as readonly string[]).includes(value);
}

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

function stopSkyUpdates(): void {
  if (skyTimer !== null) {
    window.clearTimeout(skyTimer);
    skyTimer = null;
  }
  if (skyInterval !== null) {
    window.clearInterval(skyInterval);
    skyInterval = null;
  }
  darkThemeQuery.removeEventListener('change', syncTheme);
}

function startSkyUpdates(): void {
  syncTheme();
  darkThemeQuery.addEventListener('change', syncTheme);
  window.addEventListener('pagehide', stopSkyUpdates, { once: true });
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

function triggerRadial(item: PanelItem): void {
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
    case 'quit':
      invoke({ type: 'quit' });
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
  longPressTuningEl.hidden =
    fields.length === 0 || interactPane === 'title' || interactPane === 'idle';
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

function renderSelectedFood(food: FoodId): void {
  selectedFood = food;
  const meta = FOOD_META[food];
  feedArt.innerHTML = renderFoodSvg(food, 'panel');
  feedTitle.textContent = `喂食 · ${meta.label}`;
  feedBtnLabel.textContent = '喂食';
  feedSweetPotatoButton.title = `喂给小猪${meta.label}`;
  for (const [id, chip] of foodChips) {
    chip.setAttribute('aria-checked', String(id === food));
  }
}

function selectFood(food: FoodId, persist = true): void {
  renderSelectedFood(food);
  if (!persist) return;
  invoke({ type: 'set-feed-food', food });
}

function initFoodPicker(): void {
  for (const food of FOOD_IDS) {
    const meta = FOOD_META[food];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'food-chip';
    chip.setAttribute('role', 'radio');
    chip.setAttribute('aria-label', meta.label);
    chip.setAttribute('aria-checked', String(food === selectedFood));
    chip.title = meta.label;
    chip.dataset.food = food;
    chip.innerHTML = renderFoodSvg(food, 'chip');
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
  for (const tier of TITLE_TIERS) {
    const item = document.createElement('div');
    item.className = 'title-tier';
    item.setAttribute('role', 'listitem');
    const range = document.createElement('span');
    range.className = 'title-tier-range';
    range.textContent =
      tier.maxLevel === null ? `Lv.${tier.minLevel}+` : `Lv.${tier.minLevel}–${tier.maxLevel}`;
    const name = document.createElement('span');
    name.className = 'title-tier-name';
    name.textContent = tier.title;
    item.append(range, name);
    titleLadder.appendChild(item);
    titleTierEls.push({ el: item, rangeEl: range, nameEl: name });
  }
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
  button.className = `radial-item tone-${item.tone}`;
  button.title = item.hint;
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  button.innerHTML = `<span class="item-icon" aria-hidden="true">${iconSvg(item.icon)}</span><span class="item-label"></span>`;
  const label = button.querySelector('.item-label') as HTMLSpanElement;
  label.textContent = item.label;
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
  button.classList.toggle('is-active', !!item.active);
  button.addEventListener('click', () => triggerRadial(item));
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

function renderRadial(next: PanelModel): void {
  radialNav.replaceChildren();
  radialButtons.clear();
  const items = menuItems(next);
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

function setActionsPane(pane: ActionsPane): void {
  actionsPane = pane;
  for (const key of ACTIONS_PANES) {
    actionsPaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    actionsPanes[key].hidden = key !== pane;
  }
}

function setInteractPane(pane: InteractPane): void {
  interactPane = pane;
  for (const key of INTERACT_PANES) {
    interactPaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    interactPanes[key].hidden = key !== pane;
  }
  // Title/random-idle subpages have no long-press controls; hide them to use the full height.
  longPressCard.hidden = pane === 'title' || pane === 'idle';
  if (pane === 'title' || pane === 'idle') {
    longPressTuningEl.hidden = true;
  } else if (model) {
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
  for (const key of ['text', 'voice'] as const) {
    bubblePaneButtons[key]?.setAttribute('aria-pressed', String(key === pane));
    bubblePanes[key].hidden = key !== pane;
  }
}

function updateBubbleInputState(): void {
  const text = bubbleInput.value.trim();
  const chars = Array.from(text).length;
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
          ? `最多 ${BUBBLE_LINE_MAX_LENGTH} 个字符`
          : result.reason === 'control'
            ? '包含不可用字符'
            : '台词无效',
      'error',
    );
    return;
  }
  if (model.bubbleCustomLines.includes(result.value)) {
    setBubbleFeedback('这条台词已经有了', 'error');
    return;
  }
  if (model.bubbleCustomLines.length >= BUBBLE_LINES_MAX) {
    setBubbleFeedback(`最多添加 ${BUBBLE_LINES_MAX} 条台词`, 'error');
    return;
  }
  const nextLines = [...model.bubbleCustomLines, result.value];
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('保存失败，请重试', 'error');
      return;
    }
    bubbleInput.value = '';
    bubbleInputCounter.textContent = `0 / ${BUBBLE_LINE_MAX_LENGTH}`;
    bubbleInputCounter.classList.remove('is-over');
    setBubbleFeedback(`已添加「${result.value}」`, 'ok');
    updateBubbleInputState();
  });
}

function removeBubbleLine(index: number): void {
  if (busy || !model) return;
  const nextLines = model.bubbleCustomLines.filter((_, i) => i !== index);
  invoke({ type: 'set-bubble-custom-lines', lines: nextLines }, (next) => {
    if (!next) {
      setBubbleFeedback('删除失败，请重试', 'error');
      return;
    }
    setBubbleFeedback(nextLines.length === 0 ? '未添加时使用内置台词' : '已删除', '');
    updateBubbleInputState();
  });
}

function buildVoiceClips(): void {
  voiceClipsEl.replaceChildren();
  for (const clip of VOICE_CLIPS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'voice-clip';
    button.title = `试听：${clip.text}`;
    button.setAttribute('aria-label', `试听叫声：${clip.label} — ${clip.text}`);
    button.innerHTML = `<span class="voice-clip-play" aria-hidden="true">${ICON_PLAY}</span><span class="voice-clip-copy"><strong></strong><span></span></span>`;
    (button.querySelector('strong') as HTMLElement).textContent = clip.label;
    (button.querySelector('.voice-clip-copy > span') as HTMLElement).textContent = clip.text;
    button.addEventListener('click', () => {
      invokeNow({ type: 'preview-voice', clipId: clip.id as VoiceClipId });
    });
    voiceClipsEl.appendChild(button);
  }
}

function syncBubblePanel(next: PanelModel): void {
  bubbleEnabledButton.setAttribute('aria-checked', String(next.bubbleEnabled));
  bubbleEnabledButton.title = next.bubbleEnabled ? '互动时显示气泡文字' : '已关闭气泡文字';
  voiceEnabledButton.setAttribute('aria-checked', String(next.voiceEnabled));
  voiceEnabledButton.title = next.voiceEnabled ? '互动时播放小猪叫声' : '已关闭小猪叫声';
  const voiceLabel = next.voiceMuted
    ? '已静音'
    : next.voiceEnabled
      ? '互动时播放'
      : '已关闭';
  if (voiceStatus.textContent !== voiceLabel) voiceStatus.textContent = voiceLabel;

  voiceMuteButton.setAttribute('aria-pressed', String(next.voiceMuted));
  const muteLabel = next.voiceMuted ? '取消静音' : '静音';
  voiceMuteButton.setAttribute('aria-label', muteLabel);
  voiceMuteButton.title = muteLabel;
  voiceVolumeRow.dataset.muted = String(next.voiceMuted);
  if (!bubbleVolumeDragging) {
    const volume = normalizeVoiceVolume(next.voiceVolume) ?? 75;
    voiceVolumeSlider.value = String(volume);
    voiceVolumeValue.textContent = `${volume}%`;
    setRangeFill(voiceVolumeSlider, volume);
  }

  bubbleStatusChip.textContent =
    !next.bubbleEnabled && !next.voiceEnabled
      ? '已关闭'
      : !next.bubbleEnabled
        ? '气泡已关'
        : !next.voiceEnabled
          ? '叫声已关'
          : next.voiceMuted
            ? '叫声静音'
            : '已开启';
  bubbleStatusChip.dataset.status = next.bubbleEnabled || next.voiceEnabled ? 'playing' : 'idle';

  const signature = next.bubbleCustomLines.join('\u0001');
  if (signature !== bubbleLinesSignature) {
    bubbleLinesSignature = signature;
    bubbleLinesEl.replaceChildren();
    if (next.bubbleCustomLines.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'bubble-empty';
      empty.textContent = '使用内置台词';
      bubbleLinesEl.appendChild(empty);
    } else {
      next.bubbleCustomLines.forEach((line, index) => {
        const row = document.createElement('span');
        row.className = 'bubble-line';
        row.setAttribute('role', 'listitem');
        const text = document.createElement('span');
        text.className = 'bubble-line-text';
        text.textContent = line;
        text.title = line;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'bubble-line-remove';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `删除台词：${line}`);
        remove.title = '删除台词';
        remove.addEventListener('click', () => removeBubbleLine(index));
        row.append(text, remove);
        bubbleLinesEl.appendChild(row);
      });
    }
  }
  updateBubbleInputState();
}

function setSettingsTab(tab: SettingsTab): void {
  app.dataset.tab = tab;
  pageActions.hidden = tab !== 'actions';
  pageCombos.hidden = tab !== 'combos';
  pageLiving.hidden = tab !== 'living';
  pageInteract.hidden = tab !== 'interact';
  pageBubble.hidden = tab !== 'bubble';
  pageMusic.hidden = tab !== 'music';
  const tabs: [HTMLButtonElement, boolean][] = [
    [tabActions, tab === 'actions'],
    [tabCombos, tab === 'combos'],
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
  if (step.type === 'feed') return `喂食 · ${FOOD_META[step.food].label}`;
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
        food: model.feedFood,
      },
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
    if (!isFoodId(food)) return;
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
  for (const food of FOOD_IDS) {
    const option = document.createElement('option');
    option.value = `feed:${food}`;
    option.textContent = `喂食 · ${FOOD_META[food].label}`;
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
  if (label.textContent !== item.label) label.textContent = item.label;
  button.classList.toggle('is-active', !!item.active);
  button.title = item.hint;
  button.setAttribute('aria-label', `${item.label}：${item.hint}`);
  if (item.kind === 'sleep' || item.active !== undefined) {
    button.setAttribute('aria-pressed', String(!!item.active));
  }
}

function syncState(next: PanelModel): void {
  const sleeping = next.items.find((item) => item.kind === 'sleep')?.active;
  const dancing = next.items.find(
    (item) => item.kind === 'action' && item.action === 'dance',
  )?.active;
  statusChip.textContent = sleeping ? '打盹中' : dancing ? '蹦迪中' : '发呆中';

  autoStartButton.setAttribute('aria-checked', String(next.autoStart));
  autoWalkButton.setAttribute('aria-checked', String(next.autoWalk));
  mirrorButton.setAttribute('aria-checked', String(next.mirror));
  if (pendingScale === null && scaleTimer === null) {
    petScaleSlider.value = String(next.petScale);
    petScaleValue.textContent = `${next.petScale}%`;
  }
  if (pendingPeekScale === null && peekScaleTimer === null) {
    edgePeekScaleSlider.value = String(next.edgePeekScale);
    edgePeekScaleValue.textContent = `${next.edgePeekScale}%`;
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
  selectionCount.textContent = `${ringSelectionCount(next)} / ${MENU_ACTION_LIMIT}`;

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
        ? `喂给小猪当前食物 · ${FOOD_META[next.feedFood].label}`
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
  MUSIC_TRACKS.forEach((track, index) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'music-track';
    row.dataset.trackId = track.id;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', 'false');

    const indexEl = document.createElement('span');
    indexEl.className = 'music-track-index';
    indexEl.textContent = String(index + 1);

    const copy = document.createElement('span');
    copy.className = 'music-track-copy';
    const title = document.createElement('strong');
    title.textContent = track.title;
    const artist = document.createElement('span');
    artist.textContent = track.artist;
    copy.append(title, artist);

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
    musicPlaylist.appendChild(row);
    musicTrackRows.set(track.id, row);
  });
}

function applyMusic(next: MusicState): void {
  musicState = next;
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
  if (musicLoopLabel.textContent !== loopLabel) musicLoopLabel.textContent = loopLabel;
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

  for (const [id, row] of musicTrackRows) {
    const selected = id === next.trackId;
    const meta = musicTrackById(id);
    row.setAttribute('aria-selected', String(selected));
    row.dataset.playing = String(selected && next.status === 'playing');
    row.setAttribute('aria-label', `${selected ? '当前曲目' : '播放'}：${meta.title} — ${meta.artist}`);
    row.title = selected
      ? `当前曲目：${meta.title}（点击${next.status === 'playing' ? '暂停' : '播放'}）`
      : `点击切歌：${meta.title}`;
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

function applyModel(next: PanelModel): void {
  const viewChanged = !model || model.view !== next.view;
  model = next;
  app.dataset.view = next.view;
  radialView.hidden = next.view !== 'menu';
  settingsView.hidden = next.view !== 'settings';
  if (viewChanged) {
    if (next.view === 'menu') renderRadial(next);
    else renderSettings(next);
  }
  syncState(next);
  if (viewChanged) api.viewReady();
}

backdrop.addEventListener('click', () => invoke({ type: 'close' }));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    invoke({ type: 'close' });
  }
});
autoStartButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-autostart', enabled: !model.autoStart });
});
autoWalkButton.addEventListener('click', () => {
  if (!model) return;
  invoke({ type: 'set-auto-walk', enabled: !model.autoWalk });
});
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
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2 - 2 * scale;
  const dx = (event.clientX - cx) / (94 * scale);
  const dy = (event.clientY - cy) / (80 * scale);
  if (dx * dx + dy * dy <= 1) invoke({ type: 'close' });
});
document.getElementById('settingsClose')?.addEventListener('click', () => invoke({ type: 'close' }));
quitAppButton.addEventListener('click', () => invoke({ type: 'quit' }));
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
tabCombos.addEventListener('click', () => setSettingsTab('combos'));
tabLiving.addEventListener('click', () => setSettingsTab('living'));
tabInteract.addEventListener('click', () => setSettingsTab('interact'));
tabBubble.addEventListener('click', () => setSettingsTab('bubble'));
tabMusic.addEventListener('click', () => setSettingsTab('music'));
bubbleEnabledButton.addEventListener('click', () => {
  if (!model || busy) return;
  invoke({ type: 'set-bubble-enabled', enabled: !model.bubbleEnabled });
});
voiceEnabledButton.addEventListener('click', () => {
  if (!model || busy) return;
  invoke({ type: 'set-voice-enabled', enabled: !model.voiceEnabled });
});
voiceMuteButton.addEventListener('click', () => {
  if (!model || busy) return;
  invoke({ type: 'set-voice-toggle-mute' });
});
bubbleInput.addEventListener('input', () => {
  updateBubbleInputState();
  setBubbleFeedback(model?.bubbleCustomLines.length ? `已选 ${model.bubbleCustomLines.length} 条自定义台词` : '未添加时使用内置台词', '');
});
bubbleInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  addBubbleLine();
});
bubbleAddButton.addEventListener('click', addBubbleLine);
bubblePreviewButton.addEventListener('click', () => {
  invokeNow({ type: 'preview-bubble' });
});
for (const pane of ['text', 'voice'] as const) {
  bubblePaneButtons[pane]?.addEventListener('click', () => setBubblePane(pane));
}
voiceVolumeSlider.addEventListener('input', () => {
  bubbleVolumeDragging = true;
  const volume = Math.min(VOICE_VOLUME_MAX, Math.max(VOICE_VOLUME_MIN, Math.round(Number(voiceVolumeSlider.value))));
  voiceVolumeValue.textContent = `${volume}%`;
  setRangeFill(voiceVolumeSlider, volume);
});
voiceVolumeSlider.addEventListener('change', () => {
  bubbleVolumeDragging = false;
  const volume = normalizeVoiceVolume(Number(voiceVolumeSlider.value));
  if (volume !== null) invokeNow({ type: 'set-voice-volume', volume });
});
buildVoiceClips();

musicPlayButton.addEventListener('click', () => invokeMusic({ type: 'music-toggle' }));
musicPrevButton.addEventListener('click', () => invokeMusic({ type: 'music-prev' }));
musicNextButton.addEventListener('click', () => invokeMusic({ type: 'music-next' }));
musicMuteButton.addEventListener('click', () => invokeMusic({ type: 'music-toggle-mute' }));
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
buildMusicPlaylist();
applyMusic(defaultMusicState());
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
api.onMusic(applyMusic);
void api.getModel().then((initial) => {
  if (initial) applyModel(initial);
});
startSkyUpdates();
