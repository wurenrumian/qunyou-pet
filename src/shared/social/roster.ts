import type { DuelCharacterId, DuelFighterTraits } from '../duel/types';

export interface DialogueOption {
  label: string;
  reply: string;
  affinityDelta: number;
}

export interface SocialCharacterDef {
  id: DuelCharacterId;
  name: string;
  title: string;
  tagline: string;
  accent: string;
  /** 前院默认站位（1340×760 坐标系）。 */
  courtyardPos: { x: number; y: number };
  /** 战斗引擎角色特性配置。 */
  traits: DuelFighterTraits;
  /** 角色特性短标签（前院对话框展示）。 */
  traitBadges: readonly string[];
  /** 前院摸鱼随机头顶气泡。 */
  idleLines: readonly string[];
  /** 前院闲聊脚本。 */
  chat: {
    greeting: string;
    options: readonly [DialogueOption, DialogueOption];
  };
  /** 战前对白脚本。 */
  preBattle: {
    opening: string;
    options: readonly [DialogueOption, DialogueOption];
  };
  /** 战中实时嘴炮气泡（不打断操作）。 */
  battleBubbles: {
    autoGuard?: readonly string[];
    immune?: readonly string[];
    signature?: readonly string[];
    lowHp: readonly string[];
  };
  /** 战后对白。 */
  postBattle: {
    playerWin: string;
    playerLose: string;
  };
}

export const SOCIAL_ROSTER: readonly SocialCharacterDef[] = [
  {
    id: 'gojo',
    name: '五条猪',
    title: '特级术师',
    tagline: '戴着黑色眼罩的自信术师，只靠体术与赫·苍·茈碾压全场。',
    accent: '#59a6ff',
    courtyardPos: { x: 340, y: 290 },
    traits: {
      characterId: 'gojo',
      autoGuardCooldownFrames: 420, // 每 7 秒自动触发 1 次无下限防御常规打击（投技可破，留足反击窗口）
      uninterruptibleMoves: ['lp:purple'], // 虚式「茈」不可被打断
    },
    traitBadges: ['无下限自动防御', '虚式「茈」不可打断', '专属「赫」「苍」'],
    idleLines: [
      '没事，因为我是最强的。',
      '这副眼罩底下？你猜。',
      '后院的泥地有点配不上我的无下限。',
    ],
    chat: {
      greeting: '哦？来找我搭话，是想请教一下怎么成为特级小猪吗？',
      options: [
        { label: '眼罩戴着不黑吗？', reply: '哈，有六眼在，闭着眼睛也能看清你下一帧要出什么招。', affinityDelta: 6 },
        { label: '吹牛，待会后院见真章！', reply: '不错的气势，我就喜欢不知天高地厚的对手。', affinityDelta: 8 },
      ],
    },
    preBattle: {
      opening: '去后院活动一下筋骨？放心，我会把无下限稍微收着点的。',
      options: [
        { label: '放马过来！', reply: '那我就不客气了——领域之外，也够你喝一壶的。', affinityDelta: 4 },
        { label: '别一上来就放虚式茈啊', reply: '哈哈，看你能不能逼我认真起来咯！', affinityDelta: 4 },
      ],
    },
    battleBubbles: {
      autoGuard: ['太慢了，碰不到我哦。', '无下限术式，自动弹开！'],
      signature: ['术式反转——赫！', '术式顺转——苍！', '虚式……茈！'],
      lowHp: ['哦？居然能打穿我的无下限，有点意思！', '看来得稍微认真一点了。'],
    },
    postBattle: {
      playerWin: '漂亮！能正面接住我的赫与苍还打赢我，你这家伙真有两下子！',
      playerLose: '嘛，毕竟我是最强的。回去练练破防投技，再来找我吧！',
    },
  },
  {
    id: 'chef',
    name: '厨神猪',
    title: '烈焰大厨',
    tagline: '后院掌勺大师，天生耐热不怕火，擅长用喷火与红蜡烛猛火收汁。',
    accent: '#ff7a3d',
    courtyardPos: { x: 670, y: 240 },
    traits: {
      characterId: 'chef',
      immuneFire: true,
    },
    traitBadges: ['免疫火系伤害', '自带喷火 & 红蜡烛', '猛火对战 AI'],
    idleLines: [
      '火候差三分，香味差十分！',
      '今天后院的风，适合大火爆炒。',
      '别拿小火苗来糊弄我！',
    ],
    chat: {
      greeting: '正好锅热着！来一口刚出炉的炭烤玉米，还是先来后院过两招？',
      options: [
        { label: '你这厨师帽不怕烧着吗？', reply: '特制防火布料！连我自己的龙息喷火都烧不坏！', affinityDelta: 6 },
        { label: '手艺不错，打完请我吃宵夜', reply: '好说！只要你能扛住我的红蜡烛猛火！', affinityDelta: 8 },
      ],
    },
    preBattle: {
      opening: '来吧！让我看看你经不经得起猛火爆炒！',
      options: [
        { label: '我可不是食材！', reply: '哈哈，进了后院灶台，谁是主菜可由不得你！', affinityDelta: 4 },
        { label: '先说好不准烤糊了', reply: '放心，我会把火候控制得恰到好处！', affinityDelta: 4 },
      ],
    },
    battleBubbles: {
      immune: ['就这点小火？帮我热锅呢！', '火免！这点温度刚好暖暖背！'],
      signature: ['猛火收汁！', '尝尝这根红蜡烛的火候！'],
      lowHp: ['哎哟，锅铲差点飞了！加火加火！', '好家伙，反倒把大厨给炒了！'],
    },
    postBattle: {
      playerWin: '服了服了！今天这盘硬菜我认输，宵夜我请客！',
      playerLose: '哈哈，火候还差一点！记住别拿火系招式打大厨哦！',
    },
  },
  {
    id: 'catpig',
    name: '猪咪',
    title: '魔法猫猪',
    tagline: '戴着尖顶魔法帽、长着猫胡须的灵巧法师，身法飘逸且不吃场地花活。',
    accent: '#b47cff',
    courtyardPos: { x: 1000, y: 290 },
    traits: {
      characterId: 'catpig',
      immuneZoneMoves: true,
      immuneHerd: true,
      evadeLongCooldownFrames: 90, // 连闪 CD 缩短至 1.5s
      chargeSpeedMultiplier: 1.6, // 更快的技能蓄力
    },
    traitBadges: ['连闪 CD 1.5s', '免疫技能区 & 猪群', '快速蓄力 · 远程还击'],
    idleLines: [
      '喵哼~ 地面上的小圈圈根本困不住我。',
      '魔法帽歪了吗？没有就好。',
      '离我远点哦，靠太近可是会挨挠的。',
    ],
    chat: {
      greeting: '喵呜？你凑这么近干嘛，想摸我的魔法帽吗？',
      options: [
        { label: '胡须好可爱，摸一下！', reply: '哼，看在熟人的份上只许摸一下哦！', affinityDelta: 8 },
        { label: '你的魔法帽里藏了什么？', reply: '藏了超快蓄力的秘诀——想见识的话去后院呀！', affinityDelta: 6 },
      ],
    },
    preBattle: {
      opening: '去后院玩捉迷藏吗？先说好，地上的技能区和猪群对我可没用哦~',
      options: [
        { label: '看我贴身抓到你！', reply: '喵哈哈，只要你能追上我的 1.5 秒连闪再说吧！', affinityDelta: 4 },
        { label: '不许一直跑啊！', reply: '法师走位怎么能叫跑呢？靠近了我也会还击的哦！', affinityDelta: 4 },
      ],
    },
    battleBubbles: {
      immune: ['喵~ 技能区对我没用哦！', '猪群？轻轻一跳就躲开啦！'],
      signature: ['极速咏唱完成！', '靠近的话我可是会还击的喵！'],
      lowHp: ['呜哇，被抓到尾巴了！', '好痛喵！不准再贴脸了！'],
    },
    postBattle: {
      playerWin: '呜……被你抓住了！你的基本功真扎实，下次我要闪得更快喵！',
      playerLose: '喵哈哈！抓不到我吧~ 对付猪咪要靠贴身立回和贴符哦！',
    },
  },
];

