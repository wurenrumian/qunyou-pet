<div align="center">
  <img src="assets/tray.png" width="88" alt="群友图标">
  <h1>群友 · qunyou-pet</h1>
  <p>一只住在桌面上的小猪：会蹦迪、会喷火、会跟着节拍摇摆，偶尔还会计较自己是不是猪。</p>
  <p>
    <a href="https://github.com/wurenrumian/qunyou-pet/releases/latest"><b>下载</b></a> ·
    <a href="#功能">功能</a> ·
    <a href="#截图">截图</a> ·
    <a href="https://wurenrumian.github.io/qunyou-pet/"><b>官网</b></a> ·
    <a href="#安装">安装</a> ·
    <a href="#许可与素材">许可</a>
  </p>
  <p>
    <a href="https://github.com/wurenrumian/qunyou-pet/releases/latest"><img src="https://img.shields.io/github/v/release/wurenrumian/qunyou-pet?style=flat-square" alt="最新版本"></a>
    <a href="https://github.com/wurenrumian/qunyou-pet/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/wurenrumian/qunyou-pet/ci.yml?style=flat-square" alt="CI"></a>
    <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-2f7a5c?style=flat-square" alt="平台">
    <img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-b35b3b?style=flat-square" alt="许可">
  </p>
</div>

<img src="assets/readme/hero.png" width="100%" alt="群友桌面宠物与设置面板">

基于 Google Noto Emoji 侧身猪（🐖）的跨平台桌面宠物：**Electron 45 + TypeScript**（无前端框架），透明无边框置顶窗口、点击穿透、环形右键菜单、「群友的猪圈」设置面板与系统托盘，支持 Windows / macOS / Linux。

## 功能

- **桌面小猪**：呼吸眨眼、空闲散步、Q 弹点击、拖拽移动与快甩旋转、双击蹦迪、侧边停靠探头、睡觉/起床、左右镜像；窗口透明置顶、点击穿透、可锁定，深浅主题跟随系统。
- **动作与圆环**：21 个动作 + 4 个互动宏（10 个透明 WebP 动作、翻身 GIF 与程序化动作），与 18 种表情一起可编入环形菜单或自定义组合（最多 12×12 步、按 1–6 轮重复）。
- **17 种长按玩法**：蓄力爆猪、旋转冲撞、镭射眼、碎屏冲撞、贴㊗️、猪群洪水、走过去、红蜡烛、喷火、猪叫、超电磁炮、放烟花、斯安维斯坦、虚式「茈」、群殴米波、捕获网、随机；按住约 0.26 秒开始蓄力、移动鼠标瞄准、松手触发，时长与数量等参数可调。
- **猪圈切磋**：独立窗口的 60Hz 对战——18 招（轻攻、顶飞与 14 种场地招式、术式「苍」「赫」）、13 种技能区、三位群友 Boss × 3 阶挑战与二阶段觉醒、10 件信物三槽配装、可探索的 4 个村庄场景（广场 / 竹林神社 / 食肆街 / 魔法林）与 4 套场地机制、5 幕猪神主线 + 9 幕传说、招式图鉴与基础/进阶双轨教程；WASD 移动、滚轮闪避、右键蓄力屏障。
- **14 款饰品**：光环、小翅膀、墨镜、围巾、电吉他、24 号印记、扑克牌、麦克风、红牛帽、财神帽、福字贴、存钱缝、厨师帽、黑色高礼帽，可自由叠戴、一键随机或清空；部分曲目会自动换装。
- **25 首内置音乐**：全部曲目按实测 BPM 跟着拍子摇；部分带彩蛋——自动换装、换表情、专属台词或时间戳歌词气泡。音乐页支持列表/单曲/随机播放、音量、音符哼唱与系统媒体键（Windows）。
- **互动与成长**：拖入选中文字、网页内容或本地图片投喂（7 种食物）；18 种平面表情自动反应（持续时间可调）；互动涨经验升 9 档称号，可自定义称号；台词气泡支持自定义并与内置台词混用；8 段合成叫声与特效音效分开关。
- **桌面反应**：Windows 下鼠标点击时小猪前顶一下、敲键盘时两只前蹄交替点地（可切换姿态或关闭）；侧边停靠时保留呼吸眨眼、探头张望与气泡。
- **其它**：猪猪锁屏（每块显示器 1–20 只小猪）、金太阳「太阳」动作、应用内检查更新并校验 SHA-256 后安装。

