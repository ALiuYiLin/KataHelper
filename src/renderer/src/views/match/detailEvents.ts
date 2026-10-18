/**
 * 时间线事件流 → 对局详情「事件」列表。
 *
 * 原来这段（`rawEvents` / `eventTeam` / `eventText` / `eventRows`，约 110 行）写在
 * `useMatchDetail.ts` 里；抽成纯函数后可以直接单测，也让主文件聚焦在「组合」上。
 *
 * 口径（和拆分前逐字一致）：
 * - 多杀：同一击杀者 10 秒内的第 N 个人头（双杀 / 三杀 / 四杀 / 五杀）
 * - 团灭：25 秒窗口内把对面一队 5 人全部杀一遍
 * - 一血：第一个 `CHAMPION_KILL`
 * - `BUILDING_KILL` 的 `teamId` 是**被推**的一方，动手方是另一边
 */
import type { Participant } from '@renderer/types/match'
import type {
  EventActor,
  EventDamage,
  EventDamageGroup,
  EventDamageHit,
  EventRow,
  DamageSourceKind,
  GameTimeline,
  TimelineEvent
} from './types'
import type { SgpEvent } from '@renderer/types/sgp'
import {
  DRAGON_NAME,
  LANE_TYPE_NAME,
  MONSTER_NAME,
  TEAM_BLUE,
  TEAM_RED,
  TOWER_NAME,
  eventClock
} from './detailFormat'

export interface RawEvent {
  timestamp: number
  event: TimelineEvent
}

export interface EventBuildInput {
  raw: RawEvent[]
  participants: Participant[]
  /** participantId → teamId */
  teamIdOf: (participantId: number) => number
  /** participantId → 召唤师名 */
  nameOf: (participantId?: number) => string
  /** championId → 头像/首字（事件行里要显示击杀者与受害者头像） */
  championOf: (championId?: number) => { icon: string; initial: string } | null | undefined
  /**
   * SGP 的事件流（DETAILS 的 17 种事件）。
   * 只有它带 `victimDamageDealt/Received`（LCU 的时间线事件没有），
   * 所以「伤害明细」必须从这里合并；按 timestamp 对齐（两份都是同一局的毫秒时间）。
   */
  sgpEvents?: SgpEvent[]
}

/** 把时间线每帧里的事件摊平成一条按时间排序的列表 */
export function collectRawEvents(timeline: GameTimeline | null): RawEvent[] {
  const list: RawEvent[] = []
  for (const frame of timeline?.frames ?? []) {
    for (const event of frame.events ?? []) {
      list.push({ timestamp: event.timestamp ?? frame.timestamp ?? 0, event })
    }
  }
  return list.sort((a, b) => a.timestamp - b.timestamp)
}

/** BUILDING_KILL 的 teamId 是**被推**的一方，动手方是另一边 */
export function eventTeam(
  event: TimelineEvent,
  teamIdOf: (participantId: number) => number
): number {
  const byKiller = event.killerId ? teamIdOf(event.killerId) : 0
  if (byKiller) return byKiller
  if (event.type === 'BUILDING_KILL' && event.teamId) {
    return event.teamId === TEAM_BLUE ? TEAM_RED : TEAM_BLUE
  }
  return 0
}

export function eventText(
  event: TimelineEvent,
  firstBlood: boolean,
  dragonCount: number,
  nameOf: (participantId?: number) => string
): string {
  if (event.type === 'CHAMPION_KILL') {
    if (firstBlood && event.killerId) return `一血 · ${nameOf(event.killerId)}`
    if (event.killerId && event.victimId) {
      return `${nameOf(event.killerId)} 击杀了 ${nameOf(event.victimId)}`
    }
    return '击杀'
  }
  if (event.type === 'ELITE_MONSTER_KILL') {
    if (event.monsterType === 'DRAGON') {
      return `第 ${dragonCount} 条小龙 · ${DRAGON_NAME[event.monsterSubType ?? ''] ?? '元素亚龙'}`
    }
    return MONSTER_NAME[event.monsterType ?? ''] ?? '大型野怪'
  }
  if (event.type === 'BUILDING_KILL') {
    const lane = LANE_TYPE_NAME[event.laneType ?? ''] ?? ''
    if (event.buildingType === 'INHIBITOR_BUILDING') return `${lane}水晶被推`
    return `${lane}${TOWER_NAME[event.towerType ?? ''] ?? '防御塔'}被推`
  }
  return event.type
}

