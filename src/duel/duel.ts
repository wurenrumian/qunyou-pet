import {
  DUEL_ARENA_WIDTH,
  DUEL_BARRIER_CD_FRAMES,
  DUEL_BARRIER_MAX_CHARGE_FRAMES,
  DUEL_EVADE_RECOVERY_FRAMES,
  DUEL_EVADE_TOTAL_FRAMES,
  DUEL_EVADE_WINDOW_FRAMES,
  DUEL_FRAME_MS,
  DUEL_TOSS_CD_FRAMES,
  DUEL_MARGIN_X,
  DUEL_MAX_HP,
  DUEL_MAX_Y,
  DUEL_MELEE_RANGE,
  DUEL_MIN_Y,
  DUEL_PIG_OFFSET_Y,
  DUEL_TAP_CURSOR_RADIUS,
  duelZoneHitRadius,
  type DuelConfig,
  type DuelDummyMode,
  type DuelFighter,
  type DuelMoveId,
  type DuelPoint,
  type DuelSide,
  type DuelStageId,
  type DuelZone,
  type DuelZoneMode,
} from '../shared/duel/types';
import { recoveryFrames } from '../shared/duel/reactions';
import { type LongPressEffectMode } from '../shared/types';
import { createLongPressFx, type FxCancelHandle, type LongPressFx } from '../overlay/longpress';
import { prewarmSonicPig } from '../overlay/sonic-fx';
import {
  purpleChantState,
  sonicChargeOmega,
  sonicFlightOmega,
  sonicLaunchSpeed,
  sonicSpeedIntensity,
} from '../shared/sonic';
import {
  DUEL_DEFAULT_RANGED_MOVE,
  DUEL_MEEPO_CLONES,
  DUEL_MOVES,
  duelMoveFxDurationMs,
  isMoveActiveFrame,
  isMoveInvulnFrame,
  moveStartupForAction,
  moveTotalFramesForAction,
} from '../shared/duel/moves';
import { DuelEngine } from '../shared/duel/engine';
import {
  DUEL_HOLD_MS,
  DUEL_TAP_MAX_MS,
  DUEL_WHEEL_DEBOUNCE_MS,
  DUEL_WHEEL_MIN_DELTA,
} from '../shared/duel/input';
import { renderBackScene, renderFrontFence, SCENE_H, SCENE_W } from './scene';
import { DuelVfx, type FighterAdvantageVisual } from './vfx';
import { createCourtyardController } from './courtyard';
import { CHALLENGE_TIERS, type SocialCharacterDef } from '../shared/social/roster';
import {
  compilePlayerTraitsFromKeepsakes,
  getKeepsakeById,
  type DuelKeepsakeId,
} from '../shared/duel/keepsakes';
import {
  playDialogueFoley,
  playDuelBarrierAbsorbSfx,
  playDuelBarrierExplodeSfx,
  playDuelBarrierFadeSfx,
  playDuelBarrierInterruptSfx,
  playDuelBarrierOpenSfx,
  playDuelBarrierTickSfx,
  playDuelBlockSfx,
  playDuelCastSfx,
  playDuelEvadeSfx,
  playDuelHitSfx,
  playDuelKoSfx,
  playDuelMeepoApproachSfx,
  playDuelMeepoFightSfx,
  playDuelMoveSfx,
  playDuelDeniedSfx,
  playDuelPurpleCancel,
  playDuelPurpleChant,
  playDuelRamImpactSfx,
  playDuelSonicBounce,
  startDuelChargeSfx,
  stopAllDuelSfx,
  stopDuelChargeSfx,
  stopDuelMoveSfx,
  warmDuelAudioContext,
} from './duel-sfx';
import { createDuelBgmController } from './duel-bgm';
import { createMovesPanelController } from './moves-panel';

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`[duel] missing element #${id}`);
  return node as T;
}

function clampPoint(x: number, y: number): DuelPoint {
  return {
    x: Math.max(DUEL_MARGIN_X, Math.min(DUEL_ARENA_WIDTH - DUEL_MARGIN_X, x)),
    y: Math.max(DUEL_MIN_Y, Math.min(DUEL_MAX_Y, y)),
  };
}

/* ---------- DOM & Canvas refs ---------- */

const arena = byId<HTMLElement>('arena');
const bgCanvas = byId<HTMLCanvasElement>('bgCanvas');
const zoneCanvas = byId<HTMLCanvasElement>('zoneCanvas');
const overlayFxLayer = byId<HTMLElement>('overlayFxLayer');
const fxCanvas = byId<HTMLCanvasElement>('fxCanvas');
const fgCanvas = byId<HTMLCanvasElement>('fgCanvas');

const bgCtx = bgCanvas.getContext('2d')!;
const zoneCtx = zoneCanvas.getContext('2d')!;
const fxCtx = fxCanvas.getContext('2d')!;
const fgCtx = fgCanvas.getContext('2d')!;

const playerEl = byId<HTMLElement>('player');
const dummyEl = byId<HTMLElement>('dummy');
const domainTag = byId<HTMLElement>('domainTag');
const banner = byId<HTMLElement>('banner');
const bannerText = byId<HTMLElement>('bannerText');
const bannerReset = byId<HTMLButtonElement>('bannerReset');
const bannerCourtyard = byId<HTMLButtonElement>('bannerCourtyard');
const courtyardBtn = byId<HTMLButtonElement>('courtyardBtn');
const dummyBubble = byId<HTMLElement>('dummyBubble');
const bossHudBadge = byId<HTMLElement>('bossHudBadge');
const bossIntroBanner = byId<HTMLElement>('bossIntroBanner');
const bossIntroKicker = byId<HTMLElement>('bossIntroKicker');
const bossIntroName = byId<HTMLElement>('bossIntroName');
const bossIntroStage = byId<HTMLElement>('bossIntroStage');
const frameBar = byId<HTMLElement>('frameBar');

const controlsToggle = byId<HTMLButtonElement>('controlsToggle');
const controlsCloseBtn = byId<HTMLButtonElement>('controlsCloseBtn');
const controlsPopover = byId<HTMLElement>('controlsPopover');
const popTabs = byId<HTMLElement>('popTabs');
const popPaneGeneral = byId<HTMLElement>('popPaneGeneral');
const popPanePractice = byId<HTMLElement>('popPanePractice');
const movesBtn = byId<HTMLButtonElement>('movesBtn');
const bgmToggleBtn = byId<HTMLButtonElement>('bgmToggleBtn');
const toggleBgm = byId<HTMLButtonElement>('toggleBgm');
const bgmVolumeRange = byId<HTMLInputElement>('bgmVolumeRange');
const bgmVolumeLabel = byId<HTMLElement>('bgmVolumeLabel');
const bgmTrackName = byId<HTMLElement>('bgmTrackName');
const resetBtn = byId<HTMLButtonElement>('resetBtn');

const playerHpFill = byId<HTMLElement>('playerHpFill');
const playerHpText = byId<HTMLElement>('playerHpText');
const playerHpCard = byId<HTMLElement>('playerHpCard');
const playerKeepsakePips = byId<HTMLElement>('playerKeepsakePips');
const purpleSplitHint = byId<HTMLElement>('purpleSplitHint');
const dummyHpFill = byId<HTMLElement>('dummyHpFill');
const dummyHpText = byId<HTMLElement>('dummyHpText');
const dummyHpCard = byId<HTMLElement>('dummyHpCard');
const cdGuard = byId<HTMLElement>('cdGuard');
const cdEvade = byId<HTMLElement>('cdEvade');

type PigCdKind = 'toss' | 'evade' | 'guard';
const collectPigCds = (root: HTMLElement): Record<PigCdKind, HTMLElement> => ({
  toss: root.querySelector<HTMLElement>('.pig-cd[data-cd="toss"]')!,
  evade: root.querySelector<HTMLElement>('.pig-cd[data-cd="evade"]')!,
  guard: root.querySelector<HTMLElement>('.pig-cd[data-cd="guard"]')!,
});
const playerCds = collectPigCds(playerEl);
const playerChargeFill = playerEl.querySelector<HTMLElement>('.pig-charge-fill');
const dummyCds = collectPigCds(dummyEl);
const dummyChargeFill = dummyEl.querySelector<HTMLElement>('.pig-charge-fill');

/** 猪头顶 CD 圆点：冷却中圆圈按剩余比例向内收缩，归零缩成点并隐藏（投/闪/盾 各自颜色）。 */
function renderPigCds(pips: Record<PigCdKind, HTMLElement>, f: DuelFighter): void {
  const setPip = (kind: PigCdKind, remaining: number, total: number): void => {
    const el = pips[kind];
    const cooling = remaining > 0;
    if (el.hidden === cooling) el.hidden = !cooling;
    if (cooling) el.style.setProperty('--p', Math.max(0, Math.min(1, remaining / Math.max(1, total))).toFixed(3));
  };
  setPip('toss', f.tossCooldown, DUEL_TOSS_CD_FRAMES);
  setPip('evade', f.evadeCooldown, f.evadeCooldownTotal);
  setPip('guard', f.barrierCooldown, DUEL_BARRIER_CD_FRAMES);
}

const dummyModeSeg = byId<HTMLElement>('dummyModeSeg');
const dummyModeDesc = byId<HTMLElement>('dummyModeDesc');
const zoneModeSeg = byId<HTMLElement>('zoneModeSeg');
/** 设置浮层「对手」模式的单行说明（随当前模式切换）。 */
const DUMMY_MODE_DESC: Record<DuelDummyMode, string> = {
  stand: '站着挨打，用来测连招和帧数',
  react: '观察你的蓄力与出招，用屏障或翻滚应对',
  counter: '平时不动，受击后走过来还手一次',
  rush: '一直贴脸，只会轻攻和顶飞',
  duel: '正常对局：会逼近、近战、顶飞，也会远程放招',
  spam: '原地连发长按技能，远距离按住可拖动位置',
  guard: '全程举防，用来测破防',
};
const toggleUseZone = byId<HTMLButtonElement>('toggleUseZone');
const toggleDomain = byId<HTMLButtonElement>('toggleDomain');
const toggleAutoRecover = byId<HTMLButtonElement>('toggleAutoRecover');
const toggleFrameBar = byId<HTMLButtonElement>('toggleFrameBar');
const toggleAura = byId<HTMLButtonElement>('toggleAura');
const toggleTossBar = byId<HTMLButtonElement>('toggleTossBar');
const toggleTutorialBasic = byId<HTMLButtonElement>('toggleTutorialBasic');
const toggleTutorialAdvanced = byId<HTMLButtonElement>('toggleTutorialAdvanced');
const tutorialCard = byId<HTMLElement>('tutorialCard');
const tutorialTitle = byId<HTMLElement>('tutorialTitle');
const tutorialText = byId<HTMLElement>('tutorialText');
const tutorialProgress = byId<HTMLElement>('tutorialProgress');
const tutorialDots = byId<HTMLElement>('tutorialDots');
const tutorialSkip = byId<HTMLButtonElement>('tutorialSkip');

const fbPlayer = {
  move: byId<HTMLElement>('fbPlayerMove'),
  adv: byId<HTMLElement>('fbPlayerAdv'),
  track: byId<HTMLElement>('fbPlayerTrack'),
};
const fbDummy = {
  move: byId<HTMLElement>('fbDummyMove'),
  adv: byId<HTMLElement>('fbDummyAdv'),
  track: byId<HTMLElement>('fbDummyTrack'),
};

/* Clone Noto pig SVG into both fighters. Dummy is already clearly distinguished by its warm straw tint. */
const pigTemplate = byId<HTMLTemplateElement>('pig-template');
for (const el of [playerEl, dummyEl]) {
  const body = el.querySelector('.pig-body');
  body?.appendChild(pigTemplate.content.cloneNode(true));
}
const playerArt = playerEl.querySelector<SVGElement>('.pig-art');
const dummyArt = dummyEl.querySelector<SVGElement>('.pig-art');

/* ---------- Desktop-pet long-press FX integration (zero IPC) ---------- */

const DUEL_FX_UNIT = 124 / 188;
/** 复刻桌面宠物原版长按蓄力时长（普通招式 CHARGE_DURATION_MS=1450，虚式「茈」purpleChantMs=2400）。 */
const DUEL_DEFAULT_CHARGE_MS = 1450;
const DUEL_SONIC_CHARGE_MS = DUEL_DEFAULT_CHARGE_MS;

interface DuelFxSpec {
  mode: LongPressEffectMode;
  chargeMs: number;
  durationMs: number;
  maxBounces: number;
  castClass: string;
  castMs: number;
}

/**
 * 注：lp:sonic 不走 overlay 复制体，改为本体猪亲自翻滚并附带无敌。
 * durationMs 全部对齐原版 LONG_PRESS_TUNING_DEFAULTS（fire 1600 / squeal 1400 / railgun 2200 /
 * sonic 2400 / net 1600 / sandevistan 2000 / purple 2400 / laser 700 / ram 1800 / blessing 2200 /
 * herd 2600 / firework 2800 / meepo 2000）。
 */
