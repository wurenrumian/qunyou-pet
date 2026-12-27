# 群友 (qunyou-pet)

用 Google Noto Emoji 的侧身猪（🐖）做的 Windows 桌面宠物，Electron + TypeScript，无前端框架。

待机呼吸眨眼、单击 Q 弹、双击蹦迪、拖拽移动（甩手会转一圈）、偶尔自己走两步或翻个身、困了会睡觉；另有 9 个从桌面/微信收藏表情包归一化的透明 GIF 动作（蹦迪2、吊着、复活、倒地、奔跑、畏缩、双猪、鼓劲、阵亡）。另有程序化 **定向抖**（沿朝向前后抖动）、**点击**（朝面朝方向快速前顶再回弹）、**蓄力抖**（不规则方向蓄力震动）、**蹦跳**（下蹲起跳/落地回弹）与 **红心**（同步一胀一胀的眼冒红心或大中小周身飘心），可在设置里勾进圆环；**长按蓄力**可把很多小猪按四面八方 / 朝前上方 / 向上喷泉（或随机）炸到桌面再受重力落下，**喂红薯**会走过去啃食并掉碎渣；**猪猪锁屏**让 5 只猪大小的小猪在桌面各处空降，全部独立随机走动。透明无边框置顶窗，透明区域鼠标穿透，支持**全局左右镜像**（小猪与所有 SVG/动图/抖动方向同步），带**可配置动作的田园风环形右键菜单**、田园猪圈设置面板「群友的猪圈」（底部四格栅栏导航栏）与系统托盘。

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
| 蹦迪1 | 双击 / 环形菜单「蹦迪1」 | 左右跳 + 摇摆，SVG 色相循环（`hue-rotate` 复刻彩色蹦迪猪），6.5s 后自动停；再双击或环菜单可提前停。与「蹦迪2」同名区分编号 |
| 蹦迪2 | 环形菜单 / 设置「蹦迪2」 | 播放原版桌面 `蹦迪猪.gif` 抠底归一后的 `assets/dance-pig.webp`（440×440@2x，10 帧×20ms 极快彩虹循环）；瞬时播放 2.6s（13 循环）后回待机 |
| 翻身 | 环形菜单「翻身」/ 空闲随机待机（默认每 32–54s 从动作池随机，默认池仅「翻身」） | 播放透明动图 `assets/roll-pig.gif`（原 `可爱猪翻身.gif`），一整套 3.3s；先解码好新帧再覆盖待机 SVG，不闪空帧。随机待机可在设置→互动→「随机待机」配置开关、可选动作池与间隔；只在小猪完全空闲时触发 |
| 旋转 | 拖拽后快速甩手（松手速度 > 1500px/s）/ 环形菜单「旋转」 | **纯旋转**（不叠加 Q 弹/挤压震动，2026-12-27 按主人反馈去掉联动）：SVG 绕猪自身中心原地转 360°（`transform-origin: 50.4% 53.1%` 即待机猪 bbox 中心；转动中缩到 0.9 保证旋转轮廓不出 220 窗口），甩手触发会在松手处衔接落地 |
| 反向旋转 | 设置→选择「反向旋转」勾进圆环 / 每项「试」 | 与旋转同一绕自身中心动画但**逆时针** 360°（`rotate 0→-360°`，10% -36° / 90% -324°，中段 scale 0.9 防裁切）；**纯旋转不叠加 Q 弹**；基准 0.78s/轮（停止计时 800ms/轮），可设 1–6 轮（3 轮实测 2.34s）；不自动进默认 7 项环 |
| 奔跑 | 环形菜单 / 设置「奔跑」 | `assets/wiggle-pig.webp`（W172，10 帧 0.666s，源 1:1）：粉猪原地交替抬腿小跑；肤色已调亮对齐待机猪（#ffd2b1，粉/深色同步校正，帧/时长/alpha 不变）；播 1.25s 后回待机 |
| 定向抖 | 设置「选择」勾进圆环后触发 / 每项「试」 | 程序化 WAAPI 抖动（无图片素材）：沿小猪面朝方向（默认左下，向量 `(0.82, 0.57)`；镜像后右下）高频前后抖动 + 微小横向颤动/旋转；基准 **900ms/轮**，可设 1–6 轮，可作后续动作的地基 |
| 点击 | 设置「选择」勾进圆环后触发 / 每项「试」 | 程序化 WAAPI 前顶回弹（无图片素材）：朝小鸡面朝方向（默认朝左，镜像朝右）先微收蓄势，再快速前冲约 10.5px 并前倾 3.2° / 拉伸（`scale(1.02, 0.958)`，连同前倾拉伸视觉前探约 16px），顶一下压扁（`scale(1.032, 0.94)`）后弹回反向过冲并归位；不移动宠物窗口、不冲出 220×220 窗口；影子锚定脚下同步缩小变淡/落地回稳；基准 **400ms/轮**，可设 1–6 轮，重复触发从第 1 轮重开，被点击/拖拽/新动作/睡眠/菜单/喂食打断即取消并恢复待机 |
| 蓄力抖 | 设置「选择」勾进圆环后触发 / 每项「试」 | 程序化 WAAPI 不规则 2D 抖动（无素材）：种子伪随机多方向颤动，幅度在轮次 80% 处蓄到最大、略微反向蓄力/压扁，末尾归零；基准 **1100ms/轮**，可设 1–6 轮 |
| 蹦跳 | 设置「选择」勾进圆环后触发 / 每项「试」 | 程序化 WAAPI 跳跃（无图片素材）：下蹲压缩（`scale(1.11, 0.84)`）→ 起跳拉伸 → 腾空（上移 20px 并向面朝侧偏移，镜像后反向）→ 落地压扁（`scale(1.14, 0.83)`）→ 回弹；影子同步缩小变淡/恢复；基准 **900ms/轮**，可设 1–6 轮 |
| 红心 | 设置「选择」勾进圆环后触发 / 每项「试」 | 程序化矢量红心反馈（无新素材、无白色描边）：样式见设置→互动「红心反馈」——`眼冒红心` 两眼替换为等大的大号实心红心并**同步一胀一胀**（0.56s 心搏，scale 0.9↔1.34，无白边，镜像随 SVG 翻转）；`周身飘心` 每轮按数量在身体周围生成 8–33px 大中小三档、6 色实心红心，错峰飘升/摇摆/淡出（每轮 2.0s，默认 12 颗、可调 4–24 颗，镜像偏向面朝侧）；`随机` 每次触发随机眼/周身；可设 1–6 轮 |
| 畏缩 | 环形菜单 / 设置「畏缩」 | `assets/side-pig.webp`（W186，9 帧 0.60s，已镜像朝左）：缩起身子蠕动 → 抬头站起；0.51s 后（起身尾段）回待机 |
| 双猪 | 环形菜单 / 设置「双猪」 | `assets/duo-pig.webp`（W196，8 帧 0.53s）：左猪打滚、右猪站立贴贴；两只同框为塞进 220 窗整体缩到约 0.47× 体型；播 1.45s（约 3 循环）后回待机 |
| 鼓劲 | 环形菜单 / 设置「鼓劲」 | `assets/turn-pig.webp`（W198，8 帧 0.53s，已镜像朝左）：伏身 → 仰头拉长身体 → 站直睁眼；播 2 轮 0.96s 后回待机；2026-12-26 毛边治理样板（纯色矢量分层重绘 + 凹陷修复：加宽浅边 matte + 凹段选择性平滑 + 5 色平涂层，8× 超采样，+ 手动补尾根/背缺口，平涂质量对齐 roll-pig + 主人两轮手绘精修合成版 53.9 KiB） |
| 吊着 | 环形菜单 / 设置「吊着」 | `assets/hang-pig.webp`（W042，37 帧 2.47s，440×440@2x 无损）：粉猪被棕绳吊住左右晃，绳顶挂画布上缘（窗口顶边）；单轮 2.38s 后回待机 |
| 复活 | 环形菜单 / 设置「复活」 | `assets/revive-pig.webp`（W113，18 帧 1.20s）：灰猪 ×× 眼仰躺 → 翻身坐起 → 变回粉猪站立；1.08s 后（站立尾段）回待机；可在倒地/阵亡后点它 |
| 倒地 | 环形菜单 / 设置「倒地」 | `assets/fall-pig.webp`（W160，12 帧 0.80s）：粉猪站立 → 歪倒 → 灰猪躺地；0.70s 后自动衔接持续的「阵亡」灰猪睡姿 |
| 阵亡 | 环形菜单 / 设置「阵亡」 | `assets/dead-pig.webp`（W261，2 帧 0.13s 循环）：灰猪 ×× 眼仰躺；持续显示直到点一下小猪、睡觉或触发任意其它动作（倒地也会转成阵亡） |
| 长按蓄力爆猪 | 按住猪身不松（260ms 起蓄，1450ms 满蓄） | 蓄力期间 `#sway` 用 111 关键帧 WAAPI 随机抖动，幅度/频率/旋转随进度 t^1.55 增强（早/晚段平均位移 1.58→5.32px），外圈柔和暖色光晕与 `pig-svg` 暖光/饱和度随 `--charge` 连续平滑渐强（无进度条、无分段档位）；满蓄自动按 `chargeBurstMode` 结算（随机时从三种均分抽取） 并调用主进程在桌面弹出 32–44 只 24–84px 小猪粒子：`四面八方`（完整 360° 径向 480–1100px/s，纵向径向速度 ×0.7 再加每只 320–560px/s 上升初速；四象限都有猪，整体明显向上抛起再受重力散落）、`朝前抛洒`（面朝半平面宽扇形 20–80° 上扬、速度 420–1240px/s、出生点散布放大 1.8×）、`向上喷泉`（≈竖直 ±15° 700–1150px/s），重力 1500px/s²、落地弹跳/ squash、2.2–3.8s 淡出；播放 430ms 后坐力+光环并抑制本次 click；提前松手/拖动/菜单/睡眠会取消，不误触 Q 弹；设置可选择混入食物种类（6 种多选，默认全选）与食物比例（0–100%，步进 5%，默认 15%，按本次实际小猪数量取整混入 36–68px 矢量 SVG），并选择边框表现：`直接落出`（无碰撞，越界即移除）或 `边框弹跳`（上/左/右/工作区底反弹，寿命结束淡出） |
| 喂红薯 | 设置→互动「喂红薯」 | 面板关闭后小猪向面朝侧走向烤红薯（520ms 摇摆），随后 4 口 × 500ms 沿面朝轴高频抖动啃咬，每口 8 颗碎渣共 32 颗（重力 460px/s²、落地淡出），红薯按 1→0.75→0.5→0.25→0 缩小消失，420ms 跳回待机；共 2940ms，可被点击/拖动/睡眠/菜单/新动作/喂食打断且清理粒子与动画 |
| 猪猪锁屏 | 设置→互动「猪猪锁屏」开关 / 托盘菜单 | 开关为运行时模式（不写 state）；猪猪数量为持久设置 **1–20 只（默认 5）**，设置→互动里用「猪猪数量 − N 只 +」步进器调，开启中修改立即按新数量重空降。每个显示器创建透明点击穿透全屏置顶覆盖层，N 只 188px 猪尺寸小猪从工作区上方随机位置错峰 0–1.5s 空降，重力 1450–1750px/s²、落地反弹静止后各自独立二维随机走动（随机朝向/速度 35–85px/s/持续 1.2–4.2s、停留、边界反弹），面向跟随水平速度；不占焦点不挡鼠标；设置或托盘关闭立即销毁所有覆盖层 |
| 拖拽 | 按住猪身拖动 | 窗口跟随光标并夹在最近屏幕工作区内；拖动中猪会左右晃荡、影子变淡；松手 Q 弹落地并保存位置；拖到屏幕左/右侧边（距边 ≤24px）松手缩成侧边探头窗（默认 104×164，按「小猪大小 × 停靠探头大小」缩放）：猪图保持正常大小（100% 时 188px，不再缩小猪身），只让左侧/右侧的头和前半身从屏幕边线探出，其余身体自然藏在屏幕外侧（左探头镜像、轻浮动）；设置→起居新增「停靠探头大小」60–120% 滑杆（默认 100%，相对当前小猪大小）；按住探头、点击或右键会用约 300ms 的短促过渡展开成完整 220px 小猪（窗口立即扩为完整尺寸，渲染层按探头当前位置/大小/镜像把探头猪从屏幕边缘拉出、拉伸回弹落位，左停靠时翻正、右停靠保持朝左，镜像设置同步；点击在落位后衔接 Q 弹，右键在落位后打开圆环；展开途中按住移动则立即让位给拖动，全程为完整身体，不会拖出半截猪） |
| 睡觉 / 起床 | 环形菜单「睡觉」/「起床」；睡觉时点击或拖拽会先被叫醒 | 猪侧倒、闭眼、呼吸放慢、飘出 Zzz |
| 环形菜单 | 鼠标右键点击猪 | 打开 380×380 独立透明置顶面板窗（中心镂空透出小猪）：奶油纸色环带 300–308px、48px 圆形标签错峰绽开；默认 7 项（睡觉、蹦迪1、旋转、翻身、奔跑、鼓劲、设置），没有上下藤条贴图和底部说明；右键不移动小猪，只在屏幕边缘把面板夹进工作区（空间足够时面板居中套住小猪）；环形菜单打开时**再次右键点击小猪（连续两次右击）自动收起圆环**（不移动/不重定位小猪、不弹二次菜单、同时清理隐藏设置预载），单次右击仍正常打开；`Esc`、点背景或窗口失焦收起 |
| 设置 | 环形菜单「设置」 | 切到 600×720「群友的猪圈」（右上角 × 或 `Esc` 关闭整个面板，标题栏可拖动）：上方田园猪圈场景（太阳、云、山坡、草地、栅栏、呆萌小猪、状态 chip），底部四格栅栏导航切换页面——「动作」合并动作库、圆环选择与轮数（18 个小猪动作 + 蓄力爆猪/投喂/猪猪锁屏 3 个互动宏，行内勾选/1–6 轮/「试」预览，可滚动）、「组合」组合编排（新建/改名/选步骤/附带红心或爆出粒子/上下移/删除/放进圆环/试播，列表与编辑区同页）、「起居」小猪大小滑杆（60–120%、步进 5%，默认 100%）/ 停靠探头大小滑杆（60–120%、步进 5%，默认 100%，相对当前小猪大小）/ 自己到处走 / 左右镜像 / 开机自启开关与版本 + 底部「退出」按钮、「互动」蓄力爆猪四模式（随机 / 四面八方 / 朝前抛洒 / 向上喷泉）+ 混入食物种类与比例（6 食物多选，0–100% 步进 5%，默认 15%）+ 边框表现（直接落出 / 边框弹跳，默认弹跳）、猪猪锁屏开关 + 猪猪数量 1–20 步进器、红心反馈（眼冒红心 / 周身飘心 / 随机 + 每轮数量 4–24）卡片、六款喂食卡片、**随机待机**子页（总开关、14 个可选动作池 chip 多选、最短/最长触发间隔 2–600 秒步进器与当前状态/动作池摘要；默认开、仅「翻身」、32–54 秒）；所有持久设置即时写回本机，锁屏开关为运行时状态（数量持久化） |
| 左右镜像 | 设置→起居「左右镜像」开关 | `mirror` 持久化到 `state.json`（默认关=朝左）。开启后 CSS `--flip: -1` 同时镜像待机 SVG 与全部 `.overlay` 动图（含翻身 GIF）；行走时按行走方向重新定向（向右朝右、向左朝左）；「定向抖」「点击」「蓄力抖」「蹦跳」方向与旋转同步翻转；「眼冒红心」随待机 SVG 一起镜像，「周身飘心」偏向面朝侧；设置里的小猪预览也镜像 |
| 显示 / 隐藏 | 关闭窗口（包括 Alt+F4）只隐藏到托盘；托盘「显示」或再次启动程序会重新显示 | 单实例：第二次启动不会多开，只把已有的猪叫出来 |
| 退出 | 托盘菜单「退出」 | 彻底结束进程（设置面板右上角 × 只关闭设置面板） |
| 开机自启 | 设置面板「起居」页开机自启开关或托盘菜单里的「开机自启」勾选项 | `app.setLoginItemSettings`，勾选状态始终回读 Windows 实际值 |

