/**
 * 猪圈招式图鉴面板控制器（Master-Detail 精简版）：
 * - 直接从 `DUEL_MOVES` 单一真源读取全部 18 招（基础/默认远程/13 场地大招/术式苍·赫），
 *   绝不与引擎数值脱节；
 * - 左侧简洁列表便于扫读与滚轮顺滑浏览，右侧聚焦展示单招的伤害、60Hz 帧数条、帧差与机制说明；
 * - 支持键盘 ↑/↓ 快速切招，战斗中呼出时自动暂停引擎步进，Esc 或点遮罩立即恢复。
 */

import {
  DUEL_BASIC_MOVES,
  DUEL_DEFAULT_RANGED_MOVE,
  DUEL_MOVES,
  DUEL_ZONE_SEQUENCE,
  moveTotalFrames,
} from '../shared/duel/moves';
import type { DuelMoveDef, DuelMoveId } from '../shared/duel/types';
import { playDialogueFoley } from './duel-sfx';

export type MovesFilterId = 'all' | 'basic' | 'zone' | 'breaker' | 'special';

export interface MoveGuideEntry {
  id: DuelMoveId;
  def: DuelMoveDef;
  category: 'basic' | 'zone' | 'special';
  controlText: string;
  compactDamage: string;
  totalDamageLabel: string;
  highlightTag: { label: string; tone: 'breaker' | 'armor' | 'special' | 'fire' } | null;
  tags: readonly { label: string; tone: 'neutral' | 'breaker' | 'armor' | 'special' | 'fire' }[];
  isHeavyBreaker: boolean;
}

const DETACHED_MOVES = new Set<DuelMoveId>([
  'lp:blessing',
  'lp:net',
  'lp:candle',
  'lp:firework',
  'lp:purple',
  'lp:railgun',
  'lp:herd',
]);

const FIRE_MOVES = new Set<DuelMoveId>(['lp:fire', 'lp:candle', 'lp:firework']);

function computeDamageLabels(def: DuelMoveDef): { compact: string; full: string } {
  if (def.id === 'lp:meepo' && def.sustained) {
    const beats = def.sustained.ticks + 1;
    const total = beats * def.sustained.damage;
    return { compact: String(total), full: `${total}（${beats}×${def.sustained.damage}）` };
  }
  if (def.id === 'lp:candle' && def.sustained) {
    const base = def.damage + def.sustained.ticks * def.sustained.damage;
    const linger = (def.sustained.lingerTicks ?? 0) * (def.sustained.lingerDamage ?? 0);
    return { compact: `${base}–${base + linger}`, full: `${base}（含滞留火堆 ${base + linger}）` };
  }
  if (def.id === 'lp:sonic' && def.rehit) {
    const follow = Math.round(def.damage * def.rehit.damageRatio);
    const maxTotal = def.damage + follow * (def.rehit.maxHits - 1);
    return { compact: `${def.damage}–${maxTotal}`, full: `${def.damage}（三撞上限 ${maxTotal}）` };
  }
  if (def.sustained && def.sustained.ticks > 0) {
    const total = def.damage + def.sustained.ticks * def.sustained.damage;
    return { compact: String(total), full: `${total}（${def.damage} + ${def.sustained.ticks}×${def.sustained.damage}）` };
  }
  return { compact: String(def.damage), full: String(def.damage) };
}

function controlTextForMove(def: DuelMoveDef): string {
  switch (def.id) {
    case 'act:tap':
      return '单击敌方小猪（远处自动追击）';
    case 'act:toss':
      return '贴身长按敌方小猪 180ms（3s CD）';
    case 'lp:blessing':
      return '空地 / 自己猪长按蓄力，拖动瞄准松手';
    case 'lp:blue':
      return '装备「苍赫术式晶」后，虚式蓄力 <50% 松手';
    case 'lp:red':
      return '装备「苍赫术式晶」后，虚式蓄力 50%–99% 松手';
    default:
      return '踩进或按住对应技能区蓄力松手';
  }
}

