# 表情系统、事件反应与组合扩展设计方案（v2）

> 本文档取代旧版通用 `EffectPlan / EffectScheduler` 草案（v1 已归档至过程记忆 `tmp/archive/docs/effect-system-plan-v1.md`）。

## 1. 目标与边界

在不引入重型通用异步调度引擎的前提下，用最小、最符合当前代码库风格的增量设计完成三件事：

1. **小猪表情系统**：复核并修正工作区已产出的 7 种表情视觉层，提供互斥、优先级、持续态/瞬态、试看预览与设置页开关。
2. **轻量事件反应**：将分散在 `renderer.ts`（约 4.1k 行）里的互动边沿抽成极薄事件总线 + 声明式反应表，支撑表情自动联动与后续彩蛋收拢（顺势配合 T-0111 拆分）。
3. **组合动作增强**：让用户编排的组合步骤能并行附带粒子、表情、气泡、音效，同时保持现有 `state.json`、`menuMacros`、单序列取消语义 100% 平滑兼容。

**明确不做**：
- 不造 `EffectPlan v2` / `EffectScheduler` / `ChannelAdapter` / `EffectHandle` / 多并发 `RunScope` / `TagScope` / `durationMs: -1` + `stop tag`。
- 不把已有纯函数派生的饰品系统（`resolveActiveAccessories`）降级为事件命令流。
- 不推翻已落地的 `BUBBLE_MOUNTS`（T-0093 / T-0103）重做平行气泡触发器。

---

## 2. 核心架构：三块各司其职

```text
                    ┌─ 纯函数派生 / 自治控制器（单一仲裁，零泄漏）──────────────┐
                    │  AccessoryController : resolveActiveAccessories(...)    │
                    │  ExpressionController: resolveExpression(state, timed)  │
                    │  BubbleVoiceController: 既有 4 档 owner + BUBBLE_MOUNTS │
                    └─────────────────────────────────────────────────────────┘
                                               ▲
  renderer 事实边沿 ──► PetEventBus (~25行) ───┼──► reactions.ts（声明式反应表）
                        同步 emit，无 Run 状态 │      · 表情规则（单源同步到设置页）
                                               │      · 后续可顺手收拢曲目开场彩蛋
                                               │
  组合 / 宏触发 ──────► CompositeAction (~90行，仍是全局唯一 activeSequence)
                        ComboStep = 1 个主步骤 (action / charge / feed / lockScreen / wait)
                                  + 可选 extras[] (fx / expression / bubble / sound)
```

### 四条架构不变量

1. **持续态永远用纯函数推导，瞬态才用计时器**：`hoverDrool`、`sleeping`、`heartEyes`、`laserCharging`、`rasterOverlay`、`sunActive`、曲目自动饰品全部作为状态输入，绝不靠成对的 `start/stop tag` 维持状态。
2. **每类输出只有一个仲裁层**：表情仲裁只在 `ExpressionController`，气泡/语音仲裁只在 `BubbleVoiceController`，饰品并集只在 `AccessoryController`，身体动作排他只在 `renderer.ts` + 唯一 `CompositeAction`。
3. **组合靠类型结构杜绝非法状态**：每步天生只有 1 个主步骤决定何时推进，附带效果全在 `extras[]` 并行触发；不引入 `wait: 'body' | 'all' | 'none'`、`timeoutMs` 或“同阶段多 body”运行时补丁。
4. **严格遵守仓内依赖边界**：`shared/` 不依赖 Electron / DOM；`main/` 不 import `renderer/` 或 `panel/`；所有 `PanelCommand` 在主进程做白名单与范围校验。

---

## 3. 模块 1：表情素材复核修正与 `ExpressionController`

### 3.1 素材视觉复核与接入前置修正（Phase 1 必做）

工作区当前未提交的 `src/renderer/index.html` 与 `src/renderer/style.css` 须在接线前完成**技术修正**与**视觉复核**：

