# 群友 (qunyou-pet)

基于 Google Noto Emoji 侧身猪（🐖）的跨平台桌面宠物，使用 **Electron + TypeScript**（无前端框架）。支持 **Windows / macOS / Linux**，已发布 `v1.0.0`。

透明无边框置顶窗口，透明区域鼠标穿透，支持全局左右镜像、可配置田园风环形右键菜单、设置面板「群友的猪圈」与系统托盘。

## 主要特性

- **待机与基础互动**：呼吸起伏、随机眨眼、空闲散步（可开关）、左键 Q 弹、双击蹦迪/随机动作、拖拽移动与快甩旋转、左右侧边停靠探头（平滑展开/入场动画）、睡觉/起床、全局左右镜像。
- **17 个可选动作 + 3 个互动宏 + 组合编排**：含 8 个无损透明 WebP 动作（蹦迪2、拱一下、顶飞、复活、倒地、奔跑、畏缩、阵亡）、翻身 GIF 与程序化动作（蹦迪1、旋转、反向旋转、定向抖、点击、蓄力抖、蹦跳、红心）；支持把动作、宏与自定义组合（最多 12×12 步，可附带红心/爆出粒子）编入圆环。
- **7 种长按玩法**：蓄力爆猪（四模式 + 混入 6 种食物 + 边框弹跳/落出）、旋转冲撞（真猪飞行 + 重力/反弹可调）、镭射眼、碎屏冲撞、贴㊗️、猪群洪水、走过去。
- **拖拽投喂与猪猪锁屏**：将选中文字、网页内容或本地图片拖到小猪头部即可投喂；锁屏模式在每块显示器上空降 1–20 只自由走动的小猪。
- **成长值与称号**：互动获得成长值升级，解锁 9 档默认称号；悬停铭牌展示等级与进度，支持 1–12 字符自定义称号。
- **气泡文字与小猪叫声**：按概率弹出内置或自定义台词气泡；内置 8 段本地自合成猪叫（默认关闭）+ 1 段吃完小嗝彩蛋。
- **内置音乐播放器**：9 首本地曲目（支持播放列表、托盘控制、循环模式、快捷随机音符按钮、耳机佩戴模式、音符哼唱特效）；播放《邦友的酒》时待机小猪按 129.95 BPM 实测节拍 Q 弹律动。
- **随系统主题 & 昼夜场景**：设置页顶部田园场景按本地时间/月相自动切换昼夜，浅/深主题实时跟随 `prefers-color-scheme`。

## 安装与运行

### 下载发行版

从 GitHub Releases 下载 `v1.0.0` 产物（推送 `v*` 标签由 `.github/workflows/release.yml` 自动三端构建并附 `SHA256SUMS.txt`）：

| 平台 | 产物 |
| --- | --- |
| Windows x64 | `qunyou-pet-1.0.0-setup.exe`（NSIS 安装包）、`qunyou-pet-1.0.0-portable.exe`（便携版） |
| macOS arm64 / x64 | `qunyou-pet-1.0.0-mac-{arm64,x64}.{dmg,zip}` |
| Linux x64 | `qunyou-pet-1.0.0-linux-x64.{AppImage,deb}` |

> 开机自启请使用安装版：便携版每次运行会解压到临时目录，系统登录项无法稳定记录路径。Linux 暂不支持自动注册开机自启。

### 本地开发

需要 Node.js 20+ 与 npm（CI 使用 Node 22）：

```bash
npm install

npm run dev        # 类型检查 + esbuild 构建并启动 Electron
npm run build      # 仅执行 tsc --noEmit + esbuild 打包到 dist/
npm start          # 启动已构建的 dist/
npm run icons      # 从 assets/pig-side.svg 重新生成托盘与应用图标
```

打包命令：

```bash
npm run dist       # Windows NSIS + portable（产物输出到 release/）
npm run dist:win   # Windows x64
npm run dist:mac   # macOS arm64 + x64 dmg/zip（需在 macOS 运行）
npm run dist:linux # Linux x64 AppImage/deb（需在 Linux 运行）
```

## 交互与操作速览

