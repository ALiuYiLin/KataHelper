/**
 * 对局详情页的数据层（设计稿帧 `i2bLtq` / `BHGgT`）。
 *
 * 全部真实数据来自这几个**只读 GET**：
 * - `getGameDetails<Game>(gameId)` → 全场 10 人（KDA / 补刀 / 6 件装备 + 饰品 / 召唤师技能 /
 *   符文 perk0..perk5 + perkPrimaryStyle + perkSubStyle / 伤害分项 / 视野 / 等级 / 经济）
 *   与双方 team 统计（`teams[].win` 实测是字符串 `"Win"` / `"Fail"`，不是布尔）
 * - `GET /lol-match-history/v1/game-timelines/{gameId}`（实测 21 局全部有数据）
 *   → 每分钟一帧：每人 totalGold / minionsKilled / level，以及事件
 *   （CHAMPION_KILL / ELITE_MONSTER_KILL / BUILDING_KILL）→ 经济差曲线、目标事件、对线差
 * - `GET /lol-ranked/v2/tiers?summonerIds=[…]` → 10 个人的段位
 * - `GET /lol-game-data/assets/v1/items.json` → 装备中文名与金币（图标仍走 DDragon）
 *
 * 拿不到的：技能加点 / 购买时间 / 评分与全服百分位 → 见 `mock.ts` 的 TODO(数据源)。
 */
import { computed, ref, watch, type Ref } from 'vue'
import {
  getBulkTiers,
  getGameDetails,
  getLcuItems,
  sgpGetGameDetails,
  sgpGetGameSummary
} from '@renderer/api'
import { MAX_BADGES, resolveBadge } from '@renderer/components/ui/badge'
import { getQueue, platforms } from '@renderer/constant'
import { getItemIconUrl, getSpellIconUrl, useGameStore } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
import { useConfigStore } from '@renderer/store/config'
import { useSummonerStore } from '@renderer/store/summoner'
import type { LcuItem } from '@renderer/types/lcu'
import type { Game, Participant, Player } from '@renderer/types/match'
import type { SgpEvent, SgpGameDetails } from '@renderer/types/sgp'
import { getChampionIconUrl, lcuGet, requestRaw } from '@renderer/utils'
import { useConnection } from '@renderer/utils/connection'
import {
  formatDuration,
  groupNumber,
  kdaRatio,
  kdaText,
  perMinute,
  timeAgo
} from '@renderer/utils/format'
import { rankLabel } from '@renderer/utils/rank'
import { PERCENTILE_NOTE_MOCK, RATING_MOCK } from './mock'
import { computeMatchAkariScores, type AkariScore } from './details-table/score'
import type {
  BuildRow,
  BuildStep,
  CompareRow,
  DamageSummary,
  DetailPlayer,
  EventRow,
  GameTimeline,
  GoldCurvePoint,
  LaneRow,
  LaneSide,
  MetricCurves,
  MetricPoint,
  MyPerformance,
  ReplayConfiguration,
  ReplayMetadata,
  RuneRow,
  RuneVisual,
  ScoreboardPlayer,
  TeamBlock,
  TimelineEvent,
  TimelineFrame
} from './types'

const TEAM_BLUE = 100
const TEAM_RED = 200
/** 召唤师峡谷；只有这张图有「对线期」 */
const SUMMONER_RIFT_MAP_ID = 11
/** 对线差口径：取时间线里最接近 15:00 的那一帧（帧是整分钟快照，不是精确 15:00） */
const LANE_DIFF_MS = 15 * 60 * 1000
/** 和 `getPRuneIconUrl` 同样的 DDragon 图片前缀；那个工具只覆盖 5 个符文系，
 *  基石/副系符文在 slots 里，所以这里自己按同样的 URL 规则拼。 */
const DDRAGON_RUNE_IMG = 'https://ddragon.leagueoflegends.com/cdn/img'

/** 符文系 -> tokens.css 颜色（设计稿用的是字面量） */
const RUNE_STYLE_TONE: Record<number, string> = {
  8000: 'var(--badge-gold-bg)', // 精密
  8100: 'var(--badge-purple-bg)', // 主宰
  8200: 'var(--badge-blue-bg)', // 巫术
  8300: 'var(--badge-green-bg)', // 坚决
  8400: 'var(--party-2-bg)' // 启迪
}

/** LCU 的 `division` 是数字（1-4），`rankLabel` 要罗马数字 */
const ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }

const LANE_ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
const LANE_LABEL: Record<string, string> = {
  TOP: '上单',
  JUNGLE: '打野',
  MIDDLE: '中路',
  BOTTOM: '下路',
  UTILITY: '辅助'
}

const DRAGON_NAME: Record<string, string> = {
  AIR_DRAGON: '云霄',
  FIRE_DRAGON: '炼狱',
  EARTH_DRAGON: '山脉',
  WATER_DRAGON: '海洋',
  HEXTECH_DRAGON: '海克斯科技',
  CHEMTECH_DRAGON: '炼金科技',
  ELDER_DRAGON: '远古'
}

const MONSTER_NAME: Record<string, string> = {
  BARON_NASHOR: '大龙 · 男爵',
  RIFTHERALD: '峡谷先锋',
  HORDE: '虚空巢虫',
  VILEMAW: '卑鄙之喉'
}

const TOWER_NAME: Record<string, string> = {
  OUTER_TURRET: '一塔',
  INNER_TURRET: '二塔',
  BASE_TURRET: '高地塔',
  NEXUS_TURRET: '门牙塔'
}

const LANE_TYPE_NAME: Record<string, string> = {
  TOP_LANE: '上路',
  MID_LANE: '中路',
  BOT_LANE: '下路'
}

/** 装备表只拉一次（870 条），组件卸载不清 */
let itemCache: LcuItem[] | null = null

/** 32400 -> "32.4K"（设计稿里伤害/经济都用一位小数的 K） */
function formatDamage(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`
  return String(value)
}

/** 等级/事件时间戳 -> "3:12" */
function clock(ms: number): string {
  return formatDuration(Math.round(ms / 1000))
}

/** 设计稿文案是「32 分 14 秒」，和 formatDuration 的 "32:14" 不同，这里单独拼 */
function durationCn(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)} 分 ${total % 60} 秒`
}

/** "16.20.824.8524" -> "16.20" */
function versionLabel(version?: string): string {
  if (!version) return ''
  return version.split('.').slice(0, 2).join('.')
}

