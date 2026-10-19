/**
 * 战绩列表行映射（把 LCU / SGP 的对局对象变成 `MatchRowData`）。
 *
 * 从 `views/record/index.vue` 里抽出来（原来 ~110 行嵌在页面 computed 里）。
 * 纯映射 + 只读依赖（详情缓存、符文索引），不持有状态 —— 页面传什么就映射什么。
 */
import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { getItemIconUrl, getSpellIconUrl } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
import { useConfigStore } from '@renderer/store/config'
import { getQueue } from '@renderer/constant'
import { gameModeLabel } from '@renderer/common/gameModes'
import { buildMatchTags } from '@renderer/components/ui/matchTags'
import {
  formatDuration,
  kdaRatio,
  kdaText,
  laneName,
  perMinute,
  timeAgo
} from '@renderer/utils/format'
import { getChampionIconUrl } from '@renderer/utils'
import { useRuneIndex } from '@renderer/utils/runes'
import type { MatchRowData } from '@renderer/components/ui/types'
import type { Game, Stat } from '@renderer/types/match'

/** 地图英文名 → 设计稿里的中文名 */
const MAP_LABELS: Record<string, string> = {
  "Summoner's Rift": '召唤师峡谷',
  'Howling Abyss': '嚎哭深渊',
  'Twisted Treeline': '扭曲丛林',
  'Crystal Scar': '水晶之痕',
  'The Crystal Scar': '水晶之痕',
  "Butcher's Bridge": '屠夫之桥',
  'Cosmic Ruins': '宇宙遗迹',
  'Valoran City Park': '瓦罗兰城市公园',
  Substructure: '地下实验室',
  'Crash Site': '坠机现场',
  // 之前缺的几张（缺了会直接显示英文地图名）
  'Rings of Wrath': '斗魂竞技场',
  Swarm: '无尽狂潮',
  'Nexus Blitz': '极限闪击',
  Overcharge: '过载',
  Convergence: '交汇之地',
  'Temple of Lily and Lotus': '莲华神殿',
  'The Great Steam Golem': '蒸汽巨兽'
}

export function mapLabel(map?: string): string {
  if (!map) return ''
  return MAP_LABELS[map] ?? map
}

