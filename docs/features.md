# 功能与规则说明

本文档收录「群友 (qunyou-pet)」各玩法模块的具体参数、交互规则、公式与持久化字段，作为 [`README.md`](../README.md) 的参考附册。

## 1. 动作清单与默认圆环

### 1.1 默认圆环（7 项）

- 固定项：`睡觉 / 起床`、`设置`（动作库另含 `退出` 入口，用户可自由配置）。
- 默认勾选动作（`DEFAULT_MENU_ACTIONS`）：**蹦迪1**（`dance`）、**拱一下**（`ram`）、**翻身**（`roll`）、**旋转**（`spin`）、**奔跑**（`wiggle`）。
- 合计上限：**10 项**（小猪动作 + 内置宏 + 自定义组合共享配额，`menuActions.length >= 1`）。

### 1.2 全量小猪动作（`PET_ACTIONS`，21 项）

| ID | 名称 | 类型 / 素材 | 基准时长 | 轮数 (1–6) | 说明 |
| --- | --- | --- | --- | --- | --- |
| `bounce` | Q 弹 | 程序化 CSS | 640 ms | — | 左键单击触发；不进入圆环选择器 |
| `dance` | 蹦迪1 | 程序化 CSS | 6500 ms | 是 | 左右跳 + 摇摆 + `hue-rotate` 彩虹循环，再双击或点圆环可停 |
| `dance2` | 蹦迪2 | `assets/dance-pig.webp` | 2600 ms | 是 | 10 帧 × 20 ms 极快彩虹循环（13 轮），结束后回待机 |
| `roll` | 翻身 | `assets/roll-pig.gif` | 3300 ms | 是 | 原 `可爱猪翻身.gif`（512×512，CSS 缩至 188px 框） |
| `spin` | 旋转 | 程序化 CSS | 780 ms（停 800） | 是 | 绕猪自身中心（`50.4% 53.1%`）顺时针纯旋转 360°，中段缩 0.9 防裁切 |
| `spinReverse` | 反向旋转 | 程序化 CSS | 780 ms（停 800） | 是 | 同中心逆时针纯旋转 360° |
| `hop` | 蹦跳 | 程序化 WAAPI | 900 ms | 是 | 下蹲压缩 → 起跳拉伸 → 腾空 → 落地压扁 → 回弹，影子同步 |
| `heart` | 红心 | 程序化 SVG/DOM | 2000 ms | 是 | 见「红心反馈」；可设眼冒红心 / 周身飘心 / 随机与 4–24 颗；动作本身每轮同时蹦跳两下（`2 × 900 ms`），组合爱心粒子不触发蹦跳 |
| `sun` | 太阳 | 程序化滤色 + 全屏 overlay | 3200 ms | 否 | 戴墨镜的纯金神猪 + 暖光柔晕浮起，台下两排 🙌 在 😭 上方的感恩观众；气泡必显「太阳升起来啦！」 |
| `shake` | 定向抖 | 程序化 WAAPI | 900 ms | 是 | 沿面朝方向 `(0.82, 0.57)` 前后高频抖动（镜像同步翻转） |
| `tap` | 点击 | 程序化 WAAPI | 400 ms | 是 | 前顶 10.5 px + 前倾 3.2° + 回弹；跟随鼠标点击、贴㊗️、双击随机池复用 |
| `ram` | 拱一下 | `assets/ram-pig.webp` | 300 ms | 是 | 15 帧 × 20 ms「生气猪」高清版（去底单猪、镜像朝左、平涂对齐待机），首尾帧像素一致 |
| `toss` | 顶飞 | `assets/toss-pig.webp` | 1400 ms（−100 停） | 是 | 29 帧双猪顶飞，每轮停在回帧前 100 ms 的站定帧避免闪回双猪 |
| `hang` | 吊着 | `assets/hang-pig.webp` | 3000 ms（−100 停） | 是 | 源 75 帧 × 40 ms 吊绳晃（同帧合并为 74 帧，高帧率高清版），白边已改成邻近实体色并软化 alpha，绳顶贴画布上缘 |
| `tremble` | 蓄力抖 | 程序化 WAAPI | 1100 ms | 是 | 伪随机 2D 抖动，80% 处蓄到峰值后回落 |
| `wiggle` | 奔跑 | `assets/wiggle-pig.webp` | 1250 ms | 是 | 10 帧 0.666s 交替抬腿小跑，肤色已调亮对齐待机 `#ffd2b1` |
| `stroll` | 溜达 | `assets/stroll-pig.webp` | 1580 ms（−100 停） | 是 | 19 帧 × 80/90 ms 慢速溜达（奔跑慢速高清版），去底平涂并套用同一肤色提亮公式对齐待机 `#ffd2b1` |
| `side` | 畏缩 | `assets/side-pig.webp` | 510 ms | 是 | 9 帧 0.60s 缩身蠕动→抬头站起（已镜像朝左） |
| `revive` | 复活 | `assets/revive-pig.webp` | 1080 ms | 是 | 18 帧 1.20s 灰猪仰躺→翻身坐起→变粉站立 |
| `fall` | 倒地 | `assets/fall-pig.webp` | 700 ms | 是 | 12 帧 0.80s 粉猪歪倒灰猪，到点自动衔接持续态 `dead` |
| `dead` | 阵亡 | `assets/dead-pig.webp` | 持续态 | 否 | 2 帧循环灰猪仰躺，点击/睡觉/任意其他动作可解除 |

> `bounce` 不在 `MENU_SELECTABLE_ACTIONS`（共 20 项）。`dead` 为持续态，`sun` 不参与轮数；`bounce`/`sun`/`dead` 不在 `ROUND_ACTION_IDS`（共 18 项）。
> 旧版本已删除的动作：`angry`（生气）、`turn`（鼓劲）、`duo`（双猪）；`hang`（吊着）已用新高帧率素材恢复。读入旧 `state.json` 时 `angry`/`turn` 自动迁移为 `ram`。

### 1.3 内置宏与组合编排

