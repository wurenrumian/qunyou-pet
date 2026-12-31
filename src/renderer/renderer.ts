import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  DOCK_BUBBLE_ENABLED_DEFAULT,
  DOCK_MOTION_ENABLED_DEFAULT,
  EDGE_PEEK_SCALE_DEFAULT,
  RANDOM_IDLE_ENABLED_DEFAULT,
  RANDOM_IDLE_MIN_SEC_DEFAULT,
  RANDOM_IDLE_MAX_SEC_DEFAULT,
  EDGE_PEEK_SCALE_MAX,
  EDGE_PEEK_SCALE_MIN,
  FOLLOW_KEYBOARD_STYLE_DEFAULT,
  FOOD_IDS,
  HEART_COUNT_DEFAULT,
  HEART_COUNT_MAX,
  HEART_COUNT_MIN,
  LONG_PRESS_EFFECT_MODES,
  LONG_PRESS_MODE_DEFAULT,
  LONG_PRESS_POOL_DEFAULT,
  LONG_PRESS_TUNING_DEFAULTS,
  PET_BASE_SIZE,
  PET_SCALE_DEFAULT,
  QUICK_MUSIC_MODE_DEFAULT,
  edgePeekLayout,
  isFollowKeyboardStyle,
  isLongPressMode,
  isQuickMusicMode,
  normalizeLongPressPool,
  petWindowPixels,
  pickRandomLongPressMode,
  type ActionRounds,
  type ChargeBurstMode,
  type ComboEffect,
  type ComboStep,
  type ComboStepExtra,
  type EdgeDockSide,
  type FeedFoodChoice,
  type FollowKeyboardStyle,
  type FoodId,
  type HeartStyle,
  type HitEllipse,
  type LongPressEffectMode,
  type LongPressMode,
  type MediaKeyAction,
  type PanelView,
  type PetAction,
  type QuickMusicMode,
  type PetApi,
  type ResolvedChargeBurstMode,
  type ResolvedLongPressMode,
  type WalkResult,
} from '../shared/types';
import { FOOD_META, renderFoodSvg, type CrumbToken } from '../shared/foods';
import {
  MUSIC_HEADPHONES_DEFAULT,
  MUSIC_QUICK_HOVER_DEFAULT,
  isMusicHeadphonesMode,
  musicBubbleCuesForTrack,
  musicDanceSegmentsForTrack,
  musicTrackById,
  type MusicHeadphonesMode,
  type MusicTrackId,
} from '../shared/music';
import { BUBBLE_ENABLED_DEFAULT } from '../shared/bubble';
import {
  activeLyricIndex,
  createLyricBurstCursor,
  lyricBurstsForTrack,
  lyricLinesForTrack,
  stepLyricBursts,
  type LyricBurstCursor,
} from '../shared/lyrics';
import { TITLE_TIERS, progressionFor } from '../shared/progression';
import { meepoHitSchedule } from '../shared/meepo';
import {
  PURPLE_RELEASE_LINE,
  fireworkShellSchedule,
  purpleChantState,
  railgunCoinMs,
  railgunDurationMsForCharge,
  sonicChargeOmega,
} from '../shared/sonic';
import { AccessoryController } from './accessories';
import { ActionAbortedError, BaseAction, CompositeAction, type ActionContext } from './actions';
import { ExpressionController } from './expressions';
import { PetEventBus } from './pet-events';
import { createExpressionReactions, type ExpressionReactions } from './reactions';
import {
  EXPRESSION_PREVIEW_MS,
  clampExpressionDuration,
  normalizeExpressionDuration,
} from '../shared/expressions';
import { RandomIdleScheduler } from './idle-random';
import {
  createDragFeed,
  type DragFeedController,
  type DragFeedPayload,
} from './drag-feed';
import { RendererMusicAudio } from './music-audio';
import { MusicHoofController } from './music-hooves';
import { MusicNotes } from './music-notes';
import { RhythmBounce, dampFramesForHalo } from './rhythm';
import { BubbleVoiceController } from './bubble-voice';
import { LyricStackController } from './lyric-stack';
import {
  playFireSound,
  playFireworkSound,
  playHiddenUnlockSting,
  playLaserSound,
  playLevelUpFanfare,
  playMeepoApproachSteps,
  playMeepoOpeningNetSound,
  playMeepoSound,
  playNetSound,
  playPurpleCancelSound,
  playPurpleChantStep,
  playPurpleReleaseSound,
  playRailgunSound,
  playRamImpactSound,
  playSandevistanSound,
  playSonicBounceSound,
  playSonicDashSound,
  playSquealSound,
  playTierUpFanfare,
  playTrackUnlockSting,
  stopFireSound,
  stopFireworkSound,
  stopLaserSound,
  stopMeepoSound,
  stopNetSound,
  stopPurpleSound,
  stopRailgunSound,
  stopRamImpactSound,
  stopSandevistanSound,
  stopSonicDashSound,
  stopSpecialEventSounds,
  stopSquealSound,
} from './synth-sfx';

declare global {
  interface Window {
    pet: PetApi;
  }
}

const api = window.pet;

/** Clickable body ellipse in window CSS pixels; reported to main for click-through hit testing. */
const HIT: HitEllipse = { cx: 110, cy: 108, rx: 86, ry: 72 };

const DRAG_THRESHOLD_PX = 5;
const DOUBLE_CLICK_MS = 340;
const BLINK_MS = 130;
const DANCE_DURATION_MS = 6500;
const TAP_MS = 400;
const SPIN_CYCLE_MS = 780;
const HOP_CYCLE_MS = 900;
const TOSS_CYCLE_MS = 1400;
const HANG_CYCLE_MS = 3000;
const STROLL_CYCLE_MS = 1580;
const SUN_CYCLE_MS = 3200;
const CYCLE_TAIL_TRIM_MS = 100;
/** Extra slack on `ram` so frame timing jitter never clips the 4th lunge (f0 and f14 are identical rest). */
const RAM_TAIL_BUFFER_MS = 45;
const INTRO_RAM_REST_GAP_MS = 20;
const INTRO_RAM_MIN_GAP_MS = 230;
const HEART_CYCLE_MS = 2000;
const FLING_SPEED_PX_PER_S = 1500;
const IDLE_WALK_MIN_MS = 9000;
const IDLE_WALK_JITTER_MS = 7000;
/** Keep random idle actions from firing until any burst/execute overlay has wound down. */
const FX_BUSY_MS = 4200;
/** Shared quiet gap between autonomous walk and autonomous idle action so they never stack back-to-back. */
const AUTO_BEHAVIOR_COOLDOWN_MS = 10_000;
/** Short dwell before revealing hover HUD (nameplate + quick music) together so grazing does not flash them. */
const HOVER_HUD_DELAY_MS = 110;

/* Long-press charge burst */
const CHARGE_HOLD_MS = 260; // hold before charging starts
const CHARGE_DURATION_MS = 1450; // full charge time while held
const CHARGE_STEPS = 160; // high-resolution keyframes for escalating pre-burst rattle
const BURST_RECOIL_MS = 430;
const RANDOM_BURST_MODES: readonly ResolvedChargeBurstMode[] = ['all', 'forward', 'fountain'];
/** T-0053: 蓄力爆猪 grows from 1.0 to ~1.16 while charging (feet-anchored, see style.css). */
const BURST_GROWTH = 0.16;
/** Minimum interval between continuous aim updates while charging (~35fps, avoids flooding IPC). */
const AIM_SEND_INTERVAL_MS = 28;

/* Sweet-potato feeding */
const FEED_WALK_MS = 520; // waddle over to the food
const FEED_BITE_COUNT = 4;
const FEED_BITE_MS = 500; // lunge + nibble + recover per bite
const FEED_CHOMP_U = 0.42; // bite-phase fraction where the food loses a chunk
const FEED_RETURN_MS = 420; // hop back to the idle spot
const FEED_EAT_MS = FEED_BITE_COUNT * FEED_BITE_MS;
const FEED_TOTAL_MS = FEED_WALK_MS + FEED_EAT_MS + FEED_RETURN_MS; // 2940ms
const FEED_LEAN_X = 7; // sway px toward the food
const FEED_LEAN_Y = 5;
const FEED_LUNGE = 5; // extra sway px along the facing axis per bite
const FEED_MOUTH_X = 44; // window x of the mouth/food contact when unmirrored
const FEED_MOUTH_Y = 148;
const CRUMB_GROUND_Y = 212;

type TransientAction = Exclude<PetAction, 'dance'>;
type OverlayAction = Exclude<
  TransientAction,
  'bounce' | 'hop' | 'heart' | 'sun' | 'spin' | 'spinReverse' | 'shake' | 'tap' | 'tremble'
>;

const ACTION_MS: Record<TransientAction, number> = {
  bounce: 640,
  hop: HOP_CYCLE_MS,
  heart: HEART_CYCLE_MS,
  sun: SUN_CYCLE_MS,
  shake: 900,
  tap: TAP_MS, // procedural forward lunge + spring back, synced with shadow
  ram: 300, // 15f x 20ms 生气猪 clip (mirrored); last frame (f14) is pixel-identical to f0 (rest)
  toss: TOSS_CYCLE_MS, // 30f source loop (1400ms); trimmed 100ms before wrap by actionDuration()
  hang: HANG_CYCLE_MS, // 75f x 40ms rope swing loop (3000ms); trimmed 100ms before wrap
  tremble: 1100,
  roll: 3300,
  spin: 800,
  spinReverse: 800,
  dance2: 2600, // 13 x 200ms rainbow loops
  revive: 1080, // ends standing pink before its 1199ms cycle wraps; matches idle
  fall: 700, // ends lying gray; chains into the persistent dead pose before the 799ms wrap
  wiggle: 1250, // 2 sway cycles (2 x 666ms), stop before wrap
  stroll: STROLL_CYCLE_MS, // 19f slow walk loop (1580ms); trimmed 100ms before wrap
  side: 510, // lies wriggling, rises upright near the end of its 599ms cycle
  dead: 0, // persistent resting pose until another action / click / wake
};

/** Lively self-contained actions picked at random on double-click (never leaves the pig dead). */
const DOUBLE_CLICK_ACTIONS: readonly PetAction[] = [
  'dance',
  'dance2',
  'hop',
  'heart',
  'shake',
  'tap',
  'tremble',
  'roll',
  'spin',
  'spinReverse',
  'wiggle',
  'stroll',
  'side',
  'revive',
];

const assetUrl = (file: string): string => new URL(`../../assets/${file}`, window.location.href).href;

// A repeated finite-loop animated WebP can stay stuck on its cached final frame
// when a fresh <img> reuses the same file URL. A per-run query starts a new resource
// (and fresh animation) without changing the asset on disk.
const freshOverlaySrc = (src: string, token: string | number): string =>
  `${src}${src.includes('?') ? '&' : '?'}play=${token}`;

const ROLL_SRC = assetUrl('roll-pig.gif');
const OVERLAY_SRC: Record<OverlayAction, string> = {
  roll: ROLL_SRC,
  ram: assetUrl('ram-pig.webp'),
  toss: assetUrl('toss-pig.webp'),
  hang: assetUrl('hang-pig.webp'),
  dance2: assetUrl('dance-pig.webp'),
  revive: assetUrl('revive-pig.webp'),
  fall: assetUrl('fall-pig.webp'),
  wiggle: assetUrl('wiggle-pig.webp'),
  stroll: assetUrl('stroll-pig.webp'),
  side: assetUrl('side-pig.webp'),
  dead: assetUrl('dead-pig.webp'),
};
const WIDE_ACTIONS: Record<OverlayAction, boolean> = {
  roll: false,
  ram: true,
  toss: true,
  hang: true,
  dance2: true,
  revive: true,
  fall: true,
  wiggle: true,
  stroll: true,
  side: true,
  dead: true,
};

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as T;
}

const stageEl = byId<HTMLDivElement>('stage');
const petEl = byId<HTMLDivElement>('pet');
const swayEl = byId<HTMLDivElement>('sway');
const breatheEl = byId<HTMLDivElement>('breathe');
const shadowEl = byId<HTMLDivElement>('shadow');
const burstEl = byId<HTMLDivElement>('charge-burst');
const fxEl = byId<HTMLDivElement>('fx');
const foodEl = byId<HTMLDivElement>('food');
const edgePeekEl = byId<HTMLDivElement>('edgePeek');
const edgeExpandEl = byId<HTMLDivElement>('edgeExpand');
const titleBubbleEl = byId<HTMLDivElement>('titleBubble');
const titleBubbleLevelEl = byId<HTMLSpanElement>('titleBubbleLevel');
const titleBubbleNameEl = byId<HTMLSpanElement>('titleBubbleName');
const titleBubbleFillEl = byId<HTMLSpanElement>('titleBubbleFill');
const titleBubbleXpEl = byId<HTMLSpanElement>('titleBubbleXp');
const quickMusicEl = byId<HTMLButtonElement>('quickMusic');
const quickMediaEl = byId<HTMLDivElement>('quickMedia');
const quickMediaButtons: Record<MediaKeyAction, HTMLButtonElement> = {
  prev: byId<HTMLButtonElement>('quickMediaPrev'),
  playPause: byId<HTMLButtonElement>('quickMediaPlayPause'),
  next: byId<HTMLButtonElement>('quickMediaNext'),
};
const lyricStackEl = byId<HTMLDivElement>('lyricStack');
const hoofAEl = document.querySelector<SVGPathElement>('#pig .front-hoof-a');
const hoofBEl = document.querySelector<SVGPathElement>('#pig .front-hoof-b');
const expandPigEl = document.createElement('div');
expandPigEl.className = 'expand-pig';

let sleeping = false;
let dancing = false;
let walking = false;
let transient: TransientAction | null = null;
let transientTimer: number | null = null;
let autoWalk = true;
let mirrored = false;
let actionRounds: ActionRounds = {};
let tapAnimations: Animation[] = [];
let shakeAnimations: Animation[] = [];
let hopAnimations: Animation[] = [];
interface ActiveHop {
  anim: Animation;
  shadow: Animation;
  totalIterations: number;
  finish: () => void;
}
let activeHop: ActiveHop | null = null;
let pulseShadowAnimations: Animation[] = [];
let overlayShadowAnimations: Animation[] = [];
let heartAnimations: Animation[] = [];
let heartEls: HTMLElement[] = [];
let sunAnimations: Animation[] = [];
let sunActive = false;
let chargeBurstMode: ChargeBurstMode = 'random';
let heartStyle: HeartStyle = 'eyes';
let heartCount = HEART_COUNT_DEFAULT;
let petScalePercent = PET_SCALE_DEFAULT;
let stageScale = 1;
let edgeDocked: EdgeDockSide | null = null;
let dockedExpansionPending = false;
let peekScalePercent = EDGE_PEEK_SCALE_DEFAULT;
let dockMotionEnabled = DOCK_MOTION_ENABLED_DEFAULT;
let dockBubbleEnabled = DOCK_BUBBLE_ENABLED_DEFAULT;
let dockBubbleTimer: number | null = null;
let dockIdleTimer: number | null = null;
let dockReactionTimer: number | null = null;
let dockTapAnim: Animation | null = null;
let randomIdleEnabledSetting = RANDOM_IDLE_ENABLED_DEFAULT;
let randomIdleMinSecSetting = RANDOM_IDLE_MIN_SEC_DEFAULT;
let randomIdleMaxSecSetting = RANDOM_IDLE_MAX_SEC_DEFAULT;
let dockEntranceSide: EdgeDockSide | null = null;
let dockEntranceAnim: Animation | null = null;
let dockEntranceToken = 0;
let edgeExpandSide: EdgeDockSide | null = null;
let edgeExpandAnim: Animation | null = null;
let edgeExpandToken = 0;
let pendingExpandClicks = 0;
let pendingExpandMenu = false;
let skipNextExpandMotion = false;

const HOVER_BLUSH_DELAY_MS = 1200;
const HOVER_BLUSH_RETRY_MS = 250;
const HOVER_BLUSH_MAX_RETRIES = 60;

function syncHoverBlush(): void {
  if (hoverBlushTimer !== null) {
    window.clearTimeout(hoverBlushTimer);
    hoverBlushTimer = null;
  }
  if (!hoverInside || !hoverOnPig) {
    expressionController?.setHoverBlush(false);
    return;
  }
  let retries = HOVER_BLUSH_MAX_RETRIES;
  const attempt = (): void => {
    hoverBlushTimer = null;
    if (!hoverInside || !hoverOnPig) return;
    if (isFullyIdleForRandomAction()) {
      expressionController?.setHoverBlush(true);
      return;
    }
    // Pig is busy (action / walk cooldown): keep waiting while the pointer stays on the pig.
    if (retries-- <= 0) return;
    hoverBlushTimer = window.setTimeout(attempt, HOVER_BLUSH_RETRY_MS);
  };
  hoverBlushTimer = window.setTimeout(attempt, HOVER_BLUSH_DELAY_MS);
}

function clearHoverBlush(): void {
  if (hoverBlushTimer !== null) {
    window.clearTimeout(hoverBlushTimer);
    hoverBlushTimer = null;
  }
  expressionController?.setHoverBlush(false);
}

/* T-0048/49: persisted growth + custom title, mirrored from main via config; hover comes from main's cursor poll. */
let petXp = 0;
let customTitle = '';
let levelModifierUnlocked = false;
let hoverInside = false;
let hoverOnPig = false;
let hoverBlushTimer: number | null = null;
let titleBubbleShown = false;
let titleBubbleTimer: number | null = null;
let bubbleVoice: BubbleVoiceController | null = null;
let lastKnownLevel = 1;
let lastKnownTierIndex = 0;
let levelInitialized = false;
const RETIREMENT_TIER_INDEX = TITLE_TIERS.findIndex((tier) => tier.title === '退休猪');
const RETIREMENT_UNLOCK_LINE = '我在一千四百万个宇宙里找到了一个不用打工的结局';
/** Hidden unlock owns the audio moment; hold/suppress level+tier fanfares around it. */
let hiddenUnlockInFlight = false;
let hiddenUnlockSuppressUntil = 0;
let pendingProgressionCue: 'level' | 'tier' | null = null;

let panelOpen = false;
let panelView: PanelView | null = null;
let musicAudio: RendererMusicAudio | null = null;
let musicNotes: MusicNotes | null = null;
let rhythm: RhythmBounce | null = null;
let musicHooves: MusicHoofController | null = null;
let musicHeadphonesMode: MusicHeadphonesMode = MUSIC_HEADPHONES_DEFAULT;
let musicQuickHover = MUSIC_QUICK_HOVER_DEFAULT;
let quickMusicMode: QuickMusicMode = QUICK_MUSIC_MODE_DEFAULT;
let musicIsPlaying = false;
let musicSunTrackId: MusicTrackId | null = null;
let musicSunRenewTimer: number | null = null;
let introCueToken = 0;
let introCueTimers: number[] = [];
let introCueActive = false;
let ramWarmImg: HTMLImageElement | null = null;
let currentMusicTrackId: MusicTrackId | null = null;
let lyricTimer: number | null = null;
let lyricLineIndex = -1;
let lyricTrackId: MusicTrackId | null = null;
let lyricBurstCursor: LyricBurstCursor = createLyricBurstCursor();
let musicCueCursor: LyricBurstCursor = createLyricBurstCursor();
let lyricStack: LyricStackController | null = null;
let bubbleEnabled = BUBBLE_ENABLED_DEFAULT;
let accessoryController: AccessoryController | null = null;
let expressionController: ExpressionController | null = null;
const petEvents = new PetEventBus();
let expressionReactions: ExpressionReactions | null = null;
let musicWasPlaying = false;
let lastMusicTrackId: string | null = null;
let lastAccessoryKey: string | null = null;

function syncHeadphones(): void {
  const show =
    musicHeadphonesMode === 'always' ||
    (musicHeadphonesMode === 'playing' && musicIsPlaying);
  petEl.classList.toggle('headphones-on', show);
}

function syncQuickMusicMode(): void {
  document.body.classList.toggle('quick-music-mode-media', quickMusicMode === 'media');
}
let charging = false;
let burstFired = false;
let flightMode: 'sonic' | 'ram' | 'meepo' | null = null;
let suppressClick = false;
let chargeHoldTimer: number | null = null;
let chargeRaf: number | null = null;
let chargeBurstTimer: number | null = null;
let chargeStartedAt = 0;
let chargeAnimations: Animation[] = [];
let burstAnimations: Animation[] = [];
let longPressMode: LongPressMode = LONG_PRESS_MODE_DEFAULT;
let longPressPool: LongPressEffectMode[] = [...LONG_PRESS_POOL_DEFAULT];
let lastRandomLongPressMode: LongPressEffectMode | null = null;
let sonicDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.sonicDurationMs;
let laserDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.laserDurationMs;
let squealDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.squealDurationMs;
let fireDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.fireDurationMs;
let firebreathDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.firebreathDurationMs;
let railgunDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.railgunDurationMs;
let fireworkDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.fireworkDurationMs;
let fireworkCount: number = LONG_PRESS_TUNING_DEFAULTS.fireworkCount;
let sandevistanDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.sandevistanDurationMs;
let ramImpactSfxTimer: number | null = null;
let sandevistanHideTimer: number | null = null;
let sandevistanReturnTimer: number | null = null;
let purpleDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.purpleDurationMs;
let purpleChantMs: number = LONG_PRESS_TUNING_DEFAULTS.purpleChantMs;
let meepoDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.meepoDurationMs;
let meepoClones: number = LONG_PRESS_TUNING_DEFAULTS.meepoClones;
let netDurationMs: number = LONG_PRESS_TUNING_DEFAULTS.netDurationMs;
let purpleChantStep = -1;
let purpleBubbleTimer: number | null = null;
let purpleBubbleMode: 'chant' | 'ready' | 'release' | 'cancel' | null = null;
let aimFacing: 'left' | 'right' | null = null;
let aimFacingTimer: number | null = null;
let lastRenderedXp = -1;
let lastRenderedTitle: string | null = null;
let lastAppliedScale = -1;
let lastAppliedScaleMode = '';
let chargeMode: ResolvedLongPressMode = 'burst';
let chargeAim = false;
let chargeProgress = 0;
let chargeTarget = { x: 0, y: 0 };
let lastAimSentAt = 0;
let sonicAngle = 0;
let sonicChargeSignedOmega = 0;
let sonicFlightRaf: number | null = null;
let sonicFlightLastTs = 0;
let sonicFlightAngle = 0;
let sonicFlightOmega = 0;
let sonicFlightTargetOmega = 0;
let sonicFlightPhase: 'fly' | 'return' = 'fly';
let sonicReturnStartTs = 0;
let sonicReturnStartAngle = 0;
let sonicReturnEndAngle = 0;
let sonicHandoffTimer: number | null = null;
let lastDoubleClickAction: PetAction | null = null;
let lastFollowClickAt = 0;
const FOLLOW_CLICK_COOLDOWN_MS = 105;
let lastHoofTapAt = 0;
const FOLLOW_KEYBOARD_COOLDOWN_MS = 90;
let nextHoofTap = 0;
let followKeyboardStyle: FollowKeyboardStyle = FOLLOW_KEYBOARD_STYLE_DEFAULT;
const hoofTapAnimations = new Map<Element, Animation>();
let chargeSeed = 0;
let chargeLastTs = 0;
let pointerScreen = { x: 0, y: 0 };
const CHARGE_MODE_CLASSES = (['burst', ...LONG_PRESS_EFFECT_MODES] as const).map(
  (mode) => `lp-${mode}`,
);

let feeding = false;
let feedToken = 0;
let feedDragKind: 'text' | 'image' | undefined = undefined;
let feedAnimations: Animation[] = [];
let feedTimers: number[] = [];
let feedCrumbs: HTMLElement[] = [];
let dragFeed: DragFeedController | null = null;

/* Base-action sequence runtime */
let transientDone: (() => void) | null = null;
let dancingDone: (() => void) | null = null;
let feedDone: ((completed: boolean) => void) | null = null;
let chargeDone: ((fired: boolean) => void) | null = null;
let sequenceToken = 0;
let sequenceAbort: AbortController | null = null;
let activeSequence: CompositeAction | null = null;
const comboHeartAnimations: Animation[] = [];
const comboHeartEls: HTMLElement[] = [];

function roundsFor(action: string): number {
  const raw = (actionRounds as Record<string, number | undefined>)[action] ?? 1;
  if (!Number.isFinite(raw)) return 1;
  return Math.min(ACTION_ROUND_MAX, Math.max(ACTION_ROUND_MIN, Math.round(raw)));
}

function actionDuration(name: TransientAction, roundsOverride?: number): number {
  if (name === 'dead') return 0;
  const rounds = roundsOverride ?? roundsFor(name);
  if (name === 'toss') return TOSS_CYCLE_MS * rounds - CYCLE_TAIL_TRIM_MS;
  if (name === 'hang') return HANG_CYCLE_MS * rounds - CYCLE_TAIL_TRIM_MS;
  if (name === 'stroll') return STROLL_CYCLE_MS * rounds - CYCLE_TAIL_TRIM_MS;
  return ACTION_MS[name] * rounds;
}

function settleTransient(): void {
  const done = transientDone;
  transientDone = null;
  done?.();
}

function settleDancing(): void {
  const done = dancingDone;
  dancingDone = null;
  done?.();
}

let activePointerId: number | null = null;
let dragStarted = false;
let pointerDownAt = { x: 0, y: 0 };
let dragSamples: { t: number; x: number; y: number }[] = [];

let idleTimer: number | null = null;
let blinkTimer: number | null = null;
let blinkEndTimer: number | null = null;
let windowHidden = false;
let danceStopTimer: number | null = null;
let idleWalkPending = false;
let idleBlockers = { menuOpen: false, lockScreenActive: false };
let fxBusyUntil = 0;
let fxBusyTimer: number | null = null;
let autoCooldownUntil = 0;
let autoCooldownTimer: number | null = null;

function isFullyIdleForRandomAction(): boolean {
  if (document.hidden || windowHidden) return false;
  if (panelOpen || dragFeed?.isHovering()) return false;
  if (sleeping || dancing || transient !== null || introCueActive || idleWalkPending) return false;
  if (musicSunTrackId !== null) return false;
  if (dragStarted || activePointerId !== null) return false;
  if (walking || charging || chargeHoldTimer !== null || feeding) return false;
  if (
    edgeDocked !== null ||
    edgeExpandSide !== null ||
    dockEntranceSide !== null ||
    dockedExpansionPending
  ) {
    return false;
  }
  if (sequenceAbort !== null || flightMode !== null) return false;
  if (burstAnimations.length > 0) return false;
  if (idleBlockers.menuOpen || idleBlockers.lockScreenActive) return false;
  const now = performance.now();
  if (now < fxBusyUntil || now < autoCooldownUntil) return false;
  return true;
}

const randomIdleScheduler = new RandomIdleScheduler(isFullyIdleForRandomAction, (action) => {
  markAutoBehaviorCooldown();
  bubbleVoice?.trigger('idle');
  runTransient(action);
  if (!(action in OVERLAY_SRC) && action !== 'heart') {
    petEvents.emit('idleTick', {});
  }
  scheduleIdleWalk(Math.max(AUTO_BEHAVIOR_COOLDOWN_MS, IDLE_WALK_MIN_MS + Math.random() * IDLE_WALK_JITTER_MS));
});

function clearAutoCooldownTimer(): void {
  if (autoCooldownTimer === null) return;
  window.clearTimeout(autoCooldownTimer);
  autoCooldownTimer = null;
}

function markAutoBehaviorCooldown(durationMs = AUTO_BEHAVIOR_COOLDOWN_MS): void {
  clearAutoCooldownTimer();
  autoCooldownUntil = Math.max(autoCooldownUntil, performance.now() + durationMs);
  autoCooldownTimer = window.setTimeout(() => {
    autoCooldownTimer = null;
    randomIdleScheduler.sync();
  }, Math.max(0, autoCooldownUntil - performance.now()) + 20);
}

function clearFxBusyTimer(): void {
  if (fxBusyTimer === null) return;
  window.clearTimeout(fxBusyTimer);
  fxBusyTimer = null;
}

function markFxBusy(durationMs = FX_BUSY_MS): void {
  clearFxBusyTimer();
  fxBusyUntil = performance.now() + durationMs;
  fxBusyTimer = window.setTimeout(() => {
    fxBusyTimer = null;
    randomIdleScheduler.sync();
  }, durationMs);
  randomIdleScheduler.sync();
}

let lastClickAt = 0;
let pairStartedDancing = false;

let overlayEl: HTMLImageElement | null = null;
let actionToken = 0;

function isInsideHit(clientX: number, clientY: number): boolean {
  if (edgeExpandSide !== null || dockEntranceSide !== null) return true;
  if (edgeDocked) {
    const layout = edgePeekLayout(petScalePercent, peekScalePercent, edgeDocked);
    const cx = layout.boxX + layout.width / 2;
    const cy = layout.boxY + layout.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    return (
      (dx * dx) / ((layout.width / 2) * (layout.width / 2)) +
        (dy * dy) / ((layout.height / 2) * (layout.height / 2)) <=
      1
    );
  }
  const dx = clientX / stageScale - HIT.cx;
  const dy = clientY / stageScale - HIT.cy;
  return (dx * dx) / (HIT.rx * HIT.rx) + (dy * dy) / (HIT.ry * HIT.ry) <= 1;
}

/* ---------- Hover HUD: title nameplate + quick music button (synced fade-in / fade-out) ---------- */

/** Only idle, hovered full-size pig reveals the hover HUD; drags/charges/menus/actions/dock yield. */
function hoverHudAllowed(): boolean {
  return (
    hoverInside &&
    !sleeping &&
    !dancing &&
    transient === null &&
    !walking &&
    !charging &&
    !feeding &&
    !dragStarted &&
    activePointerId === null &&
    edgeDocked === null &&
    edgeExpandSide === null &&
    dockEntranceSide === null &&
    flightMode === null &&
    !panelOpen &&
    !dragFeed?.isHovering()
  );
}

function renderTitleBubbleContent(): void {
  if (lastRenderedXp === petXp && lastRenderedTitle === customTitle) return;
  lastRenderedXp = petXp;
  lastRenderedTitle = customTitle;
  const info = progressionFor(petXp, customTitle);
  titleBubbleLevelEl.textContent = `Lv.${info.level}`;
  titleBubbleNameEl.textContent = info.title;
  titleBubbleXpEl.textContent = `${info.xpIntoLevel}/${info.levelSpan}`;
  titleBubbleFillEl.style.width = `${Math.round(info.progress * 100)}%`;
  titleBubbleEl.dataset.tier = String(info.tierIndex);
  titleBubbleEl.classList.toggle('is-custom', info.isCustom);
}

function clearTitleBubbleTimer(): void {
  if (titleBubbleTimer === null) return;
  window.clearTimeout(titleBubbleTimer);
  titleBubbleTimer = null;
}