鼠标穿透规则：只有猪身椭圆（中心 `(110, 108)`、半径 `86×72` CSS px）接收鼠标；窗口其余透明区域全部放行给下面的窗口，拖动中与右键菜单打开时不穿透。主进程每 40ms 按真实光标位置复核一次，不依赖 `forward` 转发是否生效。

纯粹为了覆盖素材动作而加的状态（蹦迪、鼓劲、翻身、旋转）默认挂在环形菜单里，其余动作可在设置里选进圆环并按「试」预览，不靠记手势也能逐个触发。环形菜单（380×380）与设置面板（600×720）各用独立固定尺寸面板窗（`src/main/panel-window.ts`），周围透明、不占任务栏；菜单打开时在后台预加载隐藏的设置窗并截一帧确认已绘制，点「设置」直接换显设置窗并销毁菜单窗，不再拉伸/移动同一个窗口。打开期间主宠物窗暂停穿透轮询与行走；环菜单从不移动宠物窗：空间足够时面板居中套住小猪，靠屏幕边缘时只把面板夹进工作区，猪留在原位置。

## 目录结构

```
assets/                 随应用打包的素材（见下方署名）
  pig-side.svg          Noto Emoji U+1F416 侧身猪（基础形象，页面内联用于眨眼）
  roll-pig.gif          透明 翻身 动图（来自本地表情包，原件直拷）
  dance-pig.webp        蹦迪2：桌面 蹦迪猪.gif 抠底透明化归一（10 帧彩虹色循环）
  hang-pig.webp / revive-pig.webp / fall-pig.webp / wiggle-pig.webp
  side-pig.webp / duo-pig.webp / turn-pig.webp / dead-pig.webp
                        微信收藏 8 个候选 GIF（W042/W113/W160/W172/W186/W196/W198/W261）抠底归一后的动作素材（440×440@2x 透明无损 WebP）
  tray.png              生成的应用/托盘图标
  pending-stickers/     原件（9 个桌面 GIF，含 蹦迪猪.gif）与高帧率源，只读参考、打包排除；处理结果见 PROCESSED.md
build/                  electron-builder 图标资源（icon.ico / icon.png）
scripts/
  build.mjs             esbuild 打包 main / preload / renderer / panel，并复制静态文件
  gen-icons.mjs         sharp + png-to-ico 生成图标
src/
  shared/types.ts       IPC 通道、命令、面板模型与 API 类型（含 ChargeBurstMode / FoodId / ChargeBurstRequest）
  main/
    main.ts             单实例、生命周期、IPC、面板命令、组装
    panel-window.ts     田园风环形菜单 / 设置面板双窗：380px 环菜单与 600×720 设置各自固定尺寸、预加载隐藏设置窗后整窗切换、绝不移动宠物窗、失焦收起
    pet-window.ts       透明窗、穿透轮询、拖动、行走、睡觉、配置下发
    state.ts            位置 / 圆环动作 / 自动走路 / 左右镜像 / 动作轮数持久化与多屏工作区夹取
    autostart.ts        开机自启读写
    tray.ts             系统托盘与菜单（含猪猪锁屏开关）
    effects-window.ts   爆猪粒子覆盖层控制器：按屏懒建/复用透明点击穿透 overlay，4.1s 空闲回收
    lockscreen-window.ts 猪猪锁屏覆盖层控制器：每显示器透明置顶点击穿透窗，支持增删屏同步、退出销毁
  preload/preload.ts    contextBridge 暴露 window.pet（含 chargeBurst）
  preload/panel.ts      contextBridge 暴露 window.panel（面板窗模型/命令/推送）
  preload/effects.ts    爆猪 overlay preload（IPC.effectsBurst 校验转发）
  preload/lockscreen.ts 锁屏 overlay preload（IPC.lockScreenState 转发）
  overlay/
    overlay.html/ts/css 桌面爆猪粒子层（32–44 只小猪、三方向模式、重力/弹跳/淡出）
  lockscreen/
    lockscreen.html/ts/css 锁屏空降小猪层（每屏 5 只 188px 猪、随机 2D 自由走动）
  renderer/
    index.html          内联猪 SVG（含闭眼睑）+ 动图占位
    style.css           状态动画（CSS keyframes + 镜像/抖动配合）
    renderer.ts         原生 TS 状态机：眨眼、点击/双击、拖拽、动作、空闲行走/随机待机调度、程序化抖动、镜像
    idle-random.ts      随机待机纯逻辑：独立定时器、间隔随机、动作池归一化与挑选（可单测）
  panel/
    panel.html          环形菜单与设置面板的语义结构
    panel.css           田园视觉：奶油纸/鼠尾草绿/陶土/手绘线叶、环带、错峰绽开
    icons.ts            统一手绘线条 SVG 图标集（非 emoji）
    panel.ts            原生 TS：拉取/同步模型、环形布局、设置四页（选择动作 / 调节轮数 / 起居 / 互动）交互
```