export function buildMoveGuideEntries(): MoveGuideEntry[] {
  const orderedIds: DuelMoveId[] = [
    ...DUEL_BASIC_MOVES,
    DUEL_DEFAULT_RANGED_MOVE,
    ...DUEL_ZONE_SEQUENCE,
    'lp:blue',
    'lp:red',
  ];

  return orderedIds.map((id) => {
    const def = DUEL_MOVES[id];
    const category: 'basic' | 'zone' | 'special' =
      id === 'act:tap' || id === 'act:toss' || id === DUEL_DEFAULT_RANGED_MOVE
        ? 'basic'
        : id === 'lp:blue' || id === 'lp:red'
          ? 'special'
          : 'zone';

    const isHeavyBreaker = def.kind === 'throw' || id === 'lp:ram';
    const tags: { label: string; tone: 'neutral' | 'breaker' | 'armor' | 'special' | 'fire' }[] = [];

    if (def.kind === 'throw') {
      tags.push({ label: '投技 · 破防', tone: 'breaker' });
    }
    if (isHeavyBreaker) {
      tags.push({ label: '破 2 层霸体', tone: 'breaker' });
    }
    if (def.piercesBarrier) tags.push({ label: '穿盾推退', tone: 'special' });
    if (id === 'lp:purple') {
      tags.push({ label: '咏唱叠加霸体 · 发射 +1', tone: 'armor' });
    } else if (id === 'lp:meepo') {
      tags.push({ label: '发招 +1 霸体', tone: 'armor' });
      tags.push({ label: '全程免投', tone: 'armor' });
    } else if (def.continuous) {
      tags.push({ label: '持续多段', tone: 'neutral' });
    }
    if (def.invuln) {
      tags.push({ label: `无敌 ${def.invuln[0]}–${def.invuln[1]}F`, tone: 'special' });
    }
    if (DETACHED_MOVES.has(id)) {
      tags.push({ label: id === 'lp:herd' ? '松手即自由' : '离手生效', tone: 'special' });
    }
    if (def.lifesteal) {
      tags.push({ label: `吸血 ${Math.round(def.lifesteal * 100)}%`, tone: 'armor' });
    }
    if (FIRE_MOVES.has(id)) {
      tags.push({ label: '火系', tone: 'fire' });
    }
    if (def.pull) {
      tags.push({ label: '拉近', tone: 'special' });
    }

    let highlightTag: MoveGuideEntry['highlightTag'] = null;
    if (isHeavyBreaker) highlightTag = { label: '破2层霸体', tone: 'breaker' };
    else if (def.piercesBarrier) highlightTag = { label: '穿盾推退', tone: 'special' };
    else if (id === 'lp:meepo') highlightTag = { label: '发招+1霸体', tone: 'armor' };
    else if (id === 'lp:purple') highlightTag = { label: '多层霸体', tone: 'armor' };
    else if (def.invuln) highlightTag = { label: '无敌', tone: 'special' };
    else if (FIRE_MOVES.has(id)) highlightTag = { label: '火系', tone: 'fire' };
    else if (DETACHED_MOVES.has(id)) highlightTag = { label: '离手', tone: 'special' };

    const dmg = computeDamageLabels(def);
    return {
      id,
      def,
      category,
      controlText: controlTextForMove(def),
      compactDamage: dmg.compact,
      totalDamageLabel: dmg.full,
      highlightTag,
      tags,
      isHeavyBreaker,
    };
  });
}

function formatFrameAdv(val: number | 'knockdown' | 'break'): { text: string; cls: string } {
  if (val === 'knockdown') return { text: '击倒', cls: 'adv-kd' };
  if (val === 'break') return { text: '破防', cls: 'adv-break' };
  if (val > 0) return { text: `+${val}F`, cls: 'adv-plus' };
  if (val < 0) return { text: `${val}F`, cls: 'adv-minus' };
  return { text: '±0F', cls: 'adv-even' };
}

export interface MovesPanelController {
  readonly isOpen: boolean;
  open(initialFilter?: MovesFilterId): void;
  close(): void;
}