- **4 个内置宏**（`BUILTIN_MACRO_IDS`）：`charge`（蓄力爆猪）、`feed`（投喂，复用 `feedFood`）、`lockScreen`（猪猪锁屏开关）、`duel`（进入猪圈：打开猪圈窗，圆环点击后即关闭圆环）。
- **圆环表情项**（`expr:<ExpressionId>`）：任意表情预设可像宏一样放入圆环（动作页「放进圆环」新增「表情」分区，计入 10 项上限）；选中后点圆环即按当前持续时间展示该表情（绕过自动表情总开关，睡眠时忽略）。持久化在 `menuMacros`。
- **自定义组合**（`combos`）：最多 **12 个**，每个最多 **12 步**，名称最多 24 字。步骤支持小猪动作、蓄力、投喂（具体食物或随机）、锁屏开关与停顿步 `wait`（500–5000 ms），并可附带并发附加效果 `extras`：粒子 `fx`（`hearts` / `burst`，≤2）、表情 `expression`（≤1）、气泡 `bubble`（挂载点或自定义台词，≤1）、音效 `sound`（≤1），总计 ≤5；旧版单粒子字段 `effect` 读入时自动迁入 `extras`。
- **执行与中断**：由 `src/renderer/actions.ts` 的 `BaseAction` / `CompositeAction` 驱动，主进程 `resolveMacroSteps` 解析后经 `run-steps` 下发；点击、拖拽、新动作或菜单都会立即中止当前序列并清理状态。

## 2. 长按 17 种玩法

按住猪身 **≥260 ms** 进入长按态（此前移动超过 5 px 仍判定为拖动窗口）。除 `burst` 外，按住移动时会在全屏特效 overlay 绘制渐变虚线 + 燕尾瞄准箭头（指针离猪过近时不自动伸长）；移出猪身时主进程调用 `setAiming(true)` 保持交互避免丢失指针捕获。

| 模式 ID | 名称 | 蓄力表现 | 松手效果 |
| --- | --- | --- | --- |
| `burst` | 蓄力爆猪 | `#breathe` 随 `--charge` 脚底锚定放大至 `1.16×` + 柔边暖光晕 + 高频抖动（1450 ms 满蓄自动触发，无进度条、无箭头） | 预热 overlay 即刻爆出 32–44 只 24–84 px 小猪 + 按比例混入的 36–68 px 食物；四模式 `random/all/forward/fountain`，边界 `fall/bounce` |
| `sonic` | 旋转冲撞 | 绕自身中心加速旋转（角速度曲线见 `src/shared/sonic.ts`）+ 青色光环 | **真猪窗口本体**飞出（初速随蓄力与瞄准距离耦合，上限 3200 px/s），叠加重力与四边反弹；`sonic-fx.ts` 60fps Canvas 绘制青蓝 Spin-Dash 能量球、弯弧彗星光带与撞墙冲击波火花 + WebAudio 涡轮/弹射音效（墙体/地面碰撞音效由真实碰撞帧逐次触发，非固定预排程；低能量微弹跳不触发；时长随 `sonicDurationMs`，音效同步），结束后平滑滑回原位（不改 `state.json` 位置） |
| `laser` | 镭射眼 | 双眼红光随 `--charge` 增亮 | `laser-fx.ts` 60fps Canvas 双束白核猩红等离子束汇聚于目标点，配眼光、轻微灼烧斑与少量飞溅火星 + 灼烧合成音效（已精简：无电丝/脉冲珠/裂纹熔坑/余烬；时长随 `laserDurationMs`，音效同步） |
| `ram` | 碎屏冲撞 | 震动蓄力 | **真猪窗口本体**高速冲刺至落点并弹回抖动（应用内震屏），`ram-fx.ts` 60fps Canvas 触发动漫冲击帧、程序化钢化玻璃裂网、棱镜高光与 3D 翻滚飞溅碎片 + 重击碎屏合成音效，随后滑回原位 |
| `blessing` | 贴㊗️ | 抖动蓄力 | 小猪播放 `tap` 动作，无框大号 ㊗️ emoji（canvas 墨迹精确居中）沿抛物线投掷并贴住落点后淡出 |
| `herd` | 猪群洪水 | 震动蓄力 | 4 列错位纵队（约 0.30U 同屏宽度）成波涌过，蹄后实时生成尘烟 |
| `walk` | 走过去 | 无光环、无抖动，仅瞄准 | 真猪窗口用散步 waddle 动画直线走到指针落点并保存位置（距猪 ≤26 px 不兜底远走） |
| `fire` | 红蜡烛 | 猪嘴举起红色 🕯️ | 离线 DOM 粒子：🕯️ + 随包 emoji 🔥 从烛芯喷出，散布并减速停在落点周围淡出（无音效） |
| `firebreath` | 喷火 | 猪嘴举起 🕯️（约 27% 蓝蜡烛/蓝火） | `fire-fx.ts` 60fps Canvas 体积龙息火焰喷射（热白核心、分层火焰舌、热烟与余烬火星；蓝蜡烛变体释放靛青电浆龙息与闪电弧）+ 火焰合成音效 |
| `squeal` | 猪叫 | 吸气后仰蓄力 + 声波扇面瞄准预览 | `squeal-fx.ts` 60fps Canvas Dota 2 痛苦女王超声波风格多层立体月牙震荡波 + 嘶吼后坐力 + 新合成猪叫声波音效（吸气 + 鼻音猪叫 + 气浪 whoosh，时长随 `squealDurationMs`） |
| `railgun` | 超电磁炮 | 下蹲前倾蓄电姿态 + 矢量街机硬币电弧瞄准预览 | 还原《某科学的超电磁炮》四幕演出：硬币抛起旋转电磁锁定（抛起高度随蓄力 0→1 按 50%→100% 线性缩放）→ `longpress.ts` 60fps Canvas 炽白橙金主炮光束 + 蓝白分叉闪电 + 3D 马赫环 + 命中点电流扩散与炮身侧向电弧 + 后坐力，伴随软限幅硬币叮响、充能嗡鸣与电磁炮击音效（满蓄时长设 `railgunDurationMs`，实际总时长与蓄力 0→1 成正比：满蓄 = 配置值，短蓄下限 0.9 s） |
| `firework` | 放烟花 | 抛物线弹道瞄准 + 八芒星准星 + 小猪仰头点火姿态 | 60fps Canvas 多形态礼花升空绽放（菊花、垂柳、双层牡丹+噼啪裂星及隐藏小猪脸彩蛋）+ 升空哨音/闷响/爆裂合成音效（时长 `fireworkDurationMs`、发数 `fireworkCount`） |
| `sandevistan` | 斯安维斯坦 | 冲刺蓄势姿态 + 赛博瞄准准星 | `sandevistan-fx.ts` 60fps Canvas《赛博朋克：边缘行者》风格四幕演出：七色彩虹光谱残影带 + 故障扫描线 + HUD 角标 + 时停定格与级联消散 + 时停合成音效（时长 `sandevistanDurationMs`） |
| `purple` | 虚式茈 | 强制气泡实时吟唱（`九纲 → 偏光 → 乌与声明 → 表里之间 → 虚式…`）+ 环绕旋转的苍/赫能量球；**未满 100% 松手视为吟唱中断无效** | 满 100% 松手瞬间爆出「**「茈」**」气泡，触发 `purple-fx.ts` 60fps Canvas 苍赫融合奇点 → 虚式茈球体横扫与少量碎石飞溅 + 吟唱/中断/释放合成音效（吟唱时长 `purpleChantMs`、释放时长 `purpleDurationMs`） |
| `meepo` | 群殴（米波） | 蓄力瞄准 + 准备蛛网 | `meepo-fx.ts`：先从真猪尾部抛网网住落点目标 → 真猪跑到站位「忽悠」出 1–5 个分身（默认 3 个，Gopher 白眼门牙可用 `meepoGopherEnabled` 关闭）→ 连环群殴与轮换捕获网，收尾 ≤240 ms 清场；`meepoDurationMs`（1000–3600，默认 2000）、`meepoClones`（1–5，默认 3） |
| `net` | 捕获网 | 平面蛛网瞄准预览 | `net-fx.ts`：正面平面蛛网（10 根径向网丝 + 同心环 + 编织绳边，深色描边 + 暖麻绳双描边）从猪尾约 280 ms 高抛到落点并收网；纯演出不改状态；`netDurationMs`（800–3000，默认 1600） |