## 截图

| 动作与圆环（含组合编排） | 音乐与 25 首曲库 |
| --- | --- |
| ![动作页](assets/readme/settings-actions.png) | ![音乐页](assets/readme/settings-music.png) |
| **互动玩法（左侧分项）** | **气泡与声音** |
| ![互动页](assets/readme/settings-interact.png) | ![气泡页](assets/readme/settings-bubble.png) |
| **起居 / 外观 / GitHub 与更新** | **饰品穿搭** |
| ![起居页](assets/readme/settings-living.png) | ![饰品](assets/readme/accessories.png) |

## 安装

### 下载发行版

从 [GitHub Releases](https://github.com/wurenrumian/qunyou-pet/releases/latest) 下载最新版本（推送 `v*` 标签由 `.github/workflows/release.yml` 自动三端构建并附 `SHA256SUMS.txt`）：

| 平台 | 产物 |
| --- | --- |
| Windows x64 | `qunyou-pet-*-setup.exe`（NSIS 安装包）、`qunyou-pet-*-portable.exe`（便携版） |
| macOS arm64 / x64 | `qunyou-pet-*-mac-{arm64,x64}.{dmg,zip}` |
| Linux x64 | `qunyou-pet-*-linux-x86_64.AppImage`、`qunyou-pet-*-linux-amd64.deb`、`qunyou-pet-*-linux-x86_64.rpm` |

Linux：`chmod +x qunyou-pet-*-linux-x86_64.AppImage && ./qunyou-pet-*-linux-x86_64.AppImage`，或 `sudo apt install ./qunyou-pet-*-linux-amd64.deb`；Fedora / RHEL / openSUSE 用 `sudo dnf install ./qunyou-pet-*-linux-x86_64.rpm`。

> 开机自启请使用安装版：便携版每次运行会解压到临时目录，系统登录项无法稳定记录路径。Linux 暂不支持自动注册开机自启。

### 校验下载

在 Releases 页面下载同版本的 `SHA256SUMS.txt`，然后比对输出：

```bash
# Windows (PowerShell)
Get-FileHash .\qunyou-pet-*-setup.exe -Algorithm SHA256
# macOS / Linux
shasum -a 256 qunyou-pet-*
```

### 从源码构建

需要 Node.js 20+ 与 npm（CI 使用 Node 22）：

```bash
git clone https://github.com/wurenrumian/qunyou-pet.git
cd qunyou-pet
npm ci
npm run dev      # 类型检查 + esbuild 构建并启动 Electron
```

打包：

```bash
npm run dist       # 当前平台默认产物（输出到 release/）
npm run dist:win   # Windows x64 NSIS + portable
npm run dist:mac   # macOS arm64 + x64 dmg/zip（需在 macOS 运行）
npm run dist:linux # Linux x64 AppImage/deb/rpm（需在 Linux 运行）
```

## 开发

```bash
npm run build      # tsc --noEmit + esbuild 打包到 dist/
npm start          # 启动已构建的 dist/
npm run icons      # 从 assets/pig-side.svg 重新生成托盘与应用图标
```

| 目录 | 内容 |
| --- | --- |
| `src/shared/` | 跨进程纯逻辑与类型（`types` / `music` / `lyrics` / `bubble` / `foods` / `progression` / `accessories` / `expressions` / `sky` / `sonic`） |
| `src/main/` | 主进程（`main` / `pet-window` / `panel-window` / `effects-window` / `lockscreen-window` / `music` / `state` / `autostart` / `tray` / `mouse-click-watcher` / `keyboard-press-watcher` / `media-keys`） |
| `src/preload/` | contextBridge 预加载脚本（`preload` / `panel` / `effects` / `lockscreen`） |
| `src/renderer/` | 宠物渲染层（`renderer` / `accessories` / `actions` / `drag-feed` / `bubble-voice` / `music-audio` / `music-notes` / `rhythm` / `synth-sfx` / `squeal-audio` / `idle-random`） |
| `src/panel/` | 环形菜单与设置面板（`panel.html` / `panel.css` / `panel.ts`，逻辑拆在 `core/` 与 `pages/`） |
| `src/overlay/` | 桌面爆猪与长按/太阳特效覆盖层 |
| `src/lockscreen/` | 猪猪锁屏覆盖层 |
| `site/` | Svelte 5 + Vite 展示站（[官网](https://wurenrumian.github.io/qunyou-pet/)） |
| `assets/` | 随包素材：`pig-side.svg`、动作 WebP/GIF、`music/`（25 首 MP3 + LRC）、`emoji/`、`voice/`、`readme/` |
| `docs/` | 专题文档：[功能说明](docs/features.md) · [架构与性能](docs/architecture.md) · [开发与规范](docs/development.md) |

## 文档

- [`docs/features.md`](docs/features.md) — 动作/组合/长按/饰品/音乐/气泡/成长与 `state.json` 字段速查
- [`docs/architecture.md`](docs/architecture.md) — 窗口与点击穿透模型、IPC/安全边界、跨平台适配与性能基线
- [`docs/development.md`](docs/development.md) — 开发、打包、CI/Release/Pages 流程与素材规范
- [`docs/effect-system-plan.md`](docs/effect-system-plan.md) — 表情系统与组合扩展方案（v2）
- [`site/`](site/) — 展示站源码与部署说明

## 许可与素材

- **源码与文档**：**PolyForm Noncommercial License 1.0.0**（[`LICENSE`](LICENSE)），允许个人学习、业余项目、研究与非商业组织使用，**不允许商业使用**；再分发请保留 `LICENSE` 全文与 Required Notice。
- **Google Noto Emoji**：`assets/pig-side.svg` 与内联侧身猪取自 [googlefonts/noto-emoji](https://github.com/googlefonts/noto-emoji)，保留 **Apache License 2.0**。
- **Microsoft Fluent Emoji 3D**：`assets/emoji/{fire,candle,hand_splayed,loudly_crying}.png` 来自 [microsoft/fluentui-emoji](https://github.com/microsoft/fluentui-emoji)，**MIT License**（Copyright (c) Microsoft Corporation），见 [`assets/emoji/README.md`](assets/emoji/README.md)。
- **第三方表情包、音乐与歌词**：`assets/` 下的动图、内置曲目与其时间戳歌词版权归原作者所有，仅限个人非商业演示，**不授予任何商业使用许可**，详见 [`ASSETS-LICENSE.md`](ASSETS-LICENSE.md) 与 [`assets/music/README.md`](assets/music/README.md)。
- **小猪叫声**：`assets/voice/` 为项目自合成原创音效，随项目按 PolyForm Noncommercial 1.0.0 使用。
- **参考实现**：[PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT）仅作透明置顶窗与托盘职责划分思路参考，未复制代码与素材。

## 已知限制

- Linux 暂不支持自动注册开机自启；全局「跟随鼠标点击」「跟随键盘敲击」监听与顶部媒体键模式仅在 Windows 上运行。
- 碎屏冲撞仅晃动应用内宠物窗与特效 overlay，不会晃动系统桌面或其他窗口。
- 拖拽投喂不下载远程图片；HTML 图片仅解析 `data:image/...;base64`；GIF 缩略图取首帧；单文件上限 4 MiB / 2048 px。
- 睡觉状态、猪猪锁屏开关与音乐播放进度不跨重启保存；无 AI 对话、无多开。
- 猪圈切磋为本地单人玩法，无联机；信物、主线、好感与教程进度保存在猪圈窗口本地存储，不随 `state.json` 存档槽复制或导出。
- 「检查更新」读取 GitHub Latest Release API（无 token 限流 60 次/小时），仅手动触发；下载后需再点一次「安装」启动安装程序；国内网络失败时按钮会短暂显示「检查失败」。