**技术修正（3 处必改）**：
1. **统一克隆友好的类名挂载（对齐 `AccessoryController`）**：
   - 现状 CSS 写 `.pet.expression-happy .expr-happy`，但 `buildPeekPig()` 克隆出的 `.peek-pig` / `.expand-svg` 位于 `#edgePeek` / `#edgeExpand` 下，不在 `#pet` 内，同步类名后不生效。
   - 改为 `.expr-on-happy` … `.expr-on-curious`（与 `.acc-on-*` 一致），由 `ExpressionController` 同步到 `#pet`、`#pig`、`.peek-pig`、`.expand-svg`；SVG 内规则写 `.expr-on-happy .expr-happy`，主窗/探头/展开幽灵天然一致。
2. **修正眼部优先级冲突**：
   - 去掉会反向盖掉 `.pet.heart-eyes .eye-hearts` 的 `.eye-hearts { opacity: 0 }` 规则；正常运行时由 `resolveExpression()` 在 `sleeping` / `heartEyes` / `laserCharging` / `rasterOverlay` 期间返回 `null`，CSS 层同步做 `:not(.heart-eyes):not(.sleeping):not(.lp-laser)` 兜底，防止手动调试加类时穿透。
3. **哭泣嘴类名与 `.drop-open` 互斥**：
   - 将 `index.html` 中 `.expr-cry` 的小嘴 `<path>` + `<ellipse>` 包入 `<g class="expr-cry-mouth">`，补 `.pet.drop-open .expr-cry-mouth { opacity: 0; }` 双保险。

**视觉复核清单（T-0110 要求，Phase 1 截图逐项核验）**：
- **开心 `happy`**：仅眯眼弯弯，无腮红；
- **生气 `angry`**：倒八字眉 + `💢`；
- **惊讶 `surprised`**：瞪大眼，无高光；
- **流泪 `cry`**：闭眼弯弧 + 两条笔直纯蓝瀑布条带越过鼻子流到脚下积成水洼（无小张嘴，天然不与 `.drop-open` 冲突）；
- **委屈 `tearful`**：保留原装呆萌圆眼 + 两条纯色淡蓝平面泪痕顺着脸颊垂落；
- **流口水 `drool`**：纯平面淡蓝口水滴（无 3D 高光）；
- **好奇 `curious`**：`❓`；
- 不做眨眼吐舌 / 腮红；
- **特殊视觉场景明确入矩阵验收**：
  - `💢` / `❓` 当前使用系统 emoji 字体（HTML 叠加层，仅完整桌宠态显示，窄裁切边栏 peek 窗不复制双份 HTML 符号层）；需在截图矩阵核验实际渲染字形、位置与不裁切（若后续要跨平台 100% 一致或带入 peek，可改为 `#pig` 内矢量）；
  - `sun-gold` 金太阳滤镜下 SVG 表情层会被染金，需截图确认可辨认度；
  - 墨镜遮挡（`happy`/`surprised` 被镜片遮住，`cry` 泪柱与嘴、`angry` 眉与 `💢`、`tearful`、`drool`、`curious ❓` 仍可辨认）；
  - `mirrored` 镜像、边栏 `peek`、缩放 60% / 100% / 120%、`prefers-reduced-motion`。

### 3.2 共享定义：`src/shared/expressions.ts`

