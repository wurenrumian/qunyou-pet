---
tags: [architecture, effects]
---

# 通用效果系统设计计划（EffectPlan / Channels / Triggers）

目标：把「动作组合」「表情联动」以及未来的气泡/音效/临时饰品联动统一到一套**阶段 + 通道**的通用模型里，同时把持续派生状态和输入状态机留在各自系统，避免调度器变成无所不包的巨型引擎。

## 1. 现状与约束

- 组合：`ComboAction.steps[]` 最多 12 步，严格串行；`CompositeAction.execute()` 逐项 `await`。每个步骤可选 `effect: 'hearts' | 'burst'`，随该步骤并发触发但不阻塞。
- 渲染层单例状态：`transient`、`dancing`、`charging`、`feeding`、`feeding` 的 `feedDone`、`sequenceAbort`、`edgeDocked`、`walking` 等。**两个身体动作不能真正同时执行**。
- 天然可并行的输出：粒子、表情、气泡、音效、锁屏开关、临时饰品。
- 现有优先级/所有权：
  - 气泡：`preview > milestone（升级/睡觉/太阳/起床） > lyric / easterEgg > interaction`；`BubbleVoiceController.dismissBubble(owner)`。
  - 饰品：`resolveActiveAccessories(manual, musicPlaying, trackId, sunActive)` 纯函数；`AccessoryController` 把类同步到 `#pet`、`#pig` 和 peek/expand 克隆。
  - 表情素材（已就绪，仅视觉）：`.expression-happy/angry/surprised/cry/tearful/drool/curious`；类互斥；`happy/surprised/cry` 替换基础眼睛并隐藏 `.eyelids`/`.eye-hearts`；墨镜层在表情之上；emoji 符号（`💢`、`❓`）是 `#sway` 内 HTML 层，边栏 peek 克隆 SVG 时不会自动带上。
  - 墨镜遮挡：`happy/surprised` 眼睛被镜片遮住；`cry` 泪柱/嘴、`tearful` 泪珠、`drool`、`angry` 眉毛与 `💢`、`curious ❓` 在墨镜旁仍可辨认。
- 面板设置：互动玩法左侧 6 个 tab，可扩到第 7 个；设置内容区约 440×500 CSS px；600×720 窗口零外层滚动。
- 安全边界：`contextIsolation/sandbox`，所有面板命令在主进程做运行时校验；渲染层不直接接收未校验的计划。

## 2. 核心原则

1. **组合 = 用户显式编排的 `EffectPlan`；联动 = 事件触发的内置 `EffectPlan`。** 两者走同一套 Scheduler 和 Channel。
2. **按时间形态分三类：**
   - 有开始/持续/并行/取消 → `EffectPlan`（body/fx/expression/bubble/sound/look/desktop）。
   - 持续由状态推导 → 纯 reducer/derive（手动饰品、耳机模式、睡眠、停靠、镜像、大小）。
   - 持有连续输入/时钟/业务数据 → 独立 controller/service，只发事件或接通道命令（拖拽、长按、跟随键鼠、音乐节拍/歌词、喂食、随机待机、XP、天空/主题/窗口几何）。
3. **每个底层系统只有一个 owner。** 调度器负责编排和取消；Channel Adapter 只调用 owner，不复制其内部状态。
4. **早期不做图灵完备。** 不做嵌套并行、条件分支、循环、任意延迟表达式；先做阶段序列 + 并行通道 + 内置事件条件。

## 3. 数据模型

```ts
export const EFFECT_PLAN_VERSION = 2 as const;

export type EffectSpec =
  | { kind: 'body'; action: PetAction; rounds?: number; wait?: boolean }
  | { kind: 'fx'; effect: ComboEffect }
  | { kind: 'expression'; id: ExpressionId; durationMs?: number; tag?: string }
  | { kind: 'bubble'; mode: 'random' | 'mount' | 'text'; mount?: BubbleMountId; text?: string }
  | { kind: 'sound'; sound: SoundId }
  | { kind: 'look'; add?: AccessoryId[]; remove?: AccessoryId[]; durationMs?: number; tag?: string }
  | { kind: 'desktop'; action: 'lockScreenToggle' }
  | { kind: 'stop'; tag: string };

export interface EffectPhase {
  id: string;
  effects: EffectSpec[];
  /** 默认 body；没有 body 时归一化到 all；none 表示不等待直接进入下一阶段。 */
  wait?: 'body' | 'all' | 'none';
  /** 阶段开始前/开始时的延迟；与等待语义分开定义。 */
  delayMs?: number;
  /** 可选阶段上限；超时视为该阶段被取消并继续/终止（默认终止）。 */
  timeoutMs?: number;
}

export interface EffectPlan {
  version: 2;
  phases: EffectPhase[];
}

export interface TriggerRule {
  id: string;
  on: TriggerEventType;
  /** 内置条件，由代码维护，不暴露给 UI 编辑。 */
  when?: TriggerCondition;
  plan: EffectPlan;
  cooldownMs?: number;
  /** 同一 key 的重复触发是否合并/丢弃/替换。 */
  policy?: 'replace' | 'ignore' | 'restart';
}
```

