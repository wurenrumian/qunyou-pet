/**
 * 猪神主线剧情系统（《猪神 · 猪瓦特群友录》）：
 * - 采用可扩展的分卷结构（第一卷「群友村 · 初印启程」→ 后续卷章预留接口与伏笔），
 *   避免三场切磋后一步登顶成「猪神」而封死后续更新空间；
 * - 「猪蒙」：头顶小光环、背后扑棱浅白小翅膀、背带存钱缝的迷你浮空小猪，平时飘在玩家身后陪逛，
 *   嘴硬贪吃烤红薯又爱财，动不动被喊「应急食品」；
 * - 第一卷真相与留白：猪蒙确系失忆缩水的初代猪神化身之一，但群友村神像只是「第一境分碑」，
 *   集齐空/火/星三枚初境古印仅能唤醒初代猪神一瞬残影与前半段记忆，更多古印、远方疆域与未知执政
 *   将在后续卷章逐步揭晓；玩家完成第一卷获得「初印荣环」与「初印先驱 / 无拘旅猪」称号，踏上更长远的寻神之旅。
 */

import type { SocialSaveData, StoryBeat, StoryChoiceOption } from './roster';
import type { DuelCharacterId } from '../duel/types';

export type PigGodVolumeId = 'vol1-village' | 'vol2-frontier' | 'vol3-celestia';
export type PigGodActId = 'prologue' | 'act-gojo' | 'act-chef' | 'act-catpig' | 'finale';
/** 第一卷终章启程誓约路线（保留原有键值以完全兼容既有存档）。 */
export type PigGodFinaleChoice = 'ascend' | 'free';
export type PigGodActorForm = 'paimon' | 'piggod';

export interface PigGodChoiceOption extends StoryChoiceOption {
  /** 仅卷终章有效：记录玩家选择的启程誓约路线。 */
  finaleChoice?: PigGodFinaleChoice;
}

export interface PigGodVolumeTeaser {
  id: PigGodVolumeId;
  chapterTag: string;
  title: string;
  hint: string;
}

/** 后续卷章预告节点（展示在神像卷轴与图鉴中，清晰承接未来新角色/新地区更新）。 */
export const PIG_GOD_FUTURE_VOLUMES: readonly PigGodVolumeTeaser[] = [
  {
    id: 'vol2-frontier',
    chapterTag: '第二卷 · 敬请期待',
    title: '霜雪与沧海的彼端',
    hint: '后续更新解锁 · 远方疆域的新执政与新古印',
  },
];

export interface PigGodActDef {
  id: PigGodActId;
  volumeId: PigGodVolumeId;
  chapterTag: string;
  title: string;
  shortLabel: string;
  /** 开场时 NPC 的默认外观形态（前四幕为迷你向导猪蒙，一卷终章中途短暂显现初代猪神残影）。 */
  initialForm: PigGodActorForm;
  /** 关联的群友执政（初境三印幕）。 */
  sealChar?: DuelCharacterId;
  sealName?: string;
  sealColor?: string;
  unlockHint: string;
  introBeats: readonly StoryBeat[];
  options: readonly PigGodChoiceOption[];
  /** 全叁阶通关（3★ × 3）时在一卷终章回应后追加的「初境满阶先驱」彩蛋。 */
  trueEndingBonusBeats?: readonly StoryBeat[];
}

export interface PigGodStorySave {
  completedActs: PigGodActId[];
  finaleChoice: PigGodFinaleChoice | null;
}

export interface PigGodSealsState {
  gojo: boolean;
  chef: boolean;
  catpig: boolean;
}

export interface PigGodActStatus {
  def: PigGodActDef;
  unlocked: boolean;
  completed: boolean;
}

export interface PigGodQuestState {
  volumeLabel: string;
  seals: PigGodSealsState;
  sealCount: number;
  allTier3: boolean;
  acts: readonly PigGodActStatus[];
  futureVolumes: readonly PigGodVolumeTeaser[];
  nextPlayableAct: PigGodActDef | null;
  hasUnreadAct: boolean;
  /** 是否已完成第一卷终章并获得「初印荣环」（不再是一步登顶的「新任猪神」）。 */
  isAscended: boolean;
  finaleChoice: PigGodFinaleChoice | null;
  /** 顶栏极简任务胶囊主文案 */
  trackerTitle: string;
  /** 顶栏极简任务胶囊副文案 */
  trackerSub: string;
}