另有 `random`：从 `longPressPool`（默认 15 种特效模式全选）随机抽取、尽量不与上次重复，合计 17 种。

### 2.1 可调参数（`longPressTuning`）

| 键名 | 范围（步进） | 默认值 |
| --- | --- | --- |
| `sonicDurationMs` | 800–4000（200） | 2400 |
| `sonicMaxBounces` | 2–16（1） | 8 |
| `sonicGravity` | 0–2400（100） | 600 |
| `laserDurationMs` | 300–1600（100） | 700 |
| `ramCrackMs` | 600–3000（200） | 1800 |
| `blessingHoldMs` | 400–4000（200） | 2200 |
| `herdDurationMs` | 1200–4000（200） | 2600 |
| `herdCount` | 16–60（2） | 42 |
| `fireDurationMs` | 600–3600（200） | 1600（红蜡烛） |
| `firebreathDurationMs` | 600–3600（200） | 1600（喷火） |
| `squealDurationMs` | 500–3000（100） | 1400 |
| `railgunDurationMs` | 1200–4000（200） | 2200（满蓄时长；实际时长与蓄力 0→1 成正比，短蓄下限 0.9 s） |
| `fireworkDurationMs` | 1600–4600（200） | 2800 |
| `fireworkCount` | 1–5（1） | 3 |
| `sandevistanDurationMs` | 1000–3600（200） | 2000 |
| `purpleChantMs` | 1600–4000（200） | 2400 |
| `purpleDurationMs` | 1400–4000（200） | 2400 |

爆猪混入食物支持 `sweet-potato` / `big-sweet-potato` / `corn` / `carrot` / `apple` / `watermelon` 6 种多选（允许全不选 `[]`），比例 `0–100%` 步进 `5%`（默认 `15%`，按 `round(pigs × ratio / 100)` 取整），边框默认 `bounce`。

## 3. 拖拽投喂

将外部选中的文字、网页内容或图片文件拖到小猪**头部区域**松手投喂（代码：`src/renderer/drag-feed.ts`）：

- **命中与反馈**：未镜像时头部在左侧，镜像后自动换至右侧；侧边停靠探头整窗视为头部（投喂时自动展开）。命中椭圆放大覆盖头部与躯干（220px 基准下中心 `(98,112)`、半轴 `82×64`），悬停时凑近高亮并显示「松手喂给小猪」药丸提示（不再显示张嘴遮罩，流口水表情与命中范围同步放大），期间暂停自动行走与空闲随机动作。
- **提取优先级**：本地图片文件（PNG / JPEG / GIF / WebP / BMP / AVIF，≤4 MiB、单边 ≤2048 px、总像素 ≤2048²）> `text/html` 内联 `data:image/...;base64` > `text/plain` > `text/html` 抽取纯文本（剥离 script/style，无文本回退 `<img alt>`）。文字按纯文本渲染，上限 200 字。
- **安全与导航保护**：主进程禁用 `navigateOnDragDrop` 并拦截 `will-navigate` / 新窗口；渲染层对所有 `dragover`/`drop` 调用 `preventDefault()`。拖拽悬停期间经 `IPC.dropHover` 临时解除透明穿透，离开/松手/Esc/失焦立即恢复。
- **进食动画**：按内容哈希稳定映射到 6 种原有食物之一，复用完整进食动画与碎屑轨迹（约 2.94 s），触发文字或图片专属台词；中途任意交互均会立刻取消并清理。

## 4. 侧边停靠探头

