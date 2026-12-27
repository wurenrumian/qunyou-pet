# 内置音乐来源与处理

本目录收录 3 首内置示例曲目，供「群友」桌面宠物个人非商业使用。音频版权归各原作者、演奏者与权利人所有；**不授予商业使用许可**。详见 [`../../ASSETS-LICENSE.md`](../../ASSETS-LICENSE.md)。

| 文件 | 标题 / 作者 | 时长 | 来源 |
|---|---|---|---|
| `yun-genshin.mp3` | 云原神 / 鹿喑、多多poi | 0:47.78 | Bilibili [BV1ic411D7xo](https://www.bilibili.com/video/BV1ic411D7xo)（《云·原神》动画短片——第二篇，UP 主：派蒙的素材笔记本） |
| `bangyou-de-jiu.mp3` | 邦友的酒 / 活跃黑江乐、弦卷心 | 2:43.12 | Bilibili [BV19iHk6PEmh](https://www.bilibili.com/video/BV19iHk6PEmh)（《邦友的酒》，UP 主：音乐老友；原曲：李晓杰《朋友的酒》） |
| `chopin-nocturne-op9-no2.mp3` | 降E大调夜曲 Op.9 No.2 / 肖邦 · Rousseau | 4:27.84 | Bilibili [BV1hW411D7RQ](https://www.bilibili.com/video/BV1hW411D7RQ)（【特效钢琴】肖邦 Nocturne Op.9 No.2，UP 主：指间蒹葭落；作曲：肖邦，演奏：Rousseau） |

## 处理记录（2026-12-27）

- 通过 `yt-dlp` 从上述 B 站页面下载音频流 `30280`（m4a AAC），再用 ffmpeg 转码为 MP3 192 kbps（`libmp3lame`）；源视频与源音频未入库、未修改。
- `yun-genshin.mp3`：原流 62.08s，开头 9.56s、结尾约 4.7s 为静音，裁取 9.56s–57.34s 并加 40ms 淡入 / 180ms 淡出。
- `bangyou-de-jiu.mp3`：原流 163.12s，完整保留。
- `chopin-nocturne-op9-no2.mp3`：原流 296.45s，开头约 5.2s 为静音、结尾含约 17s 静音/掌声，裁取 5.16s–273.0s 并加 50ms 淡入 / 250ms 淡出。
- 如需再生成：下载源流后运行对应 `ffmpeg -i <m4a> -codec:a libmp3lame -b:a 192k ...`；裁切参数如上。

## 版权与移除

- 仅作个人桌面宠物功能中的非商业播放演示；请勿转售、付费分发、用于商业产品/服务或再打包公开发布。
- 肖邦《降E大调夜曲 Op.9 No.2》作品本身已进入公有领域；本文件收录的是上述录音/视频的音轨，录音版权仍归其权利人。
- 若你是权利人并希望更正署名或移除对应文件，请通过仓库 Issue 联系。
