# 气泡触发点（Bubble Mounts）参考

> 适用版本：`main`（`178c498` 之后）。
> 单一事实来源：`src/shared/bubble.ts` 的 `BUBBLE_MOUNTS` / `BUBBLE_MOUNT_IDS`。
> 渲染与触发：`src/renderer/bubble-voice.ts`、`src/renderer/renderer.ts`。
> 面板 UI：`src/panel/pages/interact.ts`（互动页 → 气泡 / 内置台词 / 自定义台词）。

## 1. 触发点总览

共 **15** 个触发点（mount），其中 **14** 个支持追加自定义台词；`roll` 为固定台词、不可自定义。

| id | 名称 | 触发时机（代码位置） | 内置条数 | 可自定义 | 必出（不看概率） | 冷却 | 备注 |
|---|---|---|---:|---|---|---|---|
| `click` | 点击 | 点击小猪 / `renderer.ts` `trigger('click')` | 8 | 是 | 否 | — | 最常用交互场景 |
| `feed` | 投喂 | 喂普通食物（含拖拽喂食） | 4 | 是 | 否 | — | 另有拖拽喂食子池：`text` 3 条、`image` 3 条（`variants`） |
| `action` | 动作 | 播放动作 / 圆环菜单动作 / 连招 | 3 | 是 | 否 | — | — |
| `longPress` | 长按 | 长按蓄力（`squeal`、`purple` 模式除外） | 5 | 是 | 否 | — | 松手/蓄力过程触发 |
| `drag` | 拖拽 | 拖动小猪 | 3 | 是 | 否 | — | — |
| `walk` | 跑动 | 散步 / 走动 | 1 | 是 | 否 | — | 内置只有「Let's GO」 |
| `idle` | 空闲 | 长时间空闲随机事件 | 3 | 是 | 否 | 90 秒 | 节流 |
| `keyboard` | 敲键 | 检测到键盘敲击 | 3 | 是 | 否 | 180 秒 | 节流 |
| `wake` | 起床 | 从睡眠醒来 | 2 | 是 | **是** | — | 必出 |
| `accessory` | 换装 | 切换 / 随机饰品 | 4 | 是 | 否 | 30 秒 | 当前含「有人想要帽子吗？我这里可以批发哦」 |
| `music` | 切歌 | 切歌 / 随机切歌 | 3 | 是 | 否 | 45 秒 | — |
| `roll` | 翻身 | 翻身动作（如《你从丹东来》等） | 1 | **否** | 否 | — | 固定「我从山中来」 |
| `levelUp` | 升级 | 等级提升 | 2 | 是 | **是** | — | 必出 |
| `sleep` | 睡觉 | 进入睡眠 | 3 | 是 | **是** | — | 必出 |
| `sun` | 太阳 | 太阳动作 / 相关彩蛋 | 1 | 是 | **是** | — | 必出 |

**内置台词总计**：46 条基础池 + 6 条拖拽喂食子池（text 3 + image 3）= **52 条**。

## 2. 各触发点内置台词

- **`click`（8）**
  1. 别戳啦，再戳要生气了！
  2. 群友你好呀！
  3. 干嘛呀，群友？
  4. 哼哼，摸鱼中~
  5. kskbl? zdjd?
  6. 全民制作人们，大家好
  7. 我证明了ABC猜想，只是这里地方太小，写不下
  8. 你和AI比起来，不也是猪吗
- **`feed`（4 + 6 拖拽子池）**
  - 普通：谢谢投喂，真好吃！/ 啊呜一口，好香！/ 还有吗？再来点！/ 没胖，真没胖
  - 拖拽喂文字 `feed:text`：这段话我嚼碎啦，真香！/ 文字配点心，味道不错~ / 咕噜吞下去，长知识了！
  - 拖拽喂图片 `feed:image`：这张图好有嚼劲！/ 啊呜吃掉一张好图！/ 画风很下饭，再来一张~
- **`action`（3）**：看我给你表演一个！/ 群友看好了！/ 这波操作不错吧？
- **`longPress`（5）**：蓄力中，别松手哦！/ 准备放大招！/ 再按一会儿…… / 要爆啦要爆啦！/ 你才是挑战者
- **`drag`（3）**：放我下来啦！/ 别拽我，头晕！/ 轻点轻点！
- **`walk`（1）**：Let's GO
- **`idle`（3）**：好无聊呀，谁来陪陪我…… / 摸鱼时间到~ / 群友都去忙了吗？
- **`keyboard`（3）**：打字这么快，在写什么呢？/ 键盘要冒烟啦！/ 带我一个，我也来敲两下~
- **`wake`（2）**：唔……睡醒啦！/ 伸个懒腰，继续摸鱼~
- **`accessory`（4）**：换好新装扮啦！/ 这套好看吗？/ 镜子镜子，谁是最可爱的猪？/ 有人想要帽子吗？我这里可以批发哦
- **`music`（3）**：下一首！/ 这首我喜欢~ / 换台换台~
- **`roll`（1，不可自定义）**：我从山中来
- **`levelUp`（2）**：升级啦！我又变强了！/ 称号换了，看到没？
- **`sleep`（3）**：好困呀，晚安…… / 先睡一会儿，别吵我。/ 梦中也要摸鱼……
- **`sun`（1）**：太阳升起来啦！

