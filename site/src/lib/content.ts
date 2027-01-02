export const APP_VERSION = 'v3.6.5';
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
  asciiMask?: string;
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
  | 'music'
  | 'cursor'
  | 'check'
  | 'wave'
  | 'shuffle'
  | 'duel';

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
      '┌─ • • • ──────────────────┐',
      '│       ╭─╮─────╭─╮        │',
      '│       ╰╮ •   • ╭╯   ~    │',
      '│        │ (ooo) │         │',
      '│        ╰─u───u─╯         │',
      '└───────┬────────┬─────────┘',
      '       ╰──────────╯         '
    ].join('\n'),
    asciiMask: [
      'mmmammgmsmmmmmmmmmmmmmmmmmmm',
      'm       ppp     ppp        m',
      'm       pp       pp   m    m',
      'm          ppppp           m',
      'm                          m',
      'mmmmmmmmmmmmmmmmmmmmmmmmmmmm',
      '       mmmmmmmmmmmm         '
    ].join('\n'),
    meta: '呼吸眨眼 · 散步 · 侧边探头 · 镜像'
  },
  {
    icon: 'bolt',
    tone: 'gold',
    title: '21 动作 + 4 宏',
    ascii: [
      '  \\ | /    ╭─╮   ╭╮───╭╮  ',
      ' ─(• •)─ ((• •)) ╰ • • ╯  ',
      '  /(oo)\\  ╰(oo)╯  ╰(oo)╯  ',
      '                   ····   ',
      '   SUN     SPIN     HOP   ',
      '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄',
      '  [ ring ]  +  [ combo ]  '
    ].join('\n'),
    asciiMask: [
      '  ggggg    sss   pp   pp  ',
      ' g     g ss   ss          ',
      '  gppppg   pppp    pppp   ',
      '                   mmmm   ',
      '   ggg     ssss     aaa   ',
      'mmmmmmmmmmmmmmmmmmmmmmmmmm',
      '  mmmmmmmm  a  mmmmmmmmm  '
    ].join('\n'),
    meta: '动图 / 程序动作 · 环形菜单 · 自定义组合'
  },
  {
    icon: 'flame',
    tone: 'terracotta',
    title: '17 种长按',
    ascii: [
      '                       \\ | /',
      '   ╭───────╮           ─ ┼ ─',
      '@~(  ╰╯  • ╲  · · · >  / | \\',
      '  │     (oo)                ',
      '  ╰─u────u─╯                ',
      '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄',
      '  HOLD  ──>  AIM  ──>  FIRE '
    ].join('\n'),
    asciiMask: [
      '                       aaaaa',
      '                       aaaaa',
      'pp   pp       g g g a  aaaaa',
      '        pppp                ',
      '                            ',
      'mmmmmmmmmmmmmmmmmmmmmmmmmmmm',
      '  mmmm  mmm  ggg  mmm  aaaa '
    ].join('\n'),
    meta: '蓄力瞄准释放 · 参数可调'
  },
  {
    icon: 'duel',
    tone: 'sage',
    title: '猪圈切磋',
    ascii: [
      '  ╭───╮        ⚔        ╭───╮ ',
      ' ╭╯ • •╰╮   ╲     ╱   ╭╯ • •╰╮',
      ' │ (oo) │    ╲   ╱    │ (oo) │',
      ' ╰u───u╯     ╲ ╳ ╱     ╰u───u╯',
      '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄',
      '   HOLD  →  AIM  →  DUEL      '
    ].join('\n'),
    asciiMask: [
      '  ppppp        a        ppppp ',
      ' ppppppp   a     a   ppppppp  ',
      ' pppppppp   a   a   ppppppppp ',
      ' ppppppp    a a a    ppppppp  ',
      'mmmmmmmmmmmmmmmmmmmmmmmmmmmmmm',
      '   aaaa  a  aaa  a  aaaa      '
    ].join('\n'),
    meta: '18 招 · 3 Boss × 3 阶 · 10 件信物'
  },
  {
    icon: 'sparkle',
    tone: 'sage',
    title: '饰品与音乐',
    ascii: [
      '    ╭───╮              ▄    ',
      '  ╭─╮───╭─╮       ▆    █    ',
      '  ╰╮[█─█]╭╯     ▄ █  ▅ █ ▃  ',
      '   │ (oo)│    ▂ █ █  █ █ █  ',
      '   ╰u───u╯    ▀ ▀ ▀  ▀ ▀ ▀  ',
      '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄',
      '  14 items  ·  25 tracks    '
    ].join('\n'),
    asciiMask: [
      '    ggggg              g    ',
      '  ppp   ppp       g    s    ',
      '  pp     pp     s s  s s s  ',
      '     pppp     s s s  s s s  ',
      '              m m m  m m m  ',
      'mmmmmmmmmmmmmmmmmmmmmmmmmmmm',
      '   mmmmmmmmmmmmmmmmmmmmm    '
    ].join('\n'),
    meta: '14 款饰品 · 25 首跟着拍子摇'
  },
  {
    icon: 'heart',
    tone: 'rose',
    title: '养成与气泡',
    ascii: [
      '  ╭───────────────────╮     ',
      '  │ Lv.5  ███████░░░░ │     ',
      '  ╰───╮───────────────╯     ',
      '      ╰─  ╭─╮─────╭─╮       ',
      '          ╰╮ •   • ╭╯       ',
      '           │ (ooo) │        ',
      '           ╰─u───u─╯        '
    ].join('\n'),
    asciiMask: [
      '  mmmmmmmmmmmmmmmmmmmmm     ',
      '  m aaaa  sssssssmmmm m     ',
      '  mmmmmmmmmmmmmmmmmmmmm     ',
      '      mm  ppp     ppp       ',
      '          pp       pp       ',
      '             ppppp          ',
      '                            '
    ].join('\n'),
    meta: '9 档称号 · 18 种表情 · 拖字图投喂'
  },
  {
    icon: 'devices',
    tone: 'terracotta',
    title: '轻量跨平台',
    ascii: [
      '   ┌──────┬──────┬──────┐   ',
      '   │ Win  │ Mac  │ Lin  │   ',
      '   ├──────┴──────┴──────┤   ',
      '   │     ╭───────╮      │   ',
      '   │  @~(  ╰╯  • ╲      │   ',
      '   │    │     (oo)      │   ',
      '   └────┴─u────u─┴──────┘   '
    ].join('\n'),
    asciiMask: [
      '   mmmmmmmmmmmmmmmmmmmmmm   ',
      '   m aaa  m ggg  m sss  m   ',
      '   mmmmmmmmmmmmmmmmmmmmmm   ',
      '   m                    m   ',
      '   m  pp   pp           m   ',
      '   m          pppp      m   ',
      '   mmmmmm m    m mmmmmmmm   '
    ].join('\n'),
    meta: 'Win / macOS / Linux · 猪猪锁屏'
  }
];

