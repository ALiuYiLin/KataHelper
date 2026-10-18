/**
 * 选人助手的「双方阵容」视图：禁选、五个位置、队伍汇总、队伍级徽标。
 *
 * 从 `useChampSelect.ts` 抽出来（原来约 230 行）。依赖的会话 / 玩家资料 / 段位
 * 都通过参数传进来，这里只做**映射**（LCU 会话 → 设计稿的 TeamView / PlayerView）。
 */
import { computed, type ComputedRef, type Ref } from 'vue'
import type { ChampSelectPlayer, ChampSelectSession, SummonerProfile } from '@renderer/types/lcu'
import { useSummonerStore } from '@renderer/store/summoner'
import { partyAssignment } from './mock'
import type { PlayerSummary } from './playerSummary'
import { POSITION_LABEL, num, str } from './champSelectMeta'
import type { ChampView, PlayerView, TeamView } from './types'

export interface UseChampSelectTeamsOptions {
  session: Ref<ChampSelectSession | null>
  myCellId: ComputedRef<number>
  myTeam: ComputedRef<ChampSelectPlayer[]>
  theirTeam: ComputedRef<ChampSelectPlayer[]>
  /** puuid → 召唤师资料（名字 / 头像 / summonerId） */
  profiles: Ref<Record<string, SummonerProfile>>
  /** summonerId → 单双排段位文案 */
  tierText: Ref<Record<number, string>>
  /** summonerId → 灵活组排段位文案 */
  flexText: Ref<Record<number, string>>
  /** puuid → 近 20 局汇总（胜率 / KDA / Akari / 英雄池） */
  summaries: Ref<Record<string, PlayerSummary>>
  /** 和我一起排队的人（大厅 members） */
  premadePuuids: Ref<Set<string>>
  champView: (id: number) => ChampView | undefined
  profileIconUrl: (iconId?: number) => string | undefined
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useChampSelectTeams(options: UseChampSelectTeamsOptions) {
  const summoner = useSummonerStore()

  function banViews(ids?: number[]): ChampView[] {
    return (ids ?? [])
      .filter((id) => num(id) > 0)
      .map((id) => options.champView(id))
      .filter((view): view is ChampView => Boolean(view))
  }

  /**
   * 从「已完成的 ban 动作」里取禁选英雄。
   *
   * 实测（自定义对局）：禁选动作在 `session.actions` 里是 `{type:'ban', completed:true, championId:67}`，
   * 但同一时刻 `session.bans.myTeamBans` 仍然是**空数组**、`numBans = 0`。
   * 所以只依赖 `bans` 的话这一局什么都显示不出来，这里用动作兜底（只认 completed，避免把 hover 当成已禁）。
   */
  function banIdsFromActions(mine: boolean): number[] {
    const myCells = new Set(options.myTeam.value.map((player) => num(player.cellId)))
    const ids: number[] = []
    for (const action of (options.session.value?.actions ?? []).flat()) {
      if (str(action?.type) !== 'ban' || !action?.completed) continue
      const championId = num(action.championId)
      if (championId <= 0) continue
      if (myCells.has(num(action.actorCellId)) === mine) ids.push(championId)
    }
    return ids
  }

  /** 我方 / 敌方的禁选列表：优先 session.bans，为空时回落到禁选动作 */
  function banIdsOf(mine: boolean): number[] {
    const bans = options.session.value?.bans
    const declared = mine ? bans?.myTeamBans : bans?.theirTeamBans
    if (declared?.length) return declared
    return banIdsFromActions(mine)
  }

  /**
   * actions 是二维数组（每一轮一个数组），这里展平后按 pickTurn 给同一队的玩家排 1..5，
   * 对应设计稿 PickSlot 右下角的小圆圈。没有 pick 动作（如大乱斗）时回落到数组顺序；
   * cellId 缺失（字段可选）的玩家排在最后，不会和 cellId=0 的人撞在一起。
   */
  function orderForTeam(team: ChampSelectPlayer[]): number[] {
    const turns = new Map<number, number>()
    for (const action of (options.session.value?.actions ?? []).flat()) {
      if (str(action?.type) !== 'pick') continue
      const actorCellId = action?.actorCellId
      const turn = num(action?.pickTurn)
      // cellId 0 是合法格子号，不能用 !cellId 过滤
      if (typeof actorCellId !== 'number' || turn <= 0) continue
      const previous = turns.get(actorCellId)
      if (previous === undefined || turn < previous) turns.set(actorCellId, turn)
    }
    const turnOf = (index: number): number => {
      const cellId = team[index]?.cellId
      if (typeof cellId !== 'number') return 999
      return turns.get(cellId) ?? 999
    }
    const order: number[] = []
    team
      .map((_, index) => index)
      .sort((a, b) => turnOf(a) - turnOf(b) || a - b)
      .forEach((teamIndex, position) => {
        order[teamIndex] = position + 1
      })
    return order
  }

  function playerRows(team: ChampSelectPlayer[], side: 'blue' | 'red'): PlayerView[] {
    const order = orderForTeam(team)

    /**
     * 开黑标记：只标「和我一起排队的人」（来自大厅 members，见 captureLobby）。
     * 会话里没有 party 字段，敌人那侧更拿不到，所以认不出来就不标 —— 不再用设计稿的假编组。
     */
    const rows = team.map((player) => {
      const puuid = str(player.puuid)
      const profile = puuid ? options.profiles.value[puuid] : undefined
      const hasCellId = typeof player.cellId === 'number'
      const cellId = num(player.cellId)
      // cellId 缺失的玩家不能当成自己（cellId=0 是合法格子号）
      const isMe = hasCellId && cellId === options.myCellId.value
      // 会话自带 gameName（schema 确认），优先用它，批量解析只作为兜底
      /*
       * 电脑玩家：实测自定义对局里电脑的 `summonerId` = 0、`gameName` 为空（`isHumanoid` = true），
       * 没有任何可显示的名字 —— 标成「电脑」比「未知玩家」准确（真实玩家只在解析失败时才叫未知玩家）。
       */
      const isBot = num(player.summonerId) === 0 && !str(player.gameName)
      const name =
        str(player.gameName) ||
        str(profile?.gameName) ||
        (isMe ? summoner.gameName : '') ||
        (isBot ? '电脑' : '未知玩家')
      return { player, profile, cellId, isMe, name, puuid }
    })

    return rows.map(({ player, profile, cellId, isMe, name, puuid }, index) => {
      const summonerId = num(profile?.summonerId) || num(player.summonerId)
      const pickId = num(player.championId) || num(player.championPickIntent)
      const position = str(player.assignedPosition).toUpperCase()
      const realtimeRank = options.tierText.value[summonerId]
      return {
        key: `${side}-${index}-${cellId}`,
        cellId,
        name,
        me: isMe,
        // 自己的段位优先用 summoner store（未定级时仍然用批量段位的真实结果）
        rank: (isMe && summoner.solo ? summoner.soloLabel : '') || realtimeRank || '未定级',
        // 灵活组排段位（设计稿玩家卡第二行；批量段位没给就是「未定级」）
        flexRank: options.flexText.value[summonerId] ?? '',
        // 近期表现（胜率/KDA/Akari/英雄池/近 5 局）：来自这个人最近 20 局的 SGP 汇总
        summary: puuid ? options.summaries.value[puuid] : undefined,
        // 胜率只有自己能算（summoner store 的单双排数据）
        winRate: isMe && summoner.solo ? `胜率 ${summoner.soloWinRate}%` : undefined,
        order: order[index] ?? index + 1,
        position: POSITION_LABEL[position] ?? '',
        pick: options.champView(pickId),
        championLocked: num(player.championId) > 0,
        profileIcon: options.profileIconUrl(num(profile?.profileIconId)),
        party: options.premadePuuids.value.has(puuid) ? partyAssignment(1) : undefined,
        // 设计稿按开黑分组给卡片描边上色（小队 A 青 / B 蓝 / C 绿 / 无组用默认边框）
        strokeColor: options.premadePuuids.value.has(puuid) ? partyAssignment(1).solid : undefined
      } satisfies PlayerView
    })
  }

  /**
   * 队伍级汇总（设计稿 Head 右侧：队均胜率 / 队均 KDA / 标签）。
   * 只统计「有近期数据」的成员，避免没数据的人把平均值稀释成假的 0。
   */
  function teamSummary(players: PlayerView[]): Pick<TeamView, 'avgWinRate' | 'avgKda' | 'tags'> {
    const withData = players.filter((player) => player.summary && player.summary.games > 0)
    if (!withData.length) return { avgWinRate: '—', avgKda: '—', tags: [] }

    const winRate = Math.round(
      withData.reduce((sum, player) => sum + (player.summary?.winRate ?? 0), 0) / withData.length
    )
    const kda =
      withData.reduce((sum, player) => sum + (player.summary?.kda ?? 0), 0) / withData.length

    /*
     * 设计稿 Head 的两个徽标：
     * 1) 开黑人数（「2 黑」）—— 用分组实底色
     * 2) 队伍成色（胜率队绿 / 败率队红 / 均势队中性）
     * 徽标是**实底色块 + 深色字**，所以这里只给颜色，文字色由组件统一。
     */
    /*
     * 阈值照 Akari（设计稿 TAGS·Section 三 也写了同一套）：
     * - `{n} 黑`：预组队人数 ≥ 2
     * - 胜率队：预组队人数 ≥ 3、每人 ≥ 13 场、胜率 ≥ 90%
     * - 败率队：预组队人数 ≥ 2、胜率 ≤ 25%
     * 都不满足就不出徽标（不再有我自己造的「均势队」）。
     */
    const partyMembers = players.filter((player) => player.party)
    const partySize = partyMembers.length
    const partyWithData = partyMembers.filter((player) => (player.summary?.games ?? 0) > 0)
    const partyWinRate = partyWithData.length
      ? Math.round(
          partyWithData.reduce((sum, player) => sum + (player.summary?.winRate ?? 0), 0) /
            partyWithData.length
        )
      : 0
    const partySamplesEnough =
      partyWithData.length >= 3 &&
      partyWithData.every((player) => (player.summary?.games ?? 0) >= 13)

    const tags: { text: string; color: string; soft?: boolean }[] = []
    if (partySize >= 2) tags.push({ text: `${partySize} 黑`, color: '#e8a93c' })
    if (partySamplesEnough && partyWinRate >= 90) tags.push({ text: '胜率队', color: '#35c08a' })
    else if (partyMembers.length >= 2 && partyWinRate > 0 && partyWinRate <= 25) {
      tags.push({ text: '败率队', color: '#e05568' })
    }

    return { avgWinRate: `${winRate}%`, avgKda: kda.toFixed(2), tags }
  }

  const blueTeam = computed<TeamView>(() => {
    const players = playerRows(options.myTeam.value, 'blue')
    const bans = banViews(banIdsOf(true))
    return {
      side: 'blue',
      name: '蓝色方',
      badge: '己方',
      players,
      bans,
      ...teamSummary(players),
      bansText: `已禁用 ${bans.length} / ${banTotal.value}`
    }
  })

  const redTeam = computed<TeamView>(() => {
    const players = playerRows(options.theirTeam.value, 'red')
    const bans = banViews(banIdsOf(false))
    return {
      side: 'red',
      name: '红色方',
      badge: '敌方',
      players,
      bans,
      ...teamSummary(players),
      bansText: `已禁用 ${bans.length} / ${banTotal.value}`
    }
  })

  /** 设计稿「已禁用 5 / 10」的分母：优先 session.bans.numBans，拿不到用双方实际禁选数 */
  const banTotal = computed(() => {
    const declared = num(options.session.value?.bans?.numBans)
    if (declared > 0) return declared
    return blueTeam.value.bans.length + redTeam.value.bans.length
  })

  return { blueTeam, redTeam, banTotal }
}