技术要点：

- 窗口 `transparent: true`、`frame: false`、`alwaysOnTop: true`、`skipTaskbar: true`、`resizable: false`、`hasShadow: false`，用 `showInactive()` 显示，不抢焦点；`ready-to-show` + `did-finish-load` 400ms 双保险确保透明窗出帧。
- 渲染层 `contextIsolation: true` + `sandbox: true` + `nodeIntegration: false`，无任何框架依赖（没有 React/Vue/Preact）。
- 面板窗（`panel.html`）同样是 `contextIsolation: true` + `sandbox: true` + CSP，只经 `window.panel` 的 `getModel` / `invoke` / `onModel` / `viewReady` 与主进程通信；右键不再弹系统原生菜单。菜单窗与设置窗分别绑定自己的 `PanelView`（同一 `panel.html` 由主进程按窗口返回对应模型）；设置视图去掉入场缩放/位移动画与分页位移动画，避免加载抖动。
- 设置切换：菜单窗 `ready-to-show` 后创建 600×720 隐藏设置窗并加载 `settings` 模型，前端渲染完成发 `viewReady`，主进程用隐藏窗 `capturePage()` 确认设置帧已绘制；点「设置」时将菜单窗调用挂起到切换完成，`settings` 窗口已绘制则直接 `show()` + 销毁菜单窗，否则等预加载完成后切换，避免圆环出现在设置窗位置或设置先闪成 380×380 方块；菜单期间失焦/关闭同时清理隐藏设置窗。
- 动图动作统一走 `OVERLAY_SRC`（9 个新 WebP + `roll-pig.gif`）：440×440@2x 素材用 `.wide-overlay` 铺满 220×220 窗口，`roll-pig.gif` 保持 188 显示框；`.pet[class*="action-"] .pig-svg { display:none }` 统一隐藏待机 SVG。`阵亡` 是持续态（无定时器），`倒地` 计时到点后解码并切到 `dead-pig.webp`（`beginDead`），点猪/睡觉/其它动作经 `clearTransient` 清除；新动作计时都留出 60–150ms 余量防止 WebP 循环回第 0 帧闪回。`生气` 动作、`angry-pig.webp` 与三连生气手势已整套删除；旧 `state.json` 里的 `angry` 槽位在读入时迁移成「鼓劲（turn）」。
- 坐标全部走 Electron DIP（Windows 高 DPI 下由 Electron 换算），多屏拖动按窗口中心所在屏幕的工作区夹取，行走不会走出工作区。
- 行为设置：`autoWalk`（默认开；关掉后立即清掉空闲行走定时器并取消当前行走）、`randomIdleEnabled` / `randomIdleActions` / `randomIdleMinSec` / `randomIdleMaxSec`（随机待机：默认开、仅 `roll`、32–54 秒；仅完全空闲且无菜单/锁屏/爆猪特效/蓄力/拖拽/行走/喂食/侧边停靠等时按间隔随机触发，渲染层独立 `idle-random.ts` 单定时器调度并复用 `runTransient` 执行路径）、`mirror`（默认关；CSS `--flip` 同时作用于修正后的 `.pig-svg` 与 `.overlay`，`.walk-left/.walk-right` 用更高规则覆盖行走朝向；面板小猪同步 `is-mirrored`）、`chargeBurstMode`（`random/all/forward/fountain`，默认 `random`，持久化并随 `sendConfig` 下发；渲染层满蓄时解析 `random` 后通过 `window.pet.chargeBurst` 通知主进程，主进程 `effects-window` 按小猪窗口中心所在屏懒建/复用覆盖层，经 `IPC.effectsBurst` 下发粒子、混入食物/比例、边框表现与工作区地面高度；持久化 `chargeBurstFoods`（默认 6 种全选，可空数组）、`chargeBurstFoodRatio`（0–100 步进 5，默认 15）、`chargeBurstEdgeMode`（`fall`/`bounce`，默认 `bounce`）；`edgePeekScale`（停靠探头大小 60–120，默认 100，相对当前小猪）；`feedFood`（投喂宏与喂食卡片共用）、`combos`（最多 12 个组合，每组合最多 12 步，步骤支持小猪动作/蓄力/喂食/锁屏 + 附带 `hearts`/`burst` 粒子）、`menuMacros`（圆环宏：内置与 `combo:<id>`，与小猪动作合计上限 10）、`edgeDocked`（左右侧边探头）同样持久化）、`actionRounds`（`dance/dance2/hop/heart/shake/tremble/spin/spinReverse/roll/wiggle/side/duo/turn/hang/revive/fall` 共 16 个各自 1–6 轮，默认 1；持续态 `阵亡` 不参与）；主进程 `sendConfig` 把配置推给渲染层，渲染层按基础时长乘轮数安排停止计时。`shake`（900ms/轮，6 个轴向往复周期/轮）与 `tremble`（1100ms/轮，32 关键帧伪随机 2D 偏移，幅度先升后回）用 WAAPI `Animation` 挂在 `#sway` 上。`feed` 命令(`{type:'feed', food:'sweet-potato'}`)由主进程转给渲染层，设置面板收到成功即关闭；输入面板命令 `set-charge-burst-mode` / `set-lock-screen` / `feed` 均在 `panel-window.ts` 校验。锁屏状态 `lockScreen` 只在运行时由主进程维护并经面板模型同步，不进 state.json。程序化抖动用 WAAPI `Animation` 的 `iterations: rounds`，由清理/计时器 `cancel()`；`旋转` 同步延长 CSS 转圈时长；每次 overlay 仍用 `?play=<token>` 新建资源，避免命中缓存末帧。
- 新增动作与全局缩放（2026-12-27）：`PET_ACTIONS`/`MENU_SELECTABLE_ACTIONS`/`ROUND_ACTION_IDS` 新增 `hop`（蹦跳）与 `heart`（红心）；`petScale`（60–120% 步进 5）把固定 220×220 舞台整体 `transform: scale()` 到 `petWindowPixels()` 方形窗口（176@80% / 264@120%），窗口缩放保持中心并夹进工作区，命中椭圆、空闲行走步长/速度、爆猪起点、面板定位全部随尺寸适配；点击/拖拽慢放仍只在 `#sway.boing` 上播放；旋转/反向旋转只跑 `#sway` 的 `spin`/`spin-reverse`，不叠加 Q 弹；100% 时不设舞台 transform，避免改变蓄力光效的合成/滤镜效果（仅缩放 ≠100% 时对 `#stage` 做 `scale()`）；`heartStyle`（`eyes/around/random`，默认 `eyes`）与 `heartCount`（4–24，默认 12）持久化并经 `sendConfig` 下发渲染层。
- 持久化统一放在 `%APPDATA%\QunyouPet\state.json`（`{ x, y, menuActions, autoWalk, mirror, petScale, heartStyle, heartCount, actionRounds, chargeBurstMode, chargeBurstFoods, chargeBurstFoodRatio, chargeBurstEdgeMode, feedFood, combos, menuMacros, edgeDocked, lockScreenCount, edgePeekScale, randomIdleEnabled, randomIdleActions, randomIdleMinSec, randomIdleMaxSec }`），拖动结束、行走结束、勾选动作、切开关、调大小、调红心、调轮数、切换蓄力模式、调锁屏数量、调整随机待机设置时写入；兼容旧文件（菜单动作回退默认 7 项、自动走路开启、镜像关闭、大小回退 100%、红心回退 `eyes`/12 颗、轮数全 1、蓄力模式回退 `random`、锁屏数量回退 5；随机待机缺失/类型错误回退默认开、默认池 `['roll']`、默认 32–54 秒；动作池过滤非法/不安全项与重复后按固定顺序保存，空池回退默认 `roll`；间隔取整并夹取到 2–600 秒，min>max 时交换为合法区间；非法大小/样式/颗数各自校正或回退）。启动时若保存位置已不在任何屏幕可见范围（拔掉副屏等），回落到主屏右下角。锁屏不持久化，退出/重启即关闭。
- 调用顺序：`npm run build` 会先执行 `tsc --noEmit` 再打包，类型不过不会产出 dist。

## 长按多模式与交互打磨（2026-12-27，T-0038/39/40/41/42/52/53/63/64 + 预热圆环 / 对称停靠）

- **长按行为（设置→互动「长按行为」）**：7 选 1（新增 `walk` 走过去，当前实现以本节末「2026-12-27 追加修订」为准），默认「蓄力爆猪」，写入 `state.json.longPressMode`；缺失或非法值回退 `burst`。长按 ≥260ms 进入蓄力态，按住移动改为瞄准（指针离猪过近时沿面朝方向取 260px 兜底）；除「蓄力爆猪」外的新模式在全屏 overlay 绘制瞄准箭头（**T-0064**：蓄力爆猪不再显示箭头）：深色半透明底线 + 强调色→暖白渐变虚线（流动）、凹背燕尾箭头（paint-order 描边）、带旋转虚线圈与白芯点的落点准星；松手执行当前模式，`pointercancel`/右键/Esc/失焦会清掉箭头与蓄力态。蓄力前移动超过拖拽阈值仍是拖拽。
  - `burst` 蓄力爆猪：保留「满蓄自动触发、未满松手取消」旧语义。蓄力时 `#breathe` 随 `--charge` 由 1.0 连续放大到 **1.16×**（脚底 92% 锚定，rAF 写入 `--charge`，阴影同步放大），窗口 220px（60–120% 缩放同比例）不裁切；`playBurstRecoil` 从 1.16× 起跳再回弹，取消/提前松手/爆后恢复原尺寸且无残留 transform/WAAPI。
  - `sonic` 旋转冲撞：蓄力时绕自身中心持续加速旋转（`--charge` 越高转得越快，缩至约 0.88 防旋转裁切），青色光环；**T-0063 由真猪本体执行**：松手后主进程直接驱动真实宠物窗口（overlay 不再复制小猪）朝瞄准方向高速飞出（初速 = `900 + 瞄准距离×2.2 + 380×充能`，上限 2400 px/s），叠加重力 560 px/s² 与四边反弹（水平保留 0.95 / 垂直 0.86 速度），渲染层给真猪加 `flight-sonic` 高速自转（0.24s/圈）与外发光；飞行期间窗口不可交互，达到持续时间或最大反弹次数（末尾 0.28s 淡出节奏）后约 280ms 滑回原窗口位置/状态，类名/临时位置全部清理，可立即点击/拖拽。默认 8 次上限下实窗反弹多次，时长约 1.8–2.6s（加回程）。
  - `laser` 镭射眼：蓄力时 `#pig` 内新增双眼红色辉光组随 `--charge` 增亮/放大并随镜像翻转；松手由双眼位置向指针方向射出两道红/橙红+白芯激光，延伸至屏幕边缘（正上/正下/斜向均可），落点有灼光/火星，约 0.7s 淡出。
  - `ram` 碎屏冲撞：震动蓄力；**T-0063 由真猪本体执行**：松手后真实宠物窗口约 150ms 冲到指针落点，窗口在落点高频抖动约 180ms（实际晃动宠物窗，形成明显屏幕震动感），同时 overlay 触发闪白、屏幕内边缘冲击、扩散冲击环、玻璃裂纹/碎屑；之后约 240ms 滑回原窗口位置/状态。裂纹默认约 1.8s 淡出并可在屏幕边缘自然裁切；overlay 不再绘制复制小猪。
  - `blessing` 贴㊗️：抖动蓄力；松手让猪播放 `tap` 点击动作，把大号 ㊗️ 贴纸沿抛物线（约 0.4–0.52s、旋转）扔到指针落点，落地过冲后贴住约 2.1s 再淡出；箭头终点与落点一致。
  - `herd` 猪群洪水：震动蓄力；松手按瞄准方向（左右或上下/斜向）从后侧涌出 42 只左右（随机大小/延迟/速度）小猪，沿主轴方向加上横向散开、起伏/小跳、扬尘，整体约 2.6s 冲出屏幕后清理。