- 拖到屏幕左/右边缘 **≤24 px** 松手后，距边松手先平滑滑窗贴边，再保持全尺寸透明窗播放 300 ms 镜像入场动画（`peek-enter`），落位后同帧原子切换为静态探头（0 次 `setBounds` 跳变，消除闪烁）。
- 探头保持正常猪身比例（100% 时 188 px），仅通过边缘裁切盒（默认基准 104×164）露出头部与前半身；支持在「起居」页调节「停靠探头大小」60–120%（相对当前 `petScale`）。
- 点击、按住或右键探头退出停靠，播 300 ms 展开过渡并恢复完整窗口与命中区；展开途中移动会立即让位给拖拽；停靠时全局跟随鼠标点击会让探头前顶一下、跟随键盘敲击会让探头前蹄点地，空闲按随机待机间隔做轻呼吸/探头反应并冒停靠气泡。

## 5. 成长值、等级与称号

核心纯逻辑位于 `src/shared/progression.ts`：

- **XP 曲线**：`Lv.L → L+1` 需 `10 + 2(L - 1)` 成长值；累计 `xpForLevel(L) = (L - 1)(L + 8)`（`petXp` 上限 `1,000,000`）。
- **9 档默认称号**：1–4 小猪仔 / 5–9 小猪历 / 10–19 实习猪 / 20–34 打工猪 / 35–49 老猪历 / 50–64 退休猪 / 65–79 猪管家 / 80–94 圈主 / 95+ 猪神。
- **收益与冷却**（各来源独立冷却，每日上限 **100** 成长值，按本地日历日 `YYYY-MM-DD` 重置）：
  - 点击：`+2`（3 s）
  - 动作 / 组合动作 / 试播：`+3`（5 s）
  - 喂食完整吃完：`+8`（10 s）
  - 长按互动结算：`+5`（12 s）
- **自定义称号**：按 Unicode 码点计 1–12 字符（trim 后拒绝空白、控制、零宽/格式字符），渲染全程使用 `textContent`。
- **悬停铭牌**：待机空闲悬停猪身时在**窗口底部**（`bottom: 2px`）显示 `Lv.X · 称号` 与进度条；110 ms 悬停防误闪（与顶部快捷音乐按钮联动），忙碌态与停靠态自动隐藏。

## 6. 气泡文字与小猪声音

定义位于 `src/shared/bubble.ts`，渲染控制器为 `src/renderer/bubble-voice.ts`：

- **挂载点注册表**：`BUBBLE_MOUNTS` 统一声明 16 个气泡挂载点（`click` 点击、`feed` 投喂、`action` 动作、`longPress` 长按、`drag` 拖拽、`walk` 跑动、`idle` 空闲、`keyboard` 敲键、`wake` 起床、`accessory` 换装、`music` 切歌、`roll` 翻身、`levelUp` 升级、`sleep` 睡觉、`sun` 太阳、`dock` 停靠），带 `alwaysShow` / `allowCustom` / `cooldownMs` / 内置台词集合；`feed` 下含拖拽喂食 `text` / `image` 子变体；`roll` 保持固定专句；`wake` 与升级/睡觉/太阳同属必显里程碑。`keyboard` 复用跟随键盘监听（180 s 冷却，且需 5 s 内连续敲 8 个键才触发一次），`idle` 90 s、`accessory` 30 s、`music` 45 s（切歌时触发）、`dock` 12 s（仅停靠态触发；停靠中点击/键盘/空闲/特殊气泡统一排在停靠窗口内由 `dockBubbleEnabled` 门控）。
- **气泡文字**：默认开启，触发概率可调 **10–100%**（步进 5%，默认 35%）；升级、睡觉、起床与太阳必显。自定义台词 1–24 个用户感知字符（按 grapheme 计数，ZWJ 组合 emoji / 国旗算 1 字；允许 ZWJ、拒绝控制/格式字符）、上限 **24** 条，可挂单个或多个场景标签（缺省 = 全部场景；旧版 `string[]` 自动迁移），开启「混用内置梗」时自定义与内置合并为同一池等概率随机（关闭即纯自定义），防紧邻重复，停留 1.8–4.8 s，最多 3 行，打开菜单/设置自动收起；设置页顶部表单只负责新增，我的台词列表每行独立「试说」按钮，点铅笔在行内原地编辑（保存/取消/Enter 保存/Esc 取消，场景徽章弹层独立编辑）。
- **内置台词局部禁用**：内置词典（113 条，含拖拽喂食变体）可按场景整体停用（`bubbleDisabledMounts`）或逐条停用（`bubbleDisabledLines`，稳定 key 为 `mount|pool|text`）；被停用的内置台词不进入抽取池，自定义台词仍生效；某场景全部停用且无可用自定义台词时不弹气泡。
- **气泡归属**：每次显示记录来源并按优先级 `preview > milestone（升级/睡觉/太阳） > lyric / easterEgg（歌词、春日影） > interaction` 防抢断；停歌/切歌只关闭 `owner === 'lyric'` 的气泡。
- **小猪声音**：双开关 + 统一音量/静音（`0–100`，默认 75，统一曲线 `volumeToGain(v) = (v/100)^1.7`）：**日常叫声** `voiceEnabled` 默认关（8 段本地合成触发叫声，见 [`assets/voice/README.md`](../assets/voice/README.md)）、**特效音效** `sfxEnabled` 默认开（喷火/猪叫声波/超电磁炮/碎屏/激光/烟花/斯安维斯坦/虚式茈合成声、升级提示音、投喂吃完小嗝 `burp.mp3`）。短叫声与 `burp` 通过主进程 IPC `readVoiceAsset` 读取并由 WebAudio 预解码播放（`decodeAudioData`，失败回退 `<audio>`），以活跃 `AudioBufferSourceNode` 计数驱动 `onVoiceStart/onVoiceEnd`，消除连续啃咬的 `pause()` 硬切与 BGM 闪避计数抖动；另含合成 SFX（升级 C–E–G–C 琶音、喷火带通噪声+爆裂点）与里程碑播放保护（升级叫声不被普通触发 450 ms 后硬打断）。

## 7. 音乐播放、耳机与音符哼唱