export const PIG_GOD_FORMS: Record<PigGodActorForm, { name: string; title: string; accent: string }> = {
  paimon: {
    name: '猪蒙',
    title: '最好的伙伴 · 浮空向导',
    accent: '#ffd86b',
  },
  piggod: {
    name: '初代猪神 · 残影',
    title: '苏醒一瞬的远古意志（前·猪蒙）',
    accent: '#f2c14e',
  },
};

/** 猪蒙在村庄跟随玩家逛街时的随机吐槽气泡（按场景给专属词，保留后续世界观伏笔）。 */
export const PAIMON_ROAM_LINES: Record<'square' | 'shrine' | 'tavern' | 'glade', readonly string[]> = {
  square: [
    '哇，喷泉里那尊初境神像，越看越眼熟呢！',
    '喂！猪蒙不是应急食品，先说好哦！',
    '听说群友村外还有更大的疆域，真想早点去看看！',
    '前面的区域，快点去探索吧！',
  ],
  shrine: [
    '哇，竹林好凉快！五条猪的大福藏哪了？',
    '竹林雾气背后好像通往更远的群山呢……',
    '猪蒙感觉这里的空之灵力好亲切哦！',
  ],
  tavern: [
    '吸溜……好香的炭烤玉米和烤红薯味！',
    '小心厨神猪！他老盯着猪蒙喊火候刚好！',
    '打完这架一定要蹭一盘脆皮苹果派！',
  ],
  glade: [
    '发光的大蘑菇！猪蒙想摘一朵回广场！',
    '咦？闻到猪咪坩埚的味道怎么有点犯困……',
    '小心她闪来闪去的猫步，抓紧机会哦！',
  ],
};