- **长按参数（设置→互动，随模式显示短步进器）**：`state.json.longPressTuning` 持久化并逐项回退默认值：`sonicDurationMs` 800–4000（默认 2400）、`sonicMaxBounces` 2–16（默认 8）、`laserDurationMs` 300–1600（默认 700）、`ramCrackMs` 600–3000（默认 1800）、`blessingHoldMs` 400–4000（默认 2200）、`herdDurationMs` 1200–4000（默认 2600）、`herdCount` 16–60（默认 42）。Sonic 的时长/最大反弹直接驱动主进程真猪窗口飞行，其余模式控制对应 overlay 停留/数量；非法值逐项回退默认。设置页选择长按行为不再弹解释 toast/说明段落，只保留按钮短名与 hover title；非爆猪模式隐藏爆猪细节并显示对应参数（爆猪模式显示原 4 种爆猪方式/食物/边框设置）。
- **场景预览猪浮动**：设置页顶部小猪改为 3s 周期、约 6.5px 上下浮动，带起跳拉伸/落地压扁、轻微摆动；影子反向平移留在原地并随高度缩小变淡（50% 处 scale 0.72×0.86、opacity 0.58）；`prefers-reduced-motion` 下静止。
- **右击圆环预热复用**：面板控制器初始化即隐藏预热 380×380 菜单窗并加载模型；每次右击先 `setBounds` 贴合当前小猪位置、下发最新 `PanelModel`（睡眠/锁屏/环选择等）再 `show()+focus()`，实测预热后右击到菜单获得焦点约 15–16ms；关闭时只隐藏菜单并销毁设置预载/设置窗，保留下次复用；隐藏菜单的 `panel.invoke` 全部忽略，设置切换仍用独立 600×720 窗，退出 `destroy()` 销毁全部窗。
- **停靠对称动画**：拖到左/右 24px 松手后保持全尺寸窗口贴边，由 `#edgeExpand` ghost 用 `buildExpandKeyframes` 的严格时间反演（`peek-enter`，300ms，同关键帧数/缓动反向）从当前全尺寸猪姿态拉长、压扁、翻转、过冲落到探头姿态；落位后主进程才切到精确 peek 窗口并显示静态探头（`data-side` + 镜像规则）。`petScale`/`edgePeekScale` 60–120% 与 `mirror` 均按同一几何换算；动画中 pointerdown/右键/Esc/blur/隐藏立即取消 ghost、恢复全尺寸与命中区，状态保持 `edgeDocked:null`，下次可正常拖停靠/展开。
- 本轮验证（独立 `--user-data-dir` Electron 45 + CDP 实窗）：设置页 600×720 无横向溢出/无说明文案，浅/深主题截图通过；预热圆环开关/设置切换/隐藏窗 inert 通过；左右停靠 ~45 帧 / 300ms 与展开 ~44 帧 / 300ms 镜像，取消不残留；6 种长按模式均完成蓄力→瞄准→执行/取消→清理；蓄力爆猪尺寸 1.0→1.058→1.145/1.16（峰值），取消/爆后回 1.0，峰值可见像素距边 ≥3–6px；各 overlay 在约 4.1s 空闲回收，控制台无错误。
- T-0063/T-0064 追加验证：蓄力爆猪长按期间 overlay 不创建、无箭头；`laser` 瞄准箭头新样式（渐变虚线 `stroke=url(#lp-aim-stroke)`、燕尾 `path`、旋转准星圈）浅/深背景截图通过。真猪 Sonic：窗口 50 个采样位置覆盖 x 0–1315、y 89–644，x 反向 4 次 / y 反向 2 次，`flight-sonic` 自转动画运行，飞行约 2.75s（含回程）后窗口与 `state.json` 位置完全恢复、类名清零；把最大反弹调到 2 次后飞行缩短到约 1.55s。真猪 Ram：窗口冲刺至目标区、落点抖动期间 overlay 出现裂纹/3 冲击环/闪白且 `lp-ram-pig` 复制猪数量 0，随后窗口回到原位且 state 不变、裂纹淡出清理。`贴㊗️` 松手 60ms 时 `#sway` 正在播放 8 帧/400ms 的 `tap` 动作；`laser`/`herd`/爆猪回归通过；重启后自定义 `longPressMode=herd`/`longPressTuning` 保持，旧 state 缺字段与非法值回退 `burst`/默认参数。

### 2026-12-27 追加修订（覆盖上文旧细节）

- **长按行为新增 `walk` 走过去**：长按瞄准（不显示蓄力光晕/抖动），松手后真实小猪窗口沿直线用普通散步动画（waddle + 影子 Waddle 摆动，按 dx 朝向）走到指针位置并停住（落点按当前显示器工作区夹取；速度约 130px/s、320–3400ms，位置写入 `state.json`）；指针在猪身 26px 内松手不产生兜底长距离移动，可被拖拽/菜单/睡眠/右键中断。设置页 7 个长按按钮改 4 列紧凑两行，仍保持 600×720 无横向溢出。
- **瞄准预览**：指针在猪身/贴身处不再生成 260px 默认方向箭头；仅显示连接真实指针的流动渐变虚线 + 燕尾箭头（移除了大落点准星圈/白芯点）；长按移出猪身时主进程保持窗口 interactive（`setAiming`），不会因 `setIgnoreMouseEvents` 丢失捕获而中断蓄力/瞄准。蓄力爆猪仍不显示箭头。
- **镭射眼**：两道激光从双眼汇聚到目标标记点并止于该点（不再穿过/延伸至屏幕边，也不再因旧落点钳制跑到角落）；命中点有持续灼烧光斑、两圈扩散冲击环、16 颗火星与闪光，持续约 0.7s 淡出。
- **碎屏冲撞**：真猪窗口 120ms 加速冲刺 + 320ms 冲击后弹回抖动（最大回弹约 26px、抖动幅度 18px 衰减）+ 260ms 回程，配 `ram-slam` 姿态/影子压缩拉伸；overlay 冲击核心、强闪白/边缘震光、5 圈冲击环、加粗裂纹、16 碎片、28 火星。系统桌面本身不晃动（应用内窗口/overlay 震动）。
- **贴㊗️**：去掉外层白纸、红框、胶带与投影底板，直接抛物投掷大号 ㊗️ emoji 并贴住；落地缩放回弹与停留淡出保留。
- **猪群洪水**：改为 4 列错位纵队（宽度约 4 只猪、路径跨度约 0.30U≈620px 同屏），从边外成波涌入后整体涌过，不再铺满整屏也不是横排；尘烟改为奔跑时从后蹄/身周实时生成并上升消散，不再预摆固定尘团。
- **蓄力外观**：`charge-aura` 光环改为 `closest-side` 径向渐变并在边缘完全透明（无外圈硬框）；爆猪抖动加强为向上偏置的高频弹震（峰值约 7px 位移/2.3° 旋转）且最大蓄力下透明像素仍留边不裁切。
- 验证：`npm run build` 通过；独立 profile Electron 45 + CDP 实窗（600×720 设置页 4+3 按钮零溢出、walk 长按/位移/停止/持久化/无目标不动、aim 端点与指针一致、laser 双线同点+命中特效、ram 5 环/16 碎片/28 火星与 `ram-slam`、贴㊗️计算样式无纸框、herd 同屏 42 只约 620px 纵队与实时烟尘、爆猪抖动采样与 alpha 边距、清理后 0 残层、控制台 0 错）全部通过，截图在 `tmp/scratch/`。

### 2026-12-27 收尾修订（T-0067 ~ T-0069）