定义位于 `src/shared/music.ts`，主进程控制器 `src/main/music.ts`：

- **25 首内置曲目**：云原神、邦友的酒、降E大调夜曲 Op.9 No.2、Never Gonna Give You Up、See You Again、苦行东南山（2倍速版）、衡山路宛平路、music、皇后大道东（伴奏）、欢乐斗地主、33 Max Verstappen、You Got to Move、Freebird (Solo)、海百合海底谭、赌神、Animal (deadmau5 Remix)、YMCA、春日影、only my railgun、你从丹东来、**I Really Want to Stay at Your House**（赛博朋克：边缘行者，125.00 BPM）、**恭喜发财**（刘德华，132 BPM）、**皇后大道东**（罗大佑 / 蒋志光，Lv.10 静默解锁）、**幻想即兴曲 Op.66（英雄）**（肖邦，Lv.35 静默解锁）、**小狗圆舞曲 Op.64 No.1**（肖邦，Lv.95 静默解锁）。来源与裁切见 [`assets/music/README.md`](../assets/music/README.md)。
- **播放架构**：主进程维护状态源，常驻宠物渲染层的单个 `<audio>` 实际播放；关闭设置面板或隐藏到托盘不中断播放，启动时不自动播放。
- **自然律动、踩点 Q 弹与前蹄编舞**：全部曲目带实测 `rhythm`（BPM/拍周期/首拍偏移），`src/renderer/rhythm.ts` 按拍驱动 `#sway` 与 `#shadow` 轻柔摇摆；《邦友的酒》为 **129.95 BPM / 461.7 ms / 86 ms** 的踩点 Q 弹；`src/renderer/music-hooves.ts` 为《Never Gonna Give You Up》驱动踩拍双蹄点踏，为《YMCA》驱动交替+双蹄同步跺脚模仿编舞（与跟随键盘敲击自动互斥）。仅在播放中、待机空闲、面板关闭且窗口可见时运行；`prefers-reduced-motion` 下关闭。
- **曲目彩蛋与自动饰品**：《云原神》播放时在猪身下方浮现矢量云朵（播放期间各云层/云絮/星点各自独立漂浮、摇曳、闪烁；仅在猪做动作时做大幅下沉挤压与回弹反馈，绝不跟随猪身摆动）并自动换上开心微笑表情；《33 Max Verstappen》按实测首拍 60 ms 起、以约 230 ms 均匀间距（60/290/520/750 ms）紧凑开场连拱四下，前 2 秒去掉全部配饰和表情（`.intro-bare`，含手动饰品），2 秒后才自动戴上红牛赛车帽；《See You Again》自动在猪身侧面印上黄紫 24 号数字（3/4 立体透视并随镜像反向保持可读）；《恭喜发财》自动佩戴财神帽与福字贴（暂停/切歌自动卸下，手动饰品保留）；《欢乐斗地主》自动持扇形扑克牌（只露红色牌背，牌面独立摇摆开合并且每张牌错峰扇动）并按时间轴弹出 6 句台词气泡（叫地主 / 抢地主 / 加倍 / 超级加倍 / 给阿姨倒一杯卡布奇诺 / 十七张牌你能秒我？）；《Never Gonna Give You Up》自动架起 MV 风格立式复古麦克风（独立于 #sway 安放，播放时自己轻摇不跟随猪身摇摆）；《春日影》起播必弹「なんで「春日影」やったの！？」并自动背上电吉他；《你从丹东来》`behavior.whilePlayingAction = 'sun'`，播放期间持续保持金太阳动作（金黄神猪 + 感恩观众遮罩 + 自动墨镜 + 首播「太阳升起来啦！」气泡；渲染层每 3.2 s 续期遮罩，暂停/切歌/播完立即结束并恢复自动待机与散步）；《I Really Want to Stay at Your House》（2077）播放期间自动保持大哭表情（`whilePlayingExpression: 'cry'`，暂停/切歌即撤）；《皇后大道东（伴奏）》按 `src/shared/lyrics.ts` 的 52 句繁体时间戳歌词逐句弹气泡；《海百合海底谭》按 `src/shared/lyrics.ts` 在「僕の歌を笑わないで」处弹出同句日语气泡；播放《赌神》自动戴墨镜、Freebird (Solo) / 春日影自动背吉他。
- **快捷随机按钮与随机池**：宠物窗顶部 30 px 圆形音符按钮（闲置淡出、悬停/播放可见；可用 `musicQuickHover` 关闭悬停显示），单击从 `musicRandomPool`（至少保留 1 首，默认云原神 / 降E大调夜曲 / 邦友的酒 / 苦行东南山 4 首）随机切歌播放，再点暂停。
- **顶部按钮模式**（`quickMusicMode`，默认 `builtin`）：设置→音乐页「顶部按钮」可选 `builtin`（内置随机播歌，现有行为）或 `media`（系统媒体键：紧凑三键胶囊 上一首/播放暂停/下一首，约 82×26 px，由主进程经缓存 `csc.exe` winexe 调用 Win32 `keybd_event` 发送 `VK_MEDIA_PREV_TRACK`/`VK_MEDIA_PLAY_PAUSE`/`VK_MEDIA_NEXT_TRACK`，150 ms 防抖）。仅 Windows 支持；其他平台该选项禁用并显示「暂不支持」，宠物顶部仍保持内置按钮。
- **音符哼唱特效**（`musicNotes`，默认关）：`src/renderer/music-notes.ts` 含 5 款 48×48 无描边矢量音符（6 组暖调配色），从猪口随镜像哼出；《邦友的酒》按 2 拍锁相发射。
- **耳机佩戴模式**（`musicHeadphones`，默认 `playing`）：在 `playing`（播放时）/ `always`（常戴）/ `off`（关闭）间切换，纯分层 SVG 无 `<defs>` ID，防克隆冲突。

## 8. 随机待机动作

`src/renderer/idle-random.ts` 单定时器调度，默认开启、动作池 `['roll']`、间隔 **32–54 s**。可在设置→互动「随机待机」子页配置：