```ts
export const EXPRESSION_IDS = [
  'happy',
  'angry',
  'surprised',
  'cry',
  'tearful',
  'drool',
  'curious',
] as const;

export type ExpressionId = (typeof EXPRESSION_IDS)[number];

export const EXPRESSION_ENABLED_DEFAULT = true;
export const EXPRESSION_DURATION_MIN_MS = 400;
export const EXPRESSION_DURATION_MAX_MS = 5000;

export function isExpressionId(value: unknown): value is ExpressionId {
  return typeof value === 'string' && (EXPRESSION_IDS as readonly string[]).includes(value);
}

export interface ExpressionMeta {
  id: ExpressionId;
  label: string;
  /** 设置页卡片副文案，单源提供给 UI 展示。 */
  triggerSummary: string;
  defaultDurationMs: number;
}

export type ExpressionSource = 'auto' | 'combo' | 'preview';

export interface ExpressionBlockers {
  sleeping: boolean;
  laserCharging: boolean;
  heartEyes: boolean;
  rasterOverlay: boolean;
}

export interface TimedExpressionState {
  id: ExpressionId;
  source: ExpressionSource;
}

/**
 * 纯函数推导当前应渲染的表情：
 * 1. 视觉冲突态（睡觉 / 镭射蓄力 / 红心眼 / 栅格全屏动作）一律压制为 null；
 * 2. preview 最高优先（绕过 expressionEnabled 总开关）；
 * 3. combo 显式编排的表情（绕过 expressionEnabled 总开关）；
 * 4. 拖拽食物 hover 流口水（持续态，受 expressionEnabled 控制）；
 * 5. auto 自动反应（受 expressionEnabled 控制）。
 */
export function resolveExpression(input: {
  enabled: boolean;
  blockers: ExpressionBlockers;
  hoverDrool: boolean;
  timed: TimedExpressionState | null;
}): ExpressionId | null {
  const { enabled, blockers, hoverDrool, timed } = input;
  if (blockers.sleeping || blockers.laserCharging || blockers.heartEyes || blockers.rasterOverlay) {
    return null;
  }
  if (timed?.source === 'preview') return timed.id;
  if (timed?.source === 'combo') return timed.id;
  if (hoverDrool && enabled) return 'drool';
  if (timed && enabled) return timed.id;
  return null;
}
```

### 3.3 渲染层控制器：`src/renderer/expressions.ts`

约 120–150 行，遵循 `AccessoryController` 风格，**明确定义所有边界语义**：

- **状态写入接口（同步、幂等）**：
  - `setEnabled(enabled: boolean)`：关闭时立即重算 DOM 并清除正在跑的 `auto` 瞬态计时器（保留 `preview` / `combo`）。
  - `setBlockers(patch: Partial<ExpressionBlockers>)`：接入 `applySleeping`、`startHeart/stopHeart`、镭射蓄力、栅格 overlay 显隐。
    - **Blocker 进入清理语义**：任一 blocker 从 `false → true` 时，**立即清掉当前 `auto` 与 `combo` 的瞬态计时器**（置 `timed = null`），防止红心眼、睡觉或全屏 WebP 动作结束后残留一个过期表情突然闪现。
  - `setHoverDrool(active: boolean)`：直连 `dragFeed` 的 `onHoverChange(hovering)`（已覆盖 `dragleave/drop/dragend/blur/hidden/Esc/pagehide`，零泄漏）。
  - `refresh()`：`buildPeekPig()` 重建克隆后重同步类名。
- **瞬态触发与清理语义**：
  - `show(id: ExpressionId, opts?: { durationMs?: number; source?: ExpressionSource })`：
    - 优先级：`preview (3) > combo (2) > auto (1)`；低优先级不覆盖高优先级；同优先级新触发替换旧触发并重置单一定时器。
    - `durationMs` 钳制到 `EXPRESSION_DURATION_MIN_MS..EXPRESSION_DURATION_MAX_MS`（400–5000 ms），默认取 `EXPRESSION_META[id].defaultDurationMs`。
    - 存在任意 blocker 时，`auto` 与 `combo` 直接丢弃不排队。
  - **设置页 `preview` 与 blocker 的交互语义（避免“点着没反应”）**：
    - 当 `sleeping === true` 时：`PanelModel` 已有睡眠态（`items` 中 `kind: 'sleep'` 的 `active`），设置页点击表情试看卡时在页内状态条提示「小猪正在睡觉，叫醒后可试看表情」（不擅自叫醒小猪，也不静默吞掉点击）。
    - 当非睡觉且仅被可打断的瞬态动作（如正在试播的 `heartEyes` / `rasterOverlay`）遮挡时：`renderer.ts` 收到 `preview-expression` 后先 `cancelActionSequence()` + `clearTransient()`（与设置页点「试播动作」行为一致，且不打断拖拽/长按/喂食），再调用 `expressionController.show(id, { source: 'preview', durationMs: 1200 })`，保证每次试看即时可见。
  - `clearSource(source: ExpressionSource)`：仅清指定来源的瞬态计时器（不误伤 `hoverDrool` 或其他来源）。
  - **组合结束语义**：
    - 组合**正常跑完**：组合中最后一次触发的 `combo` 表情**自然到期消失**（不硬切）；
    - 组合**被取消或异常中止**（`cancelActionSequence()`）：立即调用 `clearSource('combo')` 清除；
    - 同一组合后续步骤或新组合触发新的 `combo` 表情：直接替换并重置计时器。
  - `suppressesBlink(): boolean`：当前渲染表情为 `happy` / `surprised` / `cry` 时返回 `true`，供 `scheduleBlink()` 跳过添加 `.blinking`，避免闭眼类残留。
  - `dispose()`：页面隐藏/退出清理定时器。