function syncChromeClasses(): void {
  const busyChrome =
    sleeping ||
    dancing ||
    transient !== null ||
    walking ||
    charging ||
    feeding ||
    dragStarted ||
    activePointerId !== null ||
    flightMode !== null ||
    panelOpen ||
    Boolean(dragFeed?.isHovering());
  document.body.classList.toggle('pet-busy', busyChrome);
  document.body.classList.toggle('hover-hud-visible', titleBubbleShown);
  document.body.classList.toggle('quick-music-hover-hidden', !musicQuickHover);
  titleBubbleEl.setAttribute('aria-hidden', String(!titleBubbleShown));
  musicNotes?.refresh();
  rhythm?.refresh();
  musicHooves?.refresh();
}

function updateTitleBubble(): void {
  renderTitleBubbleContent();
  const show = hoverHudAllowed();
  if (!show) {
    clearTitleBubbleTimer();
    titleBubbleShown = false;
    syncChromeClasses();
    return;
  }
  if (titleBubbleShown || titleBubbleTimer !== null) {
    syncChromeClasses();
    return;
  }
  syncChromeClasses();
  titleBubbleTimer = window.setTimeout(() => {
    titleBubbleTimer = null;
    if (!hoverHudAllowed()) return;
    titleBubbleShown = true;
    syncChromeClasses();
  }, HOVER_HUD_DELAY_MS);
}

/** Scale the 220px stage to the persisted pet size and report the matching hit ellipse. */
function applyStageScale(percent: number): void {
  const clamped = Number.isFinite(percent)
    ? Math.min(120, Math.max(60, Math.round(percent)))
    : PET_SCALE_DEFAULT;
  const modeKey = `${edgeDocked ?? ''}|${edgeExpandSide ?? ''}|${peekScalePercent}`;
  if (clamped === lastAppliedScale && modeKey === lastAppliedScaleMode) return;
  lastAppliedScale = clamped;
  lastAppliedScaleMode = modeKey;
  petScalePercent = clamped;
  stageScale = petWindowPixels(petScalePercent) / PET_BASE_SIZE;
  document.documentElement.style.setProperty('--pet-scale', String(stageScale));
  stageEl.style.transform = stageScale === 1 ? '' : `scale(${stageScale})`;
  if (edgeDocked) {
    applyPeekStyle(edgeDocked);
  } else if (edgeExpandSide !== null) {
    applyWholeWindowHitRegion();
  } else {
    applyStageHitRegion();
  }
}

function applyStageHitRegion(): void {
  api.setHitRegion({
    cx: HIT.cx * stageScale,
    cy: HIT.cy * stageScale,
    rx: HIT.rx * stageScale,
    ry: HIT.ry * stageScale,
  });
}

/** While expanding/docking, keep the whole animation window interactive so a held pointer never drops. */
function applyWholeWindowHitRegion(): void {
  const width = window.innerWidth || petWindowPixels(petScalePercent);
  const height = window.innerHeight || petWindowPixels(petScalePercent);
  api.setHitRegion({ cx: width / 2, cy: height / 2, rx: width / 2, ry: height / 2 });
}

/** Inward clip slack so docked tap/bounce reactions never clip the snout at the clip-box edge. */
const DOCK_REACTION_ROOM_PX = 24;

function applyPeekStyle(side: EdgeDockSide): void {
  const layout = edgePeekLayout(petScalePercent, peekScalePercent, side);
  // Extend the clip box toward the screen interior while keeping the pig at its rest pose;
  // the hit ellipse stays the original layout so click-through is unchanged.
  const room = side === 'right' ? Math.min(DOCK_REACTION_ROOM_PX, layout.boxX) : DOCK_REACTION_ROOM_PX;
  const boxX = side === 'right' ? layout.boxX - room : layout.boxX;
  const pigLeft = side === 'right' ? layout.left + room : layout.left;
  edgePeekEl.style.setProperty('--peek-box-x', `${boxX}px`);
  edgePeekEl.style.setProperty('--peek-box-y', `${layout.boxY}px`);
  edgePeekEl.style.setProperty('--peek-window-w', `${layout.width + room}px`);
  edgePeekEl.style.setProperty('--peek-window-h', `${layout.height}px`);
  edgePeekEl.style.setProperty('--peek-size', `${layout.pigSize}px`);
  edgePeekEl.style.setProperty('--peek-top', `${layout.top}px`);
  edgePeekEl.style.setProperty('--peek-left', `${pigLeft}px`);
  api.setHitRegion({
    cx: layout.boxX + layout.width / 2,
    cy: layout.boxY + layout.height / 2,
    rx: layout.width / 2,
    ry: layout.height / 2,
  });
}

const DOCK_BUBBLE_FIRST_MIN_MS = 1600;
const DOCK_BUBBLE_FIRST_MAX_MS = 3200;
const DOCK_BUBBLE_INTERVAL_MIN_MS = 22_000;
const DOCK_BUBBLE_INTERVAL_MAX_MS = 44_000;

function syncDockPresentation(): void {
  const docked = edgeDocked !== null;
  document.body.classList.toggle('dock-motion', dockMotionEnabled);
  document.body.classList.toggle('dock-sleeping', docked && sleeping);
  if (docked && edgeDocked) {
    document.body.dataset.dockSide = edgeDocked;
  } else {
    delete document.body.dataset.dockSide;
  }
}

function clearDockBubbleTimer(): void {
  if (dockBubbleTimer === null) return;
  window.clearTimeout(dockBubbleTimer);
  dockBubbleTimer = null;
}

function dockBubbleAllowed(): boolean {
  return (
    edgeDocked !== null &&
    dockBubbleEnabled &&
    bubbleEnabled &&
    !windowHidden &&
    !document.hidden &&
    !sleeping &&
    !panelOpen &&
    !idleBlockers.lockScreenActive
  );
}

function scheduleDockBubble(first: boolean): void {
  clearDockBubbleTimer();
  if (!dockBubbleAllowed()) return;
  const min = first ? DOCK_BUBBLE_FIRST_MIN_MS : DOCK_BUBBLE_INTERVAL_MIN_MS;
  const max = first ? DOCK_BUBBLE_FIRST_MAX_MS : DOCK_BUBBLE_INTERVAL_MAX_MS;
  const delay = min + Math.random() * (max - min);
  dockBubbleTimer = window.setTimeout(() => {
    dockBubbleTimer = null;
    if (!dockBubbleAllowed()) return;
    bubbleVoice?.trigger('dock');
    scheduleDockBubble(false);
  }, delay);
}

/** Keep the side-docked bubble timer in sync with dock state, settings, sleep and blockers. */
function syncDockBubbleTimer(first = false): void {
  if (!dockBubbleAllowed()) {
    clearDockBubbleTimer();
    return;
  }
  if (dockBubbleTimer !== null) return;
  scheduleDockBubble(first);
}

