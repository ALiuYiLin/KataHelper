/**
 * 战绩页的「数据加载 + 四态」：
 * 拉自己的资料 / 好友 / LP 通知，按模式拉对局列表（自己走 recordStore，他人走局部 ref），
 * 再补他人档案卡与段位；同时把「未连接 / 错误 / 加载 / 空」四种状态算出来。
 *
 * 从 `views/record/index.vue` 抽出来（原来约 380 行，含 5 个 watch/onMounted）。
 */
import { computed, onMounted, ref, watch, type ComputedRef } from 'vue'
import {
  getFriends,
  getLpChangeNotification,
  getRecentlyPlayedSummoners,
  getSummonerByPuuid,
  getSummonerIconsByPuuids,
  getSummonerMatches
} from '@renderer/api'
import { useConfigStore } from '@renderer/store/config'
import { useRecordStore } from '@renderer/store/record'
import { useSummonerStore } from '@renderer/store/summoner'
import { lcuGet, lcuVector } from '@renderer/utils'
import { useConnection } from '@renderer/utils/connection'
import type {
  BulkTier,
  LolChatFriend,
  RankedLpNotification,
  SummonerProfile
} from '@renderer/types/lcu'
import type { Game, Matches } from '@renderer/types/match'
import { fetchRecordPage } from './recordSource'
import type { RecentlyPlayedSummoner } from '@renderer/types/lcu'
import type { MatchRowData } from '@renderer/components/ui/types'

/** `RankedLpNotification` 在 types/lcu.ts 里按未知字段兜底写成了索引签名，这里补一个要读的字段 */
export type LpChange = RankedLpNotification & { division?: string }

/** 晚于本组合式函数才创建的依赖（页面里靠后的 computed / ref），用 getter 惰性取，避免循环 */
export interface RecordDataLateDeps {
  viewedName: string
  filteredGames: Game[]
  matchRows: MatchRowData[]
  ensureGameDetails: (gameIds: number[]) => Promise<void>
  expandedGameId: number | null
}