---

## 4. 模块 2：极轻 `PetEventBus` 与声明式 `reactions.ts`

### 4.1 `src/renderer/pet-events.ts`（约 25 行）

只做强类型同步事件分发，无异步队列、无 Run 状态：

```ts
export interface PetEventMap {
  feedComplete: { dragKind?: 'text' | 'image' };
  feedRejected: { reason: string };
  petDragStart: Record<string, never>;
  wake: Record<string, never>;
  levelUp: { level: number };
  idleTick: Record<string, never>;
}
```

**接入 `renderer.ts` 时的 4 处精确约束**：
1. **`applySleeping(false)` 严格顺序**：必须**先**调用 `expressionController.setBlockers({ sleeping: false })`，**再**发出 `events.emit('wake', {})`（以及 `bubbleVoice?.trigger('wake')`），否则醒来的 `surprised` 会被旧 `sleeping: true` 状态吞掉。同时收敛 `renderer.ts` 中 `api.wake()` 路径，保证所有唤醒都唯一经过 `applySleeping(false)`（已有 `if (sleeping === next) return` 防重入）。
2. **`drag-feed.ts` 补 `onReject` 且每次拖放至多一次**：仅在 `onDrop()` 的失败分支（空 `dataTransfer`、`!result.ok`、`catch`）调用 `options.onReject?.(reason)`；绝不在 `dragenter` / `dragover` 中触发，且成功带截断 `notice` 时不触发。
3. **严格区分 `petDragStart` 与 `dragHover`**：前者是用户左键拖起小猪本身（发 `petDragStart`），后者是外部拖入内容悬停猪头（直连 `setHoverDrool`）。
4. **`idleTick` 直接复用现有 `IdleRandomScheduler`**：在 `idle-random.ts` 现有定时触发点挂轻量回调，**绝不新增独立轮询定时器**，保持空待机 CPU 零退化。

### 4.2 `src/renderer/reactions.ts`（声明式反应与连戳保护）

第一批默认反应表（冷却使用注入时钟 `now = () => performance.now()`，便于离线单测）：

| 触发源 | 条件 / 窗口 | 表情 | 时长 | 冷却 / 细节 |
| --- | --- | --- | --- | --- |
| 拖拽食物悬停猪头 | `dragFeed.onHoverChange`（派生持续态） | `drool` | 悬停期间 | 离开 / 放下 / 失焦 / Esc 自动消失 |
| `feedComplete` | 投喂真实完成（取消不发） | `happy` | 1400 ms | 600 ms |
| `levelUp` | 等级提升（`levelInitialized` 后） | `happy` | 1600 ms | 无冷却，覆盖普通 auto |
| `feedRejected` | 拖放失败（每次 drop 最多 1 次） | `tearful` | 1600 ms | 800 ms |
| `wake` | 从睡眠醒来 | `surprised` | 900 ms | 800 ms |
| `petDragStart` | 拖起小猪 | `surprised` | 700 ms | 当前已在 `surprised` 时不重复刷新 |
| 连戳窗口（第 3 次） | 2000 ms 内累计第 3 次真实点击 | `angry` | 1300 ms | 进入连戳保护态（见下） |
| 连戳窗口（第 5 次） | 2000 ms 内累计第 5 次真实点击 | `cry` | 1900 ms | 触发后清零窗口并冷却 2500 ms |
| `idleTick` | 空闲待机回调（25% 概率、无阻塞） | `curious` | 1500 ms | 15000 ms 冷却 |

