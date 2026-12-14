/**
 * 战绩页右栏数据（常用英雄 / 最近队友 / 近 7 日 LP / 好友在线数）。
 *
 * 代码是**原样**从 `views/record/index.vue` 搬过来的（不含任何重写），
 * 只把依赖改成入参，保证行为与拆分前逐字一致。
 */
import { computed, type ComputedRef, type Ref } from 'vue'
import { countOnlineFriends } from '@renderer/api'
import { getProfileIconUrl } from '@renderer/store'
import { rankLabel } from '@renderer/utils/rank'
import { timeAgo } from '@renderer/utils/format'
import type { MiniBar } from '@renderer/components/ui/types'
import type { Game } from '@renderer/types/match'
import type {
  LolChatFriend,
  RankedLpNotification,
  RecentlyPlayedSummoner
} from '@renderer/types/lcu'

/** 设计稿里「近 7 日 LP 变化」的曲线（LCU 没有历史接口，仍是设计稿数据） */
const LP_TREND_MOCK = {
  delta: '+124',
  unit: 'LP 净增长',
  bars: [34, 48, 26, 58, 40, 66, 78],
  /** 显式标注成 MiniBar['tone']，下面按索引取值才不会退化成 string */
  tones: ['win', 'win', 'loss', 'win', 'loss', 'win', 'accent'] as MiniBar['tone'][],
  labels: ['一', '二', '三', '四', '五', '六', '日']
}

export type LpChange = RankedLpNotification & { division?: string }

