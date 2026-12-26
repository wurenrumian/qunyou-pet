# 群友 (qunyou-pet)

用 Google Noto Emoji 的侧身猪（🐖）做的 Windows 桌面宠物，Electron + TypeScript，无前端框架。

待机呼吸眨眼、单击 Q 弹、双击蹦迪、连点生气、拖拽移动（甩手会转一圈）、偶尔自己走两步或翻个身、困了会睡觉。透明无边框置顶窗，透明区域鼠标穿透，带右键菜单与系统托盘。

## 环境与运行

需要 Node.js 20+ 与 npm（本次实测环境：Windows 11，Node v26.12.1，npm 12.2.3）。

```powershell
npm install

npm run dev     # 构建（tsc 类型检查 + esbuild 打包）后启动 Electron
npm run build   # 仅类型检查 + 构建到 dist/
npm start       # 直接启动已构建的 dist/（先跑过 npm run build）
npm run dist    # 构建并用 electron-builder 打 Windows 安装包/便携版到 release/
npm run icons   # 从 assets/pig-side.svg 重新生成 assets/tray.png、build/icon.png、build/icon.ico
```

`npm run dist` 产物（Windows x64）：

- `release/qunyou-pet-<version>-setup.exe`：NSIS 安装包（可选安装目录、创建"群友"快捷方式）
- `release/qunyou-pet-<version>-portable.exe`：免安装便携版

> 开机自启请使用安装版：便携版每次运行会解压到临时目录，Windows 登录项记不住该路径。开发模式（`npm run dev` / `npm start`）下开关会注册 `electron.exe <项目路径>`，同样可用。

## 交互与动作

| 状态 / 动作 | 触发方式 | 说明 |
| --- | --- | --- |
| 待机 | 默认 | 侧身猪 SVG 呼吸起伏 + 随机眨眼（2.4–6s 一次） |
| 行走 | 空闲 9–16s 后随机 | 沿所在屏幕工作区左右走 24–88px，被点击/拖拽/打开菜单会停下；位置写回 state.json |
| 点击 · Q 弹 | 鼠标左键单击 | 挤压回弹 + 小幅摇摆 |
| 蹦迪 | 双击 / 右键菜单「蹦迪」 | 左右跳 + 摇摆，SVG 色相循环（还原素材里的彩色蹦迪猪），6.5s 后自动停；再双击或菜单可提前停 |
| 生气 | 2.6s 内连点三次（避开双击节奏）/ 右键菜单「生气」 | 播放原版「生气猪·拱人」动画（`assets/angry-pig.webp`：镜像为朝左与待机同向、2× Lanczos 放大 + 轻度锐化后无损重编码），叠加同步的 CSS 冲撞位移与鼻前尘土，共 2 个循环 1.6s |
| 翻身 | 右键菜单「翻身」/ 长时间空闲（32–54s）随机 | 播放透明动图 `assets/roll-pig.gif`（原 `可爱猪翻身.gif`），一整套 3.3s；先解码好新帧再覆盖待机 SVG，不闪空帧 |
| 旋转 | 拖拽后快速甩手（松手速度 > 1500px/s）/ 右键菜单「旋转」 | SVG 原地转 360°，甩手触发会在松手处衔接落地 |
| 拖拽 | 按住猪身拖动 | 窗口跟随光标并夹在最近屏幕工作区内；拖动中猪会左右晃荡、影子变淡；松手 Q 弹落地并保存位置 |
| 睡觉 / 起床 | 右键菜单「睡觉」/「起床」；睡觉时点击或拖拽会先被叫醒 | 猪侧倒、闭眼、呼吸放慢、飘出 Zzz |
| 显示 / 隐藏 | 关闭窗口（包括 Alt+F4）只隐藏到托盘；托盘「显示」或再次启动程序会重新显示 | 单实例：第二次启动不会多开，只把已有的猪叫出来 |
| 退出 | 右键菜单「退出」或托盘菜单「退出」 | 彻底结束进程 |
| 开机自启 | 右键菜单或托盘菜单里的「开机自启」勾选项 | `app.setLoginItemSettings`，勾选状态始终回读 Windows 实际值 |

