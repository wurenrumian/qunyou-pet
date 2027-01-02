import type { DuelCharacterId, DuelFighterTraits } from '../duel/types';
import type { DialogueFoleyKind } from '../../duel/duel-sfx';

export type PigChoreoAction =
  | 'idle'
  | 'hop'
  | 'double-hop'
  | 'nod'
  | 'shake'
  | 'lean-in'
  | 'step-back'
  | 'boast'
  | 'laugh'
  | 'shy'
  | 'nudge'
  | 'taunt'
  | 'spin'
  | 'slump'
  | 'cheer'
  | 'clash'
  | 'gojo-orbs'
  | 'chef-flame'
  | 'catpig-blink'
  | 'pig-god-descend'
  | 'bow';

export type PigEmoteIcon =
  | 'none'
  | 'sparkle'
  | 'heart'
  | 'sweat'
  | 'question'
  | 'exclaim'
  | 'music'
  | 'angry'
  | 'fire'
  | 'star'
  | 'dizzy'
  | 'blush';

export type StageFxKind =
  | 'none'
  | 'hearts'
  | 'sparks'
  | 'clash'
  | 'gojo-orbs'
  | 'chef-flame'
  | 'catpig-blink'
  | 'confetti'
  | 'notes'
  | 'food-aroma'
  | 'pig-god-aura'
  | 'sweat';

export interface StoryBeat {
  speaker: 'npc' | 'player' | 'both';
  /** 主台词（底部剧场栏逐字打字机呈现）。 */
  text: string;
  /** 发言小猪头顶的精简漫画气泡（不写则自动取短句）。 */
  bubble?: string;
  /** 猪神主线专用：切换 NPC 外观形态（迷你向导「猪蒙」↔ 圣冠真身「初代猪神」）。 */
  npcForm?: 'paimon' | 'piggod';
  npcAction?: PigChoreoAction;
  npcEmote?: PigEmoteIcon;
  playerAction?: PigChoreoAction;
  playerEmote?: PigEmoteIcon;
  stageFx?: StageFxKind;
  foley?: DialogueFoleyKind;
}

export interface StoryChoiceOption {
  label: string;
  icon?: string;
  affinityDelta: number;
  /** 选择后由两只猪联合演出的多拍回应。 */
  responseBeats: readonly StoryBeat[];
}

export interface StoryEpisode {
  id: string;
  title: string;
  minAffinity: number;
  /** 选项前的铺垫演出。 */
  introBeats: readonly StoryBeat[];
  options: readonly StoryChoiceOption[];
}

export interface TierMeta {
  tier: 1 | 2 | 3;
  label: string;
  subtitle: string;
  rewardAffinity: number;
}

export const CHALLENGE_TIERS: readonly TierMeta[] = [
  { tier: 1, label: '壹阶', subtitle: '热身切磋 · 熟悉特性', rewardAffinity: 15 },
  { tier: 2, label: '贰阶', subtitle: '认真较量 · 连携进阶', rewardAffinity: 24 },
  { tier: 3, label: '叁阶', subtitle: '全力特训 · 巅峰反应', rewardAffinity: 36 },
];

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
  /** 传统 RPG 村庄专属居所场景 ID（每只猪住在各自独立场景中）。 */
  homeZone: 'shrine' | 'tavern' | 'glade';
  /** 专属场景内站位（1340×760）。 */
  homePos: { x: number; y: number };
  /** 战斗引擎角色特性配置。 */
  traits: DuelFighterTraits;
  /** 角色特性短标签。 */
  traitBadges: readonly string[];
  /** 告示牌图鉴内的克制与对策提示。 */
  counterTips: string;
  /** 前院摸鱼随机头顶气泡。 */
  idleLines: readonly string[];
  /** 玩家走近时的招呼语。 */
  proximityLines: readonly string[];
  /** 保留兼容字段（单轮回退）。 */
  chat: {
    greeting: string;
    options: readonly [DialogueOption, DialogueOption];
  };
  /** 多段动态剧场日常剧情（按好感解锁多幕）。 */
  episodes: readonly StoryEpisode[];
  /** 战前动态对峙剧场。 */
  preBattle: {
    opening: string;
    introBeats: readonly StoryBeat[];
    options: readonly StoryChoiceOption[];
  };
  /** 战中实时嘴炮气泡（不打断操作）。 */
  battleBubbles: {
    autoGuard?: readonly string[];
    immune?: readonly string[];
    signature?: readonly string[];
    phase2: readonly string[];
    lowHp: readonly string[];
  };
  /** 战后简洁摘要（兼容）。 */
  postBattle: {
    playerWin: string;
    playerLose: string;
  };
  /** 战后双猪同台演出剧场。 */
  postBattleScenes: {
    playerWin: readonly StoryBeat[];
    playerLose: readonly StoryBeat[];
  };
}

