<div align="center">
  <img src="assets/tray.png" width="88" alt="群友图标">
  <h1>群友 · qunyou-pet</h1>
  <p>一只住在桌面上的小猪：会蹦迪、会喷火、会跟着节拍摇摆，偶尔还会计较自己是不是猪。</p>
  <p>
    <a href="https://github.com/wurenrumian/qunyou-pet/releases/latest"><b>下载</b></a> ·
    <a href="#features">功能</a> ·
    <a href="#screens">截图</a> ·
    <a href="https://wurenrumian.github.io/qunyou-pet/"><b>官网</b></a> ·
    <a href="#install">安装</a> ·
    <a href="#license">许可</a>
  </p>
  <p>
    <a href="https://github.com/wurenrumian/qunyou-pet/releases/latest"><img src="https://img.shields.io/github/v/release/wurenrumian/qunyou-pet?style=flat-square" alt="最新版本"></a>
    <a href="https://github.com/wurenrumian/qunyou-pet/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/wurenrumian/qunyou-pet/ci.yml?style=flat-square" alt="CI"></a>
    <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-2f7a5c?style=flat-square" alt="平台">
    <img src="https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-b35b3b?style=flat-square" alt="许可">
  </p>
</div>

<img src="assets/readme/hero.png" width="100%" alt="群友桌面宠物与设置面板">

基于 Google Noto Emoji 侧身猪（🐖）的跨平台桌面宠物，使用 **Electron 45 + TypeScript**（无前端框架）。透明无边框置顶窗口、点击穿透、全局左右镜像、鼠标移开即收起的田园风环形右键菜单、「群友的猪圈」设置面板与系统托盘，支持 Windows / macOS / Linux。

## Features