export const PIG_GOD_ACTS: readonly PigGodActDef[] = [
  {
    id: 'prologue',
    volumeId: 'vol1-village',
    chapterTag: '第一卷 · 序章',
    title: '捕风的异乡猪',
    shortLabel: '序章 · 捕风的异乡猪',
    initialForm: 'paimon',
    unlockHint: '抵达群友村广场即可开启',
    introBeats: [
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '噗哈——得救啦！谢谢你把猪蒙从喷泉池里捞上来，从桌面降临到「猪瓦特」的异乡旅猪！',
        bubble: '噗哈！谢谢你捞我上来！',
        npcAction: 'double-hop',
        npcEmote: 'sparkle',
        playerAction: 'step-back',
        playerEmote: 'exclaim',
        stageFx: 'notes',
        foley: 'hop',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '作为报答，本向导「猪蒙」决定免费带你闯荡猪瓦特！……虽然我忘了自己咋掉进水里的，只记得辽阔的大陆上散落着好多座「猪神分碑」！',
        bubble: '我可是最强向导猪蒙！',
        npcAction: 'boast',
        npcEmote: 'star',
        playerAction: 'lean-in',
        playerEmote: 'question',
        stageFx: 'sparks',
        foley: 'nudge',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '嗡——快看广场中央这尊「初境猪神像」！我一靠近它头顶光环就发烫！碑文说，想踏出群友村、唤醒第一座分碑，得先共鸣村里三枚「初境古印」！',
        bubble: '初境分碑发烫了！',
        npcAction: 'pig-god-descend',
        npcEmote: 'exclaim',
        playerAction: 'nod',
        playerEmote: 'sparkle',
        stageFx: 'pig-god-aura',
        foley: 'oracle',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '西边竹林的五条猪守着「空之猪印」，北边食肆的厨神猪守着「火之猪印」，东边魔林的猪咪守着「星之猪印」——咱们先去跟三位执政切磋试炼吧！',
        bubble: '先闯过群友村初试！',
        npcAction: 'cheer',
        npcEmote: 'music',
        playerAction: 'double-hop',
        playerEmote: 'fire',
        stageFx: 'sparks',
        foley: 'cheer',
      },
    ],
    options: [
      {
        label: '等等，你这圆滚滚的小家伙是「应急食品」吧？',
        icon: '🍖',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '喂！！猪蒙才不是应急食品！！再乱起外号，猪蒙就要跺脚了——好吧我浮在空中跺不到地，总之不许吃我！',
            bubble: '才不是应急食品！！',
            npcAction: 'shake',
            npcEmote: 'angry',
            playerAction: 'laugh',
            playerEmote: 'music',
            stageFx: 'sparks',
            foley: 'clash',
          },
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '哼！看在你刚救过我的份上不跟你计较！记住啦：每胜过一位执政的壹阶，就能点亮一枚初印还掉信物——第一卷的冒险，出发！',
            bubble: '第一卷冒险，出发！',
            npcAction: 'cheer',
            npcEmote: 'star',
            playerAction: 'cheer',
            playerEmote: 'fire',
            stageFx: 'confetti',
            foley: 'cheer',
          },
        ],
      },
      {
        label: '成交！你当向导，赢了请咱们吃烤红薯！',
        icon: '🍠',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '哇啊啊！烤红薯！！旅猪你真是太懂事啦！猪蒙保证全程飘在你身后加油，从群友村一路逛到世界尽头！',
            bubble: '好耶！冲着烤红薯出发！',
            npcAction: 'spin',
            npcEmote: 'heart',
            playerAction: 'double-hop',
            playerEmote: 'star',
            stageFx: 'hearts',
            foley: 'affinity',
          },
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '西竹林找五条猪、北食肆找厨神猪、东魔林找猪咪！只要战胜壹阶，初境神像就会亮起对应古印！咱们走吧！',
            bubble: '西竹林 · 北食肆 · 东魔林！',
            npcAction: 'cheer',
            npcEmote: 'sparkle',
            playerAction: 'taunt',
            playerEmote: 'fire',
            stageFx: 'pig-god-aura',
            foley: 'oracle',
          },
        ],
      },
    ],
  },
  {
    id: 'act-gojo',
    volumeId: 'vol1-village',
    chapterTag: '第一卷 · 第一幕',
    title: '苍蓝竹林的狂妄术师',
    shortLabel: '一幕 · 空之猪印',
    initialForm: 'paimon',
    sealChar: 'gojo',
    sealName: '空之猪印',
    sealColor: '#59a6ff',
    unlockHint: '胜五条猪壹阶',
    introBeats: [
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '哇——苍蓝辉光冲上天啦！「空之猪印」在初境神像上亮起来了！旅猪你也太厉害了，连五条猪的无下限都能破开！',
        bubble: '空之猪印亮起来啦！',
        npcAction: 'cheer',
        npcEmote: 'star',
        playerAction: 'cheer',
        playerEmote: 'sparkle',
        stageFx: 'pig-god-aura',
        foley: 'oracle',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '咦……好奇怪，苍蓝光芒照到猪蒙头上，我脑子里突然闪过一片画面——不仅有五条猪藏在鸟居后的喜久福，还有雾气外一座被冰雪覆盖的高山……',
        bubble: '咦？我看见雾外的高山了！',
        npcAction: 'lean-in',
        npcEmote: 'question',
        playerAction: 'lean-in',
        playerEmote: 'question',
        stageFx: 'notes',
        foley: 'magic',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '五条猪当年接过空之猪印，不只是为了保鲜大福，更是在帮沉睡的猪神守住「第一境」的西门结界……等等，猪蒙为什么会记得远方疆域的事呀？！',
        bubble: '记忆碎片一点点回来了！',
        npcAction: 'shake',
        npcEmote: 'sweat',
        playerAction: 'nod',
        playerEmote: 'exclaim',
        stageFx: 'sparks',
        foley: 'hop',
      },
    ],
    options: [
      {
        label: '先装备他掉的「苍赫术式晶」，再慢慢查记忆！',
        icon: '🔮',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '对哦，变强最重要！快去右上角「信物行囊」装上，虚式「茈」没蓄满也能改发苍和赫——后面还有更强的对手在等着咱们呢！',
            bubble: '快装进信物行囊试试！',
            npcAction: 'double-hop',
            npcEmote: 'sparkle',
            playerAction: 'spin',
            playerEmote: 'star',
            stageFx: 'pig-god-aura',
            foley: 'affinity',
          },
        ],
      },
      {
        label: '猪蒙，你该不会和那位远古猪神有关系吧？',
        icon: '🧐',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '哈？！猪蒙怎么可能和传说中的神明有关系！……不过如果真有，等以后走出群友村，全大陆的烤红薯摊是不是都能给我打折呀？嘿嘿！',
            bubble: '嘿嘿，全大陆烤红薯打折？',
            npcAction: 'shy',
            npcEmote: 'blush',
            playerAction: 'laugh',
            playerEmote: 'music',
            stageFx: 'hearts',
            foley: 'cheer',
          },
        ],
      },
    ],
  },
  {
    id: 'act-chef',
    volumeId: 'vol1-village',
    chapterTag: '第一卷 · 第二幕',
    title: '烈焰灶台的烟火契约',
    shortLabel: '二幕 · 火之猪印',
    initialForm: 'paimon',
    sealChar: 'chef',
    sealName: '火之猪印',
    sealColor: '#ff7a3d',
    unlockHint: '胜厨神猪壹阶',
    introBeats: [
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '咕嘟……吸溜！不是，我是说——「火之猪印」共鸣成功！神像暖呼呼的，连广场的风都飘着炭烤玉米味！',
        bubble: '火印点亮啦！好香啊！',
        npcAction: 'double-hop',
        npcEmote: 'fire',
        playerAction: 'cheer',
        playerEmote: 'sparkle',
        stageFx: 'pig-god-aura',
        foley: 'oracle',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '哼，厨神猪那口红砖灶台，当年签「烟火契约」时明明说好半夜烤苹果派要多加桂花蜜……而且我还隐约想起，火光熄灭的那一晚，天上曾有七道流光飞向四方！',
        bubble: '天上曾有流光飞向四方！',
        npcAction: 'boast',
        npcEmote: 'exclaim',
        playerAction: 'step-back',
        playerEmote: 'exclaim',
        stageFx: 'food-aroma',
        foley: 'nudge',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '……咦？！猪蒙刚才说了「当年签的契约」？！我还想起一杯泛着紫光的安眠星露……群友村里的三枚古印，好像只是那晚散落力量的一小角！',
        bubble: '三印只是当年力量的一小角！',
        npcAction: 'shake',
        npcEmote: 'exclaim',
        playerAction: 'lean-in',
        playerEmote: 'question',
        stageFx: 'sparks',
        foley: 'clash',
      },
    ],
    options: [
      {
        label: '别急，先蹭口苹果派再去魔林问猪咪！',
        icon: '🥧',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '嗯嗯！吃饱了才有力气查案！记得把「防火厨巾」装上，下次再打食肆街就不怕炭火圈烫屁股啦！',
            bubble: '吃饱了再去找猪咪！',
            npcAction: 'cheer',
            npcEmote: 'heart',
            playerAction: 'laugh',
            playerEmote: 'heart',
            stageFx: 'hearts',
            foley: 'affinity',
          },
        ],
      },
      {
        label: '线索都指向东边，走，去星月魔法林找猪咪！',
        icon: '🌙',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '没错！就差村里最后一枚「星之猪印」啦！小心猪咪的 1.5 秒极速猫步，猪蒙在后面给你喊加油！',
            bubble: '冲向星月魔法林！',
            npcAction: 'pig-god-descend',
            npcEmote: 'star',
            playerAction: 'taunt',
            playerEmote: 'fire',
            stageFx: 'pig-god-aura',
            foley: 'oracle',
          },
        ],
      },
    ],
  },
  {
    id: 'act-catpig',
    volumeId: 'vol1-village',
    chapterTag: '第一卷 · 第三幕',
    title: '星月彼端的真相',
    shortLabel: '三幕 · 星之猪印',
    initialForm: 'paimon',
    sealChar: 'catpig',
    sealName: '星之猪印',
    sealColor: '#b47cff',
    unlockHint: '胜猪咪壹阶',
    introBeats: [
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '哇啊啊——「星之猪印」点亮！三道初境光柱汇到猪蒙身上啦！我、我头顶的光环热乎乎的……想起来一大半啦！！',
        bubble: '嗡——想起来一大半啦！！',
        npcAction: 'pig-god-descend',
        npcEmote: 'exclaim',
        playerAction: 'step-back',
        playerEmote: 'exclaim',
        stageFx: 'pig-god-aura',
        foley: 'oracle',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '原来……当年那个守护猪瓦特秩序、力量分散到各地后缩水失忆掉进喷泉里的「初代猪神」——竟然就是猪蒙我自己的一部分化身啊！！',
        bubble: '我居然是初代猪神化身？！',
        npcAction: 'spin',
        npcEmote: 'star',
        playerAction: 'double-hop',
        playerEmote: 'sparkle',
        stageFx: 'confetti',
        foley: 'magic',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '唔……可再往深处想，脑海里就撞上一层厚厚的金色云雾！当年为什么神力会散落到群友村之外的各大疆域、云端圣殿又发生了什么……只靠村里这三枚初印还解不开呢。',
        bubble: '后面还有更深的谜团……',
        npcAction: 'shy',
        npcEmote: 'question',
        playerAction: 'nudge',
        playerEmote: 'sparkle',
        stageFx: 'notes',
        foley: 'magic',
      },
    ],
    options: [
      {
        label: '哈哈哈，怪不得你一直强调自己不是应急食品！',
        icon: '😆',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '呜呜呜被你叫了一路应急食品，本神威严全没啦！不过只靠我自己肯定找不回全部力量——有你一起闯下去，真好！',
            bubble: '有你一起闯下去真好！',
            npcAction: 'laugh',
            npcEmote: 'heart',
            playerAction: 'nudge',
            playerEmote: 'heart',
            stageFx: 'hearts',
            foley: 'affinity',
          },
        ],
      },
      {
        label: '先把初境神像唤醒，再一起去查后面的真相！',
        icon: '✨',
        affinityDelta: 0,
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '嗯！空、火、星三枚初印已经在神像里汇合完毕——旅猪，准备好开启群友村的「初印共鸣仪式」了吗？',
            bubble: '初印共鸣仪式准备就绪！',
            npcAction: 'pig-god-descend',
            npcEmote: 'sparkle',
            playerAction: 'cheer',
            playerEmote: 'star',
            stageFx: 'pig-god-aura',
            foley: 'oracle',
          },
        ],
      },
    ],
  },
  {
    id: 'finale',
    volumeId: 'vol1-village',
    chapterTag: '第一卷 · 终章',
    title: '初印共鸣 · 启程之约',
    shortLabel: '一卷终章 · 启程之约',
    initialForm: 'paimon',
    unlockHint: '集齐群友村 3 枚初印',
    introBeats: [
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '空、火、星——群友村的三枚初境古印归位！站稳了旅猪，猪蒙借神像的共鸣把残存的神力亮出来一瞬给你看——三、二、一！',
        bubble: '初境共鸣 · 残影显现——！',
        npcAction: 'spin',
        npcEmote: 'sparkle',
        playerAction: 'step-back',
        playerEmote: 'exclaim',
        stageFx: 'pig-god-aura',
        foley: 'oracle',
      },
      {
        speaker: 'npc',
        npcForm: 'piggod',
        text: '嗡——！！久违了，这缕原初金辉。你破开了五条猪的无下限、扛住了厨神猪的旺火、追上了猪咪的残影，已彻底通过「第一境 · 群友村」的试炼。',
        bubble: '第一境试炼，圆满通过！',
        npcAction: 'pig-god-descend',
        npcEmote: 'star',
        playerAction: 'double-hop',
        playerEmote: 'sparkle',
        stageFx: 'pig-god-aura',
        foley: 'oracle',
      },
      {
        speaker: 'npc',
        npcForm: 'piggod',
        text: '但记住，旅猪——三枚村印不足以登顶神座。远方的霜雪群山、沧海港湾与尘封的云端圣殿里，还有更多未知执政与古印沉睡着。带着这枚「初印荣环」，告诉我你迈向下一卷的誓约吧！',
        bubble: '真正的旅途，才刚刚开始！',
        npcAction: 'pig-god-descend',
        npcEmote: 'sparkle',
        playerAction: 'lean-in',
        playerEmote: 'star',
        stageFx: 'pig-god-aura',
        foley: 'magic',
      },
    ],
    options: [
      {
        label: '我会走遍猪瓦特，一步步登上真正的猪神之座！（立誓：初印先驱）',
        icon: '⚔️',
        affinityDelta: 0,
        finaleChoice: 'ascend',
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'piggod',
            text: '好志气！不骄不躁、脚踏实地，这正是踏上漫长登神阶梯所需的器量——「初印荣环」归你所有，今日起，你便是「初印先驱」！',
            bubble: '赐予你，初印荣环！',
            npcAction: 'cheer',
            npcEmote: 'star',
            playerAction: 'spin',
            playerEmote: 'star',
            stageFx: 'confetti',
            foley: 'oracle',
          },
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '噗咻——变回小猪蒙啦！真身残影只能撑一小会儿呢。第一卷圆满收官，等远方新疆域和新执政开放，咱们第一时间冲去闯第二卷！',
            bubble: '下一卷新疆域，不见不散！',
            npcAction: 'double-hop',
            npcEmote: 'heart',
            playerAction: 'laugh',
            playerEmote: 'heart',
            stageFx: 'hearts',
            foley: 'cheer',
          },
        ],
      },
      {
        label: '神座不急，先走遍天下把架打痛快、美食吃个遍！（立誓：无拘旅猪）',
        icon: '🍠',
        affinityDelta: 0,
        finaleChoice: 'free',
        responseBeats: [
          {
            speaker: 'npc',
            npcForm: 'piggod',
            text: '……哈哈哈哈！不问终点、只享旅途，自由自在又敢直面一切强敌——或许这才是走完猪瓦特最长的路所需要的本心！',
            bubble: '哈哈，好一个无拘旅猪！',
            npcAction: 'laugh',
            npcEmote: 'heart',
            playerAction: 'nudge',
            playerEmote: 'music',
            stageFx: 'confetti',
            foley: 'oracle',
          },
          {
            speaker: 'npc',
            npcForm: 'paimon',
            text: '噗咻——这枚「初印荣环」就是第一卷的旅行勋章啦！猪蒙缩回来继续陪你逛村练招，等第二卷大门一开，咱们立刻出发蹭新地图的美食！',
            bubble: '第一卷圆满，坐等新地图！',
            npcAction: 'cheer',
            npcEmote: 'music',
            playerAction: 'cheer',
            playerEmote: 'heart',
            stageFx: 'hearts',
            foley: 'cheer',
          },
        ],
      },
    ],
    trueEndingBonusBeats: [
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '等、等等！！猪蒙的雷达炸了——你居然连群友村三位执政的「叁阶全力形态」全都打通了？！',
        bubble: '初境全叁阶制霸大佬？！',
        npcAction: 'step-back',
        npcEmote: 'exclaim',
        playerAction: 'boast',
        playerEmote: 'star',
        stageFx: 'pig-god-aura',
        foley: 'oracle',
      },
      {
        speaker: 'npc',
        npcForm: 'paimon',
        text: '「初境制霸 · 满阶先驱」认证达成！！第一卷的试炼已经被你彻底打穿啦，不管第二卷来多厉害的新执政，猪蒙都押你稳赢！',
        bubble: '第一卷制霸！静候第二卷！',
        npcAction: 'cheer',
        npcEmote: 'music',
        playerAction: 'spin',
        playerEmote: 'sparkle',
        stageFx: 'confetti',
        foley: 'cheer',
      },
    ],
  },
];

