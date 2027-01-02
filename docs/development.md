# 开发、打包与素材规范

## 1. 环境要求与常用命令

- **Node.js**：20+（CI 与 Release 使用 Node 22）
- **npm**：随 Node 安装

```bash
npm install          # 安装依赖
npm run build        # tsc --noEmit 类型检查 + scripts/build.mjs (esbuild minify)
npm run dev          # 构建后启动 Electron
npm start            # 直接启动 dist/（需先执行 npm run build）
npm run icons        # 基于 assets/pig-side.svg 重新生成 assets/tray.png、build/icon.{png,ico}
npm run dist         # Windows 默认打包（NSIS + portable）
npm run dist:win     # Windows x64
npm run dist:mac     # macOS arm64 + x64（需 macOS 环境）
npm run dist:linux   # Linux x64 AppImage/deb（需 Linux 环境）
```

> `scripts/build.mjs` 会先清空 `dist/`，再并行打包 5 个 Node/preload 入口与 4 个浏览器入口并复制 HTML/CSS。`electron-builder` 打包时通过 `!assets/pending-stickers/**` 排除只读原件目录。

## 2. CI 与发版流程

- **持续集成**（[`.github/workflows/ci.yml`](../.github/workflows/ci.yml)）：推送或 PR 到 `main` 时，在 `ubuntu-latest`、`windows-latest`、`macos-latest` 三端执行 `npm ci && npm run build`。
- **自动发版**（[`.github/workflows/release.yml`](../.github/workflows/release.yml)）：推送 `v*` 标签（或手动触发 `workflow_dispatch` 指定 tag）时，三端分别打包安装包/便携版/dmg/zip/AppImage/deb，汇总生成 `SHA256SUMS.txt` 并创建或更新对应 GitHub Release。
- **展示站部署**（[`.github/workflows/pages.yml`](../.github/workflows/pages.yml)）：推送到 `main` 且改动涉及 `site/**`（或手动触发）时，用 Node 22 构建 [`site/`](../site/README.md) 并部署到 <https://wurenrumian.github.io/qunyou-pet/>。

发版检查清单：
1. 更新 `package.json`（及 `package-lock.json`）版本号。
2. 跑通 `npm run build` 与对应平台打包（Windows 本地可 `npm run dist` 验证 `release/win-unpacked` 冒烟）。
3. 确认 `README.md`、`docs/`、`ASSETS-LICENSE.md` 及各素材 `README.md` 与当前版本一致。
4. 提交并推送 `main`，打标签 `vX.Y.Z` 并推送触发 Release workflow，核对产物与 `SHA256SUMS.txt`。

## 3. 动图与音视频资产规范

### 3.1 表情包动图（GIF / WebP）

- **原件只读**：原始文件放在 `assets/pending-stickers/`（打包排除），处理产物另存为 `assets/<slug>-pig.webp`。
- **统一规格**：透明动画 **无损 WebP（VP8L，`loop=0`）**，画布 **440×440@2x**（对应 220×220 窗口），保留逐帧时长，真 alpha 软边、无白/灰底残留，内容位于安全边距（约 ≥8 canvas px；刻意贴顶的吊绳须在 `PROCESSED.md` 注明）。
- **固定变换**：单猪站立动作使用全片唯一固定仿射变换对齐待机参考（地面 y≈379.4、前脚中心≈192.8），禁止逐帧居中防脚滑。
- **时序与防缓存**：定时动作在回帧前 60–150 ms 停止；可重复播放的有限循环/多轮资源每次附加 `?play=<token>` 避免命中浏览器末帧缓存。
- **五处同步**：新增/移除动作时同步更新 `src/shared/types.ts`、`src/renderer/renderer.ts`、`src/renderer/style.css`、`src/main/main.ts`（含 `src/panel/icons.ts` 如需新图标）及文档。
- **校验记录**：处理参数、逐帧校验与增删状态统一记在 [`assets/pending-stickers/PROCESSED.md`](../assets/pending-stickers/PROCESSED.md)。

### 3.2 音乐与语音

- 内置音乐位于 `assets/music/`，新增或更换须同步更新 `src/shared/music.ts` 与 [`assets/music/README.md`](../assets/music/README.md)（仅下载音频流转码，写明来源与裁剪参数）。
- 合成小猪叫声位于 `assets/voice/`，说明见 [`assets/voice/README.md`](../assets/voice/README.md)。

