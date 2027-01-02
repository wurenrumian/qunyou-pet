import type { DuelCharacterId, DuelFighterTraits } from './types';

export type DuelKeepsakeId =
  | 'gojo-t1'
  | 'gojo-t2'
  | 'gojo-t3'
  | 'chef-t1'
  | 'chef-t2'
  | 'chef-t3'
  | 'catpig-t1'
  | 'catpig-t2'
  | 'catpig-t3'
  | 'catpig-star';

export interface DuelKeepsakeDef {
  id: DuelKeepsakeId;
  name: string;
  icon: string;
  /** 简短效果标签（用于徽章/掉落预览）。 */
  shortTag: string;
  /** 详细战斗机制说明。 */
  description: string;
  /** 掉落来源群友猪。 */
  sourceChar: DuelCharacterId;
  /** 掉落来源挑战阶位（1 / 2 / 3）。 */
  sourceTier: 1 | 2 | 3;
  /** 主题强调色。 */
  accent: string;
}

export const MAX_EQUIPPED_KEEPSAKES = 3;

export const DUEL_KEEPSAKES: readonly DuelKeepsakeDef[] = [
  {
    id: 'gojo-t1',
    name: '苍赫术式晶',
    icon: '🔮',
    shortTag: '茈蓄力中断→苍/赫',
    description: '虚式「茈」未满蓄提前松手不再作废：<50% 改发「苍」（引力球），50%–99% 改发「赫」（斥力弹），满蓄照常发射「茈」。',
    sourceChar: 'gojo',
    sourceTier: 1,
    accent: '#59a6ff',
  },
  {
    id: 'gojo-t2',
    name: '六眼残片',
    icon: '👁️',
    shortTag: '招式蓄力 -15%',
    description: '长按招式的蓄力时间减少 15%，包括虚式「茈」。不影响屏障蓄力。',
    sourceChar: 'gojo',
    sourceTier: 2,
    accent: '#6cc8ff',
  },
  {
    id: 'gojo-t3',
    name: '微缩无下限',
    icon: '💠',
    shortTag: '开局 9s · 冷却 18s',
    description: '开局 9 秒后自动挡下一次打击，触发后冷却 18 秒。无法防御投技。',
    sourceChar: 'gojo',
    sourceTier: 3,
    accent: '#90d8ff',
  },
  {
    id: 'chef-t1',
    name: '防火厨巾',
    icon: '🧣',
    shortTag: '火伤 -30% · 减速时间减半',
    description: '喷火、红蜡烛、烟花与食肆街炭火圈造成的伤害降低 30%。蓝火减速时间从 1.5 秒缩短至 0.75 秒。',
    sourceChar: 'chef',
    sourceTier: 1,
    accent: '#ff7a3d',
  },
  {
    id: 'chef-t2',
    name: '厚底铁锅',
    icon: '🍳',
    shortTag: '盾容量 +20% · 反震 55%',
    description: '屏障吸收上限提高 20%（满蓄 360），结束时反震已吸收伤害的 55%。',
    sourceChar: 'chef',
    sourceTier: 2,
    accent: '#ff9848',
  },
  {
    id: 'chef-t3',
    name: '秘制辣椒油',
    icon: '🌶️',
    shortTag: '移速 +6% · 近战 +10%',
    description: '移动速度提高 6%，轻攻和顶飞伤害提高 10%。不影响屏障反震。',
    sourceChar: 'chef',
    sourceTier: 3,
    accent: '#ff5c42',
  },
  {
    id: 'catpig-t1',
    name: '星尘猫铃',
    icon: '🔔',
    shortTag: '闪避回充 0.7s / 1.7s',
    description: '单闪后 0.7 秒回满，二连闪后 1.7 秒回满。搭配幻影猫爪印时，三连闪后约 2.13 秒回满。',
    sourceChar: 'catpig',
    sourceTier: 1,
    accent: '#b47cff',
  },
  {
    id: 'catpig-t2',
    name: '尖顶巫师徽',
    icon: '🧙',
    shortTag: '远程/术式 +8%',
    description: '贴符、赫、苍、茈、超电磁炮与镭射眼伤害提高 8%。',
    sourceChar: 'catpig',
    sourceTier: 2,
    accent: '#c98aff',
  },
  {
    id: 'catpig-t3',
    name: '幻影猫爪印',
    icon: '🐾',
    shortTag: '闪避充能 +1',
    description: '可连续翻滚 3 次。默认二连闪后 2 秒回满，三连闪后 2.5 秒回满，星尘猫铃可缩短回充。',
    sourceChar: 'catpig',
    sourceTier: 3,
    accent: '#e09eff',
  },
  {
    id: 'catpig-star',
    name: '星辉罗盘',
    icon: '🧭',
    shortTag: '技能区上限 +1',
    description: '猪咪叁阶额外信物：星月魔力牵引更多技能区，场上同时存在的技能区上限 +1（基础 3 → 4，星月魔法林 4 → 5；全招测试场的 13 区常驻布局不额外生成）。',
    sourceChar: 'catpig',
    sourceTier: 3,
    accent: '#d8a8ff',
  },
];