| 入口 / 状态 | 触发方式 | 说明 |
| --- | --- | --- |
| 待机 / 散步 | 默认 / 空闲 9–16s | 呼吸与眨眼；开启「自己到处走」时在工作区内随机左右走动 |
| 点击 · Q 弹 | 左键单击 | 挤压回弹；若开启「跟随鼠标点击」，全局点击也会让小猪做程序化 `点击` 动作 |
| 蹦迪1 / 随机 | 双击 | 双击触发蹦迪1（再双击可停）或从 lively 动作池随机触发 |
| 拖拽 / 停靠探头 | 按住拖动 | 甩手（>1500 px/s）触发纯旋转；拖至屏幕左右边缘（≤24px）松手变为侧边探头 |
| 长按玩法 | 按住 ≥260ms | 按设置执行 7 种长按模式之一（默认蓄力爆猪，1450ms 满蓄） |
| 拖拽投喂 | 拖文字/图片至猪头 | 张嘴高亮并提示「松手喂给小猪」，松手后按内容哈希选食物完成进食 |
| 快捷音乐 | 悬停顶部音符按钮 | 单击随机切歌播放、再点暂停；播放《邦友的酒》时小猪随拍弹跳 |
| 悬停称号铭牌 | 悬停猪身（待机） | 猪身下方显示 `Lv.X · 称号` 与本级进度 |
| 环形右键菜单 | 右键小猪 | 380×380 独立透明圆环；默认 7 项：**睡觉、蹦迪1、拱一下、翻身、旋转、奔跑、设置**；再右击小猪或按 `Esc`/失焦收起 |
| 设置面板 | 圆环「设置」 | 600×720「群友的猪圈」，底部 6 格圆形图标导航（详见下方） |
| 系统托盘 | 托盘图标 | 显示 / 开机自启 / 猪猪锁屏 / 音乐子菜单 / 退出（关窗与 `Alt+F4` 仅隐藏到托盘） |

### 设置面板（6 页）

1. **动作**：合并动作库、圆环选择（1–10 项上限，含 17 个小猪动作 + 3 个内置宏 + 自定义组合）与「调整轮数」（16 个计时动作 1–6 轮 + 一键重置）。
2. **组合**：同页列表与编辑器，支持新建、改名、一键模板（干饭庆祝 / 旋转蹦迪）、添加/重排/删除步骤、附带红心或爆出粒子、放进圆环与试播。
3. **起居**：小猪大小（60–120%）、停靠探头大小（60–120%）、自己到处走、跟随鼠标点击、左右镜像、开机自启、版本与「退出」按钮。
4. **互动**（6 个子页）：长按玩法、猪猪锁屏（运行时开关 + 1–20 只数量）、红心反馈（眼冒红心 / 周身飘心 / 随机 + 4–24 颗）、投喂零食（6 种食物 / 随机）、随机待机（13 项动作池 + 2–600s 间隔）、我的称号（进度 / 自定义称号 / 9 档称号表）。
5. **气泡与叫声**：气泡文字（开关、10–100% 概率、自定义 1–24 字×12 条、预览）与小猪叫声（默认关闭、音量/静音、8 段逐个试听）。
6. **音乐**：9 首本地曲目列表（内部滚动）、播放/暂停/上下首、进度拖动、循环模式（列表/单曲/随机）、音量/静音、音符哼唱开关、耳机佩戴模式（播放时/常戴/关闭）与快捷随机池范围勾选。

详细动作参数、XP 公式、音乐节拍、拖拽校验与 `state.json` 字段见 [`docs/features.md`](./docs/features.md)。

## 文档导航

- [`docs/features.md`](./docs/features.md) — 完整动作清单、长按 7 模式、拖拽投喂、成长称号、音乐律动、气泡叫声、随机待机与 `state.json` 持久化字段速查。
- [`docs/architecture.md`](./docs/architecture.md) — 窗口与点击穿透模型、面板按需回收、Windows 点击监听、IPC/安全边界、跨平台适配与 `v1.0.0` 性能基线。
- [`docs/development.md`](./docs/development.md) — 开发、打包、CI/Release 流程、图标与动图资产规范、版本里程碑。
- [`ASSETS-LICENSE.md`](./ASSETS-LICENSE.md) — 素材与版权补充声明（第三方素材不授予商业许可）。
- [`assets/music/README.md`](./assets/music/README.md) · [`assets/voice/README.md`](./assets/voice/README.md) · [`assets/pending-stickers/PROCESSED.md`](./assets/pending-stickers/PROCESSED.md) — 音乐、合成叫声与动图处理记录。

## 目录结构