**连戳 3–5 下保护规则（彻底避免第 3/4/5 下撞上双击全屏动图）**：
- `reactions.ts` 暴露 `recordClick(now): { protect: boolean; expression?: 'angry' | 'cry' }`，由 `registerClick()` 在点击逻辑开头调用：
  - **第 1、2 次**（2000 ms 窗口内，或处于 `cry` 冷却期）：返回 `{ protect: false }`，完全沿用现有单击 `bounce` / 双击 `DOUBLE_CLICK_ACTIONS`，**前两次手感零变化**。
  - **第 3 次**：返回 `{ protect: true, expression: 'angry' }` → `registerClick()` **清零 `lastClickAt = 0`**，只播不遮脸的轻量 SVG 动作（如 `shake` 或 `bounce`），同时触发 `angry`。
  - **第 4 次**（仍在 2000 ms 窗口内）：返回 `{ protect: true }`（不重复刷新 `angry`）→ `registerClick()` **保持 `lastClickAt = 0`**，屏蔽双击随机动作，只播轻量 `bounce`，保证第 3 下的生气表情不被随机 WebP/GIF 盖掉。
  - **第 5 次**：返回 `{ protect: true, expression: 'cry' }` → 内部立刻清零窗口并启动 2500 ms 冷却；`registerClick()` 保持 `lastClickAt = 0`，播轻量 `tremble` / `bounce` 并触发 `cry`。
- 窗口超过 2000 ms 自动归零；拖拽产生的 `suppressClick`、点击取消喂食不进 `registerClick()`。

**既有系统保持原位**：
- `BUBBLE_MOUNTS` 与 `BubbleVoiceController` 保持现有结构，不双轨迁移。
- 曲目自动饰品（《赌神》墨镜、Freebird 吉他）与金太阳墨镜继续留在 `resolveActiveAccessories()` 纯函数。

---

## 5. 模块 3：组合动作增量演进（兼容 `ComboStep`）

### 5.1 数据模型与共享常量：`src/shared/types.ts`

校验层与 UI 层共用同一组常量，杜绝规则漂移：

```ts
/** 组合步骤允许点播的音效 ID（从 AUDITION_ITEMS 排除长按持续流 long-squeal）。 */
export type ComboSoundId = Exclude<AuditionItemId, 'long-squeal'>;

/** 附加到单个组合步骤上的并行点缀效果。 */
export type ComboStepExtra =
  | { kind: 'fx'; effect: ComboEffect }
  | { kind: 'expression'; id: ExpressionId; durationMs?: number }
  | { kind: 'bubble'; mode: 'mount'; mount: BubbleMountId }
  | { kind: 'bubble'; mode: 'text'; text: string }
  | { kind: 'sound'; id: ComboSoundId };

/** 每步 extras 上限与分类上限（校验与 UI 共用）：fx≤2(不同类型)、expression≤1、bubble≤1、sound≤1，总计≤5。 */
export const COMBO_STEP_EXTRAS_MAX = 5;
export const COMBO_STEP_EXTRA_LIMITS = {
  fx: 2,
  expression: 1,
  bubble: 1,
  sound: 1,
} as const;

/** 纯停顿步时长上下限与步进（归一化与 UI 共用）。 */
export const COMBO_WAIT_MS_MIN = 500;
export const COMBO_WAIT_MS_MAX = 5000;
export const COMBO_WAIT_MS_STEP = 500;
export const COMBO_WAIT_MS_DEFAULT = 1000;

export interface ComboStepBase {
  id: string;
  /** 兼容旧版单粒子字段：读取时自动迁移进 extras，新写盘只保留 extras（空则省略）。 */
  effect?: ComboEffect;
  extras?: ComboStepExtra[];
}

export type ComboStep =
  | (ComboStepBase & { type: 'action'; action: PetAction })
  | (ComboStepBase & { type: 'charge' })
  | (ComboStepBase & { type: 'feed'; food: FeedFoodChoice })
  | (ComboStepBase & { type: 'lockScreen' })
  | (ComboStepBase & { type: 'wait'; durationMs: number });
```

### 5.2 归一化、深拷贝与全链路保留清单