const KEEPSAKE_MAP = new Map<DuelKeepsakeId, DuelKeepsakeDef>(DUEL_KEEPSAKES.map((r) => [r.id, r]));

export function isValidKeepsakeId(id: string): id is DuelKeepsakeId {
  return KEEPSAKE_MAP.has(id as DuelKeepsakeId);
}

export function getKeepsakeById(id: DuelKeepsakeId): DuelKeepsakeDef | undefined {
  return KEEPSAKE_MAP.get(id);
}

export function getKeepsakeForEnemyTier(charId: DuelCharacterId, tier: 1 | 2 | 3): DuelKeepsakeDef | undefined {
  return DUEL_KEEPSAKES.find((r) => r.sourceChar === charId && r.sourceTier === tier);
}

export function getKeepsakesForEnemy(charId: DuelCharacterId): DuelKeepsakeDef[] {
  return DUEL_KEEPSAKES.filter((r) => r.sourceChar === charId).sort((a, b) => a.sourceTier - b.sourceTier);
}

/** 将玩家已装备的信物列表编译为战斗引擎可直接消费的 DuelFighterTraits。 */
export function compilePlayerTraitsFromKeepsakes(equipped: readonly DuelKeepsakeId[]): DuelFighterTraits | undefined {
  const unique = [...new Set(equipped.filter((id) => KEEPSAKE_MAP.has(id)))].slice(0, MAX_EQUIPPED_KEEPSAKES);
  if (unique.length === 0) return undefined;

  const traits: DuelFighterTraits = {};

  for (const id of unique) {
    switch (id) {
      case 'gojo-t1':
        traits.purpleSplitCast = true;
        break;
      case 'gojo-t2':
        traits.chargeTimeMultiplier = 0.85;
        break;
      case 'gojo-t3':
        traits.autoGuardInitialFrames = 540;
        traits.autoGuardCooldownFrames = 1080;
        break;
      case 'chef-t1':
        traits.fireDamageMultiplier = 0.7;
        traits.blueSlowDurationMultiplier = 0.5;
        break;
      case 'chef-t2':
        traits.barrierAbsorbMultiplier = 1.2;
        traits.barrierReflectRatio = 0.55;
        break;
      case 'chef-t3':
        traits.moveSpeedMultiplier = 1.06;
        traits.meleeDamageMultiplier = 1.1;
        break;
      case 'catpig-t1':
        traits.evadeFastCooldownFrames = 42;
        traits.evadeLongCooldownFrames = 102;
        break;
      case 'catpig-t2':
        traits.rangedDamageMultiplier = 1.08;
        break;
      case 'catpig-t3':
        traits.evadeMaxCharges = 3;
        break;
      case 'catpig-star':
        traits.zoneCapacityBonus = 1;
        break;
    }
  }

  return traits;
}

/** 生成当前已装信物的精简属性总览标签，供行囊与 HUD 展示。 */
export function summarizeKeepsakeBonuses(equipped: readonly DuelKeepsakeId[]): string[] {
  const traits = compilePlayerTraitsFromKeepsakes(equipped);
  if (!traits) return [];
  const pills: string[] = [];
  if (traits.purpleSplitCast) pills.push('🔮 茈中断→苍/赫');
  if (traits.chargeTimeMultiplier && traits.chargeTimeMultiplier < 1) {
    pills.push(`⚡ 蓄力 -${Math.round((1 - traits.chargeTimeMultiplier) * 100)}%`);
  }
  if (traits.fireDamageMultiplier && traits.fireDamageMultiplier < 1) {
    pills.push(`🧣 抗火 -${Math.round((1 - traits.fireDamageMultiplier) * 100)}%`);
  }
  if (traits.evadeLongCooldownFrames) {
    pills.push(`🔔 二闪回充 ${(traits.evadeLongCooldownFrames / 60).toFixed(1)}s`);
  }
  if (traits.evadeMaxCharges && traits.evadeMaxCharges > 2) {
    pills.push(`🐾 ${traits.evadeMaxCharges}连闪`);
  }
  if (traits.autoGuardCooldownFrames) {
    pills.push(`💠 无下限 ${(traits.autoGuardCooldownFrames / 60).toFixed(0)}s`);
  }
  if (traits.barrierAbsorbMultiplier && traits.barrierAbsorbMultiplier > 1) {
    pills.push(`🍳 盾上限 +${Math.round((traits.barrierAbsorbMultiplier - 1) * 100)}%`);
  }
  if (traits.moveSpeedMultiplier && traits.moveSpeedMultiplier > 1) {
    pills.push(`🌶️ 移速 +${Math.round((traits.moveSpeedMultiplier - 1) * 100)}%`);
  }
  if (traits.rangedDamageMultiplier && traits.rangedDamageMultiplier > 1) {
    pills.push(`🧙 远程 +${Math.round((traits.rangedDamageMultiplier - 1) * 100)}%`);
  }
  if (traits.zoneCapacityBonus && traits.zoneCapacityBonus > 0) {
    pills.push(`🧭 技能区上限 +${traits.zoneCapacityBonus}`);
  }
  return pills;
}