function dockMotionAllowed(): boolean {
  return (
    edgeDocked !== null &&
    dockMotionEnabled &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function stopDockTap(): void {
  if (dockTapAnim === null) return;
  try {
    dockTapAnim.cancel();
  } catch {
    // Already finished or cancelled.
  }
  dockTapAnim = null;
}

function clearDockReaction(): void {
  if (dockReactionTimer !== null) {
    window.clearTimeout(dockReactionTimer);
    dockReactionTimer = null;
  }
  stopDockTap();
  edgePeekEl.querySelector('.peek-pig')?.classList.remove('dock-react-idle');
}

/** Docked idle peek-out reaction (clicks expand to the full pig instead). */
function playDockReaction(durationMs: number): void {
  if (!dockMotionAllowed()) return;
  const pig = edgePeekEl.querySelector<SVGElement>('.peek-pig');
  if (!pig) return;
  clearDockReaction();
  void pig.clientWidth;
  pig.classList.add('dock-react-idle');
  dockReactionTimer = window.setTimeout(() => {
    dockReactionTimer = null;
    pig.classList.remove('dock-react-idle');
  }, durationMs);
}

function clearDockIdleTimer(): void {
  if (dockIdleTimer === null) return;
  window.clearTimeout(dockIdleTimer);
  dockIdleTimer = null;
}

function dockIdleAllowed(): boolean {
  return (
    edgeDocked !== null &&
    dockMotionEnabled &&
    randomIdleEnabledSetting &&
    !windowHidden &&
    !document.hidden &&
    !sleeping &&
    !panelOpen &&
    !idleBlockers.lockScreenActive &&
    !dragStarted &&
    activePointerId === null &&
    dockEntranceSide === null &&
    edgeExpandSide === null
  );
}

function scheduleDockIdle(): void {
  clearDockIdleTimer();
  if (!dockIdleAllowed()) return;
  const minMs = Math.max(1000, randomIdleMinSecSetting * 1000);
  const maxMs = Math.max(minMs, randomIdleMaxSecSetting * 1000);
  const delay = minMs + Math.random() * (maxMs - minMs);
  dockIdleTimer = window.setTimeout(() => {
    dockIdleTimer = null;
    if (!dockIdleAllowed()) return;
    playDockReaction(1600);
    bubbleVoice?.trigger('idle');
    scheduleDockIdle();
  }, delay);
}

function syncDockIdleTimer(): void {
  if (!dockIdleAllowed()) {
    clearDockIdleTimer();
    return;
  }
  if (dockIdleTimer !== null) return;
  scheduleDockIdle();
}

let peekPigBuilt = false;

function ensurePeekPigBuilt(): void {
  if (peekPigBuilt) return;
  const source = document.getElementById('pig');
  if (!source) return;
  peekPigBuilt = true;
  const peek = source.cloneNode(true) as SVGSVGElement;
  peek.removeAttribute('id');
  peek.removeAttribute('aria-label');
  peek.setAttribute('aria-hidden', 'true');
  peek.classList.remove('sprite', 'pig-svg');
  peek.classList.add('peek-pig');
  edgePeekEl.replaceChildren(peek);
  const ghost = peek.cloneNode(true) as SVGSVGElement;
  ghost.classList.remove('peek-pig');
  ghost.classList.add('expand-svg');
  // The upright mic lives outside #pig now; clone it into peek / expand clones too.
  const micSource = document.querySelector<SVGGElement>('#pet .acc-mic-stand .acc-mic');
  if (micSource) {
    peek.appendChild(micSource.cloneNode(true));
    ghost.appendChild(micSource.cloneNode(true));
  }
  expandPigEl.replaceChildren(ghost);
  edgeExpandEl.replaceChildren(expandPigEl);
  accessoryController?.refresh();
  expressionController?.refresh();
}

/** Peek-to-full / full-to-peek shared transition duration so dock and expand stay symmetric. */
const EDGE_EXPAND_MS = 300;
/** Sway box inside the 220px stage (keep in sync with `.sway` in style.css). */
const STAGE_PIG_BOX = { left: 16, top: 12, size: 188 };

function clearPendingExpand(): void {
  pendingExpandClicks = 0;
  pendingExpandMenu = false;
}

/** Stop any peek-to-full ghost overlay; `clearPending` drops deferred click/menu work. */
function stopEdgeExpand(clearPending: boolean): void {
  edgeExpandToken += 1;
  edgeExpandSide = null;
  if (edgeExpandAnim) {
    try {
      edgeExpandAnim.cancel();
    } catch {
      // Already finished or cancelled.
    }
    edgeExpandAnim = null;
  }
  edgeExpandEl.hidden = true;
  document.body.classList.remove('edge-expanding');
  if (clearPending) clearPendingExpand();
  randomIdleScheduler.sync();
  updateTitleBubble();
}

/** Restart the idle breathe so the real pig appears at the ghost's exact landed pose. */
function restartBreathe(): void {
  breatheEl.style.animation = 'none';
  void breatheEl.offsetWidth;
  breatheEl.style.removeProperty('animation');
}

/**
 * Land the expand overlay immediately (or from its finished animation).
 * `flush` runs deferred click bounces / menu; false cancels them (drag, blur, re-dock).
 */
function finishEdgeExpand(flush: boolean): void {
  const wasActive = edgeExpandSide !== null;
  const clicks = flush ? pendingExpandClicks : 0;
  const menu = flush ? pendingExpandMenu : false;
  stopEdgeExpand(true);
  if (!wasActive) return;
  applyStageHitRegion();
  restartBreathe();
  if (!flush) {
    // Cancelled mid-press (Esc/blur/re-dock): the eventual pointerup must not register as a click.
    if (activePointerId !== null && !dragStarted) suppressClick = true;
    return;
  }
  if (clicks > 0) {
    for (let i = 0; i < clicks; i += 1) registerClick();
  } else if (!sleeping && activePointerId === null) {
    runTransient('bounce');
  }
  if (menu) api.showMenu();
  randomIdleScheduler.sync();
}

const EXPAND_PULL = [0, 0.24, 0.58, 1.055, 0.985, 1] as const;
const EXPAND_AT = [0, 0.3, 0.46, 0.62, 0.82, 1] as const;

/**
 * Ghost keyframes: slide from the peek's screen position into the full stage box with a
 * stretch as it is pulled out, squash through the mirror flip when needed, then overshoot
 * and settle. Every frame uses the same transform list so WAAPI interpolates per component.
 */
function buildExpandKeyframes(
  startTx: number,
  startTy: number,
  startSx: number,
  startSy: number,
  startOpacity: number,
  scaleK: number,
  endFlip: number,
): Keyframe[] {
  const startFlip = startSx < 0 ? -1 : 1;
  const flipping = startFlip !== endFlip;
  const frames: Keyframe[] = [];
  for (let i = 0; i < EXPAND_AT.length; i += 1) {
    const q = EXPAND_PULL[i];
    const t = EXPAND_AT[i];
    const base = scaleK + (1 - scaleK) * q;
    let sx: number;
    let sy: number;
    if (i === 0) {
      sx = startSx;
      sy = startSy;
    } else if (i === EXPAND_AT.length - 1) {
      sx = endFlip;
      sy = 1;
    } else if (flipping) {
      // Pull out stretched while still facing the peek way, snap through the turn, then spring.
      const sign = i <= 2 ? startFlip : endFlip;
      const kx = i === 1 ? 1.055 : i === 2 ? 0.18 : i === 3 ? 1.085 : 0.972;
      const ky = i === 1 ? 0.95 : i === 2 ? 1.04 : i === 3 ? 0.925 : 1.028;
      sx = sign * base * kx;
      sy = base * ky;
    } else {
      const kx = i === 1 ? 1.06 : i === 2 ? 0.965 : i === 3 ? 1.055 : 0.975;
      const ky = i === 1 ? 0.95 : i === 2 ? 1.03 : i === 3 ? 0.955 : 1.025;
      sx = endFlip * base * kx;
      sy = base * ky;
    }
    const opacity = i === 0 ? startOpacity : i === 1 ? Math.min(1, startOpacity + 0.7 * (1 - startOpacity)) : 1;
    frames.push({
      offset: t,
      transform: `translate(${(startTx * (1 - q)).toFixed(2)}px, ${(startTy * (1 - q)).toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
      opacity: opacity.toFixed(3),
      ...(i < EXPAND_AT.length - 1
        ? {
            easing:
              i === 0
                ? 'cubic-bezier(0.28, 0.62, 0.36, 1)'
                : i === 1
                  ? 'cubic-bezier(0.4, 0, 0.6, 1)'
                  : i === 2
                    ? 'cubic-bezier(0.18, 0.72, 0.32, 1)'
                    : i === 3
                      ? 'cubic-bezier(0.36, 0, 0.42, 1)'
                      : 'cubic-bezier(0.25, 0.4, 0.4, 1)',
          }
        : {}),
    });
  }
  return frames;
}

/** Mirror a cubic-bezier easing for a time-reversed animation segment. */
function reverseEasing(easing: string | undefined): string | undefined {
  if (!easing) return undefined;
  const match = easing.match(
    /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/,
  );
  if (!match) return easing;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  const fmt = (value: number): string => Number(value.toFixed(4)).toString();
  return `cubic-bezier(${fmt(1 - x2)}, ${fmt(1 - y2)}, ${fmt(1 - x1)}, ${fmt(1 - y1)})`;
}

/**
 * Dock-in ghost track: the exact time-reverse of buildExpandKeyframes (full stage → peek pose).
 * The old full-window offset `from` fades out over the move so the pig starts where it was
 * released even though the window snapped flush to the screen edge before the animation.
 */
function buildDockKeyframes(
  peekTx: number,
  peekTy: number,
  peekFlip: number,
  scaleK: number,
  endFlip: number,
  fromX: number,
  fromY: number,
): Keyframe[] {
  const forward = buildExpandKeyframes(peekTx, peekTy, peekFlip * scaleK, scaleK, 1, scaleK, endFlip);
  const frames: Keyframe[] = [];
  const count = forward.length;
  for (let j = 0; j < count; j += 1) {
    const src = forward[count - 1 - j];
    const srcOffset = typeof src.offset === 'number' ? src.offset : 1 - j / (count - 1);
    const offset = 1 - srcOffset;
    const transform = String(src.transform ?? '');
    const match = transform.match(
      /^translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\((-?[\d.]+),\s*(-?[\d.]+)\)$/,
    );
    let nextTransform = transform;
    if (match) {
      const tx = Number(match[1]) + fromX * (1 - offset);
      const ty = Number(match[2]) + fromY * (1 - offset);
      nextTransform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${match[3]}, ${match[4]})`;
    }
    const easing =
      j < count - 1
        ? reverseEasing(String(forward[count - 2 - j].easing ?? '') || undefined)
        : undefined;
    frames.push({
      offset,
      transform: nextTransform,
      opacity: src.opacity,
      ...(easing ? { easing } : {}),
    });
  }
  return frames;
}

/** Hide/cancel the dock-in ghost (never touches IPC; callers decide whether to notify main). */
function clearDockVisuals(): void {
  dockEntranceToken += 1;
  if (dockEntranceAnim) {
    try {
      dockEntranceAnim.cancel();
    } catch {
      // Already finished or cancelled.
    }
    dockEntranceAnim = null;
  }
  dockEntranceSide = null;
  edgeExpandEl.hidden = true;
  document.body.classList.remove('edge-docking');
}

function cancelDockEntrance(notifyMain = true): void {
  if (dockEntranceSide === null && dockEntranceAnim === null) return;
  const hadSide = dockEntranceSide !== null;
  clearDockVisuals();
  if (hadSide && notifyMain) api.cancelDock();
  if (!edgeDocked && edgeExpandSide === null) applyStageHitRegion();
  randomIdleScheduler.sync();
}

/**
 * Symmetric dock-in: the full-size ghost whips toward the screen edge with the same pull,
 * flip-through, overshoot and landing poses as the peek→full expand, reversed. When it lands
 * the renderer asks main to swap to the exact peek window; pointerdown/right-click/Esc/blur
 * cancels the ghost and restores the full pet immediately.
 */
function playDockEntrance(side: EdgeDockSide): void {
  ensurePeekPigBuilt();
  if (edgeExpandSide !== null) finishEdgeExpand(false);
  clearDockVisuals();
  petEl.classList.remove('dragging');
  const layout = edgePeekLayout(petScalePercent, peekScalePercent, side);
  const boxSize = STAGE_PIG_BOX.size * stageScale;
  const boxX = STAGE_PIG_BOX.left * stageScale;
  const boxY = STAGE_PIG_BOX.top * stageScale;
  const peekCenterX = layout.boxX + layout.left + layout.pigSize / 2;
  const peekCenterY = layout.boxY + layout.top + layout.pigSize / 2;
  const peekTx = peekCenterX - (boxX + boxSize / 2);
  const peekTy = peekCenterY - (boxY + boxSize / 2);
  const scaleK = layout.pigSize / boxSize;
  const peekFlip = side === 'left' ? -1 : 1;
  const endFlip = mirrored ? -1 : 1;

  edgePeekEl.hidden = true;
  expandPigEl.style.left = `${boxX}px`;
  expandPigEl.style.top = `${boxY}px`;
  expandPigEl.style.width = `${boxSize}px`;
  expandPigEl.style.height = `${boxSize}px`;
  edgeExpandEl.hidden = false;
  document.body.classList.add('edge-docking');
  dockEntranceSide = side;
  applyWholeWindowHitRegion();
  updateTitleBubble();
  const token = dockEntranceToken;
  const animation = expandPigEl.animate(
    buildDockKeyframes(peekTx, peekTy, peekFlip, scaleK, endFlip, 0, 0),
    { duration: EDGE_EXPAND_MS, easing: 'linear', fill: 'forwards' },
  );
  animation.id = 'peek-enter';
  dockEntranceAnim = animation;
  animation.finished.then(
    () => {
      if (token !== dockEntranceToken || dockEntranceSide !== side) return;
      // Atomically swap ghost -> static peek in the same paint frame (the window stays
      // full-size, so no OS bounds jump occurs), then notify main to commit state.
      applyEdgeDocked(side);
      api.finishDock(side);
    },
    () => {
      // Cancelled by pointerdown / right-click / Esc / blur / a newer transition.
    },
  );
  randomIdleScheduler.sync();
}

/** Smoothly pull the peek pig out of the screen edge into the full 220px stage. */
function playEdgeExpand(side: EdgeDockSide, from: { x: number; y: number }): void {
  ensurePeekPigBuilt();
  const layout = edgePeekLayout(petScalePercent, peekScalePercent, side);
  const peekPig = edgePeekEl.querySelector<SVGElement>('.peek-pig');
  let matrix = new DOMMatrixReadOnly();
  let opacity = 1;
  let bobX = 0;
  let bobY = 0;
  if (peekPig) {
    const cs = getComputedStyle(peekPig);
    if (cs.transform && cs.transform !== 'none') matrix = new DOMMatrixReadOnly(cs.transform);
    const readOpacity = Number.parseFloat(cs.opacity);
    if (Number.isFinite(readOpacity)) opacity = readOpacity;
    if (cs.translate && cs.translate !== 'none') {
      const parts = cs.translate.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
      if (parts && parts.length >= 2) {
        bobX = Number.parseFloat(parts[0]);
        bobY = Number.parseFloat(parts[1]);
      }
    }
  }
  const boxSize = STAGE_PIG_BOX.size * stageScale;
  const boxX = STAGE_PIG_BOX.left * stageScale;
  const boxY = STAGE_PIG_BOX.top * stageScale;
  const peekCenterX = from.x + layout.left + layout.pigSize / 2;
  const peekCenterY = from.y + layout.top + layout.pigSize / 2;
  const startTx = peekCenterX - (boxX + boxSize / 2) + matrix.e + bobX;
  const startTy = peekCenterY - (boxY + boxSize / 2) + matrix.f + bobY;
  const scaleK = layout.pigSize / boxSize;
  const startSx = matrix.a * scaleK;
  const startSy = matrix.d * scaleK;
  const endFlip = mirrored ? -1 : 1;

  clearDockVisuals();
  stopEdgeExpand(false);
  edgePeekEl.hidden = true;
  expandPigEl.style.left = `${boxX}px`;
  expandPigEl.style.top = `${boxY}px`;
  expandPigEl.style.width = `${boxSize}px`;
  expandPigEl.style.height = `${boxSize}px`;
  edgeExpandEl.hidden = false;
  document.body.classList.add('edge-expanding');
  edgeExpandSide = side;
  applyWholeWindowHitRegion();
  const token = edgeExpandToken;
  const animation = expandPigEl.animate(
    buildExpandKeyframes(startTx, startTy, startSx, startSy, opacity, scaleK, endFlip),
    { duration: EDGE_EXPAND_MS, easing: 'linear', fill: 'forwards' },
  );
  animation.id = 'edge-expand';
  edgeExpandAnim = animation;
  animation.finished.then(
    () => {
      if (token !== edgeExpandToken || edgeExpandSide === null) return;
      // finishEdgeExpand cancels the held (fill: forwards) animation so no WAAPI is left behind.
      finishEdgeExpand(true);
    },
    () => {
      // Cancelled by drag, blur, re-dock or an immediate landing; cleanup already ran.
    },
  );
  randomIdleScheduler.sync();
}

interface ApplyEdgeDockOptions {
  expandFrom?: { x: number; y: number };
  skipExpandMotion?: boolean;
}

function applyEdgeDocked(side: EdgeDockSide | null, options: ApplyEdgeDockOptions = {}): void {
  const { expandFrom, skipExpandMotion = false } = options;
  const previous = edgeDocked;
  if (side !== null && previous === side && dockEntranceSide === null && edgeExpandSide === null) {
    // Already landed on this static peek (e.g. main echoing edge-docked after atomic swap).
    applyPeekStyle(side);
    return;
  }
  if (side !== null) {
    ensurePeekPigBuilt();
    // Docking straight over an in-flight expand lands it cleanly and drops deferred work.
    if (edgeExpandSide !== null) finishEdgeExpand(false);
  }
  const expandsMotion = side === null && previous !== null && expandFrom !== undefined && !skipExpandMotion;
  if (expandsMotion) {
    // Capture the peek's live pose (mirror flip, bob, entrance) before the docked
    // body class / data-side selector is cleared below.
    playEdgeExpand(previous, expandFrom);
  }
  edgeDocked = side;
  const docked = side !== null;
  document.body.classList.toggle('edge-docked', docked);
  if (docked) bubbleVoice?.setDockActive(true);
  else {
    clearDockBubbleTimer();
    clearDockIdleTimer();
    clearDockReaction();
    bubbleVoice?.setDockActive(false);
  }
  syncDockPresentation();
  updateTitleBubble();
  if (side) edgePeekEl.dataset.side = side;
  else delete edgePeekEl.dataset.side;
  if (docked) {
    // Drop any dock-in ghost (its end pose matches the static peek) or in-flight expand ghost.
    clearDockVisuals();
    clearDockReaction();
    edgePeekEl.hidden = false;
    cancelActionSequence();
    clearTransient();
    if (idleTimer !== null) {
      window.clearTimeout(idleTimer);
      idleTimer = null;
    }
    clearBlinkTimers();
    applyPeekStyle(side);
    randomIdleScheduler.sync();
    syncDockBubbleTimer(true);
    syncDockIdleTimer();
    updateTitleBubble();
    return;
  }
  const wasPending = dockedExpansionPending;
  if (wasPending) {
    dockedExpansionPending = false;
    if (activePointerId !== null) {
      try {
        // Hand capture over while the peek surface is still attached; the full pet stays laid out.
        petEl.setPointerCapture(activePointerId);
      } catch {
        // Pointer ended while the window was expanding.
      }
    }
  }
  if (expandsMotion) {
    // Ghost overlay is already running from playEdgeExpand above.
  } else if (edgeExpandSide !== null) {
    // Already animating a prior expand; keep it running.
  } else {
    if (previous !== null) clearDockVisuals();
    edgePeekEl.hidden = true;
    document.body.classList.remove('edge-expanding');
    applyStageHitRegion();
  }
  if (!expandsMotion && edgeExpandSide === null) {
    if (skipExpandMotion) {
      clearPendingExpand();
    } else {
      const clicks = pendingExpandClicks;
      const menu = pendingExpandMenu;
      clearPendingExpand();
      if (clicks > 0) {
        for (let i = 0; i < clicks; i += 1) registerClick();
      } else if (previous !== null && !wasPending && !sleeping) {
        runTransient('bounce');
      }
      if (menu) api.showMenu();
    }
  }
  scheduleBlink();
  scheduleIdleWalk();
  updateTitleBubble();
}

/* ---------- Random blink ---------- */

function clearBlinkTimers(): void {
  if (blinkTimer !== null) {
    window.clearTimeout(blinkTimer);
    blinkTimer = null;
  }
  if (blinkEndTimer !== null) {
    window.clearTimeout(blinkEndTimer);
    blinkEndTimer = null;
  }
  petEl.classList.remove('blinking');
}

function scheduleBlink(): void {
  if (blinkTimer !== null) {
    window.clearTimeout(blinkTimer);
    blinkTimer = null;
  }
  if (windowHidden || edgeDocked !== null) return;
  blinkTimer = window.setTimeout(() => {
    blinkTimer = null;
    if (windowHidden || edgeDocked !== null) return;
    if (
      !sleeping &&
      transient === null &&
      !walking &&
      !charging &&
      !feeding &&
      !expressionController?.suppressesBlink()
    ) {
      petEl.classList.add('blinking');
      if (blinkEndTimer !== null) window.clearTimeout(blinkEndTimer);
      blinkEndTimer = window.setTimeout(() => {
        blinkEndTimer = null;
        petEl.classList.remove('blinking');
      }, BLINK_MS);
      if (isFullyIdleForRandomAction() && !panelOpen) {
        petEvents.emit('idleTick', {});
      }
    }
    scheduleBlink();
  }, 2400 + Math.random() * 3600);
}

/* ---------- Idle walk ---------- */

function scheduleIdleWalk(delay?: number): void {
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  if (!autoWalk || edgeDocked || windowHidden) {
    idleTimer = null;
    randomIdleScheduler.sync();
    return;
  }
  idleTimer = window.setTimeout(() => {
    idleTimer = null;
    void attemptIdleWalk();
  }, delay ?? IDLE_WALK_MIN_MS + Math.random() * IDLE_WALK_JITTER_MS);
  randomIdleScheduler.sync();
}

function applyAutoWalk(next: boolean): void {
  if (autoWalk === next) return;
  autoWalk = next;
  if (!autoWalk) {
    if (idleTimer !== null) {
      window.clearTimeout(idleTimer);
      idleTimer = null;
    }
    interruptWalk();
  } else {
    scheduleIdleWalk();
  }
  randomIdleScheduler.sync();
}

async function attemptIdleWalk(): Promise<void> {
  const canWalk =
    autoWalk &&
    !sleeping &&
    !dancing &&
    transient === null &&
    !dragStarted &&
    activePointerId === null &&
    !walking &&
    !charging &&
    !feeding &&
    !dragFeed?.isHovering() &&
    musicSunTrackId === null &&
    edgeDocked === null &&
    sequenceAbort === null &&
    performance.now() >= autoCooldownUntil;
  if (!canWalk) {
    scheduleIdleWalk();
    return;
  }
  idleWalkPending = true;
  randomIdleScheduler.sync();
  let result: WalkResult;
  try {
    result = await api.requestWalk();
  } catch {
    result = { walked: false };
  }
  idleWalkPending = false;
  if (result.walked && result.direction) {
    // A hold/drag/sleep/feed may have started while requestWalk was in flight; never walk into it.
    if (charging || feeding || sleeping || dragStarted || activePointerId !== null || dragFeed?.isHovering()) {
      api.cancelWalk();
      scheduleIdleWalk();
      return;
    }
    walking = true;
    rhythm?.suspend();
    musicHooves?.suspend();
    petEl.classList.add('walking', result.direction === 'left' ? 'walk-left' : 'walk-right');
    randomIdleScheduler.sync();
    return; // main sends walk-end when the walk finishes
  }
  scheduleIdleWalk();
}

function stopWalking(): void {
  if (!walking) return;
  walking = false;
  petEl.classList.remove('walking', 'walk-left', 'walk-right');
  randomIdleScheduler.sync();
}

function interruptWalk(): void {
  if (!walking) return;
  stopWalking();
  api.cancelWalk();
}

/* ---------- 蹦迪 ---------- */

function playProgressionCue(cue: 'level' | 'tier'): void {
  const percent = bubbleVoice?.effectGainPercent() ?? 0;
  if (percent <= 0) return;
  if (cue === 'tier') playTierUpFanfare(percent);
  else playLevelUpFanfare(percent);
}

/** Route a level/tier cue around hidden-unlock priority so two fanfares never stack. */
function queueProgressionCue(cue: 'level' | 'tier'): void {
  if (hiddenUnlockInFlight) {
    pendingProgressionCue = cue === 'tier' ? 'tier' : (pendingProgressionCue ?? cue);
    return;
  }
  if (performance.now() < hiddenUnlockSuppressUntil) return;
  playProgressionCue(cue);
}

function settleHiddenUnlock(newlyUnlocked: boolean): void {
  hiddenUnlockInFlight = false;
  const pending = pendingProgressionCue;
  pendingProgressionCue = null;
  if (newlyUnlocked) {
    hiddenUnlockSuppressUntil = performance.now() + 1600;
    const percent = bubbleVoice?.effectGainPercent() ?? 0;
    if (percent > 0) playHiddenUnlockSting(percent);
    bubbleVoice?.showSpecialLine('好像解锁了什么…', 2600, 'milestone');
  } else if (pending) {
    playProgressionCue(pending);
  }
}

function checkHiddenUnlock(): void {
  if (levelModifierUnlocked) return;
  if (dancing && expressionController?.active === 'cry') {
    levelModifierUnlocked = true;
    hiddenUnlockInFlight = true;
    void api
      .unlockLevelModifier()
      .then((newlyUnlocked) => settleHiddenUnlock(newlyUnlocked))
      .catch(() => settleHiddenUnlock(false));
  }
}

function applyDancing(next: boolean): void {
  if (next && edgeExpandSide !== null) finishEdgeExpand(false);
  dancing = next;
  if (next) {
    rhythm?.suspend();
    musicHooves?.suspend();
  }
  petEl.classList.toggle('dancing', next);
  if (next) pulseMusicCloud(1.1);
  api.setDancing(next);
  if (next) {
    checkHiddenUnlock();
    if (danceStopTimer !== null) window.clearTimeout(danceStopTimer);
    danceStopTimer = window.setTimeout(() => {
      danceStopTimer = null;
      if (dancing && !musicDropDancing) applyDancing(false);
    }, DANCE_DURATION_MS * roundsFor('dance'));
  } else {
    musicDropDancing = false;
    if (danceStopTimer !== null) {
      window.clearTimeout(danceStopTimer);
      danceStopTimer = null;
    }
    settleDancing();
  }
  randomIdleScheduler.sync();
  updateTitleBubble();
}

function toggleDance(): void {
  if (dancing) {
    applyDancing(false);
  } else {
    interruptWalk();
    clearTransient();
    applyDancing(true);
  }
  scheduleIdleWalk();
}

/* ---------- Transient actions: bounce / shake / tremble / roll / spin / GIF clips ---------- */

// Idle pig faces down-left (snout below body centre); the mirrored pig faces down-right.
// Keep this vector in sync with the arrow overlay used for the facing-direction jitter.
const FACE_X = 0.82;
const FACE_Y = 0.57;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cancelAnimations(list: Animation[]): void {
  for (const animation of list) {
    try {
      animation.cancel();
    } catch {
      // Animation already finished or cancelled.
    }
  }
  list.length = 0;
}

// Cancelling a WAAPI animation rejects `finished`; swallow it so cancellation is not an unhandled rejection.
function trackAnimation(list: Animation[], animation: Animation): Animation {
  animation.finished.catch(() => {});
  list.push(animation);
  return animation;
}

/* ---------- Ground shadow tracks ----------
   Every shadow keyframe keeps the ellipse on its ground anchor and only expresses the
   body's footprint: scaleX/scaleY widen on landing/squash and narrow on lift/stretch,
   opacity follows the same airborne fade. No rotation, no mirroring, no drift. */

interface ShadowPose {
  at: number;
  x?: number;
  scaleX?: number;
  scaleY?: number;
  opacity?: number;
}

function shadowFrames(poses: readonly ShadowPose[]): Keyframe[] {
  return poses.map((pose) => ({
    offset: pose.at,
    transform: `translate(${(pose.x ?? 0).toFixed(2)}px, 0px) scale(${(pose.scaleX ?? 1).toFixed(3)}, ${(pose.scaleY ?? 1).toFixed(3)})`,
    opacity: (pose.opacity ?? 1).toFixed(3),
  }));
}

function animateShadow(
  list: Animation[],
  id: string,
  frames: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation {
  const animation = shadowEl.animate(frames, options);
  animation.id = id;
  return trackAnimation(list, animation);
}

function stopPulseShadow(): void {
  cancelAnimations(pulseShadowAnimations);
}

function stopOverlayShadow(): void {
  cancelAnimations(overlayShadowAnimations);
}

function stopTap(): void {
  cancelAnimations(tapAnimations);
}

/* ---------- 点击: one quick forward lunge/bump along the facing axis, then spring back ---------- */

const TAP_POSES = [
  [0, 0, 0, 0, 1, 1, 'cubic-bezier(0.3, 0, 0.5, 1)'],
  [0.15, -2.2, 2, -1.5, 1.025, 0.972, 'cubic-bezier(0.15, 0.85, 0.3, 1)'],
  [0.35, 10.5, 2.6, 3.2, 1.02, 0.958, 'ease-in'],
  [0.46, 9.8, 3.2, 2.8, 1.032, 0.94, 'cubic-bezier(0.25, 0.6, 0.4, 1)'],
  [0.62, -2.8, -0.8, -1.7, 0.982, 1.015, 'ease-in-out'],
  [0.78, 1.2, 0.5, 0.6, 1.008, 0.995, 'ease-in-out'],
  [0.89, -0.4, 0, -0.2, 0.998, 1.001, 'ease-out'],
  [1, 0, 0, 0, 1, 1, 'linear'],
] as const;

/** Shared tap/lunge keyframes: full mode animates #sway; docked mode animates the peek clone itself. */
function buildTapFrames(dir: number, flip: number | null): Keyframe[] {
  const suffix = flip === null ? '' : ` scaleX(${flip})`;
  return TAP_POSES.map(([offset, forward, sink, lean, scaleX, scaleY, easing]) => ({
    offset,
    easing,
    transform: `translate(${(dir * forward).toFixed(2)}px, ${sink.toFixed(2)}px) rotate(${(dir * lean).toFixed(2)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})${suffix}`,
  }));
}

function startTap(rounds: number): void {
  stopTap();
  const dir = mirrored ? 1 : -1;
  // Forward is +x when mirrored, -x by default; positive lean tips the body toward facing.
  // Peak snout advance stays inside the 220px window (pig bbox x 23.5..198.1 at rest;
  // translate 10.5px + lean + stretch leaves ~7 CSS px of margin before the window edge).
  const frames = buildTapFrames(dir, null);
  trackAnimation(
    tapAnimations,
    swayEl.animate(frames, { duration: TAP_MS, iterations: rounds, easing: 'linear', fill: 'none' }),
  );

  // Footprint narrows/lifts on the lunge and rebound, widens back on the planted bump.
  animateShadow(
    tapAnimations,
    'shadow-tap',
    shadowFrames([
      { at: 0 },
      { at: 0.15, scaleX: 1.03, opacity: 0.98 },
      { at: 0.35, scaleX: 0.92, scaleY: 0.97, opacity: 0.83 },
      { at: 0.46, scaleX: 1.038, opacity: 0.99 },
      { at: 0.62, scaleX: 0.95, scaleY: 0.98, opacity: 0.89 },
      { at: 0.78, scaleX: 1.012, opacity: 0.99 },
      { at: 0.89, scaleX: 0.996 },
      { at: 1 },
    ]),
    { duration: TAP_MS, iterations: rounds, easing: 'linear', fill: 'none' },
  );
}

function stopShake(): void {
  cancelAnimations(shakeAnimations);
  cancelAnimations(chargeAnimations);
}

function startShake(kind: 'shake' | 'tremble', rounds: number): void {
  stopShake();
  const direction = mirrored ? 1 : -1;
  const base = ACTION_MS[kind];
  const frames: Keyframe[] = [];
  const shadow: Keyframe[] = [];

  if (kind === 'shake') {
    // Rapid back-and-forth along the facing axis, with a tiny lateral shiver.
    const steps = 20;
    const fx = FACE_X * direction;
    const fy = FACE_Y;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const envelope = Math.sin(Math.PI * t);
      const wave = Math.sin(t * Math.PI * 2 * 6) * envelope;
      const lateral = Math.sin(t * Math.PI * 2 * 9 + 0.7) * envelope;
      const x = wave * fx * 5.4 + lateral * -fy * 1.1;
      const y = wave * fy * 5.4 + lateral * fx * 1.1;
      const rotate = wave * 1.7 * direction;
      frames.push({
        offset: t,
        transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rotate.toFixed(2)}deg)`,
      });
      // The shiver spreads the footprint slightly and lightens it at the peak.
      shadow.push({
        offset: t,
        transform: `scale(${(1 + 0.055 * envelope).toFixed(3)}, ${(1 - 0.02 * envelope).toFixed(3)})`,
        opacity: (1 - 0.18 * envelope).toFixed(3),
      });
    }
  } else {
    // Charging tremble: irregular 2D jitter whose envelope climbs toward the peak,
    // braces slightly opposite the facing direction, then snaps back to rest.
    const steps = 32;
    const random = seededRandom(0x51f15e ^ (rounds * 2654435761));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const envelope =
        i === 0 || i === steps
          ? 0
          : t < 0.8
            ? Math.pow(t / 0.8, 1.35)
            : (1 - t) / 0.2;
      const jitterX = (random() * 2 - 1) * 6 * envelope;
      const jitterY = (random() * 2 - 1) * 4.6 * envelope;
      const brace = -envelope * 2.4 * direction;
      const rotate = (random() * 2 - 1) * 3.4 * envelope * direction;
      const scaleX = 1 - 0.015 * envelope;
      const scaleY = 1 + 0.012 * envelope;
      frames.push({
        offset: t,
        transform: `translate(${(jitterX + brace).toFixed(2)}px, ${(jitterY + envelope * 0.8).toFixed(2)}px) rotate(${rotate.toFixed(2)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
      });
      // Stretched bracing narrows and lightens the ground footprint with the same envelope.
      shadow.push({
        offset: t,
        transform: `scale(${(1 - 0.1 * envelope).toFixed(3)}, 1)`,
        opacity: (1 - 0.24 * envelope).toFixed(3),
      });
    }
  }

  trackAnimation(
    shakeAnimations,
    swayEl.animate(frames, { duration: base, iterations: rounds, easing: 'linear', fill: 'none' }),
  );
  animateShadow(
    shakeAnimations,
    `shadow-${kind}`,
    shadow,
    { duration: base, iterations: rounds, easing: 'linear', fill: 'none' },
  );
}

/* ---------- Q-bounce / spin shadow sync ---------- */

function startBounceShadow(): void {
  stopPulseShadow();
  animateShadow(
    pulseShadowAnimations,
    'shadow-bounce',
    shadowFrames([
      { at: 0 },
      { at: 0.16, scaleX: 1.13, opacity: 1 },
      { at: 0.38, scaleX: 0.74, opacity: 0.58 },
      { at: 0.56, scaleX: 1.05, opacity: 0.95 },
      { at: 0.74, scaleX: 0.94, opacity: 0.88 },
      { at: 1 },
    ]),
    { duration: 620, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'none' },
  );
}

function startSpinShadow(rounds: number): void {
  stopPulseShadow();
  // Pure spin stays grounded: only the footprint follows the 0.9 clearance scale.
  animateShadow(
    pulseShadowAnimations,
    'shadow-spin',
    shadowFrames([
      { at: 0 },
      { at: 0.1, scaleX: 0.93, opacity: 0.9 },
      { at: 0.9, scaleX: 0.93, opacity: 0.9 },
      { at: 1 },
    ]),
    { duration: SPIN_CYCLE_MS, iterations: rounds, easing: 'linear', fill: 'none' },
  );
}

/* ---------- 蹦跳: procedural anticipation -> stretch leap -> landing squash -> rebound ---------- */

function startHop(rounds: number): { sway: Animation; shadow: Animation } {
  petEl.classList.add('hopping');
  const dir = mirrored ? 1 : -1;
  const frames: Keyframe[] = [
    {
      offset: 0,
      transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)',
      easing: 'cubic-bezier(0.32, 0, 0.67, 0.5)',
    },
    {
      offset: 0.14,
      transform: `translate(${(dir * 1.5).toFixed(2)}px, 5px) rotate(${(-dir * 2).toFixed(2)}deg) scale(1.11, 0.84)`,
      easing: 'cubic-bezier(0.18, 0.72, 0.32, 1)',
    },
    {
      offset: 0.24,
      transform: `translate(${(dir * 3).toFixed(2)}px, -9px) rotate(${(dir * 2).toFixed(2)}deg) scale(0.91, 1.13)`,
      easing: 'cubic-bezier(0.22, 0.68, 0.36, 1)',
    },
    {
      offset: 0.45,
      transform: `translate(${(dir * 8).toFixed(2)}px, -20px) rotate(${(dir * 3).toFixed(2)}deg) scale(0.95, 1.07)`,
      easing: 'cubic-bezier(0.5, 0, 0.78, 0.48)',
    },
    {
      offset: 0.62,
      transform: `translate(${(dir * 5.5).toFixed(2)}px, -7px) rotate(${(dir * 1.5).toFixed(2)}deg) scale(0.95, 1.08)`,
      easing: 'cubic-bezier(0.45, 0.05, 0.75, 0.65)',
    },
    {
      offset: 0.76,
      transform: `translate(0px, 6px) rotate(${(-dir * 1).toFixed(2)}deg) scale(1.14, 0.83)`,
      easing: 'cubic-bezier(0.2, 0.75, 0.35, 1)',
    },
    {
      offset: 0.86,
      transform: 'translate(0px, -6px) rotate(0deg) scale(0.97, 1.05)',
      easing: 'ease-in-out',
    },
    {
      offset: 0.94,
      transform: 'translate(0px, 1.5px) rotate(0deg) scale(1.025, 0.97)',
      easing: 'ease-out',
    },
    { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
  ];
  const hopFrames = petEl.classList.contains('acc-on-halo')
    ? dampFramesForHalo(frames, petEl.classList.contains('headphones-on'))
    : frames;
  const hopAnim = trackAnimation(
    hopAnimations,
    swayEl.animate(hopFrames, {
      duration: HOP_CYCLE_MS,
      iterations: rounds,
      easing: 'linear',
      fill: 'none',
    }),
  );
  hopAnim.id = 'sway-hop';
  // Seamlessly absorb any mid-air rhythm offset via a short compositor-only additive decay.
  const carryTransform = rhythm?.consumeSuspendTransform();
  if (carryTransform) {
    const blend = trackAnimation(
      hopAnimations,
      swayEl.animate(
        [
          { transform: carryTransform, easing: 'cubic-bezier(0.22, 0.78, 0.36, 1)' },
          { transform: 'translate(0px, 0px) scale(1, 1)' },
        ],
        { duration: 95, composite: 'add', fill: 'none' },
      ),
    );
    blend.id = 'hop-handoff';
  }
  const shadowFrames: Keyframe[] = [
    { offset: 0, transform: 'scale(1, 1)', opacity: 1, easing: 'cubic-bezier(0.32, 0, 0.67, 0.5)' },
    { offset: 0.14, transform: 'scale(1.04, 1)', opacity: 1, easing: 'cubic-bezier(0.18, 0.72, 0.32, 1)' },
    { offset: 0.24, transform: 'scale(0.9, 1)', opacity: 0.86, easing: 'cubic-bezier(0.22, 0.68, 0.36, 1)' },
    { offset: 0.45, transform: 'scale(0.68, 0.95)', opacity: 0.52, easing: 'cubic-bezier(0.5, 0, 0.78, 0.48)' },
    { offset: 0.62, transform: 'scale(0.82, 0.98)', opacity: 0.74, easing: 'cubic-bezier(0.45, 0.05, 0.75, 0.65)' },
    { offset: 0.76, transform: 'scale(1.08, 1)', opacity: 1, easing: 'cubic-bezier(0.2, 0.75, 0.35, 1)' },
    { offset: 0.86, transform: 'scale(0.96, 1)', opacity: 0.9, easing: 'ease-in-out' },
    { offset: 0.94, transform: 'scale(1.02, 1)', opacity: 1, easing: 'ease-out' },
    { offset: 1, transform: 'scale(1, 1)', opacity: 1 },
  ];
  const shadowAnim = trackAnimation(
    hopAnimations,
    shadowEl.animate(shadowFrames, {
      duration: HOP_CYCLE_MS,
      iterations: rounds,
      easing: 'linear',
      fill: 'none',
    }),
  );
  shadowAnim.id = 'shadow-hop';
  return { sway: hopAnim, shadow: shadowAnim };
}

function stopHop(): void {
  petEl.classList.remove('hopping');
  activeHop = null;
  cancelAnimations(hopAnimations);
}

/* ---------- Desktop GIF / transparent-WebP actions: shadow synced to each clip's own beat ---------- */

const OVERLAY_SHADOW_POSES: Partial<Record<OverlayAction, readonly ShadowPose[]>> = {
  // 拱一下 (left angry pig GIF): quick lunge at ~f2-f3 (40-60ms of 300ms), planted bump, settle.
  ram: [
    { at: 0 },
    { at: 0.07, scaleX: 0.92, opacity: 0.88 },
    { at: 0.14, scaleX: 0.84, scaleY: 0.95, opacity: 0.72 },
    { at: 0.2, scaleX: 1.07, opacity: 1 },
    { at: 0.32, scaleX: 0.97, opacity: 0.92 },
    { at: 0.5, scaleX: 1.025, opacity: 0.99 },
    { at: 0.72, scaleX: 0.99, opacity: 0.99 },
    { at: 1 },
  ],
  // 顶飞: two grounded pigs + rope; light impact bounce on the headbutt, settle with the rammer.
  toss: [
    { at: 0 },
    { at: 0.44, scaleX: 1.01, opacity: 0.98 },
    { at: 0.47, scaleX: 1.06, opacity: 1 },
    { at: 0.53, scaleX: 0.97, opacity: 0.92 },
    { at: 0.62, scaleX: 1.025, opacity: 0.98 },
    { at: 0.8, scaleX: 0.995, opacity: 0.98 },
    { at: 1 },
  ],
  // 吊着: airborne swing loop; soft ground shadow sways with the pendulum.
  hang: [
    { at: 0, scaleX: 0.95, opacity: 0.82 },
    { at: 0.25, scaleX: 0.98, opacity: 0.86 },
    { at: 0.5, scaleX: 1.03, opacity: 0.9 },
    { at: 0.75, scaleX: 0.97, opacity: 0.85 },
    { at: 1, scaleX: 0.95, opacity: 0.82 },
  ],
  // 溜达: slow walk loop; gentle footfall pulses at ~0.1 / 0.38 / 0.66 / 0.9.
  stroll: [
    { at: 0, scaleX: 0.98, opacity: 0.92 },
    { at: 0.1, scaleX: 0.93, opacity: 0.84 },
    { at: 0.24, scaleX: 1.03, opacity: 0.99 },
    { at: 0.38, scaleX: 0.93, opacity: 0.84 },
    { at: 0.52, scaleX: 1.03, opacity: 0.99 },
    { at: 0.66, scaleX: 0.93, opacity: 0.84 },
    { at: 0.8, scaleX: 1.03, opacity: 0.99 },
    { at: 0.9, scaleX: 0.94, opacity: 0.86 },
    { at: 1, scaleX: 0.98, opacity: 0.92 },
  ],
  // 翻身: two airborne flips (first ~0.15-0.20, second ~0.75-0.82) with rolling width changes between.
  roll: [
    { at: 0 },
    { at: 0.055, scaleX: 1.035 },
    { at: 0.125, scaleX: 0.93, opacity: 0.9 },
    { at: 0.17, scaleX: 0.72, opacity: 0.55 },
    { at: 0.235, scaleX: 1.06, opacity: 0.97 },
    { at: 0.32, scaleX: 1.02, opacity: 0.985 },
    { at: 0.4, scaleX: 0.985, opacity: 0.965 },
    { at: 0.5, scaleX: 1.03, opacity: 0.985 },
    { at: 0.58, scaleX: 0.99, opacity: 0.97 },
    { at: 0.66, scaleX: 1.025, opacity: 0.985 },
    { at: 0.705, scaleX: 1.06, opacity: 1 },
    { at: 0.765, scaleX: 0.72, opacity: 0.55 },
    { at: 0.82, scaleX: 1.05, opacity: 0.97 },
    { at: 0.88, scaleX: 0.96, opacity: 0.94 },
    { at: 0.94, scaleX: 1.015, opacity: 1 },
    { at: 1 },
  ],
  // 复活: gray pig lying wide -> sit-up hop into the air -> pink pig standing.
  revive: [
    { at: 0, scaleX: 1.05, opacity: 0.85 },
    { at: 0.36, scaleX: 1.05, opacity: 0.85 },
    { at: 0.43, scaleX: 0.78, opacity: 0.58 },
    { at: 0.52, scaleX: 0.76, opacity: 0.55 },
    { at: 0.62, scaleX: 1.04, opacity: 0.98 },
    { at: 0.72, scaleX: 0.97, opacity: 0.92 },
    { at: 0.82, scaleX: 1.01, opacity: 0.98 },
    { at: 1 },
  ],
  // 倒地: standing -> tip and fall airborne -> land wide/gray (continues into 阵亡's pose).
  fall: [
    { at: 0 },
    { at: 0.23, scaleX: 1.03, opacity: 0.98 },
    { at: 0.47, scaleX: 0.92, opacity: 0.86 },
    { at: 0.63, scaleX: 0.72, opacity: 0.55 },
    { at: 0.74, scaleX: 0.78, opacity: 0.62 },
    { at: 0.8, scaleX: 1.08, opacity: 0.97 },
    { at: 0.9, scaleX: 1.04, opacity: 0.88 },
    { at: 1, scaleX: 1.06, opacity: 0.86 },
  ],
  // 畏缩: wide crouch -> compact wriggle -> rising upright at the tail.
  side: [
    { at: 0, scaleX: 1.07, opacity: 0.98 },
    { at: 0.15, scaleX: 0.98, opacity: 0.92 },
    { at: 0.3, scaleX: 1.025, opacity: 0.95 },
    { at: 0.45, scaleX: 0.96, opacity: 0.9 },
    { at: 0.6, scaleX: 1.02, opacity: 0.95 },
    { at: 0.78, scaleX: 0.97, opacity: 0.92 },
    { at: 0.88, scaleX: 0.93, opacity: 0.86 },
    { at: 1 },
  ],
};

function overlayShadowFrames(name: OverlayAction): Keyframe[] {
  const poses = OVERLAY_SHADOW_POSES[name];
  if (poses) return shadowFrames(poses);

  if (name === 'dance2') {
    // 蹦迪2: 5 soft bounces across the 2.6s clip instead of chasing its 200ms frame loop.
    const frames: Keyframe[] = [];
    const cycles = 5;
    const stepsPerCycle = 4;
    const waveShape = [0, 0.7, 1, 0.7];
    for (let i = 0; i <= cycles * stepsPerCycle; i += 1) {
      const wave = waveShape[i % stepsPerCycle];
      frames.push({
        offset: i / (cycles * stepsPerCycle),
        transform: `scale(${(1 + 0.05 * wave).toFixed(3)}, 1)`,
        opacity: (1 - 0.09 * wave).toFixed(3),
      });
    }
    return frames;
  }

  if (name === 'wiggle') {
    // 奔跑: quick gallop lifts in the asset at ~66/266/466ms, repeated across the 1250ms action.
    const frames: Keyframe[] = [];
    const centers = [0.053, 0.213, 0.373, 0.586, 0.746, 0.906];
    frames.push({ offset: 0, transform: 'scale(1, 1)', opacity: '1' });
    for (const center of centers) {
      frames.push({ offset: Math.max(0, center - 0.045), transform: 'scale(1, 1)', opacity: '1' });
      frames.push({ offset: center, transform: 'scale(0.88, 1)', opacity: '0.76' });
      frames.push({ offset: Math.min(1, center + 0.045), transform: 'scale(1, 1)', opacity: '1' });
    }
    frames.push({ offset: 1, transform: 'scale(1, 1)', opacity: '1' });
    return frames;
  }

  return shadowFrames([{ at: 0 }, { at: 1 }]);
}

function startOverlayShadow(name: OverlayAction, rounds: number): void {
  stopOverlayShadow();
  if (name === 'dead') {
    // 阵亡 persists until dismissed: hold the landed lying footprint with a slow, low breath.
    animateShadow(
      overlayShadowAnimations,
      'shadow-dead',
      shadowFrames([
        { at: 0, scaleX: 1.06, opacity: 0.86 },
        { at: 0.5, scaleX: 1.068, opacity: 0.83 },
        { at: 1, scaleX: 1.06, opacity: 0.86 },
      ]),
      { duration: 2640, iterations: Infinity, easing: 'ease-in-out', fill: 'none' },
    );
    return;
  }
  animateShadow(overlayShadowAnimations, `shadow-${name}`, overlayShadowFrames(name), {
    duration: ACTION_MS[name],
    iterations: rounds,
    easing: 'linear',
    fill: name === 'fall' ? 'forwards' : 'none',
  });
}

/* ---------- 红心: heart eyes or vector hearts floating around the body ---------- */

const HEART_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C12 21 3.2 15.4 3.2 9.2C3.2 6.2 5.6 3.9 8.5 3.9C10.2 3.9 11.4 4.8 12 6.2C12.6 4.8 13.8 3.9 15.5 3.9C18.4 3.9 20.8 6.2 20.8 9.2C20.8 15.4 12 21 12 21Z" fill="currentColor"/><ellipse cx="8.4" cy="8.6" rx="1.8" ry="1" fill="#ffd0da" opacity="0.7" transform="rotate(-28 8.4 8.6)"/></svg>';
const HEART_COLORS = ['#ff4d6d', '#ff6b81', '#f43f5e', '#fb7185', '#e64562', '#ff7a8a'];

function spawnFloatingHearts(
  dir: number,
  rounds: number,
  animations: Animation[] = heartAnimations,
  elements: HTMLElement[] = heartEls,
): void {
  const perRound = Math.max(HEART_COUNT_MIN, Math.min(HEART_COUNT_MAX, Math.round(heartCount)));
  // Keep the longest-lived heart inside its own 2s round so the action never cuts it off abruptly.
  const spreadWindow = Math.max(0, HEART_CYCLE_MS - 1400);
  for (let round = 0; round < rounds; round += 1) {
    const roundStart = round * HEART_CYCLE_MS;
    for (let i = 0; i < perRound; i += 1) {
      const el = document.createElement('span');
      el.className = 'heart';
      const tier = Math.random();
      const size =
        tier < 0.32
          ? 8 + Math.random() * 5.5
          : tier < 0.72
            ? 14 + Math.random() * 8
            : 22 + Math.random() * 11;
      const half = size / 2;
      el.style.width = `${size.toFixed(1)}px`;
      el.style.height = `${size.toFixed(1)}px`;
      el.style.color = HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)];
      el.innerHTML = HEART_SVG;
      const towardFace = Math.random() < 0.58 ? dir : -dir;
      const rawX = 110 + towardFace * (16 + Math.random() * 72) + (Math.random() * 10 - 5);
      const x0 = Math.min(220 - half - 14, Math.max(half + 14, rawX));
      const y0 = 74 + Math.random() * 88;
      el.style.left = `${(x0 - half).toFixed(1)}px`;
      el.style.top = `${(y0 - half).toFixed(1)}px`;
      fxEl.appendChild(el);
      elements.push(el);

      const rise = Math.min(56 + Math.random() * 32, Math.max(18, y0 - half - 10));
      const swayAmp = (size * 0.3 + 4 + Math.random() * 4) * (Math.random() < 0.5 ? -1 : 1);
      const swayPhase = Math.random() * Math.PI * 2;
      const swayFreq = 1.0 + Math.random() * 0.9;
      const drift = towardFace * (3 + Math.random() * 9) + (Math.random() * 4 - 2);
      const rot = (Math.random() * 2 - 1) * 13;
      const duration = 1040 + Math.random() * 280;
      const spread = perRound > 1 ? (i / (perRound - 1)) * spreadWindow : 0;
      const delay = roundStart + spread + Math.random() * 24;

      const frames: Keyframe[] = [];
      const steps = 26;
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const wave = Math.sin(swayPhase + t * Math.PI * 2 * swayFreq);
        const x = drift * t + wave * swayAmp * Math.sin(Math.PI * Math.min(1, t * 1.04));
        const y = -rise * (1 - Math.pow(1 - t, 1.45));
        const scale =
          t < 0.12
            ? 0.18 + 1.02 * Math.sin((t / 0.12) * Math.PI * 0.5)
            : t < 0.26
              ? 1.2 - 0.2 * ((t - 0.12) / 0.14)
              : 1 - 0.14 * ((t - 0.26) / 0.74);
        const opacity = t < 0.09 ? t / 0.09 : t > 0.66 ? Math.max(0, 1 - (t - 0.66) / 0.34) : 1;
        const angle = rot * (0.25 + t) + wave * 5;
        frames.push({
          offset: t,
          transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
          opacity: opacity.toFixed(3),
        });
      }
      const anim = trackAnimation(
        animations,
        el.animate(frames, { duration, delay, easing: 'linear', fill: 'both' }),
      );
      anim.finished.then(
        () => {
          el.remove();
          const idx = elements.indexOf(el);
          if (idx >= 0) elements.splice(idx, 1);
        },
        () => {
          // Cancelled when the action is interrupted or cleaned up.
        },
      );
    }
  }
}

const HEART_BUBBLE_LINE = '妈妈 妈妈';
const HEART_BUBBLE_COOLDOWN_MS = 8000;
let lastHeartBubbleAt = Number.NEGATIVE_INFINITY;

function triggerHeartBubble(): void {
  if (!bubbleEnabled) return;
  const now = performance.now();
  if (now - lastHeartBubbleAt < HEART_BUBBLE_COOLDOWN_MS) return;
  lastHeartBubbleAt = now;
  bubbleVoice?.showSpecialLine(HEART_BUBBLE_LINE, 2400, 'easterEgg');
}