- **`normalizeComboStep()`（`src/main/state.ts`）**：
  1. 旧 `step.effect` 若有效且 `extras` 中尚无同款 `fx`，自动补入 `{ kind: 'fx', effect }`，输出不再保留旧 `effect` 字段（幂等纯函数）。
  2. `extras` 逐项白名单校验并按 `COMBO_STEP_EXTRA_LIMITS` 去重限流（`fx` 按 `effect` 去重最多 2 项；`expression`/`bubble`/`sound` 各最多 1 项；总计 ≤ `COMBO_STEP_EXTRAS_MAX = 5`）：
     - `fx`：`isComboEffect(e.effect)`
     - `expression`：`isExpressionId(e.id)`，`durationMs` 可选整数钳制 `400..5000`
     - `bubble`：`mode === 'mount'` 校验 `isBubbleMountId(e.mount)`；`mode === 'text'` 复用 `validateBubbleLine(e.text)`（grapheme 长度与控制字符校验）
     - `sound`：`isComboSoundId(e.id)`（白名单自动排除 `'long-squeal'`）
  3. 未知 `kind` 或非法项静默丢弃，不损坏整条组合或 `state.json`。
  4. `type === 'wait'`：`durationMs` 须为有限数，取整钳制到 `COMBO_WAIT_MS_MIN..COMBO_WAIT_MS_MAX`（`500..5000`）。
- **必须同步保留 `extras` / `wait` 的全部链路**（避免浅拷贝或遗漏丢字段）：
  1. `src/panel/pages/actions.ts`：`cloneCombos()` 必须**深拷贝** `step.extras`（不能只做 `{ ...step }`）；内置模板 `createComboTemplate()` 直接使用 `extras` 格式；音效下拉使用共享常量 `COMBO_SOUND_IDS`（同步排除 `'long-squeal'`）。
  2. `src/main/panel-window.ts`：`set-combos` 透传后由主进程 `normalizeCombos()` 完整深度校验。
  3. `src/main/main.ts`：`buildPanelModel()` 深拷贝 `combos`（含 `extras`）；`resolveMacroSteps()` 保留 `extras` 与 `wait`；内置 `feed` 宏与组合 `feed: 'random'` 统一在执行前用同一不紧邻重复随机器解析具体食物。

### 5.3 运行时执行：`src/renderer/actions.ts`

`CompositeAction` 保持约 90 行，依然是全局唯一 `activeSequence`（与 `isRhythmIdle()`、`cancelActionSequence()` 天然兼容）：

- 新增极简 `WaitAction(durationMs)`，直接复用 `waitAbortable(durationMs, ctx.signal)`。
- 每步先启动 `step.extras`（全部非阻塞并行），再 `await action.execute(ctx)`：
  - `fx`：`hearts` 计入 `comboHeartEls` 随取消清理；`burst` 调 `api.chargeBurst`（fire-and-forget）。
  - `expression`：调 `expressionController.show(id, { source: 'combo', durationMs })`。
  - `bubble`：**统一显式指令语义**，新增 `BubbleVoiceController.showComboBubble(opts)`：
    - `mode: 'text'` 与 `mode: 'mount'` **均受 `bubbleEnabled` 总开关与 4 档 `BubbleOwner` 优先级约束**（使用 owner `'interaction'`，绝不打断 `milestone` / `lyric` / `preview`）；
    - **均绕过**随机概率 `bubbleChance`、挂载点 `cooldownMs` 与 `BUBBLE_REPLACE_COOLDOWN_MS`，确保用户显式编排的组合气泡可预期地显示；
    - `mode: 'mount'` 从 `pickBubbleLine(mount, ...)` 抽台词，仍尊重用户的自定义台词与禁用词典（若该挂载点所有台词均被禁用且无自定义则静默跳过）。
  - `sound`：调 `bubbleVoice.playClipOnly` / `playAuxSound`（尊重 `voiceEnabled` / `sfxEnabled` / 静音 / 音量 / 里程碑保护）。
