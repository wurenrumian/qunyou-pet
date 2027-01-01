export const APP_VERSION = 'v3.2.5';
export const REPO_URL = 'https://github.com/wurenrumian/qunyou-pet';
export const RELEASES_URL = `${REPO_URL}/releases/latest`;
export const README_URL = `${REPO_URL}#readme`;
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
export const ASSETS_LICENSE_URL = `${REPO_URL}/blob/main/ASSETS-LICENSE.md`;

export type Tone = 'sage' | 'terracotta' | 'rose' | 'gold';

export type IconName =
  | 'pig'
  | 'bolt'
  | 'flame'
  | 'sparkle'
  | 'heart'
  | 'devices'
  | 'windows'
  | 'apple'
  | 'linux'
  | 'download'
  | 'github'
  | 'sun'
  | 'moon'
  | 'arrow'
  | 'check';

export interface Feature {
  icon: IconName;
  tone: Tone;
  title: string;
  desc: string;
  chips?: readonly string[];
}

export const HERO_BUBBLES: readonly string[] = [
  '群友你好呀！',
  '别戳啦，再戳要生气了！',
  'kskbl? zdjd?',
  '全民制作人们，大家好',
  '我证明了ABC猜想，只是这里地方太小，写不下',
  '你和AI比起来，不也是猪吗',
  '哼哼，摸鱼中~',
  '太阳升起来啦！'
];

export interface TitleTierItem {
  minLevel: number;
  /** Last level of the tier (inclusive); null for the open-ended top tier. */
  maxLevel: number | null;
  title: string;
}

export const TITLE_TIERS: readonly TitleTierItem[] = [
  { minLevel: 1, maxLevel: 4, title: '小猪仔' },
  { minLevel: 5, maxLevel: 9, title: '小猪历' },
  { minLevel: 10, maxLevel: 19, title: '实习猪' },
  { minLevel: 20, maxLevel: 34, title: '打工猪' },
  { minLevel: 35, maxLevel: 49, title: '老猪历' },
  { minLevel: 50, maxLevel: 64, title: '退休猪' },
  { minLevel: 65, maxLevel: 79, title: '猪管家' },
  { minLevel: 80, maxLevel: 94, title: '圈主' },
  { minLevel: 95, maxLevel: null, title: '猪神' }
];

export function titleForLevel(level: number): string {
  let title = TITLE_TIERS[0].title;
  for (const tier of TITLE_TIERS) {
    if (level >= tier.minLevel) title = tier.title;
  }
  return title;
}

export const FEATURES: Feature[] = [
  {
    icon: 'pig',
    tone: 'rose',
    title: '桌面常驻',
    desc: '透明无边框置顶窗，点击穿透。会呼吸、眨眼、散步、睡觉，还会贴在屏幕边缘探头张望。'
  },
  {
    icon: 'bolt',
    tone: 'gold',
    title: '动作与圆环',
    desc: '21 个动作 + 3 个互动宏，编进环形菜单或自定义组合（最多 12×12 步），按 1–6 轮重复。'
  },
  {
    icon: 'flame',
    tone: 'terracotta',
    title: '17 种长按玩法',
    desc: '按住蓄力、移动鼠标瞄准、松手触发：喷火、猪叫、超电磁炮、群殴米波、虚式「茈」……'
  },
  {
    icon: 'sparkle',
    tone: 'sage',
    title: '14 款饰品',
    desc: '自由叠戴，也能一键随机或清空；放歌时还会自动换装。',
    chips: [
      '光环',
      '小翅膀',
      '墨镜',
      '围巾',
      '电吉他',
      '24 号',
      '扑克牌',
      '麦克风',
      '红牛帽',
      '财神帽',
      '福字贴',
      '存钱缝',
      '厨师帽',
      '黑色高礼帽'
    ]
  },
  {
    icon: 'heart',
    tone: 'rose',
    title: '互动与成长',
    desc: '互动涨经验升 9 档称号；10 种表情自动反应；把文字或图片拖给猪头就能投喂；按场景冒气泡、发出叫声。'
  },
  {
    icon: 'devices',
    tone: 'terracotta',
    title: '跨平台',
    desc: 'Windows / macOS / Linux 安装包；猪猪锁屏在每块显示器上空降一群小猪；Windows 还支持跟随鼠标键盘与全局媒体键。'
  }
];

export interface LongPressMode {
  id: string;
  name: string;
  tagline: string;
}

export const LONG_PRESS_MODES: LongPressMode[] = [
  { id: 'burst', name: '蓄力爆猪', tagline: '松手炸出一群小猪和零食' },
  { id: 'sonic', name: '旋转冲撞', tagline: '带光球高速自旋，撞墙反弹归位' },
  { id: 'laser', name: '镭射眼', tagline: '双眼射出等离子光束灼烧指针' },
  { id: 'ram', name: '碎屏冲撞', tagline: '冲撞指针，震屏加裂纹' },
  { id: 'blessing', name: '贴㊗️', tagline: '抛物线扔出大号 ㊗️ 贴在落点' },
  { id: 'herd', name: '猪群洪水', tagline: '纵队小猪从身后涌向指针' },
  { id: 'walk', name: '走过去', tagline: '走到指针处，并记住新位置' },
  { id: 'fire', name: '红蜡烛', tagline: '举起 🕯️ 撒出一片 🔥' },
  { id: 'firebreath', name: '喷火', tagline: '龙息火焰，偶尔喷出蓝火' },
  { id: 'squeal', name: '猪叫', tagline: '月牙形声波扇面轰到屏幕边缘' },
  { id: 'railgun', name: '超电磁炮', tagline: '抛硬币蓄电，橙金电磁炮轰向指针' },
  { id: 'firework', name: '放烟花', tagline: '礼花升空绽放，多形态双环' },
  { id: 'sandevistan', name: '斯安维斯坦', tagline: '彩虹残影，时停闪现' },
  { id: 'purple', name: '虚式「茈」', tagline: '四段吟唱后苍赫融合推出去' },
  { id: 'meepo', name: '群殴米波', tagline: '分身和真猪一起围上去轮流平 A' },
  { id: 'net', name: '捕获网', tagline: '向指针落点抛网罩住再收回' },
  { id: 'random', name: '随机', tagline: '每次长按随机抽一个玩法' }
];

