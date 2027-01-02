import {
  CHALLENGE_TIERS,
  SOCIAL_ROSTER,
  getSocialCharacter,
  loadSocialSave,
  saveSocialSave,
  type SocialCharacterDef,
  type SocialSaveData,
} from '../shared/social/roster';
import {
  PAIMON_ROAM_LINES,
  computePigGodQuestState,
  loadPigGodStorySave,
  markPigGodActCompleted,
  type PigGodActDef,
  type PigGodQuestState,
  type PigGodStorySave,
} from '../shared/social/pig-god-story';
import {
  DUEL_KEEPSAKES,
  MAX_EQUIPPED_KEEPSAKES,
  getKeepsakeById,
  getKeepsakesForEnemy,
  loadKeepsakeSave,
  saveKeepsakeSave,
  summarizeKeepsakeBonuses,
  toggleEquipKeepsake,
  unlockKeepsakesForVictory,
  type DuelKeepsakeDef,
  type DuelKeepsakeId,
  type KeepsakeSaveData,
} from '../shared/duel/keepsakes';
import type { DuelCharacterId } from '../shared/duel/types';
import { SCENE_H, SCENE_W, type CourtyardTimeOfDay } from './scene';
import {
  VILLAGE_ZONES,
  isVillagePointBlocked,
  renderVillageZone,
  resolveVillagePoint,
  type VillagePropDef,
  type VillageZoneId,
} from './village-scenes';
import { createDialogueStage } from './dialogue-stage';
import { playDialogueFoley, playDuelMoveSfx } from './duel-sfx';

export interface CourtyardController {
  readonly isOpen: boolean;
  readonly isDialogueActive: boolean;
  readonly currentZone: VillageZoneId;
  getEquippedKeepsakes(): DuelKeepsakeId[];
  openKeepsakes(): void;
  open(zone?: VillageZoneId): void;
  close(): void;
  /** 键盘方向移动（WASD）：传入归一化方向向量；null = 松开停止。非空时取消点地目的地与到达动作。 */
  setMoveInput(dir: { x: number; y: number } | null): void;
  showPostBattle(
    char: SocialCharacterDef,
    tier: 1 | 2 | 3,
    playerWon: boolean,
    onRematch: () => void,
    onReturnCourtyard: () => void,
  ): void;
  hideDialogue(): void;
}

export interface CourtyardHooks {
  clonePigSvg(): SVGElement;
  onKeepsakesChanged?(equipped: readonly DuelKeepsakeId[]): void;
  onOpenMoves?(): void;
  isExternalModalOpen?(): boolean;
  onStartPractice(): void;
  onStartChallenge(char: SocialCharacterDef, tier: 1 | 2 | 3): void;
}

interface AmbientDust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

interface NpcRuntime {
  def: SocialCharacterDef;
  el: HTMLButtonElement;
  body: HTMLElement;
  bubble: HTMLElement;
  tag: HTMLElement;
  prompt: HTMLElement;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  waitSec: number;
  nearPlayer: boolean;
}

const TIME_STORAGE_KEY = 'qunyou-courtyard-time';
const TIME_CYCLE: readonly CourtyardTimeOfDay[] = ['day', 'dusk', 'night'];
const TIME_LABELS: Record<CourtyardTimeOfDay, string> = {
  day: '☀️ 白昼',
  dusk: '🌇 黄昏',
  night: '🌙 星夜',
};

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`[courtyard] missing #${id}`);
  return node as T;
}

function loadSavedTime(systemDark: boolean): CourtyardTimeOfDay {
  try {
    const raw = localStorage.getItem(TIME_STORAGE_KEY);
    if (raw === 'day' || raw === 'dusk' || raw === 'night') return raw;
  } catch {
    // ignore
  }
  return systemDark ? 'night' : 'day';
}