- 15 个空闲安全动作（`RANDOM_IDLE_ACTIONS`）：翻身、蹦跳、点击、拱一下、顶飞、吊着、定向抖、蓄力抖、旋转、反向旋转、奔跑、溜达、蹦迪2、红心、畏缩。
- 间隔范围：**2–600 s**（步进 1 s，反序自动交换）。
- 仅在完全空闲且距上次自动散步/待机动作 ≥10 s 时触发；菜单/锁屏/睡眠/拖拽/长按/喂食/停靠/外部拖拽悬停期间自动暂停，不改用户 `actionRounds`。

## 9. `state.json` 持久化字段速查

存储于 `app.getPath('userData')/state.json`（Windows 通常为 `%APPDATA%\QunyouPet\state.json`）。所有字段均在 `src/main/state.ts` 独立校验与容错回退，内容未变化时跳过磁盘写入。

| 分组 | 字段 | 默认值 / 说明 |
| --- | --- | --- |
| 位置与停靠 | `x`, `y`, `edgeDocked` | 主屏右下角 / `null`（`'left' \| 'right' \| null`） |
| 外观与基础行为 | `petScale`, `edgePeekScale`, `mirror`, `autoWalk`, `followClick`, `followKeyboard`, `followKeyboardStyle` | `100` / `100` / `false` / `true` / `true` / `true` / `'lift'`（`'lift'` 斜抬脚 / `'stomp'` 垂直跺脚） |
| 圆环与动作 | `menuActions`, `menuMacros`, `actionRounds`, `combos` | 默认 5 动作 / `[]` / `{}` / `[]`；旧 `angry`/`turn` 自动迁移为 `ram` |
| 互动与红心 | `heartStyle`, `heartCount`, `feedFood` | `'eyes'` / `12` / `'random'`（投喂与组合、模板默认随机零食，不紧邻重复） |
| 长按玩法 | `longPressMode`, `longPressPool`, `longPressTuning`, `chargeBurstMode`, `chargeBurstFoods`, `chargeBurstFoodRatio`, `chargeBurstEdgeMode`, `meepoGopherEnabled` | `'burst'` / 15 种特效全选 / 默认表 / `'random'` / 6 全选 / `15` / `'bounce'` / `true` |
| 锁屏 | `lockScreenCount` | `5`（开关本身为运行时态，不持久化） |
| 随机待机 | `randomIdleEnabled`, `randomIdleActions`, `randomIdleMinSec`, `randomIdleMaxSec` | `true` / `['roll']` / `32` / `54` |
| 成长称号 | `petXp`, `customTitle`, `xpDailyDate`, `xpDailyGain`, `xpCooldowns` | `0` / `''` / 当日 / `0` / `{}` |
| 音乐 | `musicTrack`, `musicVolume`, `musicMuted`, `musicLoop`, `musicNotes`, `musicQuickHover`, `quickMusicMode`, `musicHeadphones`, `musicRandomPool` | `'yun-genshin'` / `70` / `false` / `'list'` / `false` / `true` / `'builtin'`（`'builtin' \| 'media'`） / `'playing'` / 默认 4 首（云原神/夜曲/邦友的酒/苦行东南山） |
| 饰品 | `accessories` | `[]`（可选 14 款：`halo` / `wings` / `sunglasses` / `scarf` / `guitar` / `jersey24` / `cards` / `mic` / `rbcap` / `caishenhat` / `fusticker` / `piggybank` / `chefhat` / `tophat`） |
| 停靠反馈 | `dockMotionEnabled` / `dockBubbleEnabled` | `true` / `true`（停靠态微动与反应 / 停靠态气泡；`dockBubbleEnabled` 还受 `bubbleEnabled`、概率与台词设置约束） |
| 气泡与声音 | `bubbleEnabled`, `bubbleChance`, `bubbleCustomLines`, `bubbleMixBuiltin`, `bubbleDisabledMounts`, `bubbleDisabledLines`, `voiceEnabled`, `sfxEnabled`, `voiceVolume`, `voiceMuted` | `true` / `35` / `[]` / `true` / `[]` / `[]` / `false` / `true` / `75` / `false` |
| 表情反应 | `expressionEnabled` | `true`（自动表情总开关；关闭后试看与组合显式表情仍可用） |
| 表情持续时间 | `expressionDurationMs` | `null`（遵循各表情 `defaultDurationMs`；设置后钳制 400–5000 ms，100 ms 步进） |

## 10. 饰品、随包 Emoji 与设置辅助

