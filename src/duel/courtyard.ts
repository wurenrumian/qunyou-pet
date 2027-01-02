import {
  SOCIAL_ROSTER,
  loadSocialSave,
  saveSocialSave,
  type SocialCharacterDef,
  type SocialSaveData,
} from '../shared/social/roster';
import type { DuelCharacterId } from '../shared/duel/types';
import { renderCourtyardScene, SCENE_H, SCENE_W } from './scene';

export interface CourtyardController {
  readonly isOpen: boolean;
  open(): void;
  close(): void;
  showPostBattle(
    char: SocialCharacterDef,
    playerWon: boolean,
    onRematch: () => void,
    onReturnCourtyard: () => void,
  ): void;
  hideDialogue(): void;
}

export interface CourtyardHooks {
  clonePigSvg(): SVGElement;
  onStartPractice(): void;
  onStartChallenge(char: SocialCharacterDef): void;
}

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`[courtyard] missing #${id}`);
  return node as T;
}

export function createCourtyardController(hooks: CourtyardHooks): CourtyardController {
  const root = byId<HTMLElement>('courtyard');
  const bgCanvas = byId<HTMLCanvasElement>('cyBgCanvas');
  const fxCanvas = byId<HTMLCanvasElement>('cyFxCanvas');
  const bgCtx = bgCanvas.getContext('2d')!;
  const fxCtx = fxCanvas.getContext('2d')!;
  const stage = byId<HTMLElement>('cyStage');
  const npcsHost = byId<HTMLElement>('cyNpcs');
  const practiceBtn = byId<HTMLButtonElement>('cyPracticeDummy');
  const gateBtn = byId<HTMLElement>('cyGate');
  const playerEl = byId<HTMLElement>('cyPlayer');

  const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
  const redrawBg = (): void => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    bgCanvas.width = Math.round(SCENE_W * dpr);
    bgCanvas.height = Math.round(SCENE_H * dpr);
    fxCanvas.width = Math.round(SCENE_W * dpr);
    fxCanvas.height = Math.round(SCENE_H * dpr);
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderCourtyardScene(bgCtx, Boolean(darkQuery?.matches));
  };
  redrawBg();
  darkQuery?.addEventListener?.('change', redrawBg);

  const motes = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 197 + 80) % (SCENE_W - 120)) + 60,
    y: ((i * 131 + 90) % (SCENE_H - 180)) + 90,
    vx: 6 + (i % 5) * 2.5,
    vy: -3 - (i % 3) * 1.6,
    phase: i * 0.9,
    r: 2 + (i % 3) * 1.1,
  }));
  const clickRipples: { x: number; y: number; life: number }[] = [];

  const dlgBox = byId<HTMLElement>('dialogueBox');
  const dlgAvatar = byId<HTMLElement>('dlgAvatar');
  const dlgName = byId<HTMLElement>('dlgName');
  const dlgTitle = byId<HTMLElement>('dlgTitle');
  const dlgAffinity = byId<HTMLElement>('dlgAffinity');
  const dlgTraits = byId<HTMLElement>('dlgTraits');
  const dlgText = byId<HTMLElement>('dlgText');
  const dlgActions = byId<HTMLElement>('dlgActions');

  let save: SocialSaveData = loadSocialSave();
  let openState = false;
  let playerX = 670;
  let playerY = 540;
  let targetX = 670;
  let targetY = 540;
  let rafId = 0;
  let idleBubbleTimer: ReturnType<typeof setInterval> | null = null;
  const npcBubbleMap = new Map<DuelCharacterId, HTMLElement>();
  const npcTagMap = new Map<DuelCharacterId, HTMLElement>();

  const setPos = (el: HTMLElement, x: number, y: number): void => {
    el.style.left = `${((x / SCENE_W) * 100).toFixed(3)}%`;
    el.style.top = `${((y / SCENE_H) * 100).toFixed(3)}%`;
    el.style.zIndex = String(Math.round(y));
  };

  // 装配稻草木桩与玩家小猪 SVG
  const practiceBody = practiceBtn.querySelector<HTMLElement>('.cy-npc-body');
  if (practiceBody) practiceBody.appendChild(hooks.clonePigSvg());
  setPos(practiceBtn, 192, 526);
  const playerBody = playerEl.querySelector<HTMLElement>('.cy-npc-body');
  if (playerBody) playerBody.appendChild(hooks.clonePigSvg());
  setPos(playerEl, playerX, playerY);

  // 渲染 3 只群友猪 NPC
  const renderNpcTags = (): void => {
    for (const c of SOCIAL_ROSTER) {
      const tag = npcTagMap.get(c.id);
      if (!tag) continue;
      const rec = save[c.id];
      const tierText = rec.clearedTier > 0 ? ` · 通关${rec.clearedTier}阶` : '';
      tag.textContent = `${c.name} · ♥${rec.affinity}${tierText}`;
    }
  };

  for (const [idx, c] of SOCIAL_ROSTER.entries()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cy-npc char-${c.id}`;
    btn.dataset.charId = c.id;
    setPos(btn, c.courtyardPos.x, c.courtyardPos.y);
    btn.style.setProperty('--cy-accent', c.accent);
    btn.style.setProperty('--cy-phase', `${(idx * -0.9).toFixed(2)}s`);

    const bubble = document.createElement('span');
    bubble.className = 'cy-npc-bubble';
    bubble.hidden = true;
    npcBubbleMap.set(c.id, bubble);

    const tag = document.createElement('span');
    tag.className = 'cy-npc-tag';
    npcTagMap.set(c.id, tag);

    const shadow = document.createElement('span');
    shadow.className = 'cy-shadow';
    shadow.setAttribute('aria-hidden', 'true');

    const body = document.createElement('span');
    body.className = 'cy-npc-body';
    if (c.courtyardPos.x < 670) body.classList.add('flip');
    body.appendChild(hooks.clonePigSvg());

    btn.append(bubble, tag, shadow, body);
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      // 走到对方附近并打开对话
      targetX = Math.max(120, Math.min(1220, c.courtyardPos.x + (playerX >= c.courtyardPos.x ? 96 : -96)));
      targetY = Math.max(210, Math.min(660, c.courtyardPos.y + 42));
      openCharacterMenu(c);
    });
    npcsHost.appendChild(btn);
  }
  renderNpcTags();

  const hideDialogue = (): void => {
    dlgBox.hidden = true;
  };

  const renderDialogueShell = (c: SocialCharacterDef): void => {
    const rec = save[c.id];
    dlgBox.style.setProperty('--dlg-accent', c.accent);
    dlgAvatar.className = `dlg-avatar char-${c.id}`;
    dlgAvatar.innerHTML = '';
    dlgAvatar.appendChild(hooks.clonePigSvg());
    dlgName.textContent = c.name;
    dlgTitle.textContent = c.title;
    dlgAffinity.textContent = `好感 ♥ ${rec.affinity} · 胜 ${rec.wins}/${rec.matches}`;
    dlgTraits.innerHTML = '';
    for (const badge of c.traitBadges) {
      const chip = document.createElement('span');
      chip.className = 'dlg-trait-chip';
      chip.textContent = badge;
      dlgTraits.appendChild(chip);
    }
    dlgBox.hidden = false;
  };

  const setDialogueButtons = (buttons: { label: string; primary?: boolean; onClick: () => void }[]): void => {
    dlgActions.innerHTML = '';
    for (const item of buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = item.primary ? 'dlg-btn primary' : 'dlg-btn';
      b.textContent = item.label;
      b.addEventListener('click', item.onClick);
      dlgActions.appendChild(b);
    }
  };

  const addAffinity = (id: DuelCharacterId, delta: number): void => {
    save[id].affinity = Math.max(0, save[id].affinity + delta);
    saveSocialSave(save);
    renderNpcTags();
  };

  const openCharacterMenu = (c: SocialCharacterDef): void => {
    renderDialogueShell(c);
    dlgText.textContent = c.chat.greeting;
    setDialogueButtons([
      {
        label: '聊两句',
        onClick: () => openChatDialogue(c),
      },
      {
        label: '去后院练练',
        primary: true,
        onClick: () => openPreBattleDialogue(c),
      },
      {
        label: '先逛逛',
        onClick: () => hideDialogue(),
      },
    ]);
  };

  const openChatDialogue = (c: SocialCharacterDef): void => {
    renderDialogueShell(c);
    dlgText.textContent = c.chat.greeting;
    setDialogueButtons([
      ...c.chat.options.map((opt) => ({
        label: opt.label,
        onClick: () => {
          addAffinity(c.id, opt.affinityDelta);
          renderDialogueShell(c);
          dlgText.textContent = `${opt.reply}（好感 +${opt.affinityDelta}）`;
          setDialogueButtons([
            { label: '去后院练练', primary: true, onClick: () => openPreBattleDialogue(c) },
            { label: '知道了', onClick: () => hideDialogue() },
          ]);
        },
      })),
      { label: '返回', onClick: () => openCharacterMenu(c) },
    ]);
  };

  const openPreBattleDialogue = (c: SocialCharacterDef): void => {
    renderDialogueShell(c);
    dlgText.textContent = c.preBattle.opening;
    setDialogueButtons([
      ...c.preBattle.options.map((opt, idx) => ({
        label: opt.label,
        primary: idx === 0,
        onClick: () => {
          addAffinity(c.id, opt.affinityDelta);
          renderDialogueShell(c);
          dlgText.textContent = opt.reply;
          setDialogueButtons([
            {
              label: '进后院开打！',
              primary: true,
              onClick: () => {
                hideDialogue();
                close();
                hooks.onStartChallenge(c);
              },
            },
            { label: '再等等', onClick: () => hideDialogue() },
          ]);
        },
      })),
      { label: '算了', onClick: () => hideDialogue() },
    ]);
  };

  const showPostBattle = (
    c: SocialCharacterDef,
    playerWon: boolean,
    onRematch: () => void,
    onReturnCourtyard: () => void,
  ): void => {
    const rec = save[c.id];
    rec.matches += 1;
    const gain = playerWon ? 15 : 0;
    if (playerWon) {
      rec.affinity += gain;
      rec.wins += 1;
      rec.clearedTier = Math.min(5, Math.max(1, rec.clearedTier + 1));
    }
    saveSocialSave(save);
    renderNpcTags();

    renderDialogueShell(c);
    const resultTag = playerWon ? `切磋胜利！好感 +${gain}` : '切磋惜败 · 好感 +0';
    dlgText.textContent = `${playerWon ? c.postBattle.playerWin : c.postBattle.playerLose}（${resultTag}）`;
    setDialogueButtons([
      {
        label: '再来一局',
        primary: true,
        onClick: () => {
          hideDialogue();
          onRematch();
        },
      },
      {
        label: '回前院',
        onClick: () => {
          hideDialogue();
          onReturnCourtyard();
        },
      },
    ]);
  };

  // 前院点地溜达
  stage.addEventListener('pointerdown', (ev) => {
    if (!openState || !dlgBox.hidden) return;
    if ((ev.target as HTMLElement).closest('.cy-npc')) return;
    const rect = root.getBoundingClientRect();
    const sx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 1340;
    const sy = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 760;
    targetX = Math.max(90, Math.min(1250, sx));
    targetY = Math.max(160, Math.min(680, sy));
    clickRipples.push({ x: targetX, y: targetY, life: 0 });
  });

  practiceBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    hideDialogue();
    close();
    hooks.onStartPractice();
  });

  gateBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    hideDialogue();
    close();
    hooks.onStartPractice();
  });

  const stepLoop = (): void => {
    if (!openState) return;
    const dx = targetX - playerX;
    const dy = targetY - playerY;
    const dist = Math.hypot(dx, dy);
    const moving = dist > 3;
    playerEl.classList.toggle('walking', moving);
    if (moving) {
      const step = Math.min(dist, 5.2);
      playerX += (dx / dist) * step;
      playerY += (dy / dist) * step;
      setPos(playerEl, playerX, playerY);
      if (playerBody) playerBody.classList.toggle('flip', dx > 0.5);
    }

    // 轻量环境粒子（阳光光尘 + 点地涟漪）
    fxCtx.clearRect(0, 0, SCENE_W, SCENE_H);
    const now = performance.now() * 0.001;
    for (const m of motes) {
      m.x += m.vx * 0.016;
      m.y += (m.vy + Math.sin(now * 1.4 + m.phase) * 4) * 0.016;
      if (m.x > SCENE_W - 40) m.x = 40;
      if (m.y < 60) m.y = SCENE_H - 90;
      const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(now * 2.1 + m.phase));
      fxCtx.fillStyle = `rgba(255, 250, 210, ${alpha.toFixed(3)})`;
      fxCtx.beginPath();
      fxCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      fxCtx.fill();
    }
    for (let i = clickRipples.length - 1; i >= 0; i -= 1) {
      const rp = clickRipples[i];
      rp.life += 0.045;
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
    if (!openState || !dlgBox.hidden) return;
    const pick = SOCIAL_ROSTER[Math.floor(Math.random() * SOCIAL_ROSTER.length)];
    const el = npcBubbleMap.get(pick.id);
    if (!el) return;
    const line = pick.idleLines[Math.floor(Math.random() * pick.idleLines.length)];
    el.textContent = line;
    el.hidden = false;
    setTimeout(() => {
      el.hidden = true;
    }, 2800);
  };

  const open = (): void => {
    openState = true;
    root.hidden = false;
    hideDialogue();
    renderNpcTags();
    if (!rafId) rafId = requestAnimationFrame(stepLoop);
    if (!idleBubbleTimer) {
      idleBubbleTimer = setInterval(triggerRandomIdleBubble, 3600);
      setTimeout(triggerRandomIdleBubble, 700);
    }
  };

  const close = (): void => {
    openState = false;
    root.hidden = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (idleBubbleTimer) {
      clearInterval(idleBubbleTimer);
      idleBubbleTimer = null;
    }
  };

  return {
    get isOpen() {
      return openState;
    },
    open,
    close,
    showPostBattle,
    hideDialogue,
  };
}