const DUEL_LP_FX: Partial<Record<DuelMoveId, DuelFxSpec>> = {
  'lp:fire': { mode: 'firebreath', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 1600, maxBounces: 0, castClass: 'lp-firebreath-cast', castMs: 1600 },
  'lp:candle': { mode: 'fire', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 1600, maxBounces: 0, castClass: 'lp-candle-cast', castMs: 1600 },
  'lp:squeal': { mode: 'squeal', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 1400, maxBounces: 0, castClass: 'lp-squeal-blast', castMs: 1400 },
  'lp:railgun': { mode: 'railgun', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 2200, maxBounces: 0, castClass: 'lp-railgun-cast', castMs: 2200 },
  'lp:net': { mode: 'net', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 1600, maxBounces: 0, castClass: 'lp-net-cast', castMs: 1600 },
  'lp:sandevistan': { mode: 'sandevistan', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 2000, maxBounces: 0, castClass: 'lp-sandevistan-cast', castMs: 2000 },
  'lp:purple': { mode: 'purple', chargeMs: 2400, durationMs: 2400, maxBounces: 0, castClass: 'lp-purple-cast', castMs: 2400 },
  'lp:laser': { mode: 'laser', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 700, maxBounces: 0, castClass: 'lp-laser-cast', castMs: 700 },
  'lp:ram': { mode: 'ram', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 1800, maxBounces: 0, castClass: 'lp-ram-cast', castMs: 1800 },
  'lp:blessing': { mode: 'blessing', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 2200, maxBounces: 0, castClass: 'lp-blessing-cast', castMs: 2200 },
  'lp:herd': { mode: 'herd', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 2600, maxBounces: 0, castClass: 'lp-herd-cast', castMs: 2600 },
  'lp:firework': { mode: 'firework', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 2800, maxBounces: 0, castClass: 'lp-firework-cast', castMs: 2800 },
  'lp:meepo': { mode: 'meepo', chargeMs: DUEL_DEFAULT_CHARGE_MS, durationMs: 2000, maxBounces: 0, castClass: 'lp-meepo-cast', castMs: 2000 },
};

const ALL_CHARGE_CLASSES = [...new Set([...Object.values(DUEL_LP_FX).map((s) => `lp-${s!.mode}`), 'lp-sonic'])];
const ALL_CAST_CLASSES = [...new Set(Object.values(DUEL_LP_FX).map((s) => s!.castClass))];

/* 供 overlayFx / prewarmSonicPig 序列化为独立 SVG 图像使用的纯素猪模板（剔除 .pig-acc 与 .pig-expr，防止外部 CSS 失效时角色配饰/剧场表情叠到战斗特效上） */
const plainPigTemplate = document.createElement('template');
plainPigTemplate.content.appendChild(pigTemplate.content.cloneNode(true));
for (const acc of plainPigTemplate.content.querySelectorAll('.pig-acc, .pig-expr')) {
  acc.remove();
}

let overlayFx: LongPressFx = createLongPressFx(overlayFxLayer, plainPigTemplate);
prewarmSonicPig(plainPigTemplate);
let activeChargeMode: LongPressEffectMode | 'sonic' | null = null;
let sonicChargeAngle = 0;
let purpleChantStep = -1;
const castClassTimers: Record<DuelSide, number | null> = { player: null, dummy: null };
const activeCastFx: Record<DuelSide, { move: DuelMoveId; handle: FxCancelHandle } | null> = { player: null, dummy: null };
const sandeHideTimers: Record<DuelSide, number | null> = { player: null, dummy: null };
const sandeReturnTimers: Record<DuelSide, number | null> = { player: null, dummy: null };

function clearSandevistanHide(side: DuelSide): void {
  if (sandeHideTimers[side] !== null) {
    window.clearTimeout(sandeHideTimers[side]!);
    sandeHideTimers[side] = null;
  }
  if (sandeReturnTimers[side] !== null) {
    window.clearTimeout(sandeReturnTimers[side]!);
    sandeReturnTimers[side] = null;
  }
  const el = side === 'player' ? playerEl : dummyEl;
  el.classList.remove('sandevistan-hidden', 'sandevistan-return');
}

/** 复刻原版 renderer.ts hidePigForSandevistan：整段斯安维斯坦期间隐藏真猪 DOM，结束时播色差落地回身。 */
function hidePigForSandevistan(side: DuelSide, durationMs: number): void {
  clearSandevistanHide(side);
  const el = side === 'player' ? playerEl : dummyEl;
  el.classList.add('sandevistan-hidden');
  sandeHideTimers[side] = window.setTimeout(() => {
    sandeHideTimers[side] = null;
    el.classList.remove('sandevistan-hidden');
    el.classList.add('sandevistan-return');
    sandeReturnTimers[side] = window.setTimeout(() => {
      sandeReturnTimers[side] = null;
      el.classList.remove('sandevistan-return');
    }, 240);
  }, Math.max(200, durationMs - 20));
}


/* ---------- lp:sonic 本体翻滚（复刻原版桌宠：本体绕腹心旋转 + 青色光晕；仅发射/撞墙用原版小冲击环） ---------- */

const sonicSpin: Record<DuelSide, { angle: number; dir: 1 | -1; glow: number }> = {
  player: { angle: 0, dir: 1, glow: 0 },
  dummy: { angle: 0, dir: -1, glow: 0 },
};

function resetSonicSpin(): void {
  for (const side of ['player', 'dummy'] as const) {
    sonicSpin[side].angle = 0;
    sonicSpin[side].glow = 0;
  }
}

/** 复刻原版 renderer 的 flight-sonic：本体旋转 + 速度光晕，回位滑行阶段减速归位。 */
function updateSonicSpin(dt: number): void {
  for (const side of ['player', 'dummy'] as const) {
    const sp = sonicSpin[side];
    const action = engine.state[side].action;
    if (action.kind !== 'attack' || action.move !== 'lp:sonic') {
      sp.glow = 0;
      continue;
    }
    const reserve = action.spinReserve ?? sonicChargeOmega(action.charge ?? 1);
    const speed = Math.hypot(action.vx ?? 0, action.vy ?? 0);
    if (Math.abs(action.vx ?? 0) > 10) sp.dir = (action.vx ?? 0) >= 0 ? 1 : -1;
    if (action.returning) {
      const glideFrames = Math.max(1, Math.round(0.28 * 60));
      const u = Math.min(1, (action.returnFrame ?? 0) / glideFrames);
      sp.angle += sp.dir * sonicFlightOmega(reserve, speed, DUEL_FX_UNIT) * (1 - u) * 0.5 * dt;
      sp.glow = 0.2;
    } else {
      sp.angle += sp.dir * sonicFlightOmega(reserve, speed, DUEL_FX_UNIT) * dt;
      sp.glow = sonicSpeedIntensity(speed);
    }
  }
}

function chargeMsForMove(move: DuelMoveId): number {
  const base = move === 'lp:sonic' ? DUEL_SONIC_CHARGE_MS : (DUEL_LP_FX[move]?.chargeMs ?? DUEL_DEFAULT_CHARGE_MS);
  const mult = engine.state.config.playerTraits?.chargeTimeMultiplier ?? 1;
  return Math.max(400, Math.round(base * mult));
}

function clearPlayerCharging(): void {
  if (activeChargeMode !== null) {
    overlayFx.setAim(null);
    activeChargeMode = null;
  }
  sonicChargeAngle = 0;
  purpleChantStep = -1;
  purpleSplitHint.hidden = true;
  playerEl.classList.remove('charging', ...ALL_CHARGE_CLASSES);
  playerEl.style.setProperty('--charge', '0');
  playerEl.style.setProperty('--sonic-charge-deg', '0deg');
}

function clearCastPose(side: DuelSide): void {
  const timer = castClassTimers[side];
  if (timer !== null) window.clearTimeout(timer);
  castClassTimers[side] = null;
  clearSandevistanHide(side);
  (side === 'player' ? playerEl : dummyEl).classList.remove(...ALL_CAST_CLASSES);
}

function clearCastVisuals(): void {
  for (const side of ['player', 'dummy'] as const) {
    clearCastPose(side);
    impacts[side]?.cancel();
    impacts[side] = null;
  }
  clearPlayerCharging();
}

function applyCastVisual(side: DuelSide, spec: DuelFxSpec): void {
  if (castClassTimers[side] !== null) {
    window.clearTimeout(castClassTimers[side]!);
    castClassTimers[side] = null;
  }
  const el = side === 'player' ? playerEl : dummyEl;
  el.classList.remove(...ALL_CAST_CLASSES);
  el.classList.add(spec.castClass);
  castClassTimers[side] = window.setTimeout(() => {
    castClassTimers[side] = null;
    el.classList.remove(spec.castClass);
  }, spec.castMs);
}

function syncOverlayScale(): void {
  const rect = arena.getBoundingClientRect();
  const sx = rect.width > 0 ? rect.width / SCENE_W : 1;
  const sy = rect.height > 0 ? rect.height / SCENE_H : 1;
  overlayFxLayer.style.transform = `scale(${sx.toFixed(5)}, ${sy.toFixed(5)})`;
}

/* ---------- Canvas DPR scaling & static scene cache ---------- */

const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
let isDark = darkMedia.matches;
let activeStage: DuelStageId = 'backyard';

function sizeCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(SCENE_W * dpr);
  canvas.height = Math.round(SCENE_H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function redrawStaticScene(): void {
  sizeCanvas(bgCanvas, bgCtx);
  sizeCanvas(zoneCanvas, zoneCtx);
  sizeCanvas(fxCanvas, fxCtx);
  sizeCanvas(fgCanvas, fgCtx);
  syncOverlayScale();
  renderBackScene(bgCtx, isDark, activeStage);
  renderFrontFence(fgCtx, isDark);
}

darkMedia.addEventListener('change', (e) => {
  isDark = e.matches;
  redrawStaticScene();
});
window.addEventListener('resize', () => redrawStaticScene());
redrawStaticScene();

/* ---------- engine, VFX & UI state ---------- */

const engine = new DuelEngine();
const vfx = new DuelVfx();
const bgm = createDuelBgmController();
const movesPanel = createMovesPanelController({
  onVisibilityChange: () => syncKeyMove(),
});
let showAura = true;
let showFrameBar = false;
let showOwnTossBar = true;
let shakeTime = 0;
let shakePower = 0;
let dustTimer = 0;
let afterimageTimer = 0;
let prevPlayerPos: DuelPoint = { x: engine.state.player.x, y: engine.state.player.y };
let prevDummyPos: DuelPoint = { x: engine.state.dummy.x, y: engine.state.dummy.y };

function syncBgmUi(): void {
  const st = bgm.getState();
  bgmToggleBtn.setAttribute('aria-pressed', String(st.enabled));
  bgmToggleBtn.classList.toggle('is-muted', !st.enabled);
  bgmToggleBtn.title = st.enabled ? `战斗音乐：${st.trackTitle}（点击静音）` : '战斗音乐已静音（点击开启）';
  toggleBgm.setAttribute('aria-pressed', String(st.enabled));
  toggleBgm.textContent = st.enabled ? '开' : '关';
  bgmVolumeRange.value = String(st.volume);
  bgmVolumeLabel.textContent = `${st.volume}%`;
  bgmTrackName.textContent = st.enabled
    ? `♪ ${st.trackTitle}${st.intensity === 2 ? ' · 认真加速' : ''}`
    : `♪ ${st.trackTitle}（已静音）`;
}

function syncToolbar(): void {
  const cfg = engine.state.config;
  for (const btn of dummyModeSeg.querySelectorAll<HTMLButtonElement>('[data-dummy-mode]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.dummyMode === cfg.dummyMode));
  }
  for (const btn of zoneModeSeg.querySelectorAll<HTMLButtonElement>('[data-zone-mode]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.zoneMode === cfg.zoneMode));
  }
  dummyModeDesc.textContent = DUMMY_MODE_DESC[cfg.dummyMode];
  toggleUseZone.setAttribute('aria-pressed', String(cfg.dummyUseZone));
  toggleDomain.setAttribute('aria-pressed', String(cfg.domain));
  toggleAutoRecover.setAttribute('aria-pressed', String(cfg.autoRecover));
  toggleFrameBar.setAttribute('aria-pressed', String(showFrameBar));
  toggleAura.setAttribute('aria-pressed', String(showAura));
  toggleTossBar.setAttribute('aria-pressed', String(showOwnTossBar));
  frameBar.hidden = !showFrameBar;
  syncBgmUi();
}

function configure(patch: Partial<DuelConfig>): void {
  engine.configure(patch);
  syncToolbar();
}

const closeControlsPopover = (): void => {
  controlsPopover.hidden = true;
  controlsToggle.setAttribute('aria-expanded', 'false');
};

let activePopTab: 'general' | 'practice' = 'general';

const setPopTab = (tab: 'general' | 'practice'): void => {
  activePopTab = tab;
  popPaneGeneral.hidden = tab !== 'general';
  popPanePractice.hidden = tab !== 'practice';
  for (const btn of popTabs.querySelectorAll<HTMLButtonElement>('[data-pop-tab]')) {
    const selected = btn.dataset.popTab === tab;
    btn.classList.toggle('is-active', selected);
    btn.setAttribute('aria-selected', String(selected));
  }
};

popTabs.addEventListener('click', (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-pop-tab]');
  const tab = btn?.dataset.popTab;
  if (tab === 'general' || tab === 'practice') setPopTab(tab);
});

controlsToggle.addEventListener('click', (event) => {
  event.stopPropagation();
  const open = controlsPopover.hidden;
  controlsPopover.hidden = !open;
  controlsToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    setPopTab(activePopTab);
    syncBgmUi();
  }
});
controlsCloseBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  closeControlsPopover();
});
movesBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  closeControlsPopover();
  movesPanel.open();
});
bgmToggleBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  const next = !bgm.getState().enabled;
  bgm.setEnabled(next);
  if (next && !courtyard.isOpen && !courtyard.isDialogueActive) {
    bgm.start(activeStage, phase2Triggered ? 2 : 1);
  }
  syncBgmUi();
});
toggleBgm.addEventListener('click', () => {
  const next = !bgm.getState().enabled;
  bgm.setEnabled(next);
  if (next && !courtyard.isOpen && !courtyard.isDialogueActive) {
    bgm.start(activeStage, phase2Triggered ? 2 : 1);
  }
  syncBgmUi();
});
bgmVolumeRange.addEventListener('input', () => {
  bgm.setVolume(Number(bgmVolumeRange.value));
  syncBgmUi();
});