### 3.3 随包 Emoji

- 关键特效使用的少量 Microsoft Fluent Emoji 3D 图标位于 `assets/emoji/`（`fire` / `candle` / `hand_splayed` / `loudly_crying`，MIT），来源与许可见 [`assets/emoji/README.md`](../assets/emoji/README.md)；其余 emoji 随系统字体，不打包 Apple Color Emoji。

## 4. 调试与验证提示

- 使用独立 `--user-data-dir` 启动测试实例，避免污染日常使用的 `state.json`。
- 设置环境变量 `QUNYOU_TRAY_DEBUG=1` 时，`src/main/tray.ts` 会将实时托盘模板挂到 `globalThis.__qunyouTrayTemplate`，便于无鼠标自动化校验菜单项。
- 校验应用内更新时可用 `QUNYOU_UPDATE_API_URL` 指向本地 mock 的 Release JSON（默认请求 GitHub Latest Release）；下载目录取系统 Downloads。
- 实窗改动验证重点：控制台 0 错误、圆环与设置面板 600×720 浅/深主题无滚动溢出、停靠/展开无闪烁、动作到期回落与无残留 WAAPI 动画。

## 5. 里程碑概览

- **v3.6.5（2027-01-02）**：猪圈切磋上线——独立 60Hz 对战窗（18 招、13 种技能区、三位群友 Boss × 3 阶与二阶段觉醒、10 件信物三槽配装、4 个村庄场景与 4 套场地机制、5 幕猪神主线 + 9 幕传说、招式图鉴、基础/进阶双轨教程、WASD 移动）；表情扩展至 18 种（新增汗颜、晕、害羞、星星眼、水灵灵、蓝屏、故障双变体）并新增表情持续时间设置与圆环表情项；圆环新增「进入猪圈」宏；面板弹窗提速（设置页预热，点击 236→24 ms）。
- **v3.2.5（2026-12-30）**：停靠态反馈（贴边微动/眨眼、点击原地弹跳、键盘探头前蹄点蹄、空闲探头反应；停靠中点击/键盘/空闲/探头气泡复用 `dock` 挂载点 10 条内置台词，界面内联于停靠窗口并按探头方向摆尾；新增 `dockMotionEnabled`/`dockBubbleEnabled` 设置，点击不再强制展开、拖动阈值展开；解锁停靠态键盘监听）；《恭喜发财》自动佩戴财神帽 + 福字贴，暂停/切歌自动卸下；福字贴层级移至 24 号印记之后（吉他/围巾/帽子等在其上）；气泡自定义与内置改为同池均匀混用且单条不连续重复；拖拽投喂首口吧唧声预热共享 AudioContext 并补足起音包络；长按互动成长值 `+6 → +5`。
- **v3.1.4（2026-12-30）**：气泡台词库整合（内置 103 条）与特殊触发（Animal (deadmau5 Remix) 两段 drop 气泡 + 三段 drop 蹦迪、Ctrl+C、连续 67×3、锁屏猪本体气泡「坏了，我成替身了」、黑色高礼帽「把你挂路灯上」）；《海百合海底谭》时间轴纠偏与头顶上浮 `bokufa` 气泡重写；等级解锁曲目改为未解锁静默隐藏并支持等级降低回收；新增界面主题三档（跟随系统/浅色/深色）；存档独立为起居页签、互动/起居页签整理、默认称号表改弹窗；全链路性能优化（共享 AudioContext 自动挂起、0Hz 事件驱动 Windows 输入助手、面板按 tab 懒同步、音乐 5Hz 进度分离、特效显存泄漏修复、CSS minify；隔离 profile 待机 CPU 8.27%→4.19%、WS 600→498 MB、Lv.95 复杂状态 CPU 29.37%→9.77%）。
- **v2.5.0（2026-12-29）**：14 种长按玩法（红蜡烛/喷火拆分、放烟花、斯安维斯坦、虚式「茈」、超电磁炮时长与硬币高度随蓄力缩放、旋转冲撞碰撞同步音效、镭射眼精简）；9 款饰品与随机换装（See You Again 24 号、欢乐斗地主扑克牌、Rickroll 立式麦克风、红牛赛车帽）；21 首曲库新增《I Really Want to Stay at Your House》（2077 大哭表情）；《皇后大道东》52 句歌词改繁体，《海百合海底谭》对应歌词弹出「僕の歌を笑わないで」日语气泡；云原神常驻漂浮云朵与动作挤压回弹 + 微笑；欢乐斗地主 6 句台词气泡 + 持牌独立扇动；33 Max Verstappen 紧凑 4 拱与开场 2 秒净身；窗口层级统一（特效 overlay > 小猪 > 设置面板，设置页不挡预览）；应用内更新下载状态恢复/取消、失败提示、校验缺失拒绝、可选自动检查；音效时长同步与基础/官网文档更新。
- **v2.2.0（2026-12-28）**：第 10 种长按玩法「超电磁炮」（瞄准硬币预览、抛硬币蓄电、蓝白电磁光束 + 等离子带 + 分支电弧 + 马赫激波环 + 合成音效，持续时长可调）；曲库扩至 20 首，新增《only my railgun》（超电磁炮 OP）与《你从丹东来》（播放全程保持金太阳动作）；《春日影》播放时自动背电吉他；新增「猪咪」「像素」「Gopher」3 个表情（共 10 个）；动作新增「吊着」「溜达」并以高清「生气猪」重制「拱一下」，全部活动猪体色统一到 Noto `#ffd2b1`；展示站 favicon / Header 品牌标切换为 Noto 猪，README / 功能文档 / 音乐与素材记录同步。
- **v2.1.1（2026-12-28）**：应用内更新：设置→起居「检查更新」发现新版本后自动匹配当前平台/架构的 Release 安装包（Windows setup、macOS dmg/zip、Linux AppImage/deb/rpm），经 Electron `net.fetch`（跟随系统代理）流式下载并显示进度、按 `SHA256SUMS.txt` 校验；下载完成后点击「安装」启动安装程序（Windows 以 `/S --updated --force-run` 静默升级并自动重启，macOS 打开 dmg，Linux 打开/定位安装包）；无对应安装包时回退打开下载页。
- **v2.1.0（2026-12-28）**：设置页重排（互动左侧标签、音乐进度并入播放行、起居紧凑卡片、组合并入动作页）、气泡挂载点注册表/内置台词按场景与逐条停用/自定义多场景、喂食默认随机池、WebAudio 叫声预解码与合成音效、跟随键盘跺脚两档样式、顶部快捷音乐支持全局媒体键、圆环鼠标离开自动关闭、光环蹦跳防裁剪、连跳/节拍衔接与《邦友的酒》节奏修复、设置面板拆分 `core/`+`pages/`、Linux `.rpm` 打包目标与展示站文案/版式升级。
- **v2.0.0（2026-12-28）**：新增饰品系统（光环/小翅膀/墨镜/围巾/吉他）、喷火与猪叫长按玩法、金太阳「太阳」动作、18 首曲库（含《春日影》、Max Verstappen 起播彩蛋、《皇后大道东》伴奏时间戳歌词）、Fluent Emoji 3D 随包素材、三档碎屏冲撞、设置页试玩/喂食不关闭与 GitHub 检查更新、天然音乐律动与 T-0081 蹦跳卡帧根治、Svelte 展示站上线。
- **v1.0.0（2026-12-27）**：完成性能与占用大幅优化（待机 CPU −72.6%、WS −38.9%、Private −31.3%）、右键圆环屏幕边缘钳位、macOS/Linux 跨平台适配与 GitHub Actions CI/Release 自动发版。
- **核心功能迭代（2026-12-26 ~ 2026-12-27）**：基础透明置顶桌宠 → 动作归一化与平涂矢量重绘 → 环形菜单与「群友的猪圈」设置 → 动作组合编排与侧边停靠探头 → 昼夜月相与浅深主题 → 长按多模式（含真猪飞行/冲撞）→ 成长值/称号铭牌 → 拖拽投喂 → 随机待机 → 气泡文字与自合成叫声 → 音乐库、节拍律动、音符哼唱与耳机模式 → `ram` 拱一下取代 `turn` 鼓劲、`tap` 保持程序化前顶。