### 3.1 类型与不变量

- `EffectSpec` 为判别联合；未知 `kind` 在校验层丢弃并记录警告，不阻塞整个模型读取。
- `EffectPlan` 最多 `EFFECT_PHASES_MAX = 12`（继承旧 `COMBO_STEPS_MAX`），每阶段最多 `EFFECTS_PER_PHASE_MAX = 8`，总效果数上限 48。空阶段（无 effects 且无 delayMs）归一化为丢弃。
- `delayMs`：0–60,000 整数，默认 0；语义为阶段内**首个效果启动前的等待**，`wait:'none'` + delay 可用于纯间隔阶段。
- `timeoutMs`：500–60,000，可选；仅在等待阶段使用。
- 一个阶段最多 1 个 `body`（`action`/`charge`/`feed`），且最多 1 个 `desktop`（原 `lockScreen`）；同阶段多个 body/desktop 为校验错误（或高级模式才允许，见 §8）。
- `durationMs`：表情/临时饰品默认短暂显示（表情 900–4,800ms；持久效果用 `durationMs: -1` 或 `until` tag，见 §5.1/§5.5）。`-1` 仅允许 `wait:'none'` 或 `wait:'body'` 阶段中，禁止放在 `wait:'all'` 阶段。
- `tag`：同一计划/跨计划取消持续效果的键；建议 `plan:<runId>:<slot>` 自动命名，手写 tag 只允许 `[a-z0-9-]` 长度 ≤ 32。
- 所有推进时间使用单调时钟（`performance.now()` / 可注入测试时钟），不依赖系统时间跳变。

### 3.2 旧数据迁移

`normalizeCombo(combo)`（主进程与共享层共用）：

1. `version === 2` 且 `phases` 有效 → 校验并保留。
2. 旧 `steps[]` → 每个 step 生成一个 phase：
   - `action/charge/feed` → `effects: [{ kind:'body', ... }]`（`rounds` 保留）；
   - `lockScreen` → `desktop` effect；
   - `step.effect` → 同 phase 追加 `fx`；
   - `wait` 默认 `'body'`。
3. 旧宏 `charge/feed/lockScreen` 的 `resolveMacroSteps` 返回 `EffectPlan`，保持 `macroId` 协议。
4. 迁移是**幂等纯函数**；不自动回写旧版本应用能读的格式。读取异常组合时降级为空组合并带日志，不能让设置页崩溃。
5. `id` 去重：无效/重复 id 重新生成稳定随机 id；不依赖索引作为持久 identity。

## 4. 运行时架构

```text
Renderer events ──► EventBus ──► TriggerRuleRegistry ──► EffectPlan
                                                          │
Panel combo preview ──────────────────────────────────────┤
                                                          ▼
                                                   EffectScheduler
                                                  /   |   |   \
                                            body   fx  expr  bubble/sound/look/desktop
                                              │     │    │        │
                                         ChannelAdapter（各自 owner）
```

### 4.1 ChannelAdapter 接口

```ts
export interface EffectContext {
  readonly runId: string;
  readonly signal: AbortSignal;
  readonly now: () => number;
  readonly source: 'combo' | 'trigger' | 'preview';
}

export interface EffectHandle {
  /** 完成/失败/被取消；普通一次性效果完成，持久效果由 cancel 结束。 */
  readonly done: Promise<void>;
  cancel(reason: 'abort' | 'replace' | 'stop' | 'timeout'): void;
}

export interface ChannelAdapter<TSpec extends EffectSpec = EffectSpec> {
  readonly channel: EffectSpec['kind'];
  validate(spec: TSpec): ValidationIssue[];
  /** 不可阻塞地启动；失败要 resolve/reject done，不允许抛出同步未捕获异常。 */
  start(spec: TSpec, ctx: EffectContext): EffectHandle;
  /** 计划整体取消/新计划抢占时的兜底清理；必须幂等。 */
  abortRun(runId: string): void;
}
```

### 4.2 Scheduler 语义

- `run(plan, { source, policy })` 返回 `{ runId, done }`；同一时刻可以有多个并发 run，每个 run 独立 `AbortController`。
- 阶段执行：
  1. 阶段开始前应用 `delayMs`（可被 abort 取消）。
  2. 并行 `start` 所有 effects；收集 `EffectHandle`。
  3. 根据 `wait`：
     - `body`：等待该阶段 body 完成；其余 handle 留在 run 的 scope 内继续收尾，run 结束时统一 cancel（除非它们自带 tag/由 `stop` 管理）。
     - `all`：等待全部 effects 完成；任一 reject → 取消本阶段其余 effects，向上报错并可继续下一阶段或终止（默认终止当前 run）。
     - `none`：启动后立即进入下一阶段，handle 仍在当前 run scope 中。
  4. 阶段超时 → 取消本阶段 handles，按超时策略终止 run（默认终止）。