/** 伤害数值 → 设计稿那种 `32.4K` */
export function formatDamage(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`
  return String(Math.round(value))
}

/** 详情 → Roster 一列（按 teamId 过滤，名字取 gameName/summonerName） */
export function rosterOf(
  detail: Game,
  teamId: number,
  viewerPuuid = ''
): { icon?: string; name: string; isMe?: boolean }[] {
  return (detail.participants ?? [])
    .filter((item) => Number(item.teamId) === teamId)
    .map((item) => {
      const identity = (detail.participantIdentities ?? []).find(
        (entry) => entry.participantId === item.participantId
      )
      const name = identity?.player?.gameName || identity?.player?.summonerName || '未知玩家'
      // 记录主人那一行要高亮（设计稿要求「自己的召唤师名」在 Roster 里可辨认）
      const isMe = Boolean(viewerPuuid) && identity?.player?.puuid === viewerPuuid
      return { icon: getChampionIconUrl(item.championId), name, isMe }
    })
}

/**
 * 某人的参团率（他参与的击杀 ÷ 他队伍总击杀），MVP 评分要用。
 * 和页面里原来的 `killParticipation` 同一口径。
 */
export function killParticipation(detail: Game, teamId: number, stats: Stat): number {
  const teamKills = (detail.participants ?? [])
    .filter((item) => Number(item.teamId) === Number(teamId))
    .reduce((sum, item) => sum + (item.stats?.kills ?? 0), 0)
  if (!teamKills) return 0
  return (((stats.kills ?? 0) + (stats.assists ?? 0)) / teamKills) * 100
}

/**
 * MVP 判定（与拆分前完全一致）：按 参团率 + KDA×8 + 伤害占比×0.6 排序，
 * 取「胜方第一名」；不是胜方就不给 MVP。
 */
export function isMvp(detail: Game, stats: Stat): boolean {
  const participants = detail.participants ?? []
  const totalDamage = participants.reduce(
    (sum, item) => sum + (item.stats?.totalDamageDealtToChampions ?? 0),
    0
  )
  const scored: { stats: Stat; win: boolean; score: number }[] = []
  for (const item of participants) {
    const each = item.stats
    if (!each) continue
    const deaths = each.deaths ?? 0
    const kda = deaths ? ((each.kills ?? 0) + (each.assists ?? 0)) / deaths : (each.kills ?? 0)
    const damageShare = totalDamage
      ? ((each.totalDamageDealtToChampions ?? 0) / totalDamage) * 100
      : 0
    scored.push({
      stats: each,
      win: Boolean(each.win),
      score: killParticipation(detail, item.teamId, each) + kda * 8 + damageShare * 0.6
    })
  }
  scored.sort((a, b) => b.score - a.score)
  if (!scored.length) return false
  const best = scored[0].win ? scored[0] : scored.find((item) => item.win)
  return Boolean(best && best.stats === stats)
}

export interface UseMatchRowsOptions {
  /** 已经过滤好的一页对局 */
  games: ComputedRef<Game[]>
  /** 观战者 puuid（自己或别人） */
  viewerPuuid: Ref<string>
  /** 详情缓存（伤害占比 / roster / 标签都要） */
  detailCache: Ref<Map<number, Game>>
  /** 详情版本号（缓存更新后触发重算） */
  detailVersion: Ref<number>
  /** 当前是否在看别人的战绩（puuid 匹配不到时决定取哪条 participant） */
  viewingOther: Ref<boolean>
}

export function useMatchRows(options: UseMatchRowsOptions): {
  matchRows: ComputedRef<MatchRowData[]>
  viewerParticipant: (game: Game) => Game['participants'][number] | undefined
  championEntry: (championId?: number) => { name: string; icon: string } | null
} {
  const championStore = useChampionStore()
  const runeIndex = useRuneIndex()

  /**
   * 只在「当前查看的召唤师」那条 participant 上取数据。
   * 先按 puuid 精确匹配；看别人时退到第一条 participant；看自己时按 identities[0] 对齐
   * （和原来页面里的实现保持一致，这里不引入额外语义）。
   */
  /**
   * SGP SUMMARY 里的分路（`data.json.participants[].teamPosition`）。
   *
   * 为什么不用 LCU：LCU 的 `timeline.lane` 实测大量是 `NONE`/错值（详见 docs），
   * 而 SGP 的 teamPosition 是权威值（TOP / JUNGLE / MIDDLE / BOTTOM / UTILITY）。
   * 代价是每局要一次 SUMMARY 请求，所以只对**当前页可见的对局**拉、且结果缓存。
   */
  const configStore = useConfigStore()
  const sgpPosition = ref<Record<string, string>>({})
  const positionLoaded = new Set<number>()

  const POSITION_CN: Record<string, string> = {
    TOP: '上单',
    JUNGLE: '打野',
    MIDDLE: '中单',
    MID: '中单',
    BOTTOM: '射手',
    BOT: '射手',
    UTILITY: '辅助'
  }

  async function loadSgpPositions(games: Game[]): Promise<void> {
    const targets = games.filter((game) => game?.gameId && !positionLoaded.has(game.gameId)).slice(0, 20)
    if (!targets.length) return
    const puuid = options.viewerPuuid.value
    if (!puuid) return
    for (const game of targets) positionLoaded.add(game.gameId)
    try {
      // **一次请求**拿整页分路（以前是每局一个 SUMMARY，20 局要 20 个请求，首屏要 8~9 秒）
      const result = await window.api.sgpPositionsBatch(puuid, 20, {
        appPort: configStore.appPort.value ?? '',
        remotingAuthToken: configStore.remotingAuthToken.value ?? '',
        platformId: configStore.platformId.value || undefined
      })
      const byGame = result?.byGame ?? {}
      const next = { ...sgpPosition.value }
      for (const [gameId, parts] of Object.entries(byGame)) {
        for (const [pid, raw] of Object.entries(parts)) {
          const cn = POSITION_CN[String(raw).toUpperCase()]
          if (cn) next[`${gameId}:${pid}`] = cn
        }
      }
      sgpPosition.value = next
    } catch {
      // SGP 拿不到就退回 LCU 的 lane（可能为空或不准）
    }
  }

  // 对局列表变了就补拉 SGP 分路（只算当前页、有缓存）
  watch(
    () => options.games.value,
    (list) => {
      if (list?.length) void loadSgpPositions(list)
    },
    { immediate: true }
  )

  function viewerParticipant(game: Game): Game['participants'][number] | undefined {
    const target = options.viewerPuuid.value
    const identities = game.participantIdentities ?? []
    if (target) {
      const hit = identities.find((entry) => entry.player?.puuid === target)
      if (hit) {
        return (game.participants ?? []).find((item) => item.participantId === hit.participantId)
      }
    }
    if (options.viewingOther.value) return game.participants?.[0]
    return (game.participants ?? []).find(
      (item) => item.participantId === identities[0]?.participantId
    )
  }

  /** DDragon 里查英雄名；查不到返回 null（避免拼出 undefined.png） */
  function championEntry(championId?: number): { name: string; icon: string } | null {
    if (!championId) return null
    const champions = (championStore.champions ?? {}) as Record<
      string,
      { key: string; name: string }
    >
    const hit = Object.values(champions).find((item) => String(item.key) === String(championId))
    if (!hit) return null
    return { name: hit.name, icon: getChampionIconUrl(championId) }
  }

  const matchRows = computed<MatchRowData[]>(() => {
    // 显式读一下版本号，详情缓存变化后这个 computed 一定会重算
    void options.detailVersion.value
    return options.games.value.map((game) => {
      const participant = viewerParticipant(game)
      const stats = participant?.stats
      const kills = stats?.kills ?? 0
      const deaths = stats?.deaths ?? 0
      const assists = stats?.assists ?? 0
      const cs = (stats?.totalMinionsKilled ?? 0) + (stats?.neutralMinionsKilled ?? 0)
      const champion = championEntry(participant?.championId)
      const queue = getQueue(game.queueId)
      const items = [
        stats?.item0,
        stats?.item1,
        stats?.item2,
        stats?.item3,
        stats?.item4,
        stats?.item5
      ].map((id) => (id ? getItemIconUrl(id) : undefined))
      // 详情缓存优先；SGP 源的对局**列表本身就带 10 人 stats**，所以详情还没拉到时
      // 直接用 game 自己 —— 伤害占比 / 标签 / 10 人名单可以立刻出现，不等详情
      const detail = (game.gameId ? options.detailCache.value.get(game.gameId) : undefined) ?? game
      // 双招 + 符文（列表接口本身就带 spell1Id/spell2Id 与 perk0/perkPrimaryStyle/perkSubStyle）
      const spellIcons = [
        getSpellIconUrl(participant?.spell1Id ?? 0),
        getSpellIconUrl(participant?.spell2Id ?? 0)
      ]
      const runeIcons = {
        keystone: stats?.perk0 ? runeIndex.iconOf(stats.perk0) : undefined,
        primary: stats?.perkPrimaryStyle
          ? runeIndex.styleIconUrl(stats.perkPrimaryStyle)
          : undefined,
        secondary: stats?.perkSubStyle ? runeIndex.styleIconUrl(stats.perkSubStyle) : undefined
      }
      // 伤害占比 = 我的伤害 ÷ 全队伤害；队伍总和只有详情里有（列表只回我自己）
      const myDamage = stats?.totalDamageDealtToChampions ?? 0
      const myTeamId = participant?.teamId ?? 0
      const teamDamage = (detail?.participants ?? [])
        .filter((item) => Number(item.teamId) === Number(myTeamId))
        .reduce((sum, item) => sum + (item.stats?.totalDamageDealtToChampions ?? 0), 0)
      const damage = {
        pct: teamDamage > 0 ? Math.round((myDamage / teamDamage) * 100) : undefined,
        value: myDamage > 0 ? formatDamage(myDamage) : undefined
      }
      const roster = detail
        ? {
        blue: rosterOf(detail, 100, options.viewerPuuid.value),
        red: rosterOf(detail, 200, options.viewerPuuid.value)
      }
        : undefined
      // 参团率 + 战绩列表项标签（多杀 / 全场·队内第一 / 单杀）
      const teamPlayers = (detail?.participants ?? [])
        .filter((item) => Number(item.teamId) === Number(myTeamId))
        .map((item) => item.stats ?? {})
      const allPlayers = (detail?.participants ?? []).map((item) => item.stats ?? {})
      const teamKills = teamPlayers.reduce((sum, each) => sum + (each.kills ?? 0), 0)
      const killParticipation =
        teamKills > 0 && stats
          ? Math.round((((stats.kills ?? 0) + (stats.assists ?? 0)) / teamKills) * 100)
          : undefined
      const matchTags = stats
        ? buildMatchTags({
            stats,
            teamKills,
            allPlayers,
            teamPlayers,
            mvp: detail ? isMvp(detail, stats) : false,
            formatDamage
          })
        : []
      return {
        win: Boolean(stats?.win),
        championName: champion?.name ?? '未知英雄',
        championIcon: champion?.icon,
        // 优先 SGP 的 teamPosition（权威），拿不到才退回 LCU 的 lane
        position:
          sgpPosition.value[`${game.gameId}:${participant?.participantId}`] ??
          laneName(participant?.timeline?.lane, participant?.timeline?.role),
        // 队列表命中就用它；没收录的队列（符文大乱斗 2400、神木之门 2300、末日人机 42xx…）
        // 退回 gameMode 的中文名，不再一律「未知模式」（见 docs/game-mode-reference.md）
        queue: queue?.tag ?? queue?.description ?? gameModeLabel(game),
        kda: kdaText(kills, deaths, assists),
        kdaRatio: `KDA ${kdaRatio(kills, deaths, assists).toFixed(1)}`,
        cs,
        csPerMin: `${perMinute(cs, game.gameDuration).toFixed(1)} /分`,
        items,
        duration: formatDuration(game.gameDuration),
        timeAgo: timeAgo(
          game.gameCreationDate ? Date.parse(game.gameCreationDate) : game.gameCreation
        ),
        badges: [],
        matchTags,
        killParticipation,
        spells: spellIcons,
        runes: runeIcons,
        damage,
        map: mapLabel(queue?.map),
        roster
      }
    })
  })

  return { matchRows, viewerParticipant, championEntry }
}
