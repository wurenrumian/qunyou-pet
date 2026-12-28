export const REPO_URL = 'https://github.com/wurenrumian/qunyou-pet';
export const RELEASES_URL = `${REPO_URL}/releases/latest`;
export const README_URL = `${REPO_URL}#readme`;
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
export const ASSETS_LICENSE_URL = `${REPO_URL}/blob/main/ASSETS-LICENSE.md`;

export type Tone = 'sage' | 'terracotta' | 'rose' | 'gold';

export interface Feature {
  icon: IconName;
  tone: Tone;
  title: string;
  summary: string;
  points: string[];
}

export type IconName =
  | 'pig'
  | 'bolt'
  | 'flame'
  | 'sparkle'
  | 'heart'
  | 'devices'
  | 'download'
  | 'github'
  | 'sun'
  | 'moon'
  | 'arrow'
  | 'music'
  | 'cursor'
  | 'check';

export const FEATURES: Feature[] = [
  {
    icon: 'pig',
    tone: 'rose',
    title: '桌面小猪，轻量又可爱',
    summary: '以小猪「群友」为核心，安静待在桌面上，也会在你需要时冒个泡。',
    points: [
      '待机呼吸与眨眼、左右镜像、空闲散步、侧边停靠探头',
      '浅 / 深主题与昼夜月相设置页，实时跟随系统',
      '成长值与 9 档称号悬停铭牌，气泡文字与小猪叫声',
      '拖拽文字或图片到猪头即可投喂'
    ]
  },
  {
    icon: 'bolt',
    tone: 'gold',
    title: '20+ 动作，想怎么玩就怎么玩',
    summary: '从 Q 弹到蹦迪，从翻身到阵亡，动作库比你想的丰富。',
    points: [
      '蹦跳、旋转 / 反向旋转、摇摆、翻身、侧躺、双猪、吊着',
      '复活、倒地 / 阵亡、顶飞、点击、拱一下、蹦迪 1/2、红心',
      '疯狂索尼克、碎屏冲撞、金太阳「太阳」等程序化与动图动作',
      '放进圆环菜单、调轮数、随机待机、自定义组合编排与 3 个内置宏'
    ]
  },
  {
    icon: 'flame',
    tone: 'terracotta',
    title: '9 种长按玩法，松手见真章',
    summary: '按住猪身蓄力，瞄准指针，松开就是一场桌面小演出。',
    points: [
      '蓄力爆猪、旋转冲撞、镭射眼、碎屏冲撞、贴㊗️',
      '猪群洪水、走过去：老牌玩法一个不少',
      '喷火与猪叫（连续声波）：最新加入的长按玩法',
      '长按时长、反弹重力、猪群数量等参数都能在设置里调'
    ]
  },
  {
    icon: 'sparkle',
    tone: 'sage',
    title: '饰品与音乐，彩蛋藏在旋律里',
    summary: '18 首内置曲目全部跟随律动，还能给小猪换上新行头。',
    points: [
      '光环、小翅膀、墨镜、围巾、吉他，可自由佩戴',
      '播放《赌神》自动戴墨镜，Freebird 自动背吉他',
      '《皇后大道东（伴奏）》逐句时间戳歌词、音符哼唱、耳机佩戴模式、自定义随机池、悬停音符开关',
      '《邦友的酒》踩点 Q 弹，《33 Max Verstappen》从「嘟嘟嘟嘟」起播并拱四下',
      '《春日影》起播弹出台词气泡；《赌神》自动墨镜、Freebird 自动吉他；「太阳」动作变成纯金神猪，台下感恩表情包围观'
    ]
  },
  {
    icon: 'heart',
    tone: 'rose',
    title: '互动养成，越玩越有感情',
    summary: '每一次点击、投喂和长按，都让小猪慢慢长大。',
    points: [
      '点击、动作、喂食、长按结算成长值，9 档称号从小猪仔到猪神',
      '1–12 字自定义称号与悬停进度铭牌',
      '气泡文字自定义，9 段本地合成猪叫（含吃完小嗝彩蛋）',
      '红心反馈样式与 6 种零食投喂，连续互动不重样'
    ]
  },
  {
    icon: 'devices',
    tone: 'terracotta',
    title: '跨平台，还要低占用',
    summary: 'Electron 45 + 原生 TypeScript，没有前端框架的额外开销。',
    points: [
      'Windows / macOS / Linux 三端可用',
      '猪猪锁屏、系统托盘、快捷键、开机自启',
      '待机低占用优化：透明置顶窗口按需渲染',
      '设置面板「群友的猪圈」集中管理全部玩法，直达 GitHub 原仓库、Star 与检查更新'
    ]
  }
];

export interface LongPressMode {
  id: string;
  name: string;
  tagline: string;
  description: string;
  meta: string[];
  isNew?: boolean;
}