export interface UseRecordRailOptions {
  /** 当前列表用的对局（自己 / 他人 / 采集） */
  games: ComputedRef<Game[]>
  /** 筛选后的对局（他人那份「最近队友」用） */
  filteredGames: ComputedRef<Game[]>
  /** 被查看的人 puuid */
  viewerPuuid: ComputedRef<string>
  /** 我自己的 puuid */
  myPuuid: ComputedRef<string>
  /** 是否在看别人 */
  viewingOther: ComputedRef<boolean>
  /** 最近一起玩过的人（`recently-played-summoners`） */
  recentSummoners: Ref<RecentlyPlayedSummoner[]>
  /** puuid → 头像 id（接口不带头像，页面单独批量取的） */
  recentSummonerIcons: Ref<Record<string, number>>
  /** 好友列表（算在线数用） */
  friends: Ref<LolChatFriend[]>
  /** LP 变化通知（204 时为 null） */
  lpNotification: Ref<LpChange | null>
  /** 详情缓存（他人那份「最近队友」靠它算） */
  detailCache: Ref<Map<number, Game>>
  /** 详情版本号（缓存变了要重算） */
  detailVersion: Ref<number>
  /** 更新时间（`刚刚更新` 文案） */
  updatedAt: Ref<number>
  /** 在某一局里找「指定 puuid」的 participant */
  participantOf: (game: Game, puuid?: string) => Game['participants'][number] | undefined
  /** 「被查看的人」在某一局的 participant（含他人模式兜底语义） */
  viewerParticipant: (game: Game) => Game['participants'][number] | undefined
  /** 英雄 id → 名称 / 图标 */
  championEntry: (championId?: number) => { name: string; icon: string } | null
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useRecordRail(options: UseRecordRailOptions) {
  /** gameId → 被查看的人这局的胜负；「最近队友」用它给队友算胜场 */
  const winByGameId = computed<Map<number, boolean>>(() => {
    const map = new Map<number, boolean>()
    for (const game of options.games.value) {
      const stats = options.viewerParticipant(game)?.stats
      if (game.gameId && stats) map.set(game.gameId, Boolean(stats.win))
    }
    return map
  })

  /**
   * 常用英雄：按**已经拉到的这些对局**现算（他人模式就是用 TA 的对局聚合，不需要额外请求）。
   * 场次 / 胜率都来自 `games` 里被查看的人那一份 `stats`，不是编的。
   */
  const topChampions = computed(() => {
    const bucket = new Map<number, { name: string; icon?: string; games: number; wins: number }>()
    for (const game of options.games.value) {
      const participant = options.viewerParticipant(game)
      const id = participant?.championId
      if (!id) continue
      const champion = options.championEntry(id)
      if (!champion) continue
      const entry = bucket.get(id) ?? {
        name: champion.name,
        icon: champion.icon,
        games: 0,
        wins: 0
      }
      entry.games += 1
      if (participant?.stats?.win) entry.wins += 1
      bucket.set(id, entry)
    }
    return [...bucket.values()]
      .sort((a, b) => b.games - a.games)
      .slice(0, 4)
      .map((entry) => ({ ...entry, percent: Math.round((entry.wins / entry.games) * 100) }))
  })

  /**
   * **我自己**的最近队友：`GET /lol-match-history/v1/recently-played-summoners`
   * 这个接口只返回**我自己**的最近对局，所以他人模式不能用它（见 `otherRecentMates`）。
   */
  const myRecentMates = computed(() => {
    const myPuuid = options.myPuuid.value
    const myTeamByGameId = new Map<number, number>()
    for (const game of options.games.value) {
      const teamId = options.participantOf(game, myPuuid)?.teamId
      if (game.gameId && teamId !== undefined) myTeamByGameId.set(game.gameId, teamId)
    }

    const entriesByGameId = new Map<number, RecentlyPlayedSummoner[]>()
    for (const entry of options.recentSummoners.value) {
      const list = entriesByGameId.get(entry.gameId) ?? []
      list.push(entry)
      entriesByGameId.set(entry.gameId, list)
    }

    const bucket = new Map<string, { name: string; icon?: string; games: number; wins: number }>()
    for (const [gameId, entries] of entriesByGameId) {
      const detail = entries.find((entry) => entry.puuid === myPuuid)
      const teamId = detail?.teamId ?? myTeamByGameId.get(gameId)
      if (teamId === undefined) continue // 判不出阵营，跳过这局，不猜
      const win = winByGameId.value.get(gameId)
      for (const entry of entries) {
        if (!entry.puuid || entry.puuid === myPuuid) continue
        if (entry.teamId !== teamId) continue
        const mate = bucket.get(entry.puuid) ?? {
          name: entry.gameName ?? '',
          icon: getProfileIconUrl(options.recentSummonerIcons.value[entry.puuid]),
          games: 0,
          wins: 0
        }
        mate.games += 1
        if (win) mate.wins += 1
        bucket.set(entry.puuid, mate)
      }
    }

    return [...bucket.entries()]
      .map(([puuid, entry]) => ({ puuid, ...entry, losses: entry.games - entry.wins }))
      .sort((a, b) => b.games - a.games || b.wins - a.wins)
      .slice(0, 4)
  })

  /**
   * **他人**的最近队友：LCU 没有「某个人的最近队友」接口，所以用对局详情缓存真算：
   * 同 `gameId` + 同 `teamId` + 不是 TA 本人。详情还没拉到的局直接跳过（不猜）。
   */
  const otherRecentMates = computed(() => {
    // 显式读版本号：详情缓存变化后这里要重算
    void options.detailVersion.value
    const bucket = new Map<string, { name: string; icon?: string; games: number; wins: number }>()
    for (const game of options.filteredGames.value) {
      const gameId = game.gameId
      if (!gameId) continue
      const detail = options.detailCache.value.get(gameId)
      if (!detail) continue
      const me = options.viewerParticipant(detail)
      if (!me) continue
      const win = Boolean(me.stats?.win)
      for (const mate of detail.participants ?? []) {
        if (mate.teamId !== me.teamId) continue
        if (mate.participantId === me.participantId) continue
        const player = (detail.participantIdentities ?? []).find(
          (item) => item.participantId === mate.participantId
        )?.player
        const puuid = player?.puuid
        if (!puuid) continue
        const entry = bucket.get(puuid) ?? {
          name: player.gameName || player.summonerName || '未知玩家',
          icon: getProfileIconUrl(player.profileIcon),
          games: 0,
          wins: 0
        }
        entry.games += 1
        if (win) entry.wins += 1
        bucket.set(puuid, entry)
      }
    }
    return [...bucket.entries()]
      .map(([puuid, entry]) => ({ puuid, ...entry, losses: entry.games - entry.wins }))
      .sort((a, b) => b.games - a.games || b.wins - a.wins)
      .slice(0, 4)
  })

  /** 右栏「最近队友」：自己用接口，他人用详情缓存算出来的那份 */
  const recentMates = computed(() =>
    options.viewingOther.value ? otherRecentMates.value : myRecentMates.value
  )

  /** 在线好友数；还没拿到列表时返回 null → 回退设计稿文案 */
  const friendsOnline = computed<number | null>(() =>
    options.friends.value.length ? countOnlineFriends(options.friends.value) : null
  )

  const lpBars = computed<MiniBar[]>(() =>
    LP_TREND_MOCK.bars.map((height, index) => ({
      height,
      tone: LP_TREND_MOCK.tones[index],
      label: LP_TREND_MOCK.labels[index]
    }))
  )

  const updatedText = computed(() => timeAgo(options.updatedAt.value) || '刚刚')

  /**
   * LP 卡上的「最近变化」：有真实通知就用真实值，没有就用设计稿文案。
   * LCU 没有 LP 历史接口，柱子（lpBars）仍然是 mock。
   */
  const lpDeltaText = computed(() => {
    const delta = options.lpNotification.value?.leaguePointsDelta
    if (delta === undefined) return LP_TREND_MOCK.delta
    return delta > 0 ? `+${delta}` : `${delta}`
  })

  const lpDeltaUnit = computed(() => {
    const notification = options.lpNotification.value
    if (!notification || notification.leaguePointsDelta === undefined) return LP_TREND_MOCK.unit
    // 有真实通知时替换成「最近变化」；段位/小段也带上，例如「最近变化 · 当前 钻石 II」
    if (notification.tier) {
      const rank = rankLabel(notification.tier, notification.division) || notification.tier
      return `最近变化 · 当前 ${rank}`
    }
    return '最近变化'
  })

  return {
    winByGameId,
    topChampions,
    myRecentMates,
    otherRecentMates,
    recentMates,
    friendsOnline,
    lpBars,
    updatedText,
    lpDeltaText,
    lpDeltaUnit
  }
}
