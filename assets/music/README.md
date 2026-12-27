# 内置音乐来源与处理

本目录收录 9 首内置示例曲目，供「群友」桌面宠物个人非商业使用。音频版权归各原作者、演奏者与权利人所有；**不授予商业使用许可**。详见 [`../../ASSETS-LICENSE.md`](../../ASSETS-LICENSE.md)。

| 文件 | 标题 / 作者 | 时长 | 来源 |
|---|---|---|---|
| `yun-genshin.mp3` | 云原神 / 鹿喑、多多poi | 0:47.78 | Bilibili [BV1ic411D7xo](https://www.bilibili.com/video/BV1ic411D7xo)（《云·原神》动画短片——第二篇，UP 主：派蒙的素材笔记本） |
| `bangyou-de-jiu.mp3` | 邦友的酒 / 活跃黑江乐、弦卷心 | 2:43.12 | Bilibili [BV19iHk6PEmh](https://www.bilibili.com/video/BV19iHk6PEmh)（《邦友的酒》，UP 主：音乐老友；原曲：李晓杰《朋友的酒》） |
| `chopin-nocturne-op9-no2.mp3` | 降E大调夜曲 Op.9 No.2 / 肖邦 · Rousseau | 4:27.84 | Bilibili [BV1hW411D7RQ](https://www.bilibili.com/video/BV1hW411D7RQ)（【特效钢琴】肖邦 Nocturne Op.9 No.2，UP 主：指间蒹葭落；作曲：肖邦，演奏：Rousseau） |
| `never-gonna-give-you-up.mp3` | Never Gonna Give You Up / Rick Astley | 3:31.02 | Bilibili [BV1sg4y1G7ZU](https://www.bilibili.com/video/BV1sg4y1G7ZU)（【Hi-Res】百万级装备试听，UP 主：JLRS日落fm；原曲：Rick Astley《Never Gonna Give You Up》） |
| `see-you-again.mp3` | See You Again / Wiz Khalifa、Charlie Puth | 3:45.80 | Bilibili [BV1VL411w7oD](https://www.bilibili.com/video/BV1VL411w7oD)（《See You Again》，UP 主：童童音乐；原曲：Wiz Khalifa feat. Charlie Puth） |
| `kuxing-dongnanshan-2x.mp3` | 苦行东南山（2倍速版） / 殷正洋 | 1:45.84 | Bilibili [BV1MNy3BREsm](https://www.bilibili.com/video/BV1MNy3BREsm)（《東南苦行山》×2倍速，UP 主：黄豆ケーキ；原曲：殷正洋《东南苦行山》，词曲：陈云山） |
| `hengshan-wanping.mp3` | 衡山路宛平路 / ChiliChill | 3:54.10 | Bilibili [BV1kzLf6yEBz](https://www.bilibili.com/video/BV1kzLf6yEBz)（【Hi-Res无损】ChiliChill乐团《衡山路宛平路》，UP 主：上岸音乐馆；词曲/原唱：ChiliChill，官方 MV：[BV1AM4m117HK](https://www.bilibili.com/video/BV1AM4m117HK)） |
| `peterparker69-music.mp3` | music / Peterparker69、Jeter | 2:17.00 | Bilibili [BV1DHkCBLE6B](https://www.bilibili.com/video/BV1DHkCBLE6B)（《yo,》全专中文字幕，UP 主：DJ_Renfro；会员章节 `music` 0:00–2:17；专辑《yo,》2025-07-31，词曲/制作：Peterparker69 & Jeter） |
| `queen-road-east-instrumental.mp3` | 皇后大道东（伴奏） / 罗大佑 | 3:55.30 | Bilibili [BV1QZj66CEpg](https://www.bilibili.com/video/BV1QZj66CEpg)（《皇后大道》宝丽金唱片无损伴奏，UP 主：酱洒；原曲：罗大佑《皇后大道东》） |

## 处理记录（2026-12-27）

- 全部曲目仅下载**音频流**（`yt-dlp -f 30280/30232/30216`，m4a AAC），不下载/不保存视频；再用 ffmpeg 转码为 MP3 192 kbps（`libmp3lame`）写入 title/artist 标签；源视频与源音频未入库、未修改。
- `yun-genshin.mp3`：原流 62.08s，开头 9.56s、结尾约 4.7s 为静音，裁取 9.56s–57.34s 并加 40ms 淡入 / 180ms 淡出。
- `bangyou-de-jiu.mp3`：原流 163.12s，完整保留。
- `chopin-nocturne-op9-no2.mp3`：原流 296.45s，开头约 5.2s 为静音、结尾含约 17s 静音/掌声，裁取 5.16s–273.0s 并加 50ms 淡入 / 250ms 淡出。
- `never-gonna-give-you-up.mp3`：原流 218.30s（AAC ≈268 kbps @48k），开头 5.07s、结尾 2.37s 为静音，裁取 4.98s–216.0s 并加 50ms 淡入 / 250ms 淡出。
- `see-you-again.mp3`：原流 229.65s（AAC ≈129 kbps @44.1k），结尾 3.1s 静音，裁取 0s–225.8s 并加 40ms 淡入 / 350ms 淡出。
- `kuxing-dongnanshan-2x.mp3`：原流 117.84s（源上传仅 63 kbps AAC @44.1k，已是该视频最高音质，转码不提升音质）；按主人要求从**二倍速版本的 12.0s** 开始播放，裁取 2 倍速原片 12.0s–117.84s 并加 40ms 淡入 / 250ms 淡出（成片 105.84s）。
- `hengshan-wanping.mp3`：原流 237.74s（AAC ≈168 kbps @48k），开头 1.03s、结尾 2.8s 为静音，裁取 1.0s–235.1s 并加 40ms 淡入 / 400ms 淡出（不用 4:54 官方 MV 是因其含约 1 分钟剧情头尾；选 3:58 的 Hi-Res 音频投稿）。
- `peterparker69-music.mp3`：原流为《yo,》全专 26:02（AAC 192 kbps @48k），按上传者章节切出第 1 首 `music`（0:00–2:17）并加 20ms 淡入 / 350ms 淡出。
- `queen-road-east-instrumental.mp3`：原流 241.14s（AAC ≈128 kbps @44.1k），开头 1.7s、结尾约 4s 为静音/底噪，裁取 1.70s–237.0s 并加 40ms 淡入 / 350ms 淡出（成片 235.30s；仅下载音频流，不含视频）。
- 如需再生成：下载源流后运行 `ffmpeg -i <m4a> -codec:a libmp3lame -b:a 192k ...`；裁切/淡入淡出参数如上。

## 版权与移除

- 仅作个人桌面宠物功能中的非商业播放演示；请勿转售、付费分发、用于商业产品/服务或再打包公开发布。
- 肖邦《降E大调夜曲 Op.9 No.2》作品本身已进入公有领域；本文件收录的是上述录音/视频的音轨，录音版权仍归其权利人。
- 若你是权利人并希望更正署名或移除对应文件，请通过仓库 Issue 联系。