controlsPopover.addEventListener('mousedown', (event) => event.stopPropagation());
controlsPopover.addEventListener('pointermove', (event) => event.stopPropagation());
arena.addEventListener('mousedown', (event) => {
  const target = event.target as HTMLElement;
  if (!controlsPopover.hidden && !controlsPopover.contains(target) && !controlsToggle.contains(target)) {
    closeControlsPopover();
  }
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !controlsPopover.hidden) {
    event.preventDefault();
    closeControlsPopover();
  }
});
window.addEventListener('beforeunload', () => {
  bgm.dispose();
});

dummyModeSeg.addEventListener('click', (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dummy-mode]');
  const mode = btn?.dataset.dummyMode;
  if (
    mode === 'stand' ||
    mode === 'guard' ||
    mode === 'react' ||
    mode === 'counter' ||
    mode === 'rush' ||
    mode === 'duel' ||
    mode === 'spam'
  ) {
    configure({ dummyMode: mode as DuelDummyMode });
  }
});
zoneModeSeg.addEventListener('click', (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-zone-mode]');
  const mode = btn?.dataset.zoneMode;
  if (mode === 'fixed' || mode === 'random' || mode === 'all') configure({ zoneMode: mode as DuelZoneMode });
});
toggleUseZone.addEventListener('click', () => configure({ dummyUseZone: !engine.state.config.dummyUseZone }));
toggleDomain.addEventListener('click', () => configure({ domain: !engine.state.config.domain }));
toggleAutoRecover.addEventListener('click', () => configure({ autoRecover: !engine.state.config.autoRecover }));
toggleFrameBar.addEventListener('click', () => {
  showFrameBar = !showFrameBar;
  syncToolbar();
});
toggleAura.addEventListener('click', () => {
  showAura = !showAura;
  syncToolbar();
});
toggleTossBar.addEventListener('click', () => {
  showOwnTossBar = !showOwnTossBar;
  syncToolbar();
});
toggleTutorialBasic.addEventListener('click', () => {
  startTutorial('basic');
  controlsPopover.hidden = true;
  controlsToggle.setAttribute('aria-expanded', 'false');
});
toggleTutorialAdvanced.addEventListener('click', () => {
  startTutorial('advanced');
  controlsPopover.hidden = true;
  controlsToggle.setAttribute('aria-expanded', 'false');
});
tutorialSkip.addEventListener('click', () => finishTutorial());
window.addEventListener('qunyou:replay-tutorial', (event) => {
  startTutorial((event as CustomEvent<string>).detail === 'advanced' ? 'advanced' : 'basic');
});

function resetBattle(): void {
  engine.reset();
  vfx.clear();
  resetSonicSpin();
  stopAllDuelSfx();
  clearLeftHold();
  clearCastVisuals();
  activeCastFx.player = null;
  activeCastFx.dummy = null;
  lastCastAim = null;
  lastWheelEvadeAt = -Infinity;
  shakeTime = shakePower = 0;
  arena.style.transform = '';
  overlayFx.setAim(null);
  overlayFx.dispose();
  overlayFxLayer.replaceChildren();
  overlayFx = createLongPressFx(overlayFxLayer, plainPigTemplate);
  prewarmSonicPig(plainPigTemplate);
  banner.hidden = true;
  tutorialResetAnchor();
  frameTrackPeak.player = { kind: '', total: 1 };
  frameTrackPeak.dummy = { kind: '', total: 1 };
  prevPlayerPos = { x: engine.state.player.x, y: engine.state.player.y };
  prevDummyPos = { x: engine.state.dummy.x, y: engine.state.dummy.y };
  if (!courtyard.isOpen && !courtyard.isDialogueActive) {
    bgm.start(activeStage, 1);
    syncBgmUi();
  }
}
resetBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  resetBattle();
});
bannerReset.addEventListener('click', resetBattle);

/* ---------- 前院社交与特色群友猪挑战衔接 ---------- */

let activeCharacter: SocialCharacterDef | null = null;
let activeTier: 1 | 2 | 3 = 1;
let dummyBubbleTimer: ReturnType<typeof setTimeout> | null = null;
let bossIntroTimer: ReturnType<typeof setTimeout> | null = null;
let lowHpBubbleShown = false;
let phase2Triggered = false;

function showDummyBubble(lines?: readonly string[]): void {
  if (!lines || lines.length === 0) return;
  const line = lines[Math.floor(Math.random() * lines.length)];
  dummyBubble.textContent = line;
  dummyBubble.hidden = false;
  if (dummyBubbleTimer) clearTimeout(dummyBubbleTimer);
  dummyBubbleTimer = setTimeout(() => {
    dummyBubble.hidden = true;
    dummyBubbleTimer = null;
  }, 2200);
}

function updateBossHudBadge(): void {
  if (!activeCharacter) {
    bossHudBadge.hidden = true;
    dummyEl.classList.remove('boss-phase2');
    return;
  }
  const tierMeta = CHALLENGE_TIERS.find((t) => t.tier === activeTier) ?? CHALLENGE_TIERS[0];
  bossHudBadge.hidden = false;
  bossHudBadge.style.setProperty('--boss-accent', activeCharacter.accent);
  bossHudBadge.textContent = phase2Triggered
    ? `${activeCharacter.name} · ${tierMeta.label} · 认真`
    : `${activeCharacter.name} · ${tierMeta.label}`;
  bossHudBadge.classList.toggle('phase2', phase2Triggered);
  dummyEl.classList.toggle('boss-phase2', phase2Triggered);
}

const STAGE_RULE_COPY: Record<DuelStageId, string> = {
  backyard: '后院标准场地 · 公平切磋',
  shrine: '⛩ 苍蓝竹林神社 · 清心竹风（双方闪避回充 +20% · 技能区刷新加快）',
  tavern: '🏮 烈焰食肆街 · 炭火旺灶（双方移速 +15% · 定时炭火圈，屏障可吸收！）',
  glade: '✨ 星月魔法林 · 星月魔力（4 技能区并发 · 中场星光泉回血补闪）',
};

function showBossIntro(char: SocialCharacterDef, tier: 1 | 2 | 3): void {
  const tierMeta = CHALLENGE_TIERS.find((t) => t.tier === tier) ?? CHALLENGE_TIERS[0];
  bossIntroBanner.style.setProperty('--boss-accent', char.accent);
  bossIntroKicker.textContent = `${char.title} · ${tierMeta.label}`;
  bossIntroName.textContent = char.name;
  bossIntroStage.textContent = STAGE_RULE_COPY[char.homeZone];
  bossIntroBanner.hidden = false;
  bossIntroBanner.classList.remove('show');
  void bossIntroBanner.offsetWidth;
  bossIntroBanner.classList.add('show');
  if (bossIntroTimer) clearTimeout(bossIntroTimer);
  bossIntroTimer = setTimeout(() => {
    bossIntroBanner.hidden = true;
    bossIntroTimer = null;
  }, 2400);
}

function applyCharacterVisual(char: SocialCharacterDef | null): void {
  const classes = ['char-gojo', 'char-chef', 'char-catpig'] as const;
  const avatar = dummyHpCard.querySelector<HTMLElement>('.hp-avatar');
  for (const cls of classes) {
    dummyEl.classList.remove(cls);
    avatar?.classList.remove(cls);
  }
  if (char) {
    dummyEl.classList.add(`char-${char.id}`);
    avatar?.classList.add(`char-${char.id}`);
    dummyEl.setAttribute('aria-label', char.name);
  } else {
    dummyEl.setAttribute('aria-label', '木桩');
  }
  updateBossHudBadge();
}

function syncPlayerKeepsakes(equipped: readonly DuelKeepsakeId[]): void {
  const traits = compilePlayerTraitsFromKeepsakes(equipped);
  engine.configure({ playerTraits: traits });
  playerKeepsakePips.innerHTML = '';
  if (equipped.length === 0) {
    playerKeepsakePips.hidden = true;
    return;
  }
  playerKeepsakePips.hidden = false;
  for (const id of equipped) {
    const def = getKeepsakeById(id);
    if (!def) continue;
    const pip = document.createElement('span');
    pip.className = 'player-keepsake-pip';
    pip.style.setProperty('--keepsake-accent', def.accent);
    pip.textContent = def.icon;
    pip.title = `${def.name}：${def.description}`;
    playerKeepsakePips.appendChild(pip);
  }
}

const courtyard = createCourtyardController({
  clonePigSvg: () => pigTemplate.content.firstElementChild!.cloneNode(true) as SVGElement,
  onKeepsakesChanged: (equipped) => {
    syncPlayerKeepsakes(equipped);
  },
  onOpenMoves: () => {
    movesPanel.open();
  },
  isExternalModalOpen: () => movesPanel.isOpen,
  onStartPractice: () => {
    activeCharacter = null;
    activeTier = 1;
    activeStage = 'backyard';
    lowHpBubbleShown = false;
    phase2Triggered = false;
    dummyBubble.hidden = true;
    bossIntroBanner.hidden = true;
    applyCharacterVisual(null);
    engine.configure({
      dummyTraits: undefined,
      playerTraits: compilePlayerTraitsFromKeepsakes(courtyard.getEquippedKeepsakes()),
      stage: 'backyard',
    });
    redrawStaticScene();
    resetBattle();
    syncKeyMove();
    tutorialRender();
  },
  onStartChallenge: (char, tier) => {
    activeCharacter = char;
    activeTier = tier;
    activeStage = char.homeZone;
    lowHpBubbleShown = false;
    phase2Triggered = false;
    dummyBubble.hidden = true;
    // Boss 切磋时不叠新手教程卡，避免与 Boss 登场横幅冲突
    tutorialCard.hidden = true;
    applyCharacterVisual(char);
    engine.configure({
      dummyMode: 'duel',
      dummyUseZone: char.id === 'catpig' || char.id === 'chef',
      domain: false,
      autoRecover: false,
      stage: char.homeZone,
      playerTraits: compilePlayerTraitsFromKeepsakes(courtyard.getEquippedKeepsakes()),
      dummyTraits: { ...char.traits, tier },
    });
    redrawStaticScene();
    resetBattle();
    showBossIntro(char, tier);
    showDummyBubble(char.battleBubbles.signature);
    syncKeyMove();
  },
});
syncPlayerKeepsakes(courtyard.getEquippedKeepsakes());

const openCourtyard = (): void => {
  stopAllDuelSfx();
  bgm.stop(0.28);
  closeControlsPopover();
  movesPanel.close();
  courtyard.hideDialogue();
  banner.hidden = true;
  courtyard.open();
  syncBgmUi();
  syncKeyMove();
};
courtyardBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  openCourtyard();
});
bannerCourtyard.addEventListener('click', openCourtyard);
if (new URLSearchParams(window.location.search).get('scene') === 'courtyard') {
  courtyard.open();
} else {
  bgm.start(activeStage, 1);
}

/* ---------- pure-mouse input mapped to logical 1340×760 coords ---------- */

