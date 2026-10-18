/**
 * 对局详情的「时间线」数据：经济差曲线、5 种数据曲线、对线差。
 *
 * 从 `useMatchDetail.ts` 抽出来的第三层（原来约 200 行）。全部是**纯计算**：
 * 时间线帧 + 参与者列表进来，曲线 / 表格行出去，不碰 store。
 *
 * 数据来源分工（保持不变）：
 * - 金币 / 补刀 / 经验 → LCU `game-timelines` 的每分钟帧
 * - 已造成 / 已承受伤害 → 只有 SGP 的 `damageStats`（LCU 帧里没有伤害字段）
 */
import type { Participant, Player } from '@renderer/types/match'
import type {
  GameTimeline,
  GoldCurvePoint,
  MetricCurves,
  MetricPoint,
  PlayerMetricMap,
  TimelineFrame
} from './types'
import type { LaneRow, LaneSide } from './types'
import { LANE_DIFF_MS, LANE_LABEL, LANE_ORDER, TEAM_BLUE, TEAM_RED } from './detailFormat'

/** 队伍总金币曲线（蓝 / 红 / 差值） */
export function buildGoldCurve(
  timeline: GameTimeline | null,
  participants: Participant[]
): GoldCurvePoint[] {
  const frames = timeline?.frames ?? []
  const teamOf = new Map<number, number>()
  for (const item of participants) teamOf.set(item.participantId, item.teamId)
  return frames.map((frame) => {
    let blue = 0
    let red = 0
    for (const key of Object.keys(frame.participantFrames ?? {})) {
      const point = frame.participantFrames[key]
      const teamId = teamOf.get(Number(key))
      const gold = point?.totalGold ?? 0
      if (teamId === TEAM_RED) red += gold
      else blue += gold
    }
    return { minute: Math.round((frame.timestamp ?? 0) / 60000), blue, red, diff: blue - red }
  })
}

export interface MetricCurvesInput {
  timeline: GameTimeline | null
  participants: Participant[]
  /** SGP 的每分钟帧（拿不到时伤害两条曲线是空数组） */
  sgpFrames: {
    timestamp?: number
    participantFrames?: Record<string, unknown>
  }[]
}

/**
 * 时间线的 5 种数据类型：金币 / 补刀 / 经验 / 已造成英雄伤害 / 已承受伤害。
 * 前三种来自 LCU 每分钟帧；后两种只有 SGP 的 `damageStats` 有（累计值，所以单调上升）。
 */
export function buildMetricCurves(input: MetricCurvesInput): MetricCurves {
  const result: MetricCurves = {
    gold: [],
    cs: [],
    xp: [],
    damageDealt: [],
    damageTaken: []
  }

  const teamOf = new Map<number, number>()
  for (const participant of input.participants) {
    teamOf.set(participant.participantId, participant.teamId)
  }
  const indexOf = (participantId: number): number =>
    teamOf.get(participantId) === TEAM_BLUE ? 0 : 1

  // 每队人数（算「蓝/红队平均」用；大乱斗/自定义也可能不是 5 人，所以实测人数）
  const teamSize = { blue: 0, red: 0 }
  for (const participant of input.participants) {
    if (participant.teamId === TEAM_BLUE) teamSize.blue += 1
    else if (participant.teamId === TEAM_RED) teamSize.red += 1
  }
  const unitPush = (target: MetricPoint[], minute: number, sums: number[]): void => {
    target.push({
      minute,
      blue: Math.round(sums[0]),
      red: Math.round(sums[1]),
      diff: Math.round(sums[0] - sums[1]),
      // 设计稿 gSxRz 的「显示」里有蓝队平均 / 红队平均两条曲线
      blueAvg: teamSize.blue ? Math.round((sums[0] / teamSize.blue) * 10) / 10 : 0,
      redAvg: teamSize.red ? Math.round((sums[1] / teamSize.red) * 10) / 10 : 0
    })
  }
  const push = unitPush

  // 1) LCU 帧：金币 / 补刀 / 经验
  for (const frame of input.timeline?.frames ?? []) {
    const gold = [0, 0]
    const cs = [0, 0]
    const xp = [0, 0]
    for (const key of Object.keys(frame.participantFrames ?? {})) {
      const snapshot = frame.participantFrames[key]
      if (!snapshot) continue
      const index = indexOf(snapshot.participantId)
      gold[index] += snapshot.totalGold ?? 0
      cs[index] += (snapshot.minionsKilled ?? 0) + (snapshot.jungleMinionsKilled ?? 0)
      xp[index] += snapshot.xp ?? 0
    }
    const minute = Math.round((frame.timestamp ?? 0) / 60000)
    push(result.gold, minute, gold)
    push(result.cs, minute, cs)
    push(result.xp, minute, xp)
  }

  // 2) SGP 帧：每分钟伤害（累计值，所以曲线是单调上升的）
  for (const frame of input.sgpFrames) {
    const dealt = [0, 0]
    const taken = [0, 0]
    for (const [key, value] of Object.entries(frame.participantFrames ?? {})) {
      const participantId = Number(key)
      if (!participantId) continue
      const stats = (value as { damageStats?: Record<string, number> })?.damageStats
      if (!stats) continue
      const index = indexOf(participantId)
      dealt[index] += stats.totalDamageDoneToChampions ?? 0
      taken[index] += stats.totalDamageTaken ?? 0
    }
    const minute = Math.round((frame.timestamp ?? 0) / 60000)
    push(result.damageDealt, minute, dealt)
    push(result.damageTaken, minute, taken)
  }

  return result
}