function startHeart(rounds: number): void {
  // The heart ACTION hops twice per round alongside the hearts/eyes. Combo heart particles go
  // through spawnFloatingHearts() directly and never reach this hop.
  startHop(Math.max(1, rounds) * 2);
  const resolved: HeartStyle =
    heartStyle === 'random' ? (Math.random() < 0.5 ? 'eyes' : 'around') : heartStyle;
  if (resolved === 'eyes') {
    triggerHeartBubble();
    petEl.classList.add('heart-eyes');
    expressionController?.setBlockers({ heartEyes: true });
    return;
  }
  spawnFloatingHearts(mirrored ? 1 : -1, rounds);
}

function stopHeart(): void {
  cancelAnimations(heartAnimations);
  for (const el of heartEls) el.remove();
  heartEls = [];
  petEl.classList.remove('heart-eyes');
  expressionController?.setBlockers({ heartEyes: false });
}

/* ---------- 金太阳: golden pig + full-screen gratitude crowd overlay ---------- */

function clearMusicSunRenew(): void {
  if (musicSunRenewTimer === null) return;
  window.clearTimeout(musicSunRenewTimer);
  musicSunRenewTimer = null;
}

function remainingMusicMs(trackId: MusicTrackId): number {
  const track = musicTrackById(trackId);
  const positionMs = musicAudio?.getPositionMs() ?? 0;
  return Math.max(1200, track.durationMs - positionMs + 200);
}

/**
 * Main closes idle overlay windows 4.1s after their last command and clamps a single sun command
 * to 12s, so a track-long 金太阳 theme renews the overlay every SUN_CYCLE_MS until playback ends.
 */
function armMusicSunRenew(trackId: MusicTrackId): void {
  clearMusicSunRenew();
  const tick = (): void => {
    musicSunRenewTimer = null;
    if (musicSunTrackId !== trackId || !sunActive) return;
    api.sunStart(Math.min(12000, remainingMusicMs(trackId)));
    musicSunRenewTimer = window.setTimeout(tick, SUN_CYCLE_MS);
  };
  musicSunRenewTimer = window.setTimeout(tick, SUN_CYCLE_MS);
}

/** Keep the 金太阳 action alive for the whole playback of tracks with `whilePlayingAction: 'sun'`. */
function syncMusicSun(playing: boolean, trackId: MusicTrackId | null): void {
  const wantsSun =
    playing && trackId !== null && musicTrackById(trackId).behavior?.whilePlayingAction === 'sun';
  if (!wantsSun) {
    if (musicSunTrackId === null) return;
    musicSunTrackId = null;
    stopSun(true);
    randomIdleScheduler.sync();
    scheduleIdleWalk();
    return;
  }
  if (musicSunTrackId === trackId && sunActive) return;
  musicSunTrackId = trackId;
  if (sleeping) wakeFromSleep();
  startSun();
  randomIdleScheduler.sync();
}

/** Toggle the 云原神 ambient cloud visual strictly while a track with `whilePlayingVisual: 'cloud'` plays. */
function syncMusicCloud(playing: boolean, trackId: MusicTrackId | null): void {
  const behavior = playing && trackId !== null ? musicTrackById(trackId).behavior : undefined;
  const wantsCloud = behavior?.whilePlayingVisual === 'cloud';
  petEl.classList.toggle('music-cloud-on', wantsCloud);
  expressionController?.setAmbient(behavior?.whilePlayingExpression ?? null);
}

const cloudReactions = new WeakMap<Element, Animation>();
const CLOUD_REDUCED_MOTION =
  typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

function playCloudReaction(
  selector: string,
  frames: Keyframe[],
  duration: number,
  delay: number,
): void {
  for (const el of petEl.querySelectorAll<SVGElement>(selector)) {
    const previous = cloudReactions.get(el);
    if (previous) previous.cancel();
    const anim = el.animate(frames, {
      duration,
      delay,
      easing: 'linear',
      fill: 'none',
    });
    cloudReactions.set(el, anim);
    anim.addEventListener('finish', () => {
      if (cloudReactions.get(el) === anim) cloudReactions.delete(el);
    });
  }
}

/** Anchored 云原神 cloud gives a delayed, independent cushion-bounce to pig actions (never moves with it). */
function pulseMusicCloud(strength: number): void {
  if (!petEl.classList.contains('music-cloud-on')) return;
  if (CLOUD_REDUCED_MOTION?.matches) return;
  const s = Math.max(0.75, Math.min(1.35, strength));
  const mainFrames: Keyframe[] = [
    { transform: 'translateY(0px) scale(1, 1)' },
    {
      transform: `translateY(${(13 * s).toFixed(2)}px) scale(${(1 + 0.06 + 0.07 * s).toFixed(3)}, ${(1 - 0.2 * s).toFixed(3)})`,
      offset: 0.18,
    },
    {
      transform: `translateY(${(-8 * s).toFixed(2)}px) scale(${(1 - 0.03 * s).toFixed(3)}, ${(1 + 0.1 * s).toFixed(3)})`,
      offset: 0.46,
    },
    {
      transform: `translateY(${(3 * s).toFixed(2)}px) scale(${(1 + 0.01 * s).toFixed(3)}, ${(1 - 0.02 * s).toFixed(3)})`,
      offset: 0.72,
    },
    { transform: 'translateY(0px) scale(1, 1)' },
  ];
  const frontFrames: Keyframe[] = [
    { transform: 'translateY(0px) scale(1, 1) rotate(0deg)' },
    {
      transform: `translateY(${(13 * s).toFixed(2)}px) scale(${(1 + 0.06 + 0.07 * s).toFixed(3)}, ${(1 - 0.2 * s).toFixed(3)}) rotate(${(-1.6 * s).toFixed(2)}deg)`,
      offset: 0.18,
    },
    {
      transform: `translateY(${(-8 * s).toFixed(2)}px) scale(${(1 - 0.03 * s).toFixed(3)}, ${(1 + 0.1 * s).toFixed(3)}) rotate(${(1.4 * s).toFixed(2)}deg)`,
      offset: 0.46,
    },
    {
      transform: `translateY(${(3 * s).toFixed(2)}px) scale(${(1 + 0.01 * s).toFixed(3)}, ${(1 - 0.02 * s).toFixed(3)}) rotate(${(-0.5 * s).toFixed(2)}deg)`,
      offset: 0.72,
    },
    { transform: 'translateY(0px) scale(1, 1) rotate(0deg)' },
  ];
  playCloudReaction('.music-cloud-main', mainFrames, 620, 40);
  playCloudReaction('.music-cloud-front-group', frontFrames, 680, 90);
  playCloudReaction(
    '.music-cloud-wisp',
    [
      { transform: 'translate(0px, 0px) rotate(0deg)' },
      {
        transform: `translate(${(16 * s).toFixed(2)}px, ${(-14 * s).toFixed(2)}px) rotate(${(14 * s).toFixed(2)}deg)`,
        offset: 0.36,
      },
      { transform: 'translate(0px, 0px) rotate(0deg)' },
    ],
    720,
    80,
  );
  playCloudReaction(
    '.music-cloud-stars',
    [
      { transform: 'scale(1)', opacity: 0.85 },
      { transform: `scale(${(1 + 0.55 * s).toFixed(3)})`, opacity: 1, offset: 0.34 },
      { transform: 'scale(1)', opacity: 0.85 },
    ],
    660,
    100,
  );
}

function cloudReactionStrength(name: TransientAction): number {
  if (name === 'ram' || name === 'fall') return 1.25;
  if (name === 'hop' || name === 'toss' || name === 'spin' || name === 'spinReverse') return 1.05;
  if (name === 'heart' || name === 'wiggle' || name === 'shake' || name === 'tremble') return 0.9;
  return 0.8;
}

function startSun(): void {
  stopSun(true);
  sunActive = true;
  petEl.classList.add('sun-gold');
  accessoryController?.setSun(true);
  const ambientTrack = musicSunTrackId;
  const totalMs = ambientTrack ? remainingMusicMs(ambientTrack) : SUN_CYCLE_MS;
  const cycles = Math.max(1, Math.ceil(totalMs / SUN_CYCLE_MS));
  const sway = trackAnimation(
    sunAnimations,
    swayEl.animate(
      [
        { offset: 0, transform: 'translate(0px, 0px) scale(1, 1)', easing: 'ease-out' },
        { offset: 0.08, transform: 'translate(0px, -5px) scale(1.07, 1.08)', easing: 'ease-in-out' },
        { offset: 0.54, transform: 'translate(0px, -9px) scale(1.02, 1.035)', easing: 'ease-in-out' },
        { offset: 1, transform: 'translate(0px, 0px) scale(1, 1)' },
      ],
      { duration: SUN_CYCLE_MS, iterations: cycles, easing: 'linear', fill: 'none' },
    ),
  );
  sway.id = 'sun-float';
  const shadow = trackAnimation(
    sunAnimations,
    shadowEl.animate(
      [
        { offset: 0, transform: 'scale(1, 1)', opacity: 1, easing: 'ease-out' },
        { offset: 0.08, transform: 'scale(0.88, 0.98)', opacity: 0.82, easing: 'ease-in-out' },
        { offset: 0.54, transform: 'scale(0.78, 0.95)', opacity: 0.62, easing: 'ease-in-out' },
        { offset: 1, transform: 'scale(1, 1)', opacity: 1 },
      ],
      { duration: SUN_CYCLE_MS, iterations: cycles, easing: 'linear', fill: 'none' },
    ),
  );
  shadow.id = 'sun-shadow';
  api.sunStart(ambientTrack ? Math.min(12000, totalMs) : SUN_CYCLE_MS);
  if (ambientTrack) armMusicSunRenew(ambientTrack);
  bubbleVoice?.trigger('sun');
}

function stopSun(force = false): void {
  // Music-driven sun ignores transient-action cleanup so other clicks/actions cannot drop the theme.
  if (!force && musicSunTrackId !== null) return;
  if (!sunActive) return;
  sunActive = false;
  clearMusicSunRenew();
  cancelAnimations(sunAnimations);
  petEl.classList.remove('sun-gold');
  accessoryController?.setSun(false);
  api.sunEnd();
}

/* ---------- Long-press charge + burst ---------- */

// Escalating tremble for 蓄力爆猪: builds from a gentle shiver into a rapid, intense
// pre-burst rattle (up to ~6.5px horizontal, ~16px upward bounce, ~7.5° rapid rock and
// subtle pressure pulse) while keeping the 1.16× scaled pig safely inside the 220px window.
function buildChargeFrames(direction: number): Keyframe[] {
  const frames: Keyframe[] = [];
  const random = seededRandom(0xc4a26e);
  const dt = 1 / CHARGE_STEPS;
  const dtSec = (dt * CHARGE_DURATION_MS) / 1000;
  let phase = 0;
  let phaseY = 1.3;
  let phaseR = 2.1;
  let phaseS = 0.7;
  for (let i = 0; i <= CHARGE_STEPS; i += 1) {
    const t = i / CHARGE_STEPS;
    const e = Math.pow(t, 1.25);
    const late = Math.pow(t, 2.2);
    const ampX = 0.55 + 6.4 * e;
    const ampY = 1.8 + 16.5 * e;
    const freq = 12 + 34 * Math.pow(t, 1.1);
    const rotAmp = 0.65 + 6.8 * e;
    const noiseX = (random() * 2 - 1) * 0.45;
    const noiseY = (random() * 2 - 1) * 0.45;
    const noiseR = (random() * 2 - 1) * 0.4;
    if (i === 0) {
      frames.push({ offset: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' });
    } else {
      const jx = (Math.sin(phase) * 0.8 + noiseX * 0.45) * ampX * 0.85;
      const jy = (Math.sin(phaseY) * 0.8 + noiseY * 0.45) * ampY * 0.62 - e * 5.5;
      const brace = -direction * (0.3 + 0.9 * e);
      const rot = (Math.sin(phaseR) * 0.75 + noiseR * 0.45) * rotAmp * direction;
      const pulse = Math.sin(phaseS) * 0.038 * late;
      const sx = 1 + pulse;
      const sy = 1 - pulse * 0.9;
      frames.push({
        offset: t,
        transform:
          `translate(${(jx + brace).toFixed(2)}px, ${jy.toFixed(2)}px) ` +
          `rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
      });
    }
    phase += 2 * Math.PI * freq * dtSec;
    phaseY += 2 * Math.PI * freq * 1.37 * dtSec;
    phaseR += 2 * Math.PI * freq * 0.79 * dtSec;
    phaseS += 2 * Math.PI * freq * 1.12 * dtSec;
  }
  return frames;
}

function cancelBurstRecoil(): void {
  cancelAnimations(burstAnimations);
}

function clearChargeClasses(): void {
  petEl.classList.remove('charging', 'charge-ready', 'chant-ready', ...CHARGE_MODE_CLASSES);
  swayEl.style.removeProperty('transform');
  expressionController?.setBlockers({ laserCharging: false });
}

function clearPurpleBubbleState(dismiss = false): void {
  if (purpleBubbleTimer !== null) {
    window.clearTimeout(purpleBubbleTimer);
    purpleBubbleTimer = null;
  }
  const hadPurple = purpleBubbleMode !== null;
  purpleBubbleMode = null;
  document.body.classList.remove('purple-chanting', 'purple-ready', 'purple-release');
  if (dismiss && hadPurple) bubbleVoice?.dismissBubble('preview');
}

function showPurpleBubble(
  text: string,
  mode: 'chant' | 'ready' | 'release' | 'cancel',
  holdMs?: number,
): void {
  if (purpleBubbleTimer !== null) {
    window.clearTimeout(purpleBubbleTimer);
    purpleBubbleTimer = null;
  }
  purpleBubbleMode = mode;
  document.body.classList.toggle('purple-chanting', mode === 'chant');
  document.body.classList.toggle('purple-ready', mode === 'ready');
  document.body.classList.toggle('purple-release', mode === 'release');
  bubbleVoice?.previewBubble(undefined, text);
  if (typeof holdMs === 'number' && holdMs > 0) {
    purpleBubbleTimer = window.setTimeout(() => {
      purpleBubbleTimer = null;
      clearPurpleBubbleState(true);
    }, holdMs);
  }
}

function applyAimFacing(side: 'left' | 'right' | null): void {
  aimFacing = side;
  petEl.classList.toggle('aim-left', side === 'left');
  petEl.classList.toggle('aim-right', side === 'right');
}

function clearAimFacing(): void {
  if (aimFacingTimer !== null) {
    window.clearTimeout(aimFacingTimer);
    aimFacingTimer = null;
  }
  applyAimFacing(null);
}

function holdAimFacing(side: 'left' | 'right', durationMs: number): void {
  clearAimFacing();
  applyAimFacing(side);
  aimFacingTimer = window.setTimeout(() => {
    aimFacingTimer = null;
    applyAimFacing(null);
  }, Math.max(200, Math.round(durationMs)));
}

/** Resolve facing toward the pointer target for directional mouth modes (fire / squeal). */
function resolveDirectionalFacing(targetX: number): 'left' | 'right' {
  const centerX = window.screenX + window.innerWidth / 2;
  const dx = targetX - centerX;
  if (Math.abs(dx) > 14) return dx >= 0 ? 'right' : 'left';
  return aimFacing ?? (mirrored ? 'right' : 'left');
}

function clearSandevistanHide(): void {
  if (sandevistanHideTimer !== null) {
    window.clearTimeout(sandevistanHideTimer);
    sandevistanHideTimer = null;
  }
  if (sandevistanReturnTimer !== null) {
    window.clearTimeout(sandevistanReturnTimer);
    sandevistanReturnTimer = null;
  }
  petEl.classList.remove('sandevistan-hidden', 'sandevistan-return');
}

function hidePigForSandevistan(durationMs: number): void {
  clearSandevistanHide();
  const safeMs = Math.max(900, Math.round(durationMs));
  petEl.classList.add('sandevistan-hidden');
  sandevistanHideTimer = window.setTimeout(() => {
    sandevistanHideTimer = null;
    petEl.classList.remove('sandevistan-hidden');
    petEl.classList.add('sandevistan-return');
    sandevistanReturnTimer = window.setTimeout(() => {
      sandevistanReturnTimer = null;
      petEl.classList.remove('sandevistan-return');
    }, 240);
  }, safeMs);
}

/** Send the current aim state to the main-process overlay (pointer-driven charges only). */
function sendAim(force = false): void {
  if (!chargeAim || !charging) return;
  const now = performance.now();
  if (!force && now - lastAimSentAt < AIM_SEND_INTERVAL_MS) return;
  lastAimSentAt = now;
  const directional =
    chargeMode === 'fire' ||
    chargeMode === 'firebreath' ||
    chargeMode === 'squeal' ||
    chargeMode === 'railgun' ||
    chargeMode === 'firework' ||
    chargeMode === 'sandevistan' ||
    chargeMode === 'purple' ||
    chargeMode === 'meepo' ||
    chargeMode === 'net';
  const facing = directional ? resolveDirectionalFacing(chargeTarget.x) : mirrored ? 'right' : 'left';
  if (directional) applyAimFacing(facing);
  api.longPressAim({
    mode: chargeMode,
    charge: chargeProgress,
    facing,
    target: { x: chargeTarget.x, y: chargeTarget.y },
  });
}

function endAim(): void {
  if (!chargeAim) return;
  chargeAim = false;
  api.longPressAimEnd();
}

/** Procedural charge pose for the non-burst modes; driven every rAF frame from --charge. */
function applyProceduralCharge(dt: number): void {
  if (chargeMode === 'walk') {
    // Gentle lean toward the aimed destination so "走过去" feels responsive without aggressive shake.
    const dx = chargeTarget.x - (window.screenX + window.innerWidth / 2);
    const dy = chargeTarget.y - (window.screenY + window.innerHeight / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > 26) {
      const leanX = Math.max(-4.5, Math.min(4.5, (dx / dist) * 4.5));
      const leanY = Math.max(-2.5, Math.min(2.5, (dy / dist) * 2.5));
      const tilt = Math.max(-4, Math.min(4, (dx / dist) * 4));
      swayEl.style.transform = `translate(${leanX.toFixed(2)}px, ${leanY.toFixed(2)}px) rotate(${tilt.toFixed(2)}deg)`;
    } else {
      swayEl.style.removeProperty('transform');
    }
    return;
  }
  const p = chargeProgress;
  petEl.classList.toggle('charge-ready', p >= 0.995);
  const dir = mirrored ? 1 : -1;
  const t = (performance.now() - chargeStartedAt) / 1000;
  const seed = chargeSeed;
  let transform: string;
  if (chargeMode === 'sonic') {
    // Accelerating spin around the body centre using the shared sonic curve; spin direction
    // tracks the aim side so sweeping left/right rolls toward the aimed launch direction.
    const dx = chargeTarget.x - (window.screenX + window.innerWidth / 2);
    const aimDir = Math.abs(dx) > 12 ? (dx >= 0 ? 1 : -1) : dir;
    const targetOmega = sonicChargeOmega(p) * aimDir;
    sonicChargeSignedOmega += (targetOmega - sonicChargeSignedOmega) * Math.min(1, dt * 15);
    sonicAngle += sonicChargeSignedOmega * dt;
    const wobble = Math.sin(t * 21) * 1.4 * p;
    const pulse = 0.885 + 0.012 * Math.sin(t * 16);
    transform = `translate(${wobble.toFixed(2)}px, ${(Math.cos(t * 17) * 1.6 * p).toFixed(2)}px) rotate(${sonicAngle.toFixed(4)}rad) scale(${pulse.toFixed(3)})`;
  } else if (chargeMode === 'laser') {
    const amp = 0.3 + 1.3 * p;
    const jx = Math.sin(t * 47) * amp;
    const jy = Math.cos(t * 41 + 0.8) * amp * 0.7;
    const rot = Math.sin(t * 35) * (0.22 + 0.85 * p) * dir;
    transform = `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg)`;
  } else if (chargeMode === 'ram') {
    const amp = 0.8 + 4.6 * Math.pow(p, 1.5);
    const ph = t * (26 + 64 * p);
    const jx = (Math.sin(ph * 1.7 + seed) + 0.5 * Math.sin(ph * 3.1 + seed * 2)) * amp * 0.55;
    const jy = (Math.cos(ph * 1.3 + seed) + 0.45 * Math.sin(ph * 2.6 + seed)) * amp * 0.45 + p * 1.4;
    const rot = (Math.sin(ph * 2.2 + seed * 3) * 0.6 + 0.4 * Math.sin(ph * 3.7 + seed)) * (0.5 + 2.6 * p) * dir;
    transform = `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${(1 - 0.03 * p).toFixed(3)}, ${(1 + 0.03 * p).toFixed(3)})`;
  } else if (chargeMode === 'blessing') {
    const amp = 0.55 + 3.2 * Math.pow(p, 1.3);
    const ph = t * (30 + 80 * p);
    const jx = (Math.sin(ph * 1.9 + seed) + 0.5 * Math.sin(ph * 4.1 + seed * 2)) * amp * 0.6;
    const jy = (Math.cos(ph * 2.3 + seed) + 0.5 * Math.sin(ph * 3.3 + seed)) * amp * 0.45;
    const rot = (Math.sin(ph * 2.9 + seed) * 0.7 + 0.3 * Math.sin(ph * 4.7 + seed)) * (0.45 + 2 * p) * dir;
    transform = `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg)`;
  } else if (chargeMode === 'fire' || chargeMode === 'firebreath') {
    // 红蜡烛 / 喷火: brace and shiver as the flame builds.
    const amp = 0.4 + 1.7 * Math.pow(p, 1.4);
    const ph = t * (34 + 44 * p);
    const jx = Math.sin(ph) * amp * 0.5;
    const jy = Math.cos(ph * 1.3 + seed) * amp * 0.35;
    const rot = Math.sin(ph * 0.9 + seed) * (0.35 + 1.1 * p) * dir;
    transform = `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${(1 - 0.02 * p).toFixed(3)}, ${(1 + 0.03 * p).toFixed(3)})`;
  } else if (chargeMode === 'squeal') {
    // 猪叫: deep breath-in puffing chest, leaning slightly back with nose tilted up and rising vocal tremor.
    const cx = window.screenX + window.innerWidth / 2;
    const cy = window.screenY + window.innerHeight / 2;
    const aimDx = chargeTarget.x - cx;
    const aimDy = chargeTarget.y - cy;
    const aimDist = Math.hypot(aimDx, aimDy);
    const aimDir = resolveDirectionalFacing(chargeTarget.x) === 'right' ? 1 : -1;
    const aimPitch = aimDist > 20 ? Math.max(-1, Math.min(1, -aimDy / aimDist)) : 0;
    const inhale = Math.pow(p, 0.85);
    const readyBoost = p >= 0.995 ? 1.32 : 1;
    const vibAmp = (0.28 + 1.55 * Math.pow(p, 1.55)) * readyBoost;
    const jx = (Math.sin(t * 58 + seed) + 0.45 * Math.sin(t * 97 + seed * 1.4)) * vibAmp * 0.56;
    const jy = (Math.cos(t * 71 + seed * 0.9) + 0.4 * Math.sin(t * 111 + seed)) * vibAmp * 0.36;
    const baseX = -aimDir * 4.6 * inhale;
    const baseY = -2.8 * inhale;
    const rot =
      -aimDir * (2.6 + 5.2 * inhale + 2.8 * aimPitch * inhale) +
      Math.sin(t * 52 + seed) * (0.25 + 0.75 * p) * readyBoost;
    const sx = 1 + 0.055 * inhale;
    const sy = 1 + 0.048 * inhale;
    transform =
      `translate(${(baseX + jx).toFixed(2)}px, ${(baseY + jy).toFixed(2)}px) ` +
      `rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  } else if (chargeMode === 'railgun') {
    // 超电磁炮: progressively crouch, coil back slightly, tilt nose up to lock target,
    // and overlay a tight high-frequency bio-electric tremor.
    const cx = window.screenX + window.innerWidth / 2;
    const cy = window.screenY + window.innerHeight / 2;
    const aimDx = chargeTarget.x - cx;
    const aimDy = chargeTarget.y - cy;
    const aimDist = Math.hypot(aimDx, aimDy);
    const aimDir = resolveDirectionalFacing(chargeTarget.x) === 'right' ? 1 : -1;
    const aimPitch = aimDist > 20 ? Math.max(-1, Math.min(1, -aimDy / aimDist)) : 0;
    const coil = Math.pow(p, 0.9);
    const readyBoost = p >= 0.995 ? 1.25 : 1;
    const buzzAmp = (0.28 + 1.35 * Math.pow(p, 1.65)) * readyBoost;
    const jx = (Math.sin(t * 73 + seed) + 0.5 * Math.sin(t * 117 + seed * 1.7)) * buzzAmp * 0.58;
    const jy = (Math.cos(t * 89 + seed * 0.7) + 0.45 * Math.sin(t * 131 + seed)) * buzzAmp * 0.36;
    const baseX = -aimDir * 4.8 * coil;
    const baseY = 3.8 * coil;
    const rot = -aimDir * (2.2 + 4.4 * coil + 3.2 * aimPitch * coil) + Math.sin(t * 67 + seed) * (0.25 + 0.55 * p) * readyBoost;
    const sx = 1 + 0.036 * coil;
    const sy = 1 - 0.042 * coil;
    transform =
      `translate(${(baseX + jx).toFixed(2)}px, ${(baseY + jy).toFixed(2)}px) ` +
      `rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  } else if (chargeMode === 'firework') {
    // 放烟花: excitedly crouch with a joyful bounce and lean toward the launch angle.
    const cx = window.screenX + window.innerWidth / 2;
    const cy = window.screenY + window.innerHeight / 2;
    const aimDx = chargeTarget.x - cx;
    const aimDy = chargeTarget.y - cy;
    const aimDist = Math.hypot(aimDx, aimDy);
    const aimDir = resolveDirectionalFacing(chargeTarget.x) === 'right' ? 1 : -1;
    const aimLean = aimDist > 20 ? Math.max(-1, Math.min(1, aimDx / aimDist)) : aimDir;
    const aimUp = aimDist > 20 ? Math.max(-1, Math.min(1, -aimDy / aimDist)) : 0.4;
    const crouch = Math.pow(p, 0.85);
    const hopFreq = 11 + 7 * p;
    const excitedBob = Math.sin(t * hopFreq + seed) * (1.2 + 1.8 * p);
    const jx = aimLean * (2.6 * crouch) + Math.sin(t * 27 + seed) * 0.65 * p;
    const jy = 3.6 * crouch + excitedBob * 0.55;
    const rot = aimDir * (1.8 + 4.0 * crouch + 2.4 * aimUp * crouch) + Math.sin(t * hopFreq * 0.5 + seed) * 1.1 * p;
    const sx = 1 + 0.045 * crouch - 0.015 * Math.sin(t * hopFreq + seed) * p;
    const sy = 1 - 0.05 * crouch + 0.02 * Math.sin(t * hopFreq + seed) * p;
    transform =
      `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px) ` +
      `rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  } else if (chargeMode === 'sandevistan') {
    // 斯安维斯坦: lean forward low in a sprinter crouch toward aim direction with jittery anticipation.
    const aimDir = resolveDirectionalFacing(chargeTarget.x) === 'right' ? 1 : -1;
    const crouch = Math.pow(p, 0.85);
    const readyBoost = p >= 0.995 ? 1.3 : 1;
    const amp = (0.35 + 1.65 * Math.pow(p, 1.5)) * readyBoost;
    const jx = (Math.sin(t * 88 + seed) + 0.5 * Math.sin(t * 141 + seed * 1.4)) * amp * 0.65;
    const jy = Math.cos(t * 102 + seed * 0.8) * amp * 0.35;
    const baseX = aimDir * 5.2 * crouch;
    const baseY = 5.0 * crouch;
    const rot = aimDir * (5.5 + 5.8 * crouch) + Math.sin(t * 76 + seed) * (0.3 + 0.7 * p) * readyBoost;
    const sx = 1 + 0.065 * crouch;
    const sy = 1 - 0.08 * crouch;
    transform =
      `translate(${(baseX + jx).toFixed(2)}px, ${(baseY + jy).toFixed(2)}px) ` +
      `rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  } else if (chargeMode === 'purple') {
    // 虚式「茈」: focused levitation hover while channeling Blue & Red; intense vibration once ready.
    const chant = purpleChantState(p);
    petEl.classList.toggle('chant-ready', chant.ready);
    const hoverY = -4 - 6 * p + Math.sin(t * (chant.ready ? 9.5 : 4.2)) * (chant.ready ? 2.6 : 1.9);
    const readyShakeX = chant.ready ? Math.sin(t * 74 + seed) * 1.65 : Math.sin(t * 24 + seed) * 0.45 * p;
    const readyShakeY = chant.ready ? Math.cos(t * 82 + seed) * 1.15 : 0;
    const rot = Math.sin(t * (chant.ready ? 36 : 3.2)) * (chant.ready ? 1.8 : 1.4) * dir;
    const scale = chant.ready ? 1.045 + Math.sin(t * 32) * 0.015 : 1 + 0.025 * p;
    transform =
      `translate(${readyShakeX.toFixed(2)}px, ${(hoverY + readyShakeY).toFixed(2)}px) ` +
      `rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)}, ${scale.toFixed(3)})`;
  } else if (chargeMode === 'meepo') {
    // 群殴（米波）: light expectant crouch lean while aiming.
    const aimDir = resolveDirectionalFacing(chargeTarget.x) === 'right' ? 1 : -1;
    const bob = Math.sin(t * 14 + seed) * (1.2 + 1.4 * p);
    const leanX = aimDir * 3.0 * p;
    const leanY = 2.0 * p + bob * 0.5;
    transform = `translate(${leanX.toFixed(2)}px, ${leanY.toFixed(2)}px) rotate(${(aimDir * 3.2 * p).toFixed(2)}deg)`;
  } else if (chargeMode === 'net') {
    // 发射捕获网: wind back gently with a playful rope-toss anticipation lean.
    const aimDir = resolveDirectionalFacing(chargeTarget.x) === 'right' ? 1 : -1;
    const pull = Math.pow(p, 0.85);
    const wiggle = Math.sin(t * 16 + seed) * (0.45 + 0.9 * p);
    const baseX = -aimDir * 5.2 * pull + wiggle * 0.45;
    const baseY = 2.4 * pull + Math.abs(Math.sin(t * 8 + seed)) * 0.8 * p;
    const rot = -aimDir * (4.0 + 5.8 * pull) + wiggle * 1.1;
    const sx = 1 + 0.04 * pull;
    const sy = 1 - 0.045 * pull;
    transform =
      `translate(${baseX.toFixed(2)}px, ${baseY.toFixed(2)}px) ` +
      `rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  } else {
    // herd: heavier ground-shaking buildup.
    const amp = 0.8 + 4.2 * Math.pow(p, 1.4);
    const ph = t * (20 + 46 * p);
    const jx = (Math.sin(ph * 1.4 + seed) + 0.5 * Math.sin(ph * 2.8 + seed * 2)) * amp * 0.55;
    const jy = (Math.cos(ph * 1.8 + seed) + 0.5 * Math.sin(ph * 2.4 + seed)) * amp * 0.4;
    const rot = Math.sin(ph * 2.1 + seed) * 0.7 * (0.45 + 1.8 * p) * dir;
    transform = `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${(1 - 0.02 * p).toFixed(3)}, ${(1 + 0.025 * p).toFixed(3)})`;
  }
  swayEl.style.transform = transform;
}