export const LONG_PRESS_MODES: LongPressMode[] = [
  {
    id: 'burst',
    name: '蓄力爆猪',
    tagline: '越按越鼓，松手炸出一整屏小猪',
    description:
      '蓄力约 1.45 秒满格，松手瞬间爆出 32–44 只小猪，还能按比例混入红薯、玉米、胡萝卜、苹果、西瓜等 6 种食物。',
    meta: ['四散 / 喷泉 / 定向', '边框弹跳或落出', '食物混入比例可调']
  },
  {
    id: 'sonic',
    name: '旋转冲撞',
    tagline: '转得越快，飞得越远',
    description:
      '绕自身中心加速旋转，松手后整只小猪化作飞行体飞出，受重力与四边反弹影响，最多反弹 16 次后滑回原位。',
    meta: ['蓄力越久初速越高', '重力 / 反弹次数可调']
  },
  {
    id: 'laser',
    name: '镭射眼',
    tagline: '双眼蓄光，扫射落点',
    description: '双眼随蓄力逐渐变亮，松手射出两道激光汇聚在指针处，附带灼烧光斑、冲击环与火星。',
    meta: ['双道激光', '落点精准指向']
  },
  {
    id: 'ram',
    name: '碎屏冲撞',
    tagline: '高速冲刺，蓄力越久裂纹越狠',
    description: '小猪高速冲向落点并弹回抖动，撞击处按蓄力分为轻 / 中 / 满三档：网纹范围、射线与碎片数量、冲击环（2 / 3 / 4 圈）、闪白与震屏幅度逐档升级。',
    meta: ['三档蓄力裂纹', '冲击环 · 碎片 · 震屏']
  },
  {
    id: 'blessing',
    name: '贴㊗️',
    tagline: '把祝福贴到你想贴的地方',
    description: '蓄力抖动后抛出无边框大号 ㊗️，沿抛物线飞向指针落点并稳稳贴住，停留片刻后淡出。',
    meta: ['抛物线投掷', '停留时长可调']
  },
  {
    id: 'herd',
    name: '猪群洪水',
    tagline: '一整个猪群，浩浩荡荡路过',
    description: '4 列错位纵队成波涌过屏幕，蹄后实时扬起尘烟；数量与持续时间都能在设置里调。',
    meta: ['16–60 只可调', '4 列错位纵队']
  },
  {
    id: 'walk',
    name: '走过去',
    tagline: '你指哪儿，它走哪儿',
    description: '不蓄力、不抖动，松开后小猪用散步步态直线走到指针落点，并记住这个新位置。',
    meta: ['散步步态', '自动保存位置']
  },
  {
    id: 'fire',
    name: '喷火',
    tagline: '红蜡烛一口，火焰 emoji 慢慢飘到落点',
    description: '猪嘴前举起 emoji 蜡烛 🕯️，松手朝指针方向喷出一摊摊 🔥：散布飞出、减速停在落点周围再慢慢消失；有小概率变成蓝蜡烛与蓝火。',
    meta: ['红 / 蓝蜡烛彩蛋', '飞行 · 停驻 · 淡出'],
    isNew: true
  },
  {
    id: 'squeal',
    name: '猪叫',
    tagline: 'QoP 大招同款，一路轰到屏幕边',
    description: '松手朝指针方向轰出一条窄扇形音波：扁平椭圆声波环先快后慢、越到远端越密集，一直打到屏幕边缘；同时合成连续猪叫，打中中心还会挖出圆孔、不再收成尖角。',
    meta: ['扁椭圆立体声波', '先快后慢 · 远端密集'],
    isNew: true
  }
];

export type AccessoryId = 'halo' | 'wings' | 'sunglasses' | 'scarf' | 'guitar';

export interface Accessory {
  id: AccessoryId;
  name: string;
  hint: string;
}

export const ACCESSORIES: Accessory[] = [
  { id: 'halo', name: '光环', hint: '金色光环悬在头顶正上方，走路也自带圣光。' },
  { id: 'wings', name: '小翅膀', hint: '长在猪背上的两只小翅膀，随时准备起飞。' },
  { id: 'sunglasses', name: '墨镜', hint: '酷盖必备；播放《赌神》时还会自动戴上。' },
  { id: 'scarf', name: '围巾', hint: '一条暖呼呼的围巾，陪你过冬。' },
  { id: 'guitar', name: '吉他', hint: '背上一把电吉他；播放 Freebird 时自动上身。' }
];

export type TrackTag = '彩蛋' | '华语' | '经典' | '古典·纯音乐' | '日系' | '电子';

export interface Track {
  id: string;
  title: string;
  artist: string;
  tags: TrackTag[];
  note: string;
  egg?: string;
}

export const TRACK_TAGS: TrackTag[] = ['彩蛋', '华语', '经典', '古典·纯音乐', '日系', '电子'];