/** 站点示意猪只支持这 5 层 SVG 饰品。 */
export type PreviewAccessoryId = 'halo' | 'wings' | 'sunglasses' | 'scarf' | 'guitar';

export interface Track {
  id: string;
  title: string;
  artist: string;
  egg?: string;
}

export const TRACKS: Track[] = [
  { id: 'yun-genshin', title: '云原神', artist: '鹿喑、多多poi', egg: '脚踩云朵' },
  { id: 'bangyou', title: '邦友的酒', artist: '活跃黑江乐、弦卷心', egg: '踩点 Q 弹' },
  { id: 'nocturne', title: '降E大调夜曲 Op.9 No.2', artist: '肖邦 · Rousseau' },
  {
    id: 'never-gonna',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    egg: '自动持麦 + 双蹄踩踏'
  },
  { id: 'see-you-again', title: 'See You Again', artist: 'Wiz Khalifa、Charlie Puth', egg: '自动印 24 号' },
  { id: 'kuxing', title: '苦行东南山（2倍速版）', artist: '殷正洋' },
  { id: 'hengshan', title: '衡山路宛平路', artist: 'ChiliChill' },
  { id: 'music', title: 'music', artist: 'Peterparker69、Jeter' },
  {
    id: 'queen-road-instrumental',
    title: '皇后大道东（伴奏）',
    artist: '罗大佑',
    egg: '52 句繁体歌词气泡'
  },
  {
    id: 'doudizhu',
    title: '欢乐斗地主',
    artist: '腾讯游戏',
    egg: '自动持扑克牌 + 台词气泡'
  },
  {
    id: 'max-verstappen',
    title: '33 Max Verstappen',
    artist: 'Carte Blanq, Nils Van Zandt, Maxx Power',
    egg: '四连拱 + 红牛帽'
  },
  { id: 'you-got-to-move', title: 'You Got to Move', artist: 'Mississippi Fred McDowell' },
  { id: 'freebird', title: 'Freebird (Solo)', artist: 'Lynyrd Skynyrd', egg: '自动背吉他' },
  { id: 'umibozu', title: '海百合海底谭', artist: 'n-buna feat. 初音ミク', egg: '日语气泡' },
  { id: 'god-of-gamblers', title: '赌神', artist: '卢冠廷', egg: '自动戴墨镜' },
  {
    id: 'animal',
    title: 'Animal (deadmau5 Remix)',
    artist: 'Martin Garrix · deadmau5',
    egg: '高潮喊 put your hands up!'
  },
  { id: 'ymca', title: 'YMCA', artist: 'Village People', egg: '双蹄跺脚舞' },
  {
    id: 'haruhikage',
    title: '春日影',
    artist: 'MyGO!!!!!（原曲 CRYCHIC）',
    egg: '专属台词 + 自动背吉他'
  },
  { id: 'only-my-railgun', title: 'only my railgun', artist: 'fripSide', egg: '超电磁炮 BGM' },
  { id: 'ni-cong-dan-dong-lai', title: '你从丹东来', artist: '将军の交响曲', egg: '全程金太阳动作' },
  {
    id: 'i-really-want-to-stay-at-your-house',
    title: 'I Really Want to Stay at Your House',
    artist: 'Rosa Walton & Hallie Coggins',
    egg: '大哭表情'
  },
  { id: 'gongxi-facai', title: '恭喜发财', artist: '刘德华', egg: '财神帽 + 福字贴' },
  { id: 'queen-road', title: '皇后大道东', artist: '罗大佑、蒋志光', egg: '52 句繁体歌词气泡' },
  { id: 'nocturne-impromptu', title: '幻想即兴曲 Op.66（英雄）', artist: '肖邦 · Rousseau' },
  { id: 'nocturne-minute', title: '小狗圆舞曲 Op.64 No.1', artist: '肖邦 · Rousseau' }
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
    icon: 'windows',
    formats: ['安装版 .exe（推荐）', '便携版 .exe'],
    note: '开机自启与键盘跟随建议用安装版。'
  },
  {
    id: 'macos',
    name: 'macOS',
    badge: 'arm64 / x64',
    icon: 'apple',
    formats: ['Apple Silicon .dmg / .zip', 'Intel x64 .dmg / .zip'],
    note: 'M 系列芯片选 arm64，Intel 选 x64。'
  },
  {
    id: 'linux',
    name: 'Linux',
    badge: 'x64',
    icon: 'linux',
    formats: ['AppImage', '.deb 安装包', '.rpm 安装包'],
    note: '暂不支持自动注册开机自启。'
  }
];