- **抢占/排队策略**（由 `EffectPlan` 或 TriggerRule 指定）：
  - 点击/拖拽/长按等输入触发的 combo：沿用现有“用户输入取消旧序列”的直觉，`cancelActionSequence()` 取消当前 run。
  - 新的触发规则 plan 若与当前 run 在同一通道上冲突：
    - `body` 冲突 → `replace`（取消旧 run 的 body，旧 run 其余已有序通道按策略继续或全部取消；默认取消整个旧 run 的 plan-owned 效果，保留独立 hover/tag 效果）；
    - `expression` 冲突 → 按优先级/`replace` 替换，`ignore` 丢弃；
    - `fx` / `sound` 默认 additive（可叠加），可选 `ignore` 防抖。
  - Run scope 与全局 tag scope 分离：`stop tag` 只停止对应 tag 的持续/挂起效果；取消一个 run 不会误停另一个 run 的独立 tag（除非 tag 前缀匹配该 run）。
- 错误处理：未知/不支持的 spec 在校验层丢弃并在开发日志记录；运行时 adapter 返回 rejection 不得产生 unhandledRejection；`done` 必须区分 aborted 与真实错误，由 Scheduler 记录后继续清理。

## 5. 通道清单与行为

| 通道 | 归属 owner | 并发/替换 | 完成语义 | 主要边界 |
| --- | --- | --- | --- | --- |
| `body` | `renderer.ts` 动作/输入状态机 | 全局最多 1 个 | 动作真实完成/取消 | 睡眠、拖拽、长按、喂食、停靠、飞行、转场中不可抢占 |
| `fx` | `triggerComboEffect` / effects window | 可多个叠加；同类粒子限流 | 粒子动画完成为 best-effort，burst overlay fire-and-forget | overlay 懒建/IPC 延迟；abort 时是否撤回已发出的 overlay |
| `expression` | 新 `ExpressionController` | 全局最多 1 个可见 | duration 结束或手动 stop | 墨镜、眨眼、红心眼、镭射、睡觉、栅格动作、peek 克隆、cry 嘴 vs drop-mouth |
| `bubble` | `BubbleVoiceController` | owner 优先级 | 气泡停留计时/被高优先级抢占 | 气泡总开关/概率/场景停用/自定义台词/歌词 owner 不可被 combo 打断 |
| `sound` | voice/sfx 播放器 | voice 单例替换；sfx 可并发 | 播放结束/stop | 静音/总开关/ducking/里程碑保护；无音频设备静默降级 |
| `look` | `AccessoryController` | 增量请求集合，按 tag 计数 | duration 到期或 stop | 不覆盖手动选择；曲目/金太阳自动规则并存；重复请求引用计数 |
| `desktop` | 主进程窗口/IPC | 禁止并行多个，按当前状态归一化 | toggle 后 220ms 稳定等待 | 多显示器/锁屏已有实例；计划取消不强行关闭已打开锁屏 |

### 5.1 表情通道（ExpressionController）

计划新增 `src/renderer/expressions.ts`：

- `setExpression(id, { source, durationMs, tag, priority })` / `clearExpression(tag?)` / `syncMirror()` / `refreshClones()`。
- 类名机制：只允许一个 `.expression-*`；切换时先移除旧类再加新类（CSS 不是互斥的，必须控制器保证）。
- 优先级（高→低）：
  1. 不可覆盖的现有状态：`lp-laser.charging`、发生中的 raster/WebP/GIF 动作（SVG 被隐藏）、`sleeping`（睡梦中不显示表情；但 `wake` 可由事件触发 `surprised`）。
  2. `heart-eyes`（红心动作“眼冒红心”）：在红心期间压过临时表情，结束后若 `duration` 未到则按策略恢复或直接清除（建议：heart-eyes 结束时清除临时表情，避免旧表情延迟闪现）。
  3. 里程碑/显式计划（combo/preview/trigger 高优）→ 普通互动触发 → 空闲随机。
  4. 同优先级：`replace` 最新覆盖（restart duration），`ignore` 保留旧。
- **眨眼协调**：`happy/surprised/cry` 隐藏 `.eye-shape/.eyelids`，控制器设置类后停止/暂停 blink 类切换（或 CSS 优先级已隐藏）；清除后不要残留 `blinking`，恢复 `scheduleBlink()`。
- **金太阳/墨镜**：表情层位于配件层下，墨镜自然遮住 `happy/surprised` 眼睛；`cry` 泪柱+嘴、`angry` 眉毛+`💢`、`tearful` 泪珠、`drool`、`curious ❓` 仍可见。金太阳 `sun-gold` 的 `filter` 作用于 `.pig-svg` 内的 SVG 表情层（颜色会偏金），HTML emoji 符号和 drop-mouth 不参与滤镜；需要视觉验收，必要时对 tears 做单独颜色补偿（不在 v1 假设）。
- **cry 嘴 vs drag-feed `.drop-mouth`**：拖拽喂食进行中由 `.drop-mouth` 掌管嘴型；`expression-cry` 的小嘴在 `.drop-mouth` 可见期间隐藏（CSS `.pet.drop-open .expr-cry-mouth { opacity:0 }` 或 controller 降级），喂食结束后按需恢复。
- **镜像/缩放/停靠**：
  - `.pet.mirrored` 下 SVG 与 emoji 符号镜像定位由现有 CSS 处理；测试覆盖 petScale 132/200/264。
  - **边栏 peek/expand 克隆**：peek 克隆 SVG 时会带上 `.expression-*` 类（同步类似 `AccessoryController.refresh()`）；HTML 的 `💢/❓` 符号不会自动克隆。处理方案：在 peek/expand 克隆 DOM 中增加同样的符号容器并由 `ExpressionController.refreshClones()` 同步，或在边缘停靠时只显示 SVG 表情层并接受符号暂缺（需在实现时选一；设计倾向补克隆容器，保证视觉一致）。