const PIG_GOD_STORAGE_KEY = 'qunyou-pig-god-story-v1';
const VALID_ACT_IDS = new Set<PigGodActId>(PIG_GOD_ACTS.map((a) => a.id));

export function loadPigGodStorySave(): PigGodStorySave {
  const base: PigGodStorySave = { completedActs: [], finaleChoice: null };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PIG_GOD_STORAGE_KEY) : null;
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PigGodStorySave>;
    if (Array.isArray(parsed.completedActs)) {
      base.completedActs = [
        ...new Set(parsed.completedActs.filter((id): id is PigGodActId => VALID_ACT_IDS.has(id as PigGodActId))),
      ];
    }
    if (parsed.finaleChoice === 'ascend' || parsed.finaleChoice === 'free') {
      base.finaleChoice = parsed.finaleChoice;
    }
  } catch {
    // ignore storage errors
  }
  return base;
}

export function savePigGodStorySave(data: PigGodStorySave): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PIG_GOD_STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore storage errors
  }
}

export function markPigGodActCompleted(
  storySave: PigGodStorySave,
  actId: PigGodActId,
  finaleChoice?: PigGodFinaleChoice,
): void {
  if (!storySave.completedActs.includes(actId)) {
    storySave.completedActs.push(actId);
  }
  if (finaleChoice) {
    storySave.finaleChoice = finaleChoice;
  }
  savePigGodStorySave(storySave);
}