- **饰品与随机换装**（`src/shared/accessories.ts`）：共 14 款纯分层矢量 SVG（零 `<defs>` ID，防克隆冲突）——`halo` 光环（戴红牛帽时自动微抬防穿模）、`wings` 小翅膀、`sunglasses` 墨镜、`scarf` 围巾、`guitar` 电吉他、`jersey24` 黄紫 24 号数字印记（3/4 立体透视，镜像反向保持数字正向）、`cards` 斗地主扑克牌（仅牌背）、`mic` 立式复古麦克风（独立轻摇）、`rbcap` 红牛赛车帽、`caishenhat` 财神帽、`fusticker` 福字贴、`piggybank` 储蓄罐、`chefhat` 厨师帽、`tophat` 黑色高礼帽，默认全关，在「起居」页网格开关并持久化到 `accessories`；DOM 层级按身体印记（jersey24 / fusticker）→翅膀→墨镜/围巾→吉他/牌/帽子→光环排列，手持与头戴饰品压在身体贴纸之上；手动佩戴、曲目自动佩戴（8 首，含《恭喜发财》财神帽 + 福字贴）与金太阳临时自动墨镜取并集，暂停/切歌/太阳结束只撤掉对应自动部分。起居页饰品卡头提供「随机服饰 / 随机表情 / 随机一套 / 清空」一键按钮，互动→表情反应页提供「随机表情」，系统托盘同步提供「换装与表情」子菜单。
- **随包 Emoji**：`assets/emoji/{fire,candle,hand_splayed,loudly_crying}.png` 为 Microsoft Fluent Emoji 3D（MIT，见 [`assets/emoji/README.md`](../assets/emoji/README.md)）；喷火、金太阳等关键特效固定使用随包图标，其余 emoji 使用系统字体。
- **设置页导航**：底栏 5 项「动作 / 互动 / 音乐 / 气泡 / 起居」；各页去掉左上大标题与说明行，子页签/分段切换直接放在顶栏（动作页 3 子页：放进圆环 / 调整轮数 / 组合编排，右侧随子页切换 选择数 / 重置轮数 / 组合数 + 新建；气泡页 气泡文字|小猪声音；音乐页状态胶囊移入正在播放卡片）。互动页改为左侧列表式 tab（长按玩法 / 猪猪锁屏 / 红心反馈 / 投喂零食 / 随机待机 / 我的称号）+ 右侧内容区（窄栏下爆猪方式 2×2、投喂食物条自动换行、随机待机卡分「可选动作 / 触发间隔」上下区且 15 个芯片两行排满、两个等宽步进器，内容内部滚动且外层零滚动）。起居页「外观（卡头右侧左右镜像开关 + 大小滑条）/ 行为（自己到处走·跟随鼠标点击·开机自启三列紧凑 tile + 跟随键盘敲击内联斜抬脚|垂直跺脚）/ 饰品」分卡。音乐页：正在播放卡片内同行放 曲名/艺人 + 时长进度条 + 状态胶囊；下一行单行控制条容纳「音符 / 悬停按钮 / 耳机模式 + 上一首·播放·下一首 + 静音·音量条·百分比 + 循环模式图标按钮（列表/单曲/随机，悬浮与读屏显示全名）」；其下「顶部按钮」分段切换内置随机播歌 / 系统媒体键（非 Windows 禁用并提示暂不支持）；播放列表两列紧凑卡片（踩点律动为绿点，悬浮显示完整曲名；点卡片切歌、右侧随机池按钮）。600×720 浅/深主题下外层零滚动。
- **设置页辅助**：起居页提供 GitHub 仓库链接、⭐ Star、「检查更新」与「自动检查」开关（GitHub Latest Release；手动检查或开启自动检查后，发现新版本可在应用内下载匹配当前系统的安装包，带进度与 `SHA256SUMS.txt` 校验，下载完成后点击「安装」启动安装程序；下载状态/进度由主进程保存，关闭设置再打开可恢复进度或点击取消，检查/下载/安装失败原因在页脚浮层显示，缺少 `SHA256SUMS.txt` 时拒绝下载；自动检查默认关，开启后启动约 4 秒及每 6 小时静默检查一次，发现新版本发系统通知并把设置页按钮变为「下载 vX」，同一版本每次运行只通知一次）；设置页位于小猪与特效 overlay 下方（特效 > 小猪 > 设置面板），打开时可直接点击/长按/拖拽宠物试玩且不遮挡动作/特效预览，仅当焦点移到其他窗口时收起，期间音乐律动与音符照常运行。
- **跟随鼠标 / 键盘**：`followClick` 默认开，全局鼠标点击时小猪做一次 `tap`；`followKeyboard` 默认开，全局键盘按键时两只前蹄交替点地（约 90 ms 间隔，`front-hoof-a` / `front-hoof-b` 绕蹄根抬起→落地）。样式由 `followKeyboardStyle` 控制：`lift` **斜抬脚**（默认，原样式：抬起 + 11° 旋转，220 ms）或 `stomp` **垂直跺脚**（纯上下起落不旋转，200 ms），起居页两档切换。睡眠、拖拽、行走、面板打开、其他动作期间不触发；停靠时仍生效（鼠标点击 → 探头前顶一下 `tap`，键盘按键 → 探头前蹄点地）。两项全局监听从「起居」页分别开关，仅 Windows 生效。

## 11. 表情反应与事件联动

定义于 `src/shared/expressions.ts`（`EXPRESSION_IDS` / `EXPRESSION_META` / `resolveExpression`），渲染层由 `ExpressionController`（`src/renderer/expressions.ts`）统一仲裁，互动边沿经极薄 `PetEventBus` 交给 `src/renderer/reactions.ts`：