- **移动/缩放/系统偏好**：`prefers-reduced-motion` 下保持在位显示，不新增抖动动画；向量缩放随 SVG viewBox 自然缩放，220px 基准与 1.25 DPR 下清晰。
- **持久流口水**：不是靠 `durationMs` 猜，而是由 `dragHoverStart` 产生 `{ kind:'expression', id:'drool', durationMs:-1, tag:'drag-hover' }`；`dragHoverEnd` 发 `{ kind:'stop', tag:'drag-hover' }`。挂起期间若进入 sleep/charge/离开窗口，由 controller/事件做强制清理，防止 tag 泄漏。
- 设置页「试看」：`preview-expression` 绕过总开关关闭限制（与气泡试说一致），但不绕过 `sleeping/laser` 等视觉冲突；结束后恢复。

### 5.2 气泡通道

- Adapter 不重写 priority 逻辑，只把 `bubble` effect 映射为 `BubbleVoiceController` 的显式展示调用，owner 默认为 `interaction`（combo/trigger），`preview` 来源仍用 `preview`，里程碑仍由现有业务调用 `milestone`。
- `bubble` 总开关关闭：自动触发的规则与 combo 默认**跳过**该 effect；`source:'preview'` 例外。自定义台词/场景停用/概率只对“随机取池”生效，显式 `text` 或 `mount` 按挂载点规则判定是否允许/停用（实现时写死规则并测试）。
- 歌词/easterEgg owner 不可被 combo 的普通气泡抢占；milestone 不可被普通 combo 抢占；预订更高优先级时按现有防抢断规则排队或丢弃。
- 无挂载点的随机气泡：error → 丢弃，不阻塞阶段。
- 气泡停留时长以 `BubbleVoiceController` 既有规则为准，不把 DOM 计时塞进 Scheduler；Scheduler 只关心发起是否成功（`wait:'all'` 下等待气泡显示完成或立即完成？默认气泡 effect 是 fire-and-forget，不阻塞阶段）。

### 5.3 声音通道

- `sound` spec 需显式区分 voice/sfx（如 `{ kind:'sound', group:'voice'|'sfx', id }`，计划中细化类型），以遵守 `voiceEnabled`/`sfxEnabled`/`voiceMuted`/音量/ducking。
- 总关闭时静默跳过并 resolve；播放被新 voice 替换属于正常完成；不要因为被 ducking/暂停而挂起阶段。
- 如果当前音频上下文未解锁/无输出设备：resolve（记录 debug），不 reject 阻塞组合。
- `wait:'all'` 与声音的交互默认不等待长音效完成，避免节奏卡住。

### 5.4 粒子 / fx 通道

- `hearts` 为可取消的本地 WAAPI/DOM 粒子（现有 `comboHeartEls`），计入 run scope。
- `burst` 通过 `api.chargeBurst` 触发全局 overlay，无可靠完成回执；视为 fire-and-forget。取消 plan 时只清理本地 hearts，不能撤回已发到 overlay 的爆猪；文档明确这一限制。
- 同类粒子并发上限（例如最多 3 层 hearts），超出按 policy `ignore`/合并；避免短时间大量规则造成 DOM 泄漏。

### 5.5 临时饰品（look）通道

- 规划若需要 combo 临时戴饰品，再启用此通道；手动佩戴和自动规则保持不变。
- 推荐语义：`add` 增量请求，`AccessoryController` 维护 `Map<tag, Set<AccessoryId>>`；最终 active = `resolveActiveAccessories(manual, musicPlaying, trackId, sunActive)` ∪ `temporary`。
- `remove` 若提供，只抵消临时请求，不具有权限覆盖用户手动集合；避免“组合把用户墨镜摘掉”。
- 重复 `add` 同 tag 引用计数/幂等；duration 到期、run 取消、`stop tag` 清理请求；曲目切换/金太阳结束只撤自动规则，不影响临时请求；临时请求结束后恢复曲目/金太阳自动结果。
- `AccessoryController.refresh()` 必须同步 `#pet`、`#pig`、peek/expand SVG 克隆（现有逻辑已覆盖），临时类同样应用。

### 5.6 desktop 通道

- 现有 `LockScreenAction` 是 toggle 语义（220ms 延迟），并行多个会奇数/偶数互相抵消；计划中限制每阶段 1 个且禁止与其他 body 并行；更理想是提供 `setLockScreen(active)` 幂等命令，旧 toggle 兼容保留。
- 取消/退出计划不关闭已经打开的桌面锁屏覆盖层；锁屏窗口生命周期归 `lockscreen-window.ts`。

### 5.7 body 通道