// 返回的是一堆 Ref/Computed + 动作，逐个写返回类型收益不大（和 store/config.ts、utils/connection.ts 一致）
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useMatchDetail(gameId: Ref<number>) {
  const championStore = useChampionStore()
  const gameStore = useGameStore()
  const configStore = useConfigStore()
  const summoner = useSummonerStore()
  /** 只用来判断「已经连上了吗」——首屏的触发条件是页面的 useConnectedEffect */
  const { connected } = useConnection()

  const game = ref<Game | null>(null)
  const timeline = ref<GameTimeline | null>(null)
  const loading = ref(true)
  const error = ref('')
  const rankBySummonerId = ref<Map<number, string>>(new Map())
  const items = ref<LcuItem[]>(itemCache ?? [])

  /* ------------------------------------------------------------- 基础查询 */

  const participants = computed<Participant[]>(() => game.value?.participants ?? [])

  const allIdentities = computed(() => game.value?.participantIdentities ?? [])

  function identityOf(participantId: number): Player | undefined {
    return allIdentities.value.find((item) => item.participantId === participantId)?.player
  }

  function nameOf(participantId?: number): string {
    if (!participantId) return '未知玩家'
    const player = identityOf(participantId)
    return player?.gameName || player?.summonerName || '未知玩家'
  }

  function teamIdOf(participantId: number): number {
    return participants.value.find((item) => item.participantId === participantId)?.teamId ?? 0
  }

  /** DDragon 里查英雄；查不到返回 null（不要拼出 undefined.png） */
  function championOf(championId?: number): { name: string; icon: string; initial: string } | null {
    if (!championId) return null
    const champions = (championStore.champions ?? {}) as Record<
      string,
      { key: string; name: string }
    >
    const hit = Object.values(champions).find((item) => String(item.key) === String(championId))
    if (!hit) return null
    return { name: hit.name, icon: getChampionIconUrl(championId), initial: hit.name.slice(0, 1) }
  }

  function csOf(participant: Participant): number {
    const stats = participant.stats
    return (stats?.totalMinionsKilled ?? 0) + (stats?.neutralMinionsKilled ?? 0)
  }

  function teamMembers(teamId: number): Participant[] {
    return participants.value.filter((item) => item.teamId === teamId)
  }

  function teamKills(teamId: number): number {
    return teamMembers(teamId).reduce((sum, item) => sum + (item.stats?.kills ?? 0), 0)
  }

  /**
   * 一支队伍的「对英雄伤害」三项之和（物理 + 魔法 + 真实）。
   * 「伤害构成」的总计与「队伍伤害」的 A 侧都用它，保证两个数是同一个口径。
   */
  function teamDamage(teamId: number): number {
    return teamMembers(teamId).reduce(
      (sum, item) =>
        sum +
        (item.stats?.physicalDamageDealtToChampions ?? 0) +
        (item.stats?.magicDamageDealtToChampions ?? 0) +
        (item.stats?.trueDamageDealtToChampions ?? 0),
      0
    )
  }

  /** 实测 `teams[].win` 是字符串 `"Win"` / `"Fail"` */
  function teamWin(teamId: number): boolean {
    const team = (game.value?.teams ?? []).find((item) => item.teamId === teamId)
    if (team) return String(team.win).toLowerCase() === 'win'
    return teamMembers(teamId).some((item) => item.stats?.win)
  }

  function teamStat(
    teamId: number,
    key:
      | 'dragonKills'
      | 'baronKills'
      | 'towerKills'
      | 'riftHeraldKills'
      | 'inhibitorKills'
      | 'hordeKills'
  ): number {
    return (game.value?.teams ?? []).find((item) => item.teamId === teamId)?.[key] ?? 0
  }

  /** 首条战略点文案（设计稿概览的「先拿：防御塔 · 巨龙」）；没记录时是空串 */
  function firstObjectivesText(teamId: number): string {
    const team = (game.value?.teams ?? []).find((item) => item.teamId === teamId)
    if (!team) return ''
    const names: string[] = []
    if (team.firstBlood) names.push('一血')
    if (team.firstTower) names.push('防御塔')
    if (team.firstInhibitor) names.push('水晶')
    if (team.firstBaron) names.push('大龙')
    // 接口里就是拼错的 `firstDargon`
    if (team.firstDargon) names.push('巨龙')
    return names.length ? `先拿：${names.join(' · ')}` : ''
  }

  function teamGold(teamId: number): number {
    return teamMembers(teamId).reduce((sum, item) => sum + (item.stats?.goldEarned ?? 0), 0)
  }

  function participationOf(participant: Participant): number {
    const kills = teamKills(participant.teamId)
    if (!kills) return 0
    const involved = (participant.stats?.kills ?? 0) + (participant.stats?.assists ?? 0)
    return Math.round((involved / kills) * 100)
  }

  /* ------------------------------------------------------------------ 符文 */

  const runeIndex = computed<Map<number, { name: string; icon: string; styleId: number }>>(() => {
    const map = new Map<number, { name: string; icon: string; styleId: number }>()
    for (const style of gameStore.pRunes ?? []) {
      map.set(style.id, { name: style.name, icon: style.icon, styleId: style.id })
      for (const slot of style.slots ?? []) {
        for (const rune of slot.runes ?? []) {
          map.set(rune.id, { name: rune.name, icon: rune.icon, styleId: style.id })
        }
      }
    }
    return map
  })

  function runeVisual(perkId?: number): RuneVisual | null {
    if (!perkId) return null
    const hit = runeIndex.value.get(perkId)
    if (!hit) return null
    return {
      name: hit.name,
      icon: `${DDRAGON_RUNE_IMG}/${hit.icon}`,
      tone: RUNE_STYLE_TONE[hit.styleId] ?? 'var(--bg-elevated)'
    }
  }

  function runeNames(stats?: Participant['stats']): string {
    const ids = [stats?.perk0, stats?.perk1, stats?.perk2, stats?.perk3, stats?.perk4, stats?.perk5]
    return ids
      .filter((id): id is number => Boolean(id))
      .map((id) => runeIndex.value.get(id)?.name ?? '')
      .filter((name) => name)
      .join(' · ')
  }

  /* ------------------------------------------------------------ 我 / 队伍 */

  const me = computed<Participant | undefined>(() => {
    const puuid = summoner.profile?.puuid
    if (!puuid) return undefined
    const identity = allIdentities.value.find((item) => item.player?.puuid === puuid)
    if (!identity) return undefined
    return participants.value.find((item) => item.participantId === identity.participantId)
  })

  const myTeamId = computed<number | undefined>(() => me.value?.teamId)

  const enemyTeamId = computed<number | undefined>(() => {
    const mine = myTeamId.value
    if (mine === undefined) return undefined
    return mine === TEAM_BLUE ? TEAM_RED : TEAM_BLUE
  })

  function isMe(participant: Participant): boolean {
    return participant.participantId === me.value?.participantId
  }

  function rankOf(player?: Player): string {
    const id = player?.summonerId
    if (!id) return '—'
    return rankBySummonerId.value.get(id) ?? '—'
  }

  /* ----------------------------------------------------------- 战绩标签 */

  /**
   * 标签全部**真算**（都来自这一局的 stats）：
   * - MVP：LCU 没有官方 MVP 字段（`totalPlayerScore` / `totalScoreRank` 实测恒为 0），
   *   这里用「击杀 3 分 + 助攻 1.2 分 - 死亡 1.5 分 + 伤害/2000 + 视野/20 + 补刀/50」
   *   的启发式评分，只在胜方里选（算法在注释里写清，不假装是官方 MVP）。
   * - 双杀/三杀/四杀/五杀：`stats.doubleKills` 等真实字段。
   * - 单杀xN：从总击杀里扣掉多杀占用的人头（kills - 2*双杀 - 3*三杀 - 4*四杀 - 5*五杀）。
   * - 最高伤害 / 最高承伤 / 最高治疗 / 最高补刀 / 最高参团：全场 10 人里取最大（并列都给）。
   * - 完美KDA：0 死亡。
   * 「最高护盾」设计稿里有，但 LCU 对局数据没有护盾字段，所以不做（不编）。
   */
  const badgeLabels = computed<Map<number, string[]>>(() => {
    const list = participants.value
    const result = new Map<number, string[]>()
    if (!list.length) return result

    const damageOf = (item: Participant): number => item.stats?.totalDamageDealtToChampions ?? 0
    const maxDamage = Math.max(0, ...list.map(damageOf))
    const maxTaken = Math.max(0, ...list.map((item) => item.stats?.totalDamageTaken ?? 0))
    const maxHeal = Math.max(0, ...list.map((item) => item.stats?.totalHeal ?? 0))
    const maxCs = Math.max(0, ...list.map(csOf))
    const maxParticipation = Math.max(0, ...list.map(participationOf))

    const winTeam = (game.value?.teams ?? []).find(
      (item) => String(item.win).toLowerCase() === 'win'
    )?.teamId
    const pool = winTeam ? list.filter((item) => item.teamId === winTeam) : list
    const score = (item: Participant): number => {
      const stats = item.stats
      return (
        (stats?.kills ?? 0) * 3 +
        (stats?.assists ?? 0) * 1.2 -
        (stats?.deaths ?? 0) * 1.5 +
        damageOf(item) / 2000 +
        (stats?.visionScore ?? 0) / 20 +
        csOf(item) / 50
      )
    }
    const mvp = pool.reduce((best, item) => (score(item) > score(best) ? item : best), pool[0])

    for (const item of list) {
      const stats = item.stats
      const labels: string[] = []
      if (item.participantId === mvp?.participantId) labels.push('MVP')

      const penta = stats?.pentaKills ?? 0
      const quadra = stats?.quadraKills ?? 0
      const triple = stats?.tripleKills ?? 0
      const double = stats?.doubleKills ?? 0
      if (penta > 0) labels.push(`五杀x${penta}`)
      else if (quadra > 0) labels.push(`四杀x${quadra}`)
      else if (triple > 0) labels.push(`三杀x${triple}`)
      else if (double > 0) labels.push(`双杀x${double}`)

      const singles = (stats?.kills ?? 0) - (double * 2 + triple * 3 + quadra * 4 + penta * 5)
      if (singles > 0) labels.push(`单杀x${singles}`)

      if (maxDamage > 0 && damageOf(item) === maxDamage) labels.push('最高伤害')
      if (maxTaken > 0 && (stats?.totalDamageTaken ?? 0) === maxTaken) labels.push('最高承伤')
      if (maxHeal > 0 && (stats?.totalHeal ?? 0) === maxHeal) labels.push('最高治疗')
      if (maxCs > 0 && csOf(item) === maxCs) labels.push('最高补刀')
      if (maxParticipation > 0 && participationOf(item) === maxParticipation)
        labels.push('最高参团')
      if ((stats?.deaths ?? 0) === 0) labels.push('完美KDA')

      result.set(item.participantId, labels.slice(0, MAX_BADGES))
    }
    return result
  })

  /* ------------------------------------------------------------- 记分板 */

  function toScoreboardPlayer(
    participant: Participant,
    maxDamage: number,
    maxDamageTaken: number
  ): ScoreboardPlayer {
    const stats = participant.stats
    const identity = identityOf(participant.participantId)
    const champion = championOf(participant.championId)
    const damage = stats?.totalDamageDealtToChampions ?? 0
    const damageTaken = stats?.totalDamageTaken ?? 0
    const cs = csOf(participant)
    const gold = stats?.goldEarned ?? 0
    const duration = game.value?.gameDuration ?? 0
    const badges = badgeLabels.value.get(participant.participantId) ?? []
    return {
      participantId: participant.participantId,
      puuid: identity?.puuid ?? '',
      teamId: participant.teamId,
      isMe: isMe(participant),
      name: identity?.gameName || identity?.summonerName || '未知玩家',
      championId: participant.championId,
      championName: champion?.name ?? '',
      championIcon: champion?.icon ?? '',
      initial: champion?.initial ?? '?',
      level: stats?.champLevel ?? 0,
      spellIcons: [getSpellIconUrl(participant.spell1Id), getSpellIconUrl(participant.spell2Id)],
      primaryRune: runeVisual(stats?.perkPrimaryStyle),
      keystoneRune: runeVisual(stats?.perk0),
      subRune: runeVisual(stats?.perkSubStyle),
      rank: rankOf(identity),
      badges: badges.map((label) => {
        const style = resolveBadge(label)
        return {
          label,
          icon: style.icon,
          background: style.background,
          color: style.color,
          iconColor: style.iconColor
        }
      }),
      kda: kdaText(stats?.kills, stats?.deaths, stats?.assists),
      participation: participationOf(participant),
      damage,
      damageText: formatDamage(damage),
      damagePercent: maxDamage ? (damage / maxDamage) * 100 : 0,
      damageTaken,
      damageTakenText: formatDamage(damageTaken),
      damageTakenPercent: maxDamageTaken ? (damageTaken / maxDamageTaken) * 100 : 0,
      gold,
      goldText: formatDamage(gold),
      goldPerMin: `${perMinute(gold, duration).toFixed(0)}/分`,
      cs,
      csPerMin: `${perMinute(cs, game.value?.gameDuration ?? 0).toFixed(1)}/分`,
      vision: stats?.visionScore ?? 0,
      items: [
        stats?.item0,
        stats?.item1,
        stats?.item2,
        stats?.item3,
        stats?.item4,
        stats?.item5
      ].map((id) => (id ? getItemIconUrl(id) : null)),
      trinket: stats?.item6 ? getItemIconUrl(stats.item6) : null
    }
  }

  const teams = computed<TeamBlock[]>(() => {
    const list = participants.value
    if (!list.length) return []
    const maxDamage = Math.max(
      0,
      ...list.map((item) => item.stats?.totalDamageDealtToChampions ?? 0)
    )
    const maxDamageTaken = Math.max(0, ...list.map((item) => item.stats?.totalDamageTaken ?? 0))
    return [TEAM_BLUE, TEAM_RED].map((teamId) => {
      const members = teamMembers(teamId)
      const gold = members.reduce((sum, item) => sum + (item.stats?.goldEarned ?? 0), 0)
      const team = (game.value?.teams ?? []).find((item) => item.teamId === teamId)
      const deaths = members.reduce((sum, item) => sum + (item.stats?.deaths ?? 0), 0)
      const assists = members.reduce((sum, item) => sum + (item.stats?.assists ?? 0), 0)
      return {
        teamId,
        name: teamId === TEAM_BLUE ? '蓝色方' : '红色方',
        win: teamWin(teamId),
        kills: teamKills(teamId),
        deaths,
        assists,
        gold,
        goldText: formatDamage(gold),
        towerKills: teamStat(teamId, 'towerKills'),
        // 顺序对齐设计稿：塔 / 水晶 / 小龙 / 大龙 / 巢虫 / 先锋
        objectives: [
          { icon: 'castle', label: '防御塔', count: teamStat(teamId, 'towerKills') },
          { icon: 'gem', label: '水晶', count: teamStat(teamId, 'inhibitorKills') },
          { icon: 'flame', label: '小龙', count: teamStat(teamId, 'dragonKills') },
          { icon: 'crown', label: '大龙', count: teamStat(teamId, 'baronKills') },
          { icon: 'bug', label: '虚空巢虫', count: teamStat(teamId, 'hordeKills') },
          { icon: 'shield', label: '峡谷先锋', count: teamStat(teamId, 'riftHeraldKills') }
        ],
        firstText: firstObjectivesText(teamId),
        bans: (team?.bans ?? []).map((ban) => {
          const hit = championOf(ban.championId)
          return {
            championId: ban.championId,
            name: hit?.name ?? '',
            icon: hit?.icon ?? ''
          }
        }),
        players: members.map((item) => toScoreboardPlayer(item, maxDamage, maxDamageTaken))
      }
    })
  })

  /* --------------------------------------------------------------- 头部 */

  const header = computed(() => {
    const detail = game.value
    const myTeam = myTeamId.value
    const queue = detail ? getQueue(detail.queueId) : undefined
    const platform =
      platforms.find((item) => item.platformId === detail?.platformId)?.platformName ||
      configStore.platformName.value ||
      '未知大区'
    const blue = teams.value.find((item) => item.teamId === TEAM_BLUE)
    const red = teams.value.find((item) => item.teamId === TEAM_RED)
    return {
      /** null = 判不出我方阵营（没有 puuid），这时不显示胜负胶囊 */
      win: myTeam === undefined ? null : teamWin(myTeam),
      queueLabel: queue?.description ?? queue?.tag ?? '未知模式',
      platformName: platform,
      durationText: durationCn(detail?.gameDuration ?? 0),
      timeAgoText: timeAgo(
        detail?.gameCreationDate ? Date.parse(detail.gameCreationDate) : detail?.gameCreation
      ),
      versionText: versionLabel(detail?.gameVersion),
      kills: [blue?.kills ?? 0, red?.kills ?? 0],
      goldText: [formatDamage(blue?.gold ?? 0), formatDamage(red?.gold ?? 0)],
      towers: [blue?.towerKills ?? 0, red?.towerKills ?? 0]
    }
  })

  /* ------------------------------------------------------ 经济差曲线（真） */

  const goldCurve = computed<GoldCurvePoint[]>(() => {
    const frames = timeline.value?.frames ?? []
    const teamOf = new Map<number, number>()
    for (const item of participants.value) teamOf.set(item.participantId, item.teamId)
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
  })

  const hasTimeline = computed(() => (timeline.value?.frames?.length ?? 0) > 0)

  /** 只有召唤师峡谷有对线期 */
  const laneSupported = computed(() => game.value?.mapId === SUMMONER_RIFT_MAP_ID)

  /* ------------------------------------------------------ 伤害构成（真） */

  const damageSummary = computed<DamageSummary>(() => {
    const myTeam = myTeamId.value
    const members = myTeam === undefined ? [] : teamMembers(myTeam)
    const sumOf = (
      key:
        | 'physicalDamageDealtToChampions'
        | 'magicDamageDealtToChampions'
        | 'trueDamageDealtToChampions'
    ): number => members.reduce((sum, item) => sum + (item.stats?.[key] ?? 0), 0)
    const rows: { label: string; value: number; tone: string }[] = [
      { label: '物理伤害', value: sumOf('physicalDamageDealtToChampions'), tone: 'var(--loss)' },
      {
        label: '魔法伤害',
        value: sumOf('magicDamageDealtToChampions'),
        tone: 'var(--badge-triple-bg)'
      },
      { label: '真实伤害', value: sumOf('trueDamageDealtToChampions'), tone: 'var(--blade-gold)' }
    ]
    const total = rows.reduce((sum, row) => sum + row.value, 0)
    // 队伍伤害的两端用同样的三项之和，这样卡片里的「总计」和「队伍伤害」的 A 侧是同一个数
    const enemyTotal = enemyTeamId.value === undefined ? 0 : teamDamage(enemyTeamId.value)
    const both = total + enemyTotal || 1
    return {
      totalText: formatDamage(total),
      parts: rows.map((row) => ({
        label: row.label,
        percent: total ? Math.round((row.value / total) * 100) : 0,
        text: formatDamage(row.value),
        tone: row.tone
      })),
      mineText: formatDamage(total),
      theirsText: formatDamage(enemyTotal),
      minePercent: (total / both) * 100
    }
  })

  /* ------------------------------------------------------ 我的表现（真） */

  const myPerformance = computed<MyPerformance>(() => {
    const participant = me.value
    const stats = participant?.stats
    const myTeam = myTeamId.value
    const members = myTeam === undefined ? [] : teamMembers(myTeam)
    const mine = stats?.totalDamageDealtToChampions ?? 0
    const teamTotal = members.reduce(
      (sum, item) => sum + (item.stats?.totalDamageDealtToChampions ?? 0),
      0
    )
    const share = teamTotal ? Math.round((mine / teamTotal) * 100) : 0
    const rank =
      1 + members.filter((item) => (item.stats?.totalDamageDealtToChampions ?? 0) > mine).length
    const cs = participant ? csOf(participant) : 0
    return {
      // TODO(数据源): 评分没有接口（totalPlayerScore 实测恒为 0），见 mock.ts
      rating: RATING_MOCK,
      sharePercent: share,
      damageRank: rank,
      kda: kdaText(stats?.kills, stats?.deaths, stats?.assists),
      kdaRatio: kdaRatio(stats?.kills, stats?.deaths, stats?.assists).toFixed(2),
      participation: participant ? participationOf(participant) : 0,
      vision: stats?.visionScore ?? 0,
      cs,
      csPerMin: `${perMinute(cs, game.value?.gameDuration ?? 0).toFixed(1)}/分`,
      // 前半句真算，后半句 → TODO(数据源): 没有全服/同位置百分位统计
      note: `伤害占比 ${share}% · 全队第 ${rank} · ${PERCENTILE_NOTE_MOCK}`
    }
  })

  /* ---------------------------------------------------- 队伍数据对比（真） */

  const teamCompare = computed<CompareRow[]>(() => {
    const rows: { label: string; a: number; b: number; text?: (value: number) => string }[] = [
      { label: '击杀', a: teamKills(TEAM_BLUE), b: teamKills(TEAM_RED) },
      { label: '经济', a: teamGold(TEAM_BLUE), b: teamGold(TEAM_RED), text: formatDamage },
      {
        label: '防御塔',
        a: teamStat(TEAM_BLUE, 'towerKills'),
        b: teamStat(TEAM_RED, 'towerKills')
      },
      {
        label: '小龙',
        a: teamStat(TEAM_BLUE, 'dragonKills'),
        b: teamStat(TEAM_RED, 'dragonKills')
      },
      { label: '大龙', a: teamStat(TEAM_BLUE, 'baronKills'), b: teamStat(TEAM_RED, 'baronKills') },
      {
        label: '峡谷先锋',
        a: teamStat(TEAM_BLUE, 'riftHeraldKills'),
        b: teamStat(TEAM_RED, 'riftHeraldKills')
      }
    ]
    return rows.map((row) => {
      const total = row.a + row.b
      const format = row.text ?? ((value: number) => String(value))
      return {
        label: row.label,
        aText: format(row.a),
        bText: format(row.b),
        aPercent: total ? (row.a / total) * 100 : 0,
        bPercent: total ? (row.b / total) * 100 : 0
      }
    })
  })

  /* -------------------------------------------------- 目标与事件（真） */

  const rawEvents = computed<{ timestamp: number; event: TimelineEvent }[]>(() => {
    const list: { timestamp: number; event: TimelineEvent }[] = []
    for (const frame of timeline.value?.frames ?? []) {
      for (const event of frame.events ?? []) {
        list.push({ timestamp: event.timestamp ?? frame.timestamp ?? 0, event })
      }
    }
    return list.sort((a, b) => a.timestamp - b.timestamp)
  })

  /** BUILDING_KILL 的 teamId 是**被推**的一方，动手方是另一边 */
  function eventTeam(event: TimelineEvent): number {
    const byKiller = event.killerId ? teamIdOf(event.killerId) : 0
    if (byKiller) return byKiller
    if (event.type === 'BUILDING_KILL' && event.teamId) {
      return event.teamId === TEAM_BLUE ? TEAM_RED : TEAM_BLUE
    }
    return 0
  }

  function eventText(event: TimelineEvent, firstBlood: boolean, dragonCount: number): string {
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

  const eventRows = computed<EventRow[]>(() => {
    const raw = rawEvents.value
    if (!raw.length) return []
    const firstBlood = raw.find((entry) => entry.event.type === 'CHAMPION_KILL')?.timestamp

    // 多杀 / 团灭只能靠事件流自己数（LCU 的 CHAMPION_KILL 不带「这是第几个人头」）
    const MULTI_KILL_MS = 10_000
    const ACE_MS = 25_000
    const MULTI_NAMES = ['', '', '双杀', '三杀', '四杀', '五杀']
    const teamOfParticipant = new Map<number, number>()
    for (const participant of participants.value) {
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

    let dragonCount = 0
    return raw.map((entry, index) => {
      const event = entry.event
      if (event.type === 'ELITE_MONSTER_KILL' && event.monsterType === 'DRAGON') dragonCount += 1
      const teamId = eventTeam(event)
      const isFirstBlood = firstBlood !== undefined && entry.timestamp === firstBlood
      return {
        time: clock(entry.timestamp),
        text: eventText(event, isFirstBlood, dragonCount),
        teamId,
        tone: teamId === TEAM_BLUE ? 'win' : teamId === TEAM_RED ? 'loss' : 'muted',
        objective: event.type !== 'CHAMPION_KILL' || isFirstBlood,
        tags: [...(isFirstBlood ? ['一血'] : []), ...(tagsByIndex.get(index) ?? [])]
      }
    })
  })

  /** 概览卡只列目标事件（一血 + 中立资源 + 推塔），和设计稿一致 */
  const objectiveEvents = computed(() => eventRows.value.filter((row) => row.objective).slice(0, 6))

  /** 设计稿头部写的「18 个事件」= 这一局时间线里的全部事件 */
  const eventCount = computed(() => eventRows.value.length)

  /* ------------------------------------------------------ 对线差（真，近似） */

  function positionOf(participant: Participant): string {
    const lane = (participant.timeline?.lane ?? '').toUpperCase()
    const role = (participant.timeline?.role ?? '').toUpperCase()
    if (lane === 'TOP') return 'TOP'
    if (lane === 'JUNGLE') return 'JUNGLE'
    if (lane === 'MIDDLE' || lane === 'MID') return 'MIDDLE'
    if (lane === 'UTILITY') return 'UTILITY'
    if (lane === 'BOTTOM' || lane === 'BOT') return role.includes('SUPPORT') ? 'UTILITY' : 'BOTTOM'
    return ''
  }

  const frameAt15 = computed<TimelineFrame | null>(() => {
    const frames = timeline.value?.frames ?? []
    if (!frames.length) return null
    return frames.reduce((best, frame) =>
      Math.abs((frame.timestamp ?? 0) - LANE_DIFF_MS) <
      Math.abs((best.timestamp ?? 0) - LANE_DIFF_MS)
        ? frame
        : best
    )
  })

  function laneSide(participant: Participant): LaneSide {
    const identity = identityOf(participant.participantId)
    const champion = championOf(participant.championId)
    return {
      participantId: participant.participantId,
      name: identity?.gameName || identity?.summonerName || '未知玩家',
      championIcon: champion?.icon ?? '',
      initial: champion?.initial ?? '?'
    }
  }

  /** 设计稿的 5 个位置行，顺序固定 */
  const laneRows = computed<LaneRow[]>(() => {
    const myTeam = myTeamId.value
    if (myTeam === undefined || !laneSupported.value) return []
    const enemyTeam = myTeam === TEAM_BLUE ? TEAM_RED : TEAM_BLUE
    const buckets = new Map<string, { mine?: Participant; enemy?: Participant }>()
    for (const participant of participants.value) {
      const position = positionOf(participant)
      if (!position) continue
      const bucket = buckets.get(position) ?? {}
      // 同一位置有多人（换线 / 双打野）时只取第一个进表，不猜
      if (participant.teamId === myTeam && !bucket.mine) bucket.mine = participant
      else if (participant.teamId === enemyTeam && !bucket.enemy) bucket.enemy = participant
      buckets.set(position, bucket)
    }
    const frame = frameAt15.value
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
      const text = grouped ? groupNumber(value) : String(value)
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
        isMe: Boolean(bucket.mine && isMe(bucket.mine))
      }
    })
  })

  /* ------------------------------------------------- SGP 详情（技能加点 / 出装） */
  /*
   * 技能加点顺序（SKILL_LEVEL_UP）与购买时间（ITEM_PURCHASED）**LCU 给不出来**，
   * 只有 SGP 的 `DETAILS` 有。单局 DETAILS 约 0.8~1.2 MB，所以**按需加载**：
   * 只有打开「构建」/「详尽」tab 时才拉（见 `loadSgp`）。
   */

  const sgpDetail = ref<SgpGameDetails | null>(null)
  const sgpLoading = ref(false)
  const sgpError = ref('')
  /** 拉到没有（构建 tab / 时间线的伤害曲线都看这个） */
  const sgpReady = computed(() => Boolean(sgpDetail.value))

  /**
   * SGP 的 **SUMMARY**（一局约 100~550 KB）：`challenges`（121 项）/ `missions` / `PlayerBehavior`
   * 这些只有它带，「详尽」表的 200 多项大部分靠它。
   * 注意别和 DETAILS 搞混：DETAILS 才有 SKILL_LEVEL_UP / ITEM_PURCHASED / 每分钟伤害。
   */
  const sgpSummary = ref<{ json: { participants: Record<string, unknown>[] } } | null>(null)
  const sgpSummaryLoading = ref(false)

  async function loadSgpSummary(): Promise<void> {
    if (sgpSummary.value || sgpSummaryLoading.value) return
    const id = gameId.value
    if (!id) return
    sgpSummaryLoading.value = true
    try {
      const result = await sgpGetGameSummary<{ json: { participants: Record<string, unknown>[] } }>(
        id
      )
      if (result.status === 200 && result.data?.json?.participants?.length) {
        sgpSummary.value = result.data
      }
    } catch {
      // 拉不到就算了：详尽表只用 LCU 的 stats，缺的字段显示 —
    } finally {
      sgpSummaryLoading.value = false
    }
  }

  async function loadSgp(): Promise<void> {
    if (sgpDetail.value || sgpLoading.value) return
    const id = gameId.value
    if (!id) return
    sgpLoading.value = true
    sgpError.value = ''
    try {
      const result = await sgpGetGameDetails<SgpGameDetails>(id)
      if (result.status === 200 && result.data?.json?.frames?.length) {
        sgpDetail.value = result.data
      } else {
        sgpError.value =
          result.error ||
          `SGP 没有这一局的详情（HTTP ${result.status}）—— 老对局或跨区对局可能不在 SGP 里`
      }
    } catch (error) {
      sgpError.value = (error as Error).message
    } finally {
      sgpLoading.value = false
    }
  }

  /** 所有帧的事件按时间摊平（实测一局 1000+ 个） */
  const sgpEvents = computed<SgpEvent[]>(() => {
    const frames = sgpDetail.value?.json?.frames ?? []
    const list: SgpEvent[] = []
    for (const frame of frames) {
      for (const event of frame.events ?? []) list.push(event)
    }
    return list.sort((a, b) => a.timestamp - b.timestamp)
  })

  const SKILL_KEYS = ['Q', 'W', 'E', 'R']

  /** 每人 1 级到满级的技能顺序，如 `['Q','W','E','R',...]` */
  const skillOrders = computed<Map<number, string[]>>(() => {
    const map = new Map<number, string[]>()
    for (const event of sgpEvents.value) {
      if (event.type !== 'SKILL_LEVEL_UP') continue
      const participantId = Number(event.participantId)
      const slot = Number(event.skillSlot)
      if (!participantId || slot < 1 || slot > 4) continue
      const list = map.get(participantId) ?? []
      list.push(SKILL_KEYS[slot - 1])
      map.set(participantId, list)
    }
    return map
  })

  /**
   * 「先满顺序」：按每个技能**最后一次加点**的时间排序，如 `Q › W › R › E`。
   * 设计稿 head 上的 `R › Q › E › W · 15 级满` 就是这个（后面的「N 级满」= 技能点总数）。
   */
  const skillMaxOrder = computed<Map<number, string>>(() => {
    const map = new Map<number, string>()
    for (const [participantId, order] of skillOrders.value) {
      const lastIndex = new Map<string, number>()
      order.forEach((key, index) => lastIndex.set(key, index))
      const keys = [...lastIndex.keys()].sort(
        (a, b) => (lastIndex.get(a) ?? 0) - (lastIndex.get(b) ?? 0)
      )
      map.set(participantId, keys.join(' › '))
    }
    return map
  })

  /** `${participantId}:${itemId}` → 最后一次购买时间（毫秒） */
  const purchaseTimes = computed<Map<string, number>>(() => {
    const map = new Map<string, number>()
    for (const event of sgpEvents.value) {
      if (event.type !== 'ITEM_PURCHASED') continue
      const participantId = Number(event.participantId)
      const itemId = Number(event.itemId)
      if (!participantId || !itemId) continue
      // 同一个 id 可能买多次（卖掉再买），取最后一次
      map.set(`${participantId}:${itemId}`, event.timestamp)
    }
    return map
  })

  /** 每人 6 件成品 + 饰品的购买顺序（构建 tab 的「装备购买顺序」） */
  const buildSteps = computed<Map<number, BuildStep[]>>(() => {
    const map = new Map<number, BuildStep[]>()
    for (const participant of participants.value) {
      const stats = participant.stats
      if (!stats) continue
      const steps: BuildStep[] = []
      const ids = [stats.item0, stats.item1, stats.item2, stats.item3, stats.item4, stats.item5]
      ids.forEach((id, index) => {
        if (!id) return
        const at = purchaseTimes.value.get(`${participant.participantId}:${id}`)
        steps.push({
          key: `${id}-${index}`,
          itemId: id,
          icon: getItemIconUrl(id),
          name: itemById.value.get(id)?.name ?? `装备 #${id}`,
          gold: itemById.value.get(id)?.priceTotal ?? 0,
          time: at ? formatDuration(at / 1000) : '—',
          order: at ?? Number.MAX_SAFE_INTEGER,
          isTrinket: false
        })
      })
      if (stats.item6) {
        const at = purchaseTimes.value.get(`${participant.participantId}:${stats.item6}`)
        steps.push({
          key: `${stats.item6}-trinket`,
          itemId: stats.item6,
          icon: getItemIconUrl(stats.item6),
          name: itemById.value.get(stats.item6)?.name ?? `装备 #${stats.item6}`,
          gold: itemById.value.get(stats.item6)?.priceTotal ?? 0,
          // 饰品是开局直接给的，通常没有 ITEM_PURCHASED 事件
          time: at ? formatDuration(at / 1000) : '起始',
          order: at ?? Number.MAX_SAFE_INTEGER,
          isTrinket: true
        })
      }
      // 按真实购买时间排；没有时间的（SGP 没拉到）保持原顺序放在最后
      steps.sort((a, b) => a.order - b.order)
      map.set(participant.participantId, steps)
    }
    return map
  })

  /* ------------------------------------------------- 时间线的 5 种数据类型 */
  /*
   * 设计稿 `gSxRz` 的右侧「数据类型」：金币 / 补刀 / 经验 / 已造成英雄伤害 / 已承受伤害。
   * 前三种来自 LCU `game-timelines` 的每分钟帧；后两种**只有 SGP 的 `damageStats` 有**
   * （LCU 的帧里根本没有伤害字段），所以 SGP 没拉到之前这两条是空数组。
   */

  const metricCurves = computed<MetricCurves>(() => {
    const result: MetricCurves = {
      gold: [],
      cs: [],
      xp: [],
      damageDealt: [],
      damageTaken: []
    }

    const teamOf = new Map<number, number>()
    for (const participant of participants.value) {
      teamOf.set(participant.participantId, participant.teamId)
    }
    const indexOf = (participantId: number): number =>
      teamOf.get(participantId) === TEAM_BLUE ? 0 : 1

    const push = (target: MetricPoint[], minute: number, sums: number[]): void => {
      target.push({
        minute,
        blue: Math.round(sums[0]),
        red: Math.round(sums[1]),
        diff: Math.round(sums[0] - sums[1])
      })
    }

    // 1) LCU 帧：金币 / 补刀 / 经验
    for (const frame of timeline.value?.frames ?? []) {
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
    for (const frame of sgpDetail.value?.json?.frames ?? []) {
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
  })

  /* ------------------------------------------------ 详尽 tab 的一行行数据 */
  /*
   * 设计稿 `ILtsw`：一张「统计项（共 N 项 · M 组）」的宽表，左边是统计项名，右边 10 列是玩家。
   * 取值优先级：LCU `participants[].stats`（对局详情，字段最全且和这一局严格一致）
   * → SGP participant（含 `challenges` 子对象，LCU 没有的字段从这儿补）。
   */

  const akariScores = computed<Map<string, AkariScore>>(() => {
    const detail = game.value
    if (!detail?.participants?.length) return new Map()
    return computeMatchAkariScores({
      participants: detail.participants,
      participantIdentities: detail.participantIdentities ?? [],
      gameDuration: detail.gameDuration ?? 0
    })
  })

  const detailPlayers = computed<DetailPlayer[]>(() => {
    const sgpByPuuid = new Map<string, Record<string, unknown>>()
    // 优先用 SUMMARY（带 challenges/missions/PlayerBehavior），没有就退回 DETAILS
    const sgpParticipants =
      sgpSummary.value?.json?.participants ??
      (sgpDetail.value?.json?.participants as unknown as Record<string, unknown>[] | undefined) ??
      []
    for (const participant of sgpParticipants) {
      const record = participant as unknown as Record<string, unknown>
      sgpByPuuid.set(String(record.puuid ?? ''), record)
    }

    return participants.value.map((participant) => {
      const identity = identityOf(participant.participantId)
      const puuid = identity?.puuid ?? ''
      const champion = championOf(participant.championId)
      const sgp = sgpByPuuid.get(puuid)
      const sgpChallenges = (sgp?.challenges ?? {}) as Record<string, unknown>
      const sgpMissions = (sgp?.missions ?? {}) as Record<string, unknown>
      const sgpBehavior = (sgp?.PlayerBehavior ?? {}) as Record<string, unknown>
      const stats = (participant.stats ?? {}) as unknown as Record<string, unknown>
      // 顺序：SGP 的杂项 → LCU stats（对局详情，两者重名时以 LCU 为准）
      const values: Record<string, unknown> = {
        ...sgpChallenges,
        ...sgpMissions,
        ...sgpBehavior,
        ...(sgp ?? {}),
        ...stats
      }

      // 我们自己补的字段
      const damage = Number(stats.totalDamageDealtToChampions ?? 0)
      const gold = Number(stats.goldEarned ?? 0)
      values.damageGoldEfficiency = gold > 0 ? damage / gold : 0
      const score = akariScores.value.get(puuid)
      if (score) {
        values.akariScore = score.total
        values.akariKdaScore = score.kdaScore
        values.akariWinRateScore = score.winRateScore
        values.akariDmgScore = score.dmgScore
        values.akariDmgTakenScore = score.dmgTakenScore
        values.akariHealingScore = score.healingScore
        values.akariCsScore = score.csScore
        values.akariGoldScore = score.goldScore
        values.akariParticipationScore = score.participationScore
        values.akariVisionScore = score.visionScore
      }

      return {
        participantId: participant.participantId,
        puuid,
        name: identity?.gameName || identity?.summonerName || '未知玩家',
        championIcon: champion?.icon ?? '',
        initial: champion?.initial ?? '?',
        values
      }
    })
  })

  /* ------------------------------------------------------- 出装顺序（真 + mock 时间） */

  const itemById = computed<Map<number, LcuItem>>(() => {
    const map = new Map<number, LcuItem>()
    for (const item of items.value) map.set(item.id, item)
    return map
  })

  const buildRows = computed<BuildRow[]>(() => {
    const participant = me.value
    const stats = participant?.stats
    if (!stats || !participant) return []
    const slots = [stats.item0, stats.item1, stats.item2, stats.item3, stats.item4, stats.item5]
    const rows: BuildRow[] = []
    slots.forEach((id, index) => {
      if (!id) return
      const item = itemById.value.get(id)
      // 购买时间来自 SGP 的 ITEM_PURCHASED（LCU 时间轴里没有）；还没拉到就显示 —
      const at = purchaseTimes.value.get(`${participant.participantId}:${id}`)
      rows.push({
        key: `${id}-${index}`,
        time: at ? formatDuration(at / 1000) : '—',
        icon: getItemIconUrl(id),
        // 装备名/金币是真的（LCU items.json）；拿不到就退回 id
        name: item?.name ?? `装备 #${id}`,
        gold: item?.priceTotal ?? 0,
        isTrinket: false
      })
    })
    if (stats.item6) {
      const trinket = itemById.value.get(stats.item6)
      const at = purchaseTimes.value.get(`${participant.participantId}:${stats.item6}`)
      rows.push({
        key: `${stats.item6}-trinket`,
        time: at ? formatDuration(at / 1000) : '—',
        icon: getItemIconUrl(stats.item6),
        name: trinket?.name ?? `装备 #${stats.item6}`,
        gold: trinket?.priceTotal ?? 0,
        isTrinket: true
      })
    }
    return rows
  })

  const buildTotalText = computed(() => {
    // 设计稿的「总价」是 6 件装备之和（不含饰品）
    const total = buildRows.value
      .filter((row) => !row.isTrinket)
      .reduce((sum, row) => sum + row.gold, 0)
    return groupNumber(total)
  })

  /* --------------------------------------------------- 符文配置（真） */

  const runeRows = computed<RuneRow[]>(() =>
    participants.value.map((participant) => {
      const identity = identityOf(participant.participantId)
      const champion = championOf(participant.championId)
      const stats = participant.stats
      return {
        participantId: participant.participantId,
        isMe: isMe(participant),
        name: identity?.gameName || identity?.summonerName || '未知玩家',
        championIcon: champion?.icon ?? '',
        initial: champion?.initial ?? '?',
        primary: runeVisual(stats?.perkPrimaryStyle),
        keystone: runeVisual(stats?.perk0),
        sub: runeVisual(stats?.perkSubStyle),
        detail: runeNames(stats)
      }
    })
  )

  /* ------------------------------------------------------------- 回放 */

  const replayBusy = ref(false)
  const replayMessage = ref('')
  const replayTone = ref<'muted' | 'win' | 'loss'>('muted')

  function replayFail(message: string): void {
    replayMessage.value = message
    replayTone.value = 'loss'
  }

  function replayOk(message: string): void {
    replayMessage.value = message
    replayTone.value = 'win'
  }

  /**
   * 「查看重播」：先**只读**确认这一局到底能不能播（客户端开关 + 回放元数据），
   * 拿不到就明确说原因，不假装能播。
   *
   * 确认通过后调 `POST /lol-replays/v1/rofls/{gameId}/watch`（用户主动点击触发的唯一一次非 GET）。
   * 这个 body 的 DTO（`LolReplaysReplayContextData`）没有字段定义，实测只确认了路径存在，
   * 所以失败时把 LCU 的状态码/原因原样显示出来。
   */
  async function playReplay(): Promise<void> {
    const id = gameId.value
    if (!id || replayBusy.value) return
    replayBusy.value = true
    replayMessage.value = ''
    try {
      const config = await lcuGet<ReplayConfiguration>('/lol-replays/v1/configuration')
      if (!config.ok || !config.data) {
        replayFail(`读取回放配置失败（HTTP ${config.status}）`)
        return
      }
      if (!config.data.isReplaysEnabled) {
        replayFail('客户端没有启用回放功能')
        return
      }
      if (!config.data.isReplaysForMatchHistoryEnabled) {
        replayFail('客户端「对局记录回放」是关闭的')
        return
      }
      if (config.data.isPlayingReplay) {
        replayFail('客户端正在播放另一个回放')
        return
      }
      const metadata = await lcuGet<ReplayMetadata>(`/lol-replays/v1/metadata/${id}`)
      if (!metadata.ok || !metadata.data) {
        replayFail(`这一局没有回放记录（HTTP ${metadata.status}）`)
        return
      }
      const state = metadata.data.state ?? ''
      if (state === 'lost') {
        replayFail('这一局的回放已经过期，客户端不再保留')
        return
      }
      if (state === 'incompatible') {
        replayFail('这一局的回放与当前客户端版本不兼容')
        return
      }
      const result = await requestRaw({
        url: `/lol-replays/v1/rofls/${id}/watch`,
        method: 'post',
        data: {}
      })
      if (result.status >= 200 && result.status < 300) {
        replayOk(
          state === 'download' ? '已交给客户端下载并播放这一局回放' : '已交给客户端播放这一局回放'
        )
        return
      }
      replayFail(`启动回放失败：HTTP ${result.status}${result.error ? ` · ${result.error}` : ''}`)
    } catch (err) {
      replayFail(err instanceof Error ? err.message : String(err))
    } finally {
      replayBusy.value = false
    }
  }

  /* ------------------------------------------------------------- 加载 */

  async function fetchRanks(detail: Game): Promise<Map<number, string>> {
    const map = new Map<number, string>()
    const ids = (detail.participantIdentities ?? [])
      .map((identity) => identity.player?.summonerId)
      .filter((value): value is number => Boolean(value))
    if (!ids.length) return map
    const rows = await getBulkTiers(ids, ['RANKED_SOLO_5x5'])
    for (const row of rows ?? []) {
      const entry = row.achievedTiers?.[0]
      if (!entry) continue
      // LCU 的 division 是数字 1-4，rankLabel 要 'II' 这种
      map.set(row.summonerId, rankLabel(entry.tier, ROMAN[entry.division] ?? ''))
    }
    return map
  }

  async function ensureItems(): Promise<void> {
    if (itemCache) {
      items.value = itemCache
      return
    }
    try {
      itemCache = (await getLcuItems()) ?? []
    } catch {
      itemCache = []
    }
    items.value = itemCache
  }

  async function load(): Promise<void> {
    const id = gameId.value
    if (!id) {
      loading.value = false
      error.value = '路由里没有 gameId'
      return
    }
    loading.value = true
    error.value = ''
    game.value = null
    timeline.value = null
    rankBySummonerId.value = new Map()

    // 召唤师资料（拿 puuid 判断「我」是哪一份）和详情一起拉
    const [detail] = await Promise.allSettled([getGameDetails<Game>(id), summoner.load()])
    if (detail.status === 'rejected') {
      error.value = detail.reason instanceof Error ? detail.reason.message : String(detail.reason)
      loading.value = false
      return
    }
    game.value = detail.value

    const [timelineResult, ranks, itemResult] = await Promise.allSettled([
      lcuGet<GameTimeline>(`/lol-match-history/v1/game-timelines/${id}`),
      fetchRanks(detail.value),
      ensureItems()
    ])
    if (
      timelineResult.status === 'fulfilled' &&
      timelineResult.value.ok &&
      timelineResult.value.data
    ) {
      timeline.value = timelineResult.value.data
    }
    if (ranks.status === 'fulfilled') rankBySummonerId.value = ranks.value
    if (itemResult.status === 'rejected') items.value = []

    loading.value = false
  }

  /**
   * 路由参数换成另一局时重新拉；**首次加载不在这里**。
   *
   * 删掉手动连接页之后，页面会在自动连接完成**之前**就 mount，这时 `appPort` 还是 null，
   * 请求只会白跑一次且不会重试。所以首次拉取交给页面的 `useConnectedEffect(reload)`
   * （见 index.vue），这里只负责「已经连上时的路由切换」。
   */
  watch(gameId, () => {
    if (connected.value) void load()
  })

  return {
    loading,
    error,
    game,
    header,
    teams,
    me,
    myTeamId,
    goldCurve,
    hasTimeline,
    laneSupported,
    damageSummary,
    myPerformance,
    teamCompare,
    /** 构建 tab：SGP 详情（按需加载）+ 加点顺序 + 出装顺序 */
    sgpLoading,
    sgpError,
    /** SGP 详情是否已就绪（时间线的伤害两项依赖它） */
    sgpReady,
    loadSgp,
    /** 详尽 tab：SGP SUMMARY（challenges 等） */
    sgpSummaryLoading,
    loadSgpSummary,
    skillOrders,
    skillMaxOrder,
    buildSteps,
    /** 时间线 tab 的 5 种数据类型（伤害两种要 SGP） */
    metricCurves,
    /** 详尽 tab：10 列玩家 + 摊平后的取值 + Akari Score */
    detailPlayers,
    eventRows,
    objectiveEvents,
    eventCount,
    laneRows,
    buildRows,
    buildTotalText,
    runeRows,
    replayBusy,
    replayMessage,
    replayTone,
    playReplay,
    reload: load
  }
}