function cancelCharge(): void {
  if (chargeHoldTimer !== null) {
    window.clearTimeout(chargeHoldTimer);
    chargeHoldTimer = null;
  }
  if (chargeRaf !== null) {
    window.cancelAnimationFrame(chargeRaf);
    chargeRaf = null;
  }
  if (chargeBurstTimer !== null) {
    window.clearTimeout(chargeBurstTimer);
    chargeBurstTimer = null;
  }
  cancelAnimations(chargeAnimations);
  endAim();
  clearAimFacing();
  charging = false;
  burstFired = false;
  chargeProgress = 0;
  purpleChantStep = -1;
  clearChargeClasses();
  if (chargeMode === 'purple' && (purpleBubbleMode === 'chant' || purpleBubbleMode === 'ready')) {
    clearPurpleBubbleState(true);
  }
  petEl.style.removeProperty('--charge');
  updateTitleBubble();
  const done = chargeDone;
  chargeDone = null;
  done?.(false);
  randomIdleScheduler.sync();
}

function resolveBurstMode(): ResolvedChargeBurstMode {
  return chargeBurstMode === 'random'
    ? RANDOM_BURST_MODES[Math.floor(Math.random() * RANDOM_BURST_MODES.length)]
    : chargeBurstMode;
}

function playBurstRecoil(direction: number): void {
  cancelBurstRecoil();
  // Starts from the enlarged charging pose (scale 1.16, feet-anchored) so the release has no
  // size pop, then pops outward, lifts, lands and settles back to the base transform.
  const grown = 1 + BURST_GROWTH;
  const recoil = swayEl.animate(
    [
      { offset: 0, transform: `translate(0px, 0px) rotate(0deg) scale(${grown.toFixed(2)}, ${grown.toFixed(2)})` },
      { offset: 0.18, transform: `translate(${(-direction * 3).toFixed(1)}px, 5px) rotate(${(-direction * 3).toFixed(1)}deg) scale(${(grown + 0.06).toFixed(2)}, 0.9)` },
      { offset: 0.45, transform: `translate(${(direction * 2).toFixed(1)}px, -9px) rotate(${(direction * 3).toFixed(1)}deg) scale(0.92, 1.1)` },
      { offset: 0.72, transform: `translate(0px, 2px) rotate(${(-direction * 1.2).toFixed(1)}deg) scale(1.03, 0.97)` },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
    ],
    { duration: BURST_RECOIL_MS, easing: 'linear', fill: 'none' },
  );
  const ring = burstEl.animate(
    [
      { offset: 0, transform: 'scale(0.55)', opacity: 0.95 },
      { offset: 0.55, transform: 'scale(1.05)', opacity: 0.5 },
      { offset: 1, transform: 'scale(1.28)', opacity: 0 },
    ],
    { duration: BURST_RECOIL_MS, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'none' },
  );
  trackAnimation(burstAnimations, recoil);
  trackAnimation(burstAnimations, ring);
  // Starts at the enlarged charging shadow (matching .pet.lp-burst.charging .shadow), squashes
  // on the recoil, lifts, lands, and settles back to the ground anchor.
  animateShadow(
    burstAnimations,
    'shadow-burst',
    shadowFrames([
      { at: 0, scaleX: grown, opacity: 1 },
      { at: 0.18, scaleX: grown + 0.1, opacity: 1 },
      { at: 0.45, scaleX: 0.78, opacity: 0.6 },
      { at: 0.72, scaleX: 1.05, opacity: 0.95 },
      { at: 1 },
    ]),
    { duration: BURST_RECOIL_MS, easing: 'linear', fill: 'none' },
  );
  recoil.finished.then(
    () => {
      if (burstAnimations.includes(recoil)) cancelBurstRecoil();
    },
    () => {
      // Cancelled by a newer interaction or another burst.
    },
  );
}

function fireBurst(): void {
  if (!charging || burstFired) return;
  burstFired = true;
  if (chargeRaf !== null) {
    window.cancelAnimationFrame(chargeRaf);
    chargeRaf = null;
  }
  if (chargeBurstTimer !== null) {
    window.clearTimeout(chargeBurstTimer);
    chargeBurstTimer = null;
  }
  cancelAnimations(chargeAnimations);
  endAim();
  clearAimFacing();
  charging = false;
  burstFired = false;
  chargeProgress = 0;
  purpleChantStep = -1;
  clearChargeClasses();
  if (chargeMode === 'purple' && (purpleBubbleMode === 'chant' || purpleBubbleMode === 'ready')) {
    clearPurpleBubbleState(true);
  }
  petEl.style.removeProperty('--charge');
  markFxBusy();
  updateTitleBubble();
  api.awardXp('longPress');
  const direction = mirrored ? 1 : -1;
  const mode = resolveBurstMode();
  api.chargeBurst({ mode, facing: mirrored ? 'right' : 'left' });
  playBurstRecoil(direction);
  randomIdleScheduler.sync();
  const done = chargeDone;
  chargeDone = null;
  done?.(true);
}

/**
 * Start a long-press charge. Pointer holds use the selected long-press mode (burst keeps its
 * old auto-fire-at-full semantics; other modes wait for release); programmatic charge macros
 * always use the original burst behaviour.
 */
function startCharging(
  requirePointer: boolean,
  mode: ResolvedLongPressMode = 'burst',
): Promise<boolean> {
  if (requirePointer) {
    chargeHoldTimer = null;
    if (activePointerId === null || dragStarted || charging) return Promise.resolve(false);
  }
  if (mode !== 'burst' && !requirePointer) mode = 'burst';
  if (sleeping) {
    api.wake();
    if (requirePointer) return Promise.resolve(false);
    applySleeping(false);
  }
  clearTransient(); // interrupts transient, feed, burst recoil and any stale charge
  if (dancing) applyDancing(false);
  interruptWalk();
  lastClickAt = 0;
  pairStartedDancing = false;
  if (requirePointer) suppressClick = true;
  charging = true;
  randomIdleScheduler.sync();
  burstFired = false;
  chargeMode = mode;
  updateTitleBubble();
  // 蓄力爆猪 fires by itself and shows no aim arrow; the new modes aim at the pointer.
  chargeAim = requirePointer && mode !== 'burst';
  chargeProgress = 0;
  purpleChantStep = -1;
  sonicAngle = 0;
  sonicChargeSignedOmega = 0;
  chargeSeed = Math.random() * 1000;
  chargeLastTs = 0;
  chargeTarget = { x: pointerScreen.x, y: pointerScreen.y };
  lastAimSentAt = 0;
  chargeStartedAt = performance.now();
  clearChargeClasses();
  if (mode === 'purple') {
    const initialChant = purpleChantState(0);
    purpleChantStep = initialChant.stepIndex;
    showPurpleBubble(initialChant.text, 'chant');
    const percent = bubbleVoice?.effectGainPercent() ?? 0;
    if (percent > 0) playPurpleChantStep(initialChant.stepIndex, percent);
  }
  petEl.classList.add('charging', `lp-${mode}`);
  expressionController?.setBlockers({ laserCharging: mode === 'laser' });
  petEl.style.setProperty('--charge', '0');
  const { promise: done, resolve: resolveCharge } = Promise.withResolvers<boolean>();
  chargeDone = resolveCharge;
  const direction = mirrored ? 1 : -1;
  if (mode === 'burst') {
    // Hidden prewarm keeps the overlay page ready so the burst particles line up with the recoil.
    api.chargeBurstPrewarm();
    trackAnimation(
      chargeAnimations,
      swayEl.animate(buildChargeFrames(direction), {
        duration: CHARGE_DURATION_MS,
        easing: 'linear',
        fill: 'none',
      }),
    );
  }
  const tick = (now: number): void => {
    chargeRaf = null;
    if (!charging || burstFired) return;
    const elapsed = now - chargeStartedAt;
    const dt = chargeLastTs === 0 ? 1 / 60 : Math.min(0.05, (now - chargeLastTs) / 1000);
    chargeLastTs = now;
    const durationMs = mode === 'purple' ? purpleChantMs : CHARGE_DURATION_MS;
    const p = Math.min(1, Math.max(0, elapsed / durationMs));
    const previous = chargeProgress;
    chargeProgress = p;
    petEl.style.setProperty('--charge', p.toFixed(3));
    if (mode === 'burst') {
      if (p >= 1) {
        fireBurst();
        return;
      }
      if (chargeAim && now - lastAimSentAt >= AIM_SEND_INTERVAL_MS) sendAim(true);
    } else {
      if (mode === 'purple') {
        const chant = purpleChantState(p);
        if (chant.stepIndex !== purpleChantStep) {
          purpleChantStep = chant.stepIndex;
          showPurpleBubble(chant.text, chant.ready ? 'ready' : 'chant');
          const percent = bubbleVoice?.effectGainPercent() ?? 0;
          if (percent > 0) playPurpleChantStep(chant.stepIndex, percent);
        }
      }
      applyProceduralCharge(dt);
      // No auto-fire for new modes: hold at full charge (still spinning/shaking) until release.
      if (chargeAim && (p < 1 || previous < 1) && now - lastAimSentAt >= AIM_SEND_INTERVAL_MS) {
        sendAim(true);
      }
    }
    chargeRaf = window.requestAnimationFrame(tick);
  };
  sendAim(true);
  chargeRaf = window.requestAnimationFrame(tick);
  if (mode === 'burst') {
    // Authoritative full-charge trigger in case rAF is throttled.
    chargeBurstTimer = window.setTimeout(() => {
      chargeBurstTimer = null;
      fireBurst();
    }, CHARGE_DURATION_MS);
  }
  return done;
}

function beginCharge(): void {
  if (edgeExpandSide !== null) finishEdgeExpand(false);
  // Pick the concrete mode immediately on press so pose, aim, chant, voice and execute all match it.
  let resolvedMode: ResolvedLongPressMode;
  if (longPressMode === 'random') {
    const picked = pickRandomLongPressMode(longPressPool, lastRandomLongPressMode);
    lastRandomLongPressMode = picked;
    resolvedMode = picked;
  } else {
    resolvedMode = longPressMode;
  }
  // 猪叫 / 虚式茈 supply their own synthesized audio/chant bubbles; skip the generic voice clip.
  if (resolvedMode !== 'squeal' && resolvedMode !== 'purple') bubbleVoice?.trigger('longPress');
  void startCharging(true, resolvedMode);
}

function playRailgunRecoil(direction: number, coinMs: number): void {
  cancelBurstRecoil();
  const leadMs = Math.max(240, Math.round(coinMs));
  const kickMs = 520;
  const totalMs = leadMs + kickMs;
  const u = (ms: number): number => Math.min(1, Math.max(0, ms / totalMs));
  const flickPeakAt = u(leadMs * 0.16);
  const lockSettleAt = u(leadMs * 0.56);
  const freezeAt = u(Math.max(leadMs * 0.6, leadMs - 34));
  const igniteAt = u(leadMs);
  const recoilPeakAt = u(leadMs + 56);
  const recoilHoldAt = u(leadMs + 150);
  const reboundAt = u(leadMs + 310);

  // Three-beat choreography locked to the coin timeline:
  // (1) quick upward coin-flick → (2) taut braced lock-on & pre-ignition freeze → (3) hard kickback & squash rebound.
  const recoil = swayEl.animate(
    [
      {
        offset: 0,
        transform: `translate(${(-direction * 4.5).toFixed(1)}px, 3.6px) rotate(${(-direction * 6.0).toFixed(1)}deg) scale(1.03, 0.96)`,
      },
      {
        offset: flickPeakAt,
        transform: `translate(${(direction * 3.0).toFixed(1)}px, -4.2px) rotate(${(-direction * 8.2).toFixed(1)}deg) scale(0.95, 1.07)`,
      },
      {
        offset: lockSettleAt,
        transform: `translate(${(direction * 2.0).toFixed(1)}px, 2.2px) rotate(${(-direction * 3.4).toFixed(1)}deg) scale(1.03, 0.97)`,
      },
      {
        offset: freezeAt,
        transform: `translate(${(direction * 2.2).toFixed(1)}px, 2.8px) rotate(${(-direction * 4.2).toFixed(1)}deg) scale(1.045, 0.955)`,
      },
      {
        offset: igniteAt,
        transform: `translate(${(direction * 2.2).toFixed(1)}px, 2.8px) rotate(${(-direction * 4.2).toFixed(1)}deg) scale(1.045, 0.955)`,
      },
      {
        offset: recoilPeakAt,
        transform: `translate(${(-direction * 13.5).toFixed(1)}px, -1.6px) rotate(${(-direction * 11.4).toFixed(1)}deg) scale(0.89, 1.11)`,
      },
      {
        offset: recoilHoldAt,
        transform: `translate(${(-direction * 8.5).toFixed(1)}px, 2.2px) rotate(${(-direction * 6.2).toFixed(1)}deg) scale(1.06, 0.94)`,
      },
      {
        offset: reboundAt,
        transform: `translate(${(-direction * 2.8).toFixed(1)}px, 0.8px) rotate(${(-direction * 1.8).toFixed(1)}deg) scale(1.02, 0.98)`,
      },
      {
        offset: 1,
        transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)',
      },
    ],
    {
      duration: totalMs,
      easing: 'linear',
      fill: 'none',
    },
  );
  trackAnimation(burstAnimations, recoil);
  animateShadow(
    burstAnimations,
    'shadow-railgun',
    shadowFrames([
      { at: 0, x: -direction * 4.0, scaleX: 1.05, opacity: 0.94 },
      { at: flickPeakAt, x: direction * 2.6, scaleX: 0.88, opacity: 0.72 },
      { at: lockSettleAt, x: direction * 1.8, scaleX: 1.05, opacity: 0.96 },
      { at: igniteAt, x: direction * 1.8, scaleX: 1.06, opacity: 0.98 },
      { at: recoilPeakAt, x: -direction * 12.0, scaleX: 0.9, opacity: 0.82 },
      { at: recoilHoldAt, x: -direction * 7.5, scaleX: 1.1, opacity: 1 },
      { at: reboundAt, x: -direction * 2.2, scaleX: 1.03, opacity: 0.96 },
      { at: 1 },
    ]),
    { duration: totalMs, easing: 'linear', fill: 'none' },
  );
  recoil.finished.then(
    () => {
      if (burstAnimations.includes(recoil)) cancelBurstRecoil();
    },
    () => {},
  );
}

function playSquealRecoil(direction: number, durationMs: number): void {
  cancelBurstRecoil();
  const totalMs = Math.max(480, Math.min(3600, Math.round(durationMs)));
  const igniteFrac = Math.min(0.14, Math.max(0.065, (totalMs / 1000) * 0.1)) / (totalMs / 1000);
  const echoFrac = 0.82;
  const frames: Keyframe[] = [
    {
      offset: 0,
      transform: `translate(${(-direction * 4.2).toFixed(1)}px, -2.6px) rotate(${(-direction * 6.8).toFixed(1)}deg) scale(1.055, 1.045)`,
    },
    {
      offset: Math.min(0.11, igniteFrac * 0.78),
      transform: `translate(${(-direction * 6.2).toFixed(1)}px, -4.4px) rotate(${(-direction * 9.8).toFixed(1)}deg) scale(1.08, 1.06)`,
    },
    {
      offset: Math.min(0.18, igniteFrac + 0.045),
      transform: `translate(${(direction * 3.8).toFixed(1)}px, 1.4px) rotate(${(-direction * 4.6).toFixed(1)}deg) scale(0.95, 1.08)`,
    },
  ];
  const shadowList: ShadowPose[] = [
    { at: 0, x: -direction * 3.5, scaleX: 1.08, opacity: 0.9 },
    { at: Math.min(0.11, igniteFrac * 0.78), x: -direction * 5.2, scaleX: 1.12, opacity: 0.86 },
    { at: Math.min(0.18, igniteFrac + 0.045), x: direction * 3.2, scaleX: 0.96, opacity: 0.98 },
  ];

  // Rhythmic scream-recoil pulses synchronized with the traveling Sonic Wave fronts.
  const pulseStart = Math.min(0.22, igniteFrac + 0.08);
  const pulseSteps = 6;
  for (let i = 0; i < pulseSteps; i += 1) {
    const f = pulseStart + ((echoFrac - pulseStart) * i) / (pulseSteps - 1);
    const kick = i % 2 === 0 ? 1 : 0.62;
    const dx = -direction * (4.4 + 2.8 * kick);
    const dy = (i % 2 === 0 ? -2.2 : 1.2) * kick;
    const rot = -direction * (7.2 + 3.4 * kick);
    const sx = i % 2 === 0 ? 1.06 : 0.98;
    const sy = i % 2 === 0 ? 0.97 : 1.06;
    frames.push({
      offset: Number(f.toFixed(3)),
      transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
    });
    shadowList.push({
      at: Number(f.toFixed(3)),
      x: dx * 0.82,
      scaleX: sx > 1 ? 1.06 : 0.98,
      opacity: i % 2 === 0 ? 0.9 : 0.96,
    });
  }

  frames.push(
    {
      offset: 0.91,
      transform: `translate(${(-direction * 2.0).toFixed(1)}px, 0.8px) rotate(${(-direction * 2.2).toFixed(1)}deg) scale(1.02, 0.99)`,
    },
    {
      offset: 1,
      transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)',
    },
  );
  shadowList.push(
    { at: 0.91, x: -direction * 1.6, scaleX: 1.03, opacity: 0.96 },
    { at: 1 },
  );

  petEl.classList.add('lp-squeal-blast');
  const recoil = swayEl.animate(frames, {
    duration: totalMs,
    easing: 'linear',
    fill: 'none',
  });
  trackAnimation(burstAnimations, recoil);
  animateShadow(burstAnimations, 'shadow-squeal', shadowFrames(shadowList), {
    duration: totalMs,
    easing: 'linear',
    fill: 'none',
  });
  recoil.finished.then(
    () => {
      petEl.classList.remove('lp-squeal-blast');
      if (burstAnimations.includes(recoil)) cancelBurstRecoil();
    },
    () => {
      petEl.classList.remove('lp-squeal-blast');
    },
  );
}

function playFireworkLaunch(direction: number): void {
  cancelBurstRecoil();
  const hop = swayEl.animate(
    [
      { offset: 0, transform: 'translate(0px, 3px) rotate(0deg) scale(1.06, 0.92)' },
      {
        offset: 0.22,
        transform: `translate(${(direction * 3.5).toFixed(1)}px, -11px) rotate(${(direction * 5).toFixed(1)}deg) scale(0.93, 1.09)`,
      },
      {
        offset: 0.52,
        transform: `translate(${(direction * 1.5).toFixed(1)}px, 2px) rotate(${(-direction * 2).toFixed(1)}deg) scale(1.04, 0.96)`,
      },
      { offset: 0.78, transform: 'translate(0px, -2px) rotate(0.8deg) scale(0.99, 1.015)' },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
    ],
    { duration: 500, easing: 'cubic-bezier(0.22, 0.75, 0.3, 1)', fill: 'none' },
  );
  trackAnimation(burstAnimations, hop);
  animateShadow(
    burstAnimations,
    'shadow-firework',
    shadowFrames([
      { at: 0, scaleX: 1.08, opacity: 1 },
      { at: 0.22, scaleX: 0.74, opacity: 0.58 },
      { at: 0.52, scaleX: 1.05, opacity: 0.96 },
      { at: 0.78, scaleX: 0.96, opacity: 0.92 },
      { at: 1 },
    ]),
    { duration: 500, easing: 'linear', fill: 'none' },
  );
  hop.finished.then(
    () => {
      if (burstAnimations.includes(hop)) cancelBurstRecoil();
    },
    () => {},
  );
}

function playLaserRecoil(direction: number): void {
  cancelBurstRecoil();
  const recoil = swayEl.animate(
    [
      { offset: 0, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
      {
        offset: 0.14,
        transform: `translate(${(-direction * 5).toFixed(1)}px, -2px) rotate(${(-direction * 7).toFixed(1)}deg) scale(0.95, 1.06)`,
      },
      {
        offset: 0.45,
        transform: `translate(${(-direction * 3).toFixed(1)}px, 1px) rotate(${(-direction * 4).toFixed(1)}deg) scale(1.03, 0.97)`,
      },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
    ],
    { duration: 360, easing: 'cubic-bezier(0.2, 0.75, 0.3, 1)', fill: 'none' },
  );
  trackAnimation(burstAnimations, recoil);
  recoil.finished.then(
    () => {
      if (burstAnimations.includes(recoil)) cancelBurstRecoil();
    },
    () => {},
  );
}

function stopSonicFlightSpin(): void {
  if (sonicHandoffTimer !== null) {
    window.clearTimeout(sonicHandoffTimer);
    sonicHandoffTimer = null;
  }
  if (sonicFlightRaf !== null) {
    window.cancelAnimationFrame(sonicFlightRaf);
    sonicFlightRaf = null;
  }
  sonicFlightLastTs = 0;
  petEl.classList.remove('flight-sonic');
  petEl.style.removeProperty('--sonic-glow');
  if (!charging) swayEl.style.removeProperty('transform');
}

function tickSonicFlightSpin(now: number): void {
  sonicFlightRaf = null;
  if (!petEl.classList.contains('flight-sonic')) return;
  const dt = sonicFlightLastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (now - sonicFlightLastTs) / 1000));
  sonicFlightLastTs = now;
  if (sonicFlightPhase === 'return') {
    const u = Math.min(1, Math.max(0, (now - sonicReturnStartTs) / 280));
    const ease = 1 - Math.pow(1 - u, 3);
    const angle = sonicReturnStartAngle + (sonicReturnEndAngle - sonicReturnStartAngle) * ease;
    const scale = 0.9 + 0.1 * ease;
    sonicFlightAngle = angle;
    swayEl.style.transform = `rotate(${angle.toFixed(4)}rad) scale(${scale.toFixed(3)})`;
  } else {
    sonicFlightOmega += (sonicFlightTargetOmega - sonicFlightOmega) * Math.min(1, dt * 16);
    sonicFlightAngle += sonicFlightOmega * dt;
    swayEl.style.transform = `rotate(${sonicFlightAngle.toFixed(4)}rad) scale(0.9)`;
  }
  sonicFlightRaf = window.requestAnimationFrame(tickSonicFlightSpin);
}

function startSonicFlightSpin(initialAngle: number, initialOmega: number, glow: number): void {
  if (sonicFlightRaf !== null) {
    window.cancelAnimationFrame(sonicFlightRaf);
    sonicFlightRaf = null;
  }
  sonicFlightAngle = initialAngle;
  sonicFlightOmega = initialOmega;
  sonicFlightTargetOmega = initialOmega;
  sonicFlightPhase = 'fly';
  sonicFlightLastTs = 0;
  petEl.classList.add('flight-sonic');
  petEl.style.setProperty('--sonic-glow', Math.min(1, Math.max(0.12, glow)).toFixed(3));
  swayEl.style.transform = `rotate(${sonicFlightAngle.toFixed(4)}rad) scale(0.9)`;
  sonicFlightRaf = window.requestAnimationFrame(tickSonicFlightSpin);
}

function playNetRecoil(direction: number): void {
  cancelBurstRecoil();
  const whip = swayEl.animate(
    [
      {
        offset: 0,
        transform: `translate(${(-direction * 4.5).toFixed(1)}px, 2.5px) rotate(${(-direction * 7).toFixed(1)}deg) scale(1.03, 0.96)`,
      },
      {
        offset: 0.24,
        transform: `translate(${(direction * 8.5).toFixed(1)}px, -5.5px) rotate(${(direction * 9.5).toFixed(1)}deg) scale(0.94, 1.07)`,
      },
      {
        offset: 0.56,
        transform: `translate(${(-direction * 2.4).toFixed(1)}px, 1.8px) rotate(${(-direction * 2.8).toFixed(1)}deg) scale(1.03, 0.97)`,
      },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
    ],
    { duration: 380, easing: 'cubic-bezier(0.22, 0.78, 0.3, 1)', fill: 'none' },
  );
  trackAnimation(burstAnimations, whip);
  whip.finished.then(
    () => {
      if (burstAnimations.includes(whip)) cancelBurstRecoil();
    },
    () => {},
  );
}