- 复用现有 `PetAnimAction / ChargeAction / FeedAction / LockScreenAction`；`body` 引擎仍是单例，不能真正并行两个身体动作。
- 同一 phase 只允许 1 个 body；嵌套并行/多个 body 在校验层拒绝。
- 输入抢占：pointerdown/点击、拖拽、长按蓄力、右键菜单、关闭面板、退出、睡眠切换会取消当前 run 的 body；具体谁取消谁需与现有 `cancelActionSequence` 行为对齐并补回归表。
- 序列结束后必须清理：transient timer、animations、dance 状态、charge aura、feed food/ crumbs、sleep wake、显隐类；abort 时不允许遗留 `[class*="action-"]`。
- 阶段 `wait:'body'` 时其他并行 fx/expression 在 body 结束后若仍在跑：默认随 run scope 收尾（若不希望提前结束可设 `wait:'all'`）。
- `rounds` 沿用现有范围校验（1..上限），越界归一化或拒绝。

## 6. 事件与触发规则

### 6.1 事件源与 payload

Renderer 内轻量 `EventBus.emit(event, payload)`；事件只发事实，不直接操作 DOM：

| 事件 | 触发点 | payload | 备注 |
| --- | --- | --- | --- |
| `feedComplete` | `cancelFeed(true)` | `{ food, dragKind }` | 仅真实完成；取消不触发 |
| `feedRejected` | `drag-feed.ts` 失败分支 | `{ reason }` | 只在 `extractFeedPayload` 失败/空/取消反馈时；成功时 notice 不触发 |
| `dragHoverStart` / `dragHoverEnd` | `createDragFeed.setHover()` 边沿 | `{ }` | 必须边沿去重，只发状态变化 |
| `dragStart` / `dragDrop` | renderer pointer / `dragEnd` 回调 | `{ speed, docked }` | 甩飞/回弹可接 |
| `pointerBurst` | `registerClick()` 2s 滑动窗口 | `{ count }` | 3 次→生气，5 次→流泪；窗口重置/冷却统一在规则层 |
| `wake` | `applySleeping(false)` 及所有 `api.wake()` 调用收敛处 | `{ }` | 不能在已在醒着时重复触发 |
| `levelUp` | `nextLevel > lastKnownLevel` | `{ level }` | `levelInitialized` 前不触发 |
| `accessoryChanged` | 手动饰品命令实际变化 | `{ accessories }` | 首次启动同步不算变化（沿用 `lastAccessoryKey`） |
| `trackStarted` | `handleTrackPlaybackStarted` | `{ trackId }` | 沿用 `TRACK_START_EPSILON_MS`，从中途恢复/seek 不触发 |
| `idleTick` / `hoverApproach` | 随机待机/靠近事件 | `{ sinceLastInteraction }` | 低概率 + 冷却；高频率必须节流 |
| `longPressStart/Complete/Cancel` | 长按模式控制器 | `{ mode }` | 只用于触发规则，不把长按本身纳入 Plan |
| `race` 等未来事件 | 可扩展 | 待定 | 只增不改已有 payload |

### 6.2 规则默认表（第一批）

| 规则 id | 条件 | Plan | 冷却/策略 |
| --- | --- | --- | --- |
| `expr-feed-happy` | `feedComplete` | phase: `expression:happy 1400ms`（+ 可选 fx:hearts） | 600ms ignore |
| `expr-levelup-happy` | `levelUp` | phase: `expression:happy 1600ms` | 与 feed 冲突时 replace |
| `expr-click-angry` | `pointerBurst count>=3` | phrase: `expression:angry 1200ms` | replace |
| `expr-click-cry` | `pointerBurst count>=5` | phase: `expression:cry 1800ms`（同 phase 不含 angry） | replace，仅由 5 次规则触发，不再额外触发 angry |
| `expr-wake-surprised` | `wake` | `expression:surprised 850ms` | ignore |
| `expr-drag-surprised` | `dragStart` | `expression:surprised 700ms` | 若正在 wake/surprised 不重复 |
| `expr-reject-tearful` | `feedRejected` | `expression:tearful 1600ms` | replace |
| `expr-hover-drool` | `dragHoverStart/End` | 持久 `drool` tag `drag-hover` + stop | 离开/放下/失焦/Esc 均停止 |
| `expr-idle-curious` | `idleTick`（低概率） | `expression:curious 1400ms` | 15s 全局冷却、忽略 sleep/charging/panel |

### 6.3 规则引擎边界

- `when` 由内置代码条件评估（count/时间间隔/当前状态），不支持用户任意表达式。
- 多规则命中同一事件：按声明顺序启动 plan；同一通道由 Scheduler 的 policy/priority 仲裁；不允许两个 body 同时运行（后触发按 policy 取消/忽略）。
- 冷却计时使用单调时钟，页面隐藏/系统睡眠恢复时不补发；窗口失焦/隐藏时挂起或取消依赖 hover/drag 的持续效果。
- 触发规则只在 `expressionEnabled`（总开关）开启时自动执行；`preview-expression` 例外。总开关关闭时正在显示的自动表情立即清除，持久 tag 也清理。
- 所有高频率事件（click、keyboard、mousemove、idle）必须做窗口聚合/冷却；暂时只有规则层消费，复杂度可控，但不允许每条 keydown 都创建异步 plan 链。