let aimPoint: DuelPoint | null = null;
let lastCastAim: DuelPoint | null = null;
let lastCastCharge = 1;
let lastWheelEvadeAt = -Infinity;
let leftDownAt: number | null = null;
/** 左键按下时的逻辑坐标（长按判定用：区分按在技能区 / 猪 / 空地）。 */
let leftDownPoint: DuelPoint | null = null;
let leftHoldTimer: number | null = null;
let leftHoldFired = false;
/** 长按敌猪在 180ms 到点时正处受击硬直或投技 CD 未结束：投技输入缓冲标记，仍按住时回 idle 首帧补发（松开即取消）。 */
let pendingToss = false;
/** pendingToss 中尚在等投技 CD 归零（CD 预输入）；提前松开时播被拒提示音。 */
let pendingTossCd = false;
/** 蓄力状态：zone 非空 = 技能区招式；zone 为空 = 长按自己猪的默认远程攻击（贴符）。 */
let charging: { move: DuelMoveId; zone: DuelZone | null } | null = null;
let chargeStartedAt: number | null = null;
let chargeDurationMs = DUEL_DEFAULT_CHARGE_MS;
/** 左键按下时是否按在敌方小猪身上（允许近距离直点敌方出 act:tap / act:toss）。 */
let leftDownOnEnemy = false;
/** 地面按下后延迟设移动目的地：静止长按满 180ms 直接蓄力（不先走一步）；短按松开才设目的地。 */
let groundPressPending = false;
/** 技能模式拖木桩定位中（按下木桩拖动改其位置，AI 暂停）。 */
let draggingDummy = false;
let dragDummyOffset = { x: 0, y: 0 };

function resolveManualTarget(origin: DuelPoint, desired: DuelPoint | null, fallbackFacing: 1 | -1): DuelPoint {
  // 蓄力开始即以光标为瞄准点（哪怕光标还停在猪身上、离 origin 很近，也按 origin→光标方向）；
  // 只有完全没有光标位置（或与 origin 重合、无方向）时才退到朝向 240px 的默认点。
  if (desired) {
    const dx = desired.x - origin.x;
    const dy = desired.y - origin.y;
    if (Math.hypot(dx, dy) > 1e-3) return desired;
  }
  return { x: origin.x + fallbackFacing * 240, y: origin.y };
}

function clearLeftHold(): void {
  if (leftHoldTimer !== null) {
    window.clearTimeout(leftHoldTimer);
    leftHoldTimer = null;
  }
  leftDownAt = null;
  leftHoldFired = false;
  pendingToss = false;
  pendingTossCd = false;
  leftDownOnEnemy = false;
  leftDownPoint = null;
  groundPressPending = false;
  if (charging !== null) stopDuelChargeSfx();
  charging = null;
  chargeStartedAt = null;
  engine.setHoldStill(false);
  engine.setPlayerCharge(null);
  clearPlayerCharging();
}

/** 开始蓄力：猪原地站定（蓄力被取消时保留已点地目的地继续走，实际出招后由引擎清除）；瞄准从当前光标起算。 */
function beginCharge(move: DuelMoveId, zone: DuelZone | null): void {
  if (aimPoint === null && leftDownPoint !== null) aimPoint = { ...leftDownPoint };
  charging = { move, zone };
  chargeStartedAt = performance.now();
  chargeDurationMs = chargeMsForMove(move);
  engine.setHoldStill(true);
  engine.setPlayerCharge(move, 0);
  startDuelChargeSfx(chargeDurationMs);
}

function toLogicalPoint(event: MouseEvent): DuelPoint {
  // 全窗场地的视觉震动不应改变瞄准坐标。
  return { x: event.clientX * SCENE_W / window.innerWidth, y: event.clientY * SCENE_H / window.innerHeight };
}

function isHudTarget(target: EventTarget | null): boolean {
  if (courtyard.isOpen || courtyard.isDialogueActive || movesPanel.isOpen) return true;
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('.hud-center, .popover, .banner, .tutorial-card, .courtyard, .story-stage, .dossier-modal, .moves-modal'),
  );
}

arena.addEventListener('pointermove', (event) => {
  if (isHudTarget(event.target)) return;
  const raw = toLogicalPoint(event);
  aimPoint = clampPoint(raw.x, raw.y);
  if (draggingDummy) {
    const p = clampPoint(aimPoint.x + dragDummyOffset.x, aimPoint.y + dragDummyOffset.y);
    engine.state.dummy.x = p.x;
    engine.state.dummy.y = p.y;
  }
});

arena.addEventListener('mousedown', (event) => {
  if (isHudTarget(event.target)) return;
  event.preventDefault();
  const raw = toLogicalPoint(event);
  aimPoint = clampPoint(raw.x, raw.y);
  if (event.button === 0) {
    clearLeftHold();
    leftDownAt = performance.now();
    leftHoldFired = false;
    const point = aimPoint!;
    leftDownPoint = point;
    const s = engine.state;
    leftDownOnEnemy = Math.hypot(point.x - s.dummy.x, point.y - s.dummy.y) <= DUEL_TAP_CURSOR_RADIUS;
    const nearEnemy = Math.hypot(s.player.x - s.dummy.x, s.player.y - s.dummy.y) <= DUEL_MELEE_RANGE;
    // 技能模式拖木桩定位：仅当木桩远离玩家（> 近战范围）时按住木桩才进拖拽（暂停 AI、松开恢复）；
    // 近距离点击/长按木桩照常走攻击手势（点击普攻、长按顶飞打断蓄力），不被拖拽抢走。
    if (s.config.dummyMode === 'spam' && leftDownOnEnemy && !nearEnemy) {
      draggingDummy = true;
      dragDummyOffset = { x: s.dummy.x - point.x, y: s.dummy.y - point.y };
      engine.setDummyDragHold(true);
      leftDownAt = null;
      return;
    }
    // 点地面/自己猪：延迟设目的地（静止长按直接蓄力、不先走）；范围外敌方猪仍立即设目的地（边走近边等蓄力）。
    groundPressPending = !leftDownOnEnemy;
    if (leftDownOnEnemy && !nearEnemy) {
      engine.setMoveTarget(point);
      playDuelMoveSfx();
    }
    leftHoldTimer = window.setTimeout(() => {
      leftHoldTimer = null;
      if (leftDownAt === null || leftHoldFired) return;
      const st = engine.state;
      const actKind = st.player.action.kind;
      const herdAct = st.player.action.kind === 'attack' && st.player.action.move === 'lp:herd';
      if (!herdAct && actKind !== 'idle' && actKind !== 'guard' && actKind !== 'guardPrep') {
        // 长按敌猪 pending 期吃到攻击：缓冲标记，回 idle 首帧补发投技（主循环处理；松开即清）。
        if (leftDownOnEnemy && (actKind === 'hitstun' || actKind === 'blockstun' || actKind === 'knockdown')) pendingToss = true;
        if (groundPressPending) {
          groundPressPending = false;
          engine.setMoveTarget(aimPoint ?? leftDownPoint);
          playDuelMoveSfx();
        }
        return;
      }
      const zoneRadius = duelZoneHitRadius(st.config.zoneMode);
      const inZone = (playerZone: DuelZone): boolean =>
        Math.hypot(playerZone.x - st.player.x, playerZone.y - st.player.y) <= zoneRadius;
      const standingZone = st.zones.find(inZone);
      // 1) 长按敌方猪：站技能区内→蓄该区招式（准星指着敌人即可）；区外近战范围内→顶飞投技；区外远距离→蓄默认远程（贴符）。
      if (leftDownOnEnemy) {
        // 近战范围内长按敌方猪＝顶飞（优先级最高，站在技能区内也不抢手势）。
        if (Math.hypot(st.player.x - st.dummy.x, st.player.y - st.dummy.y) <= DUEL_MELEE_RANGE) {
          leftHoldFired = true;
          lastCastAim = aimPoint ? { ...aimPoint } : null;
          if (st.player.tossCooldown > 0) {
            // CD 预输入：不立即拒掉，缓冲至 CD 归零首帧补发（仍按住时；松开取消并提示）。
            pendingToss = true;
            pendingTossCd = true;
          } else engine.playerHold(lastCastAim, 1, { move: 'act:toss' });
          return;
        }
        if (standingZone) {
          beginCharge(standingZone.move, standingZone);
          return;
        }
        beginCharge(DUEL_DEFAULT_RANGED_MOVE, null);
        return;
      }
      // 2) 非敌方猪的长按：按下点地形决定技能——按下点在技能区内 → 蓄该区招式（站区外按区内地面
      //    长按同样起蓄，松手放招不要求本猪在区内）；否则按脚下地形（自己猪按下时按下点即猪位）：
      //    站区蓄区招，否则蓄默认远程「贴符」。瞄准跟随当前光标，蓄力开始后站定不动。
      const pressPoint = leftDownPoint;
      const pressZone = pressPoint
        ? st.zones.find((z) => Math.hypot(z.x - pressPoint.x, z.y - pressPoint.y) <= zoneRadius)
        : undefined;
      if (pressZone) beginCharge(pressZone.move, pressZone);
      else if (standingZone) beginCharge(standingZone.move, standingZone);
      else beginCharge(DUEL_DEFAULT_RANGED_MOVE, null);
    }, DUEL_HOLD_MS);
  } else if (event.button === 2) {
    // 长按右键：蓄力展开格挡屏障（基础 0.3s，最长 1s，持续时间同步 0.3–1s，吸收上限 90–300，展开后可带盾走动）。
    if (engine.playerBarrierDown()) clearLeftHold();
    else playDuelDeniedSfx();
  }
});

window.addEventListener('mouseup', (event) => {
  if (event.button === 0 && draggingDummy) {
    draggingDummy = false;
    engine.setDummyDragHold(false);
    return;
  }
  if (event.button === 2) {
    engine.playerBarrierUp();
    return;
  }
  if (event.button === 0 && leftDownAt !== null) {
    const held = performance.now() - leftDownAt;
    const fired = leftHoldFired;
    const sv = charging;
    const started = chargeStartedAt;
    const dur = chargeDurationMs;
    const downOnEnemy = leftDownOnEnemy;
    const wasTossCdPending = pendingToss && pendingTossCd;
    const wasGroundPending = groundPressPending;
    const downPoint = leftDownPoint;
    clearLeftHold();
    if (wasTossCdPending) {
      playDuelDeniedSfx();
      // 预输入失败（CD 未结束就松手）：投技 CD 圈抖一下作可视被拒反馈（与被拒音叠加）
      const tossPip = playerCds.toss;
      tossPip.classList.remove('denied');
      void tossPip.offsetWidth;
      tossPip.classList.add('denied');
      window.setTimeout(() => tossPip.classList.remove('denied'), 320);
    }
    if (sv && started !== null) {
      const rawProgress = Math.max(0, (performance.now() - started) / dur);
      const charge = Math.max(0.25, Math.min(1, rawProgress));
      // 虚式「茈」默认必须满蓄咏唱，提前松手中断（技能区保留）；
      // 若装备「苍赫术式晶」(purpleSplitCast)，提前松手不再作废：<50% 改发「苍」(lp:blue)，50%–99% 改发「赫」(lp:red)！
      if (sv.move !== 'lp:purple' || charge >= 1) {
        lastCastAim = resolveManualTarget(engine.state.player, aimPoint, engine.state.player.facing);
        lastCastCharge = charge;
        engine.playerHold(lastCastAim, charge, { move: sv.move, zoneId: sv.zone?.id });
      } else if (engine.state.config.playerTraits?.purpleSplitCast) {
        const splitMove: DuelMoveId = rawProgress < 0.5 ? 'lp:blue' : 'lp:red';
        const splitCharge =
          splitMove === 'lp:blue'
            ? Math.max(0.45, Math.min(1, rawProgress * 2))
            : Math.max(0.6, Math.min(1, rawProgress));
        lastCastAim = resolveManualTarget(engine.state.player, aimPoint, engine.state.player.facing);
        lastCastCharge = splitCharge;
        engine.playerHold(lastCastAim, splitCharge, { move: splitMove, zoneId: sv.zone?.id });
        const p = engine.state.player;
        vfx.spawnFloat(
          splitMove === 'lp:blue' ? '术式顺转·苍' : '术式反转·赫',
          p.x,
          p.y - 78,
          splitMove === 'lp:blue' ? '#88d2ff' : '#ff8a96',
          '#161b28',
          1.05,
        );
      } else {
        playDuelPurpleCancel();
      }
    } else if (!fired && held < DUEL_TAP_MAX_MS) {
      // 普攻/攻击追踪只由「按下时点在敌方猪身上」触发（近战直接 tap、远距离追踪到距自动 tap，引擎判定）；点地面/自己猪不触发。
      if (downOnEnemy) engine.playerTap();
      else if (wasGroundPending) {
        engine.setMoveTarget(aimPoint ?? downPoint);
        playDuelMoveSfx();
      }
    } else if (wasGroundPending && !fired) {
      engine.setMoveTarget(aimPoint ?? downPoint);
      playDuelMoveSfx();
    }
  }
});

window.addEventListener('contextmenu', (event) => event.preventDefault());

arena.addEventListener(
  'wheel',
  (event) => {
    if (isHudTarget(event.target)) return;
    event.preventDefault();
    const delta = Math.abs(event.deltaY);
    if (delta < DUEL_WHEEL_MIN_DELTA) return;
    const now = performance.now();
    if (now - lastWheelEvadeAt < DUEL_WHEEL_DEBOUNCE_MS) return;
    const raw = toLogicalPoint(event);
    aimPoint = clampPoint(raw.x, raw.y);
    if (engine.playerEvade(aimPoint)) {
      lastWheelEvadeAt = now;
      clearLeftHold();
    }
  },
  { passive: false },
);

