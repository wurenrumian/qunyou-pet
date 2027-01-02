import {
  cloneCombos,
  comboMacroId,
  isMenuAction,
  type EdgeDockSide,
  type MenuPanelModel,
  type PanelItem,
  type PanelModel,
  type PanelView,
  type QuickMusicMode,
  type SaveSlotId,
  type SavesSnapshot,
  type SettingsPanelModel,
} from '../shared/types';
import { XP_DAILY_CAP, xpGainedToday } from '../shared/progression';
import { EXPRESSION_IDS, EXPRESSION_META, expressionMacroId } from '../shared/expressions';
import type { MusicState } from '../shared/music';
import type { AppConfig } from './app-config';

/** Read-only runtime inputs needed to project panel views without touching main globals. */
export interface PanelModelRuntime {
  version: string;
  autoStart: boolean;
  sleeping: boolean;
  danceActive: boolean;
  lockScreenActive: boolean;
  edgeDocked: EdgeDockSide | null;
  activeSlotId: SaveSlotId;
  savesSnapshot: SavesSnapshot | null;
  levelModifierUnlocked: boolean;
  music: MusicState;
  effectiveQuickMusicMode: QuickMusicMode;
  mediaKeysSupported: boolean;
}

export function buildAllPanelItems(config: AppConfig, runtime: PanelModelRuntime): PanelItem[] {
  const { sleeping, danceActive, lockScreenActive } = runtime;
  const items: PanelItem[] = [
    {
      kind: 'sleep',
      id: 'sleep',
      label: sleeping ? '起床' : '睡觉',
      hint: sleeping ? '叫醒群友，伸个懒腰' : '拉上小被子，打个盹',
      icon: sleeping ? 'sun' : 'moon',
      tone: 'sky',
      active: sleeping,
    },
    {
      kind: 'action',
      id: 'dance1',
      action: 'dance',
      label: '蹦迪1',
      hint: danceActive ? '正在蹦迪1，再点一下停下' : '跟着节拍跳一段',
      icon: 'music',
      tone: 'rose',
      active: danceActive,
    },
    {
      kind: 'action',
      id: 'dance2',
      action: 'dance2',
      label: '蹦迪2',
      hint: '原版彩虹蹦迪，颜色闪得飞快',
      icon: 'music',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'hop',
      action: 'hop',
      label: '蹦跳',
      hint: '先蹲下蓄力，再高高弹起，落地回弹',
      icon: 'hop',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'heart',
      action: 'heart',
      label: '红心',
      hint: '眼冒红心或周身飘起红心，还会蹦跳两下',
      icon: 'heart',
      tone: 'rose',
    },
    {
      kind: 'action',
      id: 'sun',
      action: 'sun',
      label: '太阳',
      hint: '金光一闪，变成金太阳普照大地',
      icon: 'sun',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'shake',
      action: 'shake',
      label: '定向抖',
      hint: '沿着小猪面朝的方向前后抖动',
      icon: 'shake',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'tap',
      action: 'tap',
      label: '点击',
      hint: '朝面朝的方向快速前顶一下，再弹回来',
      icon: 'tap',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'ram',
      action: 'ram',
      label: '拱一下',
      hint: '生气地朝面朝方向拱出去，再收回来',
      icon: 'ram',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'toss',
      action: 'toss',
      label: '顶飞',
      hint: '一头把吊着的小猪顶飞出去',
      icon: 'toss',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'hang',
      action: 'hang',
      label: '吊着',
      hint: '被绳子吊起来晃来晃去',
      icon: 'hang',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'tremble',
      action: 'tremble',
      label: '蓄力抖',
      hint: '朝不规则方向越抖越厉害，像在蓄力',
      icon: 'charge',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'spin',
      action: 'spin',
      label: '旋转',
      hint: '绕着自己转一圈',
      icon: 'spin',
      tone: 'moss',
    },
    {
      kind: 'action',
      id: 'spinReverse',
      action: 'spinReverse',
      label: '反向旋转',
      hint: '反方向绕自己转一圈',
      icon: 'spinReverse',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'roll',
      action: 'roll',
      label: '翻身',
      hint: '骨碌碌翻个身',
      icon: 'roll',
      tone: 'gold',
    },
    {
      kind: 'action',
      id: 'wiggle',
      action: 'wiggle',
      label: '奔跑',
      hint: '撒开腿原地小跑一阵',
      icon: 'wiggle',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'stroll',
      action: 'stroll',
      label: '溜达',
      hint: '慢悠悠地原地溜达一圈',
      icon: 'stroll',
      tone: 'sky',
    },
    {
      kind: 'action',
      id: 'side',
      action: 'side',
      label: '畏缩',
      hint: '缩起身子，再慢慢爬起来',
      icon: 'blush',
      tone: 'rose',
    },
    {
      kind: 'action',
      id: 'revive',
      action: 'revive',
      label: '复活',
      hint: '灰猪翻起身，重新变回粉色',
      icon: 'revive',
      tone: 'sage',
    },
    {
      kind: 'action',
      id: 'fall',
      action: 'fall',
      label: '倒地',
      hint: '站着站着，一头栽倒',
      icon: 'fall',
      tone: 'terracotta',
    },
    {
      kind: 'action',
      id: 'dead',
      action: 'dead',
      label: '阵亡',
      hint: '一动不动，躺平装死',
      icon: 'dead',
      tone: 'ink',
    },
    {
      kind: 'settings',
      id: 'settings',
      label: '设置',
      hint: '打开小院，调一调群友的日常',
      icon: 'settings',
      tone: 'sage',
    },
    {
      kind: 'quit',
      id: 'quit',
      label: '退出',
      hint: '让群友先回家休息',
      icon: 'exit',
      tone: 'ink',
    },
  ];
  const macroItems: PanelItem[] = [
    {
      kind: 'macro',
      id: 'macro-charge',
      macroId: 'charge',
      label: '蓄力爆猪',
      hint: '自动蓄力爆开，按当前爆猪设置喷出小猪和食物',
      icon: 'charge',
      tone: 'terracotta',
    },
    {
      kind: 'macro',
      id: 'macro-feed',
      macroId: 'feed',
      label: '投喂',
      hint: '喂给小猪在互动页选中的食物',
      icon: 'food',
      tone: 'gold',
    },
    {
      kind: 'macro',
      id: 'macro-lockScreen',
      macroId: 'lockScreen',
      label: '猪猪锁屏',
      hint: lockScreenActive ? '关闭桌面空降小猪' : '在桌面空降小猪',
      icon: 'screen',
      tone: 'sky',
      active: lockScreenActive,
    },
    {
      kind: 'macro',
      id: 'macro-duel',
      macroId: 'duel',
      label: '进入猪圈',
      hint: '打开群友村与猪圈切磋窗口',
      icon: 'duel',
      tone: 'rose',
    },
    ...config.combos.map((combo, index): PanelItem => ({
      kind: 'macro',
      id: `macro-${comboMacroId(combo.id)}`,
      macroId: comboMacroId(combo.id),
      label: combo.label,
      hint:
        combo.steps.length > 0
          ? `组合动作 · ${combo.steps.length} 步`
          : '组合动作（先在动作 → 组合编排添加步骤）',
      icon: 'combo',
      tone: index % 2 === 0 ? 'sage' : 'rose',
    })),
    ...EXPRESSION_IDS.map((exprId): PanelItem => ({
      kind: 'macro',
      id: `macro-${expressionMacroId(exprId)}`,
      macroId: expressionMacroId(exprId),
      label: EXPRESSION_META[exprId].label,
      hint: `表情 · ${EXPRESSION_META[exprId].triggerSummary}`,
      icon: 'face',
      tone: 'rose',
    })),
  ];
  const withMacros: PanelItem[] = [...items.slice(0, -2), ...macroItems, ...items.slice(-2)];
  return withMacros.map((item) => {
    if (item.kind === 'action' && isMenuAction(item.action)) {
      return { ...item, selected: config.menuActions.includes(item.action) };
    }
    if (item.kind === 'macro') {
      return { ...item, selected: config.menuMacros.includes(item.macroId) };
    }
    return item;
  });
}