## 7. 设置界面设计

推荐位置：**互动玩法 → 左侧第 7 个 tab「表情反应」**（`data-interact-pane="expression"`）；左侧 6 项目前约 230px，加 1 项仍有余量；600×720 下内容区可滚动，不挤压其它页面。

面板布局：

1. **顶部卡**：`表情反馈` switch（`aria-checked`，持久化 `expressionEnabled`，默认 `true`）+ 说明「互动时自动换表情；关闭后仍可点击下方表情试看」+ 小字「睡觉、长按、红心、金太阳时自动让位」。
2. **表情一览**：7 个卡片/芯片两列网格，每项含：
   - 表情名 + 触发时机摘要（从 `TRIGGER_RULES` 元数据生成，不重复硬编码）；
   - 点击 → `preview-expression`（约 1.2s），预览时卡片加 pressed 状态；禁用总开关时仍可试看。
   - 卡片上可选 emoji/小图标：开心 `^ ^` 文案、生气 `💢`、惊讶 `!`? 注意不新增素材外的符号；建议用文字+简单图标，视觉保持轻。
3. **联动说明**（可选折叠行）：列出「投喂、拖拽食物、连戳、起床、升级、空闲」对应的内置规则；只读，未来自定义触发时再做成可编辑规则列表。
4. **无 7 个独立开关**（先保持简单）；如果要逐项开关，后续在模型里加 `expressionDisabledIds`，但会扩展设置和默认行为，不在首版范围。

状态与命令：

- `state.expressionEnabled: boolean`（默认 `true`，持久化、`normalizeExpressionEnabled`、模型字段、状态对比写盘）。
- `PanelCommand`：
  - `{ type: 'set-expression-enabled', enabled: boolean }`（主进程校验，persist，广播模型）
  - `{ type: 'preview-expression', expression: ExpressionId }`（主进程转发到 pet 窗口；节流/去抖，例如 120ms；校验白名单）
- panel 模块建议 `src/panel/pages/interact.ts` 内新增 pane 或在 `interact-expression.ts` 拆出（参考已于 T-0108 的分页结构）；DOM、事件、样式独立，符合现有 core/invoke/state 约定。
- 无障碍：tab 有 `aria-pressed`、卡片是 `<button>`、预览有 `role=status`/可读标签、键盘 Tab/Enter/Space 可用；`prefers-reduced-motion` 只保留静态表情层。

组合编辑器升级（`src/panel/pages/actions.ts`）：

- 现有「一行一步」改为 **阶段卡**：
  - 第一行仍选主步骤（动作/蓄力/喂食/锁屏）；
  - 下方「＋并行附加」chip 区添加 `红心/爆猪/表情/气泡/音效`（按可用通道显示）；
  - 每个阶段有 `wait` 选择（「主步骤结束后继续」/「全部完成」/「不等待」），delay 可作为进阶小步进器；
  - 保持最大 12 阶段与现有圆环/宏列表兼容；拖拽/上下移、删除、名称编辑沿用；
  - 旧组合读入时自动展示为每步一卡，不弹迁移提示。
- 预览组合走同一 `EffectScheduler`；再次点击预览会 `cancelActionSequence` 取消上一次预览（保持现有直觉）。

## 8. 边界条件与 corner case 清单

### 数据/迁移
- 旧 `steps[]` 空组合、只有 effect 无 action 的旧步骤、未知 action/effect → 归一化后跳过非法项并保留其余；不得让 `state.json` 读写崩溃。
- `combo.steps` 超限（>12）、重复 step id、重复 phase id、未知字段（向前兼容）→ 限制/重生成 id，未知字段丢弃。
- 旧版本读取新 `version:2`：旧应用不识别新结构时不能清空其它状态；迁移只在内存中生成，不提前改写旧字段（或写新字段同时保留旧字段直到稳定，需在实现时明确降级策略）。
- `macros`/圆环 `menuMacros` 引用 `combo:<id>`：组合删除/重命名/迁移后引用清理；空组合不可放进圆环；`comboMacroId` 保持稳定。
- 计划 `delayMs`/`timeoutMs` 非整数、NaN、负数、极大值 → 校验并拒绝该阶段/钳制范围。

### Scheduler/并发
- 阶段 `wait:'all'` 包含 `durationMs:-1` 持久效果 → 校验失败/自动改 `wait:'body'`，禁止死锁。
- 阶段无 body 却 `wait:'body'` → 归一化为 `all`；全空阶段直接跳过。
- 并行两个 body、并行两个 `desktop` → 校验失败；用户从旧 UI 无法构造，但导入 JSON/未来 API 可能构造。
- 新请求 arrival 时旧 plan 仍在运行：按 policy replace/ignore，清理旧 run 的 body、expression、hearts、临时 look；不误杀独立 hover tag。
- 取消时子句柄抛错、重复 cancel、cancel 后仍 resolve → adapter 必须幂等；Scheduler 吞掉取消相关错误并记录。
- 超时、abort、正常结束竞态：统一使用 settled/running 标志，先到先赢；不重复释放资源。
- 组合回合中窗口失焦/隐藏/失横（display scale 变化）/ edge-dock 展开：是否继续动作；拖拽和锁屏需要暂停/取消；边界事件测试。
- 渲染进程退出/reload/主进程 quit：所有 timer/WAAPI/DOM/overlay IPC 必须清理；`pagehide` 调用 `scheduler.dispose()`。