function playPurpleRecoil(direction: number): void {
  cancelBurstRecoil();
  const recoil = swayEl.animate(
    [
      { offset: 0, transform: 'translate(0px, -6px) rotate(0deg) scale(1.04, 1.04)' },
      {
        offset: 0.12,
        transform: `translate(${(direction * 4).toFixed(1)}px, -2px) rotate(${(direction * 4).toFixed(1)}deg) scale(0.92, 1.08)`,
      },
      {
        offset: 0.24,
        transform: `translate(${(-direction * 14).toFixed(1)}px, -1px) rotate(${(-direction * 11).toFixed(1)}deg) scale(0.9, 1.1)`,
      },
      {
        offset: 0.52,
        transform: `translate(${(-direction * 7).toFixed(1)}px, 2px) rotate(${(-direction * 5).toFixed(1)}deg) scale(1.05, 0.95)`,
      },
      { offset: 1, transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
    ],
    { duration: 540, easing: 'cubic-bezier(0.18, 0.72, 0.3, 1)', fill: 'none' },
  );
  trackAnimation(burstAnimations, recoil);
  recoil.finished.then(
    () => {
      if (burstAnimations.includes(recoil)) cancelBurstRecoil();
    },
    () => {},
  );
}

/** Release while charging: burst keeps old auto-fire; purple requires full incantation; others execute. */
function releaseCharge(): void {
  if (!charging) return;
  if (chargeMode === 'burst') {
    cancelCharge();
    return;
  }
  const mode = chargeMode as LongPressEffectMode;
  const charge = chargeProgress;
  const railgunHoldMs = railgunDurationMsForCharge(railgunDurationMs, charge);
  const target = { x: chargeTarget.x, y: chargeTarget.y };
  if (mode === 'purple' && !purpleChantState(charge).ready) {
    // STRICT GUARD: releasing before 100% chant completion cancels Hollow Purple cleanly.
    cancelCharge();
    const percent = bubbleVoice?.effectGainPercent() ?? 0;
    if (percent > 0) playPurpleCancelSound(percent);
    showPurpleBubble('吟唱中断…', 'cancel', 900);
    randomIdleScheduler.sync();
    return;
  }
  const directional =
    mode === 'fire' ||
    mode === 'firebreath' ||
    mode === 'squeal' ||
    mode === 'railgun' ||
    mode === 'firework' ||
    mode === 'sandevistan' ||
    mode === 'purple' ||
    mode === 'meepo' ||
    mode === 'net';
  const facing = directional ? resolveDirectionalFacing(target.x) : mirrored ? 'right' : 'left';
  const handoffAngle = sonicAngle;
  const handoffOmega =
    Math.abs(sonicChargeSignedOmega) > 0.1
      ? sonicChargeSignedOmega
      : sonicChargeOmega(charge) * (mirrored ? 1 : -1);
  const netHoldMs = Math.min(
    netDurationMs,
    Math.max(800, Math.round(netDurationMs * (0.65 + 0.35 * charge))),
  );
  if (mode !== 'walk') {
    markFxBusy(
      mode === 'sandevistan'
        ? sandevistanDurationMs + 140
        : mode === 'meepo'
          ? meepoDurationMs + 1100
          : mode === 'net'
            ? netHoldMs + 120
          : undefined,
    );
  }
  cancelCharge();
  if (directional && mode !== 'meepo') {
    const holdMs =
      mode === 'fire'
        ? fireDurationMs
        : mode === 'firebreath'
          ? firebreathDurationMs
          : mode === 'squeal'
          ? squealDurationMs
          : mode === 'firework'
            ? fireworkDurationMs
            : mode === 'sandevistan'
              ? sandevistanDurationMs
              : mode === 'purple'
                ? purpleDurationMs
                : mode === 'net'
                  ? netHoldMs
            : railgunHoldMs;
    holdAimFacing(facing, holdMs);
  }
  if (mode === 'sonic') {
    // Carry the exact charge spin angle & speed straight into flight with zero snap frame.
    startSonicFlightSpin(handoffAngle, handoffOmega, Math.max(0.25, charge));
    if (sonicHandoffTimer !== null) window.clearTimeout(sonicHandoffTimer);
    sonicHandoffTimer = window.setTimeout(() => {
      sonicHandoffTimer = null;
      if (flightMode !== 'sonic') stopSonicFlightSpin();
    }, 260);
  }
  if (mode === 'sandevistan') {
    hidePigForSandevistan(sandevistanDurationMs);
  }
  api.awardXp('longPress');
  pulseMusicCloud(1.15);
  api.longPressExecute({ mode, charge: mode === 'purple' ? 1 : charge, facing, target });
  if (
    mode === 'sonic' ||
    mode === 'laser' ||
    mode === 'ram' ||
    mode === 'squeal' ||
    mode === 'railgun' ||
    mode === 'firebreath' ||
    mode === 'firework' ||
    mode === 'sandevistan' ||
    mode === 'purple' ||
    mode === 'net'
  ) {
    const percent = bubbleVoice?.effectGainPercent() ?? 0;
    if (percent > 0) {
      if (mode === 'sonic') {
        playSonicDashSound(sonicDurationMs, charge, percent);
      } else if (mode === 'squeal') playSquealSound(squealDurationMs, percent);
      else if (mode === 'laser') {
        playLaserSound(laserDurationMs, charge, percent);
      } else if (mode === 'ram') {
        if (ramImpactSfxTimer !== null) window.clearTimeout(ramImpactSfxTimer);
        ramImpactSfxTimer = window.setTimeout(() => {
          ramImpactSfxTimer = null;
          const livePercent = bubbleVoice?.effectGainPercent() ?? 0;
          if (livePercent > 0) playRamImpactSound(charge, livePercent);
        }, 120);
      } else if (mode === 'railgun') playRailgunSound(railgunHoldMs, percent);
      else if (mode === 'firework') {
        playFireworkSound(
          fireworkShellSchedule(fireworkCount, charge, fireworkDurationMs),
          charge,
          percent,
        );
      } else if (mode === 'firebreath') playFireSound(firebreathDurationMs, percent);
      else if (mode === 'sandevistan') playSandevistanSound(sandevistanDurationMs, percent, charge);
      else if (mode === 'purple') playPurpleReleaseSound(purpleDurationMs, percent);
      else if (mode === 'net') playNetSound(percent, netHoldMs);
    }
  }
  if (mode === 'blessing') runTransient('tap');
  else if (mode === 'laser') playLaserRecoil(mirrored ? 1 : -1);
  else if (mode === 'squeal') playSquealRecoil(facing === 'right' ? 1 : -1, squealDurationMs);
  else if (mode === 'railgun') {
    playRailgunRecoil(facing === 'right' ? 1 : -1, railgunCoinMs(railgunHoldMs));
  } else if (mode === 'firework') {
    playFireworkLaunch(facing === 'right' ? 1 : -1);
    expressionController?.show('happy', { source: 'auto', durationMs: 1200 });
  } else if (mode === 'purple') {
    // Only burst out "「茈」" right as Hollow Purple fires on release!
    showPurpleBubble(PURPLE_RELEASE_LINE, 'release', 1300);
    playPurpleRecoil(facing === 'right' ? 1 : -1);
  } else if (mode === 'net') {
    playNetRecoil(facing === 'right' ? 1 : -1);
  }
  randomIdleScheduler.sync();
}

/* ---------- Sweet-potato feeding ---------- */

interface FeedPose {
  x: number;
  y: number;
  rot: number;
  sx: number;
  sy: number;
}

// One continuous sway track: waddle to the food (0..520ms), 4 directional bites
// (520..2520ms, nibble jitter along the facing axis like `shake`), hop back (2520..2940ms).
function feedPoseAt(t: number, dir: number, fx: number, fy: number): FeedPose {
  const eatStart = FEED_WALK_MS;
  const eatEnd = FEED_WALK_MS + FEED_EAT_MS;
  if (t < eatStart) {
    const p = t / eatStart;
    return {
      x: dir * FEED_LEAN_X * p,
      y: FEED_LEAN_Y * p + Math.abs(Math.sin(p * Math.PI * 3)) * 2.6 * (1 - p * 0.6),
      rot: Math.sin(p * Math.PI * 3) * 5.5 * dir,
      sx: 1 + Math.sin(p * Math.PI * 6) * 0.015,
      sy: 1 - Math.sin(p * Math.PI * 6) * 0.015,
    };
  }
  if (t < eatEnd) {
    const u = ((t - eatStart) % FEED_BITE_MS) / FEED_BITE_MS;
    const pulse =
      u < 0.25
        ? 1 - Math.pow(1 - u / 0.25, 3)
        : u < 0.72
          ? 1
          : 1 - (() => {
              const q = (u - 0.72) / 0.28;
              return q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
            })();
    let jitter = 0;
    if (u >= 0.25 && u <= 0.72) {
      const v = (u - 0.25) / 0.47;
      jitter = Math.sin(v * Math.PI * 2 * 4) * Math.sin(Math.PI * v);
    }
    return {
      x: dir * FEED_LEAN_X + fx * FEED_LUNGE * pulse + fx * jitter * 2,
      y: FEED_LEAN_Y + fy * FEED_LUNGE * pulse + fy * jitter * 2,
      rot: -dir * 3.2 * pulse + dir * jitter * 2.4,
      sx: 1 - 0.035 * pulse - 0.02 * Math.abs(jitter),
      sy: 1 + 0.028 * pulse + 0.015 * Math.abs(jitter),
    };
  }
  const p = Math.min(1, (t - eatEnd) / FEED_RETURN_MS);
  const e = 1 - Math.pow(1 - p, 3);
  const hop = Math.sin(Math.PI * p);
  return {
    x: dir * FEED_LEAN_X * (1 - e),
    y: FEED_LEAN_Y * (1 - e) - hop * 6,
    rot: -dir * 4 * hop,
    sx: 1 - 0.035 * hop,
    sy: 1 + 0.06 * hop,
  };
}

function buildFeedFrames(dir: number, fx: number, fy: number): Keyframe[] {
  const frames: Keyframe[] = [];
  const stepMs = 16;
  const count = Math.ceil(FEED_TOTAL_MS / stepMs);
  for (let i = 0; i <= count; i += 1) {
    const t = Math.min(FEED_TOTAL_MS, i * stepMs);
    const pose = feedPoseAt(t, dir, fx, fy);
    frames.push({
      offset: t / FEED_TOTAL_MS,
      transform: `translate(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px) rotate(${pose.rot.toFixed(2)}deg) scale(${pose.sx.toFixed(3)}, ${pose.sy.toFixed(3)})`,
    });
  }
  return frames;
}

// Same timeline as the sway: the shadow follows the pig's sideways lean and hop back,
// swelling slightly on each downward peck and shrinking/fading on the return hop.
function buildFeedShadowFrames(dir: number, fx: number, fy: number): Keyframe[] {
  const frames: Keyframe[] = [];
  const stepMs = 16;
  const count = Math.ceil(FEED_TOTAL_MS / stepMs);
  for (let i = 0; i <= count; i += 1) {
    const t = Math.min(FEED_TOTAL_MS, i * stepMs);
    const pose = feedPoseAt(t, dir, fx, fy);
    const air = Math.min(1, Math.max(0, -pose.y) / 6);
    const press = Math.min(1, Math.max(0, pose.y) / 10);
    frames.push({
      offset: t / FEED_TOTAL_MS,
      transform: `translate(${(pose.x * 0.85).toFixed(2)}px, 0px) scale(${(1 - 0.26 * air + 0.03 * press).toFixed(3)}, ${(1 - 0.06 * air).toFixed(3)})`,
      opacity: (1 - 0.4 * air).toFixed(3),
    });
  }
  return frames;
}

// Food pop-in, then one visible shrink step per chomp, vanishing on the last bite.
function buildFoodFrames(): Keyframe[] {
  const frames: Keyframe[] = [];
  const push = (tMs: number, transform: string, opacity: number): void => {
    const offset = Math.min(1, Math.max(0, tMs / FEED_TOTAL_MS));
    const last = frames[frames.length - 1];
    if (last && offset <= (last.offset as number)) return;
    frames.push({ offset, transform, opacity });
  };
  push(0, 'scale(0.25) translateY(8px) rotate(-14deg)', 0);
  push(140, 'scale(1.1) translateY(-2px) rotate(5deg)', 1);
  push(230, 'scale(1) translateY(0) rotate(0deg)', 1);
  for (let k = 0; k < FEED_BITE_COUNT; k += 1) {
    const chompAt = FEED_WALK_MS + (k + FEED_CHOMP_U) * FEED_BITE_MS;
    const before = 1 - k / FEED_BITE_COUNT;
    const after = 1 - (k + 1) / FEED_BITE_COUNT;
    const wobble = k % 2 === 0 ? 6 : -6;
    push(chompAt - 90, `scale(${(before * 1.05).toFixed(3)}) rotate(${wobble}deg)`, 1);
    push(chompAt, `scale(${Math.max(0.08, after * 0.94).toFixed(3)}) rotate(${-wobble}deg)`, 1);
    if (k === FEED_BITE_COUNT - 1) {
      push(chompAt + 70, 'scale(0.03) rotate(8deg)', 0);
    } else {
      push(chompAt + 90, `scale(${after.toFixed(3)}) rotate(0deg)`, 1);
    }
  }
  push(FEED_TOTAL_MS, 'scale(0.03) rotate(8deg)', 0);
  return frames;
}

function pickCrumbToken(tokens: readonly CrumbToken[]): CrumbToken {
  let total = 0;
  for (const tok of tokens) total += tok.weight;
  let r = Math.random() * total;
  for (const tok of tokens) {
    r -= tok.weight;
    if (r <= 0) return tok;
  }
  return tokens[tokens.length - 1];
}

function spawnCrumbs(dir: number, food: FoodId): void {
  const mouthX = mirrored ? 220 - FEED_MOUTH_X : FEED_MOUTH_X;
  const mouthY = FEED_MOUTH_Y;
  const spec = FOOD_META[food].crumbs;
  // Slightly tighter emission cone for soft foods, wider crisp fan for juicy/crunchy foods.
  const isJuicy = food === 'watermelon' || food === 'apple';
  for (let i = 0; i < spec.perBite; i += 1) {
    const token = pickCrumbToken(spec.tokens);
    const crumb = document.createElement('span');
    const size = token.sizes[Math.floor(Math.random() * token.sizes.length)];
    crumb.className = `crumb ${token.shape} ${size}`;
    crumb.style.background = token.color;
    crumb.style.opacity = '0'; // stay invisible during stagger delay
    const baseOpacity = token.opacity ?? 1;
    // Tight cluster right at the bite contact point so crumbs visibly burst out of the food.
    const x0 = mouthX + dir * 2 + (Math.random() - 0.5) * 9;
    const y0 = mouthY + 1 + (Math.random() - 0.5) * 7;
    crumb.style.left = `${x0.toFixed(1)}px`;
    crumb.style.top = `${y0.toFixed(1)}px`;
    fxEl.appendChild(crumb);
    feedCrumbs.push(crumb);

    // Core crumbs pop instantly (0ms), follow-up specks stagger naturally over ~90ms for a rich crunch shower.
    const delay = i < 3 ? 0 : Math.round(((i - 2) / spec.perBite) * 86 + Math.random() * 18);

    // Polar directional burst: ~78% spray outward/upward away from the snout, ~22% short dribble.
    const dribbleStart = spec.perBite - Math.max(3, Math.round(spec.perBite * 0.22));
    const dribble = i >= dribbleStart && Math.random() < 0.78;
    let vx0: number;
    let vy0: number;
    if (dribble) {
      vx0 = dir * (8 + Math.random() * 24) + (Math.random() - 0.5) * 14;
      vy0 = -(18 + Math.random() * 34);
    } else {
      const coneSpread = isJuicy ? 1.18 : 0.96; // radians around upward-outward axis
      const baseAngle = Math.PI * 0.34; // ~61° up from horizontal outward
      const angle = baseAngle + (Math.random() - 0.5) * coneSpread;
      const spdMin = Math.hypot(spec.speedMin, spec.vyMin * 0.85);
      const spdMax = Math.hypot(spec.speedMax, spec.vyMax * 0.95);
      const speed = spdMin + Math.random() * (spdMax - spdMin);
      vx0 = dir * Math.cos(angle) * speed + (Math.random() - 0.5) * spec.spreadX * 0.35;
      vy0 = -Math.sin(angle) * speed;
    }

    const dur = spec.durMin + Math.random() * (spec.durMax - spec.durMin);
    const spin0 = (Math.random() * 2 - 1) * spec.spinMax;
    const isDrop = token.shape === 'drop';
    const frames: Keyframe[] = [];
    const steps = 16;
    let simX = x0;
    let simY = y0;
    let vx = vx0;
    let vy = vy0;
    let angle = 0;
    let spin = spin0;
    let bounced = false;
    const dt = dur / 1000 / steps;
    for (let s = 0; s <= steps; s += 1) {
      const p = s / steps;
      let hitNow = false;
      if (s > 0) {
        simX += vx * dt;
        vy += spec.gravity * dt;
        simY += vy * dt;
        angle += spin * dt;
        if (simY >= CRUMB_GROUND_Y) {
          simY = CRUMB_GROUND_Y;
          if (!bounced && spec.bounce > 0.05 && Math.abs(vy) > 40) {
            vy = -Math.abs(vy) * spec.bounce;
            vx *= 0.68;
            spin *= 0.55;
            bounced = true;
            hitNow = true;
          } else {
            vy = 0;
            vx *= 0.5;
            spin *= 0.3;
          }
        }
        simX = Math.min(211, Math.max(3, simX));
      }

      // Scale life-cycle: juicy pop-in -> stretch (for droplets) -> bounce squash -> shrink fade-out.
      let sx = 1;
      let sy = 1;
      let opacity = baseOpacity;
      if (p === 0) {
        sx = 0.28;
        sy = 0.28;
        opacity = 0;
      } else if (p < 0.1) {
        const k = p / 0.1;
        const pop = 0.28 + 0.9 * Math.sin(k * Math.PI * 0.5); // peak ~1.18
        sx = isDrop ? pop * 0.86 : pop;
        sy = isDrop ? pop * 1.18 : pop;
        opacity = baseOpacity * Math.min(1, k * 1.4);
      } else if (p < 0.22) {
        const k = (p - 0.1) / 0.12;
        const settle = 1.18 - 0.18 * k;
        sx = isDrop ? settle * (0.86 + 0.14 * k) : settle;
        sy = isDrop ? settle * (1.18 - 0.18 * k) : settle;
      } else if (hitNow) {
        sx = 1.24;
        sy = 0.72;
      }
      if (p > 0.64) {
        const fade = Math.max(0, 1 - (p - 0.64) / 0.36);
        opacity = baseOpacity * fade;
        const shrink = 0.42 + 0.58 * fade;
        sx *= shrink;
        sy *= shrink;
      }

      frames.push({
        offset: p,
        transform: `translate(${(simX - x0).toFixed(1)}px, ${(simY - y0).toFixed(1)}px) rotate(${angle.toFixed(0)}deg) scale(${sx.toFixed(2)}, ${sy.toFixed(2)})`,
        opacity,
      });
    }
    const anim = trackAnimation(
      feedAnimations,
      crumb.animate(frames, { duration: dur, delay, easing: 'linear', fill: 'none' }),
    );
    anim.finished.then(
      () => {
        crumb.remove();
        const idx = feedCrumbs.indexOf(crumb);
        if (idx >= 0) feedCrumbs.splice(idx, 1);
      },
      () => {
        // Cancelled with the feed; cancelFeed removes the element.
      },
    );
  }
}

function cancelFeed(completed = false): void {
  feedToken += 1;
  for (const timer of feedTimers) window.clearTimeout(timer);
  feedTimers = [];
  cancelAnimations(feedAnimations);
  for (const crumb of feedCrumbs) crumb.remove();
  feedCrumbs = [];
  foodEl.hidden = true;
  foodEl.classList.remove('left', 'right');
  foodEl.innerHTML = '';
  const completedDragKind = feedDragKind;
  feedDragKind = undefined;
  const wasFeeding = feeding;
  feeding = false;
  if (completed) {
    api.awardXp('feed');
    bubbleVoice?.trigger('feed', completedDragKind, { skipVoice: true });
    bubbleVoice?.playAuxSound('burp', [0.94, 1.06]);
    pulseMusicCloud(0.75);
    petEvents.emit('feedComplete', { dragKind: completedDragKind });
  } else if (wasFeeding) {
    bubbleVoice?.stopVoice();
  }
  updateTitleBubble();
  const done = feedDone;
  feedDone = null;
  done?.(completed);
  randomIdleScheduler.sync();
}

function startFeed(food: FoodId, dragKind?: 'text' | 'image'): Promise<boolean> {
  cancelFeed();
  // Warm the shared AudioContext during the walk-up so the first chomp keeps its attack envelope.
  bubbleVoice?.primeAudio();
  feeding = true;
  feedDragKind = dragKind;
  randomIdleScheduler.sync();
  updateTitleBubble();
  const token = feedToken;
  const dir = mirrored ? 1 : -1;
  const fx = FACE_X * dir;
  const fy = FACE_Y;
  const meta = FOOD_META[food];
  foodEl.innerHTML = renderFoodSvg(food, 'desk');
  foodEl.style.width = `${meta.deskWidth}px`;
  foodEl.style.height = `${meta.deskHeight}px`;
  const leftUnmirrored = meta.deskRightAnchor - meta.deskWidth;
  foodEl.style.left = `${mirrored ? 220 - leftUnmirrored - meta.deskWidth : leftUnmirrored}px`;
  foodEl.style.top = `${meta.deskBottomAnchor - meta.deskHeight}px`;
  foodEl.classList.add(mirrored ? 'right' : 'left');
  foodEl.hidden = false;
  trackAnimation(
    feedAnimations,
    swayEl.animate(buildFeedFrames(dir, fx, fy), { duration: FEED_TOTAL_MS, easing: 'linear', fill: 'none' }),
  );
  animateShadow(
    feedAnimations,
    'shadow-feed',
    buildFeedShadowFrames(dir, fx, fy),
    { duration: FEED_TOTAL_MS, easing: 'linear', fill: 'none' },
  );
  trackAnimation(
    feedAnimations,
    // Hold the final opacity:0 frame after the animation ends; with fill:'none' the food
    // snaps back to its visible base style for the ~20ms before cancelFeed hides it.
    foodEl.animate(buildFoodFrames(), { duration: FEED_TOTAL_MS, easing: 'linear', fill: 'forwards' }),
  );
  for (let k = 0; k < FEED_BITE_COUNT; k += 1) {
    const chompAt = FEED_WALK_MS + (k + FEED_CHOMP_U) * FEED_BITE_MS;
    feedTimers.push(
      window.setTimeout(() => {
        if (token !== feedToken || !feeding) return;
        spawnCrumbs(dir, food);
        // Play crisp apple-crunch chew audio on every bite with playful per-bite pitch variation.
        bubbleVoice?.playClipOnly('munch', [0.88, 1.12]);
      }, chompAt),
    );
  }
  feedTimers.push(
    window.setTimeout(() => {
      if (token !== feedToken) return;
      cancelFeed(true);
      scheduleIdleWalk();
    }, FEED_TOTAL_MS + 20),
  );
  const { promise, resolve } = Promise.withResolvers<boolean>();
  feedDone = resolve;
  return promise;
}

/** Drag-and-drop feeding: dropped selection feeds one of the existing food sprites. */
function startDragFeed(payload: DragFeedPayload): void {
  // Pick consistently from the original food set, so dragging text/image uses the same
  // sprites and crumb/crunch animations as chooser feeding (no custom morsel card).
  let hash = payload.kind === 'image' ? 2166136261 : 5381;
  const source = payload.kind === 'image' ? payload.dataUrl : payload.text;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const food = FOOD_IDS[(hash >>> 0) % FOOD_IDS.length];
  handleFeedCommand(food, payload.kind);
}

function expandFromDockImmediately(): void {
  if (!edgeDocked) return;
  skipNextExpandMotion = true;
  api.expandPet();
}

function handleFeedCommand(food: FeedFoodChoice, dragKind?: 'text' | 'image'): void {
  const resolved: FoodId =
    food === 'random'
      ? FOOD_IDS[Math.floor(Math.random() * FOOD_IDS.length)]
      : food;
  if (!(FOOD_IDS as readonly string[]).includes(resolved)) return;
  expandFromDockImmediately();
  cancelActionSequence();
  if (sleeping) {
    api.wake();
    applySleeping(false);
  }
  clearTransient(); // cancels charge, transient, burst recoil and any in-progress feed
  if (dancing) applyDancing(false);
  interruptWalk();
  void startFeed(resolved, dragKind);
  scheduleIdleWalk();
}

function removeOverlay(): void {
  stopOverlayShadow();
  if (overlayEl) {
    // Release decoded animated bitmap frames promptly instead of waiting for GC.
    overlayEl.removeAttribute('src');
    overlayEl.remove();
    overlayEl = null;
  }
  for (const cls of [...petEl.classList]) {
    if (cls.startsWith('action-')) petEl.classList.remove(cls);
  }
  expressionController?.setBlockers({ rasterOverlay: false });
}

/** Swap the looping lying-gray pose in as the persistent dead state (fall chains here). */
function beginDead(): void {
  clearTransientTimer();
  actionToken += 1;
  const token = actionToken;
  transient = 'dead';
  const img = new Image();
  img.className = 'sprite overlay wide-overlay';
  img.alt = '';
  img.draggable = false;
  img.src = freshOverlaySrc(OVERLAY_SRC.dead, token);
  const reveal = (): void => {
    if (token !== actionToken || transient !== 'dead') return;
    const previous = overlayEl;
    overlayEl = img;
    breatheEl.appendChild(img);
    petEl.classList.remove('action-fall');
    petEl.classList.add('action-dead');
    expressionController?.setBlockers({ rasterOverlay: true });
    startOverlayShadow('dead', 1);
    previous?.remove();
  };
  void img.decode().then(reveal, reveal);
}

function clearTransientTimer(): void {
  if (transientTimer !== null) {
    window.clearTimeout(transientTimer);
    transientTimer = null;
  }
}

function clearSpinState(): void {
  swayEl.classList.remove('spin', 'spin-reverse', 'boing');
  swayEl.style.removeProperty('animation-duration');
  swayEl.style.removeProperty('animation-iteration-count');
  stopPulseShadow();
}

function clearTransient(): void {
  cancelIntroCues();
  rhythm?.suspend();
  musicHooves?.suspend();
  actionToken += 1; // invalidates an overlay frame still decoding
  clearTransientTimer();
  stopHoofTaps();
  stopShake();
  stopHop();
  stopHeart();
  stopSun();
  clearAimFacing();
  cancelCharge();
  cancelBurstRecoil();
  cancelFeed();
  clearSpinState();
  stopOverlayShadow();
  stopTap();
  if (transient !== null) {
    transient = null;
    removeOverlay();
  }
  updateTitleBubble();
  settleTransient();
  randomIdleScheduler.sync();
}

function runTransient(name: TransientAction, roundsOverride?: number): void {
  if (edgeExpandSide !== null) finishEdgeExpand(false);
  // Re-triggering hop mid-flight extends the running animation instead of snapping back to the ground.
  if (name === 'hop' && transient === 'hop' && activeHop && activeHop.anim.playState === 'running') {
    const addRounds = roundsOverride ?? roundsFor(name);
    const total = Math.min(ACTION_ROUND_MAX * 4, activeHop.totalIterations + addRounds);
    if (total > activeHop.totalIterations) {
      activeHop.totalIterations = total;
      activeHop.anim.effect?.updateTiming({ iterations: total });
      activeHop.shadow.effect?.updateTiming({ iterations: total });
      clearTransientTimer();
      const elapsed = Number(activeHop.anim.currentTime ?? 0);
      const remaining = Math.max(0, total * HOP_CYCLE_MS - elapsed);
      transientTimer = window.setTimeout(activeHop.finish, remaining + 140);
    }
    return;
  }
  clearTransient();
  if (dancing) applyDancing(false);
  interruptWalk();
  transient = name;
  rhythm?.suspend();
  musicHooves?.suspend();
  randomIdleScheduler.sync();
  updateTitleBubble();
  if (name === 'roll') bubbleVoice?.trigger('roll');
  pulseMusicCloud(cloudReactionStrength(name));

  let hopParts: { sway: Animation; shadow: Animation } | null = null;
  let deferredOverlayReveal = false;
  const delay = actionDuration(name, roundsOverride);
  const finishToken = actionToken + (name in OVERLAY_SRC ? 1 : 0);
  const finishTransient = (): void => {
    if (transientTimer !== null) {
      window.clearTimeout(transientTimer);
      transientTimer = null;
    }
    if (transient !== name || actionToken !== finishToken) return;
    if (name === 'fall') {
      stopShake();
      clearSpinState();
      beginDead();
      settleTransient();
      return;
    }
    transient = null;
    stopTap();
    stopShake();
    stopHop();
    stopHeart();
    stopSun();
    clearSpinState();
    removeOverlay();
    if (name === 'spin' || name === 'spinReverse' || name === 'hang') {
      expressionController?.show('dizzy', { source: 'auto', durationMs: 1600 });
    }
    updateTitleBubble();
    settleTransient();
    randomIdleScheduler.sync();
  };
  if (name === 'bounce') {
    clearSpinState();
    void swayEl.offsetWidth; // restart the Q-bounce on repeated triggers
    swayEl.classList.add('boing');
    startBounceShadow();
  } else if (name === 'spin' || name === 'spinReverse') {
    // Pure rotation around the pig centre; repeat per round instead of slowing one turn.
    clearSpinState();
    const rounds = roundsFor(name);
    swayEl.style.animationDuration = `${SPIN_CYCLE_MS / 1000}s`;
    swayEl.style.animationIterationCount = String(rounds);
    void swayEl.offsetWidth;
    swayEl.classList.add(name === 'spin' ? 'spin' : 'spin-reverse');
    startSpinShadow(rounds);
  } else if (name === 'hop') {
    hopParts = startHop(roundsOverride ?? roundsFor(name));
  } else if (name === 'heart') {
    startHeart(roundsFor(name));
  } else if (name === 'sun') {
    startSun();
  } else if (name === 'shake' || name === 'tremble') {
    startShake(name, roundsOverride ?? roundsFor(name));
  } else if (name === 'tap') {
    startTap(roundsOverride ?? roundsFor(name));
  } else {
    // Decode a fresh copy of the cached animation first, then swap it in over the SVG.
    // Hiding the SVG before the first frame is ready shows a blank frame (the "flash");
    // a fresh element also restarts the clip from frame 0.
    // Start transientTimer ONLY after reveal() attaches the decoded image so decode latency
    // never truncates the final round (e.g. `ram` losing its 4th lunge).
    deferredOverlayReveal = true;
    actionToken += 1;
    const token = actionToken;
    const rounds = roundsOverride ?? roundsFor(name);
    const tailBufferMs = name === 'ram' ? RAM_TAIL_BUFFER_MS : 0;
    const img = new Image();
    img.className = `sprite overlay ${WIDE_ACTIONS[name] ? 'wide-overlay' : 'roll-overlay'}`;
    img.alt = '';
    img.draggable = false;
    img.src = freshOverlaySrc(OVERLAY_SRC[name], token);
    const reveal = (): void => {
      if (token !== actionToken || transient !== name) return;
      overlayEl?.remove();
      overlayEl = img;
      breatheEl.appendChild(img);
      petEl.classList.add(`action-${name}`);
      expressionController?.setBlockers({ rasterOverlay: true });
      startOverlayShadow(name, rounds);
      if (delay > 0) {
        transientTimer = window.setTimeout(finishTransient, delay + tailBufferMs);
      }
    };
    void img.decode().then(reveal, reveal);
  }

  if (delay <= 0) {
    // Persistent pose (dead): let sequence steps wait briefly before moving on.
    window.setTimeout(() => {
      if (transient === name) settleTransient();
    }, 900);
    randomIdleScheduler.sync();
    return;
  }
  if (deferredOverlayReveal) {
    return;
  }
  if (hopParts) {
    // The compositor WAAPI finish event marks the exact last frame; re-triggered hops extend the
    // same animation so the fallback timer is reset inside the extension branch above.
    activeHop = {
      anim: hopParts.sway,
      shadow: hopParts.shadow,
      totalIterations: roundsOverride ?? roundsFor(name),
      finish: finishTransient,
    };
    hopParts.sway.addEventListener('finish', finishTransient, { once: true });
    transientTimer = window.setTimeout(finishTransient, delay + 140);
  } else {
    transientTimer = window.setTimeout(finishTransient, delay);
  }
}

/* ---------- Sleep ---------- */

function wakeFromSleep(): void {
  if (!sleeping) return;
  api.wake();
  applySleeping(false);
}

function applySleeping(next: boolean): void {
  if (sleeping === next) return;
  sleeping = next;
  petEl.classList.toggle('sleeping', next);
  syncDockPresentation();
  if (edgeDocked !== null) {
    if (next) {
      clearDockBubbleTimer();
      clearDockIdleTimer();
      clearDockReaction();
      bubbleVoice?.dismissDockBubble();
    } else {
      syncDockBubbleTimer(true);
      syncDockIdleTimer();
    }
  }
  // Update sleeping blocker BEFORE wake side-effects so wake expressions are never swallowed.
  expressionController?.setBlockers({ sleeping: next });
  if (next) {
    clearHoverBlush();
    cancelActionSequence();
    pairStartedDancing = false;
    clearTransient();
    interruptWalk();
    if (dancing) applyDancing(false);
    petEl.classList.remove('blinking');
    clearLyricBursts();
    bubbleVoice?.trigger('sleep');
  } else {
    bubbleVoice?.trigger('wake');
    petEvents.emit('wake', {});
  }
  scheduleIdleWalk();
  randomIdleScheduler.sync();
  updateTitleBubble();
}

/* ---------- Action abstraction: pet animations, charge, feed, lock screen, combos ---------- */

function waitAbortable(ms: number, signal: AbortSignal): Promise<void> {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  if (signal.aborted) {
    reject(new ActionAbortedError());
    return promise;
  }
  let timer = 0;
  const onAbort = (): void => {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
    reject(new ActionAbortedError());
  };
  timer = window.setTimeout(() => {
    signal.removeEventListener('abort', onAbort);
    resolve();
  }, ms);
  signal.addEventListener('abort', onAbort, { once: true });
  return promise;
}

function clearComboEffects(): void {
  cancelAnimations(comboHeartAnimations);
  for (const el of comboHeartEls) el.remove();
  comboHeartEls.length = 0;
}

function triggerComboEffect(effect: ComboEffect): void {
  if (effect === 'hearts') {
    spawnFloatingHearts(mirrored ? 1 : -1, 1, comboHeartAnimations, comboHeartEls);
    return;
  }
  api.chargeBurst({ mode: resolveBurstMode(), facing: mirrored ? 'right' : 'left' });
}

function launchComboExtras(extras: readonly ComboStepExtra[]): void {
  for (const extra of extras) {
    if (extra.kind === 'fx') {
      triggerComboEffect(extra.effect);
    } else if (extra.kind === 'expression') {
      expressionController?.show(extra.id, {
        source: 'combo',
        durationMs: extra.durationMs,
      });
    } else if (extra.kind === 'bubble') {
      bubbleVoice?.showComboBubble(extra);
    } else if (extra.kind === 'sound') {
      if (extra.id === 'burp') {
        bubbleVoice?.playAuxSound('burp', [0.94, 1.06]);
      } else {
        bubbleVoice?.playClipOnly(extra.id, true);
      }
    }
  }
}

/** Wraps an existing pet animation/FX runner as an awaitable action. */
class PetAnimAction extends BaseAction {
  readonly kind: string;

  constructor(private readonly action: PetAction) {
    super();
    this.kind = `action:${action}`;
  }

  async execute(ctx: ActionContext): Promise<void> {
    if (ctx.signal.aborted) throw new ActionAbortedError();
    if (sleeping) {
      api.wake();
      applySleeping(false);
    }
    if (this.action === 'dance') {
      clearTransient();
      interruptWalk();
      const { promise, resolve } = Promise.withResolvers<void>();
      const onAbort = (): void => {
        applyDancing(false);
        resolve();
      };
      ctx.signal.addEventListener('abort', onAbort, { once: true });
      dancingDone = () => {
        ctx.signal.removeEventListener('abort', onAbort);
        resolve();
      };
      applyDancing(true);
      await promise;
      if (ctx.signal.aborted) throw new ActionAbortedError();
      return;
    }
    const { promise, resolve } = Promise.withResolvers<void>();
    const onAbort = (): void => {
      clearTransient();
      resolve();
    };
    ctx.signal.addEventListener('abort', onAbort, { once: true });
    runTransient(this.action);
    transientDone = () => {
      ctx.signal.removeEventListener('abort', onAbort);
      resolve();
    };
    await promise;
    if (ctx.signal.aborted) throw new ActionAbortedError();
  }

  override cancel(): void {
    if (this.action === 'dance') applyDancing(false);
    else clearTransient();
  }
}

/** Plays the full charge animation automatically, then fires the burst. */
class ChargeAction extends BaseAction {
  readonly kind = 'charge';
  private active = false;

  async execute(ctx: ActionContext): Promise<void> {
    if (ctx.signal.aborted) throw new ActionAbortedError();
    if (sleeping) {
      api.wake();
      applySleeping(false);
    }
    this.active = true;
    const onAbort = (): void => cancelCharge();
    ctx.signal.addEventListener('abort', onAbort, { once: true });
    try {
      const fired = await startCharging(false);
      if (!fired || ctx.signal.aborted) throw new ActionAbortedError();
      await waitAbortable(BURST_RECOIL_MS, ctx.signal);
    } finally {
      ctx.signal.removeEventListener('abort', onAbort);
      this.active = false;
    }
  }

  override cancel(): void {
    if (this.active) cancelCharge();
  }
}

class FeedAction extends BaseAction {
  readonly kind = 'feed';

  constructor(private readonly food: FoodId) {
    super();
  }

  execute(ctx: ActionContext): Promise<void> {
    if (ctx.signal.aborted) return Promise.reject(new ActionAbortedError());
    if (sleeping) {
      api.wake();
      applySleeping(false);
    }
    clearTransient();
    if (dancing) applyDancing(false);
    interruptWalk();
    const onAbort = (): void => cancelFeed(false);
    ctx.signal.addEventListener('abort', onAbort, { once: true });
    return startFeed(this.food).then(
      (completed) => {
        ctx.signal.removeEventListener('abort', onAbort);
        if (!completed || ctx.signal.aborted) throw new ActionAbortedError();
      },
      (error: unknown) => {
        ctx.signal.removeEventListener('abort', onAbort);
        throw error;
      },
    );
  }

  override cancel(): void {
    cancelFeed(false);
  }
}

class LockScreenAction extends BaseAction {
  readonly kind = 'lockScreen';

  async execute(ctx: ActionContext): Promise<void> {
    if (ctx.signal.aborted) throw new ActionAbortedError();
    api.toggleLockScreen();
    await waitAbortable(220, ctx.signal);
  }
}

class WaitAction extends BaseAction {
  readonly kind = 'wait';

  constructor(private readonly durationMs: number) {
    super();
  }

  async execute(ctx: ActionContext): Promise<void> {
    if (ctx.signal.aborted) throw new ActionAbortedError();
    await waitAbortable(this.durationMs, ctx.signal);
  }
}

function createStepAction(step: ComboStep): BaseAction {
  if (step.type === 'action') return new PetAnimAction(step.action);
  if (step.type === 'charge') return new ChargeAction();
  if (step.type === 'feed') {
    const food: FoodId =
      step.food === 'random'
        ? FOOD_IDS[Math.floor(Math.random() * FOOD_IDS.length)]
        : step.food;
    return new FeedAction(food);
  }
  if (step.type === 'wait') return new WaitAction(step.durationMs);
  return new LockScreenAction();
}

function cancelActionSequence(): void {
  sequenceToken += 1;
  const abort = sequenceAbort;
  sequenceAbort = null;
  abort?.abort();
  const sequence = activeSequence;
  activeSequence = null;
  sequence?.cancel();
  clearComboEffects();
  expressionController?.clearSource('combo');
  randomIdleScheduler.sync();
}

async function runActionSteps(steps: ComboStep[]): Promise<void> {
  expandFromDockImmediately();
  cancelActionSequence();
  if (steps.length === 0) return;
  if (steps.some((step) => step.type === 'action')) {
    api.awardXp('action');
    bubbleVoice?.trigger('action');
  }
  const token = sequenceToken;
  const controller = new AbortController();
  sequenceAbort = controller;
  randomIdleScheduler.sync();
  if (sleeping) wakeFromSleep();
  const sequence = new CompositeAction(steps, createStepAction, launchComboExtras);
  activeSequence = sequence;
  try {
    await sequence.execute({ signal: controller.signal });
  } catch (error) {
    if (!(error instanceof ActionAbortedError)) {
      console.error('[actions] sequence failed', error);
    }
  } finally {
    if (sequenceToken === token) {
      activeSequence = null;
      sequenceAbort = null;
    }
    scheduleIdleWalk();
    randomIdleScheduler.sync();
  }
}

/* ---------- Commands from main ---------- */

/** Rhythm bounce only overlays a truly idle pig; every interactive/busy state pauses it. */
function isRhythmIdle(): boolean {
  return (
    !(panelOpen && panelView !== 'settings') &&
    !sleeping &&
    !dancing &&
    transient === null &&
    !introCueActive &&
    !charging &&
    !feeding &&
    !dragStarted &&
    activePointerId === null &&
    chargeHoldTimer === null &&
    burstAnimations.length === 0 &&
    !walking &&
    edgeDocked === null &&
    edgeExpandSide === null &&
    dockEntranceSide === null &&
    sequenceAbort === null &&
    flightMode === null &&
    !idleBlockers.menuOpen &&
    !idleBlockers.lockScreenActive &&
    !dragFeed?.isHovering()
  );
}

function handleActionCommand(action: PetAction): void {
  expandFromDockImmediately();
  cancelActionSequence();
  api.awardXp('action');
  if (action === 'roll') {
    // 翻身台词在 runTransient 中触发，覆盖随机待机与组合路径。
  } else if (action === 'sun') {
    // 太阳专属气泡在 startSun 中必显。
  } else {
    bubbleVoice?.trigger(action === 'wiggle' || action === 'stroll' ? 'walk' : 'action');
  }
  if (sleeping) wakeFromSleep();
  if (action === 'dance') {
    toggleDance();
    return;
  }
  runTransient(action);
  scheduleIdleWalk();
}

function canReactPassively(): boolean {
  return !(
    sleeping ||
    dancing ||
    charging ||
    feeding ||
    dragStarted ||
    activePointerId !== null ||
    flightMode !== null ||
    edgeDocked !== null ||
    edgeExpandSide !== null ||
    dockEntranceSide !== null ||
    sequenceAbort !== null ||
    walking ||
    panelOpen
  );
}

function stopHoofTaps(): void {
  for (const animation of hoofTapAnimations.values()) animation.cancel();
  hoofTapAnimations.clear();
}

function animateHoofTap(hoof: Element | null): void {
  if (!hoof) return;
  hoofTapAnimations.get(hoof)?.cancel();
  const frames: Keyframe[] =
    followKeyboardStyle === 'stomp'
      ? [
          { offset: 0, transform: 'translateY(0)' },
          { offset: 0.32, transform: 'translateY(-5px)' },
          { offset: 0.6, transform: 'translateY(0.8px)' },
          { offset: 0.78, transform: 'translateY(-0.6px)' },
          { offset: 1, transform: 'translateY(0)' },
        ]
      : [
          { offset: 0, transform: 'translateY(0) rotate(0deg)' },
          { offset: 0.3, transform: 'translateY(-4.2px) rotate(11deg)' },
          { offset: 0.55, transform: 'translateY(1px) rotate(-2.5deg) scaleY(0.97)' },
          { offset: 0.74, transform: 'translateY(-0.7px) rotate(1.2deg)' },
          { offset: 1, transform: 'translateY(0) rotate(0deg)' },
        ];
  const animation = hoof.animate(frames, { duration: followKeyboardStyle === 'stomp' ? 200 : 220, easing: 'ease-out', fill: 'none' });
  hoofTapAnimations.set(hoof, animation);
  animation.addEventListener('finish', () => {
    if (hoofTapAnimations.get(hoof) === animation) hoofTapAnimations.delete(hoof);
  });
}

function tapFrontHoof(): void {
  const hoof = nextHoofTap % 2 === 0 ? hoofAEl : hoofBEl;
  nextHoofTap += 1;
  animateHoofTap(hoof);
}

/** Docked keyboard: tap the peek clone's real front hooves with the same style as full mode. */
function tapPeekFrontHoof(): void {
  if (!dockMotionAllowed()) return;
  const pig = edgePeekEl.querySelector('.peek-pig');
  if (!pig) return;
  const hoof = pig.querySelector(nextHoofTap % 2 === 0 ? '.front-hoof-a' : '.front-hoof-b');
  nextHoofTap += 1;
  animateHoofTap(hoof);
}

/** Docked follow-click: the same forward tap lunge as full mode, on the peek clone (mirrors per edge). */
function tapPeekFront(): void {
  if (!dockMotionAllowed() || edgeDocked === null) return;
  const pig = edgePeekEl.querySelector<SVGElement>('.peek-pig');
  if (!pig) return;
  stopDockTap();
  const flip = edgeDocked === 'left' ? -1 : 1;
  const dir = edgeDocked === 'left' ? 1 : -1;
  const animation = pig.animate(buildTapFrames(dir, flip), {
    duration: TAP_MS,
    easing: 'linear',
    fill: 'none',
  });
  animation.id = 'dock-tap';
  animation.finished.catch(() => {});
  dockTapAnim = animation;
  animation.addEventListener('finish', () => {
    if (dockTapAnim === animation) dockTapAnim = null;
  });
}

function runFollowTap(): void {
  if (edgeDocked !== null) {
    if (
      !dockMotionAllowed() ||
      sleeping ||
      windowHidden ||
      document.hidden ||
      panelOpen ||
      dragStarted ||
      activePointerId !== null ||
      idleBlockers.lockScreenActive ||
      edgeExpandSide !== null ||
      dockEntranceSide !== null
    ) {
      return;
    }
    const now = performance.now();
    if (now - lastFollowClickAt < FOLLOW_CLICK_COOLDOWN_MS) return;
    lastFollowClickAt = now;
    tapPeekFront();
    return;
  }
  if (!canReactPassively()) return;
  if (transient !== null && transient !== 'tap') return;
  const now = performance.now();
  if (now - lastFollowClickAt < FOLLOW_CLICK_COOLDOWN_MS) return;
  lastFollowClickAt = now;
  runTransient('tap', 1);
}

const KEYBOARD_BUBBLE_STREAK = 8;
const KEYBOARD_BUBBLE_WINDOW_MS = 5000;
let keyboardBubbleStreak = 0;
let keyboardBubbleWindowStart = 0;
const CTRL_C_BUBBLE_LINE = '又在批量生产碳基slop了';
const CTRL_C_BUBBLE_COOLDOWN_MS = 6000;
let lastCtrlCBubbleAt = 0;
const KEYBOARD_SEQUENCE_TRIGGER = '676767';
const KEYBOARD_SEQUENCE_LINE = '676767676767';
const KEYBOARD_SEQUENCE_COOLDOWN_MS = 10000;
let keyboardSequence = '';
let lastKeyboardSequenceAt = Number.NEGATIVE_INFINITY;

function triggerCtrlCBubble(): void {
  if (!bubbleEnabled) return;
  const now = performance.now();
  if (now - lastCtrlCBubbleAt < CTRL_C_BUBBLE_COOLDOWN_MS) return;
  lastCtrlCBubbleAt = now;
  bubbleVoice?.showSpecialLine(CTRL_C_BUBBLE_LINE, 2400, 'easterEgg');
}

function recordKeyboardSequenceKey(key: '6' | '7'): void {
  keyboardSequence = (keyboardSequence + key).slice(-KEYBOARD_SEQUENCE_TRIGGER.length);
  if (keyboardSequence !== KEYBOARD_SEQUENCE_TRIGGER) return;
  keyboardSequence = '';
  if (!bubbleEnabled) return;
  const now = performance.now();
  if (now - lastKeyboardSequenceAt < KEYBOARD_SEQUENCE_COOLDOWN_MS) return;
  lastKeyboardSequenceAt = now;
  bubbleVoice?.showSpecialLine(KEYBOARD_SEQUENCE_LINE, 2400, 'easterEgg');
}

function noteKeyboardBubblePulse(now: number): void {
  // Only roll the keyboard bubble during sustained typing (8 keys within 5s), not on lone keystrokes.
  if (now - keyboardBubbleWindowStart > KEYBOARD_BUBBLE_WINDOW_MS) {
    keyboardBubbleWindowStart = now;
    keyboardBubbleStreak = 0;
  }
  keyboardBubbleStreak += 1;
  if (keyboardBubbleStreak < KEYBOARD_BUBBLE_STREAK) return;
  keyboardBubbleStreak = 0;
  bubbleVoice?.trigger('keyboard');
}

function runFollowKeyboard(): void {
  if (edgeDocked !== null) {
    if (
      sleeping ||
      panelOpen ||
      dragStarted ||
      activePointerId !== null ||
      edgeExpandSide !== null ||
      dockEntranceSide !== null
    ) {
      return;
    }
    const now = performance.now();
    if (now - lastHoofTapAt < FOLLOW_KEYBOARD_COOLDOWN_MS) return;
    lastHoofTapAt = now;
    tapPeekFrontHoof();
    noteKeyboardBubblePulse(now);
    return;
  }
  if (!canReactPassively() || transient !== null) return;
  const now = performance.now();
  if (now - lastHoofTapAt < FOLLOW_KEYBOARD_COOLDOWN_MS) return;
  lastHoofTapAt = now;
  if (!musicHooves?.isActive()) tapFrontHoof();
  noteKeyboardBubblePulse(now);
}

api.onCommand((command) => {
  if (command.type === 'sleeping') {
    applySleeping(command.sleeping);
  } else if (command.type === 'drop-hover-end') {
    dragFeed?.clearHover();
  } else if (command.type === 'walk-start') {
    stopWalking();
    walking = true;
    rhythm?.suspend();
    musicHooves?.suspend();
    petEl.classList.add('walking', command.direction === 'left' ? 'walk-left' : 'walk-right');
    pulseMusicCloud(0.55);
    bubbleVoice?.trigger('walk');
    updateTitleBubble();
    scheduleIdleWalk();
    randomIdleScheduler.sync();
  } else if (command.type === 'walk-end') {
    stopWalking();
    markAutoBehaviorCooldown();
    if (command.arrived && !sleeping && !dancing && transient === null && activePointerId === null) {
      runTransient('bounce');
    }
    updateTitleBubble();
    scheduleIdleWalk();
  } else if (command.type === 'hover') {
    hoverInside = command.active === true;
    hoverOnPig = command.onPig !== false;
    syncHoverBlush();
    updateTitleBubble();
  } else if (command.type === 'config') {
    actionRounds = { ...command.actionRounds };
    const mirrorChanged = mirrored !== command.mirror;
    mirrored = command.mirror;
    petXp = Number.isFinite(command.petXp) ? Math.max(0, Math.floor(command.petXp)) : 0;
    customTitle = typeof command.customTitle === 'string' ? command.customTitle : '';
    followKeyboardStyle = isFollowKeyboardStyle(command.followKeyboardStyle)
      ? command.followKeyboardStyle
      : FOLLOW_KEYBOARD_STYLE_DEFAULT;
    const wasBubbleEnabled = bubbleEnabled;
    bubbleEnabled = command.bubbleEnabled ?? BUBBLE_ENABLED_DEFAULT;
    if (!bubbleEnabled) clearLyricBursts();
    bubbleVoice?.setConfig({
      bubbleEnabled: command.bubbleEnabled,
      dockBubbleEnabled: command.dockBubbleEnabled !== false,
      bubbleChance: command.bubbleChance,
      bubbleCustomLines: command.bubbleCustomLines,
      bubbleMixBuiltin: command.bubbleMixBuiltin,
      bubbleDisabledMounts: command.bubbleDisabledMounts,
      bubbleDisabledLines: command.bubbleDisabledLines,
      voiceEnabled: command.voiceEnabled,
      sfxEnabled: command.sfxEnabled,
      voiceVolume: command.voiceVolume,
      voiceMuted: command.voiceMuted,
      voiceUrls: command.voiceUrls,
    });
    if (command.voiceMuted || !command.sfxEnabled) {
      if (ramImpactSfxTimer !== null) {
        window.clearTimeout(ramImpactSfxTimer);
        ramImpactSfxTimer = null;
      }
      stopSonicDashSound();
      stopSquealSound();
      stopFireSound();
      stopLaserSound();
      stopRamImpactSound();
      stopRailgunSound();
      stopFireworkSound();
      stopSandevistanSound();
      stopPurpleSound();
      stopMeepoSound();
      stopNetSound();
    }
    if (command.voiceMuted || !command.sfxEnabled || command.voiceVolume <= 0) {
      stopSpecialEventSounds();
    }
    sonicDurationMs = Number.isFinite(command.sonicDurationMs)
      ? Math.min(4000, Math.max(800, command.sonicDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.sonicDurationMs;
    laserDurationMs = Number.isFinite(command.laserDurationMs)
      ? Math.min(1600, Math.max(300, command.laserDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.laserDurationMs;
    squealDurationMs = Number.isFinite(command.squealDurationMs)
      ? Math.min(3000, Math.max(500, command.squealDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.squealDurationMs;
    fireDurationMs = Number.isFinite(command.fireDurationMs)
      ? Math.min(3600, Math.max(600, command.fireDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.fireDurationMs;
    firebreathDurationMs = Number.isFinite(command.firebreathDurationMs)
      ? Math.min(3600, Math.max(600, command.firebreathDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.firebreathDurationMs;
    railgunDurationMs = Number.isFinite(command.railgunDurationMs)
      ? Math.min(4000, Math.max(1200, command.railgunDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.railgunDurationMs;
    fireworkDurationMs = Number.isFinite(command.fireworkDurationMs)
      ? Math.min(4600, Math.max(1600, command.fireworkDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.fireworkDurationMs;
    fireworkCount = Number.isFinite(command.fireworkCount)
      ? Math.min(5, Math.max(1, Math.round(command.fireworkCount)))
      : LONG_PRESS_TUNING_DEFAULTS.fireworkCount;
    sandevistanDurationMs = Number.isFinite(command.sandevistanDurationMs)
      ? Math.min(3600, Math.max(1000, command.sandevistanDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.sandevistanDurationMs;
    purpleDurationMs = Number.isFinite(command.purpleDurationMs)
      ? Math.min(4000, Math.max(1400, command.purpleDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.purpleDurationMs;
    purpleChantMs = Number.isFinite(command.purpleChantMs)
      ? Math.min(4000, Math.max(1600, command.purpleChantMs))
      : LONG_PRESS_TUNING_DEFAULTS.purpleChantMs;
    meepoDurationMs = Number.isFinite(command.meepoDurationMs)
      ? Math.min(3600, Math.max(1000, command.meepoDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.meepoDurationMs;
    meepoClones = Number.isFinite(command.meepoClones)
      ? Math.min(5, Math.max(1, Math.round(command.meepoClones)))
      : LONG_PRESS_TUNING_DEFAULTS.meepoClones;
    netDurationMs = Number.isFinite(command.netDurationMs)
      ? Math.min(3000, Math.max(800, command.netDurationMs))
      : LONG_PRESS_TUNING_DEFAULTS.netDurationMs;
    musicNotes?.setEnabled(command.musicNotes === true);
    musicQuickHover = command.musicQuickHover !== false;
    document.body.classList.toggle('quick-music-hover-hidden', !musicQuickHover);
    quickMusicMode = isQuickMusicMode(command.quickMusicMode)
      ? command.quickMusicMode
      : QUICK_MUSIC_MODE_DEFAULT;
    syncQuickMusicMode();
    musicHeadphonesMode = isMusicHeadphonesMode(command.musicHeadphones)
      ? command.musicHeadphones
      : MUSIC_HEADPHONES_DEFAULT;
    syncHeadphones();
    const accessoryKey = command.accessories.join(',');
    if (lastAccessoryKey !== null && accessoryKey !== lastAccessoryKey) {
      const prevAccessories = lastAccessoryKey ? lastAccessoryKey.split(',') : [];
      const tophatAdded =
        command.accessories.includes('tophat') && !prevAccessories.includes('tophat');
      if (tophatAdded) bubbleVoice?.showSpecialLine('把你挂路灯上', 3000, 'interaction');
      else bubbleVoice?.trigger('accessory');
    }
    lastAccessoryKey = accessoryKey;
    accessoryController?.setManual(command.accessories);
    expressionController?.setEnabled(command.expressionEnabled !== false);
    expressionController?.setDurationOverride(normalizeExpressionDuration(command.expressionDurationMs));
    if (command.levelModifierUnlocked === true) {
      levelModifierUnlocked = true;
    }
    rhythm?.refresh();
    musicHooves?.refresh();
    const nextProgression = progressionFor(petXp, customTitle);
    const nextLevel = nextProgression.level;
    const nextTierIndex = nextProgression.tierIndex;
    if (levelInitialized && nextLevel > lastKnownLevel) {
      const tierRose = nextTierIndex > lastKnownTierIndex;
      const unlockedRetirement =
        tierRose &&
        lastKnownTierIndex < RETIREMENT_TIER_INDEX &&
        nextTierIndex >= RETIREMENT_TIER_INDEX;
      if (unlockedRetirement) {
        bubbleVoice?.showSpecialLine(RETIREMENT_UNLOCK_LINE, undefined, 'milestone');
      } else {
        bubbleVoice?.trigger('levelUp');
      }
      queueProgressionCue(tierRose ? 'tier' : 'level');
      petEvents.emit('levelUp', { level: nextLevel });
    } else if (levelInitialized && nextLevel < lastKnownLevel) {
      expressionController?.show('sweat', { source: 'auto', durationMs: 1500 });
    }
    lastKnownLevel = nextLevel;
    lastKnownTierIndex = nextTierIndex;
    levelInitialized = true;
    const nextLongPressMode = isLongPressMode(command.longPressMode)
      ? command.longPressMode
      : LONG_PRESS_MODE_DEFAULT;
    if (
      nextLongPressMode !== longPressMode &&
      (longPressMode === 'net' || (longPressMode === 'random' && lastRandomLongPressMode === 'net'))
    ) {
      stopNetSound();
    }
    longPressMode = nextLongPressMode;
    longPressPool = normalizeLongPressPool(command.longPressPool);
    chargeBurstMode = command.chargeBurstMode;
    peekScalePercent = Number.isFinite(command.peekScale)
      ? Math.min(EDGE_PEEK_SCALE_MAX, Math.max(EDGE_PEEK_SCALE_MIN, Math.round(command.peekScale)))
      : EDGE_PEEK_SCALE_DEFAULT;
    heartStyle = command.heartStyle;
    heartCount = Math.min(HEART_COUNT_MAX, Math.max(HEART_COUNT_MIN, Math.round(command.heartCount)));
    randomIdleScheduler.setConfig({
      enabled: command.randomIdleEnabled,
      actions: command.randomIdleActions,
      minSec: command.randomIdleMinSec,
      maxSec: command.randomIdleMaxSec,
    });
    randomIdleEnabledSetting = command.randomIdleEnabled === true;
    randomIdleMinSecSetting = Number.isFinite(command.randomIdleMinSec)
      ? command.randomIdleMinSec
      : RANDOM_IDLE_MIN_SEC_DEFAULT;
    randomIdleMaxSecSetting = Number.isFinite(command.randomIdleMaxSec)
      ? command.randomIdleMaxSec
      : RANDOM_IDLE_MAX_SEC_DEFAULT;
    applyStageScale(command.petScale);
    petEl.classList.toggle('mirrored', mirrored);
    document.body.classList.toggle('pet-mirrored', mirrored);
    if (mirrorChanged && (feeding || sequenceAbort !== null)) {
      cancelActionSequence();
      scheduleIdleWalk();
    }
    applyAutoWalk(command.autoWalk);
    randomIdleScheduler.sync();
    const nextDockMotion = command.dockMotionEnabled !== false;
    const nextDockBubble = command.dockBubbleEnabled !== false;
    const dockBubbleEnabledNow = nextDockBubble && !dockBubbleEnabled;
    dockMotionEnabled = nextDockMotion;
    dockBubbleEnabled = nextDockBubble;
    syncDockPresentation();
    if (!dockBubbleEnabled || !bubbleEnabled) {
      clearDockBubbleTimer();
      bubbleVoice?.dismissDockBubble();
    } else {
      syncDockBubbleTimer(edgeDocked !== null && (!wasBubbleEnabled || dockBubbleEnabledNow));
    }
    syncDockIdleTimer();
    updateTitleBubble();
  } else if (command.type === 'idle-blockers') {
    idleBlockers = {
      menuOpen: command.menuOpen === true,
      lockScreenActive: command.lockScreenActive === true,
    };
    if (idleBlockers.menuOpen || idleBlockers.lockScreenActive) {
      rhythm?.suspend();
      musicHooves?.suspend();
    }
    randomIdleScheduler.sync();
    syncDockBubbleTimer();
    syncDockIdleTimer();
    rhythm?.refresh();
    musicHooves?.refresh();
  } else if (command.type === 'action') {
    handleActionCommand(command.action);
  } else if (command.type === 'follow-click') {
    runFollowTap();
  } else if (command.type === 'follow-keyboard') {
    runFollowKeyboard();
    if (command.ctrlC === true) triggerCtrlCBubble();
    else if (command.key === '6' || command.key === '7') recordKeyboardSequenceKey(command.key);
  } else if (command.type === 'feed') {
    handleFeedCommand(command.food);
  } else if (command.type === 'run-steps') {
    void runActionSteps(command.steps);
  } else if (command.type === 'edge-docked') {
    // Startup restore lands straight on the static peek; undocking plays the expand ghost.
    const skipMotion = skipNextExpandMotion;
    skipNextExpandMotion = false;
    applyEdgeDocked(command.side, {
      expandFrom: command.side === null && !skipMotion ? command.from : undefined,
      skipExpandMotion: skipMotion,
    });
  } else if (command.type === 'edge-dock-start') {
    skipNextExpandMotion = false;
    playDockEntrance(command.side);
  } else if (command.type === 'edge-dock-cancel') {
    cancelDockEntrance(false);
  } else if (command.type === 'sonic-bounce') {
    const percent = bubbleVoice?.effectGainPercent() ?? 0;
    if (percent > 0) playSonicBounceSound(command.intensity, percent);
  } else if (command.type === 'long-press-flight') {
    if (sonicHandoffTimer !== null) {
      window.clearTimeout(sonicHandoffTimer);
      sonicHandoffTimer = null;
    }
    const prevMode = flightMode;
    flightMode = command.mode;
    if (command.mode === 'sonic') {
      if (prevMode === 'meepo') {
        stopMeepoSound();
        petEl.classList.remove('flight-meepo', 'flight-meepo-gopher');
        clearAimFacing();
      }
      petEl.classList.remove('flight-ram');
      if (typeof command.glow === 'number' && Number.isFinite(command.glow)) {
        petEl.style.setProperty('--sonic-glow', Math.min(1, Math.max(0.12, command.glow)).toFixed(3));
      }
      if (command.phase === 'return') {
        const twoPi = Math.PI * 2;
        const turns = sonicFlightAngle / twoPi;
        const targetTurns =
          sonicFlightOmega > 3
            ? Math.ceil(turns)
            : sonicFlightOmega < -3
              ? Math.floor(turns)
              : Math.round(turns);
        sonicFlightPhase = 'return';
        sonicReturnStartTs = performance.now();
        sonicReturnStartAngle = sonicFlightAngle;
        sonicReturnEndAngle = targetTurns * twoPi;
      } else {
        sonicFlightPhase = 'fly';
        const nextOmega =
          typeof command.omega === 'number' && Number.isFinite(command.omega)
            ? command.omega
            : sonicFlightTargetOmega || 14;
        if (sonicFlightRaf === null) {
          startSonicFlightSpin(sonicFlightAngle, nextOmega, command.glow ?? 0.5);
        } else {
          sonicFlightTargetOmega = nextOmega;
        }
      }
    } else if (command.mode === 'meepo') {
      stopSonicFlightSpin();
      petEl.classList.remove('flight-ram');
      petEl.classList.add('flight-meepo');
      petEl.classList.toggle('flight-meepo-gopher', command.gopher !== false);
      if (command.facing === 'left' || command.facing === 'right') {
        applyAimFacing(command.facing);
      }
      const percent = bubbleVoice?.effectGainPercent() ?? 0;
      if (command.phase === 'cast' && percent > 0) {
        playMeepoOpeningNetSound(command.openingNetFlightMs ?? 280, percent);
      } else if (command.phase === 'fly' && command.approachMs && command.approachMs > 0 && percent > 0) {
        playMeepoApproachSteps(command.approachMs, percent);
      } else if (command.phase === 'supervise' && percent > 0) {
        const schedule = meepoHitSchedule(
          (command.cloneCount ?? meepoClones) + 1,
          command.charge ?? 1,
          command.fightMs ?? meepoDurationMs,
        );
        playMeepoSound(schedule, percent);
      }
    } else {
      stopSonicFlightSpin();
      if (prevMode === 'meepo') {
        stopMeepoSound();
        petEl.classList.remove('flight-meepo', 'flight-meepo-gopher');
        clearAimFacing();
      }
      petEl.classList.toggle('flight-ram', command.mode === 'ram');
    }
    if (command.mode !== null) lastClickAt = 0;
    if (prevMode !== command.mode) {
      updateTitleBubble();
      scheduleIdleWalk();
      randomIdleScheduler.sync();
    }
  } else if (command.type === 'music') {
    musicAudio?.handleCommand(command.command);
  } else if (command.type === 'preview-voice') {
    if (command.clipId === 'long-squeal') {
      playSquealSound(squealDurationMs, bubbleVoice?.previewVolumePercent() ?? 0);
    } else {
      bubbleVoice?.previewVoice(command.clipId);
    }
  } else if (command.type === 'preview-bubble') {
    bubbleVoice?.previewBubble(command.mount, command.text);
  } else if (command.type === 'special-bubble') {
    bubbleVoice?.showSpecialLine(command.text, command.holdMs ?? 3000, 'easterEgg');
  } else if (command.type === 'track-unlocked') {
    const percent = bubbleVoice?.effectGainPercent() ?? 0;
    if (percent > 0) playTrackUnlockSting(percent);
  } else if (command.type === 'preview-expression') {
    if (!sleeping && !charging && !feeding && !dragStarted && flightMode === null) {
      if (activeSequence || transient !== null) {
        cancelActionSequence();
        clearTransient();
      }
      expressionController?.show(command.expression, {
        source: 'preview',
        durationMs: clampExpressionDuration(command.durationMs, EXPRESSION_PREVIEW_MS),
      });
    }
  } else if (command.type === 'panel') {
    panelOpen = command.open;
    panelView = command.open ? (command.view ?? null) : null;
    if (command.open) {
      bubbleVoice?.dismissBubble();
      clearLyricBursts();
    }
    syncDockBubbleTimer(!command.open);
    syncDockIdleTimer();
    updateTitleBubble();
    rhythm?.refresh();
    musicHooves?.refresh();
    musicNotes?.refresh();
  } else if (command.type === 'window-hidden') {
    windowHidden = command.hidden;
    document.body.classList.toggle('window-hidden', command.hidden);
    if (command.hidden) {
      stopMeepoSound();
      petEl.classList.remove('flight-meepo', 'flight-meepo-gopher');
      stopNetSound();
      clearBlinkTimers();
      clearLyricBursts();
      clearDockBubbleTimer();
      clearDockIdleTimer();
      clearDockReaction();
      bubbleVoice?.dismissDockBubble();
      expressionController?.clearTransient();
      expressionReactions?.reset();
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
    } else {
      scheduleBlink();
      scheduleIdleWalk();
    }
    randomIdleScheduler.sync();
    syncDockBubbleTimer();
    syncDockIdleTimer();
    rhythm?.setWindowHidden(command.hidden);
    musicHooves?.setWindowHidden(command.hidden);
    musicNotes?.setWindowHidden(command.hidden);
  }
});

/* ---------- Click / double-click / multi-click ---------- */

function registerClick(): void {
  const now = performance.now();
  api.awardXp('click');
  bubbleVoice?.trigger('click');
  scheduleIdleWalk();
  const burst = expressionReactions?.recordClick(now);
  if (burst?.protect) {
    lastClickAt = 0;
    pairStartedDancing = false;
    // Run the lightweight SVG action FIRST so any raster/heart-eyes overlay from click 2
    // is cleared before showing the burst expression.
    if (burst.expression === 'angry') {
      runTransient('shake', 1);
      expressionController?.show('angry', { source: 'auto', durationMs: burst.durationMs });
    } else if (burst.expression === 'cry') {
      runTransient('tremble', 1);
      expressionController?.show('cry', { source: 'auto', durationMs: burst.durationMs });
    } else {
      runTransient('bounce');
    }
    return;
  }
  if (lastClickAt !== 0 && now - lastClickAt < DOUBLE_CLICK_MS) {
    lastClickAt = 0;
    const wasDancing = pairStartedDancing;
    pairStartedDancing = false;
    const pool = DOUBLE_CLICK_ACTIONS.filter(
      (action) => action !== lastDoubleClickAction && (!wasDancing || action !== 'dance'),
    );
    const picked =
      pool[Math.floor(Math.random() * pool.length)] ??
      DOUBLE_CLICK_ACTIONS[Math.floor(Math.random() * DOUBLE_CLICK_ACTIONS.length)];
    lastDoubleClickAction = picked;
    if (picked === 'dance') {
      interruptWalk();
      clearTransient();
      applyDancing(true);
    } else {
      runTransient(picked);
    }
    return;
  }
  pairStartedDancing = dancing;
  lastClickAt = now;
  runTransient('bounce');
}

/* ---------- Pointer: drag and drop ---------- */

function sampledSpeed(): number {
  const now = performance.now();
  const recent = dragSamples.filter((s) => now - s.t <= 130);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = Math.max(1, last.t - first.t) / 1000;
  return Math.hypot(last.x - first.x, last.y - first.y) / dt;
}

function onPointerDown(e: PointerEvent): void {
  if (e.button !== 0 || activePointerId !== null) return;
  if (flightMode !== null) return;
  if (!isInsideHit(e.clientX, e.clientY)) return;
  e.preventDefault();
  dragFeed?.clearHover();
  if (dockEntranceSide !== null) cancelDockEntrance();
  if (edgeDocked) {
    if (sleeping) {
      api.wake();
      applySleeping(false);
    }
    activePointerId = e.pointerId;
    dragStarted = false;
    suppressClick = false;
    dockedExpansionPending = true;
    pointerDownAt = { x: e.screenX, y: e.screenY };
    pointerScreen = { x: e.screenX, y: e.screenY };
    dragSamples = [{ t: performance.now(), x: e.screenX, y: e.screenY }];
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // Pointer already released.
    }
    // Clicking the peek exits the dock and pulls the pig out with the peek→full transition.
    api.expandPet();
    updateTitleBubble();
    scheduleIdleWalk();
    return;
  }
  if (sleeping) wakeFromSleep();
  cancelActionSequence();
  cancelFeed(); // a click during feeding cancels it cleanly, then click/hold/drag applies
  stopHoofTaps();
  activePointerId = e.pointerId;
  randomIdleScheduler.sync();
  dragStarted = false;
  suppressClick = false;
  pointerDownAt = { x: e.screenX, y: e.screenY };
  pointerScreen = { x: e.screenX, y: e.screenY };
  dragSamples = [{ t: performance.now(), x: e.screenX, y: e.screenY }];
  updateTitleBubble();
  try {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  } catch {
    // Pointer already released; pointerup/pointercancel will clean up.
  }
  if (chargeHoldTimer !== null) window.clearTimeout(chargeHoldTimer);
  chargeHoldTimer = window.setTimeout(() => {
    chargeHoldTimer = null;
    beginCharge();
  }, CHARGE_HOLD_MS);
  scheduleIdleWalk();
}

function onPointerMove(e: PointerEvent): void {
  if (e.pointerId !== activePointerId) return;
  if (dockedExpansionPending) return;
  pointerScreen = { x: e.screenX, y: e.screenY };
  if (charging) {
    // Charging/aim state never turns into a drag: pointer movement moves the aim target.
    // Use throttled sendAim(false) so high-polling mice never flood main/overlay IPC.
    chargeTarget = { x: e.screenX, y: e.screenY };
    sendAim(false);
    return;
  }
  const now = performance.now();
  if (!dragStarted) {
    const dx = e.screenX - pointerDownAt.x;
    const dy = e.screenY - pointerDownAt.y;
    if (Math.hypot(dx, dy) <= DRAG_THRESHOLD_PX) return;
    dragStarted = true;
    // The expand transition yields to the drag immediately; the window is already full size.
    if (edgeExpandSide !== null) finishEdgeExpand(false);
    rhythm?.suspend();
    musicHooves?.suspend();
    suppressClick = false;
    bubbleVoice?.trigger('drag');
    randomIdleScheduler.sync();
    cancelActionSequence();
    clearTransient(); // also cancels charge / feed / burst recoil
    if (dancing) applyDancing(false);
    interruptWalk();
    petEl.classList.add('dragging');
    clearHoverBlush();
    petEvents.emit('petDragStart', {});
    updateTitleBubble();
    dragSamples = [{ t: now, x: e.screenX, y: e.screenY }];
    // Anchor on the original pointerdown so the window tracks the cursor exactly,
    // without losing the movement that crossed the drag threshold.
    api.dragStart(pointerDownAt.x, pointerDownAt.y);
    api.dragMove(e.screenX, e.screenY);
    return;
  }
  dragSamples.push({ t: now, x: e.screenX, y: e.screenY });
  if (dragSamples.length > 16) dragSamples.shift();
  api.dragMove(e.screenX, e.screenY);
}

function finishPointer(e: PointerEvent, cancelled: boolean): void {
  if (e.pointerId !== activePointerId) return;
  const wasDragging = dragStarted;
  const wasCharging = charging;
  const wasSuppressed = suppressClick;
  activePointerId = null;
  dragStarted = false;
  suppressClick = false;
  updateTitleBubble();
  if (chargeHoldTimer !== null) {
    window.clearTimeout(chargeHoldTimer);
    chargeHoldTimer = null;
  }
  try {
    (e.currentTarget as Element).releasePointerCapture(e.pointerId);
  } catch {
    // Capture already lost.
  }
  if (wasDragging) {
    const speed = cancelled ? 0 : sampledSpeed();
    void api.dragEnd().then(({ docked }) => {
      if (docked) return;
      petEl.classList.remove('dragging');
      if (
        !cancelled &&
        !edgeDocked &&
        dockEntranceSide === null &&
        activePointerId === null &&
        !dragStarted
      ) {
        runTransient(speed > FLING_SPEED_PX_PER_S ? 'spin' : 'bounce');
      }
      scheduleIdleWalk();
    });
    return;
  }
  if (wasCharging) {
    // Long press is never a click. Burst keeps its old release semantics (auto-fired at full,
    // partial release cancels); the new modes execute toward the current aim on release.
    if (cancelled) cancelCharge();
    else releaseCharge();
    scheduleIdleWalk();
    return;
  }
  if (cancelled || wasSuppressed) {
    scheduleIdleWalk();
    return;
  }
  if (edgeDocked) {
    pendingExpandClicks += 1;
    api.expandPet();
    scheduleIdleWalk();
    return;
  }
  if (edgeExpandSide !== null) {
    pendingExpandClicks += 1;
    scheduleIdleWalk();
    return;
  }
  registerClick();
}

for (const surface of [petEl, edgePeekEl]) {
  surface.addEventListener('pointerdown', onPointerDown);
  surface.addEventListener('pointermove', onPointerMove);
  surface.addEventListener('pointerup', (e) => finishPointer(e, false));
  surface.addEventListener('pointercancel', (e) => finishPointer(e, true));
}
// The peek surface hands its capture to petEl while expanding, so only the
// full pet's own lostpointercapture should cancel the gesture.
petEl.addEventListener('lostpointercapture', (e) => finishPointer(e, true));

// With setIgnoreMouseEvents(true, { forward: true }) Chromium still forwards mousemove;
// report entry early so the main process flips the window interactive without waiting for its poll.
// Throttled to 60ms (well inside main's 160ms hint TTL) and avoids forced-layout elementFromPoint().
let lastHoverReportAt = 0;
function isInsideQuickMusic(clientX: number, clientY: number): boolean {
  if (edgeDocked || dockEntranceSide !== null) return false;
  const cx = (window.innerWidth || petWindowPixels(petScalePercent)) / 2;
  const dx = clientX - cx;
  const dy = clientY - 19;
  if (dx * dx + dy * dy <= 23 * 23) return true;
  // Media capsule (~82x26 at top 4px) plus a little slop, matching pet-window hit-testing.
  return Math.abs(dx) <= 42 && clientY >= 0 && clientY <= 36;
}
window.addEventListener('mousemove', (e) => {
  const now = performance.now();
  if (now - lastHoverReportAt < 60) return;
  if (isInsideHit(e.clientX, e.clientY) || isInsideQuickMusic(e.clientX, e.clientY)) {
    lastHoverReportAt = now;
    api.hovered();
  }
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (flightMode !== null) return;
  if (dockEntranceSide !== null) cancelDockEntrance();
  if (edgeDocked) {
    cancelActionSequence();
    pendingExpandMenu = true;
    api.expandPet();
    return;
  }
  if (edgeExpandSide !== null) {
    // A second right-click while the peek is still pulling out cancels the queued menu.
    pendingExpandMenu = !pendingExpandMenu;
    return;
  }
  cancelActionSequence();
  cancelCharge();
  cancelFeed();
  dragFeed?.clearHover();
  if (transient === 'tap') clearTransient();
  if (activePointerId !== null) {
    suppressClick = true;
    return;
  }
  interruptWalk();
  scheduleIdleWalk();
  api.showMenu();
});

window.addEventListener('dragstart', (e) => e.preventDefault());
// Losing focus mid-expand lands the full pig at once and drops deferred click/menu work.
window.addEventListener('blur', () => {
  if (dockEntranceSide !== null) cancelDockEntrance();
  if (edgeExpandSide !== null) finishEdgeExpand(false);
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (dockEntranceSide !== null) {
    cancelDockEntrance();
    return;
  }
  if (edgeExpandSide !== null) finishEdgeExpand(false);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (dockEntranceSide !== null) cancelDockEntrance();
    if (edgeExpandSide !== null) finishEdgeExpand(false);
  }
  randomIdleScheduler.sync();
  syncDockBubbleTimer();
  syncDockIdleTimer();
});
window.addEventListener('pagehide', () => {
  randomIdleScheduler.dispose();
  clearBlinkTimers();
  clearDockBubbleTimer();
  clearDockIdleTimer();
  stopSonicFlightSpin();
  clearFxBusyTimer();
  clearAutoCooldownTimer();
  clearTitleBubbleTimer();
  if (dockEntranceSide !== null) cancelDockEntrance(false);
  musicNotes?.dispose();
  rhythm?.dispose();
  musicHooves?.dispose();
  cancelIntroCues();
  clearLyricTimer();
  clearLyricBursts();
  lyricStack?.dispose();
  clearAimFacing();
  musicAudio?.dispose();
  if (ramImpactSfxTimer !== null) {
    window.clearTimeout(ramImpactSfxTimer);
    ramImpactSfxTimer = null;
  }
  stopSonicDashSound();
  stopSquealSound();
  stopLaserSound();
  stopRamImpactSound();
  stopRailgunSound();
  stopFireworkSound();
  stopSandevistanSound();
  clearSandevistanHide();
  stopPurpleSound();
  stopMeepoSound();
  petEl.classList.remove('flight-meepo', 'flight-meepo-gopher');
  stopNetSound();
  stopSpecialEventSounds();
  clearPurpleBubbleState(false);
  bubbleVoice?.dispose();
  expressionReactions?.dispose();
  petEvents.clear();
  expressionController?.dispose();
});

/* ---------- Boot ---------- */

accessoryController = new AccessoryController(petEl);
expressionController = new ExpressionController(petEl, {
  onActiveChange: (active) => {
    if (active === 'cry') checkHiddenUnlock();
  },
});
expressionReactions = createExpressionReactions(petEvents, expressionController);
musicNotes = new MusicNotes({
  container: fxEl,
  isMirrored: () => mirrored,
  isSleeping: () => sleeping,
  isBlocked: () =>
    (panelOpen && panelView !== 'settings') ||
    charging ||
    dragStarted ||
    activePointerId !== null ||
    edgeDocked !== null ||
    edgeExpandSide !== null ||
    dockEntranceSide !== null ||
    flightMode !== null,
  getAudioTimeMs: () => musicAudio?.getPositionMs() ?? 0,
});
rhythm = new RhythmBounce({
  pet: petEl,
  sway: swayEl,
  shadow: shadowEl,
  getAudioTimeMs: () => musicAudio?.getPositionMs() ?? 0,
  isIdle: isRhythmIdle,
});
musicHooves = new MusicHoofController({
  pet: petEl,
  hoofA: hoofAEl,
  hoofB: hoofBEl,
  getAudioTimeMs: () => musicAudio?.getPositionMs() ?? 0,
  isAllowed: isRhythmIdle,
});
const TRACK_START_EPSILON_MS = 500;
const HARUHIKAGE_LINE = 'なんで「春日影」やったの！？';
const LYRIC_POLL_MS = 60;

function clearLyricTimer(): void {
  if (lyricTimer === null) return;
  window.clearInterval(lyricTimer);
  lyricTimer = null;
}

function clearLyricBursts(): void {
  lyricBurstCursor = createLyricBurstCursor();
  musicCueCursor = createLyricBurstCursor();
  lyricStack?.clear();
}

function tickMusicCues(): void {
  if (!musicIsPlaying || !musicAudio || sleeping || windowHidden || !bubbleEnabled) return;
  const cues = musicBubbleCuesForTrack(currentMusicTrackId);
  if (!cues) return;
  const { cursor, fired } = stepLyricBursts(cues, musicCueCursor, musicAudio.getPositionMs());
  musicCueCursor = cursor;
  for (const cue of fired) {
    bubbleVoice?.showSpecialLine(cue.text, cue.holdMs ?? 2400, 'lyric');
  }
}

function tickLyricBursts(): void {
  if (!musicIsPlaying || !musicAudio || sleeping || windowHidden || !bubbleEnabled) return;
  const trackId = currentMusicTrackId;
  if (!trackId) return;
  const bursts = lyricBurstsForTrack(trackId);
  if (!bursts) return;
  const { cursor, fired } = stepLyricBursts(
    bursts,
    lyricBurstCursor,
    musicAudio.getPositionMs(),
  );
  lyricBurstCursor = cursor;
  for (const burst of fired) {
    lyricStack?.push(burst.text, burst.ttlMs);
  }
}

let musicDropDancing = false;

function stopMusicDropDance(): void {
  if (!musicDropDancing) return;
  musicDropDancing = false;
  if (dancing) applyDancing(false);
}

/** Keep the pig dancing through the current track's drop windows while actually playing. */
function tickMusicDropDance(): void {
  if (!musicIsPlaying || !musicAudio) {
    stopMusicDropDance();
    return;
  }
  const segments = musicDanceSegmentsForTrack(currentMusicTrackId);
  if (!segments) {
    stopMusicDropDance();
    return;
  }
  const pos = musicAudio.getPositionMs();
  const inDrop = segments.some((segment) => pos >= segment.startMs && pos < segment.endMs);
  const allowed = inDrop && !sleeping && !windowHidden && edgeDocked === null && !walking;
  if (!allowed) {
    stopMusicDropDance();
    return;
  }
  if (musicDropDancing) {
    if (!dancing) {
      musicDropDancing = false;
      applyDancing(true);
      musicDropDancing = true;
    }
    return;
  }
  if (dancing || transient !== null || charging || feeding || dragStarted || sequenceAbort !== null) {
    return;
  }
  musicDropDancing = true;
  applyDancing(true);
}

/** Show the lyric line matching the current audio position, holding it until the next line. */
function tickLyrics(force: boolean): void {
  if (!musicIsPlaying || !musicAudio) return;
  const trackId = currentMusicTrackId;
  if (!trackId) return;
  tickLyricBursts();
  tickMusicCues();
  tickMusicDropDance();
  const lines = lyricLinesForTrack(trackId);
  if (!lines) return;
  const idx = activeLyricIndex(lines, musicAudio.getPositionMs());
  if (!force && idx === lyricLineIndex) return;
  lyricLineIndex = idx;
  if (idx < 0) return;
  const line = lines[idx];
  const nextAt = lines[idx + 1]?.atMs ?? Number.POSITIVE_INFINITY;
  const endAt = musicTrackById(trackId).durationMs;
  const naturalHold = Math.min(nextAt, endAt) - line.atMs - 90;
  const holdSource =
    typeof line.holdMs === 'number' && Number.isFinite(line.holdMs) ? line.holdMs : naturalHold;
  const hold = Math.max(900, Math.min(4600, Math.round(holdSource)));
  bubbleVoice?.showSpecialLine(line.text, hold, 'lyric');
}

/** Start/stop lyric polling when playback state or the current track changes. */
function syncLyricsPlayback(playing: boolean, trackId: MusicTrackId | null): void {
  const trackChanged = trackId !== lyricTrackId;
  currentMusicTrackId = trackId;
  lyricTrackId = trackId;
  if (!playing || trackChanged) clearLyricBursts();
  const lines = lyricLinesForTrack(trackId);
  const bursts = lyricBurstsForTrack(trackId);
  const cues = musicBubbleCuesForTrack(trackId);
  const danceSegments = musicDanceSegmentsForTrack(trackId);
  if (playing && (lines || bursts || cues || danceSegments)) {
    if (lyricTimer === null || trackChanged) {
      lyricLineIndex = -1;
      tickLyrics(true);
    }
    if (lyricTimer === null) {
      lyricTimer = window.setInterval(() => tickLyrics(false), LYRIC_POLL_MS);
    }
    return;
  }
  clearLyricTimer();
  lyricLineIndex = -1;
  stopMusicDropDance();
  bubbleVoice?.dismissBubble('lyric');
}

/** The pet may take an automatic intro action only while not asleep/busy (panel open is fine). */
function canStartTrackIntro(): boolean {
  return (
    !sleeping &&
    !dancing &&
    transient === null &&
    !charging &&
    !feeding &&
    !dragStarted &&
    activePointerId === null &&
    chargeHoldTimer === null &&
    burstAnimations.length === 0 &&
    !walking &&
    edgeDocked === null &&
    edgeExpandSide === null &&
    dockEntranceSide === null &&
    sequenceAbort === null &&
    flightMode === null &&
    !idleBlockers.lockScreenActive &&
    !dragFeed?.isHovering()
  );
}

function clearIntroCueTimers(): void {
  for (const timer of introCueTimers) window.clearTimeout(timer);
  introCueTimers = [];
}

let introAutoWearTimer: number | null = null;

function releaseIntroAutoWearHold(): void {
  if (introAutoWearTimer !== null) {
    window.clearTimeout(introAutoWearTimer);
    introAutoWearTimer = null;
  }
  petEl.classList.remove('intro-bare');
  expressionController?.setBlockers({ introBare: false });
  accessoryController?.setMusicAutoSuppressed(false);
}

/** Track intro bare-look window: first 2s of 33 Max Verstappen hides all accessories & expressions. */
function holdIntroAutoWear(trackId: MusicTrackId, holdMs: number): void {
  if (introAutoWearTimer !== null) {
    window.clearTimeout(introAutoWearTimer);
    introAutoWearTimer = null;
  }
  petEl.classList.add('intro-bare');
  expressionController?.setBlockers({ introBare: true });
  accessoryController?.setMusicAutoSuppressed(true);
  introAutoWearTimer = window.setTimeout(() => {
    introAutoWearTimer = null;
    if (currentMusicTrackId === trackId && musicIsPlaying) {
      petEl.classList.remove('intro-bare');
      expressionController?.setBlockers({ introBare: false });
      accessoryController?.setMusicAutoSuppressed(false);
    }
  }, Math.max(300, holdMs));
}

function cancelIntroCues(): void {
  const wasActive = introCueActive;
  introCueToken += 1;
  clearIntroCueTimers();
  introCueActive = false;
  releaseIntroAutoWearHold();
  if (wasActive && transient === 'ram') {
    actionToken += 1;
    clearTransientTimer();
    stopOverlayShadow();
    transient = null;
    removeOverlay();
    updateTitleBubble();
    settleTransient();
    randomIdleScheduler.sync();
    rhythm?.refresh();
    musicHooves?.refresh();
  }
}

function warmRamOverlayAsset(): void {
  if (ramWarmImg) return;
  const img = new Image();
  img.src = OVERLAY_SRC.ram;
  ramWarmImg = img;
}

/**
 * Play a track's opening `ram` sequence aligned to its measured audio onset cues (e.g.
 * `max-verstappen-33` "Tu-tu-du-du" at 60 / 419 / 768 / 1018 ms). Each cue decodes a fresh
 * `ram-pig.webp` resource and only arms its rest/finish timer after `reveal()` mounts the frame,
 * guaranteeing every hit renders cleanly without decode latency clipping the 4th lunge.
 */
function startIntroRamCues(trackId: MusicTrackId, cuesMs: readonly number[]): void {
  clearTransient();
  if (dancing) applyDancing(false);
  interruptWalk();
  rhythm?.suspend();
  musicHooves?.suspend();
  introCueActive = true;
  transient = 'ram';
  holdIntroAutoWear(trackId, 2000);
  const cueToken = (introCueToken += 1);
  let lastRevealAt = 0;

  const isAlive = (): boolean =>
    cueToken === introCueToken &&
    introCueActive &&
    musicIsPlaying &&
    currentMusicTrackId === trackId;

  const finishSequence = (): void => {
    if (cueToken !== introCueToken || !introCueActive) return;
    clearIntroCueTimers();
    introCueActive = false;
    actionToken += 1;
    clearTransientTimer();
    stopOverlayShadow();
    if (transient === 'ram') transient = null;
    removeOverlay();
    updateTitleBubble();
    settleTransient();
    randomIdleScheduler.sync();
    rhythm?.refresh();
    musicHooves?.refresh();
  };

  const triggerCue = (index: number): void => {
    if (!isAlive()) return;
    actionToken += 1;
    const localToken = actionToken;
    clearTransientTimer();
    const img = new Image();
    img.className = `sprite overlay ${WIDE_ACTIONS.ram ? 'wide-overlay' : 'roll-overlay'}`;
    img.alt = '';
    img.draggable = false;
    img.src = freshOverlaySrc(OVERLAY_SRC.ram, `intro-${cueToken}-${index}-${performance.now().toFixed(0)}`);
    const isLast = index >= cuesMs.length - 1;
    const nextCueMs = isLast ? null : cuesMs[index + 1];
    const gapToNext = nextCueMs !== null ? nextCueMs - cuesMs[index] : null;
    const showDurationMs = isLast
      ? ACTION_MS.ram + RAM_TAIL_BUFFER_MS
      : gapToNext !== null && gapToNext > ACTION_MS.ram + INTRO_RAM_REST_GAP_MS
        ? ACTION_MS.ram + 12
        : null;

    const reveal = (): void => {
      if (!isAlive() || localToken !== actionToken) return;
      lastRevealAt = performance.now();
      overlayEl?.remove();
      overlayEl = img;
      breatheEl.appendChild(img);
      petEl.classList.add('action-ram');
      expressionController?.setBlockers({ rasterOverlay: true });
      startOverlayShadow('ram', 1);

      if (showDurationMs !== null) {
        const t = window.setTimeout(() => {
          if (!isAlive() || localToken !== actionToken) return;
          if (isLast) {
            finishSequence();
          } else {
            // Brief clean return to the idle SVG between well-spaced syllables so every hit counts distinctly.
            stopOverlayShadow();
            removeOverlay();
          }
        }, showDurationMs);
        introCueTimers.push(t);
      }

      if (!isLast && nextCueMs !== null) {
        const livePosMs = musicAudio?.getPositionMs() ?? cuesMs[index];
        const byAudio = Math.max(0, nextCueMs - livePosMs);
        const minWait = Math.max(0, INTRO_RAM_MIN_GAP_MS - (performance.now() - lastRevealAt));
        const waitMs = Math.max(minWait, byAudio);
        const nextTimer = window.setTimeout(() => triggerCue(index + 1), waitMs);
        introCueTimers.push(nextTimer);
      }
    };
    void img.decode().then(reveal, reveal);
  };

  const firstPosMs = musicAudio?.getPositionMs() ?? 0;
  const firstDelay = Math.max(0, cuesMs[0] - firstPosMs);
  updateTitleBubble();
  randomIdleScheduler.sync();
  const firstTimer = window.setTimeout(() => triggerCue(0), firstDelay);
  introCueTimers.push(firstTimer);
}

/** Real playback just started from the very beginning of a track: run its one-shot intro hooks. */
function handleTrackPlaybackStarted(trackId: MusicTrackId): void {
  const positionMs = musicAudio?.getPositionMs() ?? 0;
  if (positionMs > TRACK_START_EPSILON_MS) return;
  if (trackId === 'haruhikage') bubbleVoice?.showSpecialLine(HARUHIKAGE_LINE, undefined, 'easterEgg');
  const intro = musicTrackById(trackId).behavior?.introRounds;
  if (!intro || intro.action !== 'ram' || !Number.isFinite(intro.rounds)) return;
  if (!canStartTrackIntro()) return;
  if (intro.cuesMs && intro.cuesMs.length > 0) {
    startIntroRamCues(trackId, intro.cuesMs);
    return;
  }
  const rounds = Math.max(1, Math.round(intro.rounds));
  runTransient('ram', rounds);
}

musicAudio = new RendererMusicAudio(
  api,
  (playing, trackId) => {
    const startedPlayback = playing && !musicWasPlaying;
    const trackChanged = trackId !== currentMusicTrackId;
    musicWasPlaying = playing;
    if (!playing || trackChanged) {
      cancelIntroCues();
      releaseIntroAutoWearHold();
    }
    if (trackId && musicTrackById(trackId).behavior?.introRounds?.action === 'ram') {
      warmRamOverlayAsset();
    }
    rhythm?.setAudio(playing, trackId);
    musicHooves?.setAudio(playing, trackId);
    musicNotes?.setAudio(playing, trackId);
    musicIsPlaying = playing;
    syncHeadphones();
    accessoryController?.setMusic(playing, trackId);
    syncLyricsPlayback(playing, trackId);
    syncMusicSun(playing, trackId);
    syncMusicCloud(playing, trackId);
    petEl.classList.toggle('music-playing', playing);
    quickMusicEl.classList.toggle('is-playing', playing);
    quickMusicEl.setAttribute('aria-pressed', String(playing));
    const label = playing ? '暂停音乐' : '随机播放一首音乐';
    quickMusicEl.title = label;
    quickMusicEl.setAttribute('aria-label', label);
    if (playing && trackId) {
      if (trackId !== lastMusicTrackId) {
        lastMusicTrackId = trackId;
        bubbleVoice?.trigger('music');
      }
    } else if (!trackId) {
      lastMusicTrackId = null;
    }
    if (startedPlayback && trackId) handleTrackPlaybackStarted(trackId);
  },
  () => {
    cancelIntroCues();
    rhythm?.resync();
    musicHooves?.resync();
    lyricLineIndex = -1;
    clearLyricBursts();
    if (lyricTimer !== null) tickLyrics(true);
  },
  () => {
    expressionController?.show('blue', { source: 'auto', durationMs: 1600 });
  },
);
lyricStack = new LyricStackController(lyricStackEl);
bubbleVoice = new BubbleVoiceController({
  readVoiceAsset: (key) => api.readVoiceAsset(key),
  onBubbleVisibilityChange: (visible) => {
    document.body.classList.toggle('speech-visible', visible);
  },
  onVoiceStart: () => {
    musicAudio?.duck(0.6, 1100);
  },
  onVoiceEnd: () => {
    musicAudio?.unduck();
  },
});
quickMusicEl.addEventListener('click', (event) => {
  event.preventDefault();
  event.stopPropagation();
  api.musicRandom();
  quickMusicEl.classList.remove('is-ping');
  void quickMusicEl.offsetWidth;
  quickMusicEl.classList.add('is-ping');
});
quickMusicEl.addEventListener('animationend', () => quickMusicEl.classList.remove('is-ping'));
quickMusicEl.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  event.stopPropagation();
});
// Media capsule: keep the pet window from concentrating focus on the button and never
// let a capsule click/right-click fall through to the pig's pointer or menu handlers.
quickMediaEl.addEventListener('mousedown', (event) => event.preventDefault());
quickMediaEl.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  event.stopPropagation();
});
for (const action of Object.keys(quickMediaButtons) as MediaKeyAction[]) {
  const button = quickMediaButtons[action];
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    api.mediaKey(action);
    button.classList.remove('is-ping');
    void button.offsetWidth;
    button.classList.add('is-ping');
  });
  button.addEventListener('animationend', () => button.classList.remove('is-ping'));
}
syncQuickMusicMode();

// Warm only the tiny static dead pose; animated GIFs decode on demand to keep idle RAM low.
new Image().src = OVERLAY_SRC.dead;

// Peek/expand SVG clones (~800 nodes) are built lazily on first edge dock/expand.
accessoryController?.refresh();
expressionController?.refresh();
applyStageScale(Math.round(((window.innerWidth || PET_BASE_SIZE) / PET_BASE_SIZE) * 100));
renderTitleBubbleContent();
dragFeed = createDragFeed({
  petEl,
  getMirrored: () => mirrored,
  getDocked: () => edgeDocked !== null,
  getPeekRect: () => {
    if (!edgeDocked) return null;
    const layout = edgePeekLayout(petScalePercent, peekScalePercent, edgeDocked);
    return {
      left: layout.boxX,
      top: layout.boxY,
      width: layout.width,
      height: layout.height,
    };
  },
  getScale: () => stageScale,
  isBlocked: () => activePointerId !== null || dragStarted || charging || flightMode !== null,
  onFeed: (payload) => {
    if (flightMode !== null) return;
    startDragFeed(payload);
  },
  onReject: (reason) => {
    petEvents.emit('feedRejected', { reason });
  },
  onHoverChange: (hovering) => {
    api.dropHover(hovering);
    expressionController?.setHoverDrool(hovering);
  },
  onHoverLeave: () => {
    petEvents.emit('dragHoverLeave', {});
  },
});
scheduleBlink();
scheduleIdleWalk();
randomIdleScheduler.sync();