export const TRACKS: Track[] = [
  {
    id: 'yun-genshin',
    title: '云原神',
    artist: '内置曲目',
    tags: ['华语'],
    note: '跟着节拍轻轻摇摆。'
  },
  {
    id: 'bangyou',
    title: '邦友的酒',
    artist: '内置曲目',
    tags: ['彩蛋', '华语'],
    note: '实测 129.95 BPM 踩点，小猪跟着节拍 Q 弹律动。',
    egg: '踩点 Q 弹'
  },
  {
    id: 'nocturne',
    title: '降E大调夜曲 Op.9 No.2',
    artist: '肖邦',
    tags: ['古典·纯音乐'],
    note: '安静的夜里，小猪也会慢下来陪你听完。'
  },
  {
    id: 'never-gonna',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    tags: ['经典'],
    note: '经典旋律响起，桌面也跟着轻快起来。'
  },
  {
    id: 'see-you-again',
    title: 'See You Again',
    artist: 'Wiz Khalifa feat. Charlie Puth',
    tags: ['经典'],
    note: '旋律一响，小猪也跟着轻轻摇摆。'
  },
  {
    id: 'kuxing',
    title: '苦行东南山（2倍速版）',
    artist: '内置曲目',
    tags: ['华语'],
    note: '2 倍速版本，节拍更快更带劲。'
  },
  {
    id: 'hengshan',
    title: '衡山路宛平路',
    artist: '内置曲目',
    tags: ['华语'],
    note: '城市夜风里，跟着旋律左右晃。'
  },
  {
    id: 'music',
    title: 'music',
    artist: '内置曲目',
    tags: ['古典·纯音乐'],
    note: '纯音乐曲目，适合专注时循环播放。'
  },
  {
    id: 'queen-road',
    title: '皇后大道东（伴奏）',
    artist: '内置曲目',
    tags: ['彩蛋', '华语'],
    note: '伴奏版带 52 句时间戳歌词，小猪会按拍点逐句冒出歌词气泡。',
    egg: '时间戳歌词气泡'
  },
  {
    id: 'doudizhu',
    title: '欢乐斗地主',
    artist: '内置曲目',
    tags: ['华语'],
    note: '一秒回到牌桌，快乐就是这么简单。'
  },
  {
    id: 'max-verstappen',
    title: '33 Max Verstappen',
    artist: '内置曲目',
    tags: ['彩蛋', '经典'],
    note: '从「嘟嘟嘟嘟」起播，小猪连续拱四下。',
    egg: '嘟嘟嘟嘟 + 拱四下'
  },
  {
    id: 'you-got-to-move',
    title: 'You got to move',
    artist: '内置曲目',
    tags: ['经典'],
    note: '节奏一推，小猪就停不下来。'
  },
  {
    id: 'freebird',
    title: 'Freebird (Solo)',
    artist: 'Lynyrd Skynyrd',
    tags: ['彩蛋', '经典'],
    note: '播放时小猪自动背上吉他，化身摇滚猪。',
    egg: '自动背吉他'
  },
  {
    id: 'umibozu',
    title: '海百合海底谭',
    artist: '内置曲目',
    tags: ['日系'],
    note: '轻快的日系旋律，音符哼唱停不下来。'
  },
  {
    id: 'god-of-gamblers',
    title: '赌神',
    artist: '内置曲目',
    tags: ['彩蛋', '华语'],
    note: '播放时小猪自动戴上墨镜，气场全开。',
    egg: '自动戴墨镜'
  },
  {
    id: 'animal',
    title: 'Animal (deadmau5 Remix)',
    artist: 'deadmau5',
    tags: ['电子'],
    note: '电子节拍，蹦迪感直接拉满。'
  },
  {
    id: 'ymca',
    title: 'YMCA',
    artist: 'Village People',
    tags: ['经典'],
    note: '经典舞曲，跟着节奏一起摇摆。'
  },
  {
    id: 'haruhikage',
    title: '春日影',
    artist: 'MyGO!!!!!',
    tags: ['彩蛋', '日系'],
    note: '播放时弹出气泡「なんで「春日影」やったの！？」。',
    egg: '专属台词气泡'
  }
];

export interface Platform {
  id: string;
  name: string;
  badge: string;
  icon: IconName;
  formats: string[];
  note: string;
}

export const PLATFORMS: Platform[] = [
  {
    id: 'windows',
    name: 'Windows',
    badge: 'x64',
    icon: 'devices',
    formats: ['安装版 .exe（NSIS，推荐）', '便携版 .exe（免安装）'],
    note: '需要开机自启请选择安装版；便携版每次会解压到临时目录。'
  },
  {
    id: 'macos',
    name: 'macOS',
    badge: 'arm64 / x64',
    icon: 'devices',
    formats: ['Apple Silicon .dmg / .zip', 'Intel .dmg / .zip'],
    note: '按你的芯片选择 arm64（M 系列）或 x64（Intel）。'
  },
  {
    id: 'linux',
    name: 'Linux',
    badge: 'x64',
    icon: 'devices',
    formats: ['AppImage', '.deb'],
    note: 'Linux 暂不支持自动注册开机自启，其余玩法一致。'
  }
];