export function createCourtyardController(hooks: CourtyardHooks): CourtyardController {
  const root = byId<HTMLElement>('courtyard');
  const bgCanvas = byId<HTMLCanvasElement>('cyBgCanvas');
  const fxCanvas = byId<HTMLCanvasElement>('cyFxCanvas');
  const bgCtx = bgCanvas.getContext('2d')!;
  const fxCtx = fxCanvas.getContext('2d')!;
  const stage = byId<HTMLElement>('cyStage');
  const npcsHost = byId<HTMLElement>('cyNpcs');
  const exitsHost = byId<HTMLElement>('cyExits');
  const propsHost = byId<HTMLElement>('cyProps');
  const practiceBtn = byId<HTMLButtonElement>('cyPracticeDummy');
  const timeBtn = byId<HTMLButtonElement>('cyTimeBtn');
  const keepsakeBtn = byId<HTMLButtonElement>('cyKeepsakeBtn');
  const movesBtn = byId<HTMLButtonElement>('cyMovesBtn');
  const dossierBtn = byId<HTMLButtonElement>('cyDossierBtn');
  const zoneTitleEl = byId<HTMLElement>('cyZoneTitle');
  const zoneSubEl = byId<HTMLElement>('cyZoneSub');
  const questPillBtn = byId<HTMLButtonElement>('cyQuestPill');
  const questTitleEl = byId<HTMLElement>('cyQuestTitle');
  const questSubEl = byId<HTMLElement>('cyQuestSub');
  const fadeCurtainEl = byId<HTMLElement>('cyFadeCurtain');
  const minimapEl = byId<HTMLElement>('cyMinimap');
  const playerEl = byId<HTMLElement>('cyPlayer');
  const paimonEl = byId<HTMLElement>('cyPaimon');
  const paimonBubbleEl = byId<HTMLElement>('cyPaimonBubble');
  const paimonBodyEl = paimonEl.querySelector<HTMLElement>('.cy-paimon-body');
  const keepsakeModal = byId<HTMLElement>('keepsakeModal');
  const keepsakeProgressPill = byId<HTMLElement>('keepsakeProgressPill');
  const keepsakeClearBtn = byId<HTMLButtonElement>('keepsakeClearBtn');
  const keepsakeFilterBar = byId<HTMLElement>('keepsakeFilterBar');
  const keepsakeSlotsEl = byId<HTMLElement>('keepsakeSlots');
  const keepsakeSummaryEl = byId<HTMLElement>('keepsakeSummary');
  const keepsakeGroupsEl = byId<HTMLElement>('keepsakeGroups');
  const keepsakeDetailEl = byId<HTMLElement>('keepsakeDetail');
  const keepsakeClose = byId<HTMLButtonElement>('keepsakeClose');
  const dossierModal = byId<HTMLElement>('dossierModal');
  const dossierQuestStrip = byId<HTMLElement>('dossierQuestStrip');
  const dossierGrid = byId<HTMLElement>('dossierGrid');
  const dossierClose = byId<HTMLButtonElement>('dossierClose');

  const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
  let timeOfDay: CourtyardTimeOfDay = loadSavedTime(Boolean(darkQuery?.matches));
  let currentZone: VillageZoneId = 'square';
  let transitioning = false;

  const syncTimeButton = (): void => {
    timeBtn.textContent = TIME_LABELS[timeOfDay];
    root.dataset.time = timeOfDay;
  };

  let save: SocialSaveData = loadSocialSave();
  let pigGodSave: PigGodStorySave = loadPigGodStorySave();
  let questState: PigGodQuestState = computePigGodQuestState(save, pigGodSave);
  let keepsakeSave: KeepsakeSaveData = loadKeepsakeSave({
    gojo: save.gojo.clearedTier,
    chef: save.chef.clearedTier,
    catpig: save.catpig.clearedTier,
  });

  const redrawBg = (): void => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    bgCanvas.width = Math.round(SCENE_W * dpr);
    bgCanvas.height = Math.round(SCENE_H * dpr);
    fxCanvas.width = Math.round(SCENE_W * dpr);
    fxCanvas.height = Math.round(SCENE_H * dpr);
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderVillageZone(bgCtx, currentZone, timeOfDay, {
      seals: questState.seals,
      ascended: questState.isAscended,
    });
  };
  syncTimeButton();

  timeBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const idx = TIME_CYCLE.indexOf(timeOfDay);
    timeOfDay = TIME_CYCLE[(idx + 1) % TIME_CYCLE.length];
    try {
      localStorage.setItem(TIME_STORAGE_KEY, timeOfDay);
    } catch {
      // ignore
    }
    syncTimeButton();
    redrawBg();
    playDialogueFoley('hop');
  });

  // 蝴蝶 / 萤火虫 & 落叶/孢子
  const critters = Array.from({ length: 10 }, (_, i) => ({
    baseX: 160 + ((i * 223) % (SCENE_W - 320)),
    baseY: 140 + ((i * 157) % (SCENE_H - 290)),
    rx: 46 + (i % 4) * 24,
    ry: 24 + (i % 3) * 16,
    speed: 0.45 + (i % 5) * 0.14,
    phase: i * 1.15,
    wingColor: i % 3 === 0 ? '#ffe580' : i % 3 === 1 ? '#ffd0e2' : '#d8f4ff',
  }));
  const motes = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 197 + 80) % (SCENE_W - 120)) + 60,
    y: ((i * 131 + 90) % (SCENE_H - 180)) + 90,
    vx: 10 + (i % 5) * 4,
    vy: 6 + (i % 3) * 3,
    phase: i * 0.9,
    r: 2 + (i % 3) * 1.1,
  }));
  const clickRipples: { x: number; y: number; life: number }[] = [];
  const dusts: AmbientDust[] = [];

  let openState = false;
  let playerX = VILLAGE_ZONES.square.defaultSpawn.x;
  let playerY = VILLAGE_ZONES.square.defaultSpawn.y;
  let playerFacingRight = false;
  let paimonX = playerX + 68;
  let paimonY = playerY - 40;
  let paimonBubbleTimer: number | undefined;
  let targetX = playerX;
  let targetY = playerY;
  /** 键盘方向移动（WASD，归一化向量）：非零时优先于点地目的地。 */
  let keyMoveX = 0;
  let keyMoveY = 0;
  let pendingArrivalAction: (() => void) | null = null;
  let portalCooldownSec = 0;
  let rafId = 0;
  let lastTs = 0;
  let dustTimer = 0;
  let steamTimer = 0;
  let idleBubbleTimer: number | undefined;
  let activeNpcs: NpcRuntime[] = [];
  let propWidgets: { btn: HTMLElement; x: number; y: number }[] = [];

  const setMoveInput = (dir: { x: number; y: number } | null): void => {
    if (dir === null) {
      keyMoveX = 0;
      keyMoveY = 0;
      return;
    }
    const len = Math.hypot(dir.x, dir.y);
    keyMoveX = len > 1e-3 ? dir.x / len : 0;
    keyMoveY = len > 1e-3 ? dir.y / len : 0;
    if (!openState || (keyMoveX === 0 && keyMoveY === 0)) return;
    // 键盘移动接管：取消点地目的地与「走到再触发」的到达动作。
    targetX = playerX;
    targetY = playerY;
    pendingArrivalAction = null;
  };

  // 分轴滑动一步：先走 X 再走 Y，撞到建筑/地物禁行区时停住该轴分量，实现沿墙滑行。
  const tryStep = (
    x: number,
    y: number,
    stepX: number,
    stepY: number,
  ): { x: number; y: number; movedX: boolean; movedY: boolean } => {
    let nx = x;
    let ny = y;
    if (stepX !== 0 && !isVillagePointBlocked(currentZone, x + stepX, y)) nx += stepX;
    if (stepY !== 0 && !isVillagePointBlocked(currentZone, nx, y + stepY)) ny += stepY;
    return { x: nx, y: ny, movedX: nx !== x, movedY: ny !== y };
  };

  const setPos = (el: HTMLElement, x: number, y: number): void => {
    el.style.left = `${((x / SCENE_W) * 100).toFixed(3)}%`;
    el.style.top = `${((y / SCENE_H) * 100).toFixed(3)}%`;
    el.style.zIndex = String(Math.round(y));
  };

  const spawnDustPuff = (x: number, y: number, color = 'rgba(240, 224, 184, 0.72)', count = 2): void => {
    for (let i = 0; i < count; i += 1) {
      dusts.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + 26 + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 34,
        vy: -14 - Math.random() * 22,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
        r: 4 + Math.random() * 4.5,
        color,
      });
    }
  };

  const syncMinimap = (): void => {
    for (const btn of minimapEl.querySelectorAll<HTMLButtonElement>('[data-zone]')) {
      const z = btn.dataset.zone as VillageZoneId;
      btn.classList.toggle('is-current', z === currentZone);
    }
  };

  const addAffinity = (id: DuelCharacterId, delta: number): void => {
    save[id].affinity = Math.max(0, save[id].affinity + delta);
    saveSocialSave(save);
  };

  const syncKeepsakeButton = (): void => {
    keepsakeBtn.textContent = `🎒 信物 ${keepsakeSave.equipped.length}/${MAX_EQUIPPED_KEEPSAKES}`;
    keepsakeBtn.classList.toggle('has-equipped', keepsakeSave.equipped.length > 0);
  };
  syncKeepsakeButton();

  const handleToggleKeepsake = (id: DuelKeepsakeId): { changed: boolean; equipped: boolean; reason?: 'locked' | 'full' } => {
    const res = toggleEquipKeepsake(keepsakeSave, id);
    if (res.changed) {
      syncKeepsakeButton();
      hooks.onKeepsakesChanged?.(keepsakeSave.equipped);
      playDialogueFoley(res.equipped ? 'affinity' : 'hop');
    }
    return res;
  };

  let keepsakeNoticeTimer: number | undefined;
  let keepsakeNoticeText = '';
  let keepsakeFilter: 'all' | 'unlocked' | DuelCharacterId = 'all';
  let selectedKeepsakeId: DuelKeepsakeId = DUEL_KEEPSAKES[0].id;

  const triggerKeepsakeToggle = (id: DuelKeepsakeId): void => {
    const res = handleToggleKeepsake(id);
    if (!res.changed && res.reason === 'full') {
      keepsakeNoticeText = `最多装备 ${MAX_EQUIPPED_KEEPSAKES} 件，先点击上方槽位卸下一件`;
      clearTimeout(keepsakeNoticeTimer);
      keepsakeNoticeTimer = window.setTimeout(() => {
        keepsakeNoticeText = '';
        if (!keepsakeModal.hidden) renderKeepsakeModal();
      }, 2600);
    } else {
      keepsakeNoticeText = '';
    }
    renderKeepsakeModal();
  };

  const renderKeepsakeModal = (): void => {
    // 0. 收集进度与一键卸下
    keepsakeProgressPill.textContent = `${keepsakeSave.unlocked.length}/${DUEL_KEEPSAKES.length}`;
    keepsakeClearBtn.hidden = keepsakeSave.equipped.length === 0;

    // 动态生成筛选标签（未来新增角色/章节信物自动适配，无需手写列）
    const filterItems: { id: 'all' | 'unlocked' | DuelCharacterId; label: string }[] = [
      { id: 'all', label: `全部 (${DUEL_KEEPSAKES.length})` },
      { id: 'unlocked', label: `已解锁 (${keepsakeSave.unlocked.length})` },
      ...SOCIAL_ROSTER.map((c) => ({ id: c.id as DuelCharacterId, label: c.name })),
    ];
    keepsakeFilterBar.innerHTML = '';
    for (const item of filterItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ks-filter-btn${keepsakeFilter === item.id ? ' is-active' : ''}`;
      btn.dataset.ksFilter = item.id;
      btn.textContent = item.label;
      keepsakeFilterBar.appendChild(btn);
    }

    // 1. 顶部 3 槽紧凑装备栏
    keepsakeSlotsEl.innerHTML = '';
    for (let i = 0; i < MAX_EQUIPPED_KEEPSAKES; i += 1) {
      const equippedId = keepsakeSave.equipped[i];
      const def = equippedId ? getKeepsakeById(equippedId) : undefined;
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = def ? 'keepsake-slot filled' : 'keepsake-slot empty';
      if (def) {
        slot.style.setProperty('--keepsake-accent', def.accent);
        slot.title = `点击卸下「${def.name}」`;
        slot.innerHTML = `
          <span class="keepsake-slot-icon">${def.icon}</span>
          <span class="keepsake-slot-meta"><strong>${def.name}</strong><em>${def.shortTag}</em></span>
          <span class="keepsake-slot-rm" aria-hidden="true">✕</span>
        `;
        slot.addEventListener('click', () => {
          selectedKeepsakeId = def.id;
          triggerKeepsakeToggle(def.id);
        });
      } else {
        slot.disabled = true;
        slot.innerHTML = `<span class="keepsake-slot-empty-num">${i + 1}</span><span>空槽位</span>`;
      }
      keepsakeSlotsEl.appendChild(slot);
    }

    // 2. 属性总览条（无装备且无提醒时收起，减少视觉噪音）
    keepsakeSummaryEl.innerHTML = '';
    if (keepsakeNoticeText) {
      keepsakeSummaryEl.hidden = false;
      const warn = document.createElement('span');
      warn.className = 'keepsake-summary-warn';
      warn.textContent = keepsakeNoticeText;
      keepsakeSummaryEl.appendChild(warn);
    } else {
      const pills = summarizeKeepsakeBonuses(keepsakeSave.equipped);
      keepsakeSummaryEl.hidden = pills.length === 0;
      for (const text of pills) {
        const span = document.createElement('span');
        span.className = 'keepsake-summary-pill';
        span.textContent = text;
        keepsakeSummaryEl.appendChild(span);
      }
    }

    // 3. 统一自适应网格（不按角色硬拆列，后续扩到几十件也能平滑滚动）
    const filteredList: DuelKeepsakeDef[] = DUEL_KEEPSAKES.filter((k) => {
      if (keepsakeFilter === 'all') return true;
      if (keepsakeFilter === 'unlocked') return keepsakeSave.unlocked.includes(k.id);
      return k.sourceChar === keepsakeFilter;
    });

    if (filteredList.length > 0 && !filteredList.some((k) => k.id === selectedKeepsakeId)) {
      selectedKeepsakeId = filteredList[0].id;
    }

    keepsakeGroupsEl.innerHTML = '';
    if (filteredList.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'keepsake-empty-state';
      empty.textContent = '暂未解锁信物，前往切磋群友猪即可获得。';
      keepsakeGroupsEl.appendChild(empty);
    } else {
      for (const keepsake of filteredList) {
        const unlocked = keepsakeSave.unlocked.includes(keepsake.id);
        const equipped = keepsakeSave.equipped.includes(keepsake.id);
        const selected = keepsake.id === selectedKeepsakeId;
        const sourceChar = getSocialCharacter(keepsake.sourceChar);
        const tierLabel = CHALLENGE_TIERS[keepsake.sourceTier - 1]?.label ?? `${keepsake.sourceTier}阶`;

        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `keepsake-card${unlocked ? ' is-unlocked' : ' is-locked'}${equipped ? ' is-equipped' : ''}${selected ? ' is-selected' : ''}`;
        tile.style.setProperty('--keepsake-accent', keepsake.accent);
        tile.dataset.keepsakeId = keepsake.id;
        tile.setAttribute('aria-pressed', String(selected));
        tile.innerHTML = `
          ${equipped ? '<span class="keepsake-tile-status" aria-hidden="true">已装</span>' : ''}
          <span class="keepsake-card-icon">${keepsake.icon}</span>
          <strong class="keepsake-tile-name">${keepsake.name}</strong>
          <span class="keepsake-tile-sub">${sourceChar.name} · ${tierLabel}</span>
        `;
        tile.addEventListener('click', () => {
          selectedKeepsakeId = keepsake.id;
          renderKeepsakeModal();
          playDialogueFoley('hop');
        });
        tile.addEventListener('dblclick', () => {
          if (unlocked) triggerKeepsakeToggle(keepsake.id);
        });
        keepsakeGroupsEl.appendChild(tile);
      }
    }

    // 4. 右侧聚焦详情面板（单件完整效果 + 唯一主操作按钮）
    const active =
      filteredList.find((k) => k.id === selectedKeepsakeId) ??
      getKeepsakeById(selectedKeepsakeId) ??
      DUEL_KEEPSAKES[0];
    keepsakeDetailEl.innerHTML = '';
    if (active) {
      const unlocked = keepsakeSave.unlocked.includes(active.id);
      const equipped = keepsakeSave.equipped.includes(active.id);
      const sourceChar = getSocialCharacter(active.sourceChar);
      const tierLabel = CHALLENGE_TIERS[active.sourceTier - 1]?.label ?? `${active.sourceTier}阶`;
      const isExtra = active.id === 'catpig-star';
      keepsakeDetailEl.style.setProperty('--keepsake-accent', active.accent);
      keepsakeDetailEl.innerHTML = `
        <div class="ks-detail-head">
          <span class="ks-detail-icon">${active.icon}</span>
          <div class="ks-detail-titles">
            <strong>${active.name}</strong>
            <span>${sourceChar.name} · ${isExtra ? `${tierLabel}额外掉落` : `${tierLabel}掉落`}</span>
          </div>
          <span class="ks-detail-state${equipped ? ' is-equipped' : unlocked ? ' is-unlocked' : ''}">
            ${equipped ? '已装备' : unlocked ? '已解锁' : '未解锁'}
          </span>
        </div>
        <div class="keepsake-card-tag">${active.shortTag}</div>
        <p class="ks-detail-desc">${active.description}</p>
        <p class="ks-detail-tip">${unlocked ? '提示：双击左侧图标也可快速装卸' : `战胜「${sourceChar.name}」${tierLabel}后自动收入行囊`}</p>
      `;

      const foot = document.createElement('div');
      foot.className = 'ks-detail-foot';
      if (unlocked) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = equipped ? 'st-btn subtle' : 'st-btn primary';
        btn.textContent = equipped ? '卸下信物' : '装备信物';
        btn.addEventListener('click', () => triggerKeepsakeToggle(active.id));
        foot.appendChild(btn);
      } else {
        const goBtn = document.createElement('button');
        goBtn.type = 'button';
        goBtn.className = 'st-btn primary';
        goBtn.textContent = `前往挑战 · ${sourceChar.name}`;
        goBtn.addEventListener('click', () => {
          keepsakeModal.hidden = true;
          travelToZone(sourceChar.homeZone, undefined, () => dialogueStage.openPreBattle(sourceChar));
        });
        foot.appendChild(goBtn);
      }
      keepsakeDetailEl.appendChild(foot);
    }
  };

  keepsakeFilterBar.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-ks-filter]');
    const next = btn?.dataset.ksFilter;
    if (!next) return;
    if (next === 'all' || next === 'unlocked' || SOCIAL_ROSTER.some((c) => c.id === next)) {
      keepsakeFilter = next as 'all' | 'unlocked' | DuelCharacterId;
      keepsakeGroupsEl.scrollTop = 0;
      renderKeepsakeModal();
      playDialogueFoley('hop');
    }
  });

  keepsakeClearBtn.addEventListener('click', () => {
    if (keepsakeSave.equipped.length === 0) return;
    keepsakeSave.equipped = [];
    saveKeepsakeSave(keepsakeSave);
    syncKeepsakeButton();
    hooks.onKeepsakesChanged?.(keepsakeSave.equipped);
    keepsakeNoticeText = '';
    playDialogueFoley('hop');
    renderKeepsakeModal();
  });

  const openKeepsakes = (): void => {
    dossierModal.hidden = true;
    keepsakeNoticeText = '';
    renderKeepsakeModal();
    keepsakeModal.hidden = false;
    playDialogueFoley('hop');
  };

  const syncQuestUi = (): void => {
    questState = computePigGodQuestState(save, pigGodSave);
    questTitleEl.textContent = questState.trackerTitle;
    questSubEl.textContent = questState.trackerSub;
    questPillBtn.classList.toggle('has-unread', questState.hasUnreadAct);
    playerEl.classList.toggle('is-ascended', questState.isAscended);
    const playerTag = playerEl.querySelector<HTMLElement>('.cy-npc-tag');
    if (playerTag) playerTag.textContent = questState.isAscended ? '✦ 初印旅猪' : '你';
    const statueBtn = propsHost.querySelector<HTMLElement>('.cy-prop-statue');
    if (statueBtn) {
      statueBtn.classList.toggle('has-unread', questState.hasUnreadAct);
      const pill = statueBtn.querySelector<HTMLElement>('.cy-prop-pill');
      if (pill) {
        pill.textContent = questState.hasUnreadAct
          ? `✦ 初境神像 · 新神谕`
          : questState.isAscended
            ? `✦ 初境神像 · 第一卷毕`
            : `✦ 初境猪神像 (${questState.sealCount}/3)`;
      }
    }
    if (currentZone === 'square') redrawBg();
  };

  const playPigGodAct = (act: PigGodActDef): void => {
    dialogueStage.openPigGodAct(
      act,
      questState,
      (finaleChoice) => {
        markPigGodActCompleted(pigGodSave, act.id, finaleChoice);
        syncQuestUi();
      },
      () => openPigGodShrine(true),
    );
  };

  const openPigGodShrine = (forceHub = false): void => {
    syncQuestUi();
    if (!forceHub && questState.nextPlayableAct) {
      playPigGodAct(questState.nextPlayableAct);
      return;
    }
    dialogueStage.openPigGodShrineHub(
      questState,
      (act) => playPigGodAct(act),
      (charId) => {
        const c = getSocialCharacter(charId);
        travelToZone(c.homeZone, undefined, () => dialogueStage.openCharacterHub(c));
      },
    );
  };

  const dialogueStage = createDialogueStage({
    clonePigSvg: hooks.clonePigSvg,
    getSave: () => save,
    getKeepsakeSave: () => keepsakeSave,
    isPlayerAscended: () => questState.isAscended,
    onAddAffinity: addAffinity,
    onToggleEquipKeepsake: handleToggleKeepsake,
    onOpenKeepsakeModal: () => {
      dialogueStage.close();
      open();
      openKeepsakes();
    },
    onLaunchChallenge: (char, tier) => {
      close();
      hooks.onStartChallenge(char, tier);
    },
    onVisibilityChange: (dlgActive) => {
      root.classList.toggle('theatre-active', dlgActive);
    },
  });

  // 装配稻草木桩、玩家小猪与浮空向导猪蒙 SVG
  const practiceBody = practiceBtn.querySelector<HTMLElement>('.cy-npc-body');
  if (practiceBody) practiceBody.appendChild(hooks.clonePigSvg());
  const playerBody = playerEl.querySelector<HTMLElement>('.cy-npc-body');
  if (playerBody) playerBody.appendChild(hooks.clonePigSvg());
  if (paimonBodyEl) paimonBodyEl.appendChild(hooks.clonePigSvg());

  const showPaimonLine = (line: string, ms = 2600): void => {
    paimonBubbleEl.textContent = line;
    paimonBubbleEl.hidden = false;
    clearTimeout(paimonBubbleTimer);
    paimonBubbleTimer = window.setTimeout(() => {
      paimonBubbleEl.hidden = true;
    }, ms);
  };

  /* ---------- 互动道具动作处理 ---------- */

  // 场景里只有真有用的东西可交互（告示牌=图鉴、木桩=练习、猪神像=猪神任务共鸣）；其余纯装饰不抢点击
  const triggerPropAction = (prop: VillagePropDef): void => {
    if (prop.kind === 'notice') {
      openDossier();
      return;
    }
    if (prop.kind === 'statue') {
      openPigGodShrine(false);
      return;
    }
    playDialogueFoley('clash');
    practiceBtn.classList.add('wobble');
    spawnDustPuff(prop.x, prop.y - 8, '#f0ce78', 8);
    setTimeout(() => {
      practiceBtn.classList.remove('wobble');
      close();
      hooks.onStartPractice();
    }, 260);
  };

  /* ---------- 场景切换与实体装配 ---------- */

  const loadZoneImmediate = (
    zoneId: VillageZoneId,
    spawn?: { x: number; y: number },
  ): void => {
    currentZone = zoneId;
    const def = VILLAGE_ZONES[zoneId];
    zoneTitleEl.textContent = def.name;
    zoneSubEl.textContent = def.subtitle;
    root.dataset.zone = zoneId;
    dusts.length = 0;
    clickRipples.length = 0;
    pendingArrivalAction = null;
    portalCooldownSec = 0.75;

    const spawnPoint = resolveVillagePoint(
      zoneId,
      spawn?.x ?? def.defaultSpawn.x,
      spawn?.y ?? def.defaultSpawn.y,
    );
    playerX = spawnPoint.x;
    playerY = spawnPoint.y;
    paimonX = Math.max(70, Math.min(SCENE_W - 70, playerX + (playerFacingRight ? -68 : 68)));
    paimonY = Math.max(80, playerY - 48);
    targetX = playerX;
    targetY = playerY;
    setPos(playerEl, playerX, playerY);
    setPos(paimonEl, paimonX, paimonY);
    paimonEl.style.zIndex = String(Math.round(playerY + 18));
    paimonBubbleEl.hidden = true;

    // 1. 仅广场展示稻草木桩
    propWidgets = [];
    const practiceProp = def.props.find((p) => p.kind === 'practice');
    practiceBtn.hidden = !practiceProp;
    if (practiceProp) {
      setPos(practiceBtn, practiceProp.x, practiceProp.y);
      propWidgets.push({ btn: practiceBtn, x: practiceProp.x, y: practiceProp.y });
    }

    // 2. 构建当前场景的互动道具热区（标签默认隐藏，靠近或悬停才显示，避免浮字堆满画面）
    propsHost.innerHTML = '';
    for (const prop of def.props) {
      if (prop.kind === 'practice') continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cy-prop cy-prop-${prop.kind}`;
      btn.dataset.propId = prop.id;
      btn.innerHTML = `<span class="cy-prop-pill">${prop.label}</span>`;
      setPos(btn, prop.x, prop.y);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!dossierModal.hidden || !keepsakeModal.hidden || dialogueStage.isActive || transitioning) return;
        triggerPropAction(prop);
      });
      propsHost.appendChild(btn);
      propWidgets.push({ btn, x: prop.x, y: prop.y });
    }

    // 3. 构建当前场景的 RPG 道路出口传送牌
    exitsHost.innerHTML = '';
    for (const ex of def.exits) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cy-exit-btn dir-${ex.direction}`;
      btn.dataset.targetZone = ex.targetZone;
      btn.innerHTML = `<strong>${ex.label}</strong>`;
      setPos(btn, ex.x, ex.y);
      btn.style.zIndex = '700';
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!dossierModal.hidden || !keepsakeModal.hidden || dialogueStage.isActive || transitioning) return;
        // 点击路标：小猪走向出口或近距直接切换场景
        if (Math.hypot(ex.x - playerX, ex.y - playerY) < 160) {
          travelToZone(ex.targetZone, { x: ex.arrivalX, y: ex.arrivalY });
        } else {
          targetX = ex.x;
          targetY = ex.y;
          clickRipples.push({ x: ex.x, y: ex.y, life: 0 });
          playDuelMoveSfx();
          pendingArrivalAction = () => travelToZone(ex.targetZone, { x: ex.arrivalX, y: ex.arrivalY });
        }
      });
      exitsHost.appendChild(btn);
    }

    // 4. 仅装载居住在当前场景的群友猪 NPC！
    npcsHost.innerHTML = '';
    activeNpcs = [];
    const residents = SOCIAL_ROSTER.filter((c) => c.homeZone === zoneId);
    for (const [idx, c] of residents.entries()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cy-npc char-${c.id}`;
      btn.dataset.charId = c.id;
      setPos(btn, c.homePos.x, c.homePos.y);
      btn.style.setProperty('--cy-accent', c.accent);
      btn.style.setProperty('--cy-phase', `${(idx * -0.9).toFixed(2)}s`);

      const bubble = document.createElement('span');
      bubble.className = 'cy-npc-bubble';
      bubble.hidden = true;

      const prompt = document.createElement('span');
      prompt.className = 'cy-npc-prompt';
      prompt.textContent = '点击互动 🎭';
      prompt.hidden = true;

      const tag = document.createElement('span');
      tag.className = 'cy-npc-tag';
      tag.textContent = c.name;

      const shadow = document.createElement('span');
      shadow.className = 'cy-shadow';
      shadow.setAttribute('aria-hidden', 'true');

      const body = document.createElement('span');
      body.className = 'cy-npc-body';
      if (c.homePos.x < 670) body.classList.add('flip');
      body.appendChild(hooks.clonePigSvg());

      btn.append(bubble, prompt, tag, shadow, body);

      const rt: NpcRuntime = {
        def: c,
        el: btn,
        body,
        bubble,
        tag,
        prompt,
        x: c.homePos.x,
        y: c.homePos.y,
        targetX: c.homePos.x,
        targetY: c.homePos.y,
        waitSec: 2.2,
        nearPlayer: false,
      };
      activeNpcs.push(rt);

      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!dossierModal.hidden || !keepsakeModal.hidden || dialogueStage.isActive || transitioning) return;
        const destX = Math.max(120, Math.min(1220, rt.x + (playerX >= rt.x ? 120 : -120)));
        const destY = Math.max(190, Math.min(660, rt.y + 18));
        targetX = destX;
        targetY = destY;
        clickRipples.push({ x: destX, y: destY, life: 0 });
        playDuelMoveSfx();
        if (Math.hypot(destX - playerX, destY - playerY) <= 150) {
          pendingArrivalAction = null;
          dialogueStage.openCharacterHub(c);
        } else {
          pendingArrivalAction = () => dialogueStage.openCharacterHub(c);
        }
      });
      npcsHost.appendChild(btn);
    }

    syncMinimap();
    syncQuestUi();
    if (currentZone !== 'square') redrawBg();
  };

  const travelToZone = (
    zoneId: VillageZoneId,
    spawn?: { x: number; y: number },
    afterTravel?: () => void,
  ): void => {
    if (transitioning) return;
    if (zoneId === currentZone && !spawn) {
      afterTravel?.();
      return;
    }
    transitioning = true;
    playDialogueFoley('hop');
    fadeCurtainEl.classList.add('active');
    setTimeout(() => {
      loadZoneImmediate(zoneId, spawn);
      setTimeout(() => {
        fadeCurtainEl.classList.remove('active');
        transitioning = false;
        afterTravel?.();
      }, 60);
    }, 190);
  };

  // 小地图一键快速前往任意村庄场景！
  for (const btn of minimapEl.querySelectorAll<HTMLButtonElement>('[data-zone]')) {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!dossierModal.hidden || !keepsakeModal.hidden || dialogueStage.isActive || transitioning) return;
      const z = btn.dataset.zone as VillageZoneId;
      if (z && z !== currentZone) travelToZone(z);
    });
  }

  /* ---------- 悬赏告示牌：群友战绩与对策图鉴弹窗 ---------- */

  const openDossier = (): void => {
    syncQuestUi();
    dossierQuestStrip.innerHTML = '';
    const stripLabel = document.createElement('span');
    stripLabel.className = 'dqs-label';
    stripLabel.textContent = `✦ ${questState.volumeLabel} (${questState.sealCount}/3 初印)`;
    dossierQuestStrip.appendChild(stripLabel);
    for (const item of questState.acts) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `dqs-chip${item.completed ? ' is-done' : item.unlocked ? ' is-ready' : ''}`;
      chip.disabled = !item.unlocked;
      chip.title = item.unlocked ? `点击播放「${item.def.title}」` : item.def.unlockHint;
      chip.textContent = item.completed ? `✓ ${item.def.shortLabel}` : item.unlocked ? `✦ ${item.def.shortLabel}` : `🔒 ${item.def.shortLabel}`;
      chip.addEventListener('click', () => {
        dossierModal.hidden = true;
        travelToZone('square', undefined, () => playPigGodAct(item.def));
      });
      dossierQuestStrip.appendChild(chip);
    }
    for (const future of questState.futureVolumes) {
      const nextChip = document.createElement('span');
      nextChip.className = 'dqs-chip is-future';
      nextChip.title = future.hint;
      nextChip.textContent = `⏳ ${future.chapterTag} · ${future.title}`;
      dossierQuestStrip.appendChild(nextChip);
    }

    dossierGrid.innerHTML = '';
    for (const c of SOCIAL_ROSTER) {
      const rec = save[c.id];
      const stars = '★'.repeat(Math.min(3, rec.clearedTier)) + '☆'.repeat(Math.max(0, 3 - rec.clearedTier));
      const card = document.createElement('article');
      card.className = `dossier-card char-${c.id}`;
      card.style.setProperty('--card-accent', c.accent);

      const avatarWrap = document.createElement('div');
      avatarWrap.className = 'dossier-avatar';
      avatarWrap.appendChild(hooks.clonePigSvg());

      const info = document.createElement('div');
      info.className = 'dossier-info';
      const unlockedEp = c.episodes.filter((ep) => rec.affinity >= ep.minAffinity).length;
      const keepsakesForEnemy = getKeepsakesForEnemy(c.id);
      const ownedKeepsakes = keepsakesForEnemy.filter((r) => keepsakeSave.unlocked.includes(r.id)).length;
      info.innerHTML = `
        <div class="dossier-head">
          <strong>${c.name}</strong>
          <span class="dossier-title">${c.title}</span>
          <span class="dossier-stars">${stars}</span>
        </div>
        <div class="dossier-stats">♥ ${rec.affinity} · 胜 ${rec.wins}/${rec.matches} · 剧情 ${unlockedEp}/${c.episodes.length} · 信物 ${ownedKeepsakes}/${keepsakesForEnemy.length}</div>
        <div class="dossier-badges">${c.traitBadges.map((b) => `<span>${b}</span>`).join('')}</div>
        <p class="dossier-tip"><strong>对策：</strong>${c.counterTips}</p>
      `;

      const foot = document.createElement('div');
      foot.className = 'dossier-actions';
      const chatBtn = document.createElement('button');
      chatBtn.type = 'button';
      chatBtn.className = 'st-btn';
      chatBtn.textContent = '🎭 拜访剧场';
      chatBtn.addEventListener('click', () => {
        dossierModal.hidden = true;
        travelToZone(c.homeZone, undefined, () => dialogueStage.openCharacterHub(c));
      });
      const fightBtn = document.createElement('button');
      fightBtn.type = 'button';
      fightBtn.className = 'st-btn primary';
      fightBtn.textContent = '⚔️ 前往切磋';
      fightBtn.addEventListener('click', () => {
        dossierModal.hidden = true;
        travelToZone(c.homeZone, undefined, () => dialogueStage.openPreBattle(c));
      });
      foot.append(chatBtn, fightBtn);
      info.appendChild(foot);
      card.append(avatarWrap, info);
      dossierGrid.appendChild(card);
    }
    dossierModal.hidden = false;
    playDialogueFoley('hop');
  };

  keepsakeBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    openKeepsakes();
  });
  movesBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    dossierModal.hidden = true;
    keepsakeModal.hidden = true;
    hooks.onOpenMoves?.();
  });
  keepsakeClose.addEventListener('click', () => {
    keepsakeModal.hidden = true;
  });
  keepsakeModal.addEventListener('click', (ev) => {
    if (ev.target === keepsakeModal) keepsakeModal.hidden = true;
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    if (!keepsakeModal.hidden) {
      ev.preventDefault();
      keepsakeModal.hidden = true;
    } else if (!dossierModal.hidden) {
      ev.preventDefault();
      dossierModal.hidden = true;
    }
  });

  dossierBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    keepsakeModal.hidden = true;
    openDossier();
  });
  questPillBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (!dossierModal.hidden || !keepsakeModal.hidden || dialogueStage.isActive || transitioning) return;
    if (currentZone !== 'square') {
      travelToZone('square', undefined, () => openPigGodShrine(false));
    } else {
      openPigGodShrine(false);
    }
  });
  dossierClose.addEventListener('click', () => {
    dossierModal.hidden = true;
  });
  dossierModal.addEventListener('click', (ev) => {
    if (ev.target === dossierModal) dossierModal.hidden = true;
  });

  practiceBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (!dossierModal.hidden || !keepsakeModal.hidden || dialogueStage.isActive || transitioning) return;
    const prop = VILLAGE_ZONES.square.props.find((p) => p.kind === 'practice');
    if (prop) triggerPropAction(prop);
  });

  // 点地溜达
  stage.addEventListener('pointerdown', (ev) => {
    // 鼠标点地/点 NPC 接管移动：取消键盘方向移动（后输入者生效，与战斗场地一致）。
    keyMoveX = 0;
    keyMoveY = 0;
    if (!openState || dialogueStage.isActive || !dossierModal.hidden || !keepsakeModal.hidden || transitioning) return;
    if ((ev.target as HTMLElement).closest('.cy-npc, .cy-prop, .cy-exit-btn')) return;
    const rect = root.getBoundingClientRect();
    const sx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * SCENE_W;
    const sy = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * SCENE_H;
    // 若点在障碍物里，沿「玩家→落点」方向退回最后一个可站立点，避免撞上建筑/地物背面卡住
    const px0 = Math.max(60, Math.min(1280, sx));
    const py0 = Math.max(80, Math.min(700, sy));
    let px1 = px0;
    let py1 = py0;
    if (isVillagePointBlocked(currentZone, px1, py1)) {
      const vx = px0 - playerX;
      const vy = py0 - playerY;
      const len = Math.hypot(vx, vy);
      px1 = playerX;
      py1 = playerY;
      for (let d = 10; d < len; d += 8) {
        const qx = playerX + (vx / len) * d;
        const qy = playerY + (vy / len) * d;
        if (isVillagePointBlocked(currentZone, qx, qy)) break;
        px1 = qx;
        py1 = qy;
      }
    }
    const rawTarget = resolveVillagePoint(currentZone, px1, py1);
    targetX = rawTarget.x;
    targetY = rawTarget.y;
    pendingArrivalAction = null;
    clickRipples.push({ x: targetX, y: targetY, life: 0 });
    playDuelMoveSfx();
  });

  /* ---------- 活灵活现的多场景 RPG 村庄主循环 ---------- */

  const stepLoop = (ts: number): void => {
    if (!openState) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const now = ts * 0.001;
    if (portalCooldownSec > 0) portalCooldownSec = Math.max(0, portalCooldownSec - dt);

    // 1. 玩家小猪移动 + 脚步烟尘 + 自动走入路标出口切换场景！
    if (!dialogueStage.isActive && !transitioning) {
      const modalOpen = !dossierModal.hidden || !keepsakeModal.hidden || Boolean(hooks.isExternalModalOpen?.());
      const keyWalking = !modalOpen && (keyMoveX !== 0 || keyMoveY !== 0);
      let dirX = 0;
      let dirY = 0;
      let step = 0;
      if (keyWalking) {
        dirX = keyMoveX;
        dirY = keyMoveY;
        step = 340 * dt;
        // 键盘走位期间持续清除点地目的地，松开按键即原地停住。
        targetX = playerX;
        targetY = playerY;
      } else {
        const dx = targetX - playerX;
        const dy = targetY - playerY;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          dirX = dx / dist;
          dirY = dy / dist;
          step = Math.min(dist, 340 * dt);
        }
      }
      const moving = step > 0;
      playerEl.classList.toggle('walking', moving);
      if (moving) {
        const next = tryStep(playerX, playerY, dirX * step, dirY * step);
        playerX = next.x;
        playerY = next.y;
        playerEl.classList.toggle('walking', next.movedX || next.movedY);
        setPos(playerEl, playerX, playerY);
        if (Math.abs(dirX) > 0.01) playerFacingRight = dirX > 0;
        if (playerBody) playerBody.classList.toggle('flip', playerFacingRight);
        dustTimer += dt;
        if (next.movedX || next.movedY) {
          if (dustTimer >= 0.14) {
            dustTimer = 0;
            spawnDustPuff(playerX, playerY, 'rgba(235, 224, 190, 0.65)', 1);
          }
        }

        // 走到场景边缘的 RPG 道路出口自动触发场景切换！
        if (portalCooldownSec <= 0 && !pendingArrivalAction) {
          for (const ex of VILLAGE_ZONES[currentZone].exits) {
            if (Math.hypot(playerX - ex.x, playerY - ex.y) <= 58) {
              travelToZone(ex.targetZone, { x: ex.arrivalX, y: ex.arrivalY });
              break;
            }
          }
        }
      } else if (pendingArrivalAction) {
        const fn = pendingArrivalAction;
        pendingArrivalAction = null;
        fn();
      }

      // 1a2. 互动道具只在玩家靠近时露出标签
      for (const w of propWidgets) {
        w.btn.classList.toggle('is-near', Math.hypot(playerX - w.x, playerY - w.y) <= 255);
      }

      // 1b. 浮空向导「猪蒙」柔和弹簧跟随玩家斜后上方
      const desiredPx = Math.max(64, Math.min(SCENE_W - 64, playerX + (playerFacingRight ? -68 : 68)));
      const desiredPy = Math.max(76, playerY - 48 + Math.sin(now * 2.5) * 6);
      const followRate = Math.min(1, dt * 4.4);
      const prevPx = paimonX;
      paimonX += (desiredPx - paimonX) * followRate;
      paimonY += (desiredPy - paimonY) * followRate;
      setPos(paimonEl, paimonX, paimonY);
      paimonEl.style.zIndex = String(Math.round(playerY + 18));
      if (paimonBodyEl) {
        const lookRight = Math.abs(paimonX - prevPx) > 0.4 ? paimonX > prevPx : playerFacingRight;
        paimonBodyEl.classList.toggle('flip', lookRight);
      }

      // 2. 当前场景居民 NPC 轻轻溜达 & 靠近互动招呼
      for (const n of activeNpcs) {
        const pDist = Math.hypot(playerX - n.x, playerY - n.y);
        const nowNear = pDist <= 195;
        if (nowNear && !n.nearPlayer) {
          n.nearPlayer = true;
          n.prompt.hidden = false;
          n.el.classList.add('is-near');
          if (n.bubble.hidden) {
            const line = n.def.proximityLines[Math.floor(Math.random() * n.def.proximityLines.length)];
            n.bubble.textContent = line;
            n.bubble.hidden = false;
            setTimeout(() => {
              n.bubble.hidden = true;
            }, 2200);
          }
        } else if (!nowNear && n.nearPlayer) {
          n.nearPlayer = false;
          n.prompt.hidden = true;
          n.el.classList.remove('is-near');
        }

        if (nowNear) {
          n.el.classList.remove('walking');
          n.body.classList.toggle('flip', playerX > n.x);
          continue;
        }

        const ndx = n.targetX - n.x;
        const ndy = n.targetY - n.y;
        const ndist = Math.hypot(ndx, ndy);
        if (ndist > 3) {
          const step = Math.min(ndist, 62 * dt);
          const next = tryStep(n.x, n.y, (ndx / ndist) * step, (ndy / ndist) * step);
          n.x = next.x;
          n.y = next.y;
          setPos(n.el, n.x, n.y);
          n.body.classList.toggle('flip', ndx > 0.5);
          if (next.movedX || next.movedY) {
            n.el.classList.add('walking');
          } else {
            n.el.classList.remove('walking');
            n.targetX = n.x;
            n.targetY = n.y;
          }
        } else {
          n.el.classList.remove('walking');
          n.waitSec -= dt;
          if (n.waitSec <= 0) {
            n.waitSec = 3.0 + Math.random() * 3.5;
            const ang = Math.random() * Math.PI * 2;
            const rad = 18 + Math.random() * 44;
            const wander = resolveVillagePoint(
              currentZone,
              n.def.homePos.x + Math.cos(ang) * rad,
              n.def.homePos.y + Math.sin(ang) * (rad * 0.55),
            );
            n.targetX = wander.x;
            n.targetY = wander.y;
          }
        }
      }
    }

    // 3. 分场景专属环境粒子生成
    steamTimer += dt;
    if (steamTimer >= 0.22) {
      steamTimer = 0;
      if (currentZone === 'tavern') {
        // 食肆街炒锅热气 + 旺火火星
        dusts.push({
          x: 408 + (Math.random() - 0.5) * 28,
          y: 282,
          vx: 8 + (Math.random() - 0.5) * 16,
          vy: -28 - Math.random() * 20,
          life: 0,
          maxLife: 1.25,
          r: 7 + Math.random() * 6,
          color: Math.random() < 0.28 ? 'rgba(255, 168, 78, 0.78)' : 'rgba(255, 248, 232, 0.44)',
        });
      } else if (currentZone === 'glade') {
        // 魔法林星月坩埚星泡
        dusts.push({
          x: 896 + (Math.random() - 0.5) * 24,
          y: 454,
          vx: (Math.random() - 0.5) * 18,
          vy: -32 - Math.random() * 18,
          life: 0,
          maxLife: 1.2,
          r: 3.5 + Math.random() * 4,
          color: Math.random() < 0.5 ? 'rgba(214, 152, 255, 0.8)' : 'rgba(255, 228, 134, 0.75)',
        });
      } else if (currentZone === 'square') {
        // 广场猪神像喷泉水花 + 已点亮神印的上升灵光粒子
        const ang = Math.random() * Math.PI * 2;
        dusts.push({
          x: 670 + Math.cos(ang) * 8,
          y: 326,
          vx: Math.cos(ang) * (24 + Math.random() * 26),
          vy: -22 + Math.sin(ang) * 14,
          life: 0,
          maxLife: 0.65,
          r: 3 + Math.random() * 2.5,
          color: 'rgba(205, 244, 255, 0.72)',
        });
        const litColors: string[] = [];
        if (questState.seals.gojo) litColors.push('rgba(102, 186, 255, 0.85)');
        if (questState.seals.chef) litColors.push('rgba(255, 146, 78, 0.85)');
        if (questState.seals.catpig) litColors.push('rgba(206, 152, 255, 0.85)');
        if (questState.isAscended) litColors.push('rgba(255, 224, 112, 0.92)');
        if (litColors.length > 0) {
          const c = litColors[Math.floor(Math.random() * litColors.length)];
          dusts.push({
            x: 670 + (Math.random() - 0.5) * 68,
            y: 344 + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 14,
            vy: -36 - Math.random() * 24,
            life: 0,
            maxLife: 1.05,
            r: 2.8 + Math.random() * 2.6,
            color: c,
          });
        }
      }
    }

    // 4. 绘制环境特效画布
    fxCtx.clearRect(0, 0, SCENE_W, SCENE_H);

    // 广场猪神像喷泉水面涟漪 + 神印全亮神圣光环脉冲
    if (currentZone === 'square') {
      for (let rIdx = 0; rIdx < 2; rIdx += 1) {
        const rp = (now * 0.5 + rIdx * 0.5) % 1;
        fxCtx.strokeStyle = `rgba(225, 248, 255, ${((1 - rp) * 0.42).toFixed(3)})`;
        fxCtx.lineWidth = 1.8;
        fxCtx.beginPath();
        fxCtx.ellipse(670, 376, 18 + rp * 48, 8 + rp * 22, 0, 0, Math.PI * 2);
        fxCtx.stroke();
      }
      if (questState.sealCount > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 2.4);
        const radius = questState.sealCount >= 3 ? 62 : 42;
        const g = fxCtx.createRadialGradient(670, 316, 4, 670, 316, radius);
        g.addColorStop(
          0,
          questState.sealCount >= 3
            ? `rgba(255, 232, 138, ${(0.34 + pulse * 0.18).toFixed(3)})`
            : `rgba(255, 224, 150, ${(0.18 + pulse * 0.1).toFixed(3)})`,
        );
        g.addColorStop(1, 'rgba(255, 212, 92, 0)');
        fxCtx.fillStyle = g;
        fxCtx.beginPath();
        fxCtx.arc(670, 316, radius, 0, Math.PI * 2);
        fxCtx.fill();
      }
    }

    // 竹林神社：五条猪无下限双色灵光环绕
    if (currentZone === 'shrine') {
      for (const [offset, col] of [
        [0, 'rgba(102, 196, 255, 0.75)'],
        [Math.PI, 'rgba(255, 110, 138, 0.7)'],
      ] as const) {
        const ox = 540 + Math.cos(now * 1.15 + offset) * 116;
        const oy = 412 + Math.sin(now * 1.15 + offset) * 60;
        const g = fxCtx.createRadialGradient(ox, oy, 1, ox, oy, 16);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        fxCtx.fillStyle = g;
        fxCtx.beginPath();
        fxCtx.arc(ox, oy, 16, 0, Math.PI * 2);
        fxCtx.fill();
      }
    }

    // 分场景漂浮微粒（竹林飘翠竹叶 / 食肆飘暖火星 / 魔法林飘星尘 / 广场飘阳光微尘）
    for (const m of motes) {
      m.x += m.vx * dt;
      m.y += (m.vy + Math.sin(now * 1.6 + m.phase) * 8) * dt;
      if (m.x > SCENE_W - 20) m.x = 20;
      if (m.y > SCENE_H - 30) m.y = 40;
      if (m.y < 30) m.y = SCENE_H - 40;
      if (currentZone === 'shrine') {
        fxCtx.save();
        fxCtx.translate(m.x, m.y);
        fxCtx.rotate(now * 1.2 + m.phase);
        fxCtx.fillStyle = 'rgba(128, 212, 116, 0.65)';
        fxCtx.beginPath();
        fxCtx.ellipse(0, 0, 6.5, 2.3, 0, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();
      } else {
        const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(now * 2.2 + m.phase));
        fxCtx.fillStyle =
          currentZone === 'glade'
            ? `rgba(218, 164, 255, ${alpha.toFixed(3)})`
            : currentZone === 'tavern'
              ? `rgba(255, 186, 102, ${alpha.toFixed(3)})`
              : `rgba(255, 250, 210, ${alpha.toFixed(3)})`;
        fxCtx.beginPath();
        fxCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        fxCtx.fill();
      }
    }

    // 蝴蝶（白昼）或 萤火虫（黄昏/星夜/魔法林常驻）
    const fireflyMode = timeOfDay !== 'day' || currentZone === 'glade';
    for (const c of critters) {
      const cx = c.baseX + Math.sin(now * c.speed + c.phase) * c.rx;
      const cy = c.baseY + Math.cos(now * c.speed * 1.3 + c.phase) * c.ry;
      if (!fireflyMode) {
        const flap = 0.35 + 0.65 * Math.abs(Math.sin(now * 12 + c.phase));
        fxCtx.save();
        fxCtx.translate(cx, cy);
        fxCtx.fillStyle = c.wingColor;
        fxCtx.beginPath();
        fxCtx.ellipse(-4 * flap, -2, 5 * flap, 3.2, -0.3, 0, Math.PI * 2);
        fxCtx.ellipse(4 * flap, -2, 5 * flap, 3.2, 0.3, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();
      } else {
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 3.4 + c.phase));
        const g = fxCtx.createRadialGradient(cx, cy, 1, cx, cy, 12);
        g.addColorStop(
          0,
          currentZone === 'glade'
            ? `rgba(224, 178, 255, ${(0.9 * pulse).toFixed(3)})`
            : `rgba(255, 246, 158, ${(0.9 * pulse).toFixed(3)})`,
        );
        g.addColorStop(1, 'rgba(255, 210, 90, 0)');
        fxCtx.fillStyle = g;
        fxCtx.beginPath();
        fxCtx.arc(cx, cy, 12, 0, Math.PI * 2);
        fxCtx.fill();
      }
    }

    // 热气 / 星泡 / 喷泉水花 / 脚步烟尘
    for (let i = dusts.length - 1; i >= 0; i -= 1) {
      const d = dusts[i];
      d.life += dt;
      if (d.life >= d.maxLife) {
        dusts.splice(i, 1);
        continue;
      }
      const u = d.life / d.maxLife;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      fxCtx.save();
      fxCtx.globalAlpha = 1 - u;
      fxCtx.fillStyle = d.color;
      fxCtx.beginPath();
      fxCtx.arc(d.x, d.y, d.r * (0.7 + u * 0.6), 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.restore();
    }

    // 点地涟漪
    for (let i = clickRipples.length - 1; i >= 0; i -= 1) {
      const rp = clickRipples[i];
      rp.life += dt * 2.4;
      if (rp.life >= 1) {
        clickRipples.splice(i, 1);
        continue;
      }
      const r = 10 + rp.life * 26;
      fxCtx.strokeStyle = `rgba(255, 250, 220, ${((1 - rp.life) * 0.72).toFixed(3)})`;
      fxCtx.lineWidth = 2.2;
      fxCtx.beginPath();
      fxCtx.ellipse(rp.x, rp.y, r, r * 0.52, 0, 0, Math.PI * 2);
      fxCtx.stroke();
    }

    rafId = requestAnimationFrame(stepLoop);
  };

  const triggerRandomIdleBubble = (): void => {
    if (!openState || dialogueStage.isActive || !dossierModal.hidden || !keepsakeModal.hidden) return;
    // 只在玩家站定时偶尔弹一句闲聊；走动中或 NPC 太远不出气泡，避免画面一直浮字
    if (Math.hypot(targetX - playerX, targetY - playerY) > 8 || playerEl.classList.contains('walking')) return;
    if (activeNpcs.length === 0 || Math.random() < 0.35) {
      if (paimonBubbleEl.hidden) {
        const pool = PAIMON_ROAM_LINES[currentZone];
        showPaimonLine(pool[Math.floor(Math.random() * pool.length)], 2200);
      }
      return;
    }
    const pick = activeNpcs[Math.floor(Math.random() * activeNpcs.length)];
    if (!pick || !pick.bubble.hidden) return;
    if (Math.hypot(playerX - pick.x, playerY - pick.y) > 340) return;
    const line = pick.def.idleLines[Math.floor(Math.random() * pick.def.idleLines.length)];
    pick.bubble.textContent = line;
    pick.bubble.hidden = false;
    setTimeout(() => {
      pick.bubble.hidden = true;
    }, 2400);
  };

  const showPostBattle = (
    c: SocialCharacterDef,
    tier: 1 | 2 | 3,
    playerWon: boolean,
    onRematch: () => void,
    onReturnCourtyard: () => void,
  ): void => {
    const rec = save[c.id];
    rec.matches += 1;
    const tierMeta = CHALLENGE_TIERS.find((t) => t.tier === tier) ?? CHALLENGE_TIERS[0];
    const gain = playerWon ? tierMeta.rewardAffinity : 0;
    let newlyUnlocked: DuelKeepsakeDef[] = [];
    if (playerWon) {
      rec.affinity += gain;
      rec.wins += 1;
      if (tier > rec.clearedTier) rec.clearedTier = tier;
      newlyUnlocked = unlockKeepsakesForVictory(keepsakeSave, c.id, tier);
      syncKeepsakeButton();
    }
    saveSocialSave(save);
    syncQuestUi();
    dialogueStage.openPostBattle(c, tier, playerWon, gain, newlyUnlocked, onRematch, onReturnCourtyard);
  };

  // 初始化默认广场
  loadZoneImmediate('square');

  const open = (zone?: VillageZoneId): void => {
    openState = true;
    root.hidden = false;
    dossierModal.hidden = true;
    keepsakeModal.hidden = true;
    dialogueStage.close();
    loadZoneImmediate(zone ?? currentZone);
    lastTs = performance.now();
    if (!rafId) rafId = requestAnimationFrame(stepLoop);
    if (!idleBubbleTimer) {
      idleBubbleTimer = window.setInterval(triggerRandomIdleBubble, 11000);
      window.setTimeout(triggerRandomIdleBubble, 6000);
    }
  };

  const close = (): void => {
    openState = false;
    root.hidden = true;
    dossierModal.hidden = true;
    keepsakeModal.hidden = true;
    pendingArrivalAction = null;
    keyMoveX = 0;
    keyMoveY = 0;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    clearInterval(idleBubbleTimer);
    idleBubbleTimer = undefined;
  };

  return {
    get isOpen() {
      return openState;
    },
    get isDialogueActive() {
      return dialogueStage.isActive;
    },
    get currentZone() {
      return currentZone;
    },
    getEquippedKeepsakes: () => [...keepsakeSave.equipped],
    openKeepsakes,
    open,
    close,
    setMoveInput,
    showPostBattle,
    hideDialogue: () => dialogueStage.close(),
  };
}
