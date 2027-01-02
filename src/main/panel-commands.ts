import {
  ACTION_ROUND_MAX,
  ACTION_ROUND_MIN,
  CHARGE_BURST_MODES,
  FOOD_IDS,
  LOCK_SCREEN_COUNT_MAX,
  LOCK_SCREEN_COUNT_MIN,
  MENU_ACTION_LIMIT,
  MENU_SELECTABLE_ACTIONS,
  RANDOM_IDLE_ACTIONS,
  cloneComboStep,
  comboMacroId,
  isBuiltinMacroId,
  isFollowKeyboardStyle,
  isMenuAction,
  isQuickMusicMode,
  isRoundAction,
  isSaveSlotId,
  isThemePreference,
  normalizeLongPressPool,
  normalizeLongPressTuningValue,
  type ActionRounds,
  type BubbleMountId,
  type ComboStep,
  type FeedFoodChoice,
  type FoodId,
  type PanelCommand,
  type PanelView,
  type PetAction,
  type SaveSlotId,
  type ThemePreference,
} from '../shared/types';
import { clampLevelModifierXp, validateCustomTitle } from '../shared/progression';
import { isAccessoryId, normalizeAccessories, type AccessoryId } from '../shared/accessories';
import {
  expressionIdFromMacroId,
  isExpressionId,
  normalizeExpressionDuration,
  resolveExpressionDuration,
  type ExpressionId,
} from '../shared/expressions';
import {
  isMusicHeadphonesMode,
  isMusicLoopMode,
  isMusicTrackId,
  isTrackUnlocked,
  type MusicLoopMode,
  type MusicTrackId,
} from '../shared/music';
import {
  isAuditionItemId,
  normalizeBubbleChance,
  normalizeBubbleCustomLines,
  normalizeBubbleMixBuiltin,
  normalizeDisabledBuiltinLines,
  normalizeDisabledBubbleMounts,
  normalizeSfxEnabled,
  normalizeVoiceVolume,
  type AuditionItemId,
} from '../shared/bubble';
import type { AppConfig } from './app-config';
import type { PanelCommandOutcome } from './panel-window';
import {
  normalizeChargeBurstEdgeMode,
  normalizeChargeBurstFoodRatio,
  normalizeChargeBurstFoods,
  normalizeCombos,
  normalizeEdgePeekScale,
  normalizeFeedFood,
  normalizeHeartCount,
  normalizeHeartStyle,
  normalizeLongPressMode,
  normalizeMenuMacros,
  normalizePetScale,
  normalizeRandomIdleSeconds,
  type PersistedState,
} from './state';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Narrow, typed domain ports injected into panel command dispatch (no raw main globals). */
export interface PanelCommandPorts {
  config: AppConfig;
  mediaKeysSupported: boolean;
  isLevelModifierUnlocked(): boolean;
  isSleeping(): boolean;
  persist(sync?: boolean): void;
  pushPetConfig(): void;
  refreshPanel(): void;
  refreshTray(): void;
  syncTracksForCurrentLevel(notify: boolean, playUnlockSfx: boolean): boolean;
  sendAction(action: PetAction): void;
  setSleeping(sleeping: boolean): void;
  sendFeed(food: FoodId): void;
  sendSteps(steps: ComboStep[]): void;
  sendPreviewVoice(clipId: AuditionItemId): void;
  sendPreviewBubble(mount?: BubbleMountId, text?: string): void;
  sendExpressionPreview(expression: ExpressionId, durationMs?: number): void;
  pickConcreteFood(choice: FeedFoodChoice): FoodId;
  setAutoStartEnabled(enabled: boolean): void;
  setFollowClickEnabled(enabled: boolean): void;
  setFollowKeyboardEnabled(enabled: boolean): void;
  setPetScale(scale: number): void;
  setEdgePeekScale(scale: number): void;
  setLockScreenActive(enabled: boolean): void;
  setLockScreenCount(count: number): void;
  openDuel(tutorial?: 'basic' | 'advanced'): void;
  setThemePreference(preference: ThemePreference): void;
  onQuickMusicModeChanged(): void;
  scheduleAutoUpdateCheck(): void;
  cancelActiveFlightAndMeepo(): void;
  applyAccessories(next: AccessoryId[]): void;
  randomizeAccessories(): void;
  randomizeExpression(): void;
  randomizeStyle(): void;
  clearAccessories(): void;
  music: {
    toggle(): void;
    play(): void;
    pause(): void;
    prev(): void;
    next(): void;
    select(trackId: MusicTrackId): void;
    seek(positionMs: number): void;
    setVolume(volume: number): void;
    toggleMute(): void;
    setLoop(loop: MusicLoopMode): void;
    setRandomTrack(trackId: MusicTrackId, enabled: boolean): void;
  };
  saves: {
    switchSlot(slotId: SaveSlotId): boolean;
    forkCurrent(
      targetSlotId: SaveSlotId,
      options: { name?: string; switchTo?: boolean },
    ): { ok: boolean; state?: PersistedState | null; activeSlotId?: SaveSlotId; levelModifierUnlocked?: boolean };
    renameSlot(slotId: SaveSlotId, name: string): void;
    deleteSlot(slotId: SaveSlotId): void;
  };
  quit(): void;
}