/** 事件列表（含多杀 / 团灭 / 一血标签与队伍配色） */
export function buildEventRows(input: EventBuildInput): EventRow[] {
  const { raw, participants, teamIdOf, nameOf, championOf } = input
  // participantId → championId（事件里只给 participantId，头像要自己映射）
  const championOfParticipant = new Map<number, number>()
  for (const participant of participants) {
    championOfParticipant.set(participant.participantId, participant.championId ?? 0)
  }
  const actorOf = (participantId?: number): EventActor | undefined => {
    const id = Number(participantId ?? 0)
    if (!id) return undefined
    const champion = championOf(championOfParticipant.get(id))
    return {
      participantId: id,
      name: nameOf(id),
      championIcon: champion?.icon ?? '',
      initial: champion?.initial ?? '?'
    }
  }
  const kindOf = (type: string): EventRow['kind'] => {
    if (type === 'CHAMPION_KILL') return 'kill'
    if (type === 'ELITE_MONSTER_KILL') return 'monster'
    if (type === 'BUILDING_KILL') return 'building'
    return 'other'
  }
  if (!raw.length) return []
  const firstBlood = raw.find((entry) => entry.event.type === 'CHAMPION_KILL')?.timestamp

  // 多杀 / 团灭只能靠事件流自己数（LCU 的 CHAMPION_KILL 不带「这是第几个人头」）
  const MULTI_KILL_MS = 10_000
  const ACE_MS = 25_000
  const MULTI_NAMES = ['', '', '双杀', '三杀', '四杀', '五杀']
  const teamOfParticipant = new Map<number, number>()
  for (const participant of participants) {
    teamOfParticipant.set(participant.participantId, participant.teamId)
  }
  const killIndexes: number[] = []
  raw.forEach((entry, index) => {
    if (entry.event.type === 'CHAMPION_KILL') killIndexes.push(index)
  })
  const tagsByIndex = new Map<number, string[]>()
  for (let i = 0; i < killIndexes.length; i++) {
    const index = killIndexes[i]
    const kill = raw[index]
    const killerId = Number(kill.event.killerId ?? 0)
    const victimId = Number(kill.event.victimId ?? 0)
    const tags: string[] = []

    // 连杀：同一个击杀者在 10 秒内的第 N 个人头
    let streak = 1
    for (let j = i - 1; j >= 0; j--) {
      const previous = raw[killIndexes[j]]
      if (kill.timestamp - previous.timestamp > MULTI_KILL_MS) break
      if (Number(previous.event.killerId ?? 0) === killerId) streak += 1
    }
    if (streak >= 2) tags.push(MULTI_NAMES[Math.min(streak, 5)] ?? `连杀 ${streak}`)

    // 团灭：25 秒窗口里把对面一队 5 个人全杀了一遍
    const victimTeam = teamOfParticipant.get(victimId)
    if (victimTeam) {
      const victims = new Set<number>()
      for (let j = i; j >= 0; j--) {
        const previous = raw[killIndexes[j]]
        if (kill.timestamp - previous.timestamp > ACE_MS) break
        const previousVictim = Number(previous.event.victimId ?? 0)
        if (teamOfParticipant.get(previousVictim) === victimTeam) victims.add(previousVictim)
      }
      if (victims.size >= 5) tags.push('团灭')
    }

    if (tags.length) tagsByIndex.set(index, tags)
  }

  /**
   * SGP 事件按 timestamp 建索引（同一 timestamp 取第一条）。
   * 只索引 CHAMPION_KILL —— 只有它们带 victimDamageDealt/Received。
   */
  const sgpKillByTime = new Map<number, SgpEvent>()
  for (const sgp of input.sgpEvents ?? []) {
    if (sgp.type !== 'CHAMPION_KILL') continue
    if (!sgpKillByTime.has(sgp.timestamp)) sgpKillByTime.set(sgp.timestamp, sgp)
  }

  /**
   * 把 SGP 的 victimDamageDealt/Received 整理成设计稿 f8EI4S 需要的结构：
   * - **按技能**聚合（participantId + spellName），每行带主伤害类型
   * - 再按参与者分组（组内伤害高的技能在前），组的总量算百分比
   */
  function damageOf(sgp: SgpEvent | undefined): EventDamage | undefined {
    if (!sgp) return undefined
    type RawPart = {
      participantId?: number
      physicalDamage?: number
      magicDamage?: number
      trueDamage?: number
      spellName?: string
      spellSlot?: number
      basic?: boolean
      name?: string
    }
    /** SGP 只给「名字」，来源类型要靠规则判断（实测规则见 DamageSourceKind 注释） */
    const classify = (part: RawPart): { kind: DamageSourceKind; itemId?: number } => {
      const spell = String(part.spellName ?? '')
      const unit = String(part.name ?? '')
      const slot = Number(part.spellSlot ?? NaN)
      // 1) 装备：spellName 就是「装备 id + active」（6631active = 挺进破坏者）
      const itemMatch = /^(\d+)active$/.exec(spell)
      if (itemMatch) return { kind: 'item', itemId: Number(itemMatch[1]) }
      // 2) 召唤师技能（惩戒的升级版前缀是 s5_，不是 summoner）
      if (spell.startsWith('summoner') || /^s5_summonersmite/i.test(spell)) return { kind: 'summoner' }
      // 2.5) 燃烧类增益（红 buff / 日炎斗篷）：实测 spellName 就是 `burning`，不属于英雄技能
      if (spell === 'burning') return { kind: 'other' }
      // 3) 非英雄单位：小兵 / 野怪 / 建筑（name 就是单位名）
      if (/^turret/i.test(unit) || /turret/i.test(spell)) return { kind: 'turret' }
      if (/^sru_(baron|herald|dragon|horde|gromp|blue|red|razorbeak|krug|wolf|scuttle|crab|sru)/i.test(unit) ||
          /^(sru_|baron|dragon|herald)/i.test(unit)) return { kind: 'monster' }
      if (/minion/i.test(unit) || /minion/i.test(spell)) return { kind: 'minion' }
      // 4) 普攻：basic 标记或攻击类槽位
      if (part.basic || slot === 63 || slot === 64 || slot === 65 || slot === 73) return { kind: 'basic' }
      // 5) 有 spellName 且不是英雄自身技能名的情况交给上层（能查到 DDragon 就是技能）
      if (spell) return { kind: 'ability' }
      // 6) 其余（多为装备/符文持续特效，SGP 不给名字）
      return { kind: 'other' }
    }
    const dealt = (sgp.victimDamageDealt as RawPart[] | undefined) ?? []
    const received = (sgp.victimDamageReceived as RawPart[] | undefined) ?? []

    const hitMap = new Map<string, EventDamageHit>()
    const absorb = (list: RawPart[]): void => {
      for (const part of list) {
        const participantId = Number(part.participantId ?? 0)
        if (!participantId) continue
        const physical = Number(part.physicalDamage ?? 0)
        const magic = Number(part.magicDamage ?? 0)
        const trueDamage = Number(part.trueDamage ?? 0)
        const total = physical + magic + trueDamage
        if (!total) continue
        const spellName = String(part.spellName ?? '').toLowerCase()
        const key = `${participantId}:${spellName}`
        const current = hitMap.get(key)
        if (current) {
          current.physical += physical
          current.magic += magic
          current.trueDamage += trueDamage
          current.total += total
        } else {
          const championId = Number(championOfParticipant.get(participantId) ?? 0)
          const champion = championOf(championId)
          hitMap.set(key, {
            participantId,
            championId,
            name: nameOf(participantId),
            championIcon: champion?.icon ?? '',
            spellName,
            slot: Number(part.spellSlot ?? NaN),
            basic: Boolean(part.basic),
            ...classify(part),
            sourceName: String(part.name ?? ''),
            physical,
            magic,
            trueDamage,
            total,
            type: 'physical'
          })
        }
      }
    }
    absorb(dealt)
    absorb(received)
    if (!hitMap.size) return undefined

    const hits = [...hitMap.values()].map((hit) => ({
      ...hit,
      // 主类型取三段里最大的那个（设计稿每行右侧有个彩色小圆点）
      type: (hit.physical >= hit.magic && hit.physical >= hit.trueDamage
        ? 'physical'
        : hit.magic >= hit.trueDamage
          ? 'magic'
          : 'true') as EventDamageHit['type']
    }))
    const total = hits.reduce((sum, hit) => sum + hit.total, 0)

    const groupMap = new Map<number, EventDamageGroup>()
    for (const hit of hits) {
      const group = groupMap.get(hit.participantId) ?? {
        participantId: hit.participantId,
        name: hit.name,
        championIcon: hit.championIcon,
        total: 0,
        percent: 0,
        hits: []
      }
      group.total += hit.total
      group.hits.push(hit)
      groupMap.set(hit.participantId, group)
    }
    const groups = [...groupMap.values()]
      .map((group) => ({
        ...group,
        percent: total ? Math.round((group.total / total) * 100) : 0,
        hits: [...group.hits].sort((a, b) => b.total - a.total)
      }))
      .sort((a, b) => b.total - a.total)

    return {
      total,
      physical: hits.reduce((sum, hit) => sum + hit.physical, 0),
      magic: hits.reduce((sum, hit) => sum + hit.magic, 0),
      trueDamage: hits.reduce((sum, hit) => sum + hit.trueDamage, 0),
      hits,
      groups
    }
  }

  let dragonCount = 0
  return raw.map((entry, index) => {
    const event = entry.event
    if (event.type === 'ELITE_MONSTER_KILL' && event.monsterType === 'DRAGON') dragonCount += 1
    const teamId = eventTeam(event, teamIdOf)
    const isFirstBlood = firstBlood !== undefined && entry.timestamp === firstBlood
    const isKill = event.type === 'CHAMPION_KILL'
    return {
      // 设计稿写的是 02:14:320（分:秒:毫秒）
      time: eventClock(entry.timestamp),
      kind: kindOf(event.type),
      text: eventText(event, isFirstBlood, dragonCount, nameOf),
      teamId,
      tone: teamId === TEAM_BLUE ? 'win' : teamId === TEAM_RED ? 'loss' : 'muted',
      objective: event.type !== 'CHAMPION_KILL' || isFirstBlood,
      tags: [...(isFirstBlood ? ['一血'] : []), ...(tagsByIndex.get(index) ?? [])],
      killer: isKill ? actorOf(event.killerId) : undefined,
      victim: isKill ? actorOf(event.victimId) : undefined,
      assists: isKill
        ? (event.assistingParticipantIds ?? [])
            .map((id) => actorOf(Number(id)))
            .filter((actor): actor is EventActor => Boolean(actor))
        : undefined,
      // 伤害明细只在击杀行上（数据来自 SGP，按 timestamp 对齐）
      damage: isKill ? damageOf(sgpKillByTime.get(entry.timestamp)) : undefined,
      // 三类事件都有 position（LCU 实测全非空）
      position: event.position
        ? { x: Number(event.position.x), y: Number(event.position.y) }
        : undefined
    }
  })
}