- **桌面小猪与基础互动**：呼吸起伏、随机眨眼、空闲散步、Q 弹点击、双击蹦迪或随机动作、拖拽移动与快甩旋转、侧边停靠探头、睡觉/起床、左右镜像；浅/深主题与昼夜月相在设置页实时跟随系统。
- **跟随鼠标与键盘**：鼠标点击时小猪跟着前顶一下；敲键盘时两只前蹄交替点地，可在起居页切换 **斜抬脚**（带旋转）或 **垂直跺脚**（纯上下），两项监听都能单独关闭（Windows 全局监听）。
- **21 个动作 + 3 个互动宏 + 自定义组合**：包含 10 个无损透明 WebP 动作（蹦迪2、拱一下、顶飞、吊着、复活、倒地、奔跑、溜达、畏缩、阵亡）、翻身 GIF 与程序化动作（蹦迪1、旋转/反向旋转、定向抖、蓄力抖、蹦跳、点击、红心、「太阳」）；动作、宏与组合（最多 12×12 步）可编入圆环，并按 1–6 轮重复。
- **14 种长按玩法**：蓄力爆猪（四模式 + 混入 6 种食物 + 边框弹跳/落出）、**旋转冲撞**（真猪飞行 + 60fps Canvas Spin-Dash 能量球/弯弧光带/撞墙冲击波 + 涡轮音效，碰撞音按真实碰撞帧触发）、**镭射眼**（双束等离子束 + 轻量灼烧与合成音效）、**碎屏冲撞**（动漫冲击帧 + 3D 翻滚碎玻璃 + 碎屏音效）、贴㊗️、猪群洪水、走过去、**红蜡烛**（🕯️ + emoji 🔥 喷射、减速聚堆淡出，无音效）、**喷火**（体积龙息火焰 / 30% 蓝蜡烛电浆蓝火）、**猪叫**（Dota 2 痛苦女王风格立体月牙超声波 + 嘶吼后坐力 + 新合成猪叫声波音效）、**超电磁炮**（硬币抛起电磁锁定 + 炽白橙金主炮光束 + 蓝白分叉闪电、命中点电流扩散与 3D 马赫环，时长与硬币抛起高度随蓄力线性缩放，短蓄最短 0.9 秒）、**放烟花**（抛物线瞄准 + 多形态 60fps 礼花与小猪脸彩蛋）、**斯安维斯坦**（《赛博朋克：边缘行者》七色彩虹残影闪现 + 故障扫描线 + 时停音效）、**虚式「茈」**（气泡实时吟唱，未满 100% 松手无效，满蓄松手爆出「茈」并释放苍赫融合巨球）。
- **14 款饰品、随机换装与音乐彩蛋**：光环、小翅膀、墨镜、围巾、电吉他、**黄紫 24 号印记**、**斗地主扑克牌（仅牌背）**、**立式复古麦克风（自己轻摇）**、**红牛赛车帽**、**财神帽**、**福字贴**、**储蓄罐**、**厨师帽**、**黑色高礼帽**自由叠戴（身体印记在下，围巾/吉他/手持牌/帽子/光环依次在上），支持一键随机服饰 / 随机表情 / 随机一套 / 清空（起居页、表情页与系统托盘）；播放《See You Again》印上黄紫 24 号、《恭喜发财》自动戴财神帽 + 福字贴、《欢乐斗地主》持牌背扑克牌（牌组与单张牌错峰独立扇动）并依次气泡「叫地主 / 抢地主 / 加倍 / 超级加倍 / 给阿姨倒一杯卡布奇诺 / 十七张牌你能秒我？」、《Never Gonna Give You Up》架起立式麦克风、《33 Max Verstappen》开场拱完再戴红牛帽、《赌神》或金太阳戴墨镜、Freebird / 春日影背电吉他。
- **金太阳「太阳」动作**：戴墨镜的纯金神猪配淡金柔光缓缓浮动，台下 🙌 在 😭 上方的感恩表情包围观，专属气泡「太阳升起来啦！」。
- **21 首内置音乐**：全部曲目带实测 BPM/拍点，播放时随音乐自然摇动（《邦友的酒》踩点 Q 弹、《Never Gonna Give You Up》双蹄踩踏、《YMCA》交替+双蹄跺脚模仿编舞）；《云原神》脚下浮现持续自己漂浮摇曳的云朵，并在猪做动作时做明显挤压回弹反馈；《33 Max Verstappen》从「嘟嘟嘟嘟」起播并紧凑连拱四下（约 230 ms 间隔；前 2 秒净身无配饰表情，之后才戴红牛帽）；《春日影》起播弹出「なんで「春日影」やったの！？」；《你从丹东来》全程金太阳动作；《皇后大道东（伴奏）》52 句繁体时间戳歌词气泡；《海百合海底谭》唱到「僕の歌を笑わないで」弹出同句日语气泡；新增《I Really Want to Stay at Your House》（赛博朋克：边缘行者，播放时换成大哭表情）；支持循环模式、快捷随机音符、耳机佩戴模式、音符哼唱与自定义随机池。
- **气泡文字与小猪声音**：按概率弹出内置/自定义台词气泡（16 个挂载点注册表；自定义最多 24 条并可绑定多个场景，内置台词可按场景或单条停用、与自定义同池随机混用；含 `kskbl? zdjd?`、「全民制作人们，大家好」、ABC 猜想等梗，以及翻身、太阳、春日影专属台词）；日常叫声（8 段本地合成，默认关）与特效音效（长按猪叫/喷火/超电磁炮合成声、吃完小嗝彩蛋，默认开）分开关共用音量。
- **侧边停靠也有反应**：贴边停靠时保留轻微呼吸/眨眼，点击探头退出停靠并播展开拉出动画、拖动直接拖出、点任意处探头跟着前顶一下、敲键盘用探头前蹄跟着点地、随机待机探头张望；停靠中点击/键盘/空闲/探头都能冒小气泡（气泡贴边内联显示、尾巴指向探头方向）；「起居→外观」提供「停靠时微动与反应」「停靠时发出气泡」开关，并受气泡总开关、概率与各场景台词设置约束。
- **拖拽投喂与猪猪锁屏**：把选中文字、网页内容或本地图片拖到猪头即可投喂；锁屏模式在每块显示器上空降 1–20 只自由走动的小猪。
- **表情反应与组合扩展**：17 种平面表情（开心、生气、惊讶、流泪、委屈、流口水、好奇、猪咪猫胡须、像素猪、Gopher「if err != nil」、汗颜、晕、害羞、星星眼、蓝屏、故障·噪点、故障·三色）由互动自动触发——连戳 3 下生气、5 下流泪、投喂开心、拖入不支持内容委屈、超大文件或等级被降级汗颜、睡醒/被拎起惊讶、拖食物靠近流口水、旋转或吊着之后头晕、悬停猪身害羞、升级/新称号/《恭喜发财》星星眼、音乐失败或连续 3 次被拒蓝屏、空闲偶尔好奇/猪咪/像素化/Gopher/故障猪；设置→互动「表情反应」可总开关、调整全局表情持续时间（默认随各表情预设，400–5000 ms）与逐个试看，动作页「放进圆环」可把任意表情加入圆环直接触发，组合步骤可附带粒子、表情、气泡与音效，并可插入停顿步。
- **成长值与称号**：互动获得成长值升级，解锁 9 档默认称号；悬停铭牌展示等级与进度，支持 1–12 字自定义称号。
- **紧凑重排的设置面板**：动作与组合并为一页，互动玩法改用左侧分项列表，音乐进度与音量并入同一行；设置页可留在宠物旁直接点击/长按/拖拽试验（移到其他窗口才收起），窗口层级固定为特效 overlay > 小猪 > 设置面板，设置不遮挡预览，打开时音乐律动与音符照常运行；起居页直达 GitHub 原仓库、⭐ Star 与「检查更新」——发现新版本后可在应用内下载安装包（带进度与 SHA-256 校验）并启动安装；下载中关闭设置再打开可恢复进度或点击取消，失败原因在页脚浮层可见，缺少 `SHA256SUMS.txt` 时拒绝未校验安装包；页脚「自动检查」开关开启后会在启动后及每 6 小时静默检查新版本（发现更新弹系统通知，设置页按钮变为可下载）。
- **顶部快捷音乐支持全局媒体键**：音乐页可把顶部胶囊切到「系统媒体键」模式（Windows），直接向当前系统播放器发送上一首/播放暂停/下一首；默认仍为内置随机播放。
- **效果 emoji 固定随包**：喷火与金太阳用到的 🔥 🕯️ 🖐️ 😭 使用 MIT 许可的 Microsoft Fluent Emoji 3D 本地 PNG（三端外观统一、可稳定着色），其余 emoji 跟随系统。

