/**
 * 对局助手 · 选人阶段（设计稿帧 FdsFG）的假数据。
 *
 * 项目里**没有**任何 champ-select / gameflow / lobby / perks 的封装，
 * 也没有 LCU 事件订阅，所以除了「英雄列表与图标」和「当前召唤师」之外，
 * 本页的选人状态全部是 mock。整页文案与数值照抄设计稿，只集中在这里，
 * 方便以后换成真实来源（LCU + WebSocket）。
 */

// TODO(数据源): 全部需要 LCU /lol-champ-select/v1/session + /lol-gameflow/v1/gameflow-phase
// 以及事件订阅（OnJsonApiEvent_lol-champ-select_v1_session），项目目前都没有实现。

/** 英雄引用：只存 DDragon 的 id 与设计稿里的中文名，真名/头像用 store 里的真实数据兜底 */
export interface ChampRef {
  id?: number
  name?: string
}

/** 队友 / 对手（设计稿里没有玩家头像，只有名字、段位、胜率、常用英雄和近 5 场状态） */
export interface MockPlayer {
  name: string
  /** 常用英雄（两个小方块） */
  mains: ChampRef[]
  rank?: string
  winRate?: string
  /** 己方自己 / 组队标签；设计稿里敌方第 2、3 位也有「组队」 */
  tag?: string
  /** true = 本机召唤师（名字会替换成真实数据） */
  me?: boolean
  /** 最近 5 场：true 胜 / false 负 */
  form: boolean[]
  pick?: ChampRef
  /** 选人顺序（PickSlot 右下角的小圆圈） */
  order: number
}

export interface MockTeam {
  name: string
  side: 'blue' | 'red'
  badge: string
  players: MockPlayer[]
  bans: ChampRef[]
}

/** 设计稿 MatchStatus.Steps 的四个阶段 */
export const PHASE_STEPS = ['禁用英雄', '选用英雄', '符文调整', '进入对局'] as const

/** 当前进行到第几步（下标）。设计稿里「禁用英雄」已完成 */
export const PHASE_ACTIVE_STEP = 1

/** 顶部状态条 + 右侧倒计时（设计稿：剩余 24 秒） */
export const QUEUE_MOCK = {
  queue: '单双排位 · 征召模式',
  sub: '艾欧尼亚 · 队列中 2 位好友',
  timerLabel: '剩余',
  timerValue: 24,
  timerUnit: '秒'
}

/** 顶栏阶段胶囊（设计稿 TopBar.PhaseChip） */
export const PHASE_CHIP_MOCK = '选人阶段进行中 · 剩余 24 秒'

/** 顶栏自动接受开关（自动接受需要 /lol-lobby 或 AutoAccept 实现，项目没有） */
export const AUTO_ACCEPT_MOCK = { label: '自动接受对局', on: true }

