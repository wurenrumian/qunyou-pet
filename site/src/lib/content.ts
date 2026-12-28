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
  ascii: string;
  meta: string;
}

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
  | 'music'
  | 'cursor'
  | 'check'
  | 'wave'
  | 'shuffle';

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

export function tierRangeLabel(tier: TitleTierItem): string {
  return tier.maxLevel === null ? `Lv.${tier.minLevel}+` : `Lv.${tier.minLevel}–${tier.maxLevel}`;
}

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
    ascii: [
      '┌──────────────┐',
      '│   ╱╲___╱╲    │',
      '│  (  ● ●  )   │',
      '│   ╰─(oo)─╯   │',
      '└────┬────┬────┘',
      '    ╰──────╯    '
    ].join('\n'),
    meta: '呼吸眨眼 · 散步 · 侧边探头 · 镜像'
  },
  {
    icon: 'bolt',
    tone: 'gold',
    title: '21 动作 + 3 宏',
    ascii: [
      '  ╲ │ ╱   ╭↻╮   ╱╲_╱╲ ',
      ' ─(● ●)─ (oo )  (● ●) ',
      '  ╱(oo)╲  ╰─╯   ═════ ',
      '   SUN    SPIN   HOP  ',
      '  · · · · · · · · · · ',
      '   [ring] + [combo]   '
    ].join('\n'),
    meta: '动图 / 程序动作 · 环形菜单 · 自定义组合'
  },
  {
    icon: 'flame',
    tone: 'terracotta',
    title: '10 种长按',
    ascii: [
      '              ╲ │ ╱ ',
      '  ╱╲_╱╲  HOLD ─ ★ ─ ',
      ' ( ● ● )══════▸╱ │ ╲',
      '  (oo)              ',
      '  · · · · · · · · · ',
      '  HOLD -> AIM -> FIRE'
    ].join('\n'),
    meta: '蓄力瞄准释放 · 参数可调'
  },
  {
    icon: 'sparkle',
    tone: 'sage',
    title: '饰品与音乐',
    ascii: [
      '   (───)     ♪   ♫ ',
      '   ╱╲_╱╲   ♪       ',
      '  [(● ●)]  │  │  │ ',
      '   ╰(oo)╯  ▁▃▅▃▆▂▁ ',
      '  · · · · · · · · ·',
      '  5 items · 20 tracks'
    ].join('\n'),
    meta: '5 件饰品 · 20 首跟着拍子摇'
  },
  {
    icon: 'heart',
    tone: 'rose',
    title: '养成与气泡',
    ascii: [
      '╭───────────────╮',
      '│ Lv.5 ██████░░ │',
      '╰──╮ ───────────╯',
      '   ╰─ ╱╲_╱╲      ',
      '     ( ● ● )     ',
      '      (oo)       '
    ].join('\n'),
    meta: '9 档称号 · 拖字图投喂 · 9 段猪叫'
  },
  {
    icon: 'devices',
    tone: 'terracotta',
    title: '轻量跨平台',
    ascii: [
      '┌─────┬─────┬─────┐',
      '│ Win │ Mac │ Lin │',
      '├─────┴─────┴─────┤',
      '│  ╱╲_╱╲   ╱╲_╱╲  │',
      '│ ( ● ● ) ( ● ● ) │',
      '└─────────────────┘'
    ].join('\n'),
    meta: 'Win / macOS / Linux · 猪猪锁屏'
  }
];

export interface LongPressMode {
  id: string;
  name: string;
  tagline: string;
  ascii: string;
  meta: string[];
  isNew?: boolean;
}