鼠标穿透规则：只有猪身椭圆（中心 `(110, 108)`、半径 `86×72` CSS px）接收鼠标；窗口其余透明区域全部放行给下面的窗口，拖动中与右键菜单打开时不穿透。主进程每 40ms 按真实光标位置复核一次，不依赖 `forward` 转发是否生效。

纯粹为了覆盖素材动作而加的状态（蹦迪、生气、翻身、旋转）同时挂在右键菜单里，不靠记手势也能逐个触发。

## 目录结构

```
assets/                 随应用打包的素材（见下方署名）
  pig-side.svg          Noto Emoji U+1F416 侧身猪（基础形象，页面内联用于眨眼）
  roll-pig.gif          透明 翻身 动图（来自本地表情包，原件直拷）
  angry-pig.webp        透明 生气/拱人 动图（本地表情包原件镜像 + 2× 还原重编码）
  tray.png              生成的应用/托盘图标
  pending-stickers/     主人从微信收藏表情包挑的 8 个候选猪 GIF（尚未接入，打包含排除；见其 README）
build/                  electron-builder 图标资源（icon.ico / icon.png）
scripts/
  build.mjs             esbuild 打包 main / preload / renderer，并复制静态文件
  gen-icons.mjs         sharp + png-to-ico 生成图标
src/
  shared/types.ts       IPC 通道、命令与 API 类型
  main/
    main.ts             单实例、生命周期、IPC、右键菜单、组装
    pet-window.ts       透明窗、穿透轮询、拖动、行走、睡觉状态
    state.ts            位置持久化与多屏工作区夹取
    autostart.ts        开机自启读写
    tray.ts             系统托盘与菜单
  preload/preload.ts    contextBridge 暴露 window.pet
  renderer/
    index.html          内联猪 SVG（含闭眼睑）+ 动图占位
    style.css           全部状态动画（纯 CSS keyframes）
    renderer.ts         原生 TS 状态机：眨眼、点击/双击/连点、拖拽、动作、空闲行走/翻身
```

技术要点：

- 窗口 `transparent: true`、`frame: false`、`alwaysOnTop: true`、`skipTaskbar: true`、`resizable: false`、`hasShadow: false`，用 `showInactive()` 显示，不抢焦点；`ready-to-show` + `did-finish-load` 400ms 双保险确保透明窗出帧。
- 渲染层 `contextIsolation: true` + `sandbox: true` + `nodeIntegration: false`，无任何框架依赖（没有 React/Vue/Preact）。
- 坐标全部走 Electron DIP（Windows 高 DPI 下由 Electron 换算），多屏拖动按窗口中心所在屏幕的工作区夹取，行走不会走出工作区。
- 位置持久化在 `%APPDATA%\QunyouPet\state.json`（`{ "x": ..., "y": ... }`），拖动结束、行走结束、甩手落地时写入；启动时若保存位置已不在任何屏幕可见范围（拔掉副屏等），回落到主屏右下角。
- 调用顺序：`npm run build` 会先执行 `tsc --noEmit` 再打包，类型不过不会产出 dist。

## 素材署名与许可

### 代码许可