export function createMovesPanelController(hooks?: {
  onVisibilityChange?: (open: boolean) => void;
}): MovesPanelController {
  const modal = document.getElementById('movesModal');
  const closeBtn = document.getElementById('movesClose');
  const tabsHost = document.getElementById('movesFilterTabs');
  const listHost = document.getElementById('movesGrid');
  const detailHost = document.getElementById('moveDetail');
  if (!modal || !closeBtn || !tabsHost || !listHost || !detailHost) {
    throw new Error('[moves-panel] missing modal DOM nodes');
  }

  const allEntries = buildMoveGuideEntries();
  let currentFilter: MovesFilterId = 'all';
  let selectedMoveId: DuelMoveId = allEntries[0].id;

  const filterList = (filter: MovesFilterId): MoveGuideEntry[] => {
    switch (filter) {
      case 'basic':
        return allEntries.filter((e) => e.category === 'basic');
      case 'zone':
        return allEntries.filter((e) => e.category === 'zone');
      case 'breaker':
        return allEntries.filter((e) => e.isHeavyBreaker);
      case 'special':
        return allEntries.filter((e) => e.category === 'special');
      default:
        return allEntries;
    }
  };

  const renderDetail = (entry: MoveGuideEntry): void => {
    const { def } = entry;
    const total = Math.max(1, moveTotalFrames(def));
    const sPct = ((def.startup / total) * 100).toFixed(1);
    const aPct = ((def.active / total) * 100).toFixed(1);
    const rPct = ((def.recovery / total) * 100).toFixed(1);
    const hitAdv = formatFrameAdv(def.hit);
    const blkAdv = formatFrameAdv(def.block);

    detailHost.className = `move-detail${entry.isHeavyBreaker ? ' is-breaker' : ''}`;
    detailHost.innerHTML = `
      <div class="md-head">
        <span class="move-glyph lg">${def.glyph}</span>
        <div class="md-titles">
          <strong>${def.label}</strong>
          <span class="md-ctrl">${entry.controlText}</span>
        </div>
        <span class="md-dmg" title="满蓄参考伤害">${entry.totalDamageLabel}</span>
      </div>

      ${
        entry.tags.length > 0
          ? `<div class="move-tags">${entry.tags.map((t) => `<span class="move-tag tone-${t.tone}">${t.label}</span>`).join('')}</div>`
          : ''
      }

      <div class="md-frames">
        <div class="md-frames-head">
          <span>60Hz 帧数结构（共 ${total}F）</span>
          <div class="md-adv-group">
            <span class="mf-adv ${hitAdv.cls}">命中 ${hitAdv.text}</span>
            <span class="mf-adv ${blkAdv.cls}">被防 ${blkAdv.text}</span>
          </div>
        </div>
        <div class="mf-bar lg" aria-hidden="true">
          <span class="mf-s"></span>
          <span class="mf-a"></span>
          <span class="mf-r"></span>
        </div>
        <div class="md-frame-legend">
          <span><i class="dot-s"></i>起手 ${def.startup}F</span>
          <span><i class="dot-a"></i>活跃 ${def.active}F</span>
          <span><i class="dot-r"></i>收招 ${def.recovery}F</span>
        </div>
      </div>

      <p class="md-desc">${def.hint}</p>

      <div class="md-rules-foot">
        <strong>通用机制</strong>
        <span>WASD/点地走 · 滚轮闪避 · 长按右键开盾（猪叫可穿盾）· 蓄力/持续 1 层霸体（群殴发招 +1），<b>投技与碎屏破 2 层霸体</b></span>
      </div>
    `;
    const segS = detailHost.querySelector<HTMLElement>('.mf-s');
    const segA = detailHost.querySelector<HTMLElement>('.mf-a');
    const segR = detailHost.querySelector<HTMLElement>('.mf-r');
    if (segS) segS.style.width = `${sPct}%`;
    if (segA) segA.style.width = `${aPct}%`;
    if (segR) segR.style.width = `${rPct}%`;
  };

  const render = (): void => {
    for (const btn of tabsHost.querySelectorAll<HTMLButtonElement>('[data-moves-filter]')) {
      btn.classList.toggle('is-active', btn.dataset.movesFilter === currentFilter);
    }

    const list = filterList(currentFilter);
    if (list.length > 0 && !list.some((e) => e.id === selectedMoveId)) {
      selectedMoveId = list[0].id;
    }

    listHost.innerHTML = '';
    for (const entry of list) {
      const selected = entry.id === selectedMoveId;
      const row = document.createElement('button');
      row.type = 'button';
      row.role = 'option';
      row.className = `move-card cat-${entry.category}${entry.isHeavyBreaker ? ' is-breaker' : ''}${selected ? ' is-selected' : ''}`;
      row.dataset.moveId = entry.id;
      row.setAttribute('aria-selected', String(selected));
      row.innerHTML = `
        <span class="move-glyph sm">${entry.def.glyph}</span>
        <span class="move-row-name">${entry.def.label}</span>
        ${entry.highlightTag ? `<span class="move-tag tone-${entry.highlightTag.tone}">${entry.highlightTag.label}</span>` : ''}
        <span class="move-row-dmg">${entry.compactDamage}</span>
      `;
      row.addEventListener('click', () => {
        if (selectedMoveId === entry.id) return;
        selectedMoveId = entry.id;
        render();
        playDialogueFoley('hop');
      });
      listHost.appendChild(row);
    }

    const active = list.find((e) => e.id === selectedMoveId) ?? list[0];
    if (active) renderDetail(active);
  };

  tabsHost.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-moves-filter]');
    const next = btn?.dataset.movesFilter as MovesFilterId | undefined;
    if (!next) return;
    currentFilter = next;
    listHost.scrollTop = 0;
    render();
    playDialogueFoley('hop');
  });

  const close = (): void => {
    if (modal.hidden) return;
    modal.hidden = true;
    hooks?.onVisibilityChange?.(false);
  };

  const open = (initialFilter?: MovesFilterId): void => {
    if (initialFilter) currentFilter = initialFilter;
    render();
    modal.hidden = false;
    hooks?.onVisibilityChange?.(true);
    playDialogueFoley('hop');
  };

  closeBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    close();
  });
  modal.addEventListener('click', (ev) => {
    if (ev.target === modal) close();
  });
  window.addEventListener('keydown', (ev) => {
    if (modal.hidden) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close();
      return;
    }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      const list = filterList(currentFilter);
      if (list.length === 0) return;
      ev.preventDefault();
      const idx = Math.max(0, list.findIndex((e) => e.id === selectedMoveId));
      const nextIdx = ev.key === 'ArrowDown' ? (idx + 1) % list.length : (idx - 1 + list.length) % list.length;
      selectedMoveId = list[nextIdx].id;
      render();
      listHost.querySelector<HTMLElement>('.move-card.is-selected')?.scrollIntoView({ block: 'nearest' });
    }
  });

  return {
    get isOpen() {
      return !modal.hidden;
    },
    open,
    close,
  };
}