export interface KeepsakeSaveData {
  unlocked: DuelKeepsakeId[];
  equipped: DuelKeepsakeId[];
}

const KEEPSAKE_STORAGE_KEY = 'qunyou-keepsakes-v1';
const LEGACY_RELIC_STORAGE_KEY = 'qunyou-relics-v1';

/**
 * 读取信物存档；若玩家已有旧档通关记录（clearedTier > 0），自动补发对应阶位信物。
 */
export function loadKeepsakeSave(
  clearedTiers?: Partial<Record<DuelCharacterId, number>>,
): KeepsakeSaveData {
  const unlockedSet = new Set<DuelKeepsakeId>();
  let equipped: DuelKeepsakeId[] = [];
  let migratedFromLegacy = false;
  try {
    const currentRaw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEEPSAKE_STORAGE_KEY) : null;
    const legacyRaw =
      currentRaw === null && typeof localStorage !== 'undefined'
        ? localStorage.getItem(LEGACY_RELIC_STORAGE_KEY)
        : null;
    migratedFromLegacy = legacyRaw !== null;
    const raw = currentRaw ?? legacyRaw;
    if (raw) {
      const parsed = JSON.parse(raw) as { unlocked?: unknown; equipped?: unknown };
      if (Array.isArray(parsed.unlocked)) {
        for (const item of parsed.unlocked) {
          if (typeof item === 'string' && isValidKeepsakeId(item)) unlockedSet.add(item);
        }
      }
      if (Array.isArray(parsed.equipped)) {
        for (const item of parsed.equipped) {
          if (typeof item === 'string' && isValidKeepsakeId(item) && unlockedSet.has(item)) {
            if (!equipped.includes(item) && equipped.length < MAX_EQUIPPED_KEEPSAKES) {
              equipped.push(item);
            }
          }
        }
      }
    }
  } catch {
    // ignore storage parse failure
  }

  let dirty = false;
  if (clearedTiers) {
    for (const r of DUEL_KEEPSAKES) {
      const cleared = clearedTiers[r.sourceChar] ?? 0;
      if (cleared >= r.sourceTier && !unlockedSet.has(r.id)) {
        unlockedSet.add(r.id);
        dirty = true;
      }
    }
  }

  const orderedUnlocked = DUEL_KEEPSAKES.filter((r) => unlockedSet.has(r.id)).map((r) => r.id);
  equipped = equipped.filter((id) => unlockedSet.has(id)).slice(0, MAX_EQUIPPED_KEEPSAKES);
  const data: KeepsakeSaveData = { unlocked: orderedUnlocked, equipped };
  if (dirty || migratedFromLegacy) saveKeepsakeSave(data);
  return data;
}

export function saveKeepsakeSave(data: KeepsakeSaveData): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEEPSAKE_STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * 挑战战胜某位群友猪的指定阶位后，解锁该阶位（及顺带未领的更低阶位）对应信物。
 * 返回本次新解锁的信物定义列表（已拥有则不重复返回）。
 */
export function unlockKeepsakesForVictory(
  save: KeepsakeSaveData,
  charId: DuelCharacterId,
  wonTier: 1 | 2 | 3,
): DuelKeepsakeDef[] {
  const newlyUnlocked: DuelKeepsakeDef[] = [];
  const owned = new Set<DuelKeepsakeId>(save.unlocked);
  for (const keepsake of getKeepsakesForEnemy(charId)) {
    if (keepsake.sourceTier <= wonTier && !owned.has(keepsake.id)) {
      owned.add(keepsake.id);
      newlyUnlocked.push(keepsake);
    }
  }
  if (newlyUnlocked.length > 0) {
    save.unlocked = DUEL_KEEPSAKES.filter((r) => owned.has(r.id)).map((r) => r.id);
    saveKeepsakeSave(save);
  }
  return newlyUnlocked;
}

/** 切换某件已解锁信物的装备状态；成功返回 { changed, equipped, reason? }。 */
export function toggleEquipKeepsake(
  save: KeepsakeSaveData,
  id: DuelKeepsakeId,
): { changed: boolean; equipped: boolean; reason?: 'locked' | 'full' } {
  if (!save.unlocked.includes(id)) {
    return { changed: false, equipped: false, reason: 'locked' };
  }
  const idx = save.equipped.indexOf(id);
  if (idx >= 0) {
    save.equipped.splice(idx, 1);
    saveKeepsakeSave(save);
    return { changed: true, equipped: false };
  }
  if (save.equipped.length >= MAX_EQUIPPED_KEEPSAKES) {
    return { changed: false, equipped: false, reason: 'full' };
  }
  save.equipped.push(id);
  saveKeepsakeSave(save);
  return { changed: true, equipped: true };
}