/** 双方阵容（顺序、名字、段位、胜率、常用英雄、近 5 场全部照抄设计稿） */
export const TEAMS_MOCK: MockTeam[] = [
  {
    name: '蓝色方',
    side: 'blue',
    badge: '己方',
    players: [
      {
        name: 'Hide on bush',
        me: true,
        pick: { name: '劫' },
        mains: [{ name: '劫' }, { name: '亚索' }],
        form: [true, true, false, true, true],
        order: 1
      },
      {
        name: 'Nightfall',
        tag: '组队',
        rank: '大师 · 128 LP',
        winRate: '胜率 54%',
        pick: { name: '李青' },
        mains: [{ name: '李青' }, { name: '赵信' }],
        form: [true, false, true, true, false],
        order: 2
      },
      {
        name: '小怪兽阿布',
        tag: '组队',
        rank: '铂金 I · 72 LP',
        winRate: '胜率 51%',
        mains: [{ name: '金克丝' }, { name: '薇恩' }],
        form: [false, true, true, false, true],
        order: 3
      },
      {
        name: 'RiftWalker',
        rank: '钻石 IV · 12 LP',
        winRate: '胜率 58%',
        mains: [{ name: '锤石' }, { name: '布隆' }],
        form: [true, true, true, false, false],
        order: 4
      },
      {
        name: '沉默的羔羊',
        rank: '黄金 III · 40 LP',
        winRate: '胜率 49%',
        mains: [{ name: '阿狸' }, { name: '佐伊' }],
        form: [false, false, true, true, false],
        order: 5
      }
    ],
    bans: [
      { id: 266, name: '亚托克斯' },
      { id: 145, name: '卡莎' },
      { id: 136, name: '奥瑞龙' },
      { id: 64, name: '盲僧' },
      { id: 157, name: '亚索' }
    ]
  },
  {
    name: '红色方',
    side: 'red',
    badge: '敌方',
    players: [
      {
        name: 'DarkPhoenix',
        rank: '钻石 I · 86 LP',
        winRate: '胜率 66%',
        mains: [{ name: '剑姬' }, { name: '雷克顿' }],
        form: [true, true, true, true, false],
        order: 1
      },
      {
        name: '一只小狐狸',
        tag: '组队',
        rank: '钻石 III · 22 LP',
        winRate: '胜率 55%',
        mains: [{ name: '阿狸' }, { name: '卡莎' }],
        form: [true, false, false, true, true],
        order: 2
      },
      {
        name: 'K1lljoy',
        tag: '组队',
        rank: '铂金 II · 5 LP',
        winRate: '胜率 52%',
        mains: [{ name: '盲僧' }, { name: '凯隐' }],
        form: [false, true, true, true, false],
        order: 3
      },
      {
        name: '月下独狼',
        rank: '大师 · 210 LP',
        winRate: '胜率 61%',
        mains: [{ name: '金克丝' }, { name: '艾希' }],
        form: [true, true, false, true, true],
        order: 4
      },
      {
        name: 'Seraphine',
        rank: '钻石 II · 61 LP',
        winRate: '胜率 57%',
        mains: [{ name: '锤石' }, { name: '蕾欧娜' }],
        form: [true, true, true, false, true],
        order: 5
      }
    ],
    bans: [
      { id: 222, name: '金克丝' },
      { id: 412, name: '锤石' },
      { id: 89, name: '蕾欧娜' },
      { id: 103, name: '阿狸' },
      { id: 64, name: '李青' }
    ]
  }
]

/** 右侧「我的选择」面板 */
export const MY_PICK_MOCK = {
  role: '中路',
  /** 设计稿里的主选英雄 */
  champion: { id: 238, name: '劫' } as ChampRef,
  /** 设计稿 Showcase 的背景是英雄主题色渐变，接真实数据前先写成色值 */
  showcase: 'linear-gradient(160deg, #584179 0%, #1a2230 100%)',
  subtitle: '影流之主 · 中路刺客',
  mastery: '熟练度 8 级 · 18 场 67% 胜率'
}

/**
 * 召唤师技能：设计稿只画了两个 34x34 的图标槽（第一个是金色闪电 = 闪现）。
 * LCU 没有选人阶段的技能数据，DDragon 的 summoner.json 要等连接后才有，
 * 这里不猜 spell id（猜错会拼出 404 图标），直接用图标占位。
 */
export const SPELLS_MOCK = [
  { name: '闪现', icon: 'zap', gold: true },
  { name: '点燃', icon: 'flame', gold: false }
]

/** 推荐符文（设计稿两条：主系 / 副系） */
export const RUNES_MOCK = [
  { tree: '主系 · 精密', keystone: '征服者', icon: 'flame', color: '#c89b3c' },
  { tree: '副系 · 主宰', keystone: '贪欲猎手', icon: 'droplet', color: '#b34ae0' }
]

/**
 * 推荐出装：设计稿里 6 个 40x40 的方块只有序号，没有图标。
 * 这里用 DDragon 真实的装备 id + getItemIconUrl() 渲染真图标，
 * 但「推荐哪件装备」本身是 mock（需要第三方出装数据源）。
 */
export const ITEMS_MOCK = {
  price: '总价 13,200',
  ids: [6692, 6694, 3153, 3071, 6333, 3026]
}

/** 阵容分析（己方五人伤害构成 + 三项能力，LCU 没有这些统计） */
export const COMPOSITION_MOCK = {
  sub: '己方五人伤害构成',
  damage: [
    { pct: '42%', label: '物理伤害', width: 27, color: 'var(--loss)' },
    { pct: '38%', label: '魔法伤害', width: 24, color: 'var(--blade-strong)' },
    { pct: '20%', label: '真实伤害', width: 13, color: 'var(--blade-gold)' }
  ],
  metrics: [
    { label: '控制能力', value: '强', tone: 'win' },
    { label: '团战能力', value: '均衡', tone: 'blade' },
    { label: '分推压力', value: '中等', tone: 'gold' }
  ]
}

/** 对局预测（需要第三方胜率模型，LCU 也没有） */
export const PREDICTION_MOCK = {
  sub: '基于近 30 日数据',
  blue: 54,
  red: 46,
  left: '蓝色方 略占优势',
  right: '红色方 46%'
}