## Screens

| 动作与圆环（含组合编排） | 音乐与 21 首曲库 |
| --- | --- |
| ![动作页](assets/readme/settings-actions.png) | ![音乐页](assets/readme/settings-music.png) |
| **互动玩法（左侧分项）** | **气泡与声音** |
| ![互动页](assets/readme/settings-interact.png) | ![气泡页](assets/readme/settings-bubble.png) |
| **起居 / 饰品 / GitHub 与更新** | **饰品穿搭（天使 / 摇滚 / 暖冬）** |
| ![起居页](assets/readme/settings-living.png) | ![饰品](assets/readme/accessories.png) |

<p align="center">
  <img src="assets/readme/fire.png" width="100%" alt="红蜡烛：emoji 蜡烛与火焰散布到落点">
  <br>
  <sub>长按「红蜡烛」：🕯️ 蜡烛 + 🔥 火焰 emoji 散布飞出，减速停在指针落点周围再慢慢消失</sub>
</p>

<p align="center">
  <img src="assets/readme/sun.png" width="100%" alt="金太阳动作：纯金神猪与感恩观众">
  <br>
  <sub>「太阳」动作：纯金神猪 + 台下 🙌😭 感恩表情包围观</sub>
</p>

## Install

### 下载发行版

从 [GitHub Releases](https://github.com/wurenrumian/qunyou-pet/releases/latest) 下载最新版本（推送 `v*` 标签由 `.github/workflows/release.yml` 自动三端构建并附 `SHA256SUMS.txt`）：

| 平台 | 产物 |
| --- | --- |
| Windows x64 | `qunyou-pet-*-setup.exe`（NSIS 安装包）、`qunyou-pet-*-portable.exe`（便携版） |
| macOS arm64 / x64 | `qunyou-pet-*-mac-{arm64,x64}.{dmg,zip}` |
| Linux x64 | `qunyou-pet-*-linux-x86_64.AppImage`、`qunyou-pet-*-linux-amd64.deb`、`qunyou-pet-*-linux-x86_64.rpm` |

Linux（Debian / Ubuntu）：`chmod +x qunyou-pet-*-linux-x86_64.AppImage && ./qunyou-pet-*-linux-x86_64.AppImage`，或 `sudo apt install ./qunyou-pet-*-linux-amd64.deb`。Fedora / RHEL / openSUSE 使用 `.rpm` 安装包：`sudo dnf install ./qunyou-pet-*-linux-x86_64.rpm`。

> 开机自启请使用安装版：便携版每次运行会解压到临时目录，系统登录项无法稳定记录路径。Linux 暂不支持自动注册开机自启。

### Verify a download

在 Releases 页面下载同版本的 `SHA256SUMS.txt`，然后：

```bash
# Windows (PowerShell)
Get-FileHash .\qunyou-pet-*-setup.exe -Algorithm SHA256
# macOS / Linux
shasum -a 256 qunyou-pet-*
```

将输出与 `SHA256SUMS.txt` 中对应文件一行比对即可。

### Build from source

需要 Node.js 20+ 与 npm（CI 使用 Node 22）：

```bash
git clone https://github.com/wurenrumian/qunyou-pet.git
cd qunyou-pet
npm ci
npm run dev      # 类型检查 + esbuild 构建并启动 Electron
```

打包命令：

```bash
npm run dist       # 当前平台默认产物（输出到 release/）
npm run dist:win   # Windows x64 NSIS + portable
npm run dist:mac   # macOS arm64 + x64 dmg/zip（需在 macOS 运行）
npm run dist:linux # Linux x64 AppImage/deb/rpm（需在 Linux 运行）
```

## Development

```bash
npm run build      # tsc --noEmit + esbuild 打包到 dist/
npm start          # 启动已构建的 dist/
npm run icons      # 从 assets/pig-side.svg 重新生成托盘与应用图标
```

| 目录 | 内容 |
| --- | --- |
| `src/shared/` | 跨进程纯逻辑与类型（`types` / `music` / `lyrics` / `bubble` / `foods` / `progression` / `accessories` / `sky` / `sonic`） |
| `src/main/` | 主进程（`main` / `pet-window` / `panel-window` / `effects-window` / `lockscreen-window` / `music` / `state` / `autostart` / `tray` / `mouse-click-watcher` / `keyboard-press-watcher` / `media-keys`） |
| `src/preload/` | contextBridge 预加载脚本（`preload` / `panel` / `effects` / `lockscreen`） |
| `src/renderer/` | 宠物渲染层（`renderer` / `accessories` / `actions` / `drag-feed` / `bubble-voice` / `music-audio` / `music-notes` / `rhythm` / `synth-sfx` / `squeal-audio` / `idle-random`） |
| `src/panel/` | 环形菜单与设置面板（`panel.html` / `panel.css` / 入口 `panel.ts`，逻辑拆在 `core/` 与 `pages/`） |
| `src/overlay/` | 桌面爆猪与长按/太阳特效覆盖层（`overlay` / `longpress` / `emoji`） |
| `src/lockscreen/` | 猪猪锁屏覆盖层 |
| `site/` | Svelte 5 + Vite 展示网站（GitHub Pages：<https://wurenrumian.github.io/qunyou-pet/>） |
| `assets/` | 随包素材：`pig-side.svg`、动作 WebP/GIF、`music/`（21 首 MP3 + LRC + README）、`emoji/`（Fluent 3D PNG）、`voice/`（合成叫声）、`readme/`（README 截图） |
| `docs/` | 专题文档：[功能说明](docs/features.md) · [架构与性能](docs/architecture.md) · [开发与规范](docs/development.md) · [表情与组合扩展方案 v2](docs/effect-system-plan.md) |

## Documentation

- [`docs/features.md`](docs/features.md) — 动作/组合/长按/饰品/音乐/气泡/成长与 `state.json` 字段速查
- [`docs/architecture.md`](docs/architecture.md) — 窗口与点击穿透模型、IPC/安全边界、跨平台适配与性能基线
- [`docs/development.md`](docs/development.md) — 开发、打包、CI/Release/Pages 流程与素材规范
- [`docs/effect-system-plan.md`](docs/effect-system-plan.md) — 表情系统、轻量事件反应与组合 `extras` / `wait` 增量扩展设计方案（v2）
- [`site/`](site/) — Svelte 展示站（`npm ci && npm run build`，输出 `site/dist`）

## License & assets

- **源码与文档**：采用 **PolyForm Noncommercial License 1.0.0**（见 [`LICENSE`](LICENSE)），允许个人学习、业余项目、研究与非商业组织使用，**不允许商业使用**；再分发请保留 `LICENSE` 全文与 Required Notice。
- **Google Noto Emoji**：`assets/pig-side.svg` 与内联侧身猪取自 [googlefonts/noto-emoji](https://github.com/googlefonts/noto-emoji)，保留 **Apache License 2.0**。
- **Microsoft Fluent Emoji 3D**：`assets/emoji/{fire,candle,hand_splayed,loudly_crying}.png` 来自 [microsoft/fluentui-emoji](https://github.com/microsoft/fluentui-emoji)，**MIT License**（Copyright (c) Microsoft Corporation），来源与许可全文见 [`assets/emoji/README.md`](assets/emoji/README.md)。
- **第三方表情包、音乐与歌词**：`assets/` 下的动图、内置曲目与其时间戳歌词（`assets/music/queen-road-east-instrumental.lrc`，原文歌词版权归林夕/罗大佑及权利人所有）仅限个人非商业演示，**不授予任何商业使用许可**，详见 [`ASSETS-LICENSE.md`](ASSETS-LICENSE.md) 与 [`assets/music/README.md`](assets/music/README.md)。
- **小猪叫声**：`assets/voice/` 为项目自合成原创音效，随项目按 PolyForm Noncommercial 1.0.0 使用。
- **参考实现**：[PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT）仅作透明置顶窗与托盘职责划分思路参考，未复制代码与素材。

## Known limitations

- Linux 暂不支持自动注册开机自启；全局「跟随鼠标点击」「跟随键盘敲击」监听与顶部媒体键模式仅在 Windows 上运行，其他平台静默跳过或禁用该项。
- 碎屏冲撞仅晃动应用内宠物窗与特效 overlay，不会晃动系统桌面或其他窗口。
- 拖拽投喂不下载远程图片；HTML 图片仅解析 `data:image/...;base64`；GIF 缩略图取首帧；单文件上限 4 MiB / 2048 px。
- 旧版 `angry`/`turn` 槽位自动迁移为 `ram`；睡觉状态、猪猪锁屏开关与音乐播放进度不跨重启保存；无 AI 对话、无多开。
- 「检查更新」读取 GitHub Latest Release API（无 token 限流 60 次/小时），仅手动触发；下载后不后台静默安装，需再点一次「安装」启动安装程序（Windows 静默升级并自动重启，macOS 打开 dmg，Linux 打开/定位安装包）。国内网络失败时按钮会短暂显示「检查失败」。
