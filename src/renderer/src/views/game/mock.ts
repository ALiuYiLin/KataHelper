/**
 * 对局助手 · 选人阶段（设计稿帧 FdsFG）里**确实没有数据源**的假数据。
 *
 * 选人会话、双方阵容、玩家名字/头像/段位、英雄名与图标、我的熟练度、推荐符文、
 * 推荐出装都已经换成真实 LCU / DDragon 数据（见 ./useChampSelect.ts）。
 * 剩下的几块 LCU、DDragon 与本地对局历史里都没有对应接口，只能保留设计稿文案。
 */

/** 设计稿 MatchStatus.Steps 的四个阶段（当前进行到第几步由 session.timer.phase 真实推导） */
export const PHASE_STEPS = ['禁用英雄', '选用英雄', '符文调整', '进入对局'] as const

/** 我的选择面板 Background（设计稿 Showcase 的渐变） */
// TODO(数据源): LCU / DDragon 都没有「英雄主题色」字段（champion-summary 只有 squarePortraitPath），
// 皮肤原画在 LCU 端口上而 index.html 的 CSP 只放行 DDragon 图片，先保留设计稿渐变。
export const SHOWCASE_GRADIENT = 'linear-gradient(160deg, #584179 0%, #1a2230 100%)'

/** 队列名与副标题（设计稿 MatchStatus 的左侧） */
// TODO(数据源): 队列 id 要 /lol-gameflow/v1/session 的 gameData.queue（不在选人时返回 404，
// 本机没进过选人状态、字段无法实测），大区名要 /lol-platform-config 或 configStore.platformId，
// 「队列中 N 位好友」要 /lol-chat/v1/friends。三样都拿到后再替换这段文案。
export const QUEUE_MOCK = {
  queue: '单双排位 · 征召模式',
  sub: '艾欧尼亚 · 队列中 2 位好友'
}

/** 阵容分析（己方五人伤害构成 + 三项能力） */
// TODO(数据源): LCU 与 DDragon 都没有阵容分析 / 伤害构成 / 控制与团战能力接口。
// 只能自己长期统计对局：/lol-match-history/v1/game-timelines/{gameId} 有分均经济与伤害，
// 但目前没有封装，也没有英雄定位评分表，先保留设计稿文案。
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

/** 对局预测（双方胜率条） */
// TODO(数据源): LCU 没有胜负预测接口。可用的原料是双方段位（v2/tiers，已接）
// 与双方近期战绩（products/lol/{puuid}/matches，敌人 puuid 常常是 obfuscated 拿不到），
// 也没有现成的胜率模型，先保留设计稿数值。
export const PREDICTION_MOCK = {
  sub: '基于近 30 日数据',
  blue: 54,
  red: 46,
  left: '蓝色方 略占优势',
  right: '红色方 46%'
}
