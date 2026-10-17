/**
 * 对局助手 · 选人阶段的展示模型。
 *
 * 这些类型都是「由真实 LCU 数据拼出来的展示行」，不是接口 DTO：
 * `ChampSelect*` 的字段全部可选（见 `types/lcu.ts` 的说明），缺字段时这里会降级成
 * 占位文案（如「未知玩家」「未定级」），组件拿到的一定是可直接渲染的值。
 */
import type { PartyAssignment } from './mock'
import type { PlayerSummary } from './playerSummary'

/** 英雄展示项（选人槽位 / 禁用槽位） */
export interface ChampView {
  id: number
  name: string
  initial: string
  /** 拿不到 DDragon 数据时为空串，Avatar 会用首字兜底 */
  icon?: string
}

/** 一名玩家的展示行 */
export interface PlayerView {
  key: string
  cellId: number
  name: string
  /** 本机召唤师 */
  me: boolean
  /** 单双排段位文案；批量段位拿不到就是「未定级」 */
  rank: string
  /** 灵活组排段位文案（设计稿玩家卡的第二行段位） */
  flexRank?: string
  /** 近期表现汇总（胜率 / KDA / Akari / 英雄池 / 近 5 局 / 近 3 局明细），来自 SGP 的 20 局 */
  summary?: PlayerSummary
  /** 卡片描边色：设计稿按开黑分组上色（小队 A 青 / B 蓝 / C 绿 / 无组默认） */
  strokeColor?: string
  /** 头像左上角徽标（设计稿是英雄等级；我们没有别人的熟练度就不显示） */
  levelBadge?: number
  /** 只有自己能从 summoner store 算出真实胜率；其他玩家没有数据源 */
  winRate?: string
  /** 选人顺序（右下角小圆圈） */
  order: number
  /** 分路（assignedPosition） */
  position?: string
  /** 已锁定/预选的英雄 */
  pick?: ChampView
  /** true = championId 已锁定，false = 只是预选（championPickIntent） */
  championLocked?: boolean
  /** 召唤师头像（profileIconId + DDragon） */
  profileIcon?: string
  /**
   * 开黑组队（v2：头像左上角 15×15 角标 + 整行组队色打底）。
   * `undefined` = 无标记（单排 / 未知玩家）。数据源见 ./mock.ts 顶部的 TODO。
   */
  party?: PartyAssignment
}

export interface TeamView {
  side: 'blue' | 'red'
  name: string
  badge: string
  players: PlayerView[]
  bans: ChampView[]
  /** 队伍 Head 的队均胜率（有近期数据的成员平均；没有数据就是 —） */
  avgWinRate?: string
  /** 队均 KDA */
  avgKda?: string
  /**
   * 队伍徽标（设计稿 Head 里的两个实底色块：开黑人数 + 队伍成色）。
   * `color` 是底色，深色文字（#0A0D13）由组件统一处理。
   */
  tags?: { text: string; color: string; soft?: boolean }[]
  /** 已禁用文案（设计稿 Head 右侧「已禁用 5 / 10」） */
  bansText?: string
}

/** 推荐符文的一行（设计稿是「主系 / 副系」两行） */
export interface RuneRowView {
  tree: string
  keystone: string
  icon: string
  color: string
}

/** 我的选择面板 */
export interface SpellView {
  /** LCU 的 spell1Id / spell2Id，0 表示还没同步 */
  id: number
  name: string
  icon?: string
  /** 拿不到真实图标时用的设计稿占位图标名 */
  fallback: string
}

export interface MyPickView {
  role: string
  champion?: ChampView
  subtitle: string
  mastery: string
  spells: SpellView[]
}

/**
 * 常用出装（**不是**推荐出装：LCU 没有推荐装数据，schema 里的 `/lol-item-sets` 是玩家自己的套装）。
 * 由「我自己近期该英雄的 item0..item5 出现次数」聚合，所以没玩过的英雄就是空的。
 */
export interface BuildView {
  items: { id: number; name: string }[]
  /** LCU items.json 的 priceTotal 求和 */
  price: number
  /** 参与统计的场次数 */
  sample: number
}

export type ImportStatus = 'idle' | 'loading' | 'done' | 'error'

export interface ImportState {
  status: ImportStatus
  message: string
}

/**
 * 阵容分析。设计稿这里是「己方五人伤害构成（物理 42% / 魔法 38% / 真实 20%）」与
 * 「控制能力 / 团战能力 / 分推压力」—— 这些**没有任何接口**（LCU 与 DDragon 都没有）。
 * 所以换成能从真实选人算出来的量：按 DDragon 的英雄定位统计物理/魔法倾向与职能人数，
 * 百分比就是人数占比。字段名沿用设计稿结构，模板不用改。
 */
export interface CompositionView {
  sub: string
  damage: { pct: string; label: string; width: number; color: string }[]
  metrics: { label: string; value: string; tone: string }[]
}

/**
 * 段位对比（设计稿的「对局预测」位）。
 * LCU 没有胜负预测接口，也没有胜率模型，所以**不编胜率**：只把双方真实平均段位做对比。
 */
export interface PredictionView {
  sub: string
  blue: number
  red: number
  left: string
  right: string
}

/** 选人会话的三种页面状态 + 首次读取中 */
export type PageStatus = 'loading' | 'active' | 'idle' | 'offline'