- 取消 / 异常时：`cancelActionSequence()` 调用 `clearComboEffects()` + `expressionController.clearSource('combo')`（精确清理，不误伤 `hoverDrool`）。正常跑完不强清 `combo` 表情，让其自然到期。
- **临时饰品扩展预留**：首版不接；若后续需要 `kind: 'look'`，只在 `AccessoryController` 加 `setTemporary(ids)` 传入 `resolveActiveAccessories(..., temporary)`，取消时清空，无需引用计数。

---

## 6. 设置界面与主进程协议

### 6.1 状态与命令

- **持久化状态**（`state.ts` / `main.ts` / `PanelModel` / `PetCommand.config`）：新增 `expressionEnabled: boolean`（默认 `true`）。
- **`PanelCommand`**（`panel-window.ts` + `main.ts` 白名单校验）：
  - `{ type: 'set-expression-enabled'; enabled: boolean }`
  - `{ type: 'preview-expression'; expression: ExpressionId }`（120 ms 防抖转发）
- **`PetCommand`**：
  - `config` 增 `expressionEnabled: boolean`
  - 新增 `{ type: 'preview-expression'; expression: ExpressionId }`

### 6.2 互动玩法第 7 tab：「表情反应」

位置：`src/panel/panel.html` `#pageInteract` 左侧新增第 7 项 `data-interact-pane="expression"`；逻辑独立拆为 `src/panel/pages/interact-expression.ts`（不继续膨胀 `interact.ts`）：

1. **顶部开关卡**：`表情反应` switch（`aria-checked`）+ 简短提示「互动时自动换表情；关闭后仍可试看，睡觉/红心/蓄力时自动让位」。
2. **10 表情试看网格**（两列 `<button>`，支持键盘 Tab / Enter / Space）：
   - 显示表情名 + 触发时机短句（直接读 `shared/expressions.ts` 单源元数据）。
   - 点击发 `preview-expression`；小猪睡觉时在页内状态行提示「小猪正在睡觉，叫醒后可试看表情」，不静默无响应；非睡觉时即时展示并短暂高亮卡片，连点不堆积计时器。
3. 600×720 浅/深主题外层零滚动。

### 6.3 动作 → 组合编排编辑器升级（`src/panel/pages/actions.ts`）

- 每步卡片保留紧凑布局：主步骤 + 附加效果区（粒子 `无/红心/爆猪`、表情 `无/10 表情`、按需添加气泡台词或挂载点、音效下拉过滤掉 `long-squeal`），遵循 `COMBO_STEP_EXTRA_LIMITS` 与总上限 `5`。
- 添加步骤「互动玩法」分组新增「停顿 1 秒」（`type: 'wait'`，行内步进器 `0.5–5s`，步进 `0.5s`，与 `COMBO_WAIT_MS_*` 同源）。
- 600×720 下外层零滚动（步骤列表内部滚动），旧组合无感兼容展示。

---

## 7. 模块落点

```text
src/shared/
  expressions.ts                // ExpressionId / EXPRESSION_META / resolveExpression()
  bubble.ts                     // 导出 COMBO_SOUND_IDS / isComboSoundId()（排除 long-squeal）
  types.ts                      // ComboStepExtra / COMBO_STEP_EXTRA_* / COMBO_WAIT_MS_* / Command 字段
src/renderer/
  index.html & style.css        // .expr-on-* 克隆选择器、.expr-cry-mouth、眼部优先级兜底
  expressions.ts                // ExpressionController（纯派生 + 单定时槽 + 克隆同步 + 眨眼协调）
  pet-events.ts                 // ~25 行强类型同步 EventBus
  reactions.ts                  // 声明式表情反应表 + 连戳 3–5 保护窗口
  actions.ts                    // CompositeAction(extras + cleanup) + WaitAction
  bubble-voice.ts               // 新增 showComboBubble()（统一显式组合气泡语义）
  drag-feed.ts                  // onDrop 失败分支补 onReject 回调
  idle-random.ts                // 复用调度周期透出轻量 onIdleTick 回调
  renderer.ts                   // 接入控制器与边沿事件、收敛 wake、preview-expression 清瞬态
src/panel/
  panel.html & panel.css        // 互动第 7 tab「表情反应」+ 组合 extras/wait 控件
  pages/interact-expression.ts  // 表情反应页控制器（独立模块）
  pages/interact.ts             // 注册第 7 pane
  pages/actions.ts              // 深拷贝 extras、模板迁移、extras/wait 编辑 UI
src/main/
  state.ts                      // expressionEnabled、extras/wait 归一化与旧 effect 迁移
  panel-window.ts & main.ts     // 新命令校验转发、深拷贝 combos、统一随机食物解析
```

