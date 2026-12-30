import fs from 'node:fs';
import path from 'node:path';
import { progressionFor } from '../shared/progression';
import {
  SAVE_SLOT_IDS,
  SAVE_SLOT_NAME_MAX,
  isSaveSlotId,
  type SaveSlotId,
  type SaveSlotSummary,
  type SavesSnapshot,
} from '../shared/types';
import {
  defaultPersistedState,
  loadAppStateStrict,
  normalizeStateRecord,
  resetStateWriteCache,
  saveAppStateSerialized,
  serializeAppState,
  writeFileAtomicSync,
  type PersistedState,
  type SaveableAppState,
} from './state';

interface SaveSlotMeta {
  slotId: SaveSlotId;
  name: string;
  occupied: boolean;
  createdAt: number | null;
  updatedAt: number | null;
  summary: SaveSlotSummary['summary'];
}

interface SavesIndex {
  version: 1;
  activeSlotId: SaveSlotId;
  levelModifierUnlocked: boolean;
  slots: SaveSlotMeta[];
}

export type SaveNameError = 'empty' | 'invalid' | 'control' | 'too-long';
export type SaveNameResult =
  | { ok: true; value: string }
  | { ok: false; reason: SaveNameError };

const DISALLOWED_NAME_CHARS = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;

/** Validate a save-slot name: trim, non-empty, 1..16 Unicode code points, no control chars. */
export function validateSaveSlotName(raw: unknown): SaveNameResult {
  if (typeof raw !== 'string') return { ok: false, reason: 'invalid' };
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  if (DISALLOWED_NAME_CHARS.test(trimmed)) return { ok: false, reason: 'control' };
  if (Array.from(trimmed).length > SAVE_SLOT_NAME_MAX) return { ok: false, reason: 'too-long' };
  return { ok: true, value: trimmed };
}

function emptySlotMeta(slotId: SaveSlotId): SaveSlotMeta {
  return {
    slotId,
    name: '空槽位',
    occupied: false,
    createdAt: null,
    updatedAt: null,
    summary: null,
  };
}

function summaryFromState(state: {
  petXp?: number;
  customTitle?: string;
  accessories?: readonly unknown[] | null;
}): NonNullable<SaveSlotSummary['summary']> {
  const info = progressionFor(state.petXp, state.customTitle);
  return {
    level: info.level,
    xp: info.xp,
    title: info.title,
    accessoriesCount: Array.isArray(state.accessories) ? state.accessories.length : 0,
  };
}

function backupCorruptFile(file: string, now: number): string | null {
  try {
    if (!fs.existsSync(file)) return null;
    const backupPath = `${file}.corrupt-${now}`;
    fs.copyFileSync(file, backupPath);
    return backupPath;
  } catch (error) {
    console.warn('[qunyou-pet] failed to backup corrupt save file:', file, error);
    return null;
  }
}

function normalizeSlotMeta(slotId: SaveSlotId, raw: unknown): SaveSlotMeta {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return emptySlotMeta(slotId);
  }
  const source = raw as Record<string, unknown>;
  const occupied = source.occupied === true;
  if (!occupied) return emptySlotMeta(slotId);
  const nameCheck = validateSaveSlotName(source.name);
  const name = nameCheck.ok ? nameCheck.value : `存档 ${slotId}`;
  const createdAt =
    typeof source.createdAt === 'number' && Number.isFinite(source.createdAt)
      ? Math.round(source.createdAt)
      : null;
  const updatedAt =
    typeof source.updatedAt === 'number' && Number.isFinite(source.updatedAt)
      ? Math.round(source.updatedAt)
      : createdAt;
  let summary: SaveSlotSummary['summary'] = null;
  if (typeof source.summary === 'object' && source.summary !== null && !Array.isArray(source.summary)) {
    const s = source.summary as Record<string, unknown>;
    if (
      typeof s.level === 'number' &&
      Number.isFinite(s.level) &&
      typeof s.xp === 'number' &&
      Number.isFinite(s.xp) &&
      typeof s.title === 'string'
    ) {
      summary = {
        level: Math.max(1, Math.floor(s.level)),
        xp: Math.max(0, Math.floor(s.xp)),
        title: s.title,
        accessoriesCount:
          typeof s.accessoriesCount === 'number' && Number.isFinite(s.accessoriesCount)
            ? Math.max(0, Math.floor(s.accessoriesCount))
            : 0,
      };
    }
  }
  return { slotId, name, occupied: true, createdAt, updatedAt, summary };
}