```text
.github/workflows/      ci.yml（三端构建检查）、release.yml（v* 标签自动打包与发布）
assets/                 随应用打包的运行时素材
  pig-side.svg          Noto Emoji U+1F416 侧身猪（基础形象）
  roll-pig.gif          翻身透明动图（原件直拷）
  dance-pig.webp        蹦迪2（彩虹循环）
  ram-pig.webp          拱一下（左猪切片）
  toss-pig.webp         顶飞（补全飞出帧）
  revive-pig.webp       复活（灰猪→粉猪）
  fall-pig.webp         倒地（接阵亡）
  dead-pig.webp         阵亡（持续态）
  wiggle-pig.webp       奔跑（已调亮对齐待机肤色）
  side-pig.webp         畏缩（镜像朝左）
  tray.png              生成的托盘图标
  music/                9 首内置 MP3 与来源说明 README.md
  voice/                9 个自合成猪叫 MP3 与 README.md（8 段常规 + 1 段吃完小嗝彩蛋）
  pending-stickers/     只读候选原件与 PROCESSED.md（打包已排除）
build/                  electron-builder 图标（icon.ico / icon.png）
docs/                   项目专题文档（features / architecture / development）
scripts/                build.mjs（esbuild 打包）、gen-icons.mjs（图标生成）
src/
  shared/               跨进程纯逻辑与类型（types / foods / progression / music / bubble / sky / sonic）
  main/                 主进程（main / pet-window / panel-window / effects-window / lockscreen-window /
                        music / state / autostart / tray / tray-menu / mouse-click-watcher）
  preload/              contextBridge 预加载脚本（preload / panel / effects / lockscreen）
  renderer/             主宠物渲染层（renderer / actions / drag-feed / idle-random /
                        bubble-voice / music-audio / music-notes / rhythm / index.html / style.css）
  panel/                环形菜单与设置面板（panel.html / panel.css / panel.ts / icons.ts）
  overlay/              桌面爆猪与长按特效覆盖层（overlay.html / overlay.css / overlay.ts / longpress.ts）
  lockscreen/           猪猪锁屏空降覆盖层（lockscreen.html / lockscreen.css / lockscreen.ts）
```

## 素材署名与许可

- **源码与文档**：采用 **PolyForm Noncommercial License 1.0.0**（见 [`LICENSE`](./LICENSE)），允许个人学习、业余项目、研究与非商业组织使用，**不允许商业使用**。再分发请保留 `LICENSE` 全文与 Required Notice。
- **Google Noto Emoji**：`assets/pig-side.svg` 与内联侧身猪图形取自 [googlefonts/noto-emoji](https://github.com/googlefonts/noto-emoji) `2D/svg/emoji_u1f416.svg`（Copyright 2013 Google, Inc.），保留 **Apache License 2.0** 授权。
- **第三方表情包与音乐**：`assets/` 下的动图素材（含 `pending-stickers/` 原件）与 `assets/music/` 内置曲目版权归各自原作者/权利人所有，仅限个人非商业演示，**不授予任何商业使用许可**，详见 [`ASSETS-LICENSE.md`](./ASSETS-LICENSE.md)。
- **小猪叫声**：`assets/voice/` 为本项目从零合成的原创音效，随项目按 PolyForm Noncommercial 1.0.0 使用（见 [`assets/voice/README.md`](./assets/voice/README.md)）。
- **参考实现**：[PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT）仅作透明置顶窗与托盘职责划分思路参考，未复制代码与素材。

> 许可变更注记（2026-12-26）：源码由早期 MITNC-1.0 切换为 PolyForm Noncommercial 1.0.0；既有旧版副本的授权无法追溯撤回，新限制仅约束当前及后续发行版本。

## 已知限制

- **跨平台细节**：Linux 暂不支持自动注册开机自启；全局「跟随鼠标点击」监听仅在 Windows 上运行（通过 `csc.exe` 缓存轻量 `winexe`，失败回退 PowerShell），其他平台静默跳过。
- **碎屏震动范围**：碎屏冲撞仅晃动应用内宠物窗与特效 overlay，不会晃动系统桌面或其他窗口。
- **拖拽投喂限制**：不下载远程/外链图片；HTML 图片仅解析 `<img src="data:image/...;base64">`（不解析 `srcset`/CSS 背景图）；GIF 缩略图取首帧；单文件上限 4 MiB / 2048 px。
- **动图与动作取舍**：「顶飞」（`toss`）双猪同框整体约 0.60× 体型且绳顶刻意贴窗上缘；「拱一下」（`ram`）为单猪切片 1.35× 体型、前脚中心略右移；「蹦迪2」瞬时播 2.6s；「倒地」0.70s 后自动衔接持续态「阵亡」；已移除的动作（`angry`、`turn`、`hang`、`duo`）不再打包进 `assets/`，旧 `state.json` 中 `angry`/`turn` 槽位自动迁移为 `ram`。
- **DPI 微差**：Windows 125% 缩放下窗口宽度可能因分数 DPI 取整在 220/221 DIP 间差 1 px，不影响命中与使用。
- **运行时态**：睡觉状态、猪猪锁屏开关与音乐播放进度不跨重启保存；无 AI 对话、无多开、无 DSH 依赖。