---

## 8. 分阶段实施与验证

### Phase 1：素材复核修正 + `ExpressionController` + 设置页试看（不动组合）
- 修正 `index.html` / `style.css` 三处技术坑并按 T-0110 视觉清单复核 7 表情；
- 落地 `shared/expressions.ts`、`renderer/expressions.ts`、`expressionEnabled`、`preview-expression`、互动页第 7 tab「表情反应」。
- **验收**：
  - `resolveExpression` 优先级与 blocker 全组合单测；
  - CDP 截图矩阵：7 表情 × `{空闲, 墨镜, 金太阳 sun-gold, 镜像, 边栏 peek, 60%/100%/120% 缩放, 红心眼压制, 睡觉压制, 栅格动作压制, reduced-motion}` + `💢/❓` 字形与边距核验；
  - 睡眠态点试看给出可见提示、非睡眠态点试看打断瞬态动作即时可见、连点 10 次不堆积、600×720 浅/深零外层滚动、控制台 0 错。

### Phase 2：事件总线 + 第一批表情联动
- 落地 `pet-events.ts`、`reactions.ts`、`drag-feed.ts` `onReject`、`idle-random.ts` `onIdleTick`、收敛 `wake` 顺序（先清 `sleeping` blocker 再 emit `wake`）。
- **验收**：
  - 假时钟单测：连戳第 1/2/3/4/5 次、跨 2s 重置、第 4 下不触发双击、`cry` 后 2.5s 冷却、各事件冷却；
  - CDP 实窗：连戳 5 下依次见生气→保持不被第 4 下覆盖→流泪；拖入非法文本/坏图只闪一次委屈；拖入 hover 流口水经 `dragleave`/Esc/blur/drop 均清除；`sleep → wake` 见惊讶；关总开关立即清除自动表情；控制台 0 错。

> **后续增补（2026-12-28）**：按主人参考图追加第 8 个表情 `whiskers`「猪咪」——两侧各三根圆头粗猫胡须（不改耳朵 / 鼻子 / 正常眼睛与眨眼），纳入设置页试看卡、组合表情下拉与空闲偶发反应（与 `curious` 二选一）。随后追加第 9 个表情 `pixel`「像素」——不用 SVG 滤镜，改用手工精修的 32×32（4 单位格）`crispEdges` 像素风猪本体 `<path>`，仅替换 `.pig-body` 以保持饰品顶层清晰；空闲反应扩为 `curious`/`whiskers`/`pixel` 三选一。第 10 个表情 `gopher`「Gopher」——无描边纯平面大白眼（绘于鼻前层）+ 错位瞳孔 + 双仓鼠门牙 + 无边框 `if err != nil` 气泡（禁连字、支持镜像、替代眼睛并暂停空闲眨眼），空闲反应扩为四选一。设置页试看卡与组合表情下拉同步为 10 项。

### Phase 3：组合动作增量增强（`extras` + `wait`）
- 落地 `ComboStepExtra` / `wait` 校验与迁移、`CompositeAction` + `WaitAction`、`showComboBubble`、`actions.ts` 编辑器 UI 与深拷贝。
- **验收**：
  - 纯逻辑单测：旧 `effect` 幂等迁入 `extras`、同类上限（`fx≤2, expr/bubble/sound≤1, total≤5`）、非法 extra / `long-squeal` 剔除、`wait` 500–5000 ms 钳制；
  - CDP 实窗：试播「动作 + 表情 + 粒子 + 挂载点/自定义气泡 + 音效」与「停顿步」；正常结束表情自然到期、中途点击/拖拽打断立即清除组合表情且不误伤 `hoverDrool`；组合内 `mount` 气泡不受随机概率影响但不打断歌词/里程碑；动作页满 12 步外层零滚动；控制台 0 错。