/**
 * Project ONLY the items actually rendered on the radial ring so opening/parking the menu
 * never ships unused actions, combo step payloads, or bubble text bodies over IPC.
 */
export function buildMenuPanelItems(config: AppConfig, runtime: PanelModelRuntime): PanelItem[] {
  return buildAllPanelItems(config, runtime).filter((item) => {
    if (item.kind === 'sleep' || item.kind === 'settings' || item.kind === 'quit') return true;
    if (item.kind === 'action' && isMenuAction(item.action)) {
      return config.menuActions.includes(item.action);
    }
    if (item.kind === 'macro') {
      return config.menuMacros.includes(item.macroId);
    }
    return false;
  });
}

export function buildMenuPanelModel(
  config: AppConfig,
  runtime: PanelModelRuntime,
): MenuPanelModel {
  return {
    view: 'menu',
    petScale: config.petScale,
    themePreference: config.themePreference,
    items: buildMenuPanelItems(config, runtime),
    menuActions: [...config.menuActions],
    menuMacros: [...config.menuMacros],
  };
}

export function buildSettingsPanelModel(
  config: AppConfig,
  runtime: PanelModelRuntime,
): SettingsPanelModel {
  const savesSnap = runtime.savesSnapshot;
  return {
    view: 'settings',
    version: runtime.version,
    autoStart: runtime.autoStart,
    autoWalk: config.autoWalk,
    autoCheckUpdate: config.autoCheckUpdate,
    followClick: config.followClick,
    followKeyboard: config.followKeyboard,
    followKeyboardStyle: config.followKeyboardStyle,
    mirror: config.mirror,
    petScale: config.petScale,
    heartStyle: config.heartStyle,
    heartCount: config.heartCount,
    longPressMode: config.longPressMode,
    longPressPool: [...config.longPressPool],
    longPressTuning: { ...config.longPressTuning },
    meepoGopherEnabled: config.meepoGopherEnabled,
    chargeBurstMode: config.chargeBurstMode,
    chargeBurstFoods: [...config.chargeBurstFoods],
    chargeBurstFoodRatio: config.chargeBurstFoodRatio,
    chargeBurstEdgeMode: config.chargeBurstEdgeMode,
    feedFood: config.feedFood,
    combos: cloneCombos(config.combos),
    menuMacros: [...config.menuMacros],
    lockScreen: runtime.lockScreenActive,
    lockScreenCount: config.lockScreenCount,
    edgePeekScale: config.edgePeekScale,
    dockMotionEnabled: config.dockMotionEnabled,
    dockBubbleEnabled: config.dockBubbleEnabled,
    randomIdleEnabled: config.randomIdleEnabled,
    randomIdleActions: [...config.randomIdleActions],
    randomIdleMinSec: config.randomIdleMinSec,
    randomIdleMaxSec: config.randomIdleMaxSec,
    petXp: config.petXp,
    customTitle: config.customTitle,
    xpToday: xpGainedToday(config.xpDailyDate, config.xpDailyGain),
    xpDailyCap: XP_DAILY_CAP,
    activeSlotId: savesSnap?.activeSlotId ?? runtime.activeSlotId,
    saveSlots: savesSnap?.slots ?? [],
    savesError: savesSnap?.lastError ?? null,
    levelModifierUnlocked: savesSnap?.levelModifierUnlocked ?? runtime.levelModifierUnlocked,
    music: runtime.music,
    unlockedTracks: [...config.unlockedTracks],
    edgeDocked: runtime.edgeDocked,
    bubbleEnabled: config.bubbleEnabled,
    bubbleChance: config.bubbleChance,
    bubbleCustomLines: config.bubbleCustomLines.map((line) => ({
      ...line,
      ...(line.mounts ? { mounts: [...line.mounts] } : {}),
    })),
    bubbleMixBuiltin: config.bubbleMixBuiltin,
    bubbleDisabledMounts: [...config.bubbleDisabledMounts],
    bubbleDisabledLines: [...config.bubbleDisabledLines],
    voiceEnabled: config.voiceEnabled,
    sfxEnabled: config.sfxEnabled,
    voiceVolume: config.voiceVolume,
    voiceMuted: config.voiceMuted,
    musicNotes: config.musicNotes,
    musicQuickHover: config.musicQuickHover,
    themePreference: config.themePreference,
    quickMusicMode: runtime.effectiveQuickMusicMode,
    mediaKeysSupported: runtime.mediaKeysSupported,
    musicHeadphones: config.musicHeadphones,
    accessories: [...config.accessories],
    expressionEnabled: config.expressionEnabled,
    expressionDurationMs: config.expressionDurationMs,
    items: buildAllPanelItems(config, runtime),
    menuActions: [...config.menuActions],
    actionRounds: { ...config.actionRounds },
  };
}

export function buildPanelModel(
  view: PanelView,
  config: AppConfig,
  runtime: PanelModelRuntime,
): PanelModel {
  return view === 'menu'
    ? buildMenuPanelModel(config, runtime)
    : buildSettingsPanelModel(config, runtime);
}