export interface UseRecordDataOptions {
  /** query 里的 puuid（空串 = 看我自己） */
  queryPuuid: ComputedRef<string>
  /** query 里的 gameName，只作资料接口还没拿到时的显示兜底 */
  queryName: ComputedRef<string>
  /** 当前是不是在看别人 */
  viewingOther: ComputedRef<boolean>
  /** 页面里靠后的依赖（惰性取） */
  late: () => RecordDataLateDeps
  /** 清掉展开态（由页面持有） */
  resetExpanded: () => void
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useRecordData(options: UseRecordDataOptions) {
  const recordStore = useRecordStore()
  const summoner = useSummonerStore()
  const configStore = useConfigStore()
  const connection = useConnection()

  /* ---------------- 加载状态 ---------------- */

  const refreshing = ref(false)
  /** 刷新期间又来了一次请求（例如路由切到了别人）→ 当前这次跑完再补一次 */
  let refreshQueued = false
  const updatedAt = ref<number>(Date.now())
  /** 最近一次拉取失败的真实原因（`StatusCard` 的 error 态 sub 直接展示它） */
  const loadError = ref('')
  /** 首屏加载中（骨架屏）；手动刷新走按钮上的 disabled，不盖骨架 */
  const loading = ref(true)
  /** 首屏拉取是否已经跑完（决定「空」与「错误」谁优先） */
  const loadFinished = ref(false)

  /* ---------------- 他人模式的局部状态 ---------------- */

  /** 他人模式的对局列表（**局部 ref**，不经过 recordStore） */
  const otherMatches = ref<Game[]>([])
  /** 他人模式的分页游标（局部 ref；我自己那份走 `recordStore.page` / `pageRange`） */
  const otherPage = ref(1)
  const otherPageRange = ref(recordStore.pageRange || 20)
  /** 他人对局列表返回的 platformId（用来在档案卡上显示大区） */
  const otherPlatformId = ref('')
  /** 被查看的人的资料（名字 / 头像 / 等级 / summonerId），来自 `getSummonerByPuuid` */
  const otherProfile = ref<SummonerProfile | null>(null)
  /** 被查看的人的段位：queueType → 已达成段位（来自 `/lol-ranked/v2/tiers`） */
  const otherTierByQueue = ref<Map<string, { tier: string; division: number }>>(new Map())

  /* ---------------- 侧栏数据源 ---------------- */

  /** 好友列表（`GET /lol-chat/v1/friends`，实测 44 位；空数组 = 还没拿到 → 回退设计稿文案） */
  const friends = ref<LolChatFriend[]>([])
  /** LP 变化通知（`GET /lol-ranked/v1/current-lp-change-notification`） */
  const lpNotification = ref<LpChange | null>(null)
  const recentSummoners = ref<RecentlyPlayedSummoner[]>([])
  /** puuid → 头像 id（`recently-played-summoners` 不带这个字段，单独批量取） */
  const recentSummonerIcons = ref<Record<string, number>>({})

  /* ---------------- 拉取 ---------------- */

  /**
   * 被查看的人的对局列表：`GET /lol-match-history/v1/products/lol/{puuid}/matches`。
   * 实测（国服，别人的 puuid）：200，返回结构和自己那份完全一样，
   * `games[].participants[0]` 就是这个人（`stats.win` 是他的胜负），
   * 所以行映射直接复用。结果只写本页的 `otherMatches`，**不碰 recordStore**。
   */
  async function loadOtherMatches(): Promise<void> {
    const puuid = options.queryPuuid.value
    if (!puuid) return
    otherPage.value = 1
    const begin = (otherPage.value - 1) * otherPageRange.value
    const end = begin + otherPageRange.value - 1
    // SGP 优先、LCU 兜底（同「我的战绩」：SGP 一次请求就带 10 人 stats，不必逐局查详情）
    const page = await fetchRecordPage(puuid, begin, end, async (from, to) => {
      const data = await getSummonerMatches<Matches>(puuid, { begIndex: from, endIndex: to })
      return {
        games: data?.games?.games ?? [],
        gameCount: data?.games?.gameCount ?? (data?.games?.games?.length ?? 0)
      }
    })
    // 请求期间用户可能又切到别人了：过期响应直接丢掉，不覆盖新数据
    if (options.queryPuuid.value !== puuid) return
    otherMatches.value = page.games
    otherPlatformId.value = page.games[0]?.platformId ?? ''
  }

  /**
   * 被查看的人的段位：`GET /lol-ranked/v2/tiers?summonerIds=[…]&queueTypes=[…]`
   * （vector 参数必须是 JSON 数组 → `lcuVector`，写成 `1,2` 会报 input not a collection）。
   * 这里用 `lcuGet` 而不是 `getBulkTiers`：没打过的队列 LCU 会返回非 2xx，不能当异常抛。
   * 注意这个接口**只给「已达成段位」**（tier + division），没有 LP / 赛季胜负，
   * 所以档案卡上那两个位置留 '—'，不编数（见 rankCards）。
   */
  async function loadOtherTiers(): Promise<void> {
    otherTierByQueue.value = new Map()
    const summonerId = otherProfile.value?.summonerId
    if (!summonerId) return
    const res = await lcuGet<BulkTier[]>('/lol-ranked/v2/tiers', {
      params: {
        summonerIds: lcuVector([summonerId]),
        queueTypes: lcuVector(['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'])
      }
    })
    if (!res.ok || !res.data) return
    const map = new Map<string, { tier: string; division: number }>()
    for (const entry of res.data[0]?.achievedTiers ?? []) {
      map.set(entry.queueType, { tier: entry.tier, division: entry.division })
    }
    otherTierByQueue.value = map
  }

  /**
   * 被查看的人的名字 / 头像 / 等级（`getSummonerByPuuid`）+ 段位。
   * 这是档案卡的补充信息：失败只是卡片空着，不影响对局列表的错误态。
   */
  async function loadOtherSummoner(): Promise<void> {
    const puuid = options.queryPuuid.value
    if (!puuid) return
    let profile: SummonerProfile | null = null
    try {
      profile = await getSummonerByPuuid(puuid)
    } catch {
      profile = null
    }
    // 同上：过期响应不覆盖切换后那个人的档案卡
    if (options.queryPuuid.value !== puuid) return
    otherProfile.value = profile
    await loadOtherTiers()
  }

  /** 最近队友（我这份走 recently-played-summoners，1 次请求） */
  async function loadRecentlyPlayed(): Promise<void> {
    try {
      recentSummoners.value = (await getRecentlyPlayedSummoners()) ?? []
    } catch {
      recentSummoners.value = []
    }
    /*
     * 头像：`recently-played-summoners` 只给名字、不带头像 id，单独批量取。
     * 接口一次能接受约 20 个 puuid（再多 URL 会 400 Invalid request line），
     * 而「最近队友」是按场次从**全部**记录里挑的，所以这里按 20 分块取全量。
     * 拿不到就保持首字占位，不影响列表。
     */
    try {
      const puuids = [...new Set(recentSummoners.value.map((mate) => mate.puuid).filter(Boolean))]
      const next: Record<string, number> = {}
      const CHUNK = 20
      for (let i = 0; i < puuids.length; i += CHUNK) {
        const icons = await getSummonerIconsByPuuids(puuids.slice(i, i + CHUNK))
        for (const item of icons ?? []) {
          if (item?.puuid && item.profileIconId) next[item.puuid] = item.profileIconId
        }
      }
      if (Object.keys(next).length) recentSummonerIcons.value = next
    } catch {
      // 头像拿不到不影响「最近队友」列表本身
    }
  }

  /** LP 变化通知：204（data 为 null）= 当前没有变化 */
  async function loadLpChange(): Promise<void> {
    try {
      const res = await getLpChangeNotification()
      lpNotification.value = res.ok ? res.data : null
    } catch {
      lpNotification.value = null
    }
  }

  /** 好友列表 + 在线数 */
  async function loadFriends(): Promise<void> {
    try {
      friends.value = (await getFriends()) ?? []
    } catch {
      friends.value = []
    }
  }

  /** 把任意抛出物转成一句能给用户看的真实原因 */
  function errorMessage(reason: unknown): string {
    if (reason instanceof Error && reason.message) return reason.message
    if (typeof reason === 'string' && reason) return reason
    return 'LCU 请求失败，拿不到最近对局。'
  }

  /** 真正跑一轮：先自己的资料（决定模式），再按模式拉对局列表，最后补他人档案卡 */
  async function loadOnce(): Promise<void> {
    // 1) 自己的资料必须先就绪：判断「这个 puuid 是不是我自己」要用它对比
    const [summonerResult] = await Promise.allSettled([
      summoner.load(true),
      loadFriends(),
      loadLpChange()
    ])
    const other = options.viewingOther.value
    // 2)「最近队友」：我这份走 recently-played-summoners
    if (!other) await loadRecentlyPlayed()
    // 3) 模式确定后再拉对局列表：他人模式走 getSummonerMatches + 局部 ref，绝不写 recordStore
    const [matchesResult] = await Promise.allSettled([
      other ? loadOtherMatches() : recordStore.updateRecentMatches()
    ])
    // 4) 他人模式的档案卡 / 段位是补充信息，失败不改这一页的错误态
    if (other) await loadOtherSummoner()
    const failure =
      matchesResult.status === 'rejected'
        ? matchesResult
        : summonerResult.status === 'rejected'
          ? summonerResult
          : null
    loadError.value = failure ? errorMessage(failure.reason) : ''
    // 列表接口不一定带 platformId（SGP 源就没有），此时**不要**用空串覆盖
    // `summoner.load()` 从 `/lol-chat/v1/me` 拿到的大区，否则顶栏会变成「未知大区」
    const nextPlatformId = other ? otherPlatformId.value : recordStore.recentMatches?.platformId
    if (nextPlatformId) configStore.platformId.value = nextPlatformId
  }

  /** 手动刷新 / 重试：拉一次真实数据，失败的接口不阻塞其它接口 */
  async function refresh(): Promise<void> {
    if (refreshing.value) {
      // 已经在拉了：把这次也记下来，等当前这次跑完再补一次
      refreshQueued = true
      return
    }
    refreshing.value = true
    try {
      do {
        refreshQueued = false
        await loadOnce()
      } while (refreshQueued)
    } finally {
      updatedAt.value = Date.now()
      refreshing.value = false
      loadFinished.value = true
    }
    // 之前拉失败的详情（比如中途断连）在这里补一次
    const retryIds = options
      .late()
      .filteredGames.map((game) => game.gameId)
      .filter((gameId): gameId is number => Boolean(gameId))
    // 首屏只等前 8 局：LCU 单局详情实测 ~1.4s，等全部（13~20 局）会把首屏拖到 8 秒
    await options.late().ensureGameDetails(retryIds.slice(0, 8))
    // 其余在空闲时补拉，滚到下面时数据已经到了
    const restIds = retryIds.slice(8)
    if (restIds.length) {
      const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => void })
        .requestIdleCallback
      if (idle) idle(() => void options.late().ensureGameDetails(restIds))
      else setTimeout(() => void options.late().ensureGameDetails(restIds), 300)
    }
  }

  /** 错误态的「立即重试」 */
  async function retryLoad(): Promise<void> {
    await refresh()
  }

  /* ---------------- 四态 ---------------- */

  const connectionError = computed(() => connection.error.value)
  const disconnected = computed(() => !connection.connected.value && connection.tried.value)
  const errorReason = computed(() => loadError.value || connectionError.value)

  const emptyReason = computed(() => {
    const filtered = options.late().filteredGames.length > 0
    if (options.viewingOther.value) {
      // 他人模式必须说清是谁、以及为什么是空的（没打过 / 隐私 / 筛选筛没了）
      return filtered
        ? `「${options.late().viewedName}」在当前筛选条件下没有对局，换一个模式或点「全部」看看。`
        : `「${options.late().viewedName}」最近没有可查看的对局，或该玩家设置了隐私（对局记录不可见）。`
    }
    return filtered
      ? '当前筛选条件下没有对局，换一个模式或点「全部」看看。'
      : '该召唤师最近 7 天内没有进行过匹配对局。可以先打一局，或点「刷新战绩」重试。'
  })

  /** 对局区当前该显示哪一态；成功态返回 null（正常渲染列表） */
  const recordState = computed<'loading' | 'error' | 'empty' | 'disconnected' | null>(() => {
    if (disconnected.value) return 'disconnected'
    if (loadFinished.value && errorReason.value) return 'error'
    if (loading.value) return 'loading'
    if (!options.late().matchRows.length) return 'empty'
    return null
  })

  /** 覆盖 `StatusCard` 的设计稿文案：错误态必须说真实原因，空态区分「没打过」和「筛没了」 */
  const statusSub = computed(() => {
    const state = recordState.value
    if (state === 'error') return errorReason.value
    if (state === 'empty') return emptyReason.value
    return undefined
  })

  const statusTitle = computed(() => {
    if (recordState.value === 'error') return '战绩拉取失败'
    // 他人模式的空态：标题带上是谁，避免看着像「我没有对局」
    if (recordState.value === 'empty' && options.viewingOther.value) {
      return `「${options.late().viewedName}」最近没有对局记录`
    }
    return undefined
  })

  /** 状态卡的 `@action`：retry/refresh 重新拉，reconnect/pick-path 走连接层 */
  function onStatusAction(key: string): void {
    if (key === 'retry' || key === 'refresh') {
      void retryLoad()
      return
    }
    if (key === 'reconnect') {
      void connection.reconnect()
      return
    }
    if (key === 'pick-path') void connection.pickInstallPath()
    // 其它 key（region / logs）本页没有对应能力，忽略即可
  }

  /* ---------------- 生命周期 ---------------- */

  onMounted(async () => {
    try {
      await refresh()
    } finally {
      loading.value = false
    }
  })

  /** 连接是异步自动重试的：从「未连接」变成「已连接」时补拉一次（没连上时不发请求） */
  watch(
    () => connection.connected.value,
    (isConnected, wasConnected) => {
      if (isConnected && !wasConnected) void refresh()
    }
  )

  /**
   * 路由 query 变化（他人模式开关 / 换一个人）→ 清掉上一个人的数据与展开态后重拉。
   * 首屏不在这里（`onMounted` 里那次 `refresh()` 已经包含）。
   * `name` 只是显示兜底，只有 `puuid` 变了才需要重新请求。
   */
  watch([options.queryPuuid, options.queryName], async ([puuid], [previousPuuid]) => {
    if (puuid === previousPuuid) return
    options.resetExpanded()
    otherMatches.value = []
    otherProfile.value = null
    otherTierByQueue.value = new Map()
    loadError.value = ''
    loading.value = true
    try {
      await refresh()
    } finally {
      loading.value = false
    }
  })

  /**
   * 模式翻转时用正确的数据源再拉一次。
   * 触发场景：`?puuid=<我自己的 puuid>`（从记分板点到我自己）时，如果我自己的资料
   * 比这次请求晚拿到（自动连接在别处同时拉资料，`summoner.load()` 会直接返回），
   * 会先按他人模式拉一次，资料到了再翻回「自己」—— 这时必须回到 `recordStore`，
   * 否则页面拿不到列表。刷新期间显示骨架，避免闪一下空态。
   */
  watch(options.viewingOther, async (isOther, wasOther) => {
    if (isOther === wasOther) return
    options.resetExpanded()
    loading.value = true
    try {
      await refresh()
    } finally {
      loading.value = false
    }
  })

  return {
    refreshing,
    updatedAt,
    loadError,
    loading,
    loadFinished,
    otherMatches,
    otherPage,
    otherPageRange,
    otherPlatformId,
    otherProfile,
    otherTierByQueue,
    friends,
    lpNotification,
    recentSummoners,
    recentSummonerIcons,
    refresh,
    retryLoad,
    loadOtherMatches,
    loadRecentlyPlayed,
    loadLpChange,
    loadFriends,
    connectionError,
    disconnected,
    errorReason,
    recordState,
    statusSub,
    statusTitle,
    onStatusAction
  }
}
