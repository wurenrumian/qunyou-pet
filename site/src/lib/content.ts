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
    title: '桌面常驻',
    ascii: [
      '┌──────────────┐',
      '│   ╱╲___╱╲    │',
      '│  (  ● ●  )   │',
      '│   ╰─(oo)─╯   │',
      '└────┬────┬────┘',
      '    ╰──────╯    '
    ].join('\n'),
    meta: '呼吸眨眼 · 散步 · 探头 · 镜像'
  },
  {
    icon: 'bolt',
    tone: 'gold',
    title: '19 动作 + 3 宏',
    ascii: [
      '  ╲ │ ╱   ╭↻╮   ╱╲_╱╲ ',
      ' ─(● ●)─ (oo )  (● ●) ',
      '  ╱(oo)╲  ╰─╯   ═════ ',
      '   SUN    SPIN   HOP  ',
      '  · · · · · · · · · · ',
      '   [ring] + [combo]   '
    ].join('\n'),
    meta: '动图 / 程序化 · 圆环 · 组合'
  },
  {
    icon: 'flame',
    tone: 'terracotta',
    title: '9 种长按',
    ascii: [
      '              ╲ │ ╱ ',
      '  ╱╲_╱╲  HOLD ─ ★ ─ ',
      ' ( ● ● )══════▸╱ │ ╲',
      '  (oo)              ',
      '  · · · · · · · · · ',
      '  HOLD -> AIM -> FIRE'
    ].join('\n'),
    meta: '9 种桌面演出 · 参数可调'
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
      '  5 items · 18 tracks'
    ].join('\n'),
    meta: '全曲律动 · 彩蛋自动触发'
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
    meta: '9 档称号 · 投喂 · 9 段猪叫'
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
    meta: '三端同源 · 猪猪锁屏 · 低占用'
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
    meta: ['先快后慢 · 合成猪叫'],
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
  { id: 'halo', name: '光环', hint: '头顶正上方，戴耳机自动抬高。' },
  { id: 'wings', name: '小翅膀', hint: '背上前 / 后一对小翅膀。' },
  { id: 'sunglasses', name: '墨镜', hint: '播放《赌神》自动戴上。' },
  { id: 'scarf', name: '围巾', hint: '暖红针织围巾。' },
  { id: 'guitar', name: '吉他', hint: '播放 Freebird 自动背上。' }
];

export type TrackTag = '彩蛋' | '华语' | '经典' | '古典·纯音乐' | '日系' | '电子';

export interface Track {
  id: string;
  title: string;
  artist: string;
  tags: TrackTag[];
  note?: string;
  egg?: string;
}

export const TRACK_TAGS: TrackTag[] = ['彩蛋', '华语', '经典', '古典·纯音乐', '日系', '电子'];

export const TRACKS: Track[] = [
  {
    id: 'yun-genshin',
    title: '云原神',
    artist: '内置曲目',
    tags: ['华语']
  },
  {
    id: 'bangyou',
    title: '邦友的酒',
    artist: '内置曲目',
    tags: ['彩蛋', '华语'],
    note: '实测 129.95 BPM 踩点 Q 弹。',
    egg: '踩点 Q 弹'
  },
  {
    id: 'nocturne',
    title: '降E大调夜曲 Op.9 No.2',
    artist: '肖邦',
    tags: ['古典·纯音乐']
  },
  {
    id: 'never-gonna',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    tags: ['经典']
  },
  {
    id: 'see-you-again',
    title: 'See You Again',
    artist: 'Wiz Khalifa feat. Charlie Puth',
    tags: ['经典']
  },
  {
    id: 'kuxing',
    title: '苦行东南山（2倍速版）',
    artist: '内置曲目',
    tags: ['华语']
  },
  {
    id: 'hengshan',
    title: '衡山路宛平路',
    artist: '内置曲目',
    tags: ['华语']
  },
  {
    id: 'music',
    title: 'music',
    artist: '内置曲目',
    tags: ['古典·纯音乐']
  },
  {
    id: 'queen-road',
    title: '皇后大道东（伴奏）',
    artist: '内置曲目',
    tags: ['彩蛋', '华语'],
    note: '52 句时间戳歌词气泡同步滚动。',
    egg: '时间戳歌词气泡'
  },
  {
    id: 'doudizhu',
    title: '欢乐斗地主',
    artist: '内置曲目',
    tags: ['华语']
  },
  {
    id: 'max-verstappen',
    title: '33 Max Verstappen',
    artist: '内置曲目',
    tags: ['彩蛋', '经典'],
    note: '从「嘟嘟嘟嘟」起播并连拱四下。',
    egg: '嘟嘟嘟嘟 + 拱四下'
  },
  {
    id: 'you-got-to-move',
    title: 'You got to move',
    artist: '内置曲目',
    tags: ['经典']
  },
  {
    id: 'freebird',
    title: 'Freebird (Solo)',
    artist: 'Lynyrd Skynyrd',
    tags: ['彩蛋', '经典'],
    note: '播放时自动背上电吉他。',
    egg: '自动背吉他'
  },
  {
    id: 'umibozu',
    title: '海百合海底谭',
    artist: '内置曲目',
    tags: ['日系']
  },
  {
    id: 'god-of-gamblers',
    title: '赌神',
    artist: '内置曲目',
    tags: ['彩蛋', '华语'],
    note: '播放时自动戴上墨镜。',
    egg: '自动戴墨镜'
  },
  {
    id: 'animal',
    title: 'Animal (deadmau5 Remix)',
    artist: 'deadmau5',
    tags: ['电子']
  },
  {
    id: 'ymca',
    title: 'YMCA',
    artist: 'Village People',
    tags: ['经典']
  },
  {
    id: 'haruhikage',
    title: '春日影',
    artist: 'MyGO!!!!!',
    tags: ['彩蛋', '日系'],
    note: '起播弹出「なんで「春日影」やったの！？」。',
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
    formats: ['安装版 .exe（推荐）', '便携版 .exe'],
    note: '开机自启请用安装版。'
  },
  {
    id: 'macos',
    name: 'macOS',
    badge: 'arm64 / x64',
    icon: 'devices',
    formats: ['arm64 .dmg / .zip', 'x64 .dmg / .zip'],
    note: 'M 系列选 arm64，Intel 选 x64。'
  },
  {
    id: 'linux',
    name: 'Linux',
    badge: 'x64',
    icon: 'devices',
    formats: ['AppImage', '.deb'],
    note: '暂不支持自动注册开机自启。'
  }
];
