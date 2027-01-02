/**
 * 猪猪双人实景互动剧场（Live Pig Choreography Dialogue Engine）：
 * - 不再是干巴巴戳一个静态弹窗！对话开始时，玩家猪与群友猪真实站上舞台面对面演戏；
 * - 每一句台词都驱动双猪同步演出（跳跃、凑近轻蹭、对峙火花、五条猪双球浮空、厨神猪颠勺喷火、
 *   猪咪紫尘瞬闪到背后、脸红害羞、旋转欢呼、败北眩晕等）+ SVG 表情切换 + 头顶漫画气泡 + 舞台粒子特效；
 * - 同时支持前院日常/战前剧场（含阶位选择与双猪奔向木门演出）与后院战后剧场。
 */

import {
  CHALLENGE_TIERS,
  type PigChoreoAction,
  type PigEmoteIcon,
  type SocialCharacterDef,
  type SocialSaveData,
  type StageFxKind,
  type StoryBeat,
  type StoryChoiceOption,
  type StoryEpisode,
  type TierMeta,
} from '../shared/social/roster';
import type { DuelCharacterId } from '../shared/duel/types';
import {
  getKeepsakeForEnemyTier,
  type DuelKeepsakeDef,
  type DuelKeepsakeId,
  type KeepsakeSaveData,
} from '../shared/duel/keepsakes';
import {
  PIG_GOD_FORMS,
  type PigGodActDef,
  type PigGodActorForm,
  type PigGodFinaleChoice,
  type PigGodQuestState,
} from '../shared/social/pig-god-story';
import { playDialogueFoley, playDialogueVoiceBlip, type DialogueVoiceKind } from './duel-sfx';
import { SCENE_H, SCENE_W } from './scene';

export interface DialogueStageHooks {
  clonePigSvg(): SVGElement;
  getSave(): SocialSaveData;
  getKeepsakeSave(): KeepsakeSaveData;
  isPlayerAscended?(): boolean;
  onAddAffinity(id: DuelCharacterId, delta: number): void;
  onToggleEquipKeepsake(id: DuelKeepsakeId): { changed: boolean; equipped: boolean; reason?: 'locked' | 'full' };
  onOpenKeepsakeModal(): void;
  onLaunchChallenge(char: SocialCharacterDef, tier: 1 | 2 | 3): void;
  onVisibilityChange?(active: boolean): void;
}

export interface DialogueStageController {
  readonly isActive: boolean;
  openCharacterHub(char: SocialCharacterDef): void;
  openPreBattle(char: SocialCharacterDef): void;
  openPostBattle(
    char: SocialCharacterDef,
    tier: 1 | 2 | 3,
    playerWon: boolean,
    affinityGain: number,
    newlyUnlockedKeepsakes: readonly DuelKeepsakeDef[],
    onRematch: () => void,
    onReturnCourtyard: () => void,
  ): void;
  openPigGodAct(
    act: PigGodActDef,
    questState: PigGodQuestState,
    onComplete: (finaleChoice?: PigGodFinaleChoice) => void,
    onOpenShrineHub?: () => void,
  ): void;
  openPigGodShrineHub(
    questState: PigGodQuestState,
    onSelectAct: (act: PigGodActDef) => void,
    onTravelToChar: (charId: DuelCharacterId) => void,
  ): void;
  close(): void;
}

interface ActorAnimState {
  action: PigChoreoAction;
  elapsed: number;
  emote: PigEmoteIcon;
  baseX: number;
  baseY: number;
  /** 1 = 朝右，-1 = 朝左 */
  baseFacing: 1 | -1;
}

interface StageParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'dot' | 'heart' | 'spark' | 'confetti' | 'note' | 'flame' | 'smoke' | 'ring';
  rot: number;
  vrot: number;
}

const EMOTE_MAP: Record<PigEmoteIcon, { glyph: string; cls: string }> = {
  none: { glyph: '', cls: '' },
  sparkle: { glyph: '✨', cls: 'em-sparkle' },
  heart: { glyph: '♥', cls: 'em-heart' },
  sweat: { glyph: '💧', cls: 'em-sweat' },
  question: { glyph: '？', cls: 'em-question' },
  exclaim: { glyph: '！', cls: 'em-exclaim' },
  music: { glyph: '♪', cls: 'em-music' },
  angry: { glyph: '💢', cls: 'em-angry' },
  fire: { glyph: '🔥', cls: 'em-fire' },
  star: { glyph: '★', cls: 'em-star' },
  dizzy: { glyph: '💫', cls: 'em-dizzy' },
  blush: { glyph: '♡', cls: 'em-blush' },
};

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`[dialogue-stage] missing #${id}`);
  return node as T;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function applyFaceExpression(actorEl: HTMLElement, emote: PigEmoteIcon, action: PigChoreoAction): void {
  actorEl.classList.toggle('expr-blush', emote === 'blush' || emote === 'heart' || action === 'shy');
  actorEl.classList.toggle('expr-sparkle', emote === 'sparkle' || emote === 'star' || action === 'cheer');
  actorEl.classList.toggle('expr-sweat', emote === 'sweat');
  actorEl.classList.toggle('expr-dizzy', emote === 'dizzy' || action === 'slump');
  actorEl.classList.toggle('expr-happy', action === 'laugh' || action === 'double-hop' || emote === 'music');
}

function shortBubbleFromText(text: string): string {
  const clean = text.replace(/[「」]/g, '').trim();
  const seg = clean.split(/[！!？?。…—]/).find((s) => s.trim().length > 0) ?? clean;
  return seg.length > 15 ? `${seg.slice(0, 14)}…` : seg;
}

