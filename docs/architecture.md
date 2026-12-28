# 架构与性能说明

本文档描述「群友 (qunyou-pet)」的多进程/多窗口结构、安全边界、性能与占用优化策略，以及跨平台适配点。

## 1. 进程与窗口拓扑

应用由 Electron 主进程统一编排，按职责拆分为四类渲染窗口，全部启用 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`：

| 窗口 / 控制器 | 文件 | 尺寸与行为 |
| --- | --- | --- |
| 主宠物窗 | `src/main/pet-window.ts` + `src/renderer/` | 220×220 DIP 基准正方形（按 `petScale` 缩放为 132–264 px），无边框透明置顶、`skipTaskbar`、`showInactive()` |
| 环形菜单 & 设置面板 | `src/main/panel-window.ts` + `src/panel/` | 380×380 菜单窗与 600×720 设置窗各自固定尺寸；同一 `panel.html` 按窗口身份拉取对应 `PanelModel` |
| 特效覆盖层 | `src/main/effects-window.ts` + `src/overlay/` | 按显示器懒建并复用的全屏透明点击穿透层，负责长按瞄准、蓄力爆猪、镭射/裂纹/贴㊗️/猪群；空闲 4.1 s 回收 |
| 猪猪锁屏覆盖层 | `src/main/lockscreen-window.ts` + `src/lockscreen/` | 每显示器一个透明置顶点击穿透全屏窗，随屏幕增删同步，关闭或退出立即销毁 |

## 2. 点击穿透与停靠几何

- **椭圆命中区**：只有猪身椭圆（基准中心 `(110, 108)`、半径 `86×72` CSS px，随 `petScale` 缩放）与可见时的顶部音符按钮接收鼠标；其余透明区域放行给下层窗口。
- **自适应光标轮询**：主进程按真实光标位置复核穿透状态，不依赖平台 `forward` 转发是否可靠，并缓存窗口 bounds 与空闲降频以减少主进程 CPU 占用。
- **拖放穿透协调**：外部拖入猪头时经 `IPC.dropHover` 临时解除穿透，离开/松手/Esc/失焦即恢复。
- **全尺寸透明停靠窗**：侧边停靠时保持 `windowSize()` 恒定，仅将 `.edge-peek` 与命中区锚定到边缘裁切盒，避免切换 `setBounds` 时 DWM 先绘旧缓冲造成闪烁。

## 3. 面板双窗切换与按需回收

- **按需创建 + 60s 闲置回收**：启动时不常驻面板进程；首次右击创建 380×380 菜单窗，关闭后置入 `menuParked` 隐藏停泊态并经 `capturePage()` 冲刷帧以防下次闪现旧圆环，同时开启后台节流；闲置 60 s（`MENU_IDLE_DESTROY_MS`）自动销毁，使默认待机仅保留 **1 个渲染进程**。
- **设置页懒加载切换**：菜单展开后后台创建隐藏的 600×720 设置窗，待渲染层发出 `panel:view-ready` 且主进程 `capturePage()` 确认已绘制后原子换显；切换期间挂起菜单窗 invoke，防止连点重复切换。
- **工作区钳位**：`boundsFor('menu')` 按所在显示器工作区做 4 px 安全边距钳位，并透传 `menuPetCenter` 偏移，确保靠边右击圆环不被裁切且再次右击猪身仍可收起。
- **轻量音乐推送**：播放进度通过独立的 `IPC.panelMusic` 通道推送，仅发送给存活的设置窗且不触发其他页面重绘。

## 4. 安全与 IPC 边界

- 所有预加载脚本（`src/preload/{preload,panel,effects,lockscreen}.ts`）仅经 `contextBridge` 暴露受限方法，通道名统一定义在 `src/shared/types.ts` 的 `IPC` 常量中。
- 主进程对全部 IPC 载荷与 `PanelCommand` 做运行时类型、范围与发送者（`sender === pet.window.webContents` / `entries.get(sender.id)`）双重校验；隐藏的停泊面板窗拒绝执行命令。
- 主宠物窗设置 `navigateOnDragDrop: false` 并拦截 `will-navigate` / 新窗口；气泡与称号文本一律经 `textContent` 渲染，杜绝 HTML 注入。
- `autoplay-policy=no-user-gesture-required` 仅用于允许托盘/面板命令直接驱动宠物窗内 `<audio>` 播放。

## 5. 跨平台适配

| 能力 | Windows | macOS | Linux |
| --- | --- | --- | --- |
| 构建与打包 | NSIS `setup.exe` + `portable.exe`（x64） | `dmg` + `zip`（arm64 / x64） | `AppImage` + `deb`（x64） |
| 单实例 / 托盘 | `AppUserModelId` + 32 px 托盘图标 | `app.dock.hide()` + 22 px 菜单栏图标 | 32 px 托盘图标 |
| 开机自启 | `setLoginItemSettings({ path, args })` | `setLoginItemSettings({ openAtLogin })` | 暂不支持（返回 `false`） |
| 跟随鼠标点击监听 | `csc.exe` 异步编译缓存 4 KB `winexe`（失败回退 PowerShell） | 安全 no-op | 安全 no-op |

## 6. `v1.0.0` 性能与占用基线（T-0080）

以下数据为本机 Windows 11 默认待机 10 s 实测对照：

| 指标 | 优化前 | `v1.0.0` 优化后 | 变化 |
| --- | --- | --- | --- |
| 进程数 | 7 | 5 | −2 进程（去 `powershell.exe` + `conhost.exe` 与常驻面板） |
| Working Set | 581.7 MB | 355.2 MB | **−38.9%** |
| Private Bytes | 271.3 MB | 186.4 MB | **−31.3%** |
| 单核 CPU（10 s） | 39.4% | 10.8% | **−72.6%** |
| `dist/` 产物体积 | 858.8 KB | 579.2 KB | −32.6%（esbuild 开启 `minify`） |

关键优化手段：
1. 移除 `shadowBreathe` 中导致主线程回退的 `var()/calc()`，空闲 `breathe`/`peekBob` 改为纯合成器 `steps(14)` + `will-change: transform`。
2. 隐藏到托盘时暂停动画与定时器；overlay 空闲释放 `src`。
3. 面板 `mousemove` 节流并去除高频 `elementFromPoint`。
4. 圆环按需创建 + 60 s 闲置回收 + 隐藏后台节流 + 设置页懒初始化。
5. Windows 点击监听改用 `.NET Framework 4.x csc.exe` 编译缓存的轻量无窗 `winexe`（自调用 `SetProcessWorkingSetSize` 裁剪 JIT 内存）。
6. 主进程自适应光标轮询 + bounds 缓存；`state.ts` 对比序列化快照跳过无变化写盘。

## 7. 昼夜与主题引擎

- `src/shared/sky.ts` 内置离线 NOAA/Meeus 日出日落、晨昏、太阳高度与月相八分相计算（含 50+ 常见 IANA 时区城市坐标表，未知时区回退标准经线 + 30°N），低频定时器跨边界自动刷新。
- 设置面板浅/深两套配色变量实时跟随系统 `prefers-color-scheme`，无刷新热切换。

## 8. 面板模块化与解耦现状（2026-12-28）

- 面板壳 `src/panel/panel.ts`（约 190 行）只做模型分发、视图切换、Tab 与全局 Esc；共享 DOM/调用/模型/天空/主题在 `src/panel/core/`；每页一个控制器在 `src/panel/pages/`，各自导出 `init*/sync*/prepare*`。
- 气泡页按职责拆为 5 个模块：`bubble.ts`（页面控制、概率开关、顶部新增表单、内置/自定义视图切换）、`bubble-lines.ts`（自定义台词列表、行内编辑、场景徽章弹层、挂载点更新）、`bubble-builtin.ts`（内置词典渲染与启停）、`bubble-voice.ts`（叫声/音效开关、音量、试听台）、`bubble-feedback.ts`（统一状态提示）。模块只依赖 core 的 `state`/`invoke`/`dom`，通过页内导出函数组合，不交叉引用页面控制器。
- 依赖边界约定：`shared/` 不依赖 Electron 与 DOM；`main/` 只编排窗口/状态/IPC，不 import `panel/`/`renderer/`；`panel/` 与 `renderer/` 是独立渲染进程，只经 `preload/` 的受限 API 通信；CSS 仍为静态单文件 `panel/panel.css`。

## 9. 后续架构优化候选

按收益/风险排序（均已记入 `tmp/TASKS.md`）：`renderer.ts`（约 4.1k 行，含 HUD、边缘停靠、长按充能、喂食、音乐联动）按内聚状态机继续拆模块；`main.ts`（约 1.7k 行）拆面板模型构造与命令分发；`panel.css`（约 5.5k 行）按页拆文件并在构建时拼接；`overlay/longpress.ts`（约 1.6k 行）按长按/特效模式拆分。

表情系统、轻量事件反应与组合增量扩展设计见 [表情、反应与组合扩展设计方案（v2）](./effect-system-plan.md)（纯派生 `ExpressionController`、`PetEventBus` + `reactions`、`ComboStep.extras` 与分阶段验收）。