## 3. 不走 `BUBBLE_MOUNTS` 的固定气泡 / 特殊气泡

这些由代码直接调用 `bubbleVoice.showSpecialLine(...)` 或专门提示，不属于可配置触发点：

| 场景 | 文本 | 代码位置 |
|---|---|---|
| 隐藏等级修改器解锁 | 「好像解锁了什么…」 | `src/renderer/renderer.ts`（`showSpecialLine(..., 'milestone')`） |
| 歌曲歌词气泡 | 《皇后大道东》等 52 句繁体歌词时间戳气泡 | `src/shared/lyrics.ts` + `renderer.ts` |
| 《春日影》彩蛋 | `なんで「春日影」やったの！？` | `src/renderer/renderer.ts`（`HARUHIKAGE_LINE`） |
| 里程碑解锁新曲目 | `解锁新曲目：《…》！` | `src/main/main.ts` `syncTracksForCurrentLevel`（面板打开为 toast，否则预览气泡） |
| 气泡预览 / 自定义称号显示等 | 用户输入或当前称号 | `panel`/`renderer` 预览逻辑 |

## 4. 自定义台词规则

- 来源常量：`BUBBLE_LINES_MAX = 24`、`BUBBLE_LINE_MAX_LENGTH = 24`（`src/shared/bubble.ts`）。
- 每条自定义台词：去首尾空白、非空、≤24 字；最多同时保留 24 条（`normalizeCustomBubbleLines`，按输入顺序截断去重）。
- 每条自定义台词可选择挂载到哪些 `mount`（仅 `allowCustom=true` 的 14 个可选）；「全部场景」会映射到这 14 个。
- 内置台词可按**单条**停用（`disabledBuiltinLines`，key 为 `${mount}|${pool}|${text}`），也可按 **mount 整组**停用内置池（`disabledMounts`）；所有内置台词被停用后该 mount 不再出内置气泡。
- `alwaysShow=true` 的里程碑 mount（`wake` / `levelUp` / `sleep` / `sun`）在气泡总开关开启时必定显示，不受概率开关影响；带 `cooldownMs` 的 mount 仅对日常高频事件节流，不影响必出事件。
- 气泡总开关、概率、自定义台词与内置台词启停在设置页 → 互动 → 气泡中管理。

## 5. 新增触发点 / 新增台词要改哪里

### 加一条台词（已有触发点）
1. 在 `src/shared/bubble.ts` 的 `BUBBLE_MOUNTS.<id>.builtinLines` 添加（拖拽喂食子池加在 `DRAG_FEED_BUBBLE_LINES.text/image`）。
2. 面板内置台词列表、启停 key、计数会自动从 `BUILTIN_BUBBLE_LINE_ENTRIES` 派生，无需手工同步。
3. 验证：`npm run build`，面板内置台词可列出/开关，对应触发时机可抽出新台词。

### 新增一个触发点
1. 在 `src/shared/bubble.ts`：
   - 扩展 `BubbleMountId` 联合类型；
   - 在 `BUBBLE_MOUNTS` 增加 spec（`label`、`alwaysShow`、`allowCustom`、可选 `cooldownMs`、`builtinLines`、可选 `variants`）；
   - 注意：`BUBBLE_MOUNT_IDS`、`CUSTOM_BUBBLE_TRIGGERS`、`ALWAYS_BUBBLE_TRIGGERS`、`BUILTIN_BUBBLE_LINE_ENTRIES`、normalize 函数均自动派生；若 `allowCustom=false` 需评估设置页是否应展示。
2. 在 `src/renderer/renderer.ts`（或触发源所在处）调用 `bubbleVoice?.trigger('新id', variant?, { skipVoice?: boolean })`，并确认事件发生点不重复触发。
3. 如新场景需要专属语音/图标或面板文案，同步 `src/shared/bubble.ts` / `src/panel/pages/interact.ts`。
4. 验证气泡概率/冷却/必出语义、面板列表零滚动（600×720 浅/深）、缓存与旧存档兼容。