export function createDialogueStage(hooks: DialogueStageHooks): DialogueStageController {
  const overlay = byId<HTMLElement>('storyStage');
  const fxCanvas = byId<HTMLCanvasElement>('storyFxCanvas');
  const fxCtx = fxCanvas.getContext('2d')!;

  const npcActorEl = byId<HTMLElement>('storyNpcActor');
  const npcBodyEl = npcActorEl.querySelector<HTMLElement>('.st-pig-body')!;
  const npcEmoteEl = npcActorEl.querySelector<HTMLElement>('.st-emote')!;
  const npcBubbleEl = npcActorEl.querySelector<HTMLElement>('.st-bubble')!;
  const npcNamePlateEl = npcActorEl.querySelector<HTMLElement>('.st-plate')!;

  const playerActorEl = byId<HTMLElement>('storyPlayerActor');
  const playerBodyEl = playerActorEl.querySelector<HTMLElement>('.st-pig-body')!;
  const playerEmoteEl = playerActorEl.querySelector<HTMLElement>('.st-emote')!;
  const playerBubbleEl = playerActorEl.querySelector<HTMLElement>('.st-bubble')!;

  const barEl = byId<HTMLElement>('storyBar');
  const speakerBadgeEl = byId<HTMLElement>('storySpeakerBadge');
  const affinityPillEl = byId<HTMLElement>('storyAffinityPill');
  const affinityDeltaEl = byId<HTMLElement>('storyAffinityDelta');
  const textEl = byId<HTMLElement>('storyText');
  const nextHintEl = byId<HTMLElement>('storyNextHint');
  const lootBannerEl = byId<HTMLElement>('storyLootBanner');
  const tierBarEl = byId<HTMLElement>('storyTierBar');
  const actionsEl = byId<HTMLElement>('storyActions');
  const closeBtn = byId<HTMLButtonElement>('storyCloseBtn');
  const chapterBannerEl = byId<HTMLElement>('storyChapterBanner');
  const chapterTagEl = byId<HTMLElement>('storyChapterTag');
  const chapterTitleEl = byId<HTMLElement>('storyChapterTitle');

  let active = false;
  let stageKind: 'character' | 'piggod' = 'character';
  let currentPigGodForm: PigGodActorForm = 'paimon';
  let currentChar: SocialCharacterDef | null = null;
  let currentSealCount = 0;
  let selectedTier: 1 | 2 | 3 = 1;
  let stageMode: 'courtyard' | 'postbattle' = 'courtyard';
  let chapterTimer: ReturnType<typeof setTimeout> | null = null;
  let chapterHideTimer: ReturnType<typeof setTimeout> | null = null;

  let beatQueue: StoryBeat[] = [];
  let beatIndex = 0;
  let onQueueFinished: (() => void) | null = null;
  let launchingMarch = false;
  let marchElapsed = 0;
  let marchCallback: (() => void) | null = null;

  // 打字机状态
  let fullText = '';
  let revealedChars = 0;
  let typeAccum = 0;
  let blipCooldown = 0;
  let activeVoice: DialogueVoiceKind = 'npc' as unknown as DialogueVoiceKind;

  // 双猪物理编舞状态（1340×760 舞台坐标）
  const npcAnim: ActorAnimState = {
    action: 'idle',
    elapsed: 0,
    emote: 'none',
    baseX: 485,
    baseY: 382,
    baseFacing: 1,
  };
  const playerAnim: ActorAnimState = {
    action: 'idle',
    elapsed: 0,
    emote: 'none',
    baseX: 855,
    baseY: 382,
    baseFacing: -1,
  };

  let activeStageFx: StageFxKind = 'none';
  let stageFxTime = 0;
  const particles: StageParticle[] = [];
  let rafId = 0;
  let lastTs = 0;
  let deltaTimer: ReturnType<typeof setTimeout> | null = null;

  const resizeCanvas = (): void => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    fxCanvas.width = Math.round(SCENE_W * dpr);
    fxCanvas.height = Math.round(SCENE_H * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const spawnBurst = (kind: StageFxKind): void => {
    const midX = (npcAnim.baseX + playerAnim.baseX) / 2;
    const midY = (npcAnim.baseY + playerAnim.baseY) / 2 - 26;
    if (kind === 'hearts') {
      for (let i = 0; i < 12; i += 1) {
        const originX = i % 2 === 0 ? npcAnim.baseX : playerAnim.baseX;
        particles.push({
          x: originX + (Math.random() - 0.5) * 90,
          y: npcAnim.baseY - 40 + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 48,
          vy: -55 - Math.random() * 55,
          life: 0,
          maxLife: 1.1 + Math.random() * 0.45,
          size: 11 + Math.random() * 7,
          color: i % 3 === 0 ? '#ff6fa0' : '#ff94b8',
          kind: 'heart',
          rot: (Math.random() - 0.5) * 0.4,
          vrot: (Math.random() - 0.5) * 1.4,
        });
      }
    } else if (kind === 'clash' || kind === 'sparks') {
      const n = kind === 'clash' ? 24 : 14;
      if (kind === 'clash') {
        particles.push({
          x: midX,
          y: midY,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 0.42,
          size: 115,
          color: '#ffe072',
          kind: 'ring',
          rot: 0,
          vrot: 0,
        });
      }
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
        const spd = (kind === 'clash' ? 160 : 95) + Math.random() * 190;
        particles.push({
          x: midX + (Math.random() - 0.5) * 16,
          y: midY + (Math.random() - 0.5) * 16,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 20,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.25,
          size: 4 + Math.random() * 4.5,
          color: i % 2 === 0 ? '#fff6ba' : '#ffb84d',
          kind: 'spark',
          rot: a,
          vrot: 0,
        });
      }
    } else if (kind === 'confetti') {
      const colors = ['#ff6b8b', '#ffd54f', '#6be088', '#64b8ff', '#c98aff'];
      for (let i = 0; i < 34; i += 1) {
        particles.push({
          x: midX + (Math.random() - 0.5) * 440,
          y: 120 + Math.random() * 140,
          vx: (Math.random() - 0.5) * 110,
          vy: 50 + Math.random() * 110,
          life: 0,
          maxLife: 1.4 + Math.random() * 0.7,
          size: 6 + Math.random() * 5,
          color: colors[i % colors.length],
          kind: 'confetti',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 8,
        });
      }
    } else if (kind === 'notes') {
      for (let i = 0; i < 9; i += 1) {
        const ox = i % 2 === 0 ? npcAnim.baseX : playerAnim.baseX;
        particles.push({
          x: ox + (Math.random() - 0.5) * 70,
          y: npcAnim.baseY - 45,
          vx: (Math.random() - 0.5) * 45,
          vy: -48 - Math.random() * 44,
          life: 0,
          maxLife: 1.15 + Math.random() * 0.35,
          size: 15 + Math.random() * 5,
          color: i % 2 === 0 ? '#ffe47a' : '#9ee6ff',
          kind: 'note',
          rot: (Math.random() - 0.5) * 0.4,
          vrot: (Math.random() - 0.5) * 1.2,
        });
      }
    } else if (kind === 'chef-flame' || kind === 'food-aroma') {
      for (let i = 0; i < 18; i += 1) {
        const isFlame = kind === 'chef-flame' && i < 12;
        particles.push({
          x: npcAnim.baseX + 54 + (Math.random() - 0.5) * 42,
          y: npcAnim.baseY - 12 + (Math.random() - 0.5) * 28,
          vx: isFlame ? 70 + Math.random() * 110 : 25 + Math.random() * 55,
          vy: isFlame ? -28 + (Math.random() - 0.5) * 55 : -52 - Math.random() * 45,
          life: 0,
          maxLife: isFlame ? 0.55 + Math.random() * 0.3 : 1.1 + Math.random() * 0.4,
          size: isFlame ? 8 + Math.random() * 8 : 10 + Math.random() * 8,
          color: isFlame ? (i % 2 === 0 ? '#ff6a2b' : '#ffd866') : 'rgba(255, 244, 212, 0.72)',
          kind: isFlame ? 'flame' : 'smoke',
          rot: 0,
          vrot: 0,
        });
      }
    } else if (kind === 'catpig-blink') {
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * Math.PI * 2;
        const originX = i < 10 ? npcAnim.baseX : playerAnim.baseX + 95;
        particles.push({
          x: originX + Math.cos(a) * 18,
          y: npcAnim.baseY - 10 + Math.sin(a) * 18,
          vx: Math.cos(a) * (70 + Math.random() * 85),
          vy: Math.sin(a) * (50 + Math.random() * 75) - 20,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35,
          size: 4.5 + Math.random() * 4.5,
          color: i % 2 === 0 ? '#d8a6ff' : '#ffe588',
          kind: 'spark',
          rot: a,
          vrot: 0,
        });
      }
    } else if (kind === 'pig-god-aura') {
      const colors = ['#ffe484', '#59a6ff', '#ff7a3d', '#c58cff'];
      particles.push({
        x: npcAnim.baseX,
        y: npcAnim.baseY - 26,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.65,
        size: 130,
        color: '#ffe078',
        kind: 'ring',
        rot: 0,
        vrot: 0,
      });
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
        particles.push({
          x: npcAnim.baseX + Math.cos(a) * (30 + Math.random() * 55),
          y: npcAnim.baseY - 12 + Math.sin(a) * 26,
          vx: Math.cos(a) * (22 + Math.random() * 35),
          vy: -42 - Math.random() * 58,
          life: 0,
          maxLife: 0.95 + Math.random() * 0.45,
          size: 4 + Math.random() * 4.5,
          color: colors[i % colors.length],
          kind: 'spark',
          rot: a,
          vrot: 0,
        });
      }
    } else if (kind === 'sweat') {
      for (let i = 0; i < 6; i += 1) {
        particles.push({
          x: playerAnim.baseX - 35 + (Math.random() - 0.5) * 40,
          y: playerAnim.baseY - 62,
          vx: -25 - Math.random() * 35,
          vy: -35 - Math.random() * 30,
          life: 0,
          maxLife: 0.7 + Math.random() * 0.25,
          size: 5 + Math.random() * 3,
          color: '#88dcff',
          kind: 'dot',
          rot: 0,
          vrot: 0,
        });
      }
    }
  };

  const showAffinityGain = (delta: number): void => {
    if (delta <= 0) return;
    affinityDeltaEl.textContent = `+${delta} ♥`;
    affinityDeltaEl.hidden = false;
    affinityDeltaEl.classList.remove('pop');
    void affinityDeltaEl.offsetWidth;
    affinityDeltaEl.classList.add('pop');
    if (deltaTimer) clearTimeout(deltaTimer);
    deltaTimer = setTimeout(() => {
      affinityDeltaEl.hidden = true;
    }, 1500);
  };

  const hideChapterBanner = (): void => {
    if (chapterTimer) {
      clearTimeout(chapterTimer);
      chapterTimer = null;
    }
    if (chapterHideTimer) {
      clearTimeout(chapterHideTimer);
      chapterHideTimer = null;
    }
    chapterBannerEl.classList.remove('show');
    chapterBannerEl.hidden = true;
  };

  const showChapterBanner = (tag: string, title: string): void => {
    hideChapterBanner();
    chapterTagEl.textContent = tag;
    chapterTitleEl.textContent = `「${title}」`;
    chapterBannerEl.hidden = false;
    void chapterBannerEl.offsetWidth;
    chapterBannerEl.classList.add('show');
    chapterTimer = setTimeout(() => {
      chapterBannerEl.classList.remove('show');
      chapterHideTimer = setTimeout(() => {
        chapterBannerEl.hidden = true;
      }, 360);
    }, 2350);
  };

  const refreshHeader = (): void => {
    if (stageKind === 'piggod') {
      affinityPillEl.textContent = `✦ 神印 ${currentSealCount}/3`;
      return;
    }
    if (!currentChar) return;
    affinityPillEl.textContent = `♥ ${hooks.getSave()[currentChar.id].affinity}`;
  };

  const setActorEmote = (emoteEl: HTMLElement, emote: PigEmoteIcon): void => {
    const info = EMOTE_MAP[emote];
    if (!info.glyph) {
      emoteEl.hidden = true;
      emoteEl.textContent = '';
      emoteEl.className = 'st-emote';
      return;
    }
    emoteEl.textContent = info.glyph;
    emoteEl.className = `st-emote ${info.cls}`;
    emoteEl.hidden = false;
  };

  const setPigGodForm = (form: PigGodActorForm, animateBurst = false): void => {
    const changed = currentPigGodForm !== form;
    currentPigGodForm = form;
    const profile = PIG_GOD_FORMS[form];
    overlay.style.setProperty('--dlg-accent', profile.accent);
    npcActorEl.classList.remove('char-paimon', 'char-piggod');
    npcActorEl.classList.add(form === 'piggod' ? 'char-piggod' : 'char-paimon');
    npcNamePlateEl.textContent = `${profile.name} · ${profile.title}`;
    if (changed && animateBurst) {
      spawnBurst('pig-god-aura');
      spawnBurst('sparks');
    }
  };

  const applyBeat = (beat: StoryBeat): void => {
    if (stageKind === 'character' && !currentChar) return;
    if (stageKind === 'piggod' && beat.npcForm) {
      setPigGodForm(beat.npcForm, true);
    }
    npcAnim.action = beat.npcAction ?? 'idle';
    npcAnim.elapsed = 0;
    npcAnim.emote = beat.npcEmote ?? 'none';

    playerAnim.action = beat.playerAction ?? 'idle';
    playerAnim.elapsed = 0;
    playerAnim.emote = beat.playerEmote ?? 'none';

    applyFaceExpression(npcActorEl, npcAnim.emote, npcAnim.action);
    applyFaceExpression(playerActorEl, playerAnim.emote, playerAnim.action);
    setActorEmote(npcEmoteEl, npcAnim.emote);
    setActorEmote(playerEmoteEl, playerAnim.emote);

    // 发言方高亮 + 头顶漫画气泡同步
    npcActorEl.classList.toggle('is-speaking', beat.speaker === 'npc' || beat.speaker === 'both');
    playerActorEl.classList.toggle('is-speaking', beat.speaker === 'player' || beat.speaker === 'both');

    const npcName = stageKind === 'piggod' ? PIG_GOD_FORMS[currentPigGodForm].name : currentChar!.name;
    const npcVoice: DialogueVoiceKind =
      stageKind === 'piggod' ? currentPigGodForm : currentChar!.id;
    const playerSpeakerLabel = hooks.isPlayerAscended?.() ? '你（初印旅猪）' : '你（降临旅猪）';
    const bubbleText = beat.bubble ?? shortBubbleFromText(beat.text);
    if (beat.speaker === 'npc') {
      npcBubbleEl.textContent = bubbleText;
      npcBubbleEl.hidden = false;
      playerBubbleEl.hidden = true;
      speakerBadgeEl.textContent = npcName;
      speakerBadgeEl.dataset.speaker = 'npc';
      activeVoice = npcVoice;
    } else if (beat.speaker === 'player') {
      playerBubbleEl.textContent = bubbleText;
      playerBubbleEl.hidden = false;
      npcBubbleEl.hidden = true;
      speakerBadgeEl.textContent = playerSpeakerLabel;
      speakerBadgeEl.dataset.speaker = 'player';
      activeVoice = 'player';
    } else {
      npcBubbleEl.textContent = bubbleText;
      playerBubbleEl.textContent = bubbleText;
      npcBubbleEl.hidden = false;
      playerBubbleEl.hidden = false;
      speakerBadgeEl.textContent = `${npcName} & 你`;
      speakerBadgeEl.dataset.speaker = 'both';
      activeVoice = npcVoice;
    }

    // 启动打字机
    fullText = beat.text;
    revealedChars = 0;
    typeAccum = 0;
    blipCooldown = 0;
    textEl.textContent = '';

    // 舞台特效与拟音
    activeStageFx = beat.stageFx ?? 'none';
    stageFxTime = 0;
    if (activeStageFx !== 'none') spawnBurst(activeStageFx);
    if (beat.foley) playDialogueFoley(beat.foley);

    actionsEl.innerHTML = '';
    tierBarEl.hidden = true;
    nextHintEl.hidden = false;
  };

  const playBeats = (beats: readonly StoryBeat[], onDone: () => void): void => {
    beatQueue = [...beats];
    beatIndex = 0;
    onQueueFinished = onDone;
    if (beatQueue.length === 0) {
      onDone();
      return;
    }
    applyBeat(beatQueue[0]);
  };

  const finishTypingNow = (): void => {
    revealedChars = fullText.length;
    textEl.textContent = fullText;
  };

  const advanceBeat = (): void => {
    if (!active || launchingMarch) return;
    if (revealedChars < fullText.length) {
      finishTypingNow();
      return;
    }
    if (beatIndex + 1 < beatQueue.length) {
      beatIndex += 1;
      applyBeat(beatQueue[beatIndex]);
      return;
    }
    if (onQueueFinished) {
      const done = onQueueFinished;
      onQueueFinished = null;
      nextHintEl.hidden = true;
      done();
    }
  };

  const setButtons = (
    buttons: { label: string; icon?: string; primary?: boolean; subtle?: boolean; disabled?: boolean; onClick: () => void }[],
  ): void => {
    actionsEl.innerHTML = '';
    nextHintEl.hidden = true;
    for (const item of buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = item.primary ? 'st-btn primary' : item.subtle ? 'st-btn subtle' : 'st-btn';
      b.disabled = Boolean(item.disabled);
      b.textContent = item.icon ? `${item.icon} ${item.label}` : item.label;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        item.onClick();
      });
      actionsEl.appendChild(b);
    }
  };

  const renderTierSelector = (char: SocialCharacterDef, onSelect?: () => void): void => {
    const rec = hooks.getSave()[char.id];
    const keepsakeSave = hooks.getKeepsakeSave();
    tierBarEl.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'st-tier-label';
    label.textContent = '切磋阶位';
    tierBarEl.appendChild(label);

    for (const tm of CHALLENGE_TIERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const cleared = rec.clearedTier >= tm.tier;
      const drop = getKeepsakeForEnemyTier(char.id, tm.tier);
      const owned = drop ? keepsakeSave.unlocked.includes(drop.id) : false;
      const dropHtml = drop
        ? `<em class="st-tier-drop${owned ? ' owned' : ''}">${owned ? '✓' : '🎁'} ${drop.icon} ${drop.name}</em>`
        : '';
      btn.className = `st-tier-pill${selectedTier === tm.tier ? ' active' : ''}${cleared ? ' cleared' : ''}`;
      btn.innerHTML = `<strong>${tm.label}${cleared ? ' ★' : ''}</strong><span>${tm.subtitle}</span>${dropHtml}`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectedTier = tm.tier;
        playDialogueFoley('hop');
        if (onSelect) onSelect();
        else renderTierSelector(char);
      });
      tierBarEl.appendChild(btn);
    }
    tierBarEl.hidden = false;
  };

  const renderLootBanner = (keepsakes: readonly DuelKeepsakeDef[]): void => {
    if (keepsakes.length === 0) {
      lootBannerEl.hidden = true;
      lootBannerEl.innerHTML = '';
      return;
    }
    lootBannerEl.innerHTML = '';
    const title = document.createElement('div');
    title.className = 'st-loot-head';
    title.textContent = `🎁 挑战胜利！解锁新战斗信物（${keepsakes.length}）`;
    lootBannerEl.appendChild(title);

    const list = document.createElement('div');
    list.className = 'st-loot-list';
    for (const r of keepsakes) {
      const equipped = hooks.getKeepsakeSave().equipped.includes(r.id);
      const item = document.createElement('div');
      item.className = 'st-loot-item';
      item.style.setProperty('--keepsake-accent', r.accent);
      item.innerHTML = `
        <span class="st-loot-icon">${r.icon}</span>
        <div class="st-loot-info">
          <strong>${r.name} <em>${r.shortTag}</em></strong>
          <span>${r.description}</span>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = equipped ? 'st-btn subtle' : 'st-btn primary';
      btn.textContent = equipped ? '✓ 已装备' : '立即装备';
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const res = hooks.onToggleEquipKeepsake(r.id);
        if (!res.changed && res.reason === 'full') {
          hooks.onOpenKeepsakeModal();
          return;
        }
        renderLootBanner(keepsakes);
      });
      item.appendChild(btn);
      list.appendChild(item);
    }
    lootBannerEl.appendChild(list);
    lootBannerEl.hidden = false;
  };

  const syncPlayerPlateAndCrown = (): void => {
    const ascended = Boolean(hooks.isPlayerAscended?.());
    playerActorEl.className = ascended ? 'st-actor st-player is-ascended' : 'st-actor st-player';
    const playerPlate = playerActorEl.querySelector<HTMLElement>('.st-plate');
    if (playerPlate) playerPlate.textContent = ascended ? '你 · 初印旅猪' : '你 · 降临旅猪';
  };

  const mountStage = (char: SocialCharacterDef, mode: 'courtyard' | 'postbattle'): void => {
    stageKind = 'character';
    currentChar = char;
    stageMode = mode;
    launchingMarch = false;
    marchElapsed = 0;
    marchCallback = null;
    particles.length = 0;
    activeStageFx = 'none';
    hideChapterBanner();

    const rec = hooks.getSave()[char.id];
    selectedTier = (Math.min(3, Math.max(1, rec.clearedTier + 1)) as 1 | 2 | 3);

    overlay.dataset.mode = mode;
    overlay.style.setProperty('--dlg-accent', char.accent);
    npcActorEl.className = `st-actor st-npc char-${char.id}`;
    syncPlayerPlateAndCrown();

    npcBodyEl.innerHTML = '';
    npcBodyEl.appendChild(hooks.clonePigSvg());
    playerBodyEl.innerHTML = '';
    playerBodyEl.appendChild(hooks.clonePigSvg());
    npcNamePlateEl.textContent = `${char.name} · ${char.title}`;

    npcAnim.baseX = 475;
    npcAnim.baseY = 392;
    npcAnim.baseFacing = 1;
    playerAnim.baseX = 865;
    playerAnim.baseY = 392;
    playerAnim.baseFacing = -1;

    refreshHeader();
    lootBannerEl.hidden = true;
    lootBannerEl.innerHTML = '';
    overlay.hidden = false;
    active = true;
    hooks.onVisibilityChange?.(true);
    lastTs = performance.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  };

  const mountPigGodStage = (sealCount: number, initialForm: PigGodActorForm = 'paimon'): void => {
    stageKind = 'piggod';
    currentChar = null;
    currentSealCount = sealCount;
    stageMode = 'courtyard';
    launchingMarch = false;
    marchElapsed = 0;
    marchCallback = null;
    particles.length = 0;
    activeStageFx = 'pig-god-aura';
    hideChapterBanner();

    overlay.dataset.mode = 'courtyard';
    npcActorEl.className = 'st-actor st-npc';
    setPigGodForm(initialForm, false);
    syncPlayerPlateAndCrown();

    npcBodyEl.innerHTML = '';
    npcBodyEl.appendChild(hooks.clonePigSvg());
    playerBodyEl.innerHTML = '';
    playerBodyEl.appendChild(hooks.clonePigSvg());

    npcAnim.baseX = 475;
    npcAnim.baseY = 382;
    npcAnim.baseFacing = 1;
    playerAnim.baseX = 865;
    playerAnim.baseY = 392;
    playerAnim.baseFacing = -1;

    refreshHeader();
    lootBannerEl.hidden = true;
    lootBannerEl.innerHTML = '';
    overlay.hidden = false;
    active = true;
    hooks.onVisibilityChange?.(true);
    lastTs = performance.now();
    if (!rafId) rafId = requestAnimationFrame(loop);
  };

  const triggerMarchToArena = (char: SocialCharacterDef, tier: 1 | 2 | 3): void => {
    launchingMarch = true;
    marchElapsed = 0;
    actionsEl.innerHTML = '';
    tierBarEl.hidden = true;
    nextHintEl.hidden = true;
    npcBubbleEl.textContent = '走，后院开打！';
    playerBubbleEl.textContent = '跟上！冲鸭！';
    npcBubbleEl.hidden = false;
    playerBubbleEl.hidden = false;
    playDialogueFoley('cheer');
    spawnBurst('sparks');
    marchCallback = () => {
      close();
      hooks.onLaunchChallenge(char, tier);
    };
  };

  const runEpisode = (char: SocialCharacterDef, episode: StoryEpisode): void => {
    showChapterBanner(`传说任务 · ${char.name}`, episode.title);
    playBeats(episode.introBeats, () => {
      setButtons([
        ...episode.options.map((opt: StoryChoiceOption, idx) => ({
          label: opt.label,
          icon: opt.icon,
          primary: idx === 0,
          onClick: () => {
            if (opt.affinityDelta > 0) {
              hooks.onAddAffinity(char.id, opt.affinityDelta);
              refreshHeader();
              showAffinityGain(opt.affinityDelta);
            }
            playBeats(opt.responseBeats, () => {
              setButtons([
                {
                  label: '去后院切磋一把！',
                  icon: '⚔️',
                  primary: true,
                  onClick: () => openPreBattle(char),
                },
                {
                  label: '再聊点别的',
                  icon: '💬',
                  onClick: () => showHubMenu(char),
                },
                {
                  label: '先逛逛前院',
                  subtle: true,
                  onClick: () => close(),
                },
              ]);
            });
          },
        })),
        {
          label: '换个话题',
          subtle: true,
          onClick: () => showHubMenu(char),
        },
      ]);
    });
  };

  const showHubMenu = (char: SocialCharacterDef): void => {
    const rec = hooks.getSave()[char.id];
    const greetBeat: StoryBeat = {
      speaker: 'npc',
      text: char.chat.greeting,
      bubble: char.proximityLines[Math.floor(Math.random() * char.proximityLines.length)],
      npcAction: 'hop',
      npcEmote: 'sparkle',
      playerAction: 'nod',
      playerEmote: 'none',
      foley: 'hop',
    };
    playBeats([greetBeat], () => {
      const epBtns = char.episodes.map((ep) => {
        const unlocked = rec.affinity >= ep.minAffinity;
        return {
          label: unlocked ? `剧情 · ${ep.title}` : `🔒 ${ep.title}（好感 ${ep.minAffinity} 解锁）`,
          icon: unlocked ? '🎭' : undefined,
          disabled: !unlocked,
          onClick: () => runEpisode(char, ep),
        };
      });
      setButtons([
        ...epBtns,
        {
          label: '去后院切磋',
          icon: '⚔️',
          primary: true,
          onClick: () => openPreBattle(char),
        },
        {
          label: '先逛逛',
          subtle: true,
          onClick: () => close(),
        },
      ]);
    });
  };

  const openCharacterHub = (char: SocialCharacterDef): void => {
    mountStage(char, 'courtyard');
    showHubMenu(char);
  };

  const openPreBattle = (char: SocialCharacterDef): void => {
    if (!active || currentChar?.id !== char.id) {
      mountStage(char, 'courtyard');
    }
    // 选完台词才出现阶位选择：一次只面对一个决定（对话选项 → 阶位 + 开打）
    const showTierPicker = (): void => {
      renderTierSelector(char, showTierPicker);
      const tierMeta: TierMeta =
        CHALLENGE_TIERS.find((t) => t.tier === selectedTier) ?? CHALLENGE_TIERS[0];
      setButtons([
        {
          label: `冲进后院 · ${tierMeta.label}开打！`,
          icon: '⚔️',
          primary: true,
          onClick: () => triggerMarchToArena(char, selectedTier),
        },
        {
          label: '再等等',
          subtle: true,
          onClick: () => close(),
        },
      ]);
    };
    playBeats(char.preBattle.introBeats, () => {
      setButtons([
        ...char.preBattle.options.map((opt, idx) => ({
          label: opt.label,
          icon: opt.icon,
          primary: idx === 0,
          onClick: () => {
            if (opt.affinityDelta > 0) {
              hooks.onAddAffinity(char.id, opt.affinityDelta);
              refreshHeader();
              showAffinityGain(opt.affinityDelta);
            }
            playBeats(opt.responseBeats, showTierPicker);
          },
        })),
        {
          label: '返回前院',
          subtle: true,
          onClick: () => close(),
        },
      ]);
    });
  };

  const openPostBattle = (
    char: SocialCharacterDef,
    tier: 1 | 2 | 3,
    playerWon: boolean,
    affinityGain: number,
    newlyUnlockedKeepsakes: readonly DuelKeepsakeDef[],
    onRematch: () => void,
    onReturnCourtyard: () => void,
  ): void => {
    mountStage(char, 'postbattle');
    selectedTier = tier;
    if (affinityGain > 0) showAffinityGain(affinityGain);
    if (newlyUnlockedKeepsakes.length > 0) {
      renderLootBanner(newlyUnlockedKeepsakes);
      spawnBurst('confetti');
    }

    const beats = playerWon ? char.postBattleScenes.playerWin : char.postBattleScenes.playerLose;

    playBeats(beats, () => {
      const nextTier = Math.min(3, tier + 1) as 1 | 2 | 3;
      const btns: { label: string; icon?: string; primary?: boolean; subtle?: boolean; onClick: () => void }[] = [
        {
          label: '再来一局',
          icon: '⚔️',
          primary: !playerWon || tier >= 3,
          onClick: () => {
            close();
            onRematch();
          },
        },
      ];
      if (playerWon && tier < 3) {
        btns.unshift({
          label: `乘胜挑战 ${CHALLENGE_TIERS[nextTier - 1].label}！`,
          icon: '🔥',
          primary: true,
          onClick: () => {
            close();
            hooks.onLaunchChallenge(char, nextTier);
          },
        });
      }
      if (newlyUnlockedKeepsakes.length > 0) {
        btns.push({
          label: '打开信物行囊',
          icon: '🎒',
          onClick: () => hooks.onOpenKeepsakeModal(),
        });
      }
      btns.push({
        label: '回前院逛逛',
        icon: '🏡',
        subtle: true,
        onClick: () => {
          close();
          onReturnCourtyard();
        },
      });
      setButtons(btns);
    });
  };

  const openPigGodAct = (
    act: PigGodActDef,
    questState: PigGodQuestState,
    onComplete: (finaleChoice?: PigGodFinaleChoice) => void,
    onOpenShrineHub?: () => void,
  ): void => {
    mountPigGodStage(questState.sealCount, act.initialForm);
    showChapterBanner(act.chapterTag, act.title);
    playBeats(act.introBeats, () => {
      setButtons(
        act.options.map((opt, idx) => ({
          label: opt.label,
          icon: opt.icon,
          primary: idx === 0,
          onClick: () => {
            const responseSeq =
              act.id === 'finale' && questState.allTier3 && act.trueEndingBonusBeats
                ? [...opt.responseBeats, ...act.trueEndingBonusBeats]
                : opt.responseBeats;
            playBeats(responseSeq, () => {
              onComplete(opt.finaleChoice);
              syncPlayerPlateAndCrown();
              const endBtns: { label: string; icon?: string; primary?: boolean; subtle?: boolean; onClick: () => void }[] = [
                {
                  label: act.id === 'finale' ? '带着初印荣环继续探索！' : '继续探索群友村',
                  icon: act.id === 'finale' ? '✦' : '✨',
                  primary: true,
                  onClick: () => close(),
                },
              ];
              if (onOpenShrineHub) {
                endBtns.push({
                  label: '查看猪神卷轴',
                  icon: '📜',
                  subtle: true,
                  onClick: () => onOpenShrineHub(),
                });
              }
              setButtons(endBtns);
            });
          },
        })),
      );
    });
  };

  const openPigGodShrineHub = (
    questState: PigGodQuestState,
    onSelectAct: (act: PigGodActDef) => void,
    onTravelToChar: (charId: DuelCharacterId) => void,
  ): void => {
    mountPigGodStage(questState.sealCount, 'paimon');
    let greetText: string;
    let greetBubble: string;
    if (questState.isAscended && questState.allTier3) {
      greetText = '哟，初境制霸的满阶先驱！群友村第一卷已经被你打穿啦——等第二卷新疆域开放前，要重温神谕还是再找三位执政热热身？';
      greetBubble = '第一卷制霸！坐等第二卷！';
    } else if (questState.isAscended) {
      greetText = '群友村的三枚初印全亮啦！这只是猪瓦特第一卷的起点哦，随时可以重温神谕，或者去冲全叁阶为第二卷攒经验！';
      greetBubble = '第一卷圆满，旅途未完！';
    } else if (questState.sealCount === 0) {
      greetText = '初境猪神像还黯淡着呢……快跟猪蒙去西边竹林、北边食肆或东边魔法林挑战执政，共鸣第一枚初印吧！';
      greetBubble = '先去挑战一位执政吧！';
    } else {
      greetText = `已有 ${questState.sealCount}/3 枚初境古印在神像上发光啦！咱们继续挑战其余执政，或者重温之前的神谕吧！`;
      greetBubble = `初印已点亮 ${questState.sealCount}/3！`;
    }

    const greetBeat: StoryBeat = {
      speaker: 'npc',
      npcForm: 'paimon',
      text: greetText,
      bubble: greetBubble,
      npcAction: 'pig-god-descend',
      npcEmote: 'sparkle',
      playerAction: 'nod',
      playerEmote: 'star',
      stageFx: 'pig-god-aura',
      foley: 'oracle',
    };

    playBeats([greetBeat], () => {
      const btns: { label: string; icon?: string; primary?: boolean; subtle?: boolean; disabled?: boolean; onClick: () => void }[] = [];
      for (const item of questState.acts) {
        btns.push({
          label: item.unlocked
            ? `${item.completed ? '✓ ' : '✦ '}${item.def.shortLabel}`
            : `🔒 ${item.def.shortLabel}（${item.def.unlockHint}）`,
          primary: item.unlocked && !item.completed,
          disabled: !item.unlocked,
          onClick: () => onSelectAct(item.def),
        });
      }
      if (!questState.seals.gojo) {
        btns.push({ label: '前往竹林 · 五条猪', icon: '🌀', onClick: () => { close(); onTravelToChar('gojo'); } });
      } else if (!questState.seals.chef) {
        btns.push({ label: '前往食肆 · 厨神猪', icon: '🔥', onClick: () => { close(); onTravelToChar('chef'); } });
      } else if (!questState.seals.catpig) {
        btns.push({ label: '前往魔林 · 猪咪', icon: '🌙', onClick: () => { close(); onTravelToChar('catpig'); } });
      }
      for (const future of questState.futureVolumes) {
        btns.push({
          label: `⏳ ${future.chapterTag} · ${future.title}`,
          disabled: true,
          onClick: () => undefined,
        });
      }
      btns.push({
        label: '先逛逛广场',
        subtle: true,
        onClick: () => close(),
      });
      setButtons(btns);
    });
  };

  const close = (): void => {
    if (!active) return;
    active = false;
    launchingMarch = false;
    marchCallback = null;
    hideChapterBanner();
    overlay.hidden = true;
    tierBarEl.hidden = true;
    lootBannerEl.hidden = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    hooks.onVisibilityChange?.(false);
  };

  /* ---------- 计算两只猪每一帧的真实动作物理偏移 ---------- */

  const computeActorPose = (
    st: ActorAnimState,
    isNpc: boolean,
  ): { x: number; y: number; sx: number; sy: number; rot: number; facing: 1 | -1; alpha: number } => {
    const t = st.elapsed;
    const towardOther = isNpc ? 1 : -1;
    let dx = 0;
    let dy = 0;
    let sx = 1;
    let sy = 1;
    let rot = 0;
    let facing: 1 | -1 = st.baseFacing;
    let alpha = 1;

    switch (st.action) {
      case 'idle': {
        const b = Math.sin(t * 2.8 + (isNpc ? 0 : 1.4));
        dy = -b * 3;
        sx = 1 + b * 0.015;
        sy = 1 - b * 0.015;
        break;
      }
      case 'hop': {
        const u = clamp(t / 0.45, 0, 1);
        if (u < 1) {
          const arc = Math.sin(u * Math.PI);
          dy = -arc * 42;
          sx = 1 - arc * 0.08;
          sy = 1 + arc * 0.1;
          rot = towardOther * Math.sin(u * Math.PI * 2) * 5;
        } else {
          dy = -Math.sin((t - 0.45) * 3) * 3;
        }
        break;
      }
      case 'double-hop': {
        const phase = t % 0.68;
        const u = clamp(phase / 0.34, 0, 1);
        const arc = Math.sin(u * Math.PI);
        dy = -arc * 36;
        sx = 1 - arc * 0.07;
        sy = 1 + arc * 0.09;
        rot = towardOther * (t % 1.36 < 0.68 ? 5 : -5) * arc;
        break;
      }
      case 'nod': {
        const u = clamp(t / 0.55, 0, 1);
        const wave = Math.sin(u * Math.PI * 2);
        dy = Math.max(0, wave) * 9;
        rot = towardOther * Math.max(0, wave) * 11;
        sy = 1 - Math.max(0, wave) * 0.08;
        sx = 1 + Math.max(0, wave) * 0.06;
        break;
      }
      case 'shake': {
        const damp = Math.exp(-t * 2.4);
        dx = Math.sin(t * 28) * 14 * damp;
        rot = Math.sin(t * 28) * 8 * damp;
        break;
      }
      case 'lean-in': {
        const u = clamp(t / 0.42, 0, 1);
        const ease = 1 - Math.pow(1 - u, 3);
        dx = towardOther * 54 * ease;
        rot = towardOther * 9 * ease;
        dy = -Math.sin(t * 4) * 2.5;
        break;
      }
      case 'step-back': {
        const u = clamp(t / 0.36, 0, 1);
        const ease = 1 - Math.pow(1 - u, 3);
        dx = -towardOther * 52 * ease;
        dy = -Math.sin(u * Math.PI) * 22;
        rot = -towardOther * 10 * (1 - u * 0.5);
        break;
      }
      case 'boast': {
        const u = clamp(t / 0.35, 0, 1);
        const lift = 1 - Math.pow(1 - u, 2);
        dy = -12 * lift - Math.sin(t * 3.5) * 4;
        rot = -towardOther * (9 * lift);
        sx = 1.06;
        sy = 1.06;
        break;
      }
      case 'laugh': {
        const beat = Math.abs(Math.sin(t * 11));
        dy = -beat * 14;
        rot = -towardOther * (4 + beat * 7);
        sx = 1 + beat * 0.06;
        sy = 1 - beat * 0.05;
        break;
      }
      case 'shy': {
        const w = Math.sin(t * 6.5);
        dx = -towardOther * 14 + w * 9;
        rot = w * 8;
        sx = 0.96;
        sy = 0.96;
        break;
      }
      case 'nudge': {
        // 真的走近一大步到对方鼻尖前轻蹭一下再回弹！
        if (t < 0.36) {
          const u = t / 0.36;
          dx = towardOther * 148 * (1 - Math.pow(1 - u, 2));
          dy = -Math.abs(Math.sin(u * Math.PI * 2)) * 12;
          rot = towardOther * 10 * u;
        } else if (t < 0.62) {
          const u = (t - 0.36) / 0.26;
          dx = towardOther * (148 + Math.sin(u * Math.PI) * 22);
          rot = towardOther * (10 + Math.sin(u * Math.PI) * 8);
          sx = 1 + Math.sin(u * Math.PI) * 0.12;
          sy = 1 - Math.sin(u * Math.PI) * 0.1;
        } else {
          const u = clamp((t - 0.62) / 0.45, 0, 1);
          dx = towardOther * 148 * (1 - u * u * (3 - 2 * u));
          dy = -Math.sin(u * Math.PI) * 8;
        }
        break;
      }
      case 'taunt': {
        const c = Math.sin(t * 7);
        dx = towardOther * (24 + Math.max(0, c) * 14);
        dy = Math.abs(c) * 5;
        sx = 1.07;
        sy = 0.91;
        rot = towardOther * 7;
        break;
      }
      case 'spin': {
        const u = clamp(t / 0.65, 0, 1);
        dy = -Math.sin(u * Math.PI) * 44;
        rot = towardOther * u * 360;
        if (u >= 1) {
          rot = 0;
          dy = -Math.sin((t - 0.65) * 4) * 4;
        }
        break;
      }
      case 'slump': {
        const u = clamp(t / 0.4, 0, 1);
        dy = 16 * u;
        rot = -towardOther * 16 * u + Math.sin(t * 2.5) * 2;
        sx = 1.08;
        sy = 0.86;
        break;
      }
      case 'cheer': {
        const p = t % 0.56;
        const arc = Math.sin((p / 0.56) * Math.PI);
        dy = -arc * 48;
        rot = Math.sin(t * 9) * 10;
        sx = 1 - arc * 0.08;
        sy = 1 + arc * 0.12;
        break;
      }
      case 'clash': {
        // 双方同时压低蓄势 → 中央猛冲对撞迸火花 → 弹回原位！
        if (t < 0.22) {
          const u = t / 0.22;
          dx = -towardOther * 24 * u;
          sy = 1 - 0.12 * u;
          sx = 1 + 0.1 * u;
        } else if (t < 0.42) {
          const u = (t - 0.22) / 0.2;
          dx = towardOther * (-24 + 165 * u * u);
          dy = -Math.sin(u * Math.PI) * 18;
          rot = towardOther * 14;
        } else {
          const u = clamp((t - 0.42) / 0.48, 0, 1);
          const ease = 1 - Math.pow(1 - u, 3);
          dx = towardOther * (141 * (1 - ease));
          dy = -Math.sin(u * Math.PI) * 16;
          rot = -towardOther * 8 * (1 - u);
        }
        break;
      }
      case 'gojo-orbs': {
        // 五条猪优雅悬空微浮，自带无下限气场
        const u = clamp(t / 0.35, 0, 1);
        dy = -26 * u - Math.sin(t * 3.2) * 8;
        rot = -towardOther * 6;
        sx = 1.03;
        sy = 1.03;
        break;
      }
      case 'chef-flame': {
        // 厨神猪用力颠勺向前呼出香喷喷火苗
        const u = clamp(t / 0.55, 0, 1);
        const burst = Math.sin(u * Math.PI);
        dx = towardOther * burst * 28;
        dy = -burst * 18;
        rot = towardOther * burst * 12;
        sx = 1 + burst * 0.1;
        sy = 1 - burst * 0.08;
        break;
      }
      case 'catpig-blink': {
        // 猪咪化作紫尘瞬闪到玩家猪背后拍一下再闪回原位！
        if (t < 0.22) {
          alpha = 1 - t / 0.22;
          dy = -22 * (t / 0.22);
        } else if (t < 0.92) {
          // 瞬移到玩家身后并转头朝左得意挑眉！
          const u = clamp((t - 0.22) / 0.2, 0, 1);
          alpha = u;
          dx = (playerAnim.baseX - st.baseX) + 125;
          dy = -12 - Math.abs(Math.sin(t * 8)) * 10;
          facing = -1;
          rot = -8;
        } else if (t < 1.1) {
          alpha = 1 - (t - 0.92) / 0.18;
          dx = (playerAnim.baseX - st.baseX) + 125;
          facing = -1;
        } else {
          const u = clamp((t - 1.1) / 0.22, 0, 1);
          alpha = u;
          dy = -(1 - u) * 20;
        }
        break;
      }
      case 'pig-god-descend': {
        // 初代猪神凌空缓降悬浮，自带神圣微光呼吸感
        const u = clamp(t / 0.48, 0, 1);
        const ease = 1 - Math.pow(1 - u, 3);
        dy = -56 * (1 - ease) - 18 - Math.sin(t * 2.6) * 7;
        rot = Math.sin(t * 1.8) * 3.5;
        sx = 1.04;
        sy = 1.04;
        break;
      }
      case 'bow': {
        const u = clamp(t / 0.55, 0, 1);
        const k = Math.sin(u * Math.PI);
        rot = towardOther * 22 * k;
        dy = 8 * k;
        break;
      }
    }

    return { x: st.baseX + dx, y: st.baseY + dy, sx, sy, rot, facing, alpha };
  };

  const renderActor = (
    el: HTMLElement,
    bodyEl: HTMLElement,
    pose: { x: number; y: number; sx: number; sy: number; rot: number; facing: 1 | -1; alpha: number },
  ): void => {
    el.style.left = `${((pose.x / SCENE_W) * 100).toFixed(3)}%`;
    el.style.top = `${((pose.y / SCENE_H) * 100).toFixed(3)}%`;
    el.style.opacity = pose.alpha.toFixed(3);
    el.classList.toggle('face-right', pose.facing === 1);
    bodyEl.style.transform = `scale(${pose.sx.toFixed(3)}, ${pose.sy.toFixed(3)}) rotate(${pose.rot.toFixed(2)}deg)`;
  };

  /* ---------- 主动画循环（双猪演出 + 舞台特效 + 打字机） ---------- */

  const loop = (ts: number): void => {
    if (!active) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    // 1. 打字机推进 + 轻声线音色
    if (revealedChars < fullText.length) {
      typeAccum += dt * 38;
      blipCooldown -= dt;
      const next = Math.min(fullText.length, Math.floor(typeAccum));
      if (next > revealedChars) {
        const ch = fullText[next - 1];
        revealedChars = next;
        textEl.textContent = fullText.slice(0, revealedChars);
        if (blipCooldown <= 0 && ch && !/[\s，。！？、…—「」]/.test(ch)) {
          playDialogueVoiceBlip(activeVoice);
          blipCooldown = 0.068;
        }
      }
    }

    // 2. 双猪动作推进
    npcAnim.elapsed += dt;
    playerAnim.elapsed += dt;
    stageFxTime += dt;

    let npcPose = computeActorPose(npcAnim, true);
    let playerPose = computeActorPose(playerAnim, false);

    // 战前双猪一起奔向后院木门演出！
    if (launchingMarch) {
      marchElapsed += dt;
      const u = clamp(marchElapsed / 0.62, 0, 1);
      const ease = u * u;
      npcPose = {
        x: npcAnim.baseX + (625 - npcAnim.baseX) * ease,
        y: npcAnim.baseY + (92 - npcAnim.baseY) * ease - Math.abs(Math.sin(u * Math.PI * 5)) * 18,
        sx: 1 - ease * 0.28,
        sy: 1 - ease * 0.28,
        rot: Math.sin(u * Math.PI * 5) * 9,
        facing: 1,
        alpha: 1 - Math.max(0, (u - 0.72) / 0.28),
      };
      playerPose = {
        x: playerAnim.baseX + (715 - playerAnim.baseX) * ease,
        y: playerAnim.baseY + (92 - playerAnim.baseY) * ease - Math.abs(Math.sin(u * Math.PI * 5 + 1.2)) * 18,
        sx: 1 - ease * 0.28,
        sy: 1 - ease * 0.28,
        rot: Math.sin(u * Math.PI * 5 + 1.2) * -9,
        facing: -1,
        alpha: 1 - Math.max(0, (u - 0.72) / 0.28),
      };
      if (marchElapsed >= 0.66 && marchCallback) {
        const cb = marchCallback;
        marchCallback = null;
        cb();
        return;
      }
    }

    renderActor(npcActorEl, npcBodyEl, npcPose);
    renderActor(playerActorEl, playerBodyEl, playerPose);

    // 3. 舞台画布：柔和聚光灯 + 专属动态道具（五条双球环绕等）+ 粒子
    fxCtx.clearRect(0, 0, SCENE_W, SCENE_H);

    // 聚焦双猪的温暖舞台聚光灯
    const spot = fxCtx.createRadialGradient(670, 380, 90, 670, 380, 440);
    spot.addColorStop(0, stageMode === 'postbattle' ? 'rgba(255, 246, 210, 0.14)' : 'rgba(255, 250, 224, 0.18)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    fxCtx.fillStyle = spot;
    fxCtx.fillRect(0, 0, SCENE_W, SCENE_H);

    // 五条猪招牌实时双球环绕（赫·苍绕身旋转！）
    if (activeStageFx === 'gojo-orbs' && currentChar?.id === 'gojo') {
      const cx = npcPose.x;
      const cy = npcPose.y - 24;
      const ang = stageFxTime * 3.1;
      for (const [offset, core, glow] of [
        [0, '#ff4858', 'rgba(255, 68, 86, 0.45)'],
        [Math.PI, '#3896ff', 'rgba(64, 152, 255, 0.45)'],
      ] as const) {
        const ox = cx + Math.cos(ang + offset) * 84;
        const oy = cy + Math.sin(ang + offset) * 34;
        const rg = fxCtx.createRadialGradient(ox, oy, 2, ox, oy, 26);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.35, core);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        fxCtx.fillStyle = rg;
        fxCtx.beginPath();
        fxCtx.arc(ox, oy, 26, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.strokeStyle = glow;
        fxCtx.lineWidth = 2;
        fxCtx.beginPath();
        fxCtx.arc(ox, oy, 15 + Math.sin(stageFxTime * 8) * 2, 0, Math.PI * 2);
        fxCtx.stroke();
      }
    }

    // 初代猪神降临：金色神圣法阵 + 空/火/星三印星辉环绕！
    if (activeStageFx === 'pig-god-aura' && stageKind === 'piggod') {
      const cx = npcPose.x;
      const cy = npcPose.y - 18;
      const haloG = fxCtx.createRadialGradient(cx, cy, 12, cx, cy, 136);
      haloG.addColorStop(0, 'rgba(255, 236, 152, 0.34)');
      haloG.addColorStop(0.55, 'rgba(255, 206, 86, 0.12)');
      haloG.addColorStop(1, 'rgba(255, 206, 86, 0)');
      fxCtx.fillStyle = haloG;
      fxCtx.beginPath();
      fxCtx.arc(cx, cy, 136, 0, Math.PI * 2);
      fxCtx.fill();

      fxCtx.save();
      fxCtx.translate(cx, cy);
      fxCtx.rotate(stageFxTime * 0.45);
      fxCtx.strokeStyle = 'rgba(255, 224, 118, 0.62)';
      fxCtx.lineWidth = 2;
      fxCtx.setLineDash([10, 8]);
      fxCtx.beginPath();
      fxCtx.arc(0, 0, 92, 0, Math.PI * 2);
      fxCtx.stroke();
      fxCtx.setLineDash([]);
      fxCtx.restore();

      const sealOrbs: readonly [number, string][] = [
        [0, '#59a6ff'],
        [(Math.PI * 2) / 3, '#ff7a3d'],
        [(Math.PI * 4) / 3, '#c58cff'],
      ];
      for (const [offset, col] of sealOrbs) {
        const ang = stageFxTime * 1.65 + offset;
        const ox = cx + Math.cos(ang) * 96;
        const oy = cy + Math.sin(ang) * 38;
        const og = fxCtx.createRadialGradient(ox, oy, 1, ox, oy, 16);
        og.addColorStop(0, '#ffffff');
        og.addColorStop(0.45, col);
        og.addColorStop(1, 'rgba(0,0,0,0)');
        fxCtx.fillStyle = og;
        fxCtx.beginPath();
        fxCtx.arc(ox, oy, 16, 0, Math.PI * 2);
        fxCtx.fill();
      }
    }

    // 粒子更新与绘制
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      const p = pt.life / pt.maxLife;
      const alpha = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      if (pt.kind === 'confetti') pt.vy += 120 * dt;
      if (pt.kind === 'spark') pt.vy += 180 * dt;

      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, Math.min(1, alpha));
      fxCtx.translate(pt.x, pt.y);
      fxCtx.rotate(pt.rot);
      if (pt.kind === 'ring') {
        fxCtx.strokeStyle = pt.color;
        fxCtx.lineWidth = Math.max(1, 5 * (1 - p));
        fxCtx.beginPath();
        fxCtx.arc(0, 0, 14 + pt.size * p, 0, Math.PI * 2);
        fxCtx.stroke();
      } else if (pt.kind === 'heart') {
        fxCtx.fillStyle = pt.color;
        fxCtx.font = `700 ${Math.round(pt.size)}px sans-serif`;
        fxCtx.textAlign = 'center';
        fxCtx.textBaseline = 'middle';
        fxCtx.fillText('♥', 0, 0);
      } else if (pt.kind === 'note') {
        fxCtx.fillStyle = pt.color;
        fxCtx.font = `800 ${Math.round(pt.size)}px sans-serif`;
        fxCtx.textAlign = 'center';
        fxCtx.textBaseline = 'middle';
        fxCtx.fillText('♪', 0, 0);
      } else if (pt.kind === 'confetti') {
        fxCtx.fillStyle = pt.color;
        fxCtx.fillRect(-pt.size * 0.5, -pt.size * 0.3, pt.size, pt.size * 0.6);
      } else if (pt.kind === 'spark') {
        fxCtx.fillStyle = pt.color;
        fxCtx.beginPath();
        fxCtx.ellipse(0, 0, pt.size * 1.4, pt.size * 0.45, 0, 0, Math.PI * 2);
        fxCtx.fill();
      } else if (pt.kind === 'flame' || pt.kind === 'smoke') {
        fxCtx.fillStyle = pt.color;
        fxCtx.beginPath();
        fxCtx.arc(0, 0, pt.size * (pt.kind === 'smoke' ? 0.8 + p * 0.7 : 1 - p * 0.45), 0, Math.PI * 2);
        fxCtx.fill();
      } else {
        fxCtx.fillStyle = pt.color;
        fxCtx.beginPath();
        fxCtx.arc(0, 0, pt.size, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.restore();
    }

    rafId = requestAnimationFrame(loop);
  };

  /* ---------- 交互事件（点剧场栏/空格推进，Esc 礼貌退出） ---------- */

  barEl.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).closest('button')) return;
    advanceBeat();
  });

  overlay.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).closest('#storyBar')) return;
    advanceBeat();
  });

  closeBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    close();
  });

  window.addEventListener('keydown', (ev) => {
    if (!active) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
    } else if (ev.key === 'Enter' || ev.code === 'Space') {
      if (actionsEl.children.length === 0) {
        ev.preventDefault();
        ev.stopPropagation();
        advanceBeat();
      }
    }
  });

  return {
    get isActive() {
      return active;
    },
    openCharacterHub,
    openPreBattle,
    openPostBattle,
    openPigGodAct,
    openPigGodShrineHub,
    close,
  };
}
