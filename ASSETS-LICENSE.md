# 素材与版权声明（不授予商业使用许可）

本文件是仓库根目录 [`LICENSE`](./LICENSE) 的补充说明，专门约束 `assets/` 下的图片、动图、图标与内联猪形象等素材。

## 1. 项目源码与文档

源码、脚本与文档采用 **PolyForm Noncommercial License 1.0.0**（见 [`LICENSE`](./LICENSE)）：
允许个人学习、业余爱好、研究与非商业组织使用；**不允许商业使用**（包括售卖、付费产品/服务、商业分发、以商业为目的的二次开发等）。再分发时须附带 `LICENSE` 全文与 Required Notice。

## 2. `assets/` 下的表情包/动图素材

- `assets/voice/` 下的小猪叫声为本项目用合成脚本从零生成的原创音效（非第三方录音、非语音合成输出），随项目按 PolyForm Noncommercial License 1.0.0 使用（见 [`assets/voice/README.md`](./assets/voice/README.md)）。
- 除第 3 条列出的 Noto Emoji 文件外，`assets/` 下的猪主题 GIF/WebP 素材（`roll-pig.gif`、`revive-pig.webp`、`fall-pig.webp`、`wiggle-pig.webp`、`stroll-pig.webp`、`side-pig.webp`、`dead-pig.webp`、`dance-pig.webp`、`ram-pig.webp`、`toss-pig.webp`、`hang-pig.webp`；原 `angry-pig.webp`、`duo-pig.webp`、`turn-pig.webp` 已移除）以及 `assets/pending-stickers/` 里的候选原件与转码源（含 `desk-ram-pig.gif`、`desk-toss-hang.gif` 与 2026-12-28 新增的 `生气猪.gif`、`吊猪.gif`、`猪溜达.gif` 原件拷贝）、`assets/music/` 下的内置示例曲目（来源与裁剪记录见 [`assets/music/README.md`](./assets/music/README.md)）：
  - 版权归各自原作者/权利人所有；本项目仅收录用于**个人、非商业**的本地桌面宠物演示与学习。
  - **不授予任何商业使用许可**；请勿转售、付费分发、用于商业产品/广告/服务，或将其作为素材包再次公开发布/商用。
  - 本项目对上述素材不主张所有权；如你是权利人并希望更正署名或移除，请通过仓库 Issue 联系，我们会尽快处理。
- `assets/music/gongxi-facai.mp3`（刘德华《恭喜发财》）与其余内置示例曲目同口径：仅作个人非商业本地演示，版权归原作者、演唱者与权利人所有，不授予商业使用许可；来源与处理记录见 [`assets/music/README.md`](./assets/music/README.md)。
- `assets/music/queen-road-east.mp3`（罗大佑、蒋志光《皇后大道东》原版人声）、`assets/music/chopin-fantaisie-impromptu.mp3`（肖邦《幻想即兴曲 Op.66》，Rousseau 钢琴演奏录音）、`assets/music/chopin-minute-waltz.mp3`（肖邦《小狗圆舞曲 Op.64 No.1》，Rousseau 钢琴演奏录音）同口径：肖邦乐曲作品本身属公有领域，上述录音/视频音轨版权仍归各自原作者、演奏者与权利人所有，仅作个人非商业本地演示，不授予商业使用许可；来源与处理记录见 [`assets/music/README.md`](./assets/music/README.md)。

## 3. Noto Emoji（例外保留 Apache-2.0）

- `assets/pig-side.svg` 与 `src/renderer/index.html` 内联的基础侧身猪图形来自 [googlefonts/noto-emoji](https://github.com/googlefonts/noto-emoji) 的 `2D/svg/emoji_u1f416.svg`（Copyright 2013 Google, Inc.），该部分仍按 **Apache License 2.0** 授权（见上游 `2D/svg/LICENSE`）；仅在其上叠加的闭眼睑与项目脚本不改变上游文件的 Apache-2.0 授权。
- Noto Emoji 字体按 **SIL Open Font License 1.1** 授权（本项目未打包字体文件）。
- Apache-2.0 允许商业使用，因此**无法也不应**对 Noto 原图本身施加非商业限制；商业使用前请自行核对上游许可与署名要求。
- 项目生成的 `tray.png`、`build/icon.png`、`build/icon.ico` 由上述 Noto SVG 渲染而来：其中 Noto 图形部分仍遵循 Apache-2.0；本项目新增的改绘是否可用于商业场景，不构成对第三方原图授权的豁免。

## 4. Microsoft Fluent Emoji 3D（MIT）

- `assets/emoji/` 下的 `fire.png`、`candle.png`、`hand_splayed.png`、`loudly_crying.png` 取自 [microsoft/fluentui-emoji](https://github.com/microsoft/fluentui-emoji) 的 3D 素材（`assets/Fire/3D/fire_3d.png`、`assets/Candle/3D/candle_3d.png`、`assets/Hand with fingers splayed/3D/hand_with_fingers_splayed_3d.png`、`assets/Loudly crying face/3D/loudly_crying_face_3d.png`）。
- 该部分按 **MIT License** 授权（Copyright (c) Microsoft Corporation）；完整许可与来源清单见 [`assets/emoji/README.md`](./assets/emoji/README.md)。MIT 许可允许再分发与使用，须保留版权与许可声明。
- 其余界面/气泡 emoji 不随包，由操作系统 emoji 字体渲染，不涉及本项目再分发。

## 5. 其他

- `assets/music/queen-road-east-instrumental.lrc` 与 `src/shared/lyrics.ts` 中的《皇后大道东》歌词原文（词：林夕，曲/原唱：罗大佑、蒋志光等）版权归原作者及权利人所有，仅作个人非商业播放演示，不授予商业使用许可。
- README 列出的 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 仅作实现思路参考（其自身为 MIT），未复制其代码与素材。
- 本说明不构成法律意见；如用于商业发行，请替换全部第三方表情包素材并自行取得相应授权。