export interface SavesInitResult {
  activeState: PersistedState;
  activeSlotId: SaveSlotId;
  levelModifierUnlocked: boolean;
  lastError: string | null;
}

export type SwitchSlotResult =
  | {
      ok: true;
      state: PersistedState;
      activeSlotId: SaveSlotId;
      createdNew: boolean;
      levelModifierUnlocked: boolean;
    }
  | { ok: false; error: string };

export type ForkSlotResult =
  | {
      ok: true;
      activeSlotId: SaveSlotId;
      state: PersistedState | null;
      levelModifierUnlocked: boolean;
    }
  | { ok: false; error: string };

export type RenameSlotResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

export type DeleteSlotResult =
  | { ok: true }
  | { ok: false; error: string };

export interface SavesManager {
  readonly stateFile: string;
  readonly savesDir: string;
  readonly indexFile: string;
  slotFile(slotId: SaveSlotId): string;
  init(defaultStateFactory: () => SaveableAppState): SavesInitResult;
  list(): SavesSnapshot;
  saveActive(state: SaveableAppState, sync?: boolean): void;
  switchSlot(
    targetSlotId: SaveSlotId,
    currentState: SaveableAppState,
    defaultStateFactory: () => SaveableAppState,
  ): SwitchSlotResult;
  forkCurrent(
    targetSlotId: SaveSlotId,
    currentState: SaveableAppState,
    options?: { name?: string; switchTo?: boolean },
  ): ForkSlotResult;
  renameSlot(slotId: SaveSlotId, rawName: unknown): RenameSlotResult;
  deleteSlot(slotId: SaveSlotId): DeleteSlotResult;
  unlockLevelModifier(currentState: SaveableAppState): boolean;
  clearError(): void;
}