export function getSocialCharacter(id: DuelCharacterId): SocialCharacterDef {
  return SOCIAL_ROSTER.find((c) => c.id === id) ?? SOCIAL_ROSTER[0];
}

export interface CharacterSaveRecord {
  affinity: number;
  wins: number;
  matches: number;
  /** 1..5 阶进度（当前打通最高阶位，初始 0 表示未通关 1 阶）。 */
  clearedTier: number;
}

export type SocialSaveData = Record<DuelCharacterId, CharacterSaveRecord>;

const SOCIAL_STORAGE_KEY = 'qunyou-social-v1';

function defaultRecord(): CharacterSaveRecord {
  return { affinity: 0, wins: 0, matches: 0, clearedTier: 0 };
}

export function loadSocialSave(): SocialSaveData {
  const base: SocialSaveData = {
    gojo: defaultRecord(),
    chef: defaultRecord(),
    catpig: defaultRecord(),
  };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SOCIAL_STORAGE_KEY) : null;
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SocialSaveData>;
    for (const id of ['gojo', 'chef', 'catpig'] as const) {
      const rec = parsed[id];
      if (rec && typeof rec === 'object') {
        base[id] = {
          affinity: Math.max(0, Math.round(Number(rec.affinity) || 0)),
          wins: Math.max(0, Math.round(Number(rec.wins) || 0)),
          matches: Math.max(0, Math.round(Number(rec.matches) || 0)),
          clearedTier: Math.max(0, Math.min(5, Math.round(Number(rec.clearedTier) || 0))),
        };
      }
    }
  } catch {
    // ignore storage parse failure
  }
  return base;
}

export function saveSocialSave(data: SocialSaveData): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SOCIAL_STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore storage quota errors
  }
}