/** 参与者的分路（LCU 的 timeline.lane + role → 设计稿的 5 个位置） */
export function positionOf(participant: Participant): string {
  const lane = (participant.timeline?.lane ?? '').toUpperCase()
  const role = (participant.timeline?.role ?? '').toUpperCase()
  if (lane === 'TOP') return 'TOP'
  if (lane === 'JUNGLE') return 'JUNGLE'
  if (lane === 'MIDDLE' || lane === 'MID') return 'MIDDLE'
  if (lane === 'UTILITY') return 'UTILITY'
  if (lane === 'BOTTOM' || lane === 'BOT') return role.includes('SUPPORT') ? 'UTILITY' : 'BOTTOM'
  return ''
}

/** 时间线里最接近指定时间点的那一帧（帧是整分钟快照，不是精确时刻） */
export function frameAt(timeline: GameTimeline | null, targetMs: number): TimelineFrame | null {
  const frames = timeline?.frames ?? []
  if (!frames.length) return null
  return frames.reduce((best, frame) =>
    Math.abs((frame.timestamp ?? 0) - targetMs) < Math.abs((best.timestamp ?? 0) - targetMs)
      ? frame
      : best
  )
}

/** 10 位玩家在主色系里的区分色（与设计稿的多选曲线同一套观感） */
const PLAYER_SERIES_COLORS = [
  '#35c08a',
  '#e05568',
  '#4c8dff',
  '#e8a93c',
  '#b34ae0',
  '#38bdf8',
  '#f472b6',
  '#a3e635',
  '#fb923c',
  '#22d3ee'
]

export interface PlayerSeriesInput {
  timeline: GameTimeline | null
  participants: Participant[]
  identityOf: (participantId: number) => Player | undefined
  championOf: (championId?: number) => { icon: string; initial: string } | null | undefined
}

/**
 * 每位玩家各自的指标序列（设计稿「玩家（可多选对比曲线）」的数据源）。
 * LCU 时间线帧里有每人每分钟的 totalGold / 补刀 / xp，所以金币·补刀·经验是真的；
 * 伤害两项 LCU 帧里没有，这里给空数组（与团队曲线同一口径）。
 */