export function createSavesManager(userDataDir: string): SavesManager {
  const stateFile = path.join(userDataDir, 'state.json');
  const savesDir = path.join(userDataDir, 'saves');
  const indexFile = path.join(savesDir, 'index.json');
  const slotFile = (slotId: SaveSlotId): string => path.join(savesDir, `slot-${slotId}.json`);

  let index: SavesIndex = {
    version: 1,
    activeSlotId: 1,
    levelModifierUnlocked: false,
    slots: SAVE_SLOT_IDS.map(emptySlotMeta),
  };
  let lastError: string | null = null;
  let lastWrittenIndex = '';
  let indexWriteGen = 0;
  let indexWriteChain: Promise<void> = Promise.resolve();
  let lockBusy = false;

  function withSyncLock<T>(fn: () => T): T {
    if (lockBusy) {
      throw new Error('存档操作正在进行中，请稍后重试');
    }
    lockBusy = true;
    try {
      return fn();
    } finally {
      lockBusy = false;
    }
  }

  function findSlot(slotId: SaveSlotId): SaveSlotMeta {
    const found = index.slots.find((slot) => slot.slotId === slotId);
    if (found) return found;
    const created = emptySlotMeta(slotId);
    index.slots.push(created);
    return created;
  }

  function writeIndexSync(force = false): void {
    const serialized = JSON.stringify(index, null, 2);
    if (!force && serialized === lastWrittenIndex && fs.existsSync(indexFile)) return;
    indexWriteGen += 1;
    writeFileAtomicSync(indexFile, serialized);
    lastWrittenIndex = serialized;
  }

  function writeIndexAsync(): void {
    const serialized = JSON.stringify(index, null, 2);
    if (serialized === lastWrittenIndex) return;
    const gen = ++indexWriteGen;
    lastWrittenIndex = serialized;
    const dir = path.dirname(indexFile);
    indexWriteChain = indexWriteChain
      .then(async () => {
        if (gen !== indexWriteGen) return;
        await fs.promises.mkdir(dir, { recursive: true });
        const tmp = `${indexFile}.tmp.${process.pid}.${gen}`;
        await fs.promises.writeFile(tmp, serialized, 'utf8');
        if (gen !== indexWriteGen) {
          await fs.promises.unlink(tmp).catch(() => undefined);
          return;
        }
        try {
          await fs.promises.rename(tmp, indexFile);
        } catch {
          // On Windows rename can briefly EPERM if AV holds the target; fallback write.
          if (gen === indexWriteGen) {
            await fs.promises.writeFile(indexFile, serialized, 'utf8');
          }
          await fs.promises.unlink(tmp).catch(() => undefined);
        }
      })
      .catch((error) => {
        console.error('[qunyou-pet] failed to async-save index:', error);
      });
  }

  function snapshot(): SavesSnapshot {
    return {
      activeSlotId: index.activeSlotId,
      levelModifierUnlocked: index.levelModifierUnlocked,
      lastError,
      slots: SAVE_SLOT_IDS.map((slotId) => {
        const meta = findSlot(slotId);
        return {
          slotId,
          name: meta.name,
          occupied: meta.occupied,
          active: slotId === index.activeSlotId,
          createdAt: meta.createdAt,
          updatedAt: meta.updatedAt,
          summary: meta.summary ? { ...meta.summary } : null,
        };
      }),
    };
  }

  function rebuildIndexFromDisk(now: number, defaultStateFactory: () => SaveableAppState): PersistedState {
    let unlocked = false;
    const slots: SaveSlotMeta[] = [];
    const loadedStates = new Map<SaveSlotId, PersistedState>();

    for (const slotId of SAVE_SLOT_IDS) {
      const file = slotFile(slotId);
      const res = loadAppStateStrict(file);
      if (res.ok) {
        if (res.state.levelModifierUnlocked) unlocked = true;
        loadedStates.set(slotId, res.state);
        const stat = (() => {
          try {
            return Math.round(fs.statSync(file).mtimeMs);
          } catch {
            return now;
          }
        })();
        slots.push({
          slotId,
          name: `存档 ${slotId}`,
          occupied: true,
          createdAt: stat,
          updatedAt: stat,
          summary: summaryFromState(res.state),
        });
      } else {
        if (res.reason === 'corrupt') {
          backupCorruptFile(file, now);
          lastError = `存档 ${slotId} 已损坏并自动备份`;
        }
        slots.push(emptySlotMeta(slotId));
      }
    }

    const legacyRes = loadAppStateStrict(stateFile);
    if (legacyRes.ok && legacyRes.state.levelModifierUnlocked) unlocked = true;

    let activeSlotId: SaveSlotId = 1;
    let activeState: PersistedState;
    if (loadedStates.has(1)) {
      activeState = loadedStates.get(1)!;
    } else if (legacyRes.ok) {
      activeState = legacyRes.state;
      const serialized = fs.readFileSync(stateFile, 'utf8');
      writeFileAtomicSync(slotFile(1), serialized);
      const slot1 = slots[0];
      slot1.name = '存档 1';
      slot1.occupied = true;
      slot1.createdAt = now;
      slot1.updatedAt = now;
      slot1.summary = summaryFromState(activeState);
    } else {
      const firstOccupied = SAVE_SLOT_IDS.find((id) => loadedStates.has(id));
      if (firstOccupied) {
        activeSlotId = firstOccupied;
        activeState = loadedStates.get(firstOccupied)!;
      } else {
        if (legacyRes.reason === 'corrupt') {
          backupCorruptFile(stateFile, now);
          lastError = lastError ?? '原存档文件已损坏，已备份并创建默认存档';
        }
        const defaults = { ...defaultStateFactory(), levelModifierUnlocked: unlocked };
        const serialized = serializeAppState(defaults);
        activeState = normalizeStateRecord(JSON.parse(serialized)) ?? defaultPersistedState();
        writeFileAtomicSync(slotFile(1), serialized);
        writeFileAtomicSync(stateFile, serialized);
        resetStateWriteCache(stateFile);
        const slot1 = slots[0];
        slot1.name = '存档 1';
        slot1.occupied = true;
        slot1.createdAt = now;
        slot1.updatedAt = now;
        slot1.summary = summaryFromState(activeState);
      }
    }

    activeState = { ...activeState, levelModifierUnlocked: unlocked };
    index = {
      version: 1,
      activeSlotId,
      levelModifierUnlocked: unlocked,
      slots,
    };
    writeIndexSync(true);
    return activeState;
  }

  function loadIndexStrict(): { ok: true; index: SavesIndex } | { ok: false; reason: 'missing' | 'corrupt' } {
    let text: string;
    try {
      text = fs.readFileSync(indexFile, 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      return { ok: false, reason: code === 'ENOENT' ? 'missing' : 'corrupt' };
    }
    try {
      const raw = JSON.parse(text) as unknown;
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        return { ok: false, reason: 'corrupt' };
      }
      const obj = raw as Record<string, unknown>;
      const activeSlotId: SaveSlotId = isSaveSlotId(obj.activeSlotId) ? obj.activeSlotId : 1;
      const unlocked = obj.levelModifierUnlocked === true;
      const rawSlots = Array.isArray(obj.slots) ? obj.slots : [];
      const slots = SAVE_SLOT_IDS.map((slotId) => {
        const matched = rawSlots.find(
          (entry) =>
            typeof entry === 'object' &&
            entry !== null &&
            (entry as Record<string, unknown>).slotId === slotId,
        );
        return normalizeSlotMeta(slotId, matched);
      });
      return {
        ok: true,
        index: {
          version: 1,
          activeSlotId,
          levelModifierUnlocked: unlocked,
          slots,
        },
      };
    } catch {
      return { ok: false, reason: 'corrupt' };
    }
  }

  return {
    stateFile,
    savesDir,
    indexFile,
    slotFile,

    init(defaultStateFactory: () => SaveableAppState): SavesInitResult {
      return withSyncLock(() => {
        lastError = null;
        const now = Date.now();
        const indexRes = loadIndexStrict();

        if (!indexRes.ok) {
          if (indexRes.reason === 'corrupt') {
            backupCorruptFile(indexFile, now);
            lastError = '存档索引已损坏，已自动备份并恢复';
          }
          const activeState = rebuildIndexFromDisk(now, defaultStateFactory);
          return {
            activeState,
            activeSlotId: index.activeSlotId,
            levelModifierUnlocked: index.levelModifierUnlocked,
            lastError,
          };
        }

        index = indexRes.index;
        const activeMeta = findSlot(index.activeSlotId);
        const slotRes = loadAppStateStrict(slotFile(index.activeSlotId));
        const legacyRes = loadAppStateStrict(stateFile);
        if (legacyRes.ok && legacyRes.state.levelModifierUnlocked) {
          index.levelModifierUnlocked = true;
        }

        let activeState: PersistedState;
        if (slotRes.ok) {
          activeState = slotRes.state;
          if (activeState.levelModifierUnlocked) index.levelModifierUnlocked = true;
          activeMeta.occupied = true;
          activeMeta.summary = summaryFromState(activeState);
          // Keep state.json synced with the active slot on startup.
          const slotRaw = fs.readFileSync(slotFile(index.activeSlotId), 'utf8');
          if (!legacyRes.ok || fs.readFileSync(stateFile, 'utf8') !== slotRaw) {
            writeFileAtomicSync(stateFile, slotRaw);
            resetStateWriteCache(stateFile);
          }
        } else {
          if (slotRes.reason === 'corrupt') {
            backupCorruptFile(slotFile(index.activeSlotId), now);
            lastError = `当前存档（槽 ${index.activeSlotId}）损坏，已自动备份并尝试恢复`;
          }
          if (legacyRes.ok) {
            activeState = legacyRes.state;
            const serialized = fs.readFileSync(stateFile, 'utf8');
            writeFileAtomicSync(slotFile(index.activeSlotId), serialized);
          } else {
            if (legacyRes.reason === 'corrupt') {
              backupCorruptFile(stateFile, now);
            }
            const defaults = {
              ...defaultStateFactory(),
              levelModifierUnlocked: index.levelModifierUnlocked,
            };
            const serialized = serializeAppState(defaults);
            activeState = normalizeStateRecord(JSON.parse(serialized)) ?? defaultPersistedState();
            writeFileAtomicSync(slotFile(index.activeSlotId), serialized);
            writeFileAtomicSync(stateFile, serialized);
            resetStateWriteCache(stateFile);
          }
          activeMeta.occupied = true;
          activeMeta.name = activeMeta.name === '空槽位' ? `存档 ${index.activeSlotId}` : activeMeta.name;
          activeMeta.createdAt = activeMeta.createdAt ?? now;
          activeMeta.updatedAt = now;
          activeMeta.summary = summaryFromState(activeState);
        }

        activeState = {
          ...activeState,
          levelModifierUnlocked: index.levelModifierUnlocked,
        };
        writeIndexSync(true);

        return {
          activeState,
          activeSlotId: index.activeSlotId,
          levelModifierUnlocked: index.levelModifierUnlocked,
          lastError,
        };
      });
    },

    list(): SavesSnapshot {
      return snapshot();
    },

    saveActive(state: SaveableAppState, sync = false): void {
      if (state.levelModifierUnlocked === true) {
        index.levelModifierUnlocked = true;
      }
      const nextState: SaveableAppState = {
        ...state,
        levelModifierUnlocked: index.levelModifierUnlocked,
      };
      const slotId = index.activeSlotId;
      const serialized = serializeAppState(nextState);
      saveAppStateSerialized(stateFile, serialized, sync);
      saveAppStateSerialized(slotFile(slotId), serialized, sync);

      const meta = findSlot(slotId);
      const now = Date.now();
      const nextSummary = summaryFromState(nextState);
      const prevSummary = meta.summary;
      const summaryChanged =
        !meta.occupied ||
        !prevSummary ||
        prevSummary.level !== nextSummary.level ||
        prevSummary.xp !== nextSummary.xp ||
        prevSummary.title !== nextSummary.title ||
        prevSummary.accessoriesCount !== nextSummary.accessoriesCount;
      meta.occupied = true;
      if (meta.name === '空槽位') meta.name = `存档 ${slotId}`;
      if (meta.createdAt === null) meta.createdAt = now;
      meta.updatedAt = now;
      meta.summary = nextSummary;
      if (sync) {
        try {
          writeIndexSync(true);
        } catch (error) {
          console.error('[qunyou-pet] failed to save index:', error);
        }
      } else if (summaryChanged) {
        writeIndexAsync();
      }
    },

    switchSlot(
      targetSlotId: SaveSlotId,
      currentState: SaveableAppState,
      defaultStateFactory: () => SaveableAppState,
    ): SwitchSlotResult {
      if (!isSaveSlotId(targetSlotId)) {
        return { ok: false, error: '无效的存档槽位' };
      }
      try {
        return withSyncLock(() => {
          lastError = null;
          // Flush current active state to its own slot first so switching never loses changes.
          const currentWithFlag: SaveableAppState = {
            ...currentState,
            levelModifierUnlocked:
              index.levelModifierUnlocked || currentState.levelModifierUnlocked === true,
          };
          index.levelModifierUnlocked = currentWithFlag.levelModifierUnlocked === true;
          const prevSlotId = index.activeSlotId;
          const prevSerialized = serializeAppState(currentWithFlag);
          writeFileAtomicSync(slotFile(prevSlotId), prevSerialized);
          writeFileAtomicSync(stateFile, prevSerialized);
          resetStateWriteCache(slotFile(prevSlotId));
          resetStateWriteCache(stateFile);
          const prevMeta = findSlot(prevSlotId);
          const now = Date.now();
          prevMeta.occupied = true;
          if (prevMeta.name === '空槽位') prevMeta.name = `存档 ${prevSlotId}`;
          if (prevMeta.createdAt === null) prevMeta.createdAt = now;
          prevMeta.updatedAt = now;
          prevMeta.summary = summaryFromState(currentWithFlag);

          if (targetSlotId === prevSlotId) {
            writeIndexSync(true);
            const normalized =
              normalizeStateRecord(JSON.parse(prevSerialized)) ?? defaultPersistedState();
            return {
              ok: true,
              state: { ...normalized, levelModifierUnlocked: index.levelModifierUnlocked },
              activeSlotId: targetSlotId,
              createdNew: false,
              levelModifierUnlocked: index.levelModifierUnlocked,
            };
          }

          const targetMeta = findSlot(targetSlotId);
          let nextState: PersistedState;
          let nextSerialized: string;
          let createdNew = false;

          if (targetMeta.occupied || fs.existsSync(slotFile(targetSlotId))) {
            const loaded = loadAppStateStrict(slotFile(targetSlotId));
            if (!loaded.ok) {
              if (loaded.reason === 'corrupt') {
                backupCorruptFile(slotFile(targetSlotId), now);
                lastError = `存档 ${targetSlotId} 已损坏，已自动备份并保留当前存档`;
                writeIndexSync(true);
                return { ok: false, error: lastError };
              }
              // Metadata says occupied but file is missing: fall back to clean new save.
              const fresh: SaveableAppState = {
                ...defaultStateFactory(),
                levelModifierUnlocked: index.levelModifierUnlocked,
              };
              nextSerialized = serializeAppState(fresh);
              nextState = normalizeStateRecord(JSON.parse(nextSerialized)) ?? defaultPersistedState();
              createdNew = true;
              lastError = `存档 ${targetSlotId} 文件缺失，已重建为新存档`;
            } else {
              if (loaded.state.levelModifierUnlocked) {
                index.levelModifierUnlocked = true;
              }
              const merged = {
                ...loaded.state,
                levelModifierUnlocked: index.levelModifierUnlocked,
              };
              nextState = merged;
              const rawObj = JSON.parse(fs.readFileSync(slotFile(targetSlotId), 'utf8')) as Record<
                string,
                unknown
              >;
              rawObj.levelModifierUnlocked = index.levelModifierUnlocked;
              nextSerialized = JSON.stringify(rawObj, null, 2);
            }
          } else {
            const fresh: SaveableAppState = {
              ...defaultStateFactory(),
              levelModifierUnlocked: index.levelModifierUnlocked,
            };
            nextSerialized = serializeAppState(fresh);
            nextState = normalizeStateRecord(JSON.parse(nextSerialized)) ?? defaultPersistedState();
            createdNew = true;
          }

          if (createdNew) {
            writeFileAtomicSync(slotFile(targetSlotId), nextSerialized);
            resetStateWriteCache(slotFile(targetSlotId));
          }
          writeFileAtomicSync(stateFile, nextSerialized);
          resetStateWriteCache(stateFile);

          targetMeta.occupied = true;
          if (targetMeta.name === '空槽位' || createdNew) {
            targetMeta.name = createdNew ? `存档 ${targetSlotId}` : targetMeta.name;
          }
          if (targetMeta.createdAt === null || createdNew) targetMeta.createdAt = now;
          targetMeta.updatedAt = now;
          targetMeta.summary = summaryFromState(nextState);
          index.activeSlotId = targetSlotId;
          writeIndexSync(true);

          return {
            ok: true,
            state: { ...nextState, levelModifierUnlocked: index.levelModifierUnlocked },
            activeSlotId: targetSlotId,
            createdNew,
            levelModifierUnlocked: index.levelModifierUnlocked,
          };
        });
      } catch (error) {
        lastError = error instanceof Error ? error.message : '切换存档失败';
        return { ok: false, error: lastError };
      }
    },

    forkCurrent(
      targetSlotId: SaveSlotId,
      currentState: SaveableAppState,
      options?: { name?: string; switchTo?: boolean },
    ): ForkSlotResult {
      if (!isSaveSlotId(targetSlotId)) {
        return { ok: false, error: '无效的目标存档槽' };
      }
      if (targetSlotId === index.activeSlotId) {
        return { ok: false, error: '不能 Fork 到当前正在使用的存档槽' };
      }
      try {
        return withSyncLock(() => {
          lastError = null;
          const now = Date.now();
          const sourceSlotId = index.activeSlotId;
          const unlocked =
            index.levelModifierUnlocked || currentState.levelModifierUnlocked === true;
          index.levelModifierUnlocked = unlocked;

          const sourceState: SaveableAppState = {
            ...currentState,
            levelModifierUnlocked: unlocked,
          };
          const sourceSerialized = serializeAppState(sourceState);
          // Flush active slot & state.json first.
          writeFileAtomicSync(slotFile(sourceSlotId), sourceSerialized);
          writeFileAtomicSync(stateFile, sourceSerialized);
          resetStateWriteCache(slotFile(sourceSlotId));
          resetStateWriteCache(stateFile);
          const sourceMeta = findSlot(sourceSlotId);
          sourceMeta.occupied = true;
          if (sourceMeta.name === '空槽位') sourceMeta.name = `存档 ${sourceSlotId}`;
          if (sourceMeta.createdAt === null) sourceMeta.createdAt = now;
          sourceMeta.updatedAt = now;
          sourceMeta.summary = summaryFromState(sourceState);

          // Determine name for the forked copy.
          let forkName = `存档 ${sourceSlotId} 副本`;
          if (typeof options?.name === 'string' && options.name.trim() !== '') {
            const check = validateSaveSlotName(options.name);
            if (!check.ok) {
              lastError =
                check.reason === 'too-long'
                  ? `存档名称最多 ${SAVE_SLOT_NAME_MAX} 个字符`
                  : check.reason === 'control'
                    ? '存档名称不能包含控制字符'
                    : '存档名称无效';
              return { ok: false, error: lastError };
            }
            forkName = check.value;
          }

          // Deep-isolated copy via JSON serialization round-trip.
          const clonedSerialized = sourceSerialized;
          writeFileAtomicSync(slotFile(targetSlotId), clonedSerialized);
          resetStateWriteCache(slotFile(targetSlotId));

          const targetMeta = findSlot(targetSlotId);
          targetMeta.occupied = true;
          targetMeta.name = forkName;
          targetMeta.createdAt = now;
          targetMeta.updatedAt = now;
          targetMeta.summary = summaryFromState(sourceState);

          let switchedState: PersistedState | null = null;
          if (options?.switchTo === true) {
            index.activeSlotId = targetSlotId;
            writeFileAtomicSync(stateFile, clonedSerialized);
            resetStateWriteCache(stateFile);
            switchedState =
              normalizeStateRecord(JSON.parse(clonedSerialized)) ?? defaultPersistedState();
            switchedState = { ...switchedState, levelModifierUnlocked: unlocked };
          }
          writeIndexSync(true);

          return {
            ok: true,
            activeSlotId: index.activeSlotId,
            state: switchedState,
            levelModifierUnlocked: unlocked,
          };
        });
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'Fork 存档失败';
        return { ok: false, error: lastError };
      }
    },

    renameSlot(slotId: SaveSlotId, rawName: unknown): RenameSlotResult {
      if (!isSaveSlotId(slotId)) {
        return { ok: false, error: '无效的存档槽位' };
      }
      const meta = findSlot(slotId);
      if (!meta.occupied) {
        return { ok: false, error: '空槽位无法重命名' };
      }
      const checked = validateSaveSlotName(rawName);
      if (!checked.ok) {
        const error =
          checked.reason === 'empty'
            ? '存档名称不能为空'
            : checked.reason === 'too-long'
              ? `存档名称最多 ${SAVE_SLOT_NAME_MAX} 个字符`
              : checked.reason === 'control'
                ? '存档名称不能包含控制字符'
                : '存档名称无效';
        lastError = error;
        return { ok: false, error };
      }
      try {
        return withSyncLock(() => {
          lastError = null;
          meta.name = checked.value;
          writeIndexSync(true);
          return { ok: true, name: checked.value };
        });
      } catch (error) {
        lastError = error instanceof Error ? error.message : '重命名存档失败';
        return { ok: false, error: lastError };
      }
    },

    deleteSlot(slotId: SaveSlotId): DeleteSlotResult {
      if (!isSaveSlotId(slotId)) {
        return { ok: false, error: '无效的存档槽位' };
      }
      if (slotId === index.activeSlotId) {
        lastError = '不能删除当前正在使用的存档';
        return { ok: false, error: lastError };
      }
      const meta = findSlot(slotId);
      if (!meta.occupied) {
        return { ok: false, error: '该存档槽已经是空的' };
      }
      try {
        return withSyncLock(() => {
          lastError = null;
          const file = slotFile(slotId);
          if (fs.existsSync(file)) fs.unlinkSync(file);
          resetStateWriteCache(file);
          const pos = index.slots.findIndex((entry) => entry.slotId === slotId);
          if (pos >= 0) index.slots[pos] = emptySlotMeta(slotId);
          writeIndexSync(true);
          return { ok: true };
        });
      } catch (error) {
        lastError = error instanceof Error ? error.message : '删除存档失败';
        return { ok: false, error: lastError };
      }
    },

    unlockLevelModifier(currentState: SaveableAppState): boolean {
      if (index.levelModifierUnlocked) return false;
      return withSyncLock(() => {
        if (index.levelModifierUnlocked) return false;
        index.levelModifierUnlocked = true;
        const nextState: SaveableAppState = {
          ...currentState,
          levelModifierUnlocked: true,
        };
        const serialized = serializeAppState(nextState);
        writeFileAtomicSync(stateFile, serialized);
        writeFileAtomicSync(slotFile(index.activeSlotId), serialized);
        resetStateWriteCache(stateFile);
        resetStateWriteCache(slotFile(index.activeSlotId));
        const meta = findSlot(index.activeSlotId);
        meta.occupied = true;
        if (meta.name === '空槽位') meta.name = `存档 ${index.activeSlotId}`;
        meta.updatedAt = Date.now();
        meta.summary = summaryFromState(nextState);
        writeIndexSync(true);
        return true;
      });
    },

    clearError(): void {
      lastError = null;
    },
  };
}