- **18 种平面表情**：`happy` 开心（眯眼弯弯）、`angry` 生气（倒八字眉 + 💢）、`surprised` 惊讶（瞪大眼）、`cry` 流泪（闭眼弯弧 + 蓝色瀑布水洼）、`tearful` 委屈（圆眼 + 泪痕贴脸）、`drool` 流口水、`curious` 好奇（❓）、`whiskers` 猪咪（仅两侧各三根猫胡须，不改耳朵/鼻子、不遮正常眨眼）、`pixel` 像素（手工精修 32×32 像素风猪本体，饰品保持顶层清晰）、`gopher` Gopher（无描边平面大白眼 + 错位瞳孔 + 仓鼠门牙 + 无边框 `if err != nil` 气泡）、`sweat` 汗颜（侧脸近眼下方一滴大汗珠，不改眼）、`dizzy` 晕（双蚊香螺旋眼反向旋转，`prefers-reduced-motion` 停转）、`blush` 害羞（双腮粉红，不改眼）、`starry` 星星眼（扁平金色五角星双眼，微摆脉冲）、`shiny` 水灵灵（大圆眼 + 白色四角星高光，轻闪烁）、`blue` 蓝屏（保持原轮廓，猪本体皮肤填成蓝屏 `#0078d7`，原粉色耳朵/鼻头线条变黑）、`glitch-noise` / `glitch-rgb` 故障猪（保持原轮廓，`glitch-noise` 皮肤填密集黑白灰电视噪点，`glitch-rgb` 在猪身轮廓内填电视彩条测试卡色块）。
- **自动触发**：投喂完成 → `happy`（1400 ms，冷却 600 ms）；升级 / 晋级新称号 → `starry`（1600 ms）；拖入不支持的内容 → `tearful`（1600 ms），拖入超大文件 → `sweat`（1600 ms，共用被拒冷却 800 ms）；10 秒内连续 3 次投喂被拒 → `blue`（1600 ms）；等级被降级 → `sweat`（1500 ms）；旋转 / 吊着动作正常结束后 → `dizzy`（1600 ms，取消不触发）；悬停猪身 1.2 秒 → 持续 `blush`（离开 / 入睡 / 开始拖拽即清）；拖拽悬停流口水后把内容拖走 → `tearful`（1600 ms，冷却 800 ms）；睡醒 / 被拎起 → `surprised`（900 / 700 ms，睡醒冷却 800 ms）；2 秒内连戳第 3 下 → `angry`（1300 ms），第 4 下保持生气并屏蔽双击随机动作，第 5 下 → `cry`（1900 ms，之后 2.5 秒冷却）；外部拖入悬停猪头期间持续 `drool`；《云原神》播放时 `happy`、《恭喜发财》播放时 `starry`；音乐播放失败 → `blue`（1600 ms）；空闲发呆时 18% 概率在 `curious` / `whiskers` / `pixel` / `gopher` / `glitch-noise` / `glitch-rgb` 中随机触发（15 秒冷却）。拖拽悬停为纯派生持续态，放下立即清除；移走 / Esc 松手 / 拖出窗口后清除并触发一次委屈。
- **优先级与让位**：`preview（设置页试看）> combo（组合显式表情）> hoverDrool > hoverBlush > auto`；睡觉、红心眼、镭射蓄力、全屏栅格动作期间一律压制，进入任一压制态会立刻清掉待到期的 `auto` / `combo` 计时器；关总开关立即清除自动表情，但设置页试看与组合显式表情不受影响。`happy` / `surprised` / `cry` / `dizzy` / `starry` / `gopher` 替代眼睛时暂停空闲眨眼；`pixel` 替换猪本体（保留饰品顶层）；`blue` / `glitch-noise` / `glitch-rgb` 在原猪身轮廓内填皮肤色块/噪点/彩条、均保持原轮廓。
- **设置页**：互动玩法第 7 个分项「表情反应」：总开关 + 「表情持续时间」步进器（默认=随各表情预设，± 100 ms，400–5000 ms，可一键恢复默认，单人设置对自动反应/圆环/试看共用）+ 两列表情试看卡（睡眠时提示叫醒后试看，非睡眠时即时打断瞬态动作展示，默认 1.2 秒，连点不堆积）。
- **持续时间**：`expressionDurationMs` 持久化且随 `PetConfig` 下发；`ExpressionController.show()` 对 `auto` 来源用全局覆盖替换反应自带的默认时长，组合显式 `durationMs` 不受覆盖；试看与圆环触发由主进程按 `expressionDurationMs ?? 预览 1200 ms / 各表情默认` 计算后下发。
- **圆环入口**：动作页「放进圆环」的「表情」分区列出全部表情（`expr:<id>` 宏项）；圆环点击触发 `preview` 来源展示，使用当前持续时间设置。
- **组合联动**：每步 `extras` 可点播以上全部表情（`durationMs` 钳制 400–5000 ms，默认取 `EXPRESSION_META.defaultDurationMs`）；正常跑完自然到期，取消 / 中断立即清除组合来源表情。

## 12. 猪圈切磋

设置页「互动玩法 → 猪圈切磋」或圆环「进入猪圈」宏打开独立窗口（`dist/duel/duel.html`，关闭即销毁，无 preload）。60Hz 定步长纯逻辑引擎在 `src/shared/duel/`（`engine` / `dummy-ai` / `moves` / `keepsakes` / `input` / `types`），界面与演出在 `src/duel/`（`duel` / `courtyard` / `village-scenes` / `dialogue-stage` / `scene` / `vfx` / `moves-panel` / `duel-bgm` / `duel-sfx`）。

- **战斗规则**：双方 1000 HP、60F = 1 秒；18 招（轻攻 45、贴身顶飞 90、14 种场地招式，以及信物变招「苍」「赫」）；13 种技能区（每 5 秒最多补 1 个，当前 < 3 个且不与场上重复）；闪避 2 充能（单闪回满 48F、用尽 120F）；长按右键 0.3–1 秒蓄力屏障（持续 0.3–1 秒、吸收 90–300，结束按吸收量的 1/2 反震）。
- **群友 Boss 与信物**：五条猪 / 厨神猪 / 猪咪各 1–3 阶，各有机制与 HP ≤ 45% 二阶段觉醒；战胜对应阶位解锁专属信物（共 10 件，最多同时装备 3 件），信物编译成属性 trait 实时生效；战后剧场展示掉落并支持一键装备。
- **村庄与场地**：群友村广场 / 苍蓝竹林神社 / 烈焰食肆街 / 星月魔法林四场景（小地图与出口切换、昼夜天色、障碍碰撞），广场设悬赏图鉴告示牌与自由练习木桩；战斗场地带环境机制（竹林闪避回充 +20%、食肆街移速 +15% 与炭火圈、魔法林 4 技能区与星光泉回血）。
- **剧情**：第一卷 5 幕猪神主线（序章 + 空 / 火 / 星三印 + 终章双结局）与 9 幕群友传说（三位各 3 幕），双猪同台编舞剧场与 4 套战斗 BGM。
- **操作**：WASD 或点地移动；长按自己猪或技能区蓄力放招（不在技能区默认贴符），长按敌方猪贴身顶飞；滚轮闪避；长按右键屏障；基础 / 进阶双轨教程（首次打开自动播基础轨）。
- **进度存储**（猪圈窗口 `localStorage`，不随 `state.json` 存档槽复制）：`qunyou-keepsakes-v1`（信物与装备，旧键 `qunyou-relics-v1` 回退迁移）、`qunyou-pig-god-story-v1`（主线）、`qunyou-social-v1`（群友好感与阶位）、`qunyou-duel-tutorial-basic-done` / `qunyou-duel-tutorial-advanced-done`（教程，兼容旧键 `qunyou-duel-tutorial-done`）、`qunyou-duel-bgm-enabled` / `qunyou-duel-bgm-vol`（战斗音乐）。