### 视觉/表情
- 同时两个 `expression-*` class（外部调试或控制器 bug）→ 控制器始终先清后加；CSS 不做互斥假设。
- 戴墨镜 + eye expression / 金太阳滤镜：已知遮挡/染色；emoji 符号在 HTML 层，不受 SVG 滤镜影响；测试缩略图。
- 睡眠中触发、睡觉时惩罚/哭泣、wake 立刻触发 surprised、wake+levelUp 同帧 → 优先级/去重。
- 红心眼期间触发开心/惊讶 → 结束后按策略清理，不能残留基础 eyes 隐形或双图层。
- 栅格动作（dance2/dead/fall 等）覆盖 SVG 时触发表情 → 抑制并丢弃（不要排队到动作结束后突然冒出来）。
- `blink` 定时器与 `happy` 的 `eyelids` 隐藏交互：恢复后绝不能永久闭眼；reduced-motion 不抖动。
- `.drop-mouth` 与 `cry` 嘴叠加：拖拽中 normalize/隐藏 cry 嘴，投放完成转 happy 时 drop-mouth 已移除。
- `pet.mirrored`、petScale 132/264、边栏 peek/expand 克隆（emoji 层缺失）→ 逐项截图回归。
- 多个同 tag 持久表情（drool 两次 hoverStart）→ 引用计数/幂等；hoverEnd 后只清一次。
- 总开关关闭时正在显示的表情 → 立刻清除；重新开启后不重放旧的 ttl。
- 设置页点击预览连续点 10 次 → 节流/替换，最终只显示最后一个；不堆积计时器；面板关闭后预览仍能结束。

### 事件/联动
- `dragHoverStart/End` 通过 dragleave(relatedTarget)、Esc、window blur、drop、dragend、document hidden 都能配对结束；重复 start 不叠加；接近窗口边缘的 head 区域随 mirror/scale/docked 正确判定。
- 拖入图片解码失败/过大/不支持/空文本 → 均归 `feedRejected`；成功但带 notice 的投喂不触发拒绝表情。
- 连续点击跨 2s 边界、系统双击/三击、点击后拖动（suppressClick）、点击取消喂食：计数只在真实 click 计数；拖拽取消不进 pointerBurst。
- 长按蓄力到取消、长按模式切换、右键菜单打开、面板打开：抑制未完成表情；取消后不要残留 `💢/❓` 符号。
- Windows 键盘监听不工作/禁用時（Linux/macOS）：键盘触发规则不注册或 no-op；不影响其它规则。
- 音乐中途 seek/恢复/暂停/切歌：仅 `trackStarted` 且位置接近 0 触发 track 规则；切歌时旧自动饰品/旧 plan 清理顺序明确。
- levelUp 首次初始化/读档恢复：`levelInitialized` 之前不触发；跨级一次升级只触发一次。
- 饰品从命令同步初值：不触发 `accessoryChanged`；批量切换饰品只发一次。
- 高频规则消息风暴（100 次点击/秒）：事件聚合 + 冷却 + 单 channel 丢弃，CPU 不飙升；不产生无界 Promise 链。
- 热重载/贴边停靠/隐藏再显示后 hover 状态错误：重新对齐 `dragFeed.clearHover()` 与 scheduler cleanup。

### 气泡/声音/饰品/桌面
- 气泡概率/总开关/局部停用与显式 combo/触发同时存在：明确显式 bubble 是否绕过概率；默认自动 trigger 受总开关约束，preview/显式 combo 独立。歌词/milestone 不被普通 combo 抢占。
- 声音 `voiceEnabled` 关但 `sfxEnabled` 开：voice effect 跳过不报错；静音时仍消耗时长但不发声；新 voice 打断旧 voice 视为正常完成；ducking 与里程碑保护不能被 combo 破坏。
- 临时饰品与手动同款叠戴：去重；`look` 结束后手动/曲目/金太阳仍保留；`remove` 不得覆盖手动；同 tag 重入引用计数。
- 锁屏打开时再次 combo 触发 lockScreen：明确 set 语义而非无脑 toggle；显示器增删/应用退出时锁屏窗口由 store 统一回收。
- Overlay 窗口尚未创建时 burst effect：异步 IPC 失败不能让 Scheduler 崩；记录一次 debug 即可。

## 9. 模块落点（建议）

```text
src/shared/
  effect-plan.ts        // EffectSpec/EffectPhase/EffectPlan/TriggerRule 类型、归一化、校验、旧 combos 迁移
  effect-presets.ts     // 内置触发规则与图标/文案元数据（设置页读取）
src/renderer/
  expressions.ts        // ExpressionController（类互斥、优先级、duration、tag、mirror/clone）
  effect-scheduler.ts   // PhaseScheduler、run scope、abort、tag stop、policy
  effect-channels.ts    // 或 effects/channels/{body,fx,expression,bubble,sound,look,desktop}.ts
  effect-events.ts      // 轻量事件 bus + 统一高频率节流
src/panel/pages/
  interact-expression.ts // 互动玩法 → 表情反应面板（若不复用 interact.ts）
  actions.ts            // 组合阶段卡编辑器、并行 chips
src/main/
  main.ts/panel-window.ts // PanelCommand 校验、state expressionEnabled、preview-expression 转发
```