- **爆猪时刻对齐**：长按爆猪进入蓄力时主进程为宠物所在显示器预热一个隐藏 overlay 页面（不显示、无箭头、不绘制粒子）；满载时 `fireBurst` 先发真实猪回弹，同时把 burst 事件直接投进已加载 overlay 并显示，计时器改为精确 `CHARGE_DURATION_MS`（去掉额外 +16ms）。实测「猪移除 charging 类 → overlay 首个 `.piglet` 出现」同机延迟约 **6ms**（改动前需临时创建窗口并加载页面）。蓄力取消后隐藏 overlay 在 4.1s 空闲清理。
- **旋转冲撞重力可调**：`longPressTuning.sonicGravity`（`0–2400` 步进 `100`，默认 `600`，旧状态缺省回退 600）通过设置→互动→旋转冲撞的「重力」步进器调节并持久化；主进程把该值传入真猪飞行 `playSonicFlight` 替换固定 560。实窗对照同一右上方目标约 300ms 处中心位移：重力 0 为 −209px，重力 2400 为 −128px；飞行后位置仍回到 700,400。
- **贴㊗️命中点**：贴纸 emoji 改由 canvas 按 `measureText` 真实墨迹边界绘制并居中到落点（不再受 Segoe UI Emoji 超宽行盒/基线影响）；落点 sticker 中心、emoji 盒中心与瞄准箭头 tip 的偏差实测 <0.001px，像素视觉中心偏差约 1.4px（含呼吸/落地倾斜与阴影）。飞行弧线、落地缩放与淡出保留。
- **设置界面去噪**：移除设置页全部 `actionToast` 及 toast 样式和触发（含步进值确认、开关/选项确认、试播/新建/删除提示等）；数值/选中态在控件自身与场景预览中体现，保留预览猪轻推与试播动作；移除 `--scene-toast-*` / `--toast-shadow` 无用变量。底部导航改图标-only 圆形坞：4 个 38px 圆形图标按钮（无文字标签，保留 `aria-label`/`title`），选中为实心鼠尾草圆+奶油图标+深鼠尾草色，hover 为浅色描边圆并上浮 1px（浅/深主题各自 token），600×720 布局无溢出，深浅主题截图通过。
- **侧边停靠去闪烁**：停靠过渡期间全尺寸窗口改定位在最终 peek 窗口的同一 top-left（`fullRect = peekRect origin`），`finishDock()` 只缩小宽高而不移动窗口；幽灵动画终点与静态 peek 在相同局部坐标裁剪一致，`edge-peek` 用 `--peek-window-w/h` 固定自身裁剪框，窗口尺寸切换前后像素不变。取消停靠恢复到拖拽松手时的 `origin` bounds；补齐幽灵完成帧与 `edge-docked` 切换间的 WAAPI 清理（`peek-enter` 不再残留）。实窗 28fps 桌面帧捕获左右停靠均未见 swap 跳变；取消停靠回到 x0,y300、无 ghost/动画残留；重启右停靠恢复 1432,328/104×164 并仅剩 `peekBob`；点击展开回到全尺寸 1316,300 且仅剩常驻动画。

## 随机待机动作可设置（2026-12-27，T-0062）

- **设置位置与控件**：设置→互动 新增第 5 个子页「随机待机」（保留原有 4 个子页与底栏样式），卡片内包含总开关、14 个紧凑动作 chip 多选、最短/最长触发间隔步进器（单位秒，范围 **2–600 秒**，步进 1 秒）与可见状态摘要（`空闲时每 X–Y 秒随机触发 · 已选 N 项`、当前动作池列表）。浅/深主题 600×720 实测无横向溢出、无文字截断，互动页 `scrollWidth=clientWidth=578`；修改设置后不重建页面、滚动位置不变。
- **持久字段与默认值**：`state.json` 新增 `randomIdleEnabled`（默认 `true`）、`randomIdleActions`（默认 `['roll']`）、`randomIdleMinSec` / `randomIdleMaxSec`（默认 `32` / `54`）。旧 state 缺字段按默认值；坏字段安全回退：开关非布尔回默认开，动作池过滤非字符串/非法动作/不安全动作/重复并按固定顺序保存，空池回退默认 `['roll']`；间隔非数字回默认，数字四舍五入并夹取到 2–600，`min>max` 时交换为合法区间。所有旧字段保持兼容。
- **可选动作池（idle-safe）**：`roll`（翻身）、`hop`（蹦跳）、`tap`（点击）、`shake`（定向抖）、`tremble`（蓄力抖）、`spin`（旋转）、`spinReverse`（反向旋转）、`wiggle`（奔跑）、`dance2`（蹦迪2）、`heart`（红心）、`side`（畏缩）、`duo`（双猪）、`turn`（鼓劲）、`hang`（吊着）。排除：`dance`（开关式长循环，不属 `TransientAction`）、`bounce`（点击反馈）、`fall`（会链到持续 `dead`）、`dead`（持续态）、`revive`（依赖阵亡态），以及 `charge`/`feed`/`lockScreen` 等互动宏。随机动作走现有 `runTransient` 路径，继续使用 `actionRounds` 读取轮数但**不改写**用户保存的 `actionRounds`，并保留原有影子、清理与组合互斥。
- **调度规则**：渲染层 `src/renderer/idle-random.ts` 维护唯一 `setTimeout`（`sync()` 幂等，连续进入空闲不会叠加多个定时器）。仅当完全空闲——非睡眠/行走或 autoWalk 待走、非拖拽/指针按住、非蓄力/长按/瞄准、非喂食、非侧边停靠/展开/停靠动画、非菜单或设置面板打开、非锁屏覆盖层、非组合序列/瞬态动作、非 SONIC/RAM 窗口飞行、非爆猪/长按特效期（`fxBusyUntil` 4.2s）且页面可见——才允许排期；`randomIdleEnabled=false` 或动作池为空时不调度。手动动作、睡眠、菜单、拖拽、长按、锁屏、爆猪等打断会取消已排期，恢复完全空闲后重新按配置间隔随机排期；autoWalk 行走期间不触发，行走结束再重新排期。
- **命令与即时生效**：新增 `PanelCommand`：`set-random-idle-enabled`、`set-random-idle-action`（校验 `action` 必须在 `RANDOM_IDLE_ACTIONS` 内，且至少保留 1 个动作）、`set-random-idle-interval`（`bound: 'min'|'max'`，`seconds` 必须为 2–600 整数；越界/非法丢弃，跨过另一端时夹取到对方值保证 `min<=max`）；`PanelWindow.parseCommand` 校验后经主进程持久化并 `sendConfig` 实时下发渲染层；主进程另以 `idle-blockers` 命令把面板打开/锁屏运行时状态同步给渲染层。全程无需重启。
- **验证摘要**（独立 `--user-data-dir`/`APPDATA` Electron 45 + CDP 实窗，端口动态分配，截图在 `tmp/scratch/shots/`）：
  - 纯逻辑：`state.ts` 旧/坏/空池/重复/非法/越界/`min>max`/损坏 JSON 用例与 `saveAppState` 往返全部通过；`idle-random.ts` 延迟上下界、动作池选择、单定时器幂等、配置变更重启间隔、禁用/空池不调度、打断清除等用例通过。
  - 时序：默认池/2–2 秒配置首次随机翻身在配置后 2027ms 触发，动作 3.3s 结束后下一次间隔 2034ms；`roll` 3.3s 后 overlay/类清理干净；运行 5.2s 关闭期间 0 次触发，再开启约 2s 后恢复；池改为仅 `spin` 后按 2 秒间隔仅触发旋转（无 `roll`）。
  - 打断与互斥：手动翻身 3325ms 期间 0 次随机动作、下一间隔 2001ms、`actionRounds` 保持 `{}`；睡眠 2.7s 内 0 次、唤醒后 2025ms 触发；菜单打开 2.7s 内 0 次、关闭后 2022ms 触发；拖拽持续 2.7s 内 0 次、松手（含 Q 弹）后 2668ms 触发；长按蓄力跨过原 2s 截止点仍保持 0 次且未满蓄不爆，松手后 2019ms 触发；锁屏开启 2.7s 内 0 次、关闭后 2018ms 触发；爆猪宏后 4.2s 特效阻塞有效，首次随机触发在启动后 7692ms（符合蓄力+后坐+fx busy+2s）。
  - 行走/停靠：`autoWalk` 实窗首个行走 10843–12193ms（1350ms），行走期间随机 `tap` 0 次，行走结束 2001ms 后重新触发随机动作，位置写入 state；左侧停靠 2.8s 内 0 次随机动作，展开后（300ms 展开 + 640ms Q 弹）2995ms 触发首次翻身。
  - 状态/UI：坏 state 实窗回退为开/`['roll','tap']`/20–80 秒，UI 显示 `空闲时每 20–80 秒随机触发 · 已选 2 项`，动作池/不安全动作/重复项/越界/交叉命令全部按规则回退或拒绝，保存后 state 已规范化；重启后 `enabled/actions/min/max` 与 UI 均恢复；浅/深主题 600×720 截图通过（`tmp/scratch/shots/random-idle-light.png`、`random-idle-dark.png`），`document/页面/卡片` 横向溢出均为 0，14 个 chip 与 5 个子页按钮均不越界；渲染层与面板控制台 0 错误。

## 素材署名与许可

### 代码许可

本项目源码与文档采用 **PolyForm Noncommercial License 1.0.0**（SPDX：`PolyForm-Noncommercial-1.0.0`，全文见 [LICENSE](./LICENSE)，来源 [polyformproject.org/licenses/noncommercial/1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0)）：允许个人学习、业余项目、研究与非商业组织使用；**不允许商业使用**。再分发时请保留 LICENSE 全文与 `Required Notice`。

`assets/` 目录的图片/动图素材**不在**上述授权范围内，另有更严格的非商业声明，见 [`ASSETS-LICENSE.md`](./ASSETS-LICENSE.md)：除 Noto Emoji 基础图为 Apache-2.0 外，其余表情包素材版权归原作者，不授予任何商业使用许可；请勿转售、付费分发或用于商业产品。

> 许可变更说明（2026-12-26）：当前版本源码由 MITNC-1.0 改为 PolyForm Noncommercial 1.0.0，并单列 `ASSETS-LICENSE.md`。已在此前版本获得 MITNC-1.0 授权的副本无法追溯撤回；新限制仅约束当前及后续发行版本。第三方表情包的权利仍归其原作者，本项目不代其授予任何许可。

### Google Noto Emoji