export function getPigGodAct(id: PigGodActId): PigGodActDef {
  return PIG_GOD_ACTS.find((a) => a.id === id) ?? PIG_GOD_ACTS[0];
}

export function computePigGodQuestState(
  socialSave: SocialSaveData,
  storySave: PigGodStorySave,
): PigGodQuestState {
  const seals: PigGodSealsState = {
    gojo: socialSave.gojo.clearedTier >= 1,
    chef: socialSave.chef.clearedTier >= 1,
    catpig: socialSave.catpig.clearedTier >= 1,
  };
  const sealCount = Number(seals.gojo) + Number(seals.chef) + Number(seals.catpig);
  const allTier3 =
    socialSave.gojo.clearedTier >= 3 &&
    socialSave.chef.clearedTier >= 3 &&
    socialSave.catpig.clearedTier >= 3;

  const isUnlocked = (id: PigGodActId): boolean => {
    switch (id) {
      case 'prologue':
        return true;
      case 'act-gojo':
        return seals.gojo;
      case 'act-chef':
        return seals.chef;
      case 'act-catpig':
        return seals.catpig;
      case 'finale':
        return sealCount >= 3;
    }
  };

  const acts: PigGodActStatus[] = PIG_GOD_ACTS.map((def) => ({
    def,
    unlocked: isUnlocked(def.id),
    completed: storySave.completedActs.includes(def.id),
  }));

  const nextPlayableAct = acts.find((a) => a.unlocked && !a.completed)?.def ?? null;
  const isAscended = storySave.completedActs.includes('finale');

  let trackerTitle: string;
  let trackerSub: string;
  if (nextPlayableAct) {
    trackerTitle = `✦ ${nextPlayableAct.shortLabel}`;
    trackerSub = '猪蒙想在神像前聊聊';
  } else if (sealCount < 3) {
    const missing: string[] = [];
    if (!seals.gojo) missing.push('五条猪');
    if (!seals.chef) missing.push('厨神猪');
    if (!seals.catpig) missing.push('猪咪');
    trackerTitle = `✦ 初境古印 ${sealCount}/3`;
    trackerSub = `挑战 ${missing.join(' / ')}`;
  } else if (allTier3) {
    trackerTitle = '✦ 初境制霸 · 待启新卷';
    trackerSub = '一卷全叁阶通关 · 静候第二卷';
  } else {
    trackerTitle = storySave.finaleChoice === 'free' ? '✦ 无拘旅猪 · 第一卷毕' : '✦ 初印先驱 · 第一卷毕';
    trackerSub = '已获初印荣环 · 可冲全叁阶备战新卷';
  }

  return {
    volumeLabel: '第一卷 · 群友村篇',
    seals,
    sealCount,
    allTier3,
    acts,
    futureVolumes: PIG_GOD_FUTURE_VOLUMES,
    nextPlayableAct,
    hasUnreadAct: nextPlayableAct !== null,
    isAscended,
    finaleChoice: storySave.finaleChoice,
    trackerTitle,
    trackerSub,
  };
}