/* ---------- WASD 键盘移动（战斗场地与村庄通用；闪避只保留滚轮） ---------- */

const MOVE_KEY_CODES: Record<string, true> = { KeyW: true, KeyA: true, KeyS: true, KeyD: true };
const heldMoveKeys = new Set<string>();

function keyMoveDir(): DuelPoint | null {
  let x = 0;
  let y = 0;
  if (heldMoveKeys.has('KeyA')) x -= 1;
  if (heldMoveKeys.has('KeyD')) x += 1;
  if (heldMoveKeys.has('KeyW')) y -= 1;
  if (heldMoveKeys.has('KeyS')) y += 1;
  if (x === 0 && y === 0) return null;
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

/** 按当前界面把 WASD 方向分发给村庄或战斗场地（对话/剧场期间不驱动战斗）。 */
function syncKeyMove(): void {
  const dir = movesPanel.isOpen ? null : keyMoveDir();
  if (courtyard.isOpen || courtyard.isDialogueActive) {
    courtyard.setMoveInput(dir);
    engine.setPlayerMoveDir(null);
  } else {
    courtyard.setMoveInput(null);
    engine.setPlayerMoveDir(dir);
  }
}

window.addEventListener('keydown', (event) => {
  if (!Object.hasOwn(MOVE_KEY_CODES, event.code)) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (heldMoveKeys.has(event.code)) return;
  heldMoveKeys.add(event.code);
  syncKeyMove();
});
window.addEventListener('keyup', (event) => {
  if (!Object.hasOwn(MOVE_KEY_CODES, event.code)) return;
  if (!heldMoveKeys.delete(event.code)) return;
  syncKeyMove();
});

window.addEventListener('blur', () => {
  heldMoveKeys.clear();
  syncKeyMove();
  draggingDummy = false;
  engine.setDummyDragHold(false);
  clearLeftHold();
  engine.cancelPlayerInput();
});

/* ---------- combat event bridge to Canvas VFX ---------- */

function addShake(power: number, duration = 0.16): void {
  if (reducedMotion.matches) return;
  shakePower = Math.max(shakePower, power);
  shakeTime = Math.max(shakeTime, duration);
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const impacts: Record<DuelSide, Animation | null> = { player: null, dummy: null };

/** 只动图像，独立变换不覆盖朝向、位移和倒地姿态；小跳伤不反复震整屏。 */
function reactToHit(side: DuelSide, heavy: boolean, armor = false, followup = false): void {
  if (!armor) {
    if (side === 'player' && charging) clearLeftHold();
    clearCastPose(side);
  }
  const art = side === 'player' ? playerArt : dummyArt;
  if (!art) return;
  const f = engine.state[side];
  const other = side === 'player' ? engine.state.dummy : engine.state.player;
  const dir = Math.sign(f.x - other.x) || -f.facing;
  const distance = reducedMotion.matches ? 0 : armor ? 1 : heavy ? 13 : followup ? 3 : 7;
  const squash = distance * 0.009;
  impacts[side]?.cancel();
  impacts[side] = art.animate([
    { translate: '0px', scale: '1', rotate: '0deg', filter: `brightness(${followup ? 1.22 : 1.8})` },
    { offset: 0.24, translate: `${dir * distance}px`, scale: `${1 + squash} ${1 - squash}`, rotate: `${dir * distance * 0.7}deg` },
    { translate: '0px', scale: '1', rotate: '0deg' },
  ], { duration: armor || followup ? 90 : heavy ? 220 : 150, easing: 'ease-out' });
  if (armor) {
    const label = f.zoneArmor > 0 ? `霸体 ×${f.zoneArmor}` : '霸体';
    vfx.spawnFloat(label, f.x + 46, f.y - 88, '#9fe0ff', '#102633', 0.95);
  }
}

/** 有利方先恢复可行动瞬间给一拍克制的暖光高亮（不打断受击动画），让先手节奏凭直觉就能感受到。 */
function reactReadyToAct(side: DuelSide): void {
  if (!showAura || reducedMotion.matches) return;
  const art = side === 'player' ? playerArt : dummyArt;
  if (!art) return;
  if (impacts[side]?.playState === 'running') return;
  impacts[side] = art.animate(
    [
      { filter: 'brightness(1.06)' },
      { filter: 'brightness(1)' },
    ],
    { duration: 120, easing: 'ease-out' },
  );
}

/** whiff 漂字节流：同一判定对象同一原因 350ms 内只打一次（持续跳挡下时防刷屏）。 */
const whiffShownAt = new Map<string, number>();

function handleEvents(): void {
  const state = engine.state;
  const pending = engine.events;
  if (pending.length === 0) return;
  engine.events = [];
  for (const ev of pending) {
    switch (ev.type) {
      case 'hit': {
        if (ev.defender === 'dummy' && activeCharacter && state.dummy.hp > 0) {
          if (!phase2Triggered && state.dummy.hp <= DUEL_MAX_HP * 0.45) {
            phase2Triggered = true;
            updateBossHudBadge();
            bgm.setIntensity(2);
            syncBgmUi();
            playDialogueFoley('phase2');
            vfx.spawnImpact(state.dummy.x, state.dummy.y, activeCharacter.accent, true);
            vfx.spawnFloat('认真模式！', state.dummy.x, state.dummy.y - 86, '#ffe588', '#2a160c', 1.15);
            addShake(5.5, 0.16);
            showDummyBubble(activeCharacter.battleBubbles.phase2);
          } else if (!lowHpBubbleShown && state.dummy.hp <= 260) {
            lowHpBubbleShown = true;
            showDummyBubble(activeCharacter.battleBubbles.lowHp);
          }
        }
        if (ev.attacker === 'player' && ev.move === 'act:tap') tutorialMarkDone('tap');
        if (ev.attacker === 'player' && ev.move === 'act:toss') tutorialMarkDone('toss');
        const def = ev.defender === 'player' ? state.player : state.dummy;
        const atk = ev.attacker === 'player' ? state.player : state.dummy;
        const heavy = !ev.armor && (ev.knockdown || ev.damage >= 150);
        playDuelHitSfx(heavy);
        if (ev.move === 'lp:red') {
          const dx = def.x - atk.x;
          const dy = def.y - atk.y;
          const dLen = Math.max(1, Math.hypot(dx, dy));
          vfx.spawnRedRepulsionBurst(def.x, def.y - 8, dx / dLen, dy / dLen);
        } else {
          vfx.spawnImpact(def.x, def.y, ev.knockdown ? '#ffca64' : '#ff9472', heavy);
        }
        vfx.spawnFloat(
          `-${ev.damage}`,
          def.x,
          def.y - 54,
          ev.knockdown ? '#ffe16e' : ev.fireResisted ? '#ffb380' : '#ff8c78',
          '#2b1710',
          heavy ? 1.25 : 1,
        );
        if (ev.fireResisted) {
          const rKey = `${ev.defender}:fireResist`;
          const rNow = performance.now();
          if (rNow - (whiffShownAt.get(rKey) ?? -9999) >= 340) {
            whiffShownAt.set(rKey, rNow);
            vfx.spawnFloat('抗火', def.x - 42, def.y - 84, '#ffc288', '#331a0c', 0.88);
          }
        }
        reactToHit(ev.defender, heavy, ev.armor, ev.followup && !heavy);
        if (heavy) addShake(8, 0.18);
        else if (!ev.followup && !ev.armor) addShake(3, 0.1);
        break;
      }
      case 'block': {
        const def = ev.defender === 'player' ? state.player : state.dummy;
        const atk = ev.attacker === 'player' ? state.player : state.dummy;
        playDuelBlockSfx(ev.advantage);
        if (ev.move === 'lp:red') {
          const dx = def.x - atk.x;
          const dy = def.y - atk.y;
          const dLen = Math.max(1, Math.hypot(dx, dy));
          vfx.spawnRedRepulsionBurst(def.x, def.y - 8, dx / dLen, dy / dLen);
        } else {
          vfx.spawnImpact(def.x + def.facing * 24, def.y, '#88dcff', false);
        }
        // 防守方头顶只报「格挡」，帧差统一由脚下双方各自视角的木牌徽章展示，避免攻方 +F 错飘在防方头顶与脚下 -F 矛盾
        vfx.spawnFloat('格挡', def.x, def.y - 54, '#9ee4ff', '#162838', 0.92);
        break;
      }
      case 'whiff': {
        // 词条打在判定对象（闪避方/倒地方）头上，不在攻击者头上；持续跳重复挡下时节流。
        const def = ev.defender === 'player' ? state.player : state.dummy;
        const isTraitImmune = ev.reason === 'immune' && ev.defender === 'dummy' && activeCharacter !== null;
        const text =
          ev.reason === 'evade'
            ? '闪避'
            : ev.reason === 'invuln'
              ? '无敌'
              : ev.reason === 'immune'
                ? isTraitImmune
                  ? '免疫'
                  : '免投'
                : '倒地';
        const whiffKey = `${ev.defender}:${ev.reason}`;
        const whiffNow = performance.now();
        if (whiffNow - (whiffShownAt.get(whiffKey) ?? -9999) < 350) break;
        whiffShownAt.set(whiffKey, whiffNow);
        vfx.spawnFloat(text, def.x, def.y - 56, '#9ce2ff', '#162436', 0.9);
        if (isTraitImmune && activeCharacter?.battleBubbles.immune) {
          showDummyBubble(activeCharacter.battleBubbles.immune);
        }
        break;
      }
      case 'autoGuard': {
        const def = ev.side === 'player' ? state.player : state.dummy;
        playDuelBlockSfx(0);
        vfx.spawnAutoGuardWave(def.x, def.y - 8);
        vfx.spawnFloat('无下限', def.x, def.y - 62, '#9ee8ff', '#122640', 1.05);
        if (ev.side === 'dummy' && activeCharacter?.battleBubbles.autoGuard) {
          showDummyBubble(activeCharacter.battleBubbles.autoGuard);
        }
        break;
      }
      case 'trade': {
        reactToHit('player', false);
        reactToHit('dummy', false);
        playDuelHitSfx(true);
        vfx.spawnImpact((state.player.x + state.dummy.x) / 2, (state.player.y + state.dummy.y) / 2, '#d58cff', true);
        vfx.spawnFloat('相杀', (state.player.x + state.dummy.x) / 2, Math.min(state.player.y, state.dummy.y) - 62, '#f0b8ff', '#281436', 1.15);
        addShake(6, 0.16);
        break;
      }
      case 'evade': {
        if (ev.side === 'player') tutorialMarkDone('evade');
        const pig = ev.side === 'player' ? state.player : state.dummy;
        playDuelEvadeSfx();
        vfx.spawnDust(pig.x, pig.y, 5);
        vfx.spawnAfterimage(pig);
        break;
      }
      case 'barrierTick': {
        playDuelBarrierTickSfx(ev.ratio);
        break;
      }
      case 'barrierOpen': {
        if (ev.side === 'player') tutorialMarkDone('barrier');
        const pig = ev.side === 'player' ? state.player : state.dummy;
        playDuelBarrierOpenSfx();
        vfx.spawnBarrierOpen(pig.x, pig.y);
        break;
      }
      case 'barrierInterrupt': {
        const pig = ev.side === 'player' ? state.player : state.dummy;
        playDuelBarrierInterruptSfx();
        vfx.spawnBarrierInterrupt(pig.x, pig.y);
        break;
      }
      case 'barrierAbsorb': {
        const pig = ev.side === 'player' ? state.player : state.dummy;
        playDuelBarrierAbsorbSfx(ev.totalAbsorbed);
        vfx.spawnImpact(pig.x, pig.y, '#8ae6ff', false);
        break;
      }
      case 'barrierExplode': {
        const other = ev.side === 'player' ? state.dummy : state.player;
        playDuelBarrierExplodeSfx(ev.absorbed);
        vfx.spawnBarrierExplosion(ev.x, ev.y, ev.radius, ev.absorbed);
        addShake(Math.min(11, 5 + ev.absorbed / 40), 0.24);
        if (ev.hitTarget) {
          vfx.spawnImpact(other.x, other.y, '#ffb85c', ev.knockdown);
          vfx.spawnFloat(
            `-${ev.hitDamage}`,
            other.x,
            other.y - 54,
            '#ffe066',
            '#2e160c',
            ev.knockdown ? 1.25 : 1.05,
          );
          reactToHit(ev.side === 'player' ? 'dummy' : 'player', ev.knockdown, ev.armor);
        }
        break;
      }
      case 'barrierFade': {
        playDuelBarrierFadeSfx();
        break;
      }
      case 'pull': {
        const pulled = ev.side === 'player' ? state.player : state.dummy;
        vfx.spawnDust(pulled.x, pulled.y, 5);
        vfx.spawnFloat('拉近', pulled.x, pulled.y - 54, '#ffe08a', '#2a1a0a', 0.95);
        break;
      }
      case 'slow': {
        const slowed = ev.side === 'player' ? state.player : state.dummy;
        vfx.spawnFloat('减速', slowed.x, slowed.y - 72, '#7fd8ff', '#0e2434', 0.95);
        break;
      }
      case 'heal': {
        const pig = ev.side === 'player' ? state.player : state.dummy;
        vfx.spawnFloat(`+${ev.amount}`, pig.x, pig.y - 74, '#8ef2a4', '#0f2a17', 0.95);
        break;
      }
      case 'bounce': {
        // 对齐原版桌宠 onBounce：420ms / maxBounces=1 的小冲击半环 + 少量火花（Mode C）。
        const pig = ev.side === 'player' ? state.player : state.dummy;
        overlayFx.execute({
          mode: 'sonic',
          charge: ev.intensity,
          facing: pig.facing === 1 ? 'right' : 'left',
          origin: { x: ev.x, y: ev.y + DUEL_PIG_OFFSET_Y },
          target: { x: ev.x, y: ev.y + DUEL_PIG_OFFSET_Y },
          unit: DUEL_FX_UNIT,
          floorY: DUEL_MAX_Y,
          width: SCENE_W,
          height: SCENE_H,
          durationMs: 420,
          maxBounces: 1,
          count: 0,
        });
        playDuelSonicBounce(ev.intensity);
        addShake(2.6, 0.07);
        break;
      }
      case 'ramImpact': {
        // 严格对齐原版 playRamDash：本体冲撞抵达落点瞬间才触发碎屏特效与撞击音效！
        const caster = ev.side === 'player' ? state.player : state.dummy;
        const act = caster.action.kind === 'attack' && caster.action.move === 'lp:ram' ? caster.action : null;
        const originX = act?.homeX ?? caster.x;
        const originY = act?.homeY ?? caster.y;
        const fxFacing: 'left' | 'right' = ev.x >= originX ? 'right' : 'left';
        overlayFx.execute({
          mode: 'ram',
          charge: ev.charge,
          facing: fxFacing,
          origin: { x: originX, y: originY + DUEL_PIG_OFFSET_Y },
          target: { x: ev.x, y: ev.y + DUEL_PIG_OFFSET_Y },
          unit: DUEL_FX_UNIT,
          floorY: DUEL_MAX_Y,
          width: SCENE_W,
          height: SCENE_H,
          durationMs: 1800,
          maxBounces: 0,
          count: 0,
        });
        playDuelRamImpactSfx(ev.charge);
        addShake(7 + 3 * ev.charge, 0.22);
        break;
      }
      case 'meepoPhase': {
        if (ev.phase === 'run') playDuelMeepoApproachSfx(ev.approachMs);
        else if (ev.phase === 'fight') playDuelMeepoFightSfx(ev.fightMs, ev.charge);
        break;
      }
      case 'cast': {
        if (ev.side === 'player' && ev.move.startsWith('lp:')) tutorialMarkDone('skill');
        const caster = ev.side === 'player' ? state.player : state.dummy;
        const other = ev.side === 'player' ? state.dummy : state.player;
        const act = ev.move === 'lp:herd' ? caster.herdWave : caster.action.kind === 'attack' ? caster.action : null;
        if (ev.side === 'player') clearPlayerCharging();
        // 直接从引擎 action 读取锁定后的 charge / target / durationMs / facing，彻底消除视觉与逻辑偏差！
        const castCharge = act?.charge ?? (ev.side === 'player' ? lastCastCharge : 1);
        const manualTarget: DuelPoint =
          act?.targetX !== undefined && act?.targetY !== undefined
            ? { x: act.targetX, y: act.targetY }
            : ev.side === 'player'
              ? resolveManualTarget(caster, lastCastAim ?? aimPoint, caster.facing)
              : { x: other.x, y: other.y };
        if (ev.side === 'player') {
          lastCastAim = null;
          lastCastCharge = 1;
        }
        const spec = DUEL_LP_FX[ev.move];
        const sharedDurationMs = act?.fxDurationMs ?? duelMoveFxDurationMs(ev.move, castCharge);
        let sfxDurationMs = sharedDurationMs;
        const fxCount =
          ev.move === 'lp:herd'
            ? Math.round(18 + 24 * castCharge)
            : ev.move === 'lp:firework'
              ? 3
              : ev.move === 'lp:meepo'
                ? DUEL_MEEPO_CLONES
                : 0;
        if (ev.move === 'lp:red') {
          const ux = act?.aimX ?? caster.facing;
          const uy = act?.aimY ?? 0;
          vfx.spawnOrbCastSpark(caster.x + ux * 58, caster.y + uy * 24 - 8, 'red');
          playDuelCastSfx(ev.move, sharedDurationMs, castCharge);
          if (ev.side === 'dummy' && activeCharacter?.battleBubbles.signature) {
            showDummyBubble(['术式反转——赫！']);
          }
          break;
        }
        if (ev.move === 'lp:blue') {
          const ux = act?.aimX ?? caster.facing;
          const uy = act?.aimY ?? 0;
          vfx.spawnOrbCastSpark(caster.x + ux * 58, caster.y + uy * 24 - 8, 'blue');
          playDuelCastSfx(ev.move, sharedDurationMs, castCharge);
          if (ev.side === 'dummy' && activeCharacter?.battleBubbles.signature) {
            showDummyBubble(['术式顺转——苍！']);
          }
          break;
        }
        if (ev.side === 'dummy' && activeCharacter && (ev.move === 'lp:purple' || ev.move === 'lp:fire' || ev.move === 'lp:candle')) {
          showDummyBubble(activeCharacter.battleBubbles.signature);
        }
        if (ev.move === 'lp:sonic') {
          // 对齐原版桌宠 onLaunch：420ms / maxBounces=0 的小发射环（Mode B）；
          // 飞行本体用真实猪旋转 + 青色光晕，不画能量球/彗星光带。
          const dx = manualTarget.x - caster.x;
          const dy = manualTarget.y - caster.y;
          const len = Math.hypot(dx, dy);
          const launchSpeed = sonicLaunchSpeed(castCharge, len, Math.hypot(SCENE_W, SCENE_H));
          const fxFacing: 'left' | 'right' = dx >= 0 ? 'right' : 'left';
          overlayFx.execute({
            mode: 'sonic',
            charge: sonicSpeedIntensity(launchSpeed),
            facing: fxFacing,
            origin: { x: caster.x, y: caster.y + DUEL_PIG_OFFSET_Y },
            target: { x: manualTarget.x, y: manualTarget.y + DUEL_PIG_OFFSET_Y },
            unit: DUEL_FX_UNIT,
            floorY: DUEL_MAX_Y,
            width: SCENE_W,
            height: SCENE_H,
            durationMs: 420,
            maxBounces: 0,
            count: 0,
          });
          sfxDurationMs = sharedDurationMs;
        }
        if (spec && ev.move !== 'lp:ram') {
          // lp:net 内部自带 resolveNetDurationMs(baseMs, charge)，须传基准 1600 避免双重缩水！
          const overlayDurationMs =
            ev.move === 'lp:net'
              ? 1600
              : ev.move === 'lp:meepo'
                ? (act?.meepoFightMs ?? sharedDurationMs)
                : sharedDurationMs;
          sfxDurationMs = sharedDurationMs;
          const fxFacing: 'left' | 'right' =
            (act?.castFacing ?? (manualTarget.x >= caster.x ? 1 : -1)) === 1 ? 'right' : 'left';
          if (ev.move === 'lp:sandevistan') {
            hidePigForSandevistan(ev.side, overlayDurationMs);
          }
          const handle = overlayFx.execute({
            mode: spec.mode,
            charge: castCharge,
            facing: fxFacing,
            origin: { x: caster.x, y: caster.y + DUEL_PIG_OFFSET_Y },
            target: { x: manualTarget.x, y: manualTarget.y + DUEL_PIG_OFFSET_Y },
            unit: DUEL_FX_UNIT,
            floorY: DUEL_MAX_Y,
            width: SCENE_W,
            height: SCENE_H,
            durationMs: overlayDurationMs,
            maxBounces: spec.maxBounces,
            count: fxCount,
          });
          // 猪群松手即离手，不受本体打断取消；其余记录单次施法句柄，供 castCancel 精准掐断特效
          if (ev.move !== 'lp:herd') activeCastFx[ev.side] = { move: ev.move, handle };
          if (ev.move === 'lp:fire') {
            // 蓝火变体：特效层按原版 27% 概率随机，同步给逻辑层以附加减速。
            const fireAct = engine.state[ev.side].action;
            if (fireAct.kind === 'attack' && fireAct.move === 'lp:fire') {
              fireAct.blue = overlayFx.wasLastFirebreathBlue();
            }
          }
          applyCastVisual(ev.side, { ...spec, castMs: sharedDurationMs });
        }
        playDuelCastSfx(ev.move, sfxDurationMs, castCharge);
        vfx.spawnCast(ev.move, { x: caster.x, y: caster.y }, manualTarget);
        if (ev.fromZone) vfx.spawnZoneBurst(caster.x, caster.y + 18, ev.move);
        if (ev.move === 'lp:purple' || ev.move === 'lp:railgun') addShake(7, 0.24);
        break;
      }
      case 'castCancel': {
        const cur = activeCastFx[ev.side];
        if (cur && cur.move === ev.move) {
          cur.handle.cancel();
          activeCastFx[ev.side] = null;
        }
        stopDuelMoveSfx(ev.move);
        clearCastPose(ev.side);
        break;
      }
      case 'ko':
        playDuelKoSfx(ev.winner === 'player');
        if (activeCharacter) {
          bgm.stop(0.35);
          syncBgmUi();
          const char = activeCharacter;
          const tier = activeTier;
          banner.hidden = true;
          courtyard.showPostBattle(
            char,
            tier,
            ev.winner === 'player',
            () => {
              lowHpBubbleShown = false;
              phase2Triggered = false;
              updateBossHudBadge();
              resetBattle();
              showBossIntro(char, tier);
            },
            () => openCourtyard(),
          );
        } else {
          bgm.duck(0.28, 1600);
        }
        break;
      case 'zoneConsumed':
        break;
      case 'stageHazardBurst':
        if (ev.kind === 'ember') {
          playDialogueFoley('flame');
          vfx.spawnImpact(ev.x, ev.y, '#ff7b34', true);
          addShake(5, 0.14);
        } else {
          playDialogueFoley('magic');
          vfx.spawnImpact(ev.x, ev.y, '#d698ff', false);
        }
        break;
    }
  }
}

/* ---------- rendering ---------- */

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function renderPig(
  el: HTMLElement,
  fighter: DuelFighter,
  moving: boolean,
  advVis: FighterAdvantageVisual,
  overrideFacing?: 1 | -1,
): void {
  el.style.left = `${((fighter.x / SCENE_W) * 100).toFixed(3)}%`;
  el.style.top = `${((fighter.y / SCENE_H) * 100).toFixed(3)}%`;
  el.style.zIndex = String(Math.round(fighter.y));
  const action = fighter.action;
  const facing = overrideFacing ?? fighter.facing;
  const isSonic = action.kind === 'attack' && action.move === 'lp:sonic';
  const isSandevistan = action.kind === 'attack' && action.move === 'lp:sandevistan';
  const isRamDash = action.kind === 'attack' && action.move === 'lp:ram' && !action.ramImpacted;
  const isMeepo = action.kind === 'attack' && action.move === 'lp:meepo';
  // 原图天然朝左；facing === 1 时翻转朝右！
  el.classList.toggle('face-right', facing === 1);
  el.classList.toggle('moving', moving && action.kind === 'idle');
  el.classList.toggle('guarding', action.kind === 'guard' || action.kind === 'barrier');
  el.classList.toggle('blockstun', action.kind === 'blockstun');
  el.classList.toggle('barrier-prep', action.kind === 'guardPrep');
  el.classList.toggle('evading', action.kind === 'evade' && action.frame <= DUEL_EVADE_WINDOW_FRAMES);
  el.classList.toggle('down', action.kind === 'knockdown');
  el.classList.toggle('stunned', action.kind === 'hitstun');
  el.classList.toggle('sonic-rolling', isSonic);
  el.classList.toggle('flight-ram', isRamDash);
  el.classList.toggle('slowed', fighter.slowFrames > 0);
  el.classList.toggle(
    'invuln',
    !isSonic && !isSandevistan && action.kind === 'attack' && isMoveInvulnFrame(DUEL_MOVES[action.move], action.frame),
  );
  // 真实位移/隐身演出招式不叠加通用水平 lunge 抖动
  el.classList.toggle(
    'attacking',
    action.kind === 'attack' && !isSonic && !isSandevistan && !isRamDash && !isMeepo,
  );
  // 猪身轮廓光晕呈现交手帧优劣势（金=先手有利、红=硬直落后；滚球自带青晕时不叠加）
  const activeGlow = showAura && !isSonic && advVis.aura !== 'none' && advVis.intensity > 0.01;
  el.classList.toggle('adv-plus', activeGlow && advVis.aura === 'plus');
  el.classList.toggle('adv-minus', activeGlow && advVis.aura === 'minus');
  el.classList.toggle('adv-strong', activeGlow && advVis.strong);
  if (activeGlow) el.style.setProperty('--adv-glow', advVis.intensity.toFixed(3));
  else el.style.removeProperty('--adv-glow');
  if (isSonic) {
    const sp = sonicSpin[el === playerEl ? 'player' : 'dummy'];
    el.style.setProperty('--sonic-spin-deg', `${((sp.angle * 180) / Math.PI).toFixed(2)}deg`);
    el.style.setProperty('--sonic-glow', sp.glow.toFixed(3));
  } else {
    el.style.removeProperty('--sonic-spin-deg');
    el.style.removeProperty('--sonic-glow');
  }
}

function renderHp(fill: HTMLElement, text: HTMLElement, card: HTMLElement, fighter: DuelFighter): void {
  const ratio = Math.max(0, Math.min(1, fighter.hp / DUEL_MAX_HP));
  const width = `${(ratio * 100).toFixed(1)}%`;
  if (fill.style.width !== width) fill.style.width = width;
  setText(text, String(fighter.hp));
  card.classList.toggle('low', fighter.hp <= DUEL_MAX_HP * 0.25);
}

interface FbRefs {
  move: HTMLElement;
  adv: HTMLElement;
  track: HTMLElement;
}

const frameTrackPeak: Record<DuelSide, { kind: string; total: number }> = {
  player: { kind: '', total: 1 },
  dummy: { kind: '', total: 1 },
};

function renderFrameSide(side: DuelSide, refs: FbRefs, fighter: DuelFighter): void {
  if (!showFrameBar) return;
  const action = fighter.action;
  const moveId: DuelMoveId | null = action.kind === 'attack' ? action.move : null;
  const last = moveId ?? fighter.lastMove;
  const peak = frameTrackPeak[side];

  if (action.kind === 'hitstun' || action.kind === 'blockstun' || action.kind === 'knockdown' || action.kind === 'spin') {
    if (peak.kind !== action.kind || action.frames > peak.total) {
      peak.kind = action.kind;
      peak.total = Math.max(1, action.frames);
    }
    const status =
      action.kind === 'hitstun'
        ? '受击'
        : action.kind === 'blockstun'
          ? '防御'
          : action.kind === 'knockdown'
            ? '倒地'
            : '洗牌';
    setText(refs.move, `${status} ${action.frames}F`);
  } else if (action.kind === 'evade') {
    peak.kind = 'evade';
    peak.total = DUEL_EVADE_TOTAL_FRAMES;
    const rem = Math.max(0, DUEL_EVADE_TOTAL_FRAMES - action.frame + 1);
    setText(refs.move, action.frame <= DUEL_EVADE_WINDOW_FRAMES ? `闪避 ${rem}F` : `闪避收招 ${rem}F`);
  } else if (action.kind === 'barrier') {
    peak.kind = 'barrier';
    peak.total = Math.max(1, action.duration);
    setText(refs.move, `屏障 ${Math.max(0, action.duration - action.frame)}F`);
  } else if (action.kind === 'guardPrep') {
    peak.kind = 'guardPrep';
    peak.total = DUEL_BARRIER_MAX_CHARGE_FRAMES;
    setText(refs.move, `蓄盾 ${action.frames}F`);
  } else if (action.kind === 'attack') {
    peak.kind = 'attack';
    peak.total = moveTotalFramesForAction(DUEL_MOVES[action.move], action);
    const rem = recoveryFrames(action);
    setText(refs.move, `${DUEL_MOVES[action.move].label} · ${rem}F`);
  } else {
    peak.kind = '';
    peak.total = 1;
    setText(refs.move, last ? DUEL_MOVES[last].label : '—');
  }

  const adv = fighter.lastAdvantage;
  setText(refs.adv, adv === null ? '' : adv === 0 ? '±0F' : adv > 0 ? `+${adv}F` : `${adv}F`);
  refs.adv.className = `fb-badge${adv === null ? '' : adv === 0 ? ' even' : adv > 0 ? ' plus' : ' minus'}`;

  let key = '';
  if (moveId && action.kind === 'attack') {
    key = `attack:${moveId}:${moveTotalFramesForAction(DUEL_MOVES[moveId], action)}`;
  } else if (action.kind === 'evade') {
    key = 'evade';
  } else if (
    action.kind === 'hitstun' ||
    action.kind === 'blockstun' ||
    action.kind === 'knockdown' ||
    action.kind === 'barrier' ||
    action.kind === 'guardPrep' ||
    action.kind === 'spin'
  ) {
    key = `state:${action.kind}`;
  }

  if ((refs.track.dataset.move ?? '') !== key) {
    refs.track.dataset.move = key;
    refs.track.replaceChildren();
    if (moveId && action.kind === 'attack') {
      const move = DUEL_MOVES[moveId];
      const total = moveTotalFramesForAction(move, action);
      const startup = moveStartupForAction(move, action);
      const activeEnd = action.activeEndFrame ?? startup + move.active;
      const active = Math.max(1, Math.min(total - startup, activeEnd - startup));
      const recovery = Math.max(0, total - startup - active);
      for (const [cls, frames] of [
        ['seg-s', startup],
        ['seg-a', active],
        ['seg-r', recovery],
      ] as [string, number][]) {
        const seg = document.createElement('span');
        seg.className = cls;
        seg.style.width = `${((frames / Math.max(1, total)) * 100).toFixed(2)}%`;
        refs.track.appendChild(seg);
      }
      const marker = document.createElement('span');
      marker.className = 'marker';
      refs.track.appendChild(marker);
    } else if (action.kind === 'evade') {
      for (const [cls, frames] of [
        ['seg-evade-win', DUEL_EVADE_WINDOW_FRAMES],
        ['seg-evade-rec', DUEL_EVADE_RECOVERY_FRAMES],
      ] as [string, number][]) {
        const seg = document.createElement('span');
        seg.className = cls;
        seg.style.width = `${((frames / DUEL_EVADE_TOTAL_FRAMES) * 100).toFixed(2)}%`;
        refs.track.appendChild(seg);
      }
      const marker = document.createElement('span');
      marker.className = 'marker';
      refs.track.appendChild(marker);
    } else if (key.startsWith('state:')) {
      const seg = document.createElement('span');
      seg.className = `seg-state seg-${action.kind}`;
      refs.track.appendChild(seg);
    }
  }

  const marker = refs.track.querySelector<HTMLElement>('.marker');
  if (marker && moveId && action.kind === 'attack') {
    const move = DUEL_MOVES[moveId];
    const total = moveTotalFramesForAction(move, action);
    marker.style.left = `${((Math.min(action.frame, total) / Math.max(1, total)) * 100).toFixed(2)}%`;
    refs.track.classList.toggle('phase-active', isMoveActiveFrame(move, action.frame, action));
  } else if (marker && action.kind === 'evade') {
    marker.style.left = `${((Math.min(action.frame, DUEL_EVADE_TOTAL_FRAMES) / DUEL_EVADE_TOTAL_FRAMES) * 100).toFixed(2)}%`;
    refs.track.classList.toggle('phase-active', action.frame <= DUEL_EVADE_WINDOW_FRAMES);
  } else {
    refs.track.classList.remove('phase-active');
    const stateSeg = refs.track.querySelector<HTMLElement>('.seg-state');
    if (stateSeg) {
      let frac = 0;
      if (action.kind === 'hitstun' || action.kind === 'blockstun' || action.kind === 'knockdown' || action.kind === 'spin') {
        frac = action.frames / Math.max(1, peak.total);
      } else if (action.kind === 'barrier') {
        frac = Math.max(0, action.duration - action.frame) / Math.max(1, action.duration);
      } else if (action.kind === 'guardPrep') {
        frac = Math.min(1, action.frames / DUEL_BARRIER_MAX_CHARGE_FRAMES);
      }
      stateSeg.style.width = `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%`;
    }
  }
}

function renderBanner(): void {
  const over = engine.state.over;
  if (over === null || activeCharacter !== null) {
    banner.hidden = true;
    return;
  }
  const text = over === 'player' ? '你赢了！' : '木桩赢了';
  if (banner.hidden || bannerText.textContent !== text) {
    bannerText.textContent = text;
    banner.hidden = false;
  }
}

/* ---------- 新手教程（双轨：基础=移动/轻攻/放招，进阶=闪避/屏障/顶飞；真实操作判定、不拦截，首次自动播基础，跳过/完成后按轨记 localStorage，齿轮浮层双入口与设置页基础入口可重播） ---------- */

type TutorialTrackId = 'basic' | 'advanced';
type TutorialStepId = 'move' | 'tap' | 'skill' | 'evade' | 'barrier' | 'toss';
interface TutorialStepDef { id: TutorialStepId; track: TutorialTrackId; title: string; text: string }
const TUTORIAL_STEPS: ReadonlyArray<TutorialStepDef> = [
  { id: 'move', track: 'basic', title: 'WASD 移动', text: '按 WASD 走动（也可以点地面）。试着走到木桩附近。' },
  { id: 'tap', track: 'basic', title: '轻攻', text: '点一下木桩（远点会自动追过去打一次）。' },
  { id: 'skill', track: 'basic', title: '技能区放招', text: '踩进地上发光的技能区，按住左键蓄力、拖动瞄准、松手释放。' },
  { id: 'evade', track: 'advanced', title: '闪避翻滚', text: '滚动滚轮，朝光标方向翻滚躲开攻击。' },
  { id: 'barrier', track: 'advanced', title: '格挡屏障', text: '长按右键蓄力，松手展开屏障吸收伤害；蓄力时被打中会中断。' },
  { id: 'toss', track: 'advanced', title: '贴身顶飞', text: '走到木桩贴身范围，长按住它蓄力、松手顶飞（无视防御，3s 冷却）。' },
];
const TUTORIAL_TRACKS: Record<TutorialTrackId, { label: string; steps: ReadonlyArray<TutorialStepDef> }> = {
  basic: { label: '基础教程', steps: TUTORIAL_STEPS.filter((s) => s.track === 'basic') },
  advanced: { label: '进阶教程', steps: TUTORIAL_STEPS.filter((s) => s.track === 'advanced') },
};
let tutorialTrack: TutorialTrackId = 'basic';
let tutorialActive = false;
let tutorialFinished = false;
let tutorialMoveAnchor: DuelPoint = { x: engine.state.player.x, y: engine.state.player.y };
const tutorialDoneFlags: Record<TutorialStepId, boolean> = { move: false, tap: false, skill: false, evade: false, barrier: false, toss: false };

function tutorialStoredDone(track: TutorialTrackId): boolean {
  try {
    if (window.localStorage.getItem(`qunyou-duel-tutorial-${track}-done`) === '1') return true;
    // 兼容旧版单轨完成标记（视为基础教程已完成）
    return track === 'basic' && window.localStorage.getItem('qunyou-duel-tutorial-done') === '1';
  } catch {
    return false;
  }
}

function tutorialPersistDone(track: TutorialTrackId): void {
  try {
    window.localStorage.setItem(`qunyou-duel-tutorial-${track}-done`, '1');
  } catch {
    // 存储不可用时仅本窗有效（重开会再自动播一次，可跳过）
  }
}

function tutorialRender(): void {
  const steps = TUTORIAL_TRACKS[tutorialTrack].steps;
  tutorialCard.hidden = !tutorialActive || activeCharacter !== null;
  toggleTutorialBasic.setAttribute('aria-pressed', String(tutorialActive && tutorialTrack === 'basic'));
  toggleTutorialAdvanced.setAttribute('aria-pressed', String(tutorialActive && tutorialTrack === 'advanced'));
  if (!tutorialActive) return;
  const doneCount = steps.filter((s) => tutorialDoneFlags[s.id]).length;
  tutorialProgress.textContent = `${doneCount}/${steps.length}`;
  const currentStep = steps.find((s) => !tutorialDoneFlags[s.id]);
  tutorialDots.replaceChildren(
    ...steps.map((s) => {
      const dot = document.createElement('span');
      if (tutorialDoneFlags[s.id]) dot.className = 'is-done';
      else if (currentStep?.id === s.id) dot.className = 'is-current';
      return dot;
    }),
  );
  if (tutorialFinished) {
    tutorialTitle.textContent = '教程完成';
    tutorialText.textContent =
      tutorialTrack === 'basic'
        ? '基础三步都完成了！进阶技巧（闪避 / 屏障 / 顶飞）在齿轮里的「进阶教程」中。'
        : '进阶三步都完成了！更多招式、木桩模式和测试开关在底部齿轮里。';
    tutorialSkip.textContent = '知道了';
    return;
  }
  const trackShort = tutorialTrack === 'basic' ? '基础' : '进阶';
  tutorialTitle.textContent = currentStep ? `${trackShort} · ${currentStep.title}` : TUTORIAL_TRACKS[tutorialTrack].label;
  tutorialText.textContent = currentStep?.text ?? '';
  tutorialSkip.textContent = '跳过';
}

function startTutorial(track: TutorialTrackId = 'basic'): void {
  tutorialTrack = track;
  for (const s of TUTORIAL_STEPS) tutorialDoneFlags[s.id] = false;
  tutorialFinished = false;
  tutorialActive = true;
  tutorialMoveAnchor = { x: engine.state.player.x, y: engine.state.player.y };
  tutorialRender();
}

function finishTutorial(): void {
  tutorialActive = false;
  tutorialFinished = false;
  tutorialPersistDone(tutorialTrack);
  tutorialRender();
}

function tutorialMarkDone(id: TutorialStepId): void {
  if (!tutorialActive || tutorialFinished || tutorialDoneFlags[id]) return;
  const steps = TUTORIAL_TRACKS[tutorialTrack].steps;
  if (!steps.some((s) => s.id === id)) return;
  tutorialDoneFlags[id] = true;
  if (steps.every((s) => tutorialDoneFlags[s.id])) {
    tutorialFinished = true;
    tutorialPersistDone(tutorialTrack);
  }
  tutorialRender();
}

function tutorialObserveMove(player: DuelFighter): void {
  if (!tutorialActive || tutorialFinished || tutorialDoneFlags.move) return;
  if (Math.hypot(player.x - tutorialMoveAnchor.x, player.y - tutorialMoveAnchor.y) > 80) {
    tutorialMarkDone('move');
  }
}

function tutorialResetAnchor(): void {
  if (!tutorialActive) return;
  tutorialMoveAnchor = { x: engine.state.player.x, y: engine.state.player.y };
}

const tutorialParam = new URLSearchParams(window.location.search).get('tutorial');
if (tutorialParam === 'advanced') {
  startTutorial('advanced');
} else if (tutorialParam === 'basic' || tutorialParam === '1' || !tutorialStoredDone('basic')) {
  startTutorial('basic');
}

/* ---------- fixed 60Hz loop ---------- */

let lastTs = performance.now();
let accumulator = 0;

function frame(ts: number): void {
  const dt = Math.min(0.08, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (courtyard.isOpen || courtyard.isDialogueActive || movesPanel.isOpen) {
    accumulator = 0;
    window.requestAnimationFrame(frame);
    return;
  }
  accumulator += dt * 1000;

  const holdProgress = chargeStartedAt === null ? 0 : Math.min(1, (performance.now() - chargeStartedAt) / chargeDurationMs);
  if (charging) engine.setPlayerCharge(charging.move, holdProgress);
  let steps = 0;
  // 先消费帧间鼠标事件（cast/evade/zoneConsumed），避免被 engine.tick() 清空。
  handleEvents();
  while (accumulator >= DUEL_FRAME_MS && steps < 6) {
    engine.tick();
    handleEvents();
    accumulator -= DUEL_FRAME_MS;
    steps += 1;
  }
  if (accumulator > DUEL_FRAME_MS) accumulator = 0;

  const state = engine.state;
  const pMoving = Math.hypot(state.player.x - prevPlayerPos.x, state.player.y - prevPlayerPos.y) > 0.6;
  const dMoving = Math.hypot(state.dummy.x - prevDummyPos.x, state.dummy.y - prevDummyPos.y) > 0.6;
  prevPlayerPos = { x: state.player.x, y: state.player.y };
  prevDummyPos = { x: state.dummy.x, y: state.dummy.y };
  tutorialObserveMove(state.player);

  dustTimer += dt;
  if (dustTimer >= 0.11) {
    dustTimer = 0;
    if (pMoving) vfx.spawnDust(state.player.x, state.player.y, 1);
    if (dMoving) vfx.spawnDust(state.dummy.x, state.dummy.y, 1);
  }

  afterimageTimer += dt;
  if (afterimageTimer >= 0.045) {
    afterimageTimer = 0;
    for (const f of [state.player, state.dummy]) {
      // 斯安维斯坦全权由原版 sandevistan-fx Canvas 绘制高清光谱猪残影，不再叠加假椭圆！
      if (f.action.kind === 'evade' && f.action.frame <= DUEL_EVADE_WINDOW_FRAMES) {
        vfx.spawnAfterimage(f);
      }
    }
  }

  vfx.step(dt);
  const advVis = vfx.syncAdvantage(dt, state.player, state.dummy);
  if (advVis.player.justReady) reactReadyToAct('player');
  if (advVis.dummy.justReady) reactReadyToAct('dummy');

  let sonicAim: { from: DuelPoint; to: DuelPoint; progress: number } | null = null;
  let manualFacing: 1 | -1 | undefined;

  // 投技输入缓冲：pending 期被打断（受击硬直）或 CD 未结束时仍按住，回 idle/guard 首帧补发（距离已漂出则丢弃）。
  if (pendingToss && leftDownAt !== null) {
    const pendingKind = state.player.action.kind;
    if (pendingKind === 'hitstun' || pendingKind === 'blockstun' || pendingKind === 'knockdown') {
      // 继续等硬直结束
    } else if (pendingKind === 'idle' || pendingKind === 'guard' || pendingKind === 'guardPrep') {
      const pendingDist = Math.hypot(state.player.x - state.dummy.x, state.player.y - state.dummy.y);
      if (pendingDist > DUEL_MELEE_RANGE) {
        pendingToss = false;
        pendingTossCd = false;
      } else if (engine.state.player.tossCooldown > 0) {
        pendingTossCd = true; // CD 预输入：继续等 CD 归零
      } else {
        pendingToss = false;
        pendingTossCd = false;
        leftHoldFired = true;
        lastCastAim = aimPoint ? { ...aimPoint } : null;
        engine.playerHold(lastCastAim, 1, { move: 'act:toss' });
      }
    } else {
      pendingToss = false;
      pendingTossCd = false;
    }
  }

  // 若蓄力期间被击/倒地/脱离可释放状态或区域已消失，则取消蓄力
  // （区招蓄力不要求本猪在区内：站区外按区内地面起蓄同样保留，仅区域被消耗/重生消失才取消）
  if (charging !== null) {
    const actKind = state.player.action.kind;
    const stillInZone =
      charging.zone === null || state.zones.some((z) => z.id === charging!.zone!.id);
    const herdAct = actKind === 'attack' && state.player.action.kind === 'attack' && state.player.action.move === 'lp:herd';
    if (((actKind !== 'idle' && actKind !== 'guard') && !herdAct) || !stillInZone || chargeStartedAt === null) {
      clearLeftHold();
    } else {
      const chargingMove = charging.move;
      const target = resolveManualTarget(state.player, aimPoint, state.player.facing);
      manualFacing = target.x >= state.player.x ? 1 : -1;
      // 满蓄后保持满蓄状态（不再自动发射），必须松开左键才放出。
      if (chargingMove === 'lp:sonic') {
        if (activeChargeMode !== 'sonic') {
          playerEl.classList.remove(...ALL_CHARGE_CLASSES);
          playerEl.classList.add('charging', 'lp-sonic');
          activeChargeMode = 'sonic';
          sonicChargeAngle = 0;
        }
        sonicChargeAngle += sonicChargeOmega(holdProgress) * manualFacing * dt;
        playerEl.style.setProperty('--charge', holdProgress.toFixed(3));
        playerEl.style.setProperty('--sonic-charge-deg', `${((sonicChargeAngle * 180) / Math.PI).toFixed(1)}deg`);
        sonicAim = {
          from: { x: state.player.x, y: state.player.y },
          to: target,
          progress: holdProgress,
        };
      } else {
        const spec = DUEL_LP_FX[chargingMove];
        if (spec) {
          if (activeChargeMode !== spec.mode) {
            playerEl.classList.remove(...ALL_CHARGE_CLASSES);
            playerEl.classList.add('charging', `lp-${spec.mode}`);
            activeChargeMode = spec.mode;
            purpleChantStep = -1;
          }
          if (chargingMove === 'lp:purple') {
            const chant = purpleChantState(holdProgress);
            if (chant.stepIndex !== purpleChantStep) {
              purpleChantStep = chant.stepIndex;
              playDuelPurpleChant(chant.stepIndex);
            }
            if (state.config.playerTraits?.purpleSplitCast) {
              purpleSplitHint.hidden = false;
              purpleSplitHint.dataset.phase = holdProgress >= 1 ? 'purple' : holdProgress >= 0.5 ? 'red' : 'blue';
            } else {
              purpleSplitHint.hidden = true;
            }
          } else {
            purpleSplitHint.hidden = true;
          }
          playerEl.style.setProperty('--charge', holdProgress.toFixed(3));
          overlayFx.setAim({
            mode: spec.mode,
            charge: holdProgress,
            facing: manualFacing === 1 ? 'right' : 'left',
            origin: { x: state.player.x, y: state.player.y + DUEL_PIG_OFFSET_Y },
            target: { x: target.x, y: target.y + DUEL_PIG_OFFSET_Y },
            unit: DUEL_FX_UNIT,
            width: SCENE_W,
            height: SCENE_H,
          });
        }
      }
    }
  } else if (activeChargeMode !== null) {
    clearPlayerCharging();
  }

  // 微震屏
  if (shakeTime > 0) {
    shakeTime = Math.max(0, shakeTime - dt);
    const mag = shakePower * (shakeTime / 0.22);
    const ox = (Math.random() - 0.5) * mag * 2;
    const oy = (Math.random() - 0.5) * mag * 2;
    arena.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    if (shakeTime <= 0) {
      shakePower = 0;
      arena.style.transform = '';
    }
  }

  vfx.renderGroundLayer(
    zoneCtx,
    state.zones,
    state.player,
    state.dummy,
    showAura,
    holdProgress,
    isDark,
    sonicAim,
    state.config.zoneMode === 'all',
    state.stageHazard,
  );
  vfx.renderFxLayer(fxCtx, state.player, state.dummy, state.config.domain, isDark, showAura);
  updateSonicSpin(dt);

  renderPig(playerEl, state.player, pMoving, advVis.player, manualFacing);
  renderPig(dummyEl, state.dummy, dMoving, advVis.dummy);
  dummyEl.classList.toggle('toss-prep', engine.dummyTossWindup);
  dummyEl.classList.toggle('spam-charging', engine.dummySpamCharging);
  const dCharge = engine.dummyChargeRatio;
  dummyEl.classList.toggle('show-charge', dCharge !== null);
  if (dummyChargeFill && dCharge !== null) {
    dummyChargeFill.style.transform = `scaleX(${dCharge.toFixed(3)})`;
  }
  // 自己猪投技蓄力条（只有自己头顶可见，橙条）：长按敌猪 180ms 蓄力进度；
  // CD 中预输入登记成功即满格显示（已排队，不再显示 CD 剩余进度）；受击缓冲就绪满格
  let tossCharge: number | null = null;
  if (leftDownAt !== null && leftDownOnEnemy && charging === null) {
    const distToDummy = Math.hypot(state.player.x - state.dummy.x, state.player.y - state.dummy.y);
    if (distToDummy <= DUEL_MELEE_RANGE) {
      if (pendingTossCd) {
        tossCharge = 1;
      } else if (pendingToss) {
        tossCharge = 1;
      } else if (!leftHoldFired) {
        // 起显阈值 ~60ms：常规短点击不闪现蓄力条（不干扰普攻点击）
        const p = (performance.now() - leftDownAt) / DUEL_HOLD_MS;
        if (p >= 0.34) tossCharge = Math.min(1, p);
      }
    }
  }
  playerEl.classList.toggle('show-charge', showOwnTossBar && tossCharge !== null);
  if (playerChargeFill && showOwnTossBar && tossCharge !== null) {
    playerChargeFill.style.transform = `scaleX(${tossCharge.toFixed(3)})`;
  }
  renderPigCds(playerCds, state.player);
  renderPigCds(dummyCds, state.dummy);
  renderHp(playerHpFill, playerHpText, playerHpCard, state.player);
  renderHp(dummyHpFill, dummyHpText, dummyHpCard, state.dummy);
  cdGuard.classList.toggle('preparing', state.player.action.kind === 'guardPrep');
  cdGuard.classList.toggle(
    'active',
    state.player.action.kind === 'guard' || state.player.action.kind === 'barrier',
  );
  cdGuard.classList.toggle('cooling', state.player.barrierCooldown > 0);
  cdEvade.classList.toggle('cooling', state.player.evadeCharges <= 0);
  cdEvade.classList.toggle('active', state.player.action.kind === 'evade');
  cdEvade.dataset.charges = String(state.player.evadeCharges);
  domainTag.hidden = !state.config.domain;
  renderFrameSide('player', fbPlayer, state.player);
  renderFrameSide('dummy', fbDummy, state.dummy);
  renderBanner();

  window.requestAnimationFrame(frame);
}

syncToolbar();
window.requestAnimationFrame(frame);

declare global {
  interface Window {
    __duel?: {
      engine: DuelEngine;
      configure: typeof configure;
      resetBattle: typeof resetBattle;
      bgm: ReturnType<typeof createDuelBgmController>;
      movesPanel: ReturnType<typeof createMovesPanelController>;
    };
  }
}
window.__duel = { engine, configure, resetBattle, bgm, movesPanel };
// 预热共享 AudioContext：首次创建同步阻塞 ~60ms 会让首个放招卡一帧，开窗时先建好（见 warmDuelAudioContext）。
warmDuelAudioContext();