function resolveMacroSteps(ports: PanelCommandPorts, macroId: string): ComboStep[] | null {
  if (macroId === 'charge') return [{ id: 'macro-charge', type: 'charge' }];
  if (macroId === 'feed') {
    return [{ id: 'macro-feed', type: 'feed', food: ports.pickConcreteFood(ports.config.feedFood) }];
  }
  if (macroId === 'lockScreen') return [{ id: 'macro-lockScreen', type: 'lockScreen' }];
  if (!macroId.startsWith('combo:')) return null;
  const combo = ports.config.combos.find((entry) => comboMacroId(entry.id) === macroId);
  if (!combo || combo.steps.length === 0) return null;
  return combo.steps.map((step) => {
    const cloned = cloneComboStep(step);
    return cloned.type === 'feed'
      ? { ...cloned, food: ports.pickConcreteFood(cloned.food) }
      : cloned;
  });
}

/** Dispatch a validated panel command by domain, persisting once and notifying only affected consumers. */
export function dispatchPanelCommand(
  command: PanelCommand,
  _view: PanelView,
  ports: PanelCommandPorts,
): PanelCommandOutcome {
  const { config } = ports;
  switch (command.type) {
    case 'action':
      ports.sendAction(command.action);
      return command.keepOpen ? {} : { close: true };
    case 'sleep':
      ports.setSleeping(!ports.isSleeping());
      ports.refreshPanel();
      return command.keepOpen ? {} : { close: true };
    case 'set-autostart':
      ports.setAutoStartEnabled(command.enabled);
      ports.refreshTray();
      return {};
    case 'set-menu-action': {
      if (!isMenuAction(command.action)) return {};
      const already = config.menuActions.includes(command.action);
      if (command.enabled) {
        if (already) return {};
        if (config.menuActions.length + config.menuMacros.length >= MENU_ACTION_LIMIT) return {};
        config.menuActions = MENU_SELECTABLE_ACTIONS.filter(
          (action) => action === command.action || config.menuActions.includes(action),
        );
      } else {
        if (!already || config.menuActions.length <= 1) return {};
        config.menuActions = config.menuActions.filter((action) => action !== command.action);
      }
      ports.persist();
      return {};
    }
    case 'set-auto-walk':
      config.autoWalk = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    case 'set-auto-check-update':
      config.autoCheckUpdate = command.enabled;
      ports.persist();
      ports.scheduleAutoUpdateCheck();
      return {};
    case 'set-follow-click':
      config.followClick = command.enabled;
      ports.setFollowClickEnabled(config.followClick);
      ports.persist();
      return {};
    case 'set-follow-keyboard':
      config.followKeyboard = command.enabled;
      ports.setFollowKeyboardEnabled(config.followKeyboard);
      ports.persist();
      return {};
    case 'set-follow-keyboard-style': {
      if (!isFollowKeyboardStyle(command.style)) return {};
      if (config.followKeyboardStyle === command.style) return {};
      config.followKeyboardStyle = command.style;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-random-idle-enabled':
      if (typeof command.enabled !== 'boolean') return {};
      config.randomIdleEnabled = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    case 'set-random-idle-action': {
      if (
        !(RANDOM_IDLE_ACTIONS as readonly string[]).includes(command.action) ||
        typeof command.enabled !== 'boolean'
      ) {
        return {};
      }
      const selected = new Set(config.randomIdleActions);
      if (command.enabled) selected.add(command.action);
      else selected.delete(command.action);
      // An empty pool is treated as corrupt state; keep at least one action and use the switch to disable.
      if (selected.size === 0) return {};
      config.randomIdleActions = RANDOM_IDLE_ACTIONS.filter((action) => selected.has(action));
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-random-idle-interval': {
      if (command.bound !== 'min' && command.bound !== 'max') return {};
      const next = normalizeRandomIdleSeconds(command.seconds);
      if (next === null) return {};
      if (command.bound === 'min') {
        if (next === config.randomIdleMinSec) return {};
        config.randomIdleMinSec = Math.min(next, config.randomIdleMaxSec);
      } else {
        if (next === config.randomIdleMaxSec) return {};
        config.randomIdleMaxSec = Math.max(next, config.randomIdleMinSec);
      }
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-mirror':
      config.mirror = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    case 'set-pet-scale': {
      const next = normalizePetScale(command.scale);
      if (next === null || next === config.petScale) return {};
      config.petScale = next;
      ports.setPetScale(config.petScale);
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-edge-peek-scale': {
      const next = normalizeEdgePeekScale(command.scale);
      if (next === null || next === config.edgePeekScale) return {};
      config.edgePeekScale = next;
      ports.setEdgePeekScale(config.edgePeekScale);
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-dock-motion':
      if (typeof command.enabled !== 'boolean' || config.dockMotionEnabled === command.enabled) {
        return {};
      }
      config.dockMotionEnabled = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    case 'set-dock-bubble':
      if (typeof command.enabled !== 'boolean' || config.dockBubbleEnabled === command.enabled) {
        return {};
      }
      config.dockBubbleEnabled = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    case 'set-heart-style': {
      const next = normalizeHeartStyle(command.style);
      if (next === null) return {};
      config.heartStyle = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-heart-count': {
      const next = normalizeHeartCount(command.count);
      if (next === null) return {};
      config.heartCount = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-action-round': {
      if (!isRoundAction(command.action)) return {};
      if (!Number.isFinite(command.rounds)) return {};
      const rounds = Math.min(
        ACTION_ROUND_MAX,
        Math.max(ACTION_ROUND_MIN, Math.round(command.rounds)),
      );
      const next: ActionRounds = { ...config.actionRounds };
      if (rounds <= ACTION_ROUND_MIN) delete next[command.action];
      else next[command.action] = rounds;
      config.actionRounds = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'reset-action-rounds': {
      if (Object.keys(config.actionRounds).length === 0) return {};
      config.actionRounds = {};
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-long-press-mode': {
      const next = normalizeLongPressMode(command.mode);
      if (next === null) return {};
      if (next !== config.longPressMode) {
        ports.cancelActiveFlightAndMeepo();
      }
      config.longPressMode = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-long-press-pool': {
      const next = normalizeLongPressPool(command.pool);
      if (
        next.length === config.longPressPool.length &&
        next.every((mode, index) => mode === config.longPressPool[index])
      ) {
        return {};
      }
      config.longPressPool = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-long-press-tuning': {
      const value = normalizeLongPressTuningValue(command.key, command.value);
      if (value === null) return {};
      config.longPressTuning = { ...config.longPressTuning, [command.key]: value };
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-meepo-gopher': {
      if (typeof command.enabled !== 'boolean') return {};
      if (config.meepoGopherEnabled === command.enabled) return {};
      config.meepoGopherEnabled = command.enabled;
      ports.persist();
      return {};
    }
    case 'set-charge-burst-mode':
      if (!(CHARGE_BURST_MODES as readonly string[]).includes(command.mode)) return {};
      config.chargeBurstMode = command.mode;
      ports.persist();
      ports.pushPetConfig();
      return {};
    case 'set-charge-burst-food': {
      if (
        !(FOOD_IDS as readonly string[]).includes(command.food) ||
        typeof command.enabled !== 'boolean'
      ) {
        return {};
      }
      const selected = new Set(config.chargeBurstFoods);
      if (command.enabled) selected.add(command.food);
      else selected.delete(command.food);
      config.chargeBurstFoods = normalizeChargeBurstFoods([...selected]) ?? [];
      ports.persist();
      return {};
    }
    case 'set-charge-burst-food-ratio': {
      const next = normalizeChargeBurstFoodRatio(command.ratio);
      if (next === null) return {};
      config.chargeBurstFoodRatio = next;
      ports.persist();
      return {};
    }
    case 'set-charge-burst-edge-mode': {
      const next = normalizeChargeBurstEdgeMode(command.edgeMode);
      if (next === null) return {};
      config.chargeBurstEdgeMode = next;
      ports.persist();
      return {};
    }
    case 'set-feed-food': {
      const next = normalizeFeedFood(command.food);
      if (next === null) return {};
      config.feedFood = next;
      ports.persist();
      return {};
    }
    case 'set-menu-macro': {
      if (typeof command.macroId !== 'string' || typeof command.enabled !== 'boolean') return {};
      const macroId = command.macroId;
      const combo = macroId.startsWith('combo:')
        ? config.combos.find((entry) => comboMacroId(entry.id) === macroId)
        : undefined;
      if (!isBuiltinMacroId(macroId) && !combo && expressionIdFromMacroId(macroId) === null) {
        return {};
      }
      const already = config.menuMacros.includes(macroId);
      if (command.enabled) {
        if (already) return {};
        if (config.menuActions.length + config.menuMacros.length >= MENU_ACTION_LIMIT) return {};
        if (combo && combo.steps.length === 0) return {};
        config.menuMacros = [...config.menuMacros, macroId];
      } else {
        if (!already) return {};
        config.menuMacros = config.menuMacros.filter((id) => id !== macroId);
      }
      ports.persist();
      return {};
    }
    case 'set-combos': {
      const next = normalizeCombos(command.combos);
      if (next === null) return {};
      config.combos = next;
      config.menuMacros = normalizeMenuMacros(config.menuMacros, config.combos) ?? [];
      ports.persist();
      return {};
    }
    case 'macro': {
      if (typeof command.macroId !== 'string') return {};
      if (command.macroId === 'duel') {
        ports.openDuel();
        return command.keepOpen ? {} : { close: true };
      }
      const expression = expressionIdFromMacroId(command.macroId);
      if (expression) {
        if (!ports.isSleeping()) {
          ports.sendExpressionPreview(
            expression,
            resolveExpressionDuration(config.expressionDurationMs, expression),
          );
        }
        return command.keepOpen ? {} : { close: true };
      }
      const steps = resolveMacroSteps(ports, command.macroId);
      if (!steps) return {};
      ports.sendSteps(steps);
      return command.keepOpen ? {} : { close: true };
    }
    case 'set-lock-screen':
      if (typeof command.enabled !== 'boolean') return {};
      ports.setLockScreenActive(command.enabled);
      return {};
    case 'open-duel':
      ports.openDuel(command.tutorial);
      return {};
    case 'set-lock-screen-count': {
      if (
        typeof command.count !== 'number' ||
        !Number.isInteger(command.count) ||
        command.count < LOCK_SCREEN_COUNT_MIN ||
        command.count > LOCK_SCREEN_COUNT_MAX
      ) {
        return {};
      }
      config.lockScreenCount = command.count;
      ports.persist();
      ports.setLockScreenCount(config.lockScreenCount);
      return {};
    }
    case 'set-custom-title': {
      if (typeof command.title !== 'string') return {};
      if (command.title === '') {
        if (config.customTitle === '') return {};
        config.customTitle = '';
      } else {
        const result = validateCustomTitle(command.title);
        if (!result.ok || config.customTitle === result.value) return {};
        config.customTitle = result.value;
      }
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'feed': {
      const normalized = normalizeFeedFood(command.food);
      if (normalized === null) return {};
      ports.sendFeed(ports.pickConcreteFood(normalized));
      return {};
    }
    case 'music-toggle':
      ports.music.toggle();
      return {};
    case 'music-play':
      ports.music.play();
      return {};
    case 'music-pause':
      ports.music.pause();
      return {};
    case 'music-prev':
      ports.music.prev();
      return {};
    case 'music-next':
      ports.music.next();
      return {};
    case 'music-select':
      if (
        !isMusicTrackId(command.trackId) ||
        !isTrackUnlocked(command.trackId, config.unlockedTracks)
      ) {
        return {};
      }
      ports.music.select(command.trackId);
      return {};
    case 'music-seek':
      if (!isFiniteNumber(command.positionMs)) return {};
      ports.music.seek(command.positionMs);
      return {};
    case 'music-volume':
      if (!isFiniteNumber(command.volume)) return {};
      ports.music.setVolume(command.volume);
      return {};
    case 'music-toggle-mute':
      ports.music.toggleMute();
      return {};
    case 'music-loop':
      if (!isMusicLoopMode(command.loop)) return {};
      ports.music.setLoop(command.loop);
      return {};
    case 'music-random-track':
      if (!isMusicTrackId(command.trackId) || typeof command.enabled !== 'boolean') return {};
      if (command.enabled && !isTrackUnlocked(command.trackId, config.unlockedTracks)) return {};
      ports.music.setRandomTrack(command.trackId, command.enabled);
      return {};
    case 'set-music-notes': {
      if (typeof command.enabled !== 'boolean') return {};
      if (config.musicNotes === command.enabled) return {};
      config.musicNotes = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-music-quick-hover': {
      if (typeof command.enabled !== 'boolean') return {};
      if (config.musicQuickHover === command.enabled) return {};
      config.musicQuickHover = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-theme-preference': {
      if (!isThemePreference(command.preference)) return {};
      if (config.themePreference === command.preference) return {};
      config.themePreference = command.preference;
      ports.setThemePreference(config.themePreference);
      ports.persist();
      ports.refreshPanel();
      return {};
    }
    case 'set-quick-music-mode': {
      if (!isQuickMusicMode(command.mode)) return {};
      if (!ports.mediaKeysSupported && command.mode === 'media') return {};
      if (config.quickMusicMode === command.mode) return {};
      config.quickMusicMode = command.mode;
      ports.persist();
      ports.pushPetConfig();
      ports.onQuickMusicModeChanged();
      return {};
    }
    case 'set-accessory': {
      if (!isAccessoryId(command.id)) return {};
      const next = normalizeAccessories(
        command.enabled
          ? [...config.accessories, command.id]
          : config.accessories.filter((id) => id !== command.id),
      );
      if (!next) return {};
      ports.applyAccessories(next);
      return {};
    }
    case 'randomize-accessories':
      ports.randomizeAccessories();
      return {};
    case 'randomize-expression':
      ports.randomizeExpression();
      return {};
    case 'randomize-style':
      ports.randomizeStyle();
      return {};
    case 'clear-accessories':
      ports.clearAccessories();
      return {};
    case 'set-music-headphones': {
      if (!isMusicHeadphonesMode(command.mode)) return {};
      if (config.musicHeadphones === command.mode) return {};
      config.musicHeadphones = command.mode;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-bubble-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      if (config.bubbleEnabled === command.enabled) return {};
      config.bubbleEnabled = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-bubble-chance': {
      const next = normalizeBubbleChance(command.chance);
      if (next === null || next === config.bubbleChance) return {};
      config.bubbleChance = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-bubble-custom-lines': {
      if (!Array.isArray(command.lines)) return {};
      const next = normalizeBubbleCustomLines(command.lines);
      if (JSON.stringify(next) === JSON.stringify(config.bubbleCustomLines)) return {};
      config.bubbleCustomLines = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-bubble-mix-builtin': {
      if (typeof command.enabled !== 'boolean') return {};
      const next = normalizeBubbleMixBuiltin(command.enabled);
      if (next === null || next === config.bubbleMixBuiltin) return {};
      config.bubbleMixBuiltin = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-bubble-disabled-mounts': {
      if (!Array.isArray(command.mounts)) return {};
      const next = normalizeDisabledBubbleMounts(command.mounts);
      if (JSON.stringify(next) === JSON.stringify(config.bubbleDisabledMounts)) return {};
      config.bubbleDisabledMounts = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-bubble-disabled-lines': {
      if (!Array.isArray(command.keys)) return {};
      const next = normalizeDisabledBuiltinLines(command.keys);
      if (JSON.stringify(next) === JSON.stringify(config.bubbleDisabledLines)) return {};
      config.bubbleDisabledLines = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-voice-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      if (config.voiceEnabled === command.enabled) return {};
      config.voiceEnabled = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-sfx-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      const next = normalizeSfxEnabled(command.enabled);
      if (next === null || next === config.sfxEnabled) return {};
      config.sfxEnabled = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-voice-volume': {
      const next = normalizeVoiceVolume(command.volume);
      if (next === null || next === config.voiceVolume) return {};
      config.voiceVolume = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-voice-toggle-mute': {
      config.voiceMuted = !config.voiceMuted;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'preview-voice':
      if (!isAuditionItemId(command.clipId)) return {};
      ports.sendPreviewVoice(command.clipId);
      return {};
    case 'preview-bubble':
      ports.sendPreviewBubble(command.mount, command.text);
      return {};
    case 'set-expression-enabled': {
      if (typeof command.enabled !== 'boolean') return {};
      if (config.expressionEnabled === command.enabled) return {};
      config.expressionEnabled = command.enabled;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'set-expression-duration': {
      if (command.durationMs !== null && typeof command.durationMs !== 'number') return {};
      const next = normalizeExpressionDuration(command.durationMs);
      if (command.durationMs !== null && next === null) return {};
      if (config.expressionDurationMs === next) return {};
      config.expressionDurationMs = next;
      ports.persist();
      ports.pushPetConfig();
      return {};
    }
    case 'preview-expression': {
      if (!isExpressionId(command.expression)) return {};
      ports.sendExpressionPreview(command.expression);
      return {};
    }
    case 'save-switch': {
      ports.saves.switchSlot(command.slotId);
      return {};
    }
    case 'save-fork': {
      if (!isSaveSlotId(command.targetSlotId)) return {};
      ports.saves.forkCurrent(command.targetSlotId, {
        name: command.name,
        switchTo: command.switchTo,
      });
      ports.refreshTray();
      return {};
    }
    case 'save-rename': {
      if (!isSaveSlotId(command.slotId)) return {};
      ports.saves.renameSlot(command.slotId, command.name);
      ports.refreshTray();
      return {};
    }
    case 'save-delete': {
      if (!isSaveSlotId(command.slotId)) return {};
      ports.saves.deleteSlot(command.slotId);
      ports.refreshTray();
      return {};
    }
    case 'set-level-xp': {
      if (!ports.isLevelModifierUnlocked()) return {};
      if (typeof command.xp !== 'number' || !Number.isFinite(command.xp)) return {};
      const nextXp = clampLevelModifierXp(command.xp);
      if (nextXp === config.petXp) return {};
      config.petXp = nextXp;
      ports.syncTracksForCurrentLevel(true, false);
      ports.persist(true);
      ports.pushPetConfig();
      ports.refreshTray();
      return {};
    }
    case 'view':
      return { view: command.view };
    case 'quit':
      setImmediate(() => ports.quit());
      return { close: true };
    case 'close':
      return { close: true };
  }
}