- 基础形象 `assets/pig-side.svg` 取自 [googlefonts/noto-emoji](https://github.com/googlefonts/noto-emoji) 的 `2D/svg/emoji_u1f416.svg`（🐖 U+1F416）。
- 图片/SVG 素材按 **Apache License 2.0** 授权（见该仓库 `2D/svg/LICENSE`，Copyright 2013 Google, Inc.）；Noto Emoji 字体按 **SIL Open Font License 1.1** 授权。
- 页面内联的 SVG 仅添加了闭眼睑图层用于眨眼/睡觉，图形与配色未改。
- 该项保留 **Apache License 2.0**（允许商业使用，须保留 Google 版权与许可声明）；项目其余第三方表情包素材不随 PolyForm 授权，也不得商用，见 [`ASSETS-LICENSE.md`](./ASSETS-LICENSE.md)。

### 主人本地表情包（`D:\Download\猪`）

以下素材来自主人本地下载的 Noto 猪（侧身 🐖）同形象表情包，版权归原权利人；本仓库**不整目录拷贝**，只挑用得到的透明动图并改造成清晰文件名，其余不入库。**这些表情包素材仅限个人非商业使用，不授予商业使用许可**，详见 [`ASSETS-LICENSE.md`](./ASSETS-LICENSE.md)。

| 原文件 | 实际格式与透明通道 | 内容 | 本项目处理 |
| --- | --- | --- | --- |
| `images.png` | PNG 554×554，白底不透明 | Noto 侧身猪基准图 | 仅作形象基准参考，不入库（基础形象用同形的 `pig-side.svg`） |
| `可爱猪翻身.gif` | GIF 512×512，透明，96 帧 ≈3.2s | 整只猪翻身滚动一圈 | **直接复用** → `assets/roll-pig.gif`（翻身） |
| `生气猪.gif` | 实为动画 WebP 311×203，透明，15 帧 0.8s 循环 | 猪低头朝右连拱（生气/拱人） | 2026-12-26 按主人要求**删除**（不再接入 GIF 动作；对应 `assets/angry-pig.webp`、三连生气手势与设置项一并移除） |
| `猪吵架.gif` | 实为动画 WebP 600×203，透明，28 帧 1.25s | 两只猪对吵 | 不入库（不在本次动作清单内，未扩范围） |
| `蹦迪猪.gif`、`蹦迪猪(慢速).gif` | GIF 512×512，**白底不透明**，10 帧 200ms / 700ms | 猪随节拍跳动、全身变色 | **蹦迪2**：桌面原件 `蹦迪猪.gif` 抠白底透明化并归一为 `assets/dance-pig.webp`（440×440@2x，10 帧×20ms 原速彩虹循环，约 0.745× 缩放进 220 窗口，脚底对齐待机），瞬时播 2.6s；**蹦迪1** 仍用 SVG + CSS `hue-rotate` + 跳跃摇摆复刻 |
| `旋转猪.gif` | GIF 480×480，**黑底不透明**，29 帧 2.9s | 猪原地旋转 | 黑底不适合透明桌宠，用 SVG + CSS 360° 旋转**复刻**（旋转） |
| `好猪猪….png` | 实为 WebP 1080×1080，白底不透明 | 猪 +「好猪猪…」思考气泡梗图 | 不入库（白底静止梗图，不在动作清单内） |
| `小眼猪.jpg`、`我以后天天笑.jpg`、`问号.jpg` | JPEG，无透明通道 | 白底/实拍静态梗图 | 不贴进透明桌宠，不入库 |

### 主人微信收藏表情包（8 个候选已接入）

- 2026-12-26 从主人微信收藏表情包导出候选中挑选了 8 个猪 GIF（编号 `W042/W113/W160/W172/W186/W196/W198/W261`），整理在 `assets/pending-stickers/`：`gif/` 为主人桌面原件（另含桌面新增 `蹦迪猪.gif`），`source-webp/` 为同源 wxgf 的高帧率转码 WebP；原件目录打包排除，逐条处理明细见 [`assets/pending-stickers/PROCESSED.md`](./assets/pending-stickers/PROCESSED.md)。
- 已全部抠白/灰底 → 透明，输出 440×440@2x 无损 WebP 到 `assets/` 并接入环菜单/设置：`W042 → hang-pig.webp` 吊着（37 帧 2.47s，绳顶贴窗口上缘）、`W113 → revive-pig.webp` 复活（18 帧 1.20s，灰猪仰躺→变粉站立，尾帧≈待机）、`W160 → fall-pig.webp` 倒地（12 帧 0.80s，0.70s 后接阵亡）、`W172 → wiggle-pig.webp` 奔跑（10 帧 0.666s，源 1:1；显示名由「摇摆」改「奔跑」，无损重调肤色对齐待机 `#ffd2b1`：肤色 (254,209,178)、粉 (230,119,142)、深 (44,44,43)）、`W186 → side-pig.webp` 畏缩（9 帧 0.60s，已镜像朝左）、`W196 → duo-pig.webp` 双猪（8 帧 0.53s，宽画幅整体缩到约 0.47×）、`W198 → turn-pig.webp` 鼓劲（8 帧 0.53s，已镜像朝左）、`W261 → dead-pig.webp` 阵亡（2 帧 0.13s 循环，持续态）；另桌面 `蹦迪猪.gif → dance-pig.webp` 蹦迪2。
- 均为微信 `wxgf`（HEVC）解密后转码，原画来自网络表情包，版权归原作者；**仅限个人非商业使用，不授予商业使用许可**，详见 [`ASSETS-LICENSE.md`](./ASSETS-LICENSE.md)。

### 参考实现

- [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT）：参考了 Windows 透明置顶窗参数、`setIgnoreMouseEvents(ignore, { forward: true })` + 光标轮询兜底、`skipTaskbar` 重建时机、托盘/开机自启的职责划分。未复制其代码，渲染层与主进程均为本项目原生 TS 重写，不依赖 DSH。

## 已验证（2026-12-26 ~ 2026-12-27，本机 Windows 11 / 125% 缩放 / 1920×1080）

- 停靠探头平滑展开（2026-12-27，T-0046，独立 profile Electron 45 + CDP 实窗）：`npm run build` 通过；左/右 100% 点击探头均由 `edge-expand` WAAPI（300ms）从探头姿态连续拉出（左：translateX -100→+5.5→0、scaleX -1→跨 0 翻正→1.08→1；右：translateX +100→-5.36→0、不翻转）并落位 220×220，`#edgeExpand` 隐藏、无残留 WAAPI/类、`edgeDocked=null`，落位后触发 Q 弹；按住后 8px 拖动即取消过渡并 1:1 跟窗（左/右实测窗口坐标精确跟随，松手保存位置）；右键展开落位后圆环才出现（约 418ms 后才出现，Esc 关闭）；75%×120% 探头按实际 layout 缩放（start scale 1.2）；拖动取消后靠边重停靠仍播 440ms `peek-enter`，Esc/失焦/快速双击/重启恢复/非停靠启动均无残留。
- 点击动作 `tap`（2026-12-27，T-0037，独立 profile Electron 45 + CDP 实窗）：`npm run build` 通过；动作库 18 个动作 / 17 个轮数行含「点击」(`action: tap`, 图标 `tap`，提示与轮数行由面板模型自动生成)，轮数步进 1→3 写回 `state.json`，勾进圆环 6/10；设置试播 1 轮实跑 402ms（1 个前冲峰），3 轮 `duration=400ms iterations=3` 实跑 1201ms（3 个峰间隔约 403ms）；默认朝左峰值 `translateX=-10.5px`（`matrix(1.0184, -0.0569, 0.0535, 0.9565, -10.5, 2.6)`），镜像开启后 `+10.5px` / 正倾（`--flip: -1`）；影子 `shadow-tap` 同步 400ms×轮数，min opacity 0.832 / scaleX 0.922↔1.036，全程无旋转无漂移；125%（275×275）峰值/顶击截图 alpha 左边距 8/7px、镜像右边距 8px、四边 alpha 0 不裁切；圆环「点击」、「组合 1」试播与环内组合均触发 3 轮 tap；点击/拖拽/定向抖新动作/睡眠/右键菜单中断后无残留 WAAPI 或 `action-*` 类，重复触发 `currentTime` 500→49ms 从第 1 轮重开；渲染层/面板控制台 0 错误。临时截图：`tmp/scratch/shots/{tap-left-peak,tap-left-bump,tap-right-peak,settings-actions,ring-tap}.png`（不提交）。

- 新增大小 / 蹦跳 / 红心 / 纯旋转 / 连续右击收起（2026-12-27，独立 profile Electron 45 + CDP 实窗）：`npm run build` 通过；设置 600×720 全页零溢出（选择 17 项 3×6、调节 16 项 2×8、起居 4 行（含 60–120% 滑杆）、互动 4 区块零溢出）；缩放 80%→176px、60%→132px、120%→264px，舞台 `matrix(0.8/0.6/1.2)`，80% 下命中区（按 0.8 换算）内点击触发 Q 弹、透明角不触发，120% 在工作区边缘按屏夹取，重启后窗口 176px/镜像/轮数/红心设置/环选择全部恢复（14/14 持久化断言，含旧/坏字段回退）；`蹦跳` 900ms×2 轮 WAAPI（sway+影子）关键帧下蹲/腾空/落地实测矩阵，镜像后 +x 偏移；`眼冒红心` 0.56s 同步心搏（两眼 scale 同时 0.9↔1.34，实测宽 22.9→34.1px，起跳时间差 0ms，无白边）；`周身飘心` 默认 12 颗/轮×2 轮 24 颗（8–31px 不等，重启配置 10 颗×2 轮 20 颗），错峰飘升后清空；`旋转`/`反向旋转`/快甩只跑纯旋转，无 boing；环形菜单第二次右键（中心椭圆）立即关闭且隐藏设置预载一起销毁、不移动/缩放小猪、不二次弹出，`Esc`/失焦/宠物侧二次右击同样关闭；交互断言 56/56 通过。蓄力光效改为无进度条连续渐强：面板 DOM 无 `charge-ring`，`--charge` 采样 0.052→0.704 时光晕 opacity 0.049→0.669、scale 0.737→0.945，`pig-svg` 双层 `drop-shadow` 半径 0.52/0.94→7.04/12.67px 与 saturate 1.011→1.155 单调平滑，无 `charge-1/2/3` 突变；`npm run build` 通过。喂食收尾修复：`food` WAAPI 改用 `fill:'forwards'` 并让 `cancelFeed` 清空 `innerHTML`，实窗采样 2913ms→2961ms（动画结束后、取消定时器前）保持 `opacity:0` 不回弹，3006ms 后 `hidden:true`/`htmlLen:0`/无碎渣残留。`朝前抛洒` 优化为宽扇形：角度 35–75° 改为 20–80°（经 4–90°→20–90°→20–80° 两轮按主人反馈收紧）、速度 420–1240px/s、出生抖动 ×1.8；1920×1080 overlay 实窗 33 只 450ms dx 2–276px / y 297–568px，800ms dx 5–662px / y 95–755px 覆盖宽扇形，消除窄锥集中。爆猪混入食物与边框表现（2026-12-27）：互动页新增 6 食物多选 + 0–16 数量步进 + 直接落出/边框弹跳分段；布局实测 600×720 互动页 `scrollH=484=clientH`、区块无重叠、选项区无横向溢出；面板命令/持久化实测取消苹果→5 种、数量 6→4→5、边框 fall，重启恢复；真实长按蓄力经主进程→overlay 实测 5 个 `.burst-food` 且均为所选类型；空食物数组 `[]` 重启仍为全未选；overlay 独立实窗 fall 模式 40 粒子 2.8s 内全部越界移除（900ms maxY 781 > floor 760），bounce 模式 49 粒子 0–2.4s 全部留在框内且 4.2s 清空，foods=`[apple,corn]` 仅出现 apple/corn。

- 动作抽象 / 组合编排 / 新设置页 / 侧边探头 / 退出 / 食物比例（2026-12-27，独立 profile Electron 45 + CDP 实窗）：`renderer/actions.ts` 新增 `BaseAction`/`CompositeAction`，渲染层 `PetAnimAction`/`ChargeAction`/`FeedAction`/`LockScreenAction`，主进程 `run-steps` 下发内置宏与组合步骤；圆环实测含 `蓄力爆猪/投喂/猪猪锁屏` + 2 个组合，组合「喂完打滚冒心」450ms 时 `#food` 可见、2960ms 后进入 `action-roll` 且 `.heart` 12 颗、6.6s 清空；「蹦跳冒爆」同时生成 overlay 34 只 + 2 食物（apple/corn）；锁屏宏开关 overlay target 出现/消失；投喂宏用 `feedFood=corn` 显示玉米；点击小猪可中断喂食组合，之后不再打滚/冒心；蓄力宏自动蓄力后 overlay 出现；设置页重做后动作页 17 动作 + 3 内置宏可滚动无横溢，组合页 600×720 零滚动且新建/改名/附带粒子/放进圆环/重启恢复，互动页 `scrollH=482=clientH` 无重叠，起居页「退出」可见；`chargeBurstFoodRatio` 默认 15%→20% 落盘，overlay 独立实窗 50%/0%/100% 分别 21/0/37 个食物（严格 `round(pigs*ratio/100)`）；侧边探头改为正常猪身大小裁切：默认 `peekScale=100` 时窗口 104×164、pig 188px（`edgeDocked=right` 时 pig rect x=0，只露头/前半身），`peekScale=75` 时窗口 79×124、pig 141px（left 探头 x=-63）；设置→起居新增「停靠探头大小」60–120% 步进 5 滑杆且起居页 `scrollH=482=clientH` 无滚动；滑到 75 后 state `edgePeekScale=75`，拖到左缘探头 `79×124/pig141` 并截图无内部剪裁，重启恢复探头 75% 与滑块 75；设回 100 拖右缘 `104×164/pig188` 截图确认只露左半头身；按住探头立刻恢复 220×220/stage block，继续拖动为 `pet dragging` 完整身体，松手 `edgeDocked=null` 且 x 落盘；圆环「退出」与起居页「退出」按钮均实测主进程退出（targets=0）。

- 蓄力爆猪 / 喂红薯 / 猪猪锁屏 / 互动设置页（2026-12-26 21:17）：临时 Electron CDP 实窗验证 `npm run build` 通过（main 52.6KB，含两个新 overlay；renderer 31KB，panel 19.1KB）。互动页 4 栅栏项宽度 126.6px 全可点、页面 272px 无溢出、无元素越界；连续切换 `all/forward/fountain/random/all` 全部写回 `state.json`（页面 aria-pressed 同步）。长按：520ms 时 charging/`--charge` 0.182、光环 dashoffset 493.4px；1240ms 时 `charge-1/2/3` 与 `--charge` 0.938；111 帧 WAAPI 抖动早段平均位移 1.58px→晚段 5.32px（3.37×）；满蓄后 pet 清理、overlay 1536×864 出现 35 只小猪且 260ms 内位置变化 39–244px；直接追加 `forward`/`fountain` 后粒子数 35→79→114，末次 burst 后自动销毁 overlay target=0，宠物窗口存活。提前松手取消（`charging`→`pet`，无 overlay，无 `.boing`）；短按仍 `sway boing`。猪猪锁屏：5 只 188×188、x 809–1239 分散，700ms 后全部移动 19–55px，开关 开启/关闭 同步，关闭后 lockscreen target=0。喂红薯：450ms 红薯 41×41、900ms 8 颗碎渣并缩到 30px、1300ms 10 颗/19px、2000ms 11px、3000ms `food.hidden=true` 且碎渣清理；面板自动关闭，喂食动画结束回待机。最终 `state.json` chargeBurstMode=all 重开面板选中正确；实窗截图确认互动页/蓄力光环/吃的红薯/爆猪粒子/5 只锁屏小猪视觉正常。21:20 调参复测：粒子尺寸 24–64px（min 不变，102 只样本 min 24.0 / max 63.5 / 43 只 >46）。21:21 按反馈修正 `all` 散开感：不再强制所有小猪净向上，完整 360° 径向速度 480–1100px/s，纵向 ×0.6 后叠加 180–340px/s 向上踢力；实窗新一波 37 只 72ms 位移四象限分布 10/9/8/10（左/右/上/下均有），水平位移 −82.9 至 +79.0px，纵向 −59.7 至 +33.5px（19 上/18 下），33/37 水平位移 >20px。21:27 再调：粒子尺寸 min 24 / max 84；`all` 纵向 ×0.7、向上踢力 320–560px/s；实窗 34 只 72ms 四象限 16/12/1/5（仍四散），28 上 / 6 下，平均 dy −32.0px，dx −90.0~+88.4px，dy −91.6~+40.5px；114 只尺寸 min 24.3 / max 83.6（40 只 >64）。锁屏数量设置 1–20（默认 5）：步进器 + 后界面 6 只 / `state.json lockScreenCount=6`，开启锁屏渲染 6 只，开启中 − 后实时重空降至 5 只并存 5；互动页 lockRow 91.4px、feed 底 625.2 < 页底 635.2、scroll 272/272 无越界。21:32 新增反向旋转：实窗选择页 15 tile（新增「反向旋转」+ 镜像箭头图标）4 行仍 162px、调节页 14 行仍 180px、scroll 272/272 无溢出；预览时 `#sway` 为 `spin-reverse`、animationName `spin-reverse`、0.78s、transform 矩阵 b<0（逆时针），正向 `spin` 仍 b>0；轮数调到 3 后存 `actionRounds.spinReverse=3`、时长 2.34s；勾进圆环后重开菜单显示 8 项（含反向旋转）并从环触发同样 `spin-reverse`。

- `npm run build`：`tsc --noEmit` + esbuild 通过，产出 `dist/main/main.js`（31.2kb）、`dist/preload/{preload,panel}.js`、`dist/renderer/*`、`dist/panel/{panel.js,panel.html,panel.css}`。
- `npm run dev` / 直接启动 Electron：透明无边框窗可见（220×220 DIP，125% 下 275×275 px）、无阴影、skipTaskbar、初始不抢焦点。
- 鼠标穿透（用置顶测试窗口 `clickcatcher` 承接穿透事件，OS 级鼠标注入）：透明角落 `WS_EX_TRANSPARENT` 保持置位，单击/拖动均落到下层窗口，不触发宠物也不移动窗口；移入猪身椭圆后立即变可交互，单击/拖动由宠物接收。
- 交互：单击 Q 弹、双击蹦迪1（`hue`/`dance` 动画运行，双击开/关，单击停止）、空闲自动行走（约 24–88 DIP，窗口尺寸不漂移，位置写回 state.json；可在设置关闭）、随机眨眼（眼睑透明度 0→1→0）；右键打开环形菜单（下），动作逐项可达。生气动作/三连生气已移除。
- 田园风环形菜单 / 猪圈设置（2026-12-26 重做 + 删除生气 / 奔跑调色 + 抖动/镜像，Electron 45 + CDP 实窗）：右键打开 380×380 面板；默认 7 项（睡觉/蹦迪1/旋转/翻身/奔跑/鼓劲/设置）、48px 按钮半径 136px、环 300×300、0 出窗；无 `.ring-sprig` 与 `.radial-hint`；把宠物窗放在 (1316,632) 打开/切设置/关闭/触发动作，`petMoved=false`。设置面板 600×720「群友的猪圈」：场景高 350、页面区 272、栅栏底栏 72（3 项：选择 / 调节 / 起居，无回圆环/退出）；「选择」页 14 个可勾选（含定向抖/蓄力抖，默认 5 个，5/10），「调节」页 13 个计时动作 3 列 5 行 180px 高（无裁切/无溢出），步进器在 1/6 禁用边界；「起居」页 3 行（自己到处走 / 左右镜像 / 开机自启）页脚在栅栏上方；`autoWalk=false` 等待 16.8s 无 `walking`/位置不变；`state.json` 持久化 `menuActions/autoWalk/mirror/actionRounds`，旧 `angry` 槽位迁移成 `turn`；右上角 × 关闭整个面板且宠物位置不变。
- 抖动与镜像验证（2026-12-26）：`定向抖` WAAPI duration=900ms，暂停在 187.5ms 时默认 `translate(-1.96px, +1.59px)`（沿面朝左下），开启镜像后 `(+2.17px, +1.28px)`（右下）；设 2 轮时 `iterations=2`。`蓄力抖` duration=1100ms，700ms/1000ms 两采样矩阵不同（含 scale/rotate），确认为不规则多方向；`#sway` 动画清理后不残留。镜像开：`state.json.mirror=true`，宠物 `.mirrored`、`.pig-svg` matrix `-1`、`.overlay`（奔跑预览 `wiggle-pig.webp`）也 matrix `-1`，面板小猪带 `is-mirrored`；行走覆盖验证 `idle=-1 / walk-left=+1 / walk-right=-1`；重启同 profile 后镜像与 `shake=2 轮` 仍生效。镜像关时 `.pig-svg` 为 `matrix(1,0,0,1,0,0)`。
- 设置加载切换优化（2026-12-26，Electron 45 + CDP + ffmpeg gdigrab 60fps 实窗）：去掉 `.settings-view` 的 `view-in` 与 `.settings-page` 的 `page-in` 入场缩放/位移/淡入；菜单与设置拆成两个固定尺寸窗，菜单可见后预加载隐藏设置窗（600×720），`viewReady` 后 `capturePage()` 确认绘制。实测：打开菜单期间 2 个面板 target（1 可见菜单 380×380 + 1 隐藏设置 600×720），点设置后 30ms 内仅剩设置 target 600×720（x=716,y=128），`#app[data-view=settings]`、`actions=14`、`rounds=13`、`settingsView` animation=none/opacity=1，切「调节」13 行无溢出；设置关闭后 panel target=0；菜单关闭也清除隐藏设置窗；极早点击（预加载未完成）排队后 42ms 切换完整；ffmpeg 60fps 桌面录制 35–39 帧为旧菜单位置圆环、40 帧直接为新设置窗完整页面，无中间方块/无设置位圆环/无空白帧。`npm run build` 通过。
- 奔跑（原摇摆）调色与动作清理（2026-12-26）：`assets/wiggle-pig.webp` 重编码保持 440×440、10 帧、时长 `[66,67,67,66,67,67,66,67,67,66]`、loop=0、alpha/透明边/四角不变，无损重调肤色：肤色均值 (253.7,209.0,178.0) 对齐待机 `#ffd2b1`，粉 (229.9,119.0,142.4)、深 (41.1,43.6,43.3) 同步提亮去暗沉；体积 318 KB→329.8 KB。删除 `assets/angry-pig.webp`、生气动作/设置项/三连手势及对应 CSS/图标。
- 动图毛边治理样板（2026-12-26，T-0022 先做「鼓劲」，最终版纯色矢量分层重绘 + 凹陷修复 + 手动补尾/背，平涂质量对齐 roll-pig）：`tmp/scripts/clean-pig-edges.py turn` 重算 `assets/turn-pig.webp`：① 轮廓：加宽 matte 带 R=5.5 src px 的 50% mask 找回浅桃色边缘（消除浅咬边），填 ≤24 src px 微孔（保尾卷真孔）→ SDF σ=0.6 → contourpy 亚像素闭合轮廓；外轮廓轻平滑 σ=1.2，**仅对浅/中凹段**混入强平滑 σ=4.5（转角窗 2 src px；凹度 0.06–0.18 渐入、0.95–1.38 渐出保留腿缝/耳口/尾卷锐凹），权重平滑 σ=1.2；尾卷孔独立 σ=1.0 → 8× 超采样 3520² 填充+BOX 降采样。② 色层：可靠区（侵蚀阈值 0.7 src px）按源 5 色聚类中心（body/snout pink/magenta/light pink/dark）分类，剔除压缩散点、标签扩展 4 src px，各色层闭合轮廓平滑（鼻/眼 Hermite）并在 body 轮廓上 8× 平涂、按轮廓覆盖率裁剪后 BOX 降采样。保持 440×440/8 帧/时长 `[66,67,67,66,67,67,66,66]`/loop=0/镜像锚点；脚底稳定 y=379（y=378 满覆盖恒定 214..240、中心 227）；半透明像素 55,129→12,211→11,983→11,837→11,420→11,534（主人两轮手绘精修合成），浅色 semi 脏边与近白残留全帧 0；耳/鼻/眼/内 U/尾卷孔（98–232 px²）与腿/蹄角保留；不透明区与原平滑版均值差 ≤2.9/255（平涂调色板）；union bbox (13,108)–(425,379)，最小边距 14；两轮手绘精修合成 55,164 B，体积 316,034→53,108→53,752→53,484→54,302→**55,164 B (53.9 KiB)**（`tmp/scripts/apply-turn-retouch.py`）。独立 Electron+CDP 实窗点圆环「鼓劲」`action-turn`/`turn-pig.webp?play=2`/`naturalWidth=440`，约 1s 回 `pet`；深/灰/白/绿底实窗截图确认平涂干净，标注的 rump→后腿凹陷已圆顺、无白边无锯齿；`npm run build` 通过。
- 9 个新 GIF 动作（2026-12-26，worker T-0003 + coordinator 接入；资产校验见 `assets/pending-stickers/PROCESSED.md`）：`hang/revive/fall/wiggle/side/duo/turn/dead/dance` 9 个 `assets/*-pig.webp` 均为 440×440 透明 WebP、四角 alpha=0、无白/灰底；实窗面板逐个触发均进入对应 `action-*` 且 overlay `naturalWidth=440`、到期回落 `pet`/无 overlay：`dance2` 2600ms、`hang` 2380ms（实测 50ms 内完成解码加载）、`revive` 1080ms、`wiggle` 1250ms、`side` 510ms、`duo` 1450ms、`turn` 960ms；`fall` 700ms 后自动切 `dead-pig.webp`（类名只留 `action-dead`），`dead` 直接触发时持续存在；在 `dead` 状态点一下猪触发 bounce 并清除，最终回待机。
- 其余 8 个动作平涂矢量重构（2026-12-26 晚，T-0022 推广，`tmp/scripts/vectorize-pig-assets.py`）：`side` 9f/60,792 B、`wiggle` 10f/73,800 B（恢复棕色眉毛）、`duo` 8f/56,612 B、`hang` 37f/333,300 B（去除体内深色/绳色散点：深色 ≥40、绳色 ≥500 canvas px² 可见连通块，保留 4 个眼/鼻孔特征与完整吊绳）、`revive` 18f/92,486 B、`fall` 12f/83,638 B、`dead` 2f/8,264 B、`dance` 10f/60,572 B（逐帧 K=6 保留彩虹色相循环）；均 440×440 无损 WebP、原逐帧时长、loop=0、四角/四边 alpha 0、近白残留 0；质检与合成方法见 `assets/pending-stickers/PROCESSED.md`。`turn` 最终 55,164 B（主人 23:15 二次精修合成）。`npm run build` 通过。
- 拖拽：慢拖松手 Q 弹且状态落盘；快甩松手触发旋转；窗口移动量与鼠标位移一致；拖出屏幕时夹在工作区右缘（x=1316 DIP）。
- 开机自启：此前原生右键菜单勾选验证过 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 出现 `top.qunyou.pet` 项且 `openAtLogin=true`；现由设置面板开关 / 托盘菜单调用同一 `setAutoStartEnabled`（新面板开关点击待人工验收）。
- 关闭到托盘：Alt+F4 后窗口隐藏、进程存活、状态不变；再次启动程序（第二实例）0.15s 退出且把已有窗口唤回，仅一个窗口；环菜单/设置「退出」后进程与调试端口关闭；重启后窗口恢复到 state.json 记录的 `(1252, 584)`。
- 托盘：托盘图标/菜单由 `src/main/tray.ts` 创建（显示 / 开机自启 / 退出），通过 `Tray` + `nativeImage(assets/tray.png)`；**受本机任务栏自动隐藏 + 全屏 IDE 影响，托盘图标的鼠标点击未做自动化实测**（避免干扰用户鼠标），菜单回调与主进程命令共用同一组函数。
- 打包（`npm run dist`，**此前版本，尚未重打**）：`release/qunyou-pet-0.1.0-setup.exe`（NSIS，约 118 MB）、`release/qunyou-pet-0.1.0-portable.exe`（便携版，约 107 MB）、`release/win-unpacked/` 产出；对 `release/win-unpacked/QunyouPet.exe --user-data-dir=... --remote-debugging-port=9345` 冒烟（`innerWidth=220`、`window.pet` 存在、动图/tray 从 asar 加载、空闲行走写 state.json）。该产物不含本轮新增的田园面板、设置三页、新 GIF 动作与奔跑配色修正；需另行 `npm run dist` 重打并补 asar 冒烟。

## 已知限制

- 仅面向 Windows（`process.platform === 'win32'` 下的登录项与图标行为），未做跨平台打包验证。
- 睡觉状态不跨重启保存；窗口位置、圆环动作选择（`menuActions`，至少 1 个、最多 10 个）、自动走路开关（`autoWalk`）、随机待机开关/动作池/触发间隔（`randomIdleEnabled` / `randomIdleActions` / `randomIdleMinSec` / `randomIdleMaxSec`，间隔 2–600 秒整数，动作池至少 1 个、只能从 14 个 idle-safe 动作中选）、左右镜像（`mirror`）、小猪大小（`petScale` 60–120%）、红心样式与每轮数量（`heartStyle` / `heartCount`）和各动作轮数（`actionRounds` 1–6）会保存。
- 随机待机每轮只触发一个瞬态动作，触发间隔按「上一个动作结束并恢复完全空闲后」重新开始计时；爆猪/长按特效结束后固定保守等待约 4.2 秒再计入下一个随机间隔；随机池不允许清空（至少保留 1 项，关闭请用总开关）；`dance`/`bounce`/`fall`/`dead`/`revive` 与互动宏不在随机池内。
- 未实现素材里的"猪吵架"动图、思考气泡梗图与照片类梗图（原因见上表）；8 个微信收藏候选 + 桌面 `蹦迪猪.gif` 已归一接入（见上）。
- 动作轮数是按当前整套默认时长（`ACTION_MS` 基础值）成倍延长，不是拆成源动画单帧计数；`阵亡` 持续态不提供轮数；循环素材与 CSS 动画直接延长时间；`定向抖`/`点击`/`蓄力抖`/`蹦跳`/`红心` 用 WAAPI iterations 或按轮计时表示轮数（1 轮分别 900ms / 400ms / 1100ms / 900ms / 2000ms 基准）；`红心` 的 2.0s/轮内完成当轮全部飘心，眼冒红心持续整个时长同步心搏。`生气`（旧 `angry`）已删除，旧 state 中该槽位迁移为 `turn`（鼓劲）。
- 新 GIF 动作的取舍：`双猪`（W196）受 220 窗宽限制整体约 0.47× 体型；`吊着`（W042）绳顶故意贴窗口上缘，无损 2.1MB 为最大素材；`阵亡` 是持续态（点猪/睡觉/其它动作解除）；`蹦迪2` 瞬时只播 2.6s；`倒地` 约 0.70s 后自动转 `阵亡`；各动作计时相对素材循环留 60–150ms 余量避免回帧闪回。
- 无 AI 对话、余额、Agent 联动、透明 WebM 视频、多开、DSH 依赖。
- 许可说明：源码与文档为 PolyForm Noncommercial 1.0.0（不可商用）；`assets/` 表情包素材另受 [`ASSETS-LICENSE.md`](./ASSETS-LICENSE.md) 约束（除 Noto 基础图为 Apache-2.0 外，其余不授予商业许可）。
- 小限制：窗口宽度在 125% 缩放下随位置在 220/221 DIP 间抖动 1px（Electron 分数 DPI 取整），不影响点击区与使用；`roll-pig.gif` 保留 512×512 原图，由 CSS 缩放到 188px 显示框；`release/` 尚未用本轮代码重打。
- 合并注意：本次改动集中在 `src/shared/types.ts`、`src/main/state.ts`、`src/main/main.ts`、`src/main/pet-window.ts`、`src/main/panel-window.ts`、`src/panel/panel.{html,css,ts}`、`src/renderer/renderer.ts`，并新增独立模块 `src/renderer/idle-random.ts`；若与其它 worktree 同时改动 `PetConfig` / `PetCommand` / `PanelCommand` / `PanelModel` 或设置页 markup，请保持 `idle-blockers` 命令与新字段一并保留。
- 已删除动作：`生气` / `assets/angry-pig.webp` / 三连生气手势（主人评价质量不够，按 2026-12-26 晚要求删除）；奔跑仅调整动图肤色，不改待机猪/现有代码的配色。
- 开发过程记忆在 `./tmp/`（不进版本库）。