遵守现有边界：`shared/` 不依赖 Electron/DOM；`main/` 不 import renderer/panel；DOM 操作只在 renderer/panel；PanelCommand 在主进程做深度运行时校验。

## 10. 分阶段实施与验收

### Phase 1：数据与调度内核（不改用户可见行为）
- 新增 `effect-plan.ts` 类型/归一化/迁移与单测（旧 steps → phases、边界值、非法字段）。
- 引入 `EffectScheduler` + `body/fx/desktop` 三个现有通道；`CompositeAction` 迁移/替换，旧组合行为逐项对比。
- 验收：旧 combos/macros 全量预览与执行一致；取消/抢占/abort 无泄漏；`npm run build`。

### Phase 2：表情素材接线 + ExpressionController
- 基于已交付视觉素材（`.expression-*`），实现互斥类切换、优先级、duration、镜像/克隆同步、眨眼/`drop-mouth` 协调。
- 验收：CDP 手动 class 切换 + 7 表情叠加状态矩阵（sleep/heart-eyes/laser/sun/shades/mirror/docked/drop-open/scale）；默认基线像素不变；reduced-motion。

### Phase 3：TriggerRule + 第一批默认联动
- 事件总线、内置规则、`expressionEnabled` 状态/命令、必要时 `preview-expression`。
- 接入表 §6.2 规则（投喂、拒绝、连戳 3/5、wake、dragStart、dragHover、levelUp、idle）。
- 验收：真实鼠标/拖拽/键盘事件 CDP 模拟 + 冷却/窗口边界/中断清理矩阵；控制台 0 错。

### Phase 4：设置页「表情反应」+ 组合阶段编辑器
- 互动玩法新增 tab（总开关、7 卡片试看、规则摘要）；组合编辑改阶段卡 + 并行 chips；`preview-expression` 节流。
- 验收：600×720 浅/深主题零外层滚动；键盘/读屏属性；旧组合自动展示无破坏；预览连续点击不堆积。

### Phase 5：气泡/声音/look 通道与音乐彩蛋迁移
- `bubble/sound` adapters 尊重既有开关/优先级/ducking；`look` 临时饰品按需接入；audio 关闭时 no-op。
- 将现有硬编码的歌曲 intro/气泡/自动饰品按收益逐步迁移为 `trackStarted` 规则；歌词/节拍仍内部驱动。
- 验收：组合并行「动作+粒子+表情+气泡+声音」；所有冲突矩阵/旧曲目彩蛋回归。

## 11. 测试矩阵（最低要求）

- **纯逻辑单测**：`normalizeCombo` 迁移、effect 校验/上限、wait 归一化、tag 停止与引用计数、rule 条件/冷却、资产路径和 `Timeline` 不涉及。
- **Scheduler 假时钟测试**：阶段 delay/timeout、并行 join、abort、重复 cancel、替换策略、等待 body 时有色并行任务收尾、持久效果 + wait all 拒绝。
- **ExpressionController 状态测试**：互斥 class、优先级、duration、tag、mirror、clone refresh、blink 恢复、drop-open 冲突。
- **CDP 集成**：真实 pointer click/drag/长按/右键/唤醒/拖入无效文本/拖入图片/切换音乐；面板预览节流；设置持久化；控制台零错误。
- **视觉回归**：基线 idle/blink/heart/sun/shades/scarf/mirror/sleep/laser/drop-open + 7 表情 × {空闲, 墨镜, 镜像, 边栏 peek}；截图对比（允许 GPU AA 1–2/255 差异）。
- **性能**：空待机 CPU/内存不退化；连续点击/高频键盘不产生无界 timer/plan；scheduler 空闲无轮询。

## 12. 未决/待拍板

- **cry 嘴**：当前素材已含小张嘴（与参考 emoji 一致）；若后续决定去掉，只需隐藏 `.expr-cry-mouth`，不影响模型。
- **流泪触发**：默认按「2s 内 5 次连续点击（3 次先进生气）」；也可改为其它事件（例如拖拽被拒绝或长按取消），规则表可替换而无需改模型。
- **好奇触发**：优先空闲低概率；是否把「鼠标靠近」也做低概率彩蛋，待体验后决定（需要 10–15s 冷却）。
- **临时饰品（look）**：是否首版就接入 combo chips，取决于是否希望组合能改配饰；即使不接，`EffectSpec` 与 `AccessoryController` 预留扩展点不变。
- **显式 bubble effect 与气泡总开关/概率**：建议自动触发遵守总开关，显式 combo/preview 绕过概率但遵循场景停用；实现前再确认一次。
- **旧版本降级读取**：是否同时保留旧 `steps` 与写入 `phases` 一段时间；建议先只在新字段上读写，并在发布说明注明需要同版本或更新版本打开新组合。