export function buildPlayerMetricSeries(input: PlayerSeriesInput): PlayerMetricMap {
  const result: PlayerMetricMap = {
    gold: [],
    cs: [],
    xp: [],
    damageDealt: [],
    damageTaken: []
  }
  const participants = input.participants
  const frames = input.timeline?.frames ?? []
  if (!participants.length || !frames.length) return result

  participants.forEach((participant, index) => {
    const identity = input.identityOf(participant.participantId)
    const champion = input.championOf(participant.championId)
    const base = {
      participantId: participant.participantId,
      name: identity?.gameName || identity?.summonerName || '未知玩家',
      championIcon: champion?.icon ?? '',
      color: PLAYER_SERIES_COLORS[index % PLAYER_SERIES_COLORS.length]
    }
    const gold: { minute: number; value: number }[] = []
    const cs: { minute: number; value: number }[] = []
    const xp: { minute: number; value: number }[] = []
    for (const frame of frames) {
      const point = frame.participantFrames?.[String(participant.participantId)]
      if (!point) continue
      const minute = Math.round((frame.timestamp ?? 0) / 60000)
      gold.push({ minute, value: point.totalGold ?? 0 })
      cs.push({
        minute,
        value: (point.minionsKilled ?? 0) + (point.jungleMinionsKilled ?? 0)
      })
      xp.push({ minute, value: point.xp ?? 0 })
    }
    result.gold.push({ ...base, points: gold })
    result.cs.push({ ...base, points: cs })
    result.xp.push({ ...base, points: xp })
    result.damageDealt.push({ ...base, points: [] })
    result.damageTaken.push({ ...base, points: [] })
  })
  return result
}

export interface LaneRowsInput {
  participants: Participant[]
  timeline: GameTimeline | null
  myTeamId: number | undefined
  /** 只有召唤师峡谷有对线期 */
  laneSupported: boolean
  identityOf: (participantId: number) => Player | undefined
  championOf: (championId?: number) => { icon: string; initial: string } | null | undefined
  isMe: (participant: Participant) => boolean
  groupNumber: (value: number) => string
}

/** 设计稿的 5 个位置行，顺序固定 */
export function buildLaneRows(input: LaneRowsInput): LaneRow[] {
  const myTeam = input.myTeamId
  if (myTeam === undefined || !input.laneSupported) return []
  const enemyTeam = myTeam === TEAM_BLUE ? TEAM_RED : TEAM_BLUE
  const buckets = new Map<string, { mine?: Participant; enemy?: Participant }>()
  for (const participant of input.participants) {
    const position = positionOf(participant)
    if (!position) continue
    const bucket = buckets.get(position) ?? {}
    // 同一位置有多人（换线 / 双打野）时只取第一个进表，不猜
    if (participant.teamId === myTeam && !bucket.mine) bucket.mine = participant
    else if (participant.teamId === enemyTeam && !bucket.enemy) bucket.enemy = participant
    buckets.set(position, bucket)
  }

  const laneSide = (participant: Participant): LaneSide => {
    const identity = input.identityOf(participant.participantId)
    const champion = input.championOf(participant.championId)
    return {
      participantId: participant.participantId,
      name: identity?.gameName || identity?.summonerName || '未知玩家',
      championIcon: champion?.icon ?? '',
      initial: champion?.initial ?? '?'
    }
  }

  const frame = frameAt(input.timeline, LANE_DIFF_MS)
  const pointOf = (participant?: Participant): { gold: number; cs: number } | null => {
    if (!frame || !participant) return null
    const point = frame.participantFrames?.[String(participant.participantId)]
    if (!point) return null
    return {
      gold: point.totalGold ?? 0,
      cs: (point.minionsKilled ?? 0) + (point.jungleMinionsKilled ?? 0)
    }
  }
  /** 设计稿里经济差带千分位（+1,460），补刀差是纯数字（+12） */
  const signed = (value: number, grouped = false): string => {
    const text = grouped ? input.groupNumber(value) : String(value)
    return value > 0 ? `+${text}` : text
  }

  return LANE_ORDER.map((position) => {
    const bucket = buckets.get(position) ?? {}
    const minePoint = pointOf(bucket.mine)
    const enemyPoint = pointOf(bucket.enemy)
    const goldDiff = minePoint && enemyPoint ? minePoint.gold - enemyPoint.gold : null
    const csDiff = minePoint && enemyPoint ? minePoint.cs - enemyPoint.cs : null
    return {
      position: LANE_LABEL[position],
      mine: bucket.mine ? laneSide(bucket.mine) : null,
      enemy: bucket.enemy ? laneSide(bucket.enemy) : null,
      goldDiff,
      csDiff,
      goldText: goldDiff === null ? '—' : signed(goldDiff, true),
      csText: csDiff === null ? '—' : signed(csDiff),
      isMe: Boolean(bucket.mine && input.isMe(bucket.mine))
    }
  })
}