export interface LongPressMode {
  id: string;
  name: string;
  tagline: string;
  ascii: string;
  asciiMask?: string;
  asciiTag?: string;
  meta: string[];
  isNew?: boolean;
}

export const LONG_PRESS_MODES: LongPressMode[] = [
  {
    id: 'burst',
    name: '蓄力爆猪',
    tagline: '炸出 32–44 只小猪 + 零食',
    asciiTag: '01 / BURST',
    ascii: [
      '  ╭╮───╭╮        \\   |   /        ╭╮───╭╮   ',
      '  ╰ • • ╯    *    \\  |  /    +    ╰ • • ╯   ',
      '   ╰(oo)╯    ╲     ╲ | ╱     ╱     ╰(oo)╯   ',
      '              ╲  ╭─╮───╭─╮  ╱               ',
      '  ><o><  ───────╰╮ >   < ╭╯───────  (o)     ',
      '             *   │  (oo) │   +              ',
      '  <3     ─────── ╰─u───u─╯ ───────  [=]     ',
      '              ╱     ╱|╲     ╲               ',
      '  ╭╮───╭╮    ╱    ╱  |  ╲    ╲    ╭╮───╭╮   ',
      '  ╰ • • ╯    +   /   |   \\   *    ╰ • • ╯   ',
      '   ╰(oo)╯       /    |    \\        ╰(oo)╯   '
    ].join('\n'),
    asciiMask: [
      '  pp   pp        g   a   g        pp   pp   ',
      '             a    g  a  g    g              ',
      '    pppp     a     g a g     a      pppp    ',
      '              a  ppp   ppp  a               ',
      '  ggggg  aaaaaaa pp     pp aaaaaaa  ggg     ',
      '             g      pppp     a              ',
      '  pp     aaaaaaa           aaaaaaa  sss     ',
      '              a     gag     a               ',
      '  pp   pp    a    g  a  g    a    pp   pp   ',
      '             g   g   a   g   a              ',
      '    pppp        g    a    g         pppp    '
    ].join('\n'),
    meta: ['四散 / 喷泉 / 定向', '混入食物比例可调']
  },
  {
    id: 'sonic',
    name: '旋转冲撞',
    tagline: '加速自旋，四边反弹后归位',
    asciiTag: '02 / SONIC',
    ascii: [
      '┌──────────────────────────────────────────┐',
      '│             *                            │',
      '│           ╱   ╲                          │',
      '│         ╱       ╲            ╭───╮       │',
      '│       ╱           ╲      ((( > o < )))   │',
      '│     ╱               ╲        ╰───╯       │',
      '│    *                 ╲        ╱          │',
      '│     ╲    ╭╮───╭╮      ╲     ╱            │',
      '│       ╲  ╰ • • ╯       ╲  ╱              │',
      '│         ╲ ╰(oo)╯        *                │',
      '└──────────────────────────────────────────┘'
    ].join('\n'),
    asciiMask: [
      'mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm',
      'm             a                            m',
      'm           g   g                          m',
      'm         g       g                        m',
      'm       g           g      ccc       ccc   m',
      'm     g               g                    m',
      'm    a                 g        g          m',
      'm     g    pp   pp      g     g            m',
      'm       g                g  g              m',
      'm         g  pppp         a                m',
      'mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm'
    ].join('\n'),
    meta: ['重力 / 反弹次数可调']
  },
  {
    id: 'laser',
    name: '镭射眼',
    tagline: '双眼蓄光，双束汇聚灼烧',
    asciiTag: '03 / LASER',
    ascii: [
      '       ╭─╮─────────────╭─╮         ',
      '       ╰╮  (█)     (█)  ╭╯         ',
      '        │    ╲     ╱    │          ',
      '        │     ╲(oo)╱    │          ',
      '        ╰─u────╲─╱────u─╯          ',
      '                ╳                  ',
      '           *   ╱ ╲   +             ',
      '        ┄┄┄ ═══███═══ ┄┄┄          ',
      '              ╱ │ ╲                ',
      '            *   │   +              '
    ].join('\n'),
    asciiMask: [
      '       ppp             ppp         ',
      '       pp  aaa     aaa  pp         ',
      '             a     a               ',
      '              appppa               ',
      '               a a                 ',
      '                a                  ',
      '           g   g g   g             ',
      '        mmm gggaaaggg mmm          ',
      '              g a g                ',
      '            g   a   g              '
    ].join('\n'),
    meta: ['精准瞄准 · 冲击环']
  },
  {
    id: 'ram',
    name: '碎屏冲撞',
    tagline: '轻 / 中 / 满三档裂纹与震屏',
    asciiTag: '04 / RAM',
    ascii: [
      '                           ┌────────────────┐',
      '    ╭───────╮              │   ╲    │    ╱  │',
      ' @~(  ╰╯  > ╲  ═════════>  │ ───╲───┼───╱── │',
      '   │     (oo)  ─────────>  │ ───────█────── │',
      '   ╰─/────\\─╯  ┄┄┄┄┄┄┄┄┄>  │ ───╱───┼───╲── │',
      '  · ·  DASH                │   ╱    │    ╲  │',
      '                           │  ╱  CRACK!  ╲  │',
      '                           └────────────────┘'
    ].join('\n'),
    asciiMask: [
      '                           mmmmmmmmmmmmmmmmmm',
      '                           m   g    a    g  m',
      ' pp   pp       aaaaaaaaaa  m ggggaaaaggggga m',
      '         pppp  gggggggggg  m aaaaaaaagaaaaa m',
      '               mmmmmmmmmm  m ggggaaaaggggga m',
      '  m m  mmmm                m   g    a    g  m',
      '                           m  g  aaaaaa  g  m',
      '                           mmmmmmmmmmmmmmmmmm'
    ].join('\n'),
    meta: ['2 / 3 / 4 圈冲击环']
  },
  {
    id: 'blessing',
    name: '贴㊗️',
    tagline: '抛物线扔出大号 ㊗️ 贴住',
    asciiTag: '05 / BLESSING',
    ascii: [
      '          · ┄┄┄┄┄┄┄┄┄┄┄ ·                   ',
      '       ·                   ·                ',
      '     ·                       ╲     ╱╲       ',
      '                              v   ╱  ╲   *  ',
      '   ╭───────╮                     ╱ ▓▓ ╲     ',
      '@~(  ╰╯  • ╲                    ╱ ▓┼┼▓ ╲    ',
      '  │     (oo)                    ╲ ▓┼┼▓ ╱    ',
      '  ╰─u────u─╯                     ╲ ▓▓ ╱  +  ',
      '                                  ╲  ╱      ',
      '   TOSS                            ╲╱       ',
      '                                   ││       '
    ].join('\n'),
    asciiMask: [
      '          m mmmmmmmmmmm m                   ',
      '       m                   m                ',
      '     m                       m     aa       ',
      '                              a   a  a   g  ',
      '                                 a gg a     ',
      'pp   pp                         a gaaag a   ',
      '        pppp                    a gaaag a   ',
      '                                 a gg a  g  ',
      '                                  a  a      ',
      '   mmmm                            aa       ',
      '                                   gg       '
    ].join('\n'),
    meta: ['停留时长可调']
  },
  {
    id: 'herd',
    name: '猪群洪水',
    tagline: '4 列错位纵队，蹄下扬尘',
    asciiTag: '06 / HERD',
    ascii: [
      ' ░ ·  ╭────╮       ╭────╮       ╭────╮      ',
      ' · @~( • (oo)   @~( • (oo)   @~( • (oo)     ',
      '      ╰/──\\╯       ╰/──\\╯       ╰/──\\╯      ',
      '      ░ ·  ╭────╮       ╭────╮       ╭────╮ ',
      '      · @~( • (oo)   @~( • (oo)   @~( • (oo)',
      '           ╰/──\\╯       ╰/──\\╯       ╰/──\\╯ ',
      ' ░ ·  ╭────╮       ╭────╮       ╭────╮      ',
      ' · @~( • (oo)   @~( • (oo)   @~( • (oo)     ',
      '      ╰/──\\╯       ╰/──\\╯       ╰/──\\╯      '
    ].join('\n'),
    asciiMask: [
      ' m m                                        ',
      ' m pp    pppp   pp    pppp   pp    pppp     ',
      '                                            ',
      '      m m                                   ',
      '      m pp    pppp   pp    pppp   pp    pppp',
      '                                            ',
      ' m m                                        ',
      ' m pp    pppp   pp    pppp   pp    pppp     ',
      '                                            '
    ].join('\n'),
    meta: ['16–60 只可调']
  },
  {
    id: 'walk',
    name: '走过去',
    tagline: '指哪走哪，并记住新位置',
    asciiTag: '07 / WALK',
    ascii: [
      '                                  ╭──────╮  ',
      '                                  │ GOAL │  ',
      '   ╭───────╮                      ╰──┬───╯  ',
      '@~(  ╰╯  • ╲                         │      ',
      '  │     (oo)                         │      ',
      '  ╰─/────\\─╯   ·  ·  ·  ·  ·  ·  >   ┼      ',
      '  ~        ~                       ╰───╯    ',
      '    STROLL                         TARGET   '
    ].join('\n'),
    asciiMask: [
      '                                  ssssssss  ',
      '                                  s ssss s  ',
      '                                  ssssssss  ',
      'pp   pp                              s      ',
      '        pppp                         s      ',
      '               m  m  m  m  m  m  s   a      ',
      '  m        m                       mmmmm    ',
      '    mmmmmm                         ssssss   '
    ].join('\n'),
    meta: ['散步步态 · 位置持久化']
  },
  {
    id: 'fire',
    name: '红蜡烛',
    tagline: '举🕯️喷出🔥，减速聚堆淡出',
    asciiTag: '08 / RED CANDLE',
    ascii: [
      '                  )                 ░       ',
      '                 ( )            ░  ▒ ░      ',
      '   ╭───────╮     ╭─╮      ·  ░ ▒ ▓ ▓ ▒ ░    ',
      '@~(  ╰╯  • ╲     │ │  ──> ░ ▒ ▓ █ █ ▓ ▒ ░   ',
      '  │     (oo)     │ │  ──>  ░ ▒ ▓ ▓ ▒ ░ ·    ',
      '  ╰─u────u─╯     │ │         ░  ▒  ░   ·    ',
      '                 ╰─╯                        ',
      '                 CANDLE        FLAME        '
    ].join('\n'),
    asciiMask: [
      '                  g                 g       ',
      '                 gag            g  a g      ',
      '                 mmm      g  g a a a a g    ',
      'pp   pp          m m  ggg g a a a a a a g   ',
      '        pppp     m m  ggg  g a a a a g g    ',
      '                 m m         g  a  g   m    ',
      '                 mmm                        ',
      '                 mmmmmm        aaaaa        '
    ].join('\n'),
    meta: ['emoji 蜡烛火焰 · 无音效'],
    isNew: true
  },
  {
    id: 'firebreath',
    name: '喷火',
    tagline: '🕯️ 喷出体积龙息火焰，红/蓝双形态',
    asciiTag: '08b / FIREBREATH',
    ascii: [
      '                  )                 ░       ',
      '                 ( )            ░ ░▓▓▓▓▓░   ',
      '   ╭───────╮     ╭─╮        ░▓██████████▓░  ',
      '@~(  ╰╯  • ╲     │ │  ──>  ▓██████████████▓ ',
      '  │     (oo)     │ │  ──>   ░▓██████████▓░  ',
      '  ╰─u────u─╯     │ │         ░ ░▓▓▓▓▓░ ·    ',
      '                 ╰─╯                        ',
      '                 DRAGON     BREATH          '
    ].join('\n'),
    asciiMask: [
      '                  g                 g       ',
      '                 gag            g g aaaag   ',
      '                 mmm       g  g a a a a a g ',
      'pp   pp          m m  ggg g a a a a a a a a ',
      '        pppp     m m  ggg g a a a a a a a g ',
      '                 m m         g g a a a g m  ',
      '                 mmm                        ',
      '                 aaaaaa     gggggg          '
    ].join('\n'),
    meta: ['体积龙息火焰 · 合成音效'],
    isNew: true
  },
  {
    id: 'squeal',
    name: '猪叫',
    tagline: 'QoP 同款声波扇面轰到屏边',
    asciiTag: '09 / SQUEAL',
    ascii: [
      '                                    ╲       ',
      '                               ╲   · ╲      ',
      '                          ╲  ·  ╲     │     ',
      '   ╭───────╮         ╲     ╲     │  · │     ',
      '@~(  ╰╯  > ╲  ──>  ·  │  ·  │    │    │     ',
      '  │     (O)   ──>  ·  │  ·  │    │    │     ',
      '  ╰─u────u─╯         ╱     ╱     │  · │     ',
      '                          ╱  ·  ╱     │     ',
      '                               ╱   · ╱      ',
      '                                    ╱       '
    ].join('\n'),
    asciiMask: [
      '                                    m       ',
      '                               g   m m      ',
      '                          a  m  g     m     ',
      '                     a     a     g  m m     ',
      'pp   pp       aaa  m  a  m  a    g    m     ',
      '        ppp   aaa  m  a  m  a    g    m     ',
      '                     a     a     g  m m     ',
      '                          a  m  g     m     ',
      '                               g   m m      ',
      '                                    m       '
    ].join('\n'),
    meta: ['先快后慢 · 新合成猪叫音效']
  },
  {
    id: 'railgun',
    name: '超电磁炮',
    tagline: '抛硬币蓄电，橙金电磁炮伴蓝白电弧轰向指针',
    asciiTag: '10 / RAILGUN',
    ascii: [
      '          (o)      ╱  \\     ╱    \\     *    ',
      '           ^      /    \\   /      \\   ╱     ',
      '   ╭───────╮     ╱  ╲   ╲ ╱   ╲    ╲ ╱      ',
      '@~(  ╰╯  > ╲  ═══█████████████████████╳──   ',
      '  │     (oo)  ═══█████████████████████╳──   ',
      '  ╰─u────u─╯     ╲  ╱   ╱ ╲   ╱    ╱ ╲      ',
      '                  \\    /   \\      /   ╲     ',
      '          COIN     ╲  /     ╲    /     +    ',
      '          FLIP        RAILGUN       IMPACT  '
    ].join('\n'),
    asciiMask: [
      '          ggg      c  c     c    c     a    ',
      '           g      c    c   c      c   g     ',
      '                 c  c   c c   c    c g      ',
      'pp   pp       gggaaaaaaaaaaaaaaaaaaaaagaa   ',
      '        pppp  gggaaaaaaaaaaaaaaaaaaaaagaa   ',
      '                 c  c   c c   c    c g      ',
      '                  c    c   c      c   g     ',
      '          gggg     c  c     c    c     a    ',
      '          mmmm        aaaaaaa       gggggg  '
    ].join('\n'),
    meta: ['抛硬币 + 电磁炮 · 合成音效'],
    isNew: true
  },
  {
    id: 'firework',
    name: '放烟花',
    tagline: '抛物线升空绽放，菊花垂柳双环齐鸣',
    asciiTag: '11 / FIREWORK',
    ascii: [
      '                            \\    |    /     ',
      '                         *   ╲   │   ╱   +  ',
      '                       ┄┄┄ ───╲  ╳  ╱─── ┄┄┄',
      '              ·               ╱  │  ╲       ',
      '           ·       \\ | /     ╱ * │ + ╲      ',
      '         ·         ─ ╳ ─    /    |    \\     ',
      '   ╭───────╮       / | \\      ·  ·  ·       ',
      '@~(  ╰╯  • ╲     ·   ·                      ',
      '  │     (oo)                                ',
      '  ╰─u────u─╯       SPARK       FIREWORK!    '
    ].join('\n'),
    asciiMask: [
      '                            g    a    g     ',
      '                         c   a   g   a   p  ',
      '                       ggg aaaagggaaaa   ggg',
      '              g               a  g  a       ',
      '           g       c p c     g c a p g      ',
      '         g         p g p    g    a    g     ',
      '                   c p c      g  m  g       ',
      'pp   pp          m   m                      ',
      '        pppp                                ',
      '                   ggggg       aaaaaaaaa    '
    ].join('\n'),
    meta: ['多形态礼花 · 合成烟花音效'],
    isNew: true
  },
  {
    id: 'sandevistan',
    name: '斯安维斯坦',
    tagline: '2077 时停闪现，边缘行者彩虹残影拖尾',
    asciiTag: '12 / SANDEVISTAN',
    ascii: [
      '         ╭───╮    ╭───╮      ╭───────╮      ',
      '   ┄┄   ╭╯ • ╲   ╭╯ • ╲   @~(  ╰╯  > ╲  >>> ',
      '       (  (oo)  (  (oo)     │     (oo)  >>> ',
      '        ╰─/──\\   ╰─/──\\     ╰─/────\\─╯      ',
      '                                            ',
      '  ┄┄ ═════════════════════════════════════> ',
      '         │        │            │            ',
      '       NEON ──> CYAN ──>  HYPER-BLITZ!      '
    ].join('\n'),
    asciiMask: [
      '         sssss    ccccc                     ',
      '   mm   ssssss   cccccc   pp   pp       aaa ',
      '       sssssss  ccccccc           pppp  ggg ',
      '        ssssss   cccccc                     ',
      '                                            ',
      '  mm sssssssccccccccppppppppaaaaaaaaaaaaaaa ',
      '         s        c            p            ',
      '       ssss mmm cccc mmm  aaaaaaaaaaaa      '
    ].join('\n'),
    meta: ['彩虹残影 + 故障扫描线 · 时停音效'],
    isNew: true
  },
  {
    id: 'purple',
    name: '虚式茈',
    tagline: '长按气泡完整吟唱后苍赫融合，打出虚式「茈」',
    asciiTag: '13 / HOLLOW PURPLE',
    ascii: [
      '   ╭────────────╮     (o) ──╲               ',
      '   │ CHANT 100% │            ╲  ╭────╮  *   ',
      '   ╰──╮─────────╯             ╲╱▓▓▓▓▓▓╲──   ',
      '      ╰─ ╭───────╮   ════════ ╳▓██████▓╳ ══>',
      '      @~(  ╰╯  > ╲            ╱╲▓▓▓▓▓▓╱──   ',
      '        │     (oo)           ╱  ╰────╯  +   ',
      '        ╰─u────u─╯    (o) ──╱               ',
      '                     BLUE+RED   HOLLOW      ',
      '                      FUSE!     PURPLE      '
    ].join('\n'),
    asciiMask: [
      '   mmmmmmmmmmmmmm     ccc ccc               ',
      '   m pppppppppp m            c  pppppp  c   ',
      '   mmmmmmmmmmmmmm             pppppppppaa   ',
      '      mm             pppppppp pppppppppp aaa',
      '      pp   pp                 pppppppppaa   ',
      '              pppp           a  pppppp  a   ',
      '                      aaa aaa               ',
      '                     ccccaaaa   pppppp      ',
      '                      ggggg     pppppp      '
    ].join('\n'),
    meta: ['四段气泡吟唱 · 未吟唱完无效'],
    isNew: true
  },
  {
    id: 'meepo',
    name: '群殴米波',
    tagline: '真猪与同体型分身轮流平A、轮流抛网围殴',
    asciiTag: '14 / MEEPO',
    ascii: [
      '      ╭────╮              ╭────╮    ',
      '  @~(  • (oo)      ╭────╮  • (oo)   ',
      '       ╰/──\\╯  @~( • (oo)  ╰/──\\╯   ',
      '                    ╰/──\\╯          ',
      '    ╭───────╮    ~~~╲  ╱~~~         ',
      ' @~(  ╰╯  > ╲      ╳╳ NET ╳╳         ',
      '   │     (oo)     ~~~╱  ╲~~~         ',
      '   ╰─/────\\─╯                        ',
      '    SWARM ──> POOF ──> 围殴         '
    ].join('\n'),
    asciiMask: [
      '      pppp                pppp      ',
      '  pp   p pppp      pppp  p pppp     ',
      '       pp              pp          ',
      '                      pppp          ',
      '    pp   pp      ggg g  g ggg       ',
      'pp   pp       g       a a           ',
      '        pppp      ggg g  g ggg      ',
      '                                  ',
      '    mmmm  aaaa  mmmm  aaaa          '
    ].join('\n'),
    meta: ['1–5 个复制体可调', '真猪与分身白眼门牙轮番平 A']
  },
  {
    id: 'net',
    name: '捕获网',
    tagline: '向指针落点抛网展开罩住后收回',
    asciiTag: '15 / CAPTURE NET',
    ascii: [
      '                                  ',
      '   ╭───────╮                 * * *     ',
      '@~(  ╰╯  > ╲  ·  ·  ·  ·  * ╱ ╲ ╱ ╲ * ',
      '  │     (oo)  ·  ·  ·  ·   * ╱  ╳  ╲ * ',
      '  ╰─u────u─╯               * ╲ ╱ ╲ ╱ * ',
      '   TOSS                    * * * * *    ',
      '                               CATCH    '
    ].join('\n'),
    asciiMask: [
      '                                  ',
      '   pppp                            ',
      'pp   pp       m  m  m  m  s s s s       ',
      '        pppp  m  m  m  m   s s s s s    ',
      '                            s s s s s  ',
      '   mmmm                    s s s s s   ',
      '                             sssss      '
    ].join('\n'),
    meta: ['持续时长可调', '抛出展开罩住后收回']
  },
  {
    id: 'random',
    name: '随机',
    tagline: '每次长按随机抽一个长按玩法',
    asciiTag: '16 / RANDOM',
    ascii: [
      '      ╭────────────╮                 ',
      '      │  ?   ?   ? │    ╭───────╮   ',
      '      ╰─────┬──────╯   ╱   ?     ╲  ',
      '            │         ╰─────────╯  ',
      '   ╭───────╮    ⟳     ╭──────────╮  ',
      '@~(  ╰╯  • ╲  ──>  · ·╱  • (oo)   ╲ ',
      '  │     (oo)         ╰─u────u────╯  ',
      '  ╰─u────u─╯                         ',
      '     HOLD   ──>   ROLL   ──>   ?     '
    ].join('\n'),
    asciiMask: [
      '      mmmmmmmmmmmmmm                  ',
      '      m  p  p  p  m    ppppppp       ',
      '      mmmmmmmmmmmmmm  p  p     p    ',
      '            m         pppppppppp    ',
      '   pppppppp    g     ppppppppppp     ',
      'pp   pp         a   pp   pppppp p    ',
      '        pppp         pppppppppp     ',
      '                                  ',
      '     mmmm   gggg   aaaa   gggg       '
    ].join('\n'),
    meta: ['从全部长按玩法里抽取', '随机池可在设置中配置']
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

/** 游戏内共 14 款，站点示意猪只画了上面 5 层，其余列名字。 */
export const MORE_ACCESSORIES: readonly string[] = [
  '24 号',
  '扑克牌',
  '麦克风',
  '红牛帽',
  '财神帽',
  '福字贴',
  '存钱缝',
  '厨师帽',
  '黑色高礼帽'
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
    tags: ['彩蛋', '华语'],
    note: '播放期间小猪脚下浮现一朵软蓬蓬的云朵——常驻自己漂浮摇曳（与猪节奏错开），猪做动作时会明显挤压回弹；同时换上开心微笑表情。',
    egg: '脚踩云朵'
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
    tags: ['彩蛋', '经典'],
    note: '播放期间自动架起立式复古麦克风（独立轻摇，不跟随猪身摇摆）并跟着鼓点交替踩踏。',
    egg: '持麦 + 双蹄踩踏'
  },
  {
    id: 'see-you-again',
    title: 'See You Again',
    artist: 'Wiz Khalifa、Charlie Puth',
    duration: '3:45',
    bpm: 80,
    tags: ['彩蛋', '经典'],
    note: '播放期间自动在身侧印上黄紫 24 号数字。',
    egg: '自动印 24 号'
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
    note: '带 52 句繁体时间戳歌词，播到哪句冒哪句气泡。',
    egg: '繁體时间戳歌词气泡'
  },
  {
    id: 'doudizhu',
    title: '欢乐斗地主',
    artist: '腾讯游戏',
    duration: '0:32',
    bpm: 130,
    tags: ['彩蛋', '华语'],
    note: '播放期间自动手持扇形扑克牌，只露红色牌背，牌组与单张牌错峰独立扇动；按节奏依次弹出 6 句斗地主台词气泡（叫地主 / 抢地主 / 加倍 / 超级加倍 / 给阿姨倒一杯卡布奇诺 / 十七张牌你能秒我？）。',
    egg: '自动持扑克牌 + 台词气泡'
  },
  {
    id: 'max-verstappen',
    title: '33 Max Verstappen',
    artist: 'Carte Blanq, Nils Van Zandt, Maxx Power',
    duration: '2:35',
    bpm: 128,
    tags: ['彩蛋', '经典'],
    note: '从「嘟嘟嘟嘟」起播以约 230 ms 间隔紧凑连拱四下，前两秒去掉全部配饰和表情，之后才戴上红牛赛车帽。',
    egg: '四连拱 + 红牛帽'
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
    tags: ['日系', '彩蛋'],
    note: '唱到「僕の歌を笑わないで」时弹出同句日语气泡。',
    egg: '日语气泡'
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
    tags: ['电子', '彩蛋'],
    note: '两段 drop 各喊一次「put your hands up!」，并在 drop 段落里蹦迪。',
    egg: 'drop 气泡 + 蹦迪'
  },
  {
    id: 'ymca',
    title: 'YMCA',
    artist: 'Village People',
    duration: '4:42',
    bpm: 128,
    tags: ['彩蛋', '经典'],
    note: '播放期间跟着节拍交替抬蹄与双蹄齐跺。',
    egg: '双蹄跺脚舞'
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
  },
  {
    id: 'i-really-want-to-stay-at-your-house',
    title: 'I Really Want to Stay at Your House',
    artist: 'Rosa Walton & Hallie Coggins',
    duration: '4:04',
    bpm: 125,
    tags: ['电子', '经典', '彩蛋'],
    note: '《赛博朋克：边缘行者》最经典主题曲，播放时自动换上大哭表情，尾段弹出「我们去月球吧」气泡，搭配长按「斯安维斯坦」风味更佳。',
    egg: '大哭表情 + 气泡'
  },
  {
    id: 'gongxi-facai',
    title: '恭喜发财',
    artist: '刘德华',
    duration: '3:20',
    bpm: 132,
    tags: ['彩蛋', '华语'],
    note: '播放期间自动戴上财神帽与福字贴，同时下起红包与金元宝雨。',
    egg: '财神帽 + 福字贴'
  },
  {
    id: 'queen-road-east',
    title: '皇后大道东',
    artist: '罗大佑、蒋志光',
    duration: '4:08',
    bpm: 118,
    tags: ['彩蛋', '华语'],
    note: '带 52 句繁体时间戳歌词，播到哪句冒哪句气泡。',
    egg: '繁體时间戳歌词气泡'
  },
  {
    id: 'fantaisie-impromptu',
    title: '幻想即兴曲 Op.66（英雄）',
    artist: '肖邦 · Rousseau',
    duration: '5:33',
    bpm: 149,
    tags: ['古典·纯音乐']
  },
  {
    id: 'minute-waltz',
    title: '小狗圆舞曲 Op.64 No.1',
    artist: '肖邦 · Rousseau',
    duration: '1:49',
    bpm: 140,
    tags: ['古典·纯音乐']
  }
];

export interface DownloadFormat {
  label: string;
  /** GitHub Release 资产文件名后缀。 */
  suffix: string;
  primary?: boolean;
}

export interface Platform {
  id: 'windows' | 'macos' | 'linux';
  name: string;
  badge: string;
  icon: IconName;
  formats: DownloadFormat[];
  note: string;
}

export const PLATFORMS: Platform[] = [
  {
    id: 'windows',
    name: 'Windows',
    badge: 'x64',
    icon: 'windows',
    formats: [
      { label: '安装版 .exe', suffix: '-setup.exe', primary: true },
      { label: '便携版 .exe', suffix: '-portable.exe' }
    ],
    note: '开机自启与键盘跟随建议使用安装版。'
  },
  {
    id: 'macos',
    name: 'macOS',
    badge: 'arm64 / x64',
    icon: 'apple',
    formats: [
      { label: 'Apple Silicon .dmg', suffix: '-mac-arm64.dmg', primary: true },
      { label: 'Apple Silicon .zip', suffix: '-mac-arm64.zip' },
      { label: 'Intel .dmg', suffix: '-mac-x64.dmg' },
      { label: 'Intel .zip', suffix: '-mac-x64.zip' }
    ],
    note: 'M 系列芯片选 arm64，Intel 选 x64。'
  },
  {
    id: 'linux',
    name: 'Linux',
    badge: 'x64',
    icon: 'linux',
    formats: [
      { label: 'AppImage', suffix: '-linux-x86_64.AppImage', primary: true },
      { label: '.deb', suffix: '-linux-amd64.deb' },
      { label: '.rpm', suffix: '-linux-x86_64.rpm' }
    ],
    note: '暂不支持自动注册开机自启。'
  }
];