export const SOCIAL_ROSTER: readonly SocialCharacterDef[] = [
  {
    id: 'gojo',
    name: '五条猪',
    title: '空之执政 · 特级术师',
    tagline: '戴着哑光黑眼罩的苍蓝神社执政，顺手收管「空之猪印」，以无下限与赫·苍·茈支配空间。',
    accent: '#59a6ff',
    courtyardPos: { x: 316, y: 294 },
    homeZone: 'shrine',
    homePos: { x: 540, y: 405 },
    traits: {
      characterId: 'gojo',
      autoGuardCooldownFrames: 420,
      uninterruptibleMoves: ['lp:purple'],
    },
    traitBadges: ['无下限自动防御 (7s)', '虚式「茈」不可打断', '专属「苍」「赫」连携'],
    counterTips: '常规轻攻会先撞上无下限；善用贴身顶飞破防，侧闪躲开「赫」与「苍」的直线弹道，抓他收招窗口反打！',
    idleLines: [
      '没事，因为我是最强的。',
      '猪神像又在闪了？吵到我吃大福啦。',
      '你身后那只飘着的小猪，看着怎么有点眼熟……',
      '厨神那家伙居然拿火印烤玉米，太没品味了。',
    ],
    proximityLines: ['哟，带着小飞猪的异乡旅猪？', '靠近我 1 毫米试试看？', '想要空之猪印的共鸣？过来聊聊！'],
    chat: {
      greeting: '哦？带着一只会飞的小猪仔来找我？想共鸣「空之猪印」，先听特级术师讲两句吧。',
      options: [
        { label: '眼罩戴着不黑吗？', reply: '哈，有六眼在，闭着眼睛也能看清你下一帧要出什么招。', affinityDelta: 6 },
        { label: '吹牛，待会后院见真章！', reply: '不错的气势，我就喜欢不知天高地厚的旅猪。', affinityDelta: 8 },
      ],
    },
    episodes: [
      {
        id: 'gojo-infinity',
        title: '无下限的秘密',
        minAffinity: 0,
        introBeats: [
          {
            speaker: 'npc',
            text: '哦？凑这么近盯着我的眼罩看，是好奇「最强」的秘诀吗？',
            bubble: '盯着我眼罩干嘛？',
            npcAction: 'boast',
            npcEmote: 'sparkle',
            playerAction: 'lean-in',
            playerEmote: 'question',
            foley: 'hop',
          },
          {
            speaker: 'npc',
            text: '看好了——这就是顺转的「苍」与反转的「赫」！只要无下限开着，谁都碰不到我一根猪毛。',
            bubble: '看好了，苍与赫！',
            npcAction: 'gojo-orbs',
            npcEmote: 'star',
            playerAction: 'step-back',
            playerEmote: 'exclaim',
            stageFx: 'gojo-orbs',
            foley: 'magic',
          },
        ],
        options: [
          {
            label: '伸蹄戳一下他的无下限！',
            icon: '👉',
            affinityDelta: 8,
            responseBeats: [
              {
                speaker: 'player',
                text: '我不信！看我偷偷戳你一下——咦？！怎么在鼻尖前一厘米停住了？！',
                bubble: '咦？戳不动！',
                playerAction: 'nudge',
                playerEmote: 'question',
                npcAction: 'boast',
                npcEmote: 'sparkle',
                stageFx: 'sparks',
                foley: 'clash',
              },
              {
                speaker: 'npc',
                text: '哈哈哈哈！被无下限弹回来的表情超有趣！不过呢，真正贴身用投技的话，说不定能破开哦？',
                bubble: '哈哈，弹回去了吧！',
                npcAction: 'laugh',
                npcEmote: 'music',
                playerAction: 'nod',
                playerEmote: 'exclaim',
                stageFx: 'hearts',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '吹牛！我也会虚式「茈」！',
            icon: '⚡',
            affinityDelta: 10,
            responseBeats: [
              {
                speaker: 'player',
                text: '哼，我踩进紫色技能区也能憋出虚式「茈」呢，可别小看我！',
                bubble: '我也会虚式茈！',
                playerAction: 'taunt',
                playerEmote: 'fire',
                npcAction: 'lean-in',
                npcEmote: 'exclaim',
                foley: 'hop',
              },
              {
                speaker: 'npc',
                text: '哦——有意思！那我们就比比看，谁的「茈」先把后院栅栏轰出火花！',
                bubble: '有意思，来比比！',
                npcAction: 'clash',
                npcEmote: 'star',
                playerAction: 'clash',
                playerEmote: 'sparkle',
                stageFx: 'clash',
                foley: 'clash',
              },
            ],
          },
        ],
      },
      {
        id: 'gojo-sweets',
        title: '特级甜品分享会',
        minAffinity: 20,
        introBeats: [
          {
            speaker: 'npc',
            text: '来得正好！我托人从仙台捎了两盒毛豆生奶油喜久福，分你一颗尝尝？',
            bubble: '来颗喜久福大福！',
            npcAction: 'hop',
            npcEmote: 'music',
            playerAction: 'double-hop',
            playerEmote: 'sparkle',
            stageFx: 'notes',
            foley: 'hop',
          },
          {
            speaker: 'player',
            text: '哇——糯叽叽的奶油味！原来最强术师每天靠吃甜食补充咒力啊！',
            bubble: '唔，好好吃！',
            playerAction: 'spin',
            playerEmote: 'heart',
            npcAction: 'laugh',
            npcEmote: 'heart',
            stageFx: 'hearts',
            foley: 'cheer',
          },
        ],
        options: [
          {
            label: '蹭蹭表示感谢，顺便再讨一颗',
            icon: '🍡',
            affinityDelta: 12,
            responseBeats: [
              {
                speaker: 'player',
                text: '这么好吃的大福，一颗根本不够嘛！再给我留一颗好不好~',
                bubble: '再来一颗嘛~',
                playerAction: 'nudge',
                playerEmote: 'heart',
                npcAction: 'shy',
                npcEmote: 'blush',
                stageFx: 'hearts',
                foley: 'nudge',
              },
              {
                speaker: 'npc',
                text: '咳咳……看在你最近进步这么快的份上，今天特批再分你半盒！吃饱了咱去后院过两招！',
                bubble: '好吧，再分你半盒！',
                npcAction: 'nod',
                npcEmote: 'sparkle',
                playerAction: 'cheer',
                playerEmote: 'star',
                stageFx: 'confetti',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '问他为什么总要戴着眼罩',
            icon: '🕶️',
            affinityDelta: 10,
            responseBeats: [
              {
                speaker: 'npc',
                text: '六眼看世界太清晰了，不遮一下连你藏了几个闪避充能都看得一清二楚，那样切磋多没意思。',
                bubble: '不遮住太累眼啦',
                npcAction: 'boast',
                npcEmote: 'sparkle',
                playerAction: 'nod',
                playerEmote: 'sweat',
                foley: 'magic',
              },
              {
                speaker: 'npc',
                text: '不过如果你真把我逼到半血以下……哼哼，到时候我可就不放水咯！',
                bubble: '逼我认真试试看！',
                npcAction: 'gojo-orbs',
                npcEmote: 'fire',
                playerAction: 'taunt',
                playerEmote: 'star',
                stageFx: 'gojo-orbs',
                foley: 'affinity',
              },
            ],
          },
        ],
      },
      {
        id: 'gojo-pig-god',
        title: '天上天下，唯我与猪神',
        minAffinity: 40,
        introBeats: [
          {
            speaker: 'npc',
            text: '喂，异乡旅猪。你身后天天飘着的那只小翅膀「猪蒙」……你真没觉得它和广场石像长得一模一样吗？',
            bubble: '它和猪神像一模一样啊',
            npcAction: 'lean-in',
            npcEmote: 'question',
            playerAction: 'nod',
            playerEmote: 'sweat',
            foley: 'hop',
          },
          {
            speaker: 'npc',
            text: '哈，果然。其实那天猪咪把安眠星露递给我看时我就猜到了——猪神一个人守着神座太久，早该换点新鲜血液了。',
            bubble: '我早看穿猪咪的主意了',
            npcAction: 'gojo-orbs',
            npcEmote: 'sparkle',
            playerAction: 'step-back',
            playerEmote: 'exclaim',
            stageFx: 'gojo-orbs',
            foley: 'magic',
          },
        ],
        options: [
          {
            label: '所以你是故意留着空印等我来切磋的？',
            icon: '💠',
            affinityDelta: 14,
            responseBeats: [
              {
                speaker: 'npc',
                text: '咳……才不是专门等你！只是把神印压成「苍赫术式晶」放着，顺便看看这届降临旅猪够不够格当我的对手。',
                bubble: '才不是专门等你呢！',
                npcAction: 'shy',
                npcEmote: 'blush',
                playerAction: 'laugh',
                playerEmote: 'music',
                stageFx: 'hearts',
                foley: 'nudge',
              },
              {
                speaker: 'npc',
                text: '不过现在看来嘛……天上天下，除了猪神之外，你这家伙勉强算第二个能和我打得痛快的家伙！',
                bubble: '勉强承认你啦！',
                npcAction: 'clash',
                npcEmote: 'star',
                playerAction: 'clash',
                playerEmote: 'star',
                stageFx: 'clash',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '等以后走出群友村，还请你当首席大福官！',
            icon: '🍡',
            affinityDelta: 12,
            responseBeats: [
              {
                speaker: 'npc',
                text: '哈哈哈，这职位倒比什么空之执政顺耳多了！说好了，等你闯完外头的新疆域回来，仙台限量大福管够！',
                bubble: '这职位我接下了！',
                npcAction: 'laugh',
                npcEmote: 'star',
                playerAction: 'cheer',
                playerEmote: 'heart',
                stageFx: 'confetti',
                foley: 'affinity',
              },
            ],
          },
        ],
      },
    ],
    preBattle: {
      opening: '想带走「空之猪印」的共鸣？挑个强度吧——放心，我会按阶位收着点无下限的。',
      introBeats: [
        {
          speaker: 'npc',
          text: '哦？眼神不一样了嘛！想和特级术师去后院认真切磋一把？',
          bubble: '眼神很不错嘛！',
          npcAction: 'gojo-orbs',
          npcEmote: 'sparkle',
          playerAction: 'taunt',
          playerEmote: 'fire',
          stageFx: 'gojo-orbs',
          foley: 'magic',
        },
      ],
      options: [
        {
          label: '放马过来！接我一记破防顶飞！',
          icon: '⚔️',
          affinityDelta: 5,
          responseBeats: [
            {
              speaker: 'both',
              text: '「那我就不客气了——领域之外，也够你喝一壶的！」「来吧，后院见真章！」',
              bubble: '后院见真章！',
              npcAction: 'clash',
              npcEmote: 'fire',
              playerAction: 'clash',
              playerEmote: 'fire',
              stageFx: 'clash',
              foley: 'clash',
            },
          ],
        },
        {
          label: '别一上来就放虚式「茈」啊！',
          icon: '🌀',
          affinityDelta: 5,
          responseBeats: [
            {
              speaker: 'npc',
              text: '哈哈，看你能不能把我逼到使出「茈」咯！跟上我的脚步，走！',
              bubble: '能逼我出茈再说！',
              npcAction: 'laugh',
              npcEmote: 'star',
              playerAction: 'double-hop',
              playerEmote: 'exclaim',
              stageFx: 'sparks',
              foley: 'hop',
            },
          ],
        },
      ],
    },
    battleBubbles: {
      autoGuard: ['太慢了，碰不到我哦。', '无下限术式，自动弹开！'],
      signature: ['术式反转——赫！', '术式顺转——苍！', '虚式……茈！'],
      phase2: ['哦？逼我认真起来了！接下来可不收力了！', '六眼全开——看招吧！'],
      lowHp: ['居然能打穿我的无下限，有点意思！', '哈哈，好久没打得这么痛快了！'],
    },
    postBattle: {
      playerWin: '漂亮！能正面接住我的赫与苍还打赢我，你这家伙真有两下子！',
      playerLose: '嘛，毕竟我是最强的。回去练练破防投技，再来找我吧！',
    },
    postBattleScenes: {
      playerWin: [
        {
          speaker: 'npc',
          text: '呼……漂亮！居然能看穿「苍」与「赫」的连携还正面破开我的无下限！',
          bubble: '真有一套啊你！',
          npcAction: 'step-back',
          npcEmote: 'sweat',
          playerAction: 'cheer',
          playerEmote: 'star',
          stageFx: 'confetti',
          foley: 'cheer',
        },
        {
          speaker: 'npc',
          text: '我承认你的实力了！下次再来后院，我请你吃最高级大福，再认真打一场！',
          bubble: '下次再战！',
          npcAction: 'bow',
          npcEmote: 'sparkle',
          playerAction: 'double-hop',
          playerEmote: 'heart',
          stageFx: 'hearts',
          foley: 'affinity',
        },
      ],
      playerLose: [
        {
          speaker: 'npc',
          text: '嘛，毕竟我是最强的嘛！不过你刚才有几下闪避真的很惊险哦。',
          bubble: '毕竟我是最强的~',
          npcAction: 'boast',
          npcEmote: 'sparkle',
          playerAction: 'slump',
          playerEmote: 'dizzy',
          stageFx: 'sweat',
          foley: 'hop',
        },
        {
          speaker: 'npc',
          text: '记住啦：贴身顶飞能破开无下限，看见红球凝聚记得横向侧闪！随时欢迎复仇！',
          bubble: '练练顶飞再来！',
          npcAction: 'nudge',
          npcEmote: 'star',
          playerAction: 'nod',
          playerEmote: 'fire',
          stageFx: 'sparks',
          foley: 'nudge',
        },
      ],
    },
  },
  {
    id: 'chef',
    name: '厨神猪',
    title: '火之执政 · 烈焰大厨',
    tagline: '红砖灶台的掌勺执政，借「火之猪印」保住万年炭火，天生火免，擅长红蜡烛封位与带盾颠勺反震。',
    accent: '#ff7a3d',
    courtyardPos: { x: 670, y: 254 },
    homeZone: 'tavern',
    homePos: { x: 670, y: 368 },
    traits: {
      characterId: 'chef',
      immuneFire: true,
    },
    traitBadges: ['完全免疫火系伤害', '红蜡烛封位 & 猛火喷焰', '带盾前压颠勺反震'],
    counterTips: '喷火、红蜡烛、烟花对他完全无效！看他举起蓝盾朝你逼近时别硬打，等他盾散或贴身投技破招！',
    idleLines: [
      '火候差三分，香味差十分！',
      '猪神认证的锅气，就是这么香！',
      '那只浮空小猪圆滚滚的，挺像应急烤乳猪嘛~',
      '五条猪天天吃凉大福，真不懂热菜的好。',
    ],
    proximityLines: ['来得正好！你身后那只小猪也馋烤红薯了吧？', '饿了没？拿完火印共鸣宵夜管够！', '灶火正旺，过来暖暖身子！'],
    chat: {
      greeting: '正好锅热着！来找「火之猪印」的旅猪，你后面那只小翅膀猪蒙闻到烤玉米都快飘进锅里啦！',
      options: [
        { label: '你这厨师帽不怕烧着吗？', reply: '特制防火布料！连火之猪印催出来的龙息喷火都烧不坏！', affinityDelta: 6 },
        { label: '手艺不错，打完请我吃宵夜', reply: '好说！只要你能扛住我的红蜡烛猛火！', affinityDelta: 8 },
      ],
    },
    episodes: [
      {
        id: 'chef-corn',
        title: '灶台火候大考验',
        minAffinity: 0,
        introBeats: [
          {
            speaker: 'npc',
            text: '来得正好！快看我刚研制的「爆裂炭烤蜜汁玉米」，火候正到点呢——哈！',
            bubble: '看我的猛火颠勺！',
            npcAction: 'chef-flame',
            npcEmote: 'fire',
            playerAction: 'lean-in',
            playerEmote: 'sparkle',
            stageFx: 'chef-flame',
            foley: 'flame',
          },
          {
            speaker: 'player',
            text: '哇……好浓的焦糖黄油香味！我的鼻子根本挪不开啦！',
            bubble: '好香啊……吸溜！',
            playerAction: 'double-hop',
            playerEmote: 'heart',
            npcAction: 'laugh',
            npcEmote: 'music',
            stageFx: 'food-aroma',
            foley: 'hop',
          },
        ],
        options: [
          {
            label: '啊呜一大口试吃「特辣秘制版」！',
            icon: '🌶️',
            affinityDelta: 10,
            responseBeats: [
              {
                speaker: 'player',
                text: '啊呜——唔！！好辣好辣好辣！！嘴里冒火星啦！！',
                bubble: '辣到起飞啦！！',
                playerAction: 'double-hop',
                playerEmote: 'fire',
                npcAction: 'laugh',
                npcEmote: 'exclaim',
                stageFx: 'chef-flame',
                foley: 'flame',
              },
              {
                speaker: 'npc',
                text: '哈哈哈哈！我就说劲儿够足吧！快喝口冰水顺顺——下次我一定调个微辣蜂蜜味给你！',
                bubble: '哈哈，火候到位吧！',
                npcAction: 'nudge',
                npcEmote: 'heart',
                playerAction: 'shake',
                playerEmote: 'sweat',
                stageFx: 'hearts',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '夸他的厨师帽居然一点没烧焦',
            icon: '👨‍🍳',
            affinityDelta: 8,
            responseBeats: [
              {
                speaker: 'npc',
                text: '嘿嘿，眼光毒辣！这可是我用防火棉亲手缝的，连龙息喷火和红蜡烛都伤不了我半根汗毛！',
                bubble: '特制防火厨师帽！',
                npcAction: 'boast',
                npcEmote: 'sparkle',
                playerAction: 'nod',
                playerEmote: 'star',
                stageFx: 'sparks',
                foley: 'hop',
              },
              {
                speaker: 'npc',
                text: '记住咯，以后在后院切磋，可别傻乎乎拿火系招式往我身上招呼，那是在帮我热锅呢！',
                bubble: '火系招对我没用哦！',
                npcAction: 'nod',
                npcEmote: 'fire',
                playerAction: 'hop',
                playerEmote: 'exclaim',
                stageFx: 'hearts',
                foley: 'affinity',
              },
            ],
          },
        ],
      },
      {
        id: 'chef-midnight',
        title: '深夜猪圈大排档',
        minAffinity: 20,
        introBeats: [
          {
            speaker: 'npc',
            text: '嘘——今天专门给你留了隐藏菜单：炭火脆皮苹果派配桂花蜜茶，趁热吃！',
            bubble: '隐藏菜单出炉啦！',
            npcAction: 'chef-flame',
            npcEmote: 'heart',
            playerAction: 'cheer',
            playerEmote: 'sparkle',
            stageFx: 'food-aroma',
            foley: 'cheer',
          },
          {
            speaker: 'player',
            text: '外酥里嫩还带点焦糖香！厨神猪你开店的话整个猪圈都要排队！',
            bubble: '太美味啦！！',
            playerAction: 'spin',
            playerEmote: 'music',
            npcAction: 'shy',
            npcEmote: 'blush',
            stageFx: 'notes',
            foley: 'hop',
          },
        ],
        options: [
          {
            label: '和厨神猪碰鼻干杯！',
            icon: '🍵',
            affinityDelta: 12,
            responseBeats: [
              {
                speaker: 'both',
                text: '「干杯！为了全猪圈最香的宵夜和最痛快的切磋！」「干杯——！」',
                bubble: '干杯！！',
                playerAction: 'nudge',
                playerEmote: 'heart',
                npcAction: 'nudge',
                npcEmote: 'heart',
                stageFx: 'confetti',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '打听他的招牌「颠勺反震」秘诀',
            icon: '🛡️',
            affinityDelta: 10,
            responseBeats: [
              {
                speaker: 'npc',
                text: '秘诀就是沉住气！看见对手憋大招，举起格挡屏障迎着走上去，把热气全收进锅里再一口气掀翻！',
                bubble: '把劲全收进锅里！',
                npcAction: 'taunt',
                npcEmote: 'fire',
                playerAction: 'nod',
                playerEmote: 'star',
                stageFx: 'sparks',
                foley: 'clash',
              },
            ],
          },
        ],
      },
      {
        id: 'chef-pig-god',
        title: '猪神最爱的那一锅',
        minAffinity: 40,
        introBeats: [
          {
            speaker: 'npc',
            text: '哈哈，旅猪你别看你身后那只迷你猪蒙平时光顾着馋烤红薯！以前初代猪神每隔三天半夜，都要披着金光溜进食肆街蹭我的脆皮苹果派，连流口水的样子都一模一样！',
            bubble: '流口水都一模一样！',
            npcAction: 'laugh',
            npcEmote: 'music',
            playerAction: 'double-hop',
            playerEmote: 'exclaim',
            stageFx: 'food-aroma',
            foley: 'hop',
          },
          {
            speaker: 'npc',
            text: '后来他睡着了，灶台冷清好一阵子。我把「火之猪印」藏进红砖炉心，就是想等一个能接住我猛火的旅猪，把村里的烟火气重新炒旺！',
            bubble: '就等你来把火炒旺！',
            npcAction: 'chef-flame',
            npcEmote: 'fire',
            playerAction: 'nod',
            playerEmote: 'heart',
            stageFx: 'chef-flame',
            foley: 'flame',
          },
        ],
        options: [
          {
            label: '等猪神醒来，咱们四个开一桌全猪宴！',
            icon: '🍲',
            affinityDelta: 14,
            responseBeats: [
              {
                speaker: 'npc',
                text: '说得好！五条猪出甜品、猪咪调星露、我掌大勺，给即将远行的初印旅猪壮行——光想想锅气都要冒上天啦！',
                bubble: '主位留给你啦！',
                npcAction: 'cheer',
                npcEmote: 'heart',
                playerAction: 'cheer',
                playerEmote: 'star',
                stageFx: 'confetti',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '难怪猪神刚才还托我多加一勺桂花蜜！',
            icon: '🍯',
            affinityDelta: 12,
            responseBeats: [
              {
                speaker: 'npc',
                text: '哇哈哈我就知道！那老神仙嘴上说不贪吃，鼻子比谁都灵！火候我给他留着，随时开灶！',
                bubble: '哈哈，果然藏不住！',
                npcAction: 'laugh',
                npcEmote: 'sparkle',
                playerAction: 'nudge',
                playerEmote: 'music',
                stageFx: 'hearts',
                foley: 'affinity',
              },
            ],
          },
        ],
      },
    ],
    preBattle: {
      opening: '想要「火之猪印」的共鸣？挑个火候阶位，让我看看你经不经得起猛火爆炒！',
      introBeats: [
        {
          speaker: 'npc',
          text: '哟！要来后院灶台切磋？先热热锅——看我这手猛火架势！',
          bubble: '后院开灶啦！',
          npcAction: 'chef-flame',
          npcEmote: 'fire',
          playerAction: 'taunt',
          playerEmote: 'exclaim',
          stageFx: 'chef-flame',
          foley: 'flame',
        },
      ],
      options: [
        {
          label: '我可不是食材！接招吧大厨！',
          icon: '🔥',
          affinityDelta: 5,
          responseBeats: [
            {
              speaker: 'both',
              text: '「哈哈，进了后院灶台，谁是主菜可由不得你！」「看谁先把谁炒懵！」',
              bubble: '接招吧！！',
              npcAction: 'clash',
              npcEmote: 'fire',
              playerAction: 'clash',
              playerEmote: 'fire',
              stageFx: 'clash',
              foley: 'clash',
            },
          ],
        },
        {
          label: '打赢了要请我吃炭烤玉米！',
          icon: '🌽',
          affinityDelta: 6,
          responseBeats: [
            {
              speaker: 'npc',
              text: '一言为定！赢了我玉米管饱，输了帮我扇半小时炭火！走起！',
              bubble: '一言为定，走起！',
              npcAction: 'laugh',
              npcEmote: 'music',
              playerAction: 'cheer',
              playerEmote: 'star',
              stageFx: 'food-aroma',
              foley: 'cheer',
            },
          ],
        },
      ],
    },
    battleBubbles: {
      immune: ['就这点小火？帮我热锅呢！', '火免！这点温度刚好暖暖背！'],
      signature: ['猛火收汁！', '尝尝这根红蜡烛的火候！'],
      phase2: ['大火爆炒模式全开！准备收汁啦！', '锅气上来了，接好我的颠勺反震！'],
      lowHp: ['哎哟，锅铲差点飞了！加火加火！', '好家伙，反倒把大厨给炒了！'],
    },
    postBattle: {
      playerWin: '服了服了！今天这盘硬菜我认输，宵夜我请客！',
      playerLose: '哈哈，火候还差一点！记住别拿火系招式打大厨哦！',
    },
    postBattleScenes: {
      playerWin: [
        {
          speaker: 'npc',
          text: '哇哈哈，锅铲都快被你打飞啦！今天这盘硬菜我心服口服！',
          bubble: '大厨认输啦！',
          npcAction: 'laugh',
          npcEmote: 'sweat',
          playerAction: 'cheer',
          playerEmote: 'star',
          stageFx: 'confetti',
          foley: 'cheer',
        },
        {
          speaker: 'npc',
          text: '说话算数——回前院灶台，热腾腾的蜜汁炭烤玉米和桂花茶管够！',
          bubble: '宵夜我请客！',
          npcAction: 'nudge',
          npcEmote: 'heart',
          playerAction: 'spin',
          playerEmote: 'heart',
          stageFx: 'food-aroma',
          foley: 'affinity',
        },
      ],
      playerLose: [
        {
          speaker: 'npc',
          text: '哈哈，出锅咯！这把火候还是我更胜一筹！',
          bubble: '大火收汁成功！',
          npcAction: 'chef-flame',
          npcEmote: 'fire',
          playerAction: 'slump',
          playerEmote: 'dizzy',
          stageFx: 'chef-flame',
          foley: 'flame',
        },
        {
          speaker: 'npc',
          text: '别灰心！少踩火系技能区，看见我举盾逼近就赶紧闪开，下局你准能翻盘！',
          bubble: '吃口点心再来！',
          npcAction: 'nudge',
          npcEmote: 'music',
          playerAction: 'nod',
          playerEmote: 'fire',
          stageFx: 'hearts',
          foley: 'nudge',
        },
      ],
    },
  },
  {
    id: 'catpig',
    name: '猪咪',
    title: '星之执政 · 魔法猫猪',
    tagline: '星月魔法林的灵巧执政，守护「星之猪印」与天理秘辛，拥有 1.5s 幻影连闪与 1.6× 极速咏唱。',
    accent: '#b47cff',
    courtyardPos: { x: 1024, y: 296 },
    homeZone: 'glade',
    homePos: { x: 690, y: 404 },
    traits: {
      characterId: 'catpig',
      evadeLongCooldownFrames: 90,
      chargeSpeedMultiplier: 1.6,
    },
    traitBadges: ['1.5s 短 CD 幻影连闪', '二阶段链式双闪绕后', '1.6× 极速咏唱风筝'],
    counterTips: '她闪得极快：预判落点再放技能，用贴符与屏障反震逼她交闪，贴身抓收招空档！',
    idleLines: [
      '喵哼~ 追得上我的猫步再说吧。',
      '猪神像的星光……是不是亮起来了喵？',
      '你身后那只小猪蒙，身上有安眠星露的味道呢~',
      '安眠星露的事？嘘，绝对保密哦~',
    ],
    proximityLines: ['喵呜？旅猪和迷你小向导偷偷摸过来干嘛呀？', '想要星之猪印，不准突然摸我的魔法帽哦！', '星月占卜说你今天会带一只飞猪来呢~'],
    chat: {
      greeting: '喵呜？星轨早就告诉我，你会带着一只会飞的「小猪蒙」来找「星之猪印」啦——想切磋还是想偷摸魔法帽？',
      options: [
        { label: '胡须好可爱，摸一下！', reply: '哼，看在预言旅猪的份上只许摸一下哦！', affinityDelta: 8 },
        { label: '你的魔法帽里藏了什么？', reply: '藏了星之猪印和超快蓄力的秘诀——想见识的话去切磋呀！', affinityDelta: 6 },
      ],
    },
    episodes: [
      {
        id: 'catpig-blink',
        title: '会瞬移的魔法帽',
        minAffinity: 0,
        introBeats: [
          {
            speaker: 'npc',
            text: '喵哼~ 听说你一直好奇我的猫步为什么闪那么快？仔细盯紧我别眨眼哦！',
            bubble: '盯紧别眨眼哦~',
            npcAction: 'hop',
            npcEmote: 'sparkle',
            playerAction: 'lean-in',
            playerEmote: 'question',
            foley: 'hop',
          },
          {
            speaker: 'npc',
            text: '星尘幻影——喵呜！我在你背后呢，吓了一跳吧！',
            bubble: '喵呜！在背后哦！',
            npcAction: 'catpig-blink',
            npcEmote: 'music',
            playerAction: 'step-back',
            playerEmote: 'exclaim',
            stageFx: 'catpig-blink',
            foley: 'magic',
          },
        ],
        options: [
          {
            label: '趁她得意，轻轻摸一下猫胡须！',
            icon: '🐾',
            affinityDelta: 10,
            responseBeats: [
              {
                speaker: 'player',
                text: '抓到啦！嘿嘿，你的猫胡须毛茸茸的，手感也太好了吧！',
                bubble: '摸到胡须啦！',
                playerAction: 'nudge',
                playerEmote: 'heart',
                npcAction: 'shy',
                npcEmote: 'blush',
                stageFx: 'hearts',
                foley: 'nudge',
              },
              {
                speaker: 'npc',
                text: '呜喵？！不、不准趁机偷袭胡须！哼……看在熟人的份上，今天只许摸这一次哦！',
                bubble: '呜喵！只许这一次！',
                npcAction: 'shy',
                npcEmote: 'heart',
                playerAction: 'laugh',
                playerEmote: 'music',
                stageFx: 'hearts',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '和她原地比谁转圈闪得更快！',
            icon: '✨',
            affinityDelta: 8,
            responseBeats: [
              {
                speaker: 'player',
                text: '哼哼，我的滚轮二连闪也不是吃素的！看我原地陀螺转圈！',
                bubble: '看我的极速闪避！',
                playerAction: 'spin',
                playerEmote: 'star',
                npcAction: 'spin',
                npcEmote: 'sparkle',
                stageFx: 'sparks',
                foley: 'magic',
              },
              {
                speaker: 'npc',
                text: '喵哈哈，身法比我想象的灵活嘛！不过我的猫步可不会站着挨打喵！',
                bubble: '哈哈，身法不错喵！',
                npcAction: 'laugh',
                npcEmote: 'music',
                playerAction: 'nod',
                playerEmote: 'sparkle',
                stageFx: 'notes',
                foley: 'affinity',
              },
            ],
          },
        ],
      },
      {
        id: 'catpig-class',
        title: '星月魔法小课堂',
        minAffinity: 20,
        introBeats: [
          {
            speaker: 'npc',
            text: '今天的星月坩埚刚好熬好一锅「轻盈跳跳星露」，要不要跟我一起练练节奏猫步？',
            bubble: '一起练猫步吧喵~',
            npcAction: 'double-hop',
            npcEmote: 'music',
            playerAction: 'double-hop',
            playerEmote: 'sparkle',
            stageFx: 'notes',
            foley: 'magic',
          },
          {
            speaker: 'both',
            text: '「左跳一步、右转一圈、星光闪避！」「一、二、三——咦，感觉脚步真的变轻盈了！」',
            bubble: '左跳右转~ 咻！',
            npcAction: 'spin',
            npcEmote: 'star',
            playerAction: 'spin',
            playerEmote: 'heart',
            stageFx: 'confetti',
            foley: 'cheer',
          },
        ],
        options: [
          {
            label: '夸猪咪是全猪圈最厉害的魔法老师！',
            icon: '🌟',
            affinityDelta: 12,
            responseBeats: [
              {
                speaker: 'npc',
                text: '喵嘿嘿……嘴这么甜，魔法帽都要飘起来啦！以后每天都给你留最甜的星光糖！',
                bubble: '帽尖都要翘起来啦~',
                npcAction: 'cheer',
                npcEmote: 'heart',
                playerAction: 'nudge',
                playerEmote: 'heart',
                stageFx: 'hearts',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '好奇她帽子里是不是藏了小鱼干',
            icon: '🐟',
            affinityDelta: 10,
            responseBeats: [
              {
                speaker: 'npc',
                text: '才、才没有小鱼干呢！（连忙按住帽檐）……好吧，也就藏了三包，分你一包不许说出去喵！',
                bubble: '秘密！不许说出去！',
                npcAction: 'shy',
                npcEmote: 'blush',
                playerAction: 'laugh',
                playerEmote: 'music',
                stageFx: 'hearts',
                foley: 'nudge',
              },
            ],
          },
        ],
      },
      {
        id: 'catpig-pig-god',
        title: '安眠星露与预言之猪',
        minAffinity: 40,
        introBeats: [
          {
            speaker: 'npc',
            text: '嘘——凑近点听喵！其实当年往初代猪神桂花茶里滴了三滴安眠星露的，确实是我啦……只是没想到把神仙直接缩水成你身后那只贪吃小猪蒙了！',
            bubble: '不小心缩水成猪蒙了喵',
            npcAction: 'shy',
            npcEmote: 'blush',
            playerAction: 'step-back',
            playerEmote: 'exclaim',
            stageFx: 'catpig-blink',
            foley: 'magic',
          },
          {
            speaker: 'npc',
            text: '因为星象告诉我，若猪神一直独自扛着规则，迟早会寂寞到石化。所以我约了五条猪和厨神猪，把三神印藏进切磋里，专等那只「预言旅猪」降临！',
            bubble: '预言说的就是你喵！',
            npcAction: 'spin',
            npcEmote: 'star',
            playerAction: 'double-hop',
            playerEmote: 'sparkle',
            stageFx: 'notes',
            foley: 'oracle',
          },
        ],
        options: [
          {
            label: '怪不得你们三个一个比一个认真陪我练！',
            icon: '🌟',
            affinityDelta: 14,
            responseBeats: [
              {
                speaker: 'npc',
                text: '喵嘿嘿，那当然！你已经通过了群友村的星月考验——把我的祝福也带回初境神像吧，以后闯更远的疆域可别忘了回来看我喵！',
                bubble: '加油呀，初印旅猪！',
                npcAction: 'cheer',
                npcEmote: 'heart',
                playerAction: 'nudge',
                playerEmote: 'heart',
                stageFx: 'hearts',
                foley: 'affinity',
              },
            ],
          },
          {
            label: '哈哈，我不会向猪神告密的（收买我一包鱼干）',
            icon: '🐟',
            affinityDelta: 12,
            responseBeats: [
              {
                speaker: 'npc',
                text: '呜喵？！你学坏了！……拿去拿去，两包星光小鱼干封口，不许告诉广场上那个大嗓门神仙哦！',
                bubble: '两包鱼干封口喵！',
                npcAction: 'shy',
                npcEmote: 'blush',
                playerAction: 'laugh',
                playerEmote: 'music',
                stageFx: 'confetti',
                foley: 'nudge',
              },
            ],
          },
        ],
      },
    ],
    preBattle: {
      opening: '想共鸣「星之猪印」吗？选好阶位哦——先说好，我的幻影猫步可不好抓喵~',
      introBeats: [
        {
          speaker: 'npc',
          text: '喵哈哈，想抓到我的 1.5 秒幻影猫步？先看看能不能跟上我的残影吧！',
          bubble: '跟得上我的残影吗？',
          npcAction: 'catpig-blink',
          npcEmote: 'sparkle',
          playerAction: 'taunt',
          playerEmote: 'fire',
          stageFx: 'catpig-blink',
          foley: 'magic',
        },
      ],
      options: [
        {
          label: '看我贴身立回把你抓个正着！',
          icon: '🎯',
          affinityDelta: 5,
          responseBeats: [
            {
              speaker: 'both',
              text: '「喵哈哈，追得上再说吧！」「别跑，后院见！」',
              bubble: '追得上再说喵！',
              npcAction: 'clash',
              npcEmote: 'star',
              playerAction: 'clash',
              playerEmote: 'fire',
              stageFx: 'clash',
              foley: 'clash',
            },
          ],
        },
        {
          label: '不许一直缩在远处放风筝啊！',
          icon: '🪄',
          affinityDelta: 5,
          responseBeats: [
            {
              speaker: 'npc',
              text: '法师灵巧走位怎么能叫跑呢？靠近了我也会赏你一记小猫爪的喵！走吧！',
              bubble: '那叫灵巧走位喵！',
              npcAction: 'double-hop',
              npcEmote: 'music',
              playerAction: 'nod',
              playerEmote: 'sweat',
              stageFx: 'sparks',
              foley: 'magic',
            },
          ],
        },
      ],
    },
    battleBubbles: {
      signature: ['极速咏唱完成！', '靠近的话我可是会还击的喵！'],
      phase2: ['猫步连闪全开！抓不到我的喵~', '星月加速——从背后偷袭咯！'],
      lowHp: ['呜哇，被抓到尾巴了！', '好痛喵！不准再贴脸了！'],
    },
    postBattle: {
      playerWin: '呜……被你抓住了！你的基本功真扎实，下次我要闪得更快喵！',
      playerLose: '喵哈哈！抓不到我吧~ 预判落点再出招，别让我太轻松喵！',
    },
    postBattleScenes: {
      playerWin: [
        {
          speaker: 'npc',
          text: '呜喵……被你堵住落点抓个正着！我的魔法帽都差点歪掉啦！',
          bubble: '呜……被抓住了喵！',
          npcAction: 'shy',
          npcEmote: 'sweat',
          playerAction: 'cheer',
          playerEmote: 'star',
          stageFx: 'confetti',
          foley: 'cheer',
        },
        {
          speaker: 'npc',
          text: '你的基本功真的好扎实！好吧，摸两下胡须当作奖励，下次我一定闪得更帅气喵！',
          bubble: '奖励你摸摸胡须~',
          npcAction: 'nudge',
          npcEmote: 'heart',
          playerAction: 'nudge',
          playerEmote: 'heart',
          stageFx: 'hearts',
          foley: 'affinity',
        },
      ],
      playerLose: [
        {
          speaker: 'npc',
          text: '喵哈哈！完美风筝获胜！星月魔导士大胜利~',
          bubble: '抓不到我吧喵~',
          npcAction: 'spin',
          npcEmote: 'music',
          playerAction: 'slump',
          playerEmote: 'dizzy',
          stageFx: 'notes',
          foley: 'magic',
        },
        {
          speaker: 'npc',
          text: '悄悄告诉你个小窍门：预判我闪避的落点再放技能，或者拿屏障反震我哦！',
          bubble: '用贴符和盾抓我哦！',
          npcAction: 'hop',
          npcEmote: 'sparkle',
          playerAction: 'nod',
          playerEmote: 'fire',
          stageFx: 'sparks',
          foley: 'hop',
        },
      ],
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
  /** 1..3 阶进度（当前打通最高阶位，初始 0 表示未通关 1 阶）。 */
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