本项目源码采用 **MITNC-1.0（MIT + NO CLAUDE License）**，全文见 [LICENSE](./LICENSE)，来源 [github.com/the-shop/mitnc](https://github.com/the-shop/mitnc)（`versions/MITNC-1.0/LICENSE`，SPDX：`LicenseRef-MITNC-1.0`）。再分发时请保留 LICENSE 全文与版权声明。

### Google Noto Emoji

- 基础形象 `assets/pig-side.svg` 取自 [googlefonts/noto-emoji](https://github.com/googlefonts/noto-emoji) 的 `2D/svg/emoji_u1f416.svg`（🐖 U+1F416）。
- 图片/SVG 素材按 **Apache License 2.0** 授权（见该仓库 `2D/svg/LICENSE`，Copyright 2013 Google, Inc.）；Noto Emoji 字体按 **SIL Open Font License 1.1** 授权。
- 页面内联的 SVG 仅添加了闭眼睑图层用于眨眼/睡觉，图形与配色未改。

### 主人本地表情包（`D:\Download\猪`）

以下素材来自主人本地下载的 Noto 猪（侧身 🐖）同形象表情包，版权归原权利人；本仓库**不整目录拷贝**，只挑用得到的两个透明动图并改成清晰文件名，其余不入库。

| 原文件 | 实际格式与透明通道 | 内容 | 本项目处理 |
| --- | --- | --- | --- |
| `images.png` | PNG 554×554，白底不透明 | Noto 侧身猪基准图 | 仅作形象基准参考，不入库（基础形象用同形的 `pig-side.svg`） |
| `可爱猪翻身.gif` | GIF 512×512，透明，96 帧 ≈3.2s | 整只猪翻身滚动一圈 | **直接复用** → `assets/roll-pig.gif`（翻身） |
| `生气猪.gif` | 实为动画 WebP 311×203，透明，15 帧 0.8s 循环 | 猪低头朝右连拱（生气/拱人） | **复用并优化**：水平镜像成朝左（与待机同向，修正方向）、2× Lanczos 放大 + 轻度 UnsharpMask 后以无损动画 WebP 重编码保存为 `assets/angry-pig.webp`；播放时再叠加同步冲撞位移与尘土（生气） |
| `猪吵架.gif` | 实为动画 WebP 600×203，透明，28 帧 1.25s | 两只猪对吵 | 不入库（不在本次动作清单内，未扩范围） |
| `蹦迪猪.gif`、`蹦迪猪(慢速).gif` | GIF 512×512，**白底不透明**，10 帧 200ms / 700ms | 猪随节拍跳动、全身变色 | 白底不适合透明桌宠，用 SVG + CSS `hue-rotate` + 跳跃摇摆**复刻**（蹦迪） |
| `旋转猪.gif` | GIF 480×480，**黑底不透明**，29 帧 2.9s | 猪原地旋转 | 黑底不适合透明桌宠，用 SVG + CSS 360° 旋转**复刻**（旋转） |
| `好猪猪….png` | 实为 WebP 1080×1080，白底不透明 | 猪 +「好猪猪…」思考气泡梗图 | 不入库（白底静止梗图，不在动作清单内） |
| `小眼猪.jpg`、`我以后天天笑.jpg`、`问号.jpg` | JPEG，无透明通道 | 白底/实拍静态梗图 | 不贴进透明桌宠，不入库 |

### 主人微信收藏表情包（候选，待接入）

- 2026-12-26 从主人微信收藏表情包导出候选中挑选了 8 个猪 GIF（编号 `W042/W113/W160/W172/W186/W196/W198/W261`），整理在 `assets/pending-stickers/`：`gif/` 为主人桌面原件，`source-webp/` 为同源 wxgf 的高帧率转码 WebP，逐条内容与建议调整见 [`assets/pending-stickers/README.md`](./assets/pending-stickers/README.md)。
- 均为微信 `wxgf`（HEVC）解密后转码，原画来自网络表情包，版权归原作者；此处仅作本地桌宠候选，保留出处与对接任务（`tmp/TASKS.md` 的 T-0003/T-0004）。当前尚未接入任何动作，也不进入安装包。

### 参考实现

- [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT）：参考了 Windows 透明置顶窗参数、`setIgnoreMouseEvents(ignore, { forward: true })` + 光标轮询兜底、`skipTaskbar` 重建时机、托盘/开机自启的职责划分。未复制其代码，渲染层与主进程均为本项目原生 TS 重写，不依赖 DSH。

## 已验证（2026-12-26，本机 Windows 11 / 125% 缩放 / 1920×1080）

- `npm run build`：`tsc --noEmit` + esbuild 通过，产出 `dist/main/main.js`、`dist/preload/preload.js`、`dist/renderer/*`。
- `npm run dev` / 直接启动 Electron：透明无边框窗可见（220×220 DIP，125% 下 275×275 px）、无阴影、skipTaskbar、初始不抢焦点。
- 鼠标穿透（用置顶测试窗口 `clickcatcher` 承接穿透事件，OS 级鼠标注入）：透明角落 `WS_EX_TRANSPARENT` 保持置位，单击/拖动均落到下层窗口，不触发宠物也不移动窗口；移入猪身椭圆后立即变可交互，单击/拖动由宠物接收。
- 交互：单击 Q 弹、双击蹦迪（`hue`/`dance` 动画运行，单击停止）、非双击节奏连点三次生气、空闲自动行走（约 24–88 DIP，窗口尺寸不漂移，位置写回 state.json）、随机眨眼（眼睑透明度 0→1→0）、右键菜单逐项（睡觉/起床、蹦迪/停止、生气、翻身、旋转、开机自启、退出）。
- 拖拽：慢拖松手 Q 弹且状态落盘；快甩松手触发旋转；窗口移动量与鼠标位移一致；拖出屏幕时夹在工作区右缘（x=1316 DIP）。
- 开机自启：右键菜单勾选后 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 出现 `top.qunyou.pet` 项且 `openAtLogin=true`，再点移除且 `false`。
- 关闭到托盘：Alt+F4 后窗口隐藏、进程存活、状态不变；再次启动程序（第二实例）0.15s 退出且把已有窗口唤回，仅一个窗口；右键菜单「退出」后进程与调试端口关闭；重启后窗口恢复到 state.json 记录的 `(1252, 584)`。
- 托盘：托盘图标/菜单由 `src/main/tray.ts` 创建（显示 / 开机自启 / 退出），通过 `Tray` + `nativeImage(assets/tray.png)`；**受本机任务栏自动隐藏 + 全屏 IDE 影响，托盘图标的鼠标点击未做自动化实测**（避免干扰用户鼠标），菜单回调与右键菜单共用同一组函数。
- 打包（`npm run dist`）：`release/qunyou-pet-0.1.0-setup.exe`（NSIS，约 118 MB）、`release/qunyou-pet-0.1.0-portable.exe`（便携版，约 107 MB）、`release/win-unpacked/` 均产出。对 `release/win-unpacked/QunyouPet.exe --user-data-dir=... --remote-debugging-port=9345` 冒烟：页面从 `resources/app.asar/dist/renderer/index.html` 加载（`innerWidth=220`、`window.pet` 存在、无 Node `require`），`roll-pig.gif`/`angry-pig.webp`/`tray.png` 均能从 asar 内加载；空闲后自动行走并把 state.json 写入指定 userData（`{x:1153,y:569}`，窗口 275×275 px @125%）。便携版 exe 仅验证产出，未再拉起第二个桌面实例。

## 已知限制

- 仅面向 Windows（`process.platform === 'win32'` 下的登录项与图标行为），未做跨平台打包验证。
- 睡觉状态不跨重启保存；位置会保存。
- 未实现素材里的"猪吵架"动图、思考气泡梗图与照片类梗图（原因见上表）；主人已从微信收藏表情包挑了 8 个候选猪 GIF 整理到 `assets/pending-stickers/`（未接入，见 T-0003/T-0004），当前生气动画仍使用优化后的原版生气猪（镜像 + 2× + CSS 冲撞/尘土）。
- 无 AI 对话、余额、Agent 联动、透明 WebM 视频、多开、DSH 依赖。
- 小限制：窗口宽度在 125% 缩放下随位置在 220/221 DIP 间抖动 1px（Electron 分数 DPI 取整），不影响点击区与使用；`roll-pig.gif` 保留 512×512 原图，由 CSS 缩放到 188px 显示框。
- 开发过程记忆在 `./tmp/`（不进版本库）。