export const LONG_PRESS_MODES: LongPressMode[] = [
  {
    id: 'burst',
    name: '蓄力爆猪',
    tagline: '炸出 32–44 只小猪 + 零食',
    ascii: [
      '     ╱╲_╱╲       ★       ╱╲_╱╲     ',
      '    ( o o )    ╲ │ ╱    ( o o )    ',
      '       ╲        ╲│╱        ╱       ',
      '        ╲  ╭─╱╲___╱╲─╮    ╱        ',
      '   ★ ────  │( >   < )│  ──── ★     ',
      '        ╱  ╰──( oo )─╯    ╲        ',
      '       ╱        ╱│╲        ╲       ',
      '     ╱╲_╱╲     ╱ │ ╲     ╱╲_╱╲     '
    ].join('\n'),
    meta: ['四散 / 喷泉 / 定向', '混入食物比例可调']
  },
  {
    id: 'sonic',
    name: '旋转冲撞',
    tagline: '加速自旋，四边反弹后归位',
    ascii: [
      '┌──────────────────────────────┐',
      '│      ╭─*──────╮              │',
      '│     ╱          ╲    ╭───╮    │',
      '│   ╱             ╲  ( o o )   │',
      '│  *    (start)    ╲  ╰(oo)╯   │',
      '│   ╲     ╱╲_╱╲     ╲  ╱       │',
      '│    ╲   ( > < )     *         │',
      '│     ╰─────────────╱          │',
      '└──────────────────────────────┘'
    ].join('\n'),
    meta: ['重力 / 反弹次数可调']
  },
  {
    id: 'laser',
    name: '镭射眼',
    tagline: '双眼蓄光，双束汇聚灼烧',
    ascii: [
      '  ╱╲_______╱╲  ',
      ' (  ●     ●  ) ',
      ' │  ╲     ╱  │ ',
      ' │   ╲(oo)╱  │ ',
      ' ╰─u──╲─╱──u─╯ ',
      '       v       ',
      '     ╲ │ ╱     ',
      '     ─ * ─     ',
      '     ╱ │ ╲     '
    ].join('\n'),
    meta: ['精准瞄准 · 冲击环']
  },
  {
    id: 'ram',
    name: '碎屏冲撞',
    tagline: '轻 / 中 / 满三档裂纹与震屏',
    ascii: [
      '                           ┌───────────────┐',
      '  ╱╲___╱╲                  │  ╲    │    ╱  │',
      ' (  > <  ) ═ ═ ═ ═ ═ ═ ═ > │────╲──┼──╱────│',
      ' │ (oo)  │ ─ ─ ─ ─ ─ ─ ─ > │ ─ ─ ─ * ─ ─ ─ │',
      ' ╰─u───u─╯                 │────╱──┼──╲────│',
      '   RUN         DASH        │  ╱    │    ╲  │',
      '                           └───────────────┘'
    ].join('\n'),
    meta: ['2 / 3 / 4 圈冲击环']
  },
  {
    id: 'blessing',
    name: '贴㊗️',
    tagline: '抛物线扔出大号 ㊗️ 贴住',
    ascii: [
      '           · ─ ─ ─ ─ ─ ·         ',
      '        ·                 ·      ',
      '      ·                     ▼    ',
      '    ╱╲_╱╲                ╔═════╗ ',
      '   ( ● ● )               ║  *  ║ ',
      '    (oo)                 ║ +++ ║ ',
      '   ╰u──u╯                ╚═════╝ '
    ].join('\n'),
    meta: ['停留时长可调']
  },
  {
    id: 'herd',
    name: '猪群洪水',
    tagline: '4 列错位纵队，蹄下扬尘',
    ascii: [
      ' · ·   ╱╲_╱╲    ╱╲_╱╲    ╱╲_╱╲  ',
      ' ··   ( ● ● )  ( ● ● )  ( ● ● ) ',
      '    · ·   ╱╲_╱╲    ╱╲_╱╲    ╱╲_╱╲',
      '    ··   ( ● ● )  ( ● ● )  ( ● ● )',
      ' · ·   ╱╲_╱╲    ╱╲_╱╲    ╱╲_╱╲  ',
      ' ··   ( ● ● )  ( ● ● )  ( ● ● ) '
    ].join('\n'),
    meta: ['16–60 只可调']
  },
  {
    id: 'walk',
    name: '走过去',
    tagline: '指哪走哪，并记住新位置',
    ascii: [
      '                                 ╭───╮',
      '                                 │ ▶ │',
      '  ╱╲___╱╲                        ╰─┬─╯',
      ' (  ● ●  )                         │  ',
      ' │ (oo)  │  ·  ·  ·  ·  ·  ·  ▸    ●  ',
      ' ╰─u───u─╯                      target'
    ].join('\n'),
    meta: ['散步步态 · 位置持久化']
  },
  {
    id: 'fire',
    name: '喷火',
    tagline: '举🕯️喷出🔥，减速聚堆淡出',
    ascii: [
      '             )                    ▲      ',
      '  ╱╲___╱╲   ( )        ▲     ▲   ▲▲▲   ▲ ',
      ' (  ● ●  )  ╭─╮  · ·▸ ▲▲▲   ▲▲▲ ▲▲▲▲▲ ▲▲▲',
      ' │ (oo)  │  │ │  · ·▸  ▲   ▲▲▲▲  ▲▲▲   ▲ ',
      ' ╰─u───u─╯  │ │                  · ·     ',
      '            ╰─╯ CANDLE ─────▸  SETTLE    '
    ].join('\n'),
    meta: ['约 30% 蓝蜡烛彩蛋'],
    isNew: true
  },
  {
    id: 'squeal',
    name: '猪叫',
    tagline: 'QoP 同款声波扇面轰到屏边',
    ascii: [
      '                                 ╭─────╮ ',
      '                       ╭────╮   ╱  ···  ╲',
      '  ╱╲___╱╲      ╭──╮   ╱  ..  ╲ │  ╭───╮  │',
      ' ( > O < ) ──> │()│  │  ╭──╮  ││  │   │  │',
      ' │(     )│ ──> │()│  │  ╰──╯  ││  │   │  │',
      ' ╰─u───u─╯     ╰──╯   ╲  ..  ╱ │  ╰───╯  │',
      '                       ╰────╯   ╲  ···  ╱',
      '                                 ╰─────╯ '
    ].join('\n'),
    meta: ['先快后慢 · 合成猪叫']
  },
  {
    id: 'railgun',
    name: '超电磁炮',
    tagline: '抛硬币蓄电，蓝白电磁炮轰向指针',
    ascii: [
      '                            ╲│╱   ⚡       ',
      '  ╱╲___╱╲        ◉  ◉       ╲│╱           ',
      ' (  ● ●  ) ════════════════════════▸  ✦  ',
      ' ╰─o───o─╯   COIN  →  ══════════  IMPACT   ',
      '              TOSS    RAILGUN              '
    ].join('\n'),
    meta: ['抛硬币 + 电磁炮 · 合成音效'],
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
  { id: 'halo', name: '光环', hint: '头顶正上方，戴耳机时自动抬高。' },
  { id: 'wings', name: '小翅膀', hint: '背上一对小翅膀。' },
  { id: 'sunglasses', name: '墨镜', hint: '播《赌神》自动戴上。' },
  { id: 'scarf', name: '围巾', hint: '红白条纹围巾。' },
  { id: 'guitar', name: '电吉他', hint: '播 Freebird / 春日影 自动背上。' }
];

export type TrackTag = '彩蛋' | '华语' | '经典' | '古典·纯音乐' | '日系' | '电子';

export interface Track {
  id: string;
  title: string;
  artist: string;
  duration: string;
  bpm: number;
  tags: TrackTag[];
  note?: string;
  egg?: string;
}

export const TRACK_TAGS: TrackTag[] = ['彩蛋', '华语', '经典', '古典·纯音乐', '日系', '电子'];

export const TRACKS: Track[] = [
  {
    id: 'yun-genshin',
    title: '云原神',
    artist: '鹿喑、多多poi',
    duration: '0:47',
    bpm: 115,
    tags: ['华语']
  },
  {
    id: 'bangyou',
    title: '邦友的酒',
    artist: '活跃黑江乐、弦卷心',
    duration: '2:43',
    bpm: 130,
    tags: ['彩蛋', '华语'],
    note: '129.95 BPM，小猪会踩着鼓点蹦跳。',
    egg: '踩点 Q 弹'
  },
  {
    id: 'nocturne',
    title: '降E大调夜曲 Op.9 No.2',
    artist: '肖邦 · Rousseau',
    duration: '4:27',
    bpm: 101,
    tags: ['古典·纯音乐']
  },
  {
    id: 'never-gonna',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    duration: '3:31',
    bpm: 113,
    tags: ['经典']
  },
  {
    id: 'see-you-again',
    title: 'See You Again',
    artist: 'Wiz Khalifa、Charlie Puth',
    duration: '3:45',
    bpm: 80,
    tags: ['经典']
  },
  {
    id: 'kuxing',
    title: '苦行东南山（2倍速版）',
    artist: '殷正洋',
    duration: '1:45',
    bpm: 100,
    tags: ['华语']
  },
  {
    id: 'hengshan',
    title: '衡山路宛平路',
    artist: 'ChiliChill',
    duration: '3:54',
    bpm: 98,
    tags: ['华语']
  },
  {
    id: 'music',
    title: 'music',
    artist: 'Peterparker69、Jeter',
    duration: '2:17',
    bpm: 70,
    tags: ['古典·纯音乐']
  },
  {
    id: 'queen-road',
    title: '皇后大道东（伴奏）',
    artist: '罗大佑',
    duration: '3:55',
    bpm: 121,
    tags: ['彩蛋', '华语'],
    note: '带 52 句时间戳歌词，播到哪句冒哪句气泡。',
    egg: '时间戳歌词气泡'
  },
  {
    id: 'doudizhu',
    title: '欢乐斗地主',
    artist: '腾讯游戏',
    duration: '0:32',
    bpm: 130,
    tags: ['华语']
  },
  {
    id: 'max-verstappen',
    title: '33 Max Verstappen',
    artist: 'Carte Blanq, Nils Van Zandt',
    duration: '2:35',
    bpm: 128,
    tags: ['彩蛋', '经典'],
    note: '从「嘟嘟嘟嘟」直接起播，开头自动连拱四下。',
    egg: '嘟嘟嘟嘟 + 拱四下'
  },
  {
    id: 'you-got-to-move',
    title: 'You Got to Move',
    artist: 'Mississippi Fred McDowell',
    duration: '3:18',
    bpm: 74,
    tags: ['经典']
  },
  {
    id: 'freebird',
    title: 'Freebird (Solo)',
    artist: 'Lynyrd Skynyrd',
    duration: '4:17',
    bpm: 152,
    tags: ['彩蛋', '经典'],
    note: '播放期间自动背上复古蓝绿电吉他。',
    egg: '自动背吉他'
  },
  {
    id: 'umibozu',
    title: '海百合海底谭',
    artist: 'n-buna feat. 初音ミク',
    duration: '3:54',
    bpm: 120,
    tags: ['日系']
  },
  {
    id: 'god-of-gamblers',
    title: '赌神',
    artist: '卢冠廷',
    duration: '1:26',
    bpm: 73,
    tags: ['彩蛋', '华语'],
    note: '播放期间自动戴上墨镜，停播恢复原样。',
    egg: '自动戴墨镜'
  },
  {
    id: 'animal',
    title: 'Animal (deadmau5 Remix)',
    artist: 'Martin Garrix · deadmau5',
    duration: '4:46',
    bpm: 128,
    tags: ['电子']
  },
  {
    id: 'ymca',
    title: 'YMCA',
    artist: 'Village People',
    duration: '4:42',
    bpm: 128,
    tags: ['经典']
  },
  {
    id: 'haruhikage',
    title: '春日影',
    artist: 'MyGO!!!!!（原曲 CRYCHIC）',
    duration: '4:13',
    bpm: 194,
    tags: ['彩蛋', '日系'],
    note: '一开头就弹「なんで「春日影」やったの！？」，播放期间自动背上电吉他。',
    egg: '专属台词 · 自动背吉他'
  },
  {
    id: 'only-my-railgun',
    title: 'only my railgun',
    artist: 'fripSide',
    duration: '4:10',
    bpm: 143,
    tags: ['日系', '彩蛋'],
    note: '《某科学的超电磁炮》OP，长按超电磁炮玩法的最佳 BGM。',
    egg: '超电磁炮 OP'
  },
  {
    id: 'ni-cong-dan-dong-lai',
    title: '你从丹东来',
    artist: '将军の交响曲',
    duration: '4:18',
    bpm: 124,
    tags: ['彩蛋'],
    note: '播放期间自动保持金太阳动作：戴墨镜的纯金神猪 + 感恩观众 +「太阳升起来啦！」气泡。',
    egg: '播放全程 · 金太阳动作'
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
    icon: 'windows',
    formats: ['安装版 .exe（推荐）', '便携版 .exe'],
    note: '开机自启与键盘跟随建议使用安装版。'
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
