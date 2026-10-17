<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useRoute } from 'vue-router'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import Chip from '@renderer/components/ui/Chip.vue'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import MatchRow from '@renderer/components/ui/MatchRow.vue'
import MatchDetail from './MatchDetail.vue'
import MiniBarChart from '@renderer/components/ui/MiniBarChart.vue'
import ProgressRow from '@renderer/components/ui/ProgressRow.vue'
import SectionHeader from '@renderer/components/ui/SectionHeader.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import WinRateDonut from '@renderer/components/ui/WinRateDonut.vue'
import type { MatchRowData, MiniBar, SegmentOption } from '@renderer/components/ui/types'
import { MAX_BADGES } from '@renderer/components/ui/badge'
import {
  countOnlineFriends,
  getFriends,
  getGameDetails,
  getLpChangeNotification,
  getRecentlyPlayedSummoners,
  getSummonerByPuuid,
  getSummonerMatches,
  sgpGetMatchHistorySummary
} from '@renderer/api'
import { getQueue } from '@renderer/constant'
import { useRuneIndex } from '@renderer/utils/runes'
import { getItemIconUrl, getProfileIconUrl, getSpellIconUrl } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
import { useConfigStore } from '@renderer/store/config'
import { useRecordStore } from '@renderer/store/record'
import { useSummonerStore } from '@renderer/store/summoner'
import type {
  BulkTier,
  LolChatFriend,
  RankedLpNotification,
  RecentlyPlayedSummoner,
  SummonerProfile
} from '@renderer/types/lcu'
import type { Game, Matches, Participant, Stat } from '@renderer/types/match'
import type { HighestRankedEntry } from '@renderer/types/rank'
import { getChampionIconUrl, lcuGet, lcuVector } from '@renderer/utils'
import { useConnection } from '@renderer/utils/connection'
import {
  formatDuration,
  groupNumber,
  kdaRatio,
  kdaText,
  laneName,
  perMinute,
  timeAgo
} from '@renderer/utils/format'
import { rankEmblem, rankLabel } from '@renderer/utils/rank'
import { routerPush } from '@renderer/router'
import { sgpGamesToLcu } from '@renderer/utils/sgp-game'
import type { SgpGameSummary } from '@renderer/types/sgp'

/**
 * `RankedLpNotification` 在 `types/lcu.ts` 里按未知字段兜底写成了索引签名，
 * 这里只补一个本页面要读的可选字段（不改 types/ 目录）。
 */
type LpChange = RankedLpNotification & { division?: string }

const recordStore = useRecordStore()
const championStore = useChampionStore()
/** 符文 id/系 id → 图标（列表行 L1 的 Config 要用） */
const runeIndex = useRuneIndex()
const summoner = useSummonerStore()
/** 我的召唤师头像（DDragon profileicon）；拿不到就空串，`Avatar` 会退回首字占位 */
const myAvatarUrl = computed(() => getProfileIconUrl(summoner.profile?.profileIconId))
const configStore = useConfigStore()
/** 连接状态只读 `utils/connection`，本页不自己写连接逻辑 */
const connection = useConnection()

/* ------------------------------------------------------------------ *
 * 查看他人（路由契约：`/record?puuid=<puuid>&name=<gameName>`）
 *
 * - `puuid` 存在且**不等于我自己的 puuid** → 「查看他人」模式；
 * - 没有 `puuid`，或 `puuid === 我` → 还是现在的「我的战绩」。
 *
 * 入口在别的页面（对局详情记分板 / 顶部搜索框），本页只认 query。
 * 他人模式**不写 `useRecordStore()`** —— 那是我自己的分页状态，
 * 写进去会污染我的列表；他人模式的列表与分页都用本页的局部 ref。
 * ------------------------------------------------------------------ */
const route = useRoute()

/** query 里的值可能是数组（同名参数），统一收敛成字符串 */
function queryText(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' ? raw : ''
}

/** query 里的 puuid（空串 = 看我自己） */
const queryPuuid = computed(() => queryText(route.query.puuid))
/** query 里的 gameName，只作资料接口还没拿到时的显示兜底 */
const queryName = computed(() => queryText(route.query.name))

/**
 * 是不是「查看他人」。
 * 我自己的 puuid 还没拿到时（首次自动连接期间）先按他人模式走，
 * 但 `refresh()` 会**先**把 `summoner.load()` 跑完再决定去哪儿拉数据，
 * 所以真正发请求时这个判断已经是准的（`?puuid=我自己的 puuid` 会退回我的战绩）。
 */
const viewingOther = computed(
  () => Boolean(queryPuuid.value) && queryPuuid.value !== summoner.profile?.puuid
)

const filter = ref<string | number>('all')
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

const FILTERS: SegmentOption[] = [
  { label: '全部', value: 'all' },
  { label: '单双排', value: 420 },
  { label: '灵活组排', value: 440 },
  { label: '大乱斗', value: 450 }
]

/** 段位卡的两个排位队列（顺序和设计稿一致） */
const RANK_CARDS = [
  { queue: '单双排位', key: 'RANKED_SOLO_5x5' },
  { queue: '灵活组排', key: 'RANKED_FLEX_SR' }
] as const

/** LCU 的 `division` 是数字 1-4，`rankLabel` 要罗马数字（和对局详情页同一个做法） */
const ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }

/** 好友列表接口失败 / 未连接时的兜底文案（照抄设计稿） */
const FRIENDS_ONLINE_MOCK = 12

/**
 * 设计稿里「近 7 日 LP 变化」的**曲线**部分。
 * LCU 只提供 `current-lp-change-notification`（**只有当前这一次变化，没有历史**），
 * 近 7 日的历史曲线只能从接入那天开始本地累计（见 docs/lcu-api-opportunities.md §2.1）。
 */
// TODO(数据源): 历史 LP 曲线需要本地持久化（从接入起轮询 getLpChangeNotification 攒）或第三方战绩源
const LP_TREND_MOCK = {
  delta: '+124',
  unit: 'LP 净增长',
  bars: [34, 48, 26, 58, 40, 66, 78],
  /** 显式标注成 MiniBar['tone']，下面按索引取值才不会退化成 string */
  tones: ['win', 'win', 'loss', 'win', 'loss', 'win', 'accent'] as MiniBar['tone'][],
  labels: ['一', '二', '三', '四', '五', '六', '日']
}

/** 好友列表（GET /lol-chat/v1/friends，实测 44 位；空数组 = 还没拿到 → 回退设计稿文案） */
const friends = ref<LolChatFriend[]>([])

/**
 * LP 变化通知（GET /lol-ranked/v1/current-lp-change-notification）。
 * 实测 204（data 为 null）= 当前没有变化；有变化时才返回 LolRankedLcuLeagueNotification。
 */
const lpNotification = ref<LpChange | null>(null)

/* --------------------------- 他人模式的局部状态 --------------------------- */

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

/** 当前页面显示谁的对局：他人模式 = 局部列表，自己 = recordStore；采集模式下 = SGP 扫回来的那批 */
const games = computed<Game[]>(() => {
  if (collectedGames.value) return collectedGames.value
  return viewingOther.value ? otherMatches.value : (recordStore.recentMatches?.games?.games ?? [])
})

/* -------------------------------- 滚动到顶部浮标（设计稿 zRdg0 最后一行） */
/*
 * 列表顶部放一个哨兵，滚出视口就浮出「回到顶部」按钮。
 * 滚动容器是布局层的 `.shell__content`（overflow: auto），
 * 所以用 root: null 按视口判定即可 —— 被内层滚动裁掉时也算不可见。
 */
const listSentinel = ref<HTMLElement | null>(null)
const showBackToTop = ref(false)
let sentinelObserver: IntersectionObserver | null = null

function scrollToTop(): void {
  const scroller = document.querySelector('.shell__content')
  if (scroller) {
    scroller.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
  if (!listSentinel.value || typeof IntersectionObserver === 'undefined') return
  sentinelObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      showBackToTop.value = Boolean(entry) && !entry.isIntersecting
    },
    { threshold: 0 }
  )
  sentinelObserver.observe(listSentinel.value)
})

onBeforeUnmount(() => {
  sentinelObserver?.disconnect()
  sentinelObserver = null
})
/* ---------------------------------------------------- 采集模式（设计稿 zRdg0） */
/*
 * 常规页走 LCU（一页 20 场）；**采集模式用 SGP**，一次 100 场、连拉几页，
 * 用来「把一个英雄/一个队列的历史一次扫出来」。所以：
 * - 采集中：分页与筛选禁用（设计稿 DisabledToolbar），顶部换成采集横幅
 * - 横幅显示「已收集 N 页 / 已扫描 M 场 / 命中 K 场」，可中止，也可回到常规页
 */
const SGP_PAGE_SIZE = 100
const COLLECT_MAX_PAGES = 12

const collectedGames = ref<Game[] | null>(null)
const collecting = ref(false)
const collectPages = ref(0)
const collectScanned = ref(0)
const collectError = ref('')
/** 每次开始采集递增；异步回来的旧批次发现代际不一致就丢弃 */
let collectToken = 0

/** 命中数 = 当前筛选条件下这批采集结果里有几场 */
const collectHits = computed(() => filteredGames.value.length)

/**
 * 采集模式下**客户端分页**：一次可能扫回来七八百场，全塞进 DOM 会卡死，
 * 而且设计稿 zRdg0 的工具栏本来就带 `3 / 12` 这种页码。
 */
const COLLECT_PAGE_SIZE = 100
const collectPage = ref(1)
const collectPageCount = computed(() =>
  Math.max(1, Math.ceil(filteredGames.value.length / COLLECT_PAGE_SIZE))
)
/** 采集模式下当前页的 100 场；常规模式就是全部 20 场 */
const collectPageStart = computed(() => (collectPage.value - 1) * COLLECT_PAGE_SIZE)
const visibleGames = computed(() => {
  if (!collectedGames.value) return filteredGames.value
  return filteredGames.value.slice(
    collectPageStart.value,
    collectPageStart.value + COLLECT_PAGE_SIZE
  )
})
const visibleRows = computed(() => {
  if (!collectedGames.value) return matchRows.value
  return matchRows.value.slice(collectPageStart.value, collectPageStart.value + COLLECT_PAGE_SIZE)
})

/** 筛选变化后回到第一页（否则可能停在一个空页） */
watch(filter, () => {
  collectPage.value = 1
})

async function startCollect(): Promise<void> {
  if (collecting.value) return
  const puuid = viewerPuuid.value
  if (!puuid) {
    collectError.value = '还没拿到召唤师 puuid，无法采集'
    return
  }
  const token = ++collectToken
  collecting.value = true
  collectError.value = ''
  collectPages.value = 0
  collectScanned.value = 0
  collectedGames.value = []

  try {
    for (let page = 0; page < COLLECT_MAX_PAGES; page++) {
      if (token !== collectToken) return
      const result = await sgpGetMatchHistorySummary<{ games?: unknown[] }>(puuid, {
        startIndex: page * SGP_PAGE_SIZE,
        count: SGP_PAGE_SIZE,
        // 他人模式且跨区时才要显式给服务器（腾讯服是 TENCENT_<platform>）
        sgpServerId: otherPlatformId.value ? `TENCENT_${otherPlatformId.value}` : undefined
      })
      if (token !== collectToken) return
      if (result.status !== 200 || !Array.isArray(result.data?.games)) {
        collectError.value =
          result.error ||
          `SGP 返回 ${result.status}，采集停止（已拿到的 ${collectScanned.value} 场仍可看）`
        return
      }
      const batch = sgpGamesToLcu(result.data.games as SgpGameSummary[])
      if (!batch.length) {
        // 翻到头了
        return
      }
      collectedGames.value = [...(collectedGames.value ?? []), ...batch]
      collectPages.value = page + 1
      collectScanned.value += batch.length
      if (batch.length < SGP_PAGE_SIZE) return
    }
  } catch (error) {
    collectError.value = (error as Error).message
  } finally {
    if (token === collectToken) collecting.value = false
  }
}

/** 中止：只停循环，已经采到的仍留在列表里 */
function stopCollect(): void {
  collectToken += 1
  collecting.value = false
}

/** 回常规页：丢掉采集结果，重新拉 LCU 的第一页 */
async function backToNormal(): Promise<void> {
  collectToken += 1
  collecting.value = false
  collectedGames.value = null
  collectPages.value = 0
  collectScanned.value = 0
  collectError.value = ''
  expandedGameId.value = null
  await refresh()
}

/**
 * 当前档案卡/对局属于谁：他人模式就是 query 里的那个人。
 * 对局展开态的内嵌 `MatchDetail` 也用它当 `my-puuid`，
 * 这样记分板里高亮的「我方」就是被查看的人（而不是我）。
 */
const viewerPuuid = computed(() =>
  viewingOther.value ? queryPuuid.value : (summoner.profile?.puuid ?? '')
)
const viewedName = computed(() => {
  if (!viewingOther.value) return summoner.gameName || '未获取到召唤师'
  const profile = otherProfile.value
  return profile?.gameName || profile?.displayName || queryName.value || '未知召唤师'
})
const viewedTagLine = computed(() =>
  viewingOther.value ? (otherProfile.value?.tagLine ?? '') : summoner.tagLine
)
const viewedLevel = computed(() =>
  viewingOther.value ? (otherProfile.value?.summonerLevel ?? 0) : summoner.level
)
const viewedInitial = computed(() => viewedName.value.slice(0, 1))
const viewedAvatarUrl = computed(() =>
  viewingOther.value ? getProfileIconUrl(otherProfile.value?.profileIconId) : myAvatarUrl.value
)

/* --------------------------------------------------------------- DEV 预览通道 */
/*
 * `KATA_DEV_PREVIEW=1` 时，每条对局右侧会出现「看对局助手」：
 * 跳到 `/game?preview=<gameId>`，对局助手页会把这一局的 10 个人当成「正在选人」渲染。
 * 没开这个环境变量时按钮根本不出现。
 */
const devPreview = ref(false)
const router = useRouter()

onMounted(async () => {
  const flags = await window.api.devFlags().catch(() => ({ preview: false }))
  devPreview.value = Boolean(flags?.preview)
})

function openGamePreview(gameId?: number): void {
  if (!gameId) return
  void router.push({ path: '/game', query: { preview: String(gameId) } })
}

/* -------------------------------------------------- 分页（设计稿 MatchHeader 的 PageSize / Pager） */
/*
 * 我自己的对局走 recordStore 的 page / pageRange（`updateRecentMatches()` 用它们算 begIndex/endIndex），
 * 他人模式走页面自己的 otherPage / otherPageRange。这里只做 UI 与两边分发。
 */
/* Header 的两个下拉（设计稿 MatchHeader 的 QueueSel / PageSize） */
const queueOpen = ref(false)
const sizeOpen = ref(false)
const queueLabel = computed(() => {
  const hit = FILTERS.find((option) => option.value === filter.value)
  return hit && hit.value === 'all' ? '全部队列' : (hit?.label ?? '全部队列')
})
function pickQueue(value: string | number): void {
  filter.value = value
  queueOpen.value = false
}
function pickPageSize(value: string | number): void {
  sizeOpen.value = false
  void changePageSize(value)
}

const PAGE_SIZE_OPTIONS: SegmentOption[] = [
  { label: '20', value: 20 },
  { label: '50', value: 50 },
  { label: '100', value: 100 }
]

/** 当前页码（两种模式各自一份） */
const currentPage = computed(() => (viewingOther.value ? otherPage.value : recordStore.page))
/** 每页条数 */
const pageSize = computed(() =>
  viewingOther.value ? otherPageRange.value : recordStore.pageRange || 20
)
/** 总页数：LCU 的 product 里带 gameCount（该账号近期的总场次） */
const totalGames = computed(() => {
  const games = viewingOther.value
    ? otherMatches.value.length
    : (recordStore.recentMatches?.games?.gameCount ?? 0)
  return Math.max(games, matchRows.value.length)
})
const totalPages = computed(() => Math.max(1, Math.ceil(totalGames.value / pageSize.value)))

async function goPage(next: number): Promise<void> {
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === currentPage.value) return
  expandedGameId.value = null
  if (viewingOther.value) {
    otherPage.value = target
    await loadOtherMatches()
  } else {
    recordStore.page = target
    await recordStore.updateRecentMatches()
  }
}

async function changePageSize(value: string | number): Promise<void> {
  const size = Number(value) || 20
  expandedGameId.value = null
  if (viewingOther.value) {
    otherPageRange.value = size
    otherPage.value = 1
    await loadOtherMatches()
  } else {
    recordStore.pageRange = size
    recordStore.page = 1
    await recordStore.updateRecentMatches()
  }
}

/** 展开中的对局：点某一行展开设计稿 i7WJ81 的「对局展开态」 */
const expandedGameId = ref<number | null>(null)

function toggleDetail(gameId?: number): void {
  if (!gameId) return
  expandedGameId.value = expandedGameId.value === gameId ? null : gameId
}

/*
 * 筛选（设计稿 MatchHeader 的「筛选」按钮）：队列（Segmented）+ 结果 + 英雄，全部前端过滤。
 * 队列走 `filter`，结果/英雄走下面的两项，二者可叠加。
 */
const resultFilter = ref<'all' | 'win' | 'lose'>('all')
const championFilter = ref<number>(0)
const filterOpen = ref(false)

/** 当前列表里出现过的英雄（用来做英雄筛选的下拉） */
const championOptions = computed(() => {
  const seen = new Map<number, string>()
  for (const game of games.value) {
    const me = myParticipantOf(game)
    if (!me?.championId || seen.has(me.championId)) continue
    const champions = (championStore.champions ?? {}) as Record<
      string,
      { key: string; name: string }
    >
    const hit = Object.values(champions).find((item) => String(item.key) === String(me.championId))
    seen.set(me.championId, hit?.name ?? `英雄 ${me.championId}`)
  }
  return [...seen.entries()].map(([id, name]) => ({ id, name }))
})

const activeFilterCount = computed(
  () => (resultFilter.value === 'all' ? 0 : 1) + (championFilter.value ? 1 : 0)
)

function clearFilters(): void {
  resultFilter.value = 'all'
  championFilter.value = 0
}

/** 某一局里「被查看的那个人」对应的 participant（列表接口只返回他自己那一份） */
function myParticipantOf(game: Game): Participant | undefined {
  const puuid = viewerPuuid.value
  const identity = (game.participantIdentities ?? []).find((item) => item.player?.puuid === puuid)
  if (!identity) {
    // 兜底：列表接口通常只给一条 participant，直接用它
    return (game.participants ?? [])[0]
  }
  return (game.participants ?? []).find((item) => item.participantId === identity.participantId)
}

/** 某一局里我自己的胜负与英雄 */
function myResultOf(game: Game): { win: boolean; championId: number } | null {
  const me = myParticipantOf(game)
  if (!me) return null
  return { win: Boolean(me.stats?.win), championId: Number(me.championId ?? 0) }
}

const filteredGames = computed<Game[]>(() => {
  let list = games.value
  if (filter.value !== 'all') list = list.filter((game) => game.queueId === filter.value)
  if (resultFilter.value !== 'all') {
    list = list.filter((game) => {
      const mine = myResultOf(game)
      return mine ? mine.win === (resultFilter.value === 'win') : false
    })
  }
  if (championFilter.value) {
    list = list.filter((game) => myResultOf(game)?.championId === championFilter.value)
  }
  return list
})

/* ------------------------------------------------------------------ *
 * 战绩标签（设计稿 todo.md §4）
 *
 * - **只用自己 stats 就能算**：多杀（双/三/四/五杀，N 为 0 不加）、完美KDA（0 死亡）。
 *   直接读对局列表里自己那一份，不用额外请求。
 * - **必须全场 10 人**：最高伤害 / 最高承伤 / 最高治疗 / 最高补刀 / 最高参团 / MVP。
 *   对局列表只返回自己那一份，所以按 `gameId` 拉 `getGameDetails()`（实测返回全部 10 人），
 *   只对**当前筛选出的行**并发拉取，带 `Map<gameId, Game>` 缓存，失败的局就只显示自身标签。
 * - **不做**：`单杀xN`（LCU 对局数据里没有单杀字段，不造假）、
 *   `最高护盾`（`Stat` 里没有护盾类字段，不硬凑）、
 *   `最高参团`（`Stat` 里没有团队控制/参团字段，只能用「击杀参与率」近似，
 *   而那个口径已经用在 MVP 上了，不重复出标签）。
 * ------------------------------------------------------------------ */

/** gameId → 全场详情（拉失败的不进缓存，之后重试还能补上） */
const gameDetailCache = ref<Map<number, Game>>(new Map())
/** 已经发起过请求的 gameId，避免重复请求 */
const detailRequested = new Set<number>()
/** 详情缓存版本号：`Map` 原地 set 也会变，但显式版本号让依赖关系更清楚 */
const detailVersion = ref(0)
/** 同时最多几个详情请求（20 局一次性并发会打爆 LCU） */
const DETAIL_CONCURRENCY = 4

/** 并发拉取对局详情（失败只跳过，不影响其它局） */
async function ensureGameDetails(gameIds: number[]): Promise<void> {
  const queue = [...new Set(gameIds)].filter((gameId) => {
    if (!gameId || gameDetailCache.value.has(gameId)) return false
    if (detailRequested.has(gameId)) return false
    detailRequested.add(gameId)
    return true
  })
  if (!queue.length) return
  let cursor = 0
  const worker = async (): Promise<void> => {
    while (cursor < queue.length) {
      const gameId = queue[cursor++]
      try {
        const detail = await getGameDetails<Game>(gameId)
        if (detail?.participants?.length) {
          gameDetailCache.value.set(gameId, detail)
        } else {
          detailRequested.delete(gameId) // 没拿到有效数据，允许下次重试
        }
      } catch {
        detailRequested.delete(gameId)
      }
      detailVersion.value += 1
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(DETAIL_CONCURRENCY, queue.length) }, () => worker())
  )
}

/** 拿「全场 10 人」里的第一名；全场都没数据（全 0）时返回 undefined，不硬给标签 */
function leaderValue(
  detail: Game | undefined,
  pick: (stats: Stat, participantId: number) => number
): number | undefined {
  let best: number | undefined
  for (const participant of detail?.participants ?? []) {
    const stats = participant.stats
    if (!stats) continue
    const value = pick(stats, participant.participantId)
    if (!Number.isFinite(value)) continue
    if (best === undefined || value > best) best = value
  }
  return best !== undefined && best > 0 ? best : undefined
}

/** 补刀 = 线上补刀 + 野怪 */
function csOf(stats: Stat): number {
  return (stats.totalMinionsKilled ?? 0) + (stats.neutralMinionsKilled ?? 0)
}

/** 某个参与者的击杀参与率（他参团击杀 / 他所在队伍总击杀） */
function killParticipation(detail: Game, teamId: number, stats: Stat): number {
  const teamKills = (detail.participants ?? [])
    .filter((item) => item.teamId === teamId)
    .reduce((sum, item) => sum + (item.stats?.kills ?? 0), 0)
  return teamKills ? ((stats.kills + stats.assists) / teamKills) * 100 : 0
}

/**
 * **MVP 启发式**（LCU 没有 MVP 字段，这里不做假字段）。
 * 口径：`击杀参与率(%) + KDA × 8 + 输出伤害占比(%) × 0.6`，在**全场 10 人**里取第一；
 * 第一不在胜方就退到胜方里分数最高的那个（MVP 不发给败方）。
 */
function isMvp(detail: Game, stats: Stat): boolean {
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

/**
 * 一局的战绩标签（按优先级最多 `MAX_BADGES` 个）：
 * `MVP` > 多杀 > `最高伤害` > `完美KDA` > 其它（最高承伤/治疗/补刀）。
 * 详情没拉到（`detail` 为 undefined）时只有多杀和完美KDA 这类自身标签。
 */
function badgesOf(detail: Game | undefined, stats: Stat): string[] {
  const badges: string[] = []
  if (detail && isMvp(detail, stats)) badges.push('MVP')
  if ((stats.doubleKills ?? 0) > 0) badges.push(`双杀x${stats.doubleKills}`)
  if ((stats.tripleKills ?? 0) > 0) badges.push(`三杀x${stats.tripleKills}`)
  if ((stats.quadraKills ?? 0) > 0) badges.push(`四杀x${stats.quadraKills}`)
  if ((stats.pentaKills ?? 0) > 0) badges.push(`五杀x${stats.pentaKills}`)
  // `单杀xN`：这一档是「单杀/双杀/三杀/四杀/五杀」的多杀递进，
  // 所以单杀 = 没有进入多杀的击杀数 = kills - (2×双 + 3×三 + 4×四 + 5×五)。
  // （LCU 实测没有 soloKills 字段，这里不是 1v1 单杀的意思）
  const multiKills =
    2 * (stats.doubleKills ?? 0) +
    3 * (stats.tripleKills ?? 0) +
    4 * (stats.quadraKills ?? 0) +
    5 * (stats.pentaKills ?? 0)
  const singleKills = (stats.kills ?? 0) - multiKills
  if (singleKills > 0) badges.push(`单杀x${singleKills}`)
  if (
    detail &&
    (stats.totalDamageDealtToChampions ?? 0) > 0 &&
    stats.totalDamageDealtToChampions ===
      leaderValue(detail, (each) => each.totalDamageDealtToChampions ?? 0)
  ) {
    badges.push('最高伤害')
  }
  if ((stats.deaths ?? 0) === 0) badges.push('完美KDA')
  if (
    detail &&
    (stats.totalDamageTaken ?? 0) > 0 &&
    stats.totalDamageTaken === leaderValue(detail, (each) => each.totalDamageTaken ?? 0)
  ) {
    badges.push('最高承伤')
  }
  if (
    detail &&
    (stats.totalHeal ?? 0) > 0 &&
    stats.totalHeal === leaderValue(detail, (each) => each.totalHeal ?? 0)
  ) {
    badges.push('最高治疗')
  }
  if (detail && csOf(stats) > 0 && csOf(stats) === leaderValue(detail, (each) => csOf(each))) {
    badges.push('最高补刀')
  }
  // TODO(party): 开黑组队角标需要按 game 统计同队开黑人数，本轮只做标签
  return badges.slice(0, MAX_BADGES)
}

/** 当前筛选出的行发生变化（首屏 / 切筛选）就把这些局的详情补齐 */
watch(
  () => filteredGames.value.map((game) => game.gameId),
  (gameIds) => {
    void ensureGameDetails((gameIds ?? []).filter((gameId): gameId is number => Boolean(gameId)))
  },
  { immediate: true }
)

/** 某个人在某一局的 participant（按 puuid 认人；认不出来返回 undefined，不猜） */
function participantOf(game: Game, puuid?: string): Game['participants'][number] | undefined {
  if (!puuid) return undefined
  const identity = (game.participantIdentities ?? []).find((item) => item.player?.puuid === puuid)
  if (!identity) return undefined
  return game.participants?.find((item) => item.participantId === identity.participantId)
}

/**
 * 「被查看的人」在某一局的 participant（自己和他人共用一个口径）：
 * 先按 `viewerPuuid` 在 `participantIdentities` 里认人；
 * - 他人模式实测列表里 `games[].participants[0]` 就是这个人（而且列表只返回 TA 那一份），
 *   所以认不出身份时用第一条 participant 兜底；
 * - 我自己那份保持原来的行为（认不出就用第一条身份对应的 participant）。
 */
function viewerParticipant(game: Game): Game['participants'][number] | undefined {
  const hit = participantOf(game, viewerPuuid.value)
  if (hit) return hit
  if (viewingOther.value) return game.participants?.[0]
  const list = game.participantIdentities ?? []
  return game.participants?.find((item) => item.participantId === list[0]?.participantId)
}

/** gameId → 被查看的人这局的胜负；「最近队友」用它给队友算胜场 */
const winByGameId = computed<Map<number, boolean>>(() => {
  const map = new Map<number, boolean>()
  for (const game of games.value) {
    const stats = viewerParticipant(game)?.stats
    if (game.gameId && stats) map.set(game.gameId, Boolean(stats.win))
  }
  return map
})

/** DDragon 里查英雄名；查不到返回空串（避免拼出 undefined.png） */
function championEntry(championId?: number): { name: string; icon: string } | null {
  if (!championId) return null
  const champions = (championStore.champions ?? {}) as Record<string, { key: string; name: string }>
  const hit = Object.values(champions).find((item) => String(item.key) === String(championId))
  if (!hit) return null
  return { name: hit.name, icon: getChampionIconUrl(championId) }
}

/** 地图英文名 → 设计稿里的中文名（L3 那一行） */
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
  'Crash Site': '坠机现场'
}

function mapLabel(map?: string): string {
  if (!map) return ''
  return MAP_LABELS[map] ?? map
}

/** 伤害数值 → 设计稿那种 `32.4K` */
function formatDamage(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`
  return String(Math.round(value))
}

/** 详情 → Roster 一列（按 teamId 过滤，名字取 gameName/summonerName） */
function rosterOf(detail: Game, teamId: number): { icon?: string; name: string }[] {
  return (detail.participants ?? [])
    .filter((item) => Number(item.teamId) === teamId)
    .map((item) => {
      const identity = (detail.participantIdentities ?? []).find(
        (entry) => entry.participantId === item.participantId
      )
      const name = identity?.player?.gameName || identity?.player?.summonerName || '未知玩家'
      return { icon: getChampionIconUrl(item.championId), name }
    })
}

const matchRows = computed<MatchRowData[]>(() => {
  // 显式读一下版本号，详情缓存变化后这个 computed 一定会重算
  void detailVersion.value
  return filteredGames.value.map((game) => {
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
    // 详情还没拉到时 badgesOf 只给「自身」标签（多杀 / 完美KDA），不编全场类标签
    const detail = game.gameId ? gameDetailCache.value.get(game.gameId) : undefined
    // 双招 + 符文（列表接口本身就带 spell1Id/spell2Id 与 perk0/perkPrimaryStyle/perkSubStyle）
    const spellIcons = [
      getSpellIconUrl(participant?.spell1Id ?? 0),
      getSpellIconUrl(participant?.spell2Id ?? 0)
    ]
    const runeIcons = {
      keystone: stats?.perk0 ? runeIndex.iconOf(stats.perk0) : undefined,
      primary: stats?.perkPrimaryStyle ? runeIndex.styleIconUrl(stats.perkPrimaryStyle) : undefined,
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
    // 整局 10 人名单（详情里的 participantIdentities 带 gameName）
    const roster = detail ? { blue: rosterOf(detail, 100), red: rosterOf(detail, 200) } : undefined
    return {
      win: Boolean(stats?.win),
      championName: champion?.name ?? '未知英雄',
      championIcon: champion?.icon,
      position: laneName(participant?.timeline?.lane, participant?.timeline?.role),
      queue: queue?.tag ?? queue?.description ?? '未知模式',
      kda: kdaText(kills, deaths, assists),
      kdaRatio: `KDA ${kdaRatio(kills, deaths, assists).toFixed(1)}`,
      cs,
      csPerMin: `${perMinute(cs, game.gameDuration).toFixed(1)} /分`,
      items,
      duration: formatDuration(game.gameDuration),
      timeAgo: timeAgo(
        game.gameCreationDate ? Date.parse(game.gameCreationDate) : game.gameCreation
      ),
      badges: stats ? badgesOf(detail, stats) : [],
      spells: spellIcons,
      runes: runeIcons,
      damage,
      map: mapLabel(queue?.map),
      roster
    }
  })
})

/* ------------------------------------------------------------------ *
 * 四态（设计稿帧 D6h8C）
 *
 * - `loading`      首屏还在拉（骨架屏）
 * - `error`        拉取失败 → sub 用真实错误信息，`retry` 重新拉
 * - `disconnected` 没连上 LCU（`useConnection()`）→ `reconnect` / `pick-path`
 * - `empty`        拉完了但当前筛选没有对局
 * 优先级：未连接 > 错误 > 加载 > 空。
 * ------------------------------------------------------------------ */
const connectionError = computed(() => connection.error.value)
const disconnected = computed(() => !connection.connected.value && connection.tried.value)
const errorReason = computed(() => loadError.value || connectionError.value)
const emptyReason = computed(() => {
  const filtered = games.value.length > 0
  if (viewingOther.value) {
    // 他人模式必须说清是谁、以及为什么是空的（没打过 / 隐私 / 筛选筛没了）
    return filtered
      ? `「${viewedName.value}」在当前筛选条件下没有对局，换一个模式或点「全部」看看。`
      : `「${viewedName.value}」最近没有可查看的对局，或该玩家设置了隐私（对局记录不可见）。`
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
  if (!matchRows.value.length) return 'empty'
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
  if (recordState.value === 'empty' && viewingOther.value) {
    return `「${viewedName.value}」最近没有对局记录`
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

/** 错误态的「立即重试」：清掉失败的详情缓存，重新拉一次 */
async function retryLoad(): Promise<void> {
  for (const gameId of [...detailRequested]) {
    if (!gameDetailCache.value.has(gameId)) detailRequested.delete(gameId)
  }
  await refresh()
}

/** 「← 返回我的战绩」：清掉 query（没有 puuid 就是「我的战绩」模式） */
function backToMine(): void {
  routerPush({ path: '/record' })
}

/** 胜率环形图：用当前筛选出的对局算，不写死 */
const summary = computed(() => {
  const rows = matchRows.value
  const wins = rows.filter((row) => row.win).length
  const losses = rows.length - wins
  const percent = rows.length ? Math.round((wins / rows.length) * 100) : 0
  // 趋势：把对局对半分，比较前后半段胜率
  let trend = ''
  if (rows.length >= 6) {
    const half = Math.floor(rows.length / 2)
    const older = rows.slice(half)
    const newer = rows.slice(0, half)
    const rate = (list: MatchRowData[]): number =>
      list.length ? (list.filter((row) => row.win).length / list.length) * 100 : 0
    const diff = Math.round(rate(newer) - rate(older))
    trend =
      diff === 0 ? '与上期持平' : `${diff > 0 ? '↑' : '↓'} 较上期 ${diff > 0 ? '+' : ''}${diff}%`
  }
  return { wins, losses, percent, trend }
})

/**
 * 常用英雄：按**已经拉到的这些对局**现算（他人模式就是用 TA 的对局聚合，不需要额外请求）。
 * 场次 / 胜率都来自 `games` 里被查看的人那一份 `stats`，不是编的。
 */
const topChampions = computed(() => {
  const bucket = new Map<number, { name: string; icon?: string; games: number; wins: number }>()
  for (const game of games.value) {
    const participant = viewerParticipant(game)
    const id = participant?.championId
    if (!id) continue
    const champion = championEntry(id)
    if (!champion) continue
    const entry = bucket.get(id) ?? { name: champion.name, icon: champion.icon, games: 0, wins: 0 }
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
 * （实测 174 条 / 19 局，1 次请求；这个接口只返回**我自己**的最近对局，
 * 所以他人模式不能用它，见下面的 `otherRecentMates`）。
 *
 * 实测两个关键点：
 * 1. 返回里**不含自己**（self entry found in games: 0），所以「我在这局的 teamId」要先用
 *    puuid（若接口给了自己那条）判，判不出来再回退到对局列表 `products/matches` 里我这局的 teamId；
 *    两个都拿不到（例如这一局不在当前分页里）就跳过该局，不猜阵营。
 * 2. 每条记录带 `teamId`，队友 = 同 gameId + 同 teamId + 不是自己。
 */
const recentSummoners = ref<RecentlyPlayedSummoner[]>([])

/** 上面那个接口本身不会 reject 之外的失败（未连接时抛错），失败就保持空数组 */
async function loadRecentlyPlayed(): Promise<void> {
  try {
    recentSummoners.value = (await getRecentlyPlayedSummoners()) ?? []
  } catch {
    recentSummoners.value = []
  }
}

/** 我自己那份「最近队友」：按一起玩过的场次排序，取前 4（设计稿） */
const myRecentMates = computed(() => {
  const myPuuid = summoner.profile?.puuid
  const myTeamByGameId = new Map<number, number>()
  for (const game of games.value) {
    const teamId = participantOf(game, myPuuid)?.teamId
    if (game.gameId && teamId !== undefined) myTeamByGameId.set(game.gameId, teamId)
  }

  const entriesByGameId = new Map<number, RecentlyPlayedSummoner[]>()
  for (const entry of recentSummoners.value) {
    const list = entriesByGameId.get(entry.gameId) ?? []
    list.push(entry)
    entriesByGameId.set(entry.gameId, list)
  }

  const bucket = new Map<string, { name: string; games: number; wins: number }>()
  for (const [gameId, entries] of entriesByGameId) {
    const detail = entries.find((entry) => entry.puuid === myPuuid)
    const teamId = detail?.teamId ?? myTeamByGameId.get(gameId)
    if (teamId === undefined) continue // 判不出阵营，跳过这局，不猜
    const win = winByGameId.value.get(gameId)
    for (const entry of entries) {
      if (!entry.puuid || entry.puuid === myPuuid) continue
      if (entry.teamId !== teamId) continue
      const mate = bucket.get(entry.puuid) ?? { name: entry.gameName ?? '', games: 0, wins: 0 }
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
 * **他人**的最近队友：LCU 没有「某个人的最近队友」接口（`recently-played-summoners`
 * 只给本机这个账号），所以用页面本来就要拉的对局详情缓存 `getGameDetails`（全场 10 人，
 * 已经为战绩标签拉过）真算：同 `gameId` + 同 `teamId` + 不是 TA 本人。
 * 详情还没拉到的局直接跳过（不猜），拉到哪几局就算哪几局。
 */
const otherRecentMates = computed(() => {
  // 显式读版本号：详情缓存变化后这里要重算
  void detailVersion.value
  const bucket = new Map<string, { name: string; games: number; wins: number }>()
  for (const game of filteredGames.value) {
    const gameId = game.gameId
    if (!gameId) continue
    const detail = gameDetailCache.value.get(gameId)
    if (!detail) continue
    const me = viewerParticipant(detail)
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
  viewingOther.value ? otherRecentMates.value : myRecentMates.value
)

/**
 * LP 变化通知是 `{status, data}` 形状：204（data 为 null）表示当前没有变化。
 * 只在这里取 data，拿不到就保持 null，卡片回退设计稿文案。
 */
async function loadLpChange(): Promise<void> {
  try {
    const res = await getLpChangeNotification()
    lpNotification.value = res.ok ? res.data : null
  } catch {
    lpNotification.value = null
  }
}

/** 在线好友数；还没拿到列表时返回 null → 回退设计稿文案 */
const friendsOnline = computed<number | null>(() =>
  friends.value.length ? countOnlineFriends(friends.value) : null
)

async function loadFriends(): Promise<void> {
  try {
    friends.value = (await getFriends()) ?? []
  } catch {
    friends.value = []
  }
}

const lpBars = computed<MiniBar[]>(() =>
  LP_TREND_MOCK.bars.map((height, index) => ({
    height,
    tone: LP_TREND_MOCK.tones[index],
    label: LP_TREND_MOCK.labels[index]
  }))
)

const updatedText = computed(() => timeAgo(updatedAt.value) || '刚刚')

/**
 * LP 卡上的「最近变化」：有真实通知就用真实值，没有就用设计稿文案。
 * LCU 没有 LP 历史接口，柱子（lpBars）仍然是 mock。
 */
const lpDeltaText = computed(() => {
  const delta = lpNotification.value?.leaguePointsDelta
  if (delta === undefined) return LP_TREND_MOCK.delta
  return delta > 0 ? `+${delta}` : `${delta}`
})

const lpDeltaUnit = computed(() => {
  const notification = lpNotification.value
  if (!notification || notification.leaguePointsDelta === undefined) return LP_TREND_MOCK.unit
  // 有真实通知时替换成「最近变化」；段位/小段也带上，例如「最近变化 · 当前 钻石 II」
  if (notification.tier) {
    const rank = rankLabel(notification.tier, notification.division) || notification.tier
    return `最近变化 · 当前 ${rank}`
  }
  return '最近变化'
})

/* ------------------------------------------------------------------ *
 * 他人模式的数据（全部只读 GET，其余接口/写法都复用自己那份）
 * ------------------------------------------------------------------ */

/**
 * 被查看的人的对局列表：`GET /lol-match-history/v1/products/lol/{puuid}/matches`。
 * 实测（国服，别人的 puuid）：200，返回结构和自己那份完全一样，
 * `games[].participants[0]` 就是这个人（`stats.win` 是他的胜负），
 * 所以行映射（英雄 / KDA / 补刀 / 装备 / 胜负）直接复用。
 * 结果只写本页的 `otherMatches`，**不碰 recordStore**。
 */
async function loadOtherMatches(): Promise<void> {
  const puuid = queryPuuid.value
  if (!puuid) return
  otherPage.value = 1
  const begin = (otherPage.value - 1) * otherPageRange.value
  const data = await getSummonerMatches<Matches>(puuid, {
    begIndex: begin,
    endIndex: begin + otherPageRange.value - 1
  })
  // 请求期间用户可能又切到别人了：过期响应直接丢掉，不覆盖新数据
  if (queryPuuid.value !== puuid) return
  otherMatches.value = data?.games?.games ?? []
  otherPlatformId.value = data?.platformId ?? ''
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
      queueTypes: lcuVector(RANK_CARDS.map((card) => card.key))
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
  const puuid = queryPuuid.value
  if (!puuid) return
  let profile: SummonerProfile | null = null
  try {
    profile = await getSummonerByPuuid(puuid)
  } catch {
    profile = null
  }
  // 同上：过期响应不覆盖切换后那个人的档案卡
  if (queryPuuid.value !== puuid) return
  otherProfile.value = profile
  await loadOtherTiers()
}

/** 手动刷新 / 重试：拉一次真实数据，失败的接口不阻塞其它接口 */
async function refresh(): Promise<void> {
  if (refreshing.value) {
    // 已经在拉了：把这次也记下来，等当前这次跑完再补一次
    // （路由在这期间切到别人时，不能被重入保护吞掉）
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
  const retryIds = filteredGames.value
    .map((game) => game.gameId)
    .filter((gameId): gameId is number => Boolean(gameId))
  await ensureGameDetails(retryIds)
}

/** 真正跑一轮：先自己的资料（决定模式），再按模式拉对局列表，最后补他人档案卡 */
async function loadOnce(): Promise<void> {
  // 1) 自己的资料必须先就绪：判断「这个 puuid 是不是我自己」要用它对比
  //    （好友在线 / LP 通知跟着一起发，失败都有各自的兜底）
  const [summonerResult] = await Promise.allSettled([
    summoner.load(true),
    loadFriends(),
    loadLpChange()
  ])
  const other = viewingOther.value
  // 2)「最近队友」：我这份走 recently-played-summoners（1 次请求）；
  //    他人那份用对局详情缓存算，不需要这次请求
  if (!other) await loadRecentlyPlayed()
  // 3) 模式确定后再拉对局列表：他人模式走 getSummonerMatches + 局部 ref，
  //    绝不写 recordStore（那是我的分页状态）
  const [matchesResult] = await Promise.allSettled([
    other ? loadOtherMatches() : recordStore.updateRecentMatches()
  ])
  // 4) 他人模式的档案卡 / 段位是补充信息，失败不改这一页的错误态
  if (other) await loadOtherSummoner()
  // 只有「对局列表」这一路失败才算这一页拉取失败
  const failure =
    matchesResult.status === 'rejected'
      ? matchesResult
      : summonerResult.status === 'rejected'
        ? summonerResult
        : null
  loadError.value = failure ? errorMessage(failure.reason) : ''
  configStore.platformId.value = other
    ? otherPlatformId.value
    : (recordStore.recentMatches?.platformId ?? '')
}

/** 把任意抛出物转成一句能给用户看的真实原因 */
function errorMessage(reason: unknown): string {
  if (reason instanceof Error && reason.message) return reason.message
  if (typeof reason === 'string' && reason) return reason
  return 'LCU 请求失败，拿不到最近对局。'
}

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
watch([queryPuuid, queryName], async ([puuid], [previousPuuid]) => {
  if (puuid === previousPuuid) return
  expandedGameId.value = null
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
watch(viewingOther, async (isOther, wasOther) => {
  if (isOther === wasOther) return
  expandedGameId.value = null
  loading.value = true
  try {
    await refresh()
  } finally {
    loading.value = false
  }
})

/** 段位卡：设计稿里两张（单双 / 灵活），没打过的显示未定级 */
interface RankCard {
  queue: string
  tier: string
  record: string
  /** 他人模式拿不到 LP，用 '—' 占位（不编数字） */
  lp: number | string
  emblem: string
}

/**
 * 徽章图是主进程按需下载的（`kata-emblem://`，见 `src/main/utils/emblems.ts`），
 * 首次进页面时可能失败（境外源偶发抽风 / 断网）。失败的 URL 记在这里，
 * 模板退回 shield 占位，别留裂图。
 */
const failedEmblems = ref<Record<string, boolean>>({})
function markEmblemFailed(url: string): void {
  failedEmblems.value = { ...failedEmblems.value, [url]: true }
}

function rankDisplay(entry: HighestRankedEntry | null): Omit<RankCard, 'queue'> {
  const ranked = Boolean(entry && entry.tier && !entry.isProvisional)
  const total = entry ? entry.wins + entry.losses : 0
  return {
    tier: ranked ? rankLabel(entry?.tier, entry?.division) : '未定级',
    record: total ? `${entry?.wins}胜 ${entry?.losses}负` : '暂无对局',
    lp: entry?.leaguePoints ?? 0,
    emblem: ranked ? rankEmblem(entry?.tier) : ''
  }
}

const rankCards = computed<RankCard[]>(() => {
  // 自己：`useSummonerStore` 里那份真实排位数据
  if (!viewingOther.value) {
    return RANK_CARDS.map((card) => ({
      queue: card.queue,
      ...rankDisplay(card.key === 'RANKED_SOLO_5x5' ? summoner.solo : summoner.flex)
    }))
  }
  // 他人：`/lol-ranked/v2/tiers` 只给段位（没有 LP / 赛季胜负），拿不到的位置留 '—'
  return RANK_CARDS.map((card) => {
    const entry = otherTierByQueue.value.get(card.key)
    const tier = entry?.tier
    return {
      queue: card.queue,
      tier: tier ? rankLabel(tier, ROMAN[entry?.division ?? 0] ?? '') : '未定级',
      record: tier ? '—' : '暂无对局',
      lp: '—',
      emblem: tier ? rankEmblem(tier) : ''
    }
  })
})
</script>

<template>
  <div class="page">
    <div class="page__left">
      <!-- 查看他人：说清在看谁 + 一键回到我的战绩（只有他人模式才有） -->
      <div v-if="viewingOther" class="viewing">
        <span class="viewing__text">
          正在查看
          <b class="viewing__name">{{ viewedName }}</b>
          的战绩
        </span>
        <span class="viewing__spacer" />
        <button class="viewing__back" type="button" @click="backToMine">
          <AppIcon name="chevron-left" :size="13" />
          <span>返回我的战绩</span>
        </button>
      </div>

      <!-- ProfileCard：未连接时不渲染（等 StatusCard 里连上后自动补拉） -->
      <section v-if="!disconnected" class="profile">
        <div class="profile__identity">
          <div class="profile__avatar">
            <img
              v-if="viewedAvatarUrl"
              class="profile__avatar-img"
              :src="viewedAvatarUrl"
              :alt="viewedName" />
            <span v-else class="profile__initial">{{ viewedInitial || '?' }}</span>
            <span class="profile__level">{{ viewedLevel }}</span>
          </div>
          <div class="profile__name-block">
            <div class="profile__name-row">
              <span class="profile__name">{{ viewedName }}</span>
              <span v-if="viewedTagLine" class="profile__tag">#{{ viewedTagLine }}</span>
            </div>
            <div class="profile__chips">
              <Chip icon="server" :text="configStore.platformName.value || '未知大区'" />
              <Chip icon="history" :text="`${updatedText}更新`" />
              <!-- 好友在线数是「我的」，看别人时不显示 -->
              <Chip
                v-if="!viewingOther"
                icon="users"
                :text="
                  friendsOnline === null
                    ? `${FRIENDS_ONLINE_MOCK} 位好友在线`
                    : `${friendsOnline} 位好友在线`
                " />
            </div>
          </div>
          <div class="profile__actions">
            <button
              class="profile__refresh"
              type="button"
              :disabled="refreshing || disconnected"
              @click="retryLoad">
              <AppIcon name="refresh-cw" :size="15" />
              <span>刷新战绩</span>
            </button>
            <button class="profile__more" type="button">
              <AppIcon name="ellipsis" :size="16" />
            </button>
          </div>
        </div>

        <span class="profile__divider" />

        <div class="profile__stats">
          <div class="profile__winrate">
            <WinRateDonut
              :percent="summary.percent"
              :tone="summary.percent >= 50 ? 'win' : 'loss'" />
            <div class="profile__wr-info">
              <span class="profile__wr-label">近 {{ matchRows.length }} 场</span>
              <span class="profile__wr-value">{{ summary.wins }} 胜 {{ summary.losses }} 负</span>
              <span v-if="summary.trend" class="profile__wr-trend">{{ summary.trend }}</span>
            </div>
          </div>

          <span class="profile__vdivider" />

          <div v-for="card in rankCards" :key="card.queue" class="rank-card">
            <div class="rank-card__emblem">
              <img
                v-if="card.emblem && !failedEmblems[card.emblem]"
                :src="card.emblem"
                alt=""
                @error="markEmblemFailed(card.emblem)" />
              <AppIcon v-else name="shield" :size="22" />
            </div>
            <div class="rank-card__info">
              <span class="rank-card__queue">{{ card.queue }}</span>
              <span class="rank-card__tier">{{ card.tier }}</span>
              <span class="rank-card__record">{{ card.record }}</span>
            </div>
            <div class="rank-card__lp">
              <span class="rank-card__lp-value">{{ card.lp }}</span>
              <!-- 他人模式的 LP 拿不到（ranked-stats 对别人 500、对自己返回 NA），
                   这时值是 '—'，就别再挂一个孤零零的 LP 单位 -->
              <span v-if="typeof card.lp === 'number'" class="rank-card__lp-label">LP</span>
            </div>
          </div>
        </div>
      </section>

      <!-- MatchSection -->
      <section class="matches">
        <span ref="listSentinel" class="matches__sentinel" aria-hidden="true" />
        <SectionHeader
          title="对局记录"
          :sub="`已加载 ${matchRows.length} 条 · 共 ${groupNumber(totalGames)} 场`">
          <!-- 采集模式里筛选是禁用的（设计稿 zRdg0 的 DisabledToolbar） -->
          <!-- 队列筛选（设计稿 MatchHeader 的 QueueSel：下拉） -->
          <div v-if="!collecting" class="hd-select">
            <button class="hd-btn" type="button" @click="queueOpen = !queueOpen">
              <AppIcon name="chevron-down" :size="11" class="hd-btn__lead" />
              <span class="hd-btn__label">{{ queueLabel }}</span>
              <AppIcon name="chevron-down" :size="11" />
            </button>
            <div v-if="queueOpen" class="hd-backdrop" @click="queueOpen = false" />
            <div v-if="queueOpen" class="hd-menu">
              <button
                v-for="option in FILTERS"
                :key="String(option.value)"
                class="hd-menu__item"
                :class="{ 'hd-menu__item--active': option.value === filter }"
                type="button"
                @click="pickQueue(option.value)">
                {{ option.value === 'all' ? '全部队列' : option.label }}
              </button>
            </div>
          </div>
          <span v-else class="collect__locked">
            <AppIcon name="lock" :size="11" />
            <span>采集中，筛选已禁用</span>
          </span>
          <button
            v-if="!collectedGames"
            class="collect__start"
            type="button"
            title="用 SGP 批量扫描历史对局（一次 100 场，最多 12 页 = 1200 场）"
            :disabled="collecting"
            @click="startCollect">
            <AppIcon name="download" :size="12" />
            <span>采集</span>
          </button>

          <!-- 筛选（设计稿 MatchHeader 的 FilterBtn）：结果 + 英雄，和队列筛选叠加 -->
          <div v-if="!collecting" class="filter-box">
            <button
              class="filter-btn"
              :class="{ 'filter-btn--on': activeFilterCount > 0 }"
              type="button"
              @click="filterOpen = !filterOpen">
              <AppIcon name="filter" :size="12" />
              <span>筛选</span>
              <span v-if="activeFilterCount" class="filter-btn__count">
                {{ activeFilterCount }}
              </span>
            </button>
            <div v-if="filterOpen" class="filter-backdrop" @click="filterOpen = false" />
            <div v-if="filterOpen" class="filter-panel">
              <span class="filter-panel__label">结果</span>
              <div class="filter-panel__row">
                <button
                  v-for="item in [
                    { value: 'all', label: '全部' },
                    { value: 'win', label: '胜' },
                    { value: 'lose', label: '负' }
                  ]"
                  :key="item.value"
                  class="filter-panel__chip"
                  :class="{ 'filter-panel__chip--on': resultFilter === item.value }"
                  type="button"
                  @click="resultFilter = item.value as 'all' | 'win' | 'lose'">
                  {{ item.label }}
                </button>
              </div>
              <span class="filter-panel__label">英雄</span>
              <div class="filter-panel__row filter-panel__row--wrap">
                <button
                  class="filter-panel__chip"
                  :class="{ 'filter-panel__chip--on': championFilter === 0 }"
                  type="button"
                  @click="championFilter = 0">
                  全部
                </button>
                <button
                  v-for="option in championOptions"
                  :key="option.id"
                  class="filter-panel__chip"
                  :class="{ 'filter-panel__chip--on': championFilter === option.id }"
                  type="button"
                  @click="championFilter = option.id">
                  {{ option.name }}
                </button>
              </div>
              <button class="filter-panel__clear" type="button" @click="clearFilters">
                清除筛选
              </button>
            </div>
          </div>

          <!-- 每页条数与翻页（设计稿 MatchHeader 的 PageSize / Pager）；采集模式用客户端分页，这里不出现 -->
          <template v-if="!collectedGames">
            <div class="hd-select">
              <button class="hd-btn" type="button" @click="sizeOpen = !sizeOpen">
                <span class="hd-btn__label">{{ pageSize }} / 页</span>
                <AppIcon name="chevron-down" :size="11" />
              </button>
              <div v-if="sizeOpen" class="hd-backdrop" @click="sizeOpen = false" />
              <div v-if="sizeOpen" class="hd-menu hd-menu--right">
                <button
                  v-for="option in PAGE_SIZE_OPTIONS"
                  :key="String(option.value)"
                  class="hd-menu__item"
                  :class="{ 'hd-menu__item--active': option.value === pageSize }"
                  type="button"
                  @click="pickPageSize(option.value)">
                  {{ option.label }} / 页
                </button>
              </div>
            </div>
            <div class="pager">
              <button
                class="pager__btn"
                type="button"
                :title="`上一页（LCU 只保留最近约 ${totalGames} 局；要看更多历史请用「采集」）`"
                :disabled="currentPage <= 1"
                @click="goPage(currentPage - 1)">
                <AppIcon name="chevron-left" :size="12" />
              </button>
              <span
                class="pager__text tnum"
                :title="`LCU 的近期对局只到 ${totalGames} 局；更多历史用「采集」`">
                {{ currentPage }} / {{ totalPages }}
              </span>
              <button
                class="pager__btn"
                type="button"
                title="下一页"
                :disabled="currentPage >= totalPages"
                @click="goPage(currentPage + 1)">
                <AppIcon name="chevron-right" :size="12" />
              </button>
            </div>
          </template>
        </SectionHeader>

        <!-- 采集模式横幅（设计稿 zRdg0 的 CollectBanner） -->
        <div v-if="collectedGames" class="collect">
          <div class="collect__left">
            <span class="collect__dot" :class="{ 'collect__dot--busy': collecting }" />
            <span class="collect__title">
              采集模式 · 已收集 {{ collectPages }} 页
              <template v-if="collecting">（进行中…）</template>
            </span>
          </div>
          <span class="collect__sub">
            已扫描 {{ collectScanned }} 场 · 命中 {{ collectHits }} 场
            <template v-if="collectError">· {{ collectError }}</template>
          </span>
          <span class="collect__spacer" />
          <span v-if="collectPageCount > 1" class="collect__pager">
            <button
              class="collect__btn"
              type="button"
              :disabled="collectPage <= 1"
              @click="collectPage -= 1">
              ‹
            </button>
            <span class="collect__page">{{ collectPage }} / {{ collectPageCount }}</span>
            <button
              class="collect__btn"
              type="button"
              :disabled="collectPage >= collectPageCount"
              @click="collectPage += 1">
              ›
            </button>
          </span>
          <button class="collect__btn" type="button" :disabled="collecting" @click="startCollect">
            继续采集
          </button>
          <button class="collect__btn" type="button" :disabled="!collecting" @click="stopCollect">
            中止采集
          </button>
          <button class="collect__btn collect__btn--primary" type="button" @click="backToNormal">
            重新加载常规页
          </button>
        </div>

        <!-- 四态（设计稿帧 D6h8C）：状态卡自己给状态 + 原因 + 下一步 -->
        <StatusCard
          v-if="recordState"
          :state="recordState"
          :title="statusTitle"
          :sub="statusSub"
          :loading-text="viewingOther ? `正在拉取「${viewedName}」的近期对局…` : undefined"
          @action="onStatusAction" />

        <!-- 出状态卡时列表让位（否则「未连接」下面还挂着上次缓存的对局，自相矛盾） -->
        <div v-if="!recordState" class="matches__list">
          <template v-for="(row, index) in visibleRows" :key="index">
            <div class="row-wrap">
              <MatchRow
                :match="row"
                :expanded="expandedGameId === visibleGames[index]?.gameId"
                @click="toggleDetail(visibleGames[index]?.gameId)" />
              <!-- DEV：用这一局的数据看对局助手（KATA_DEV_PREVIEW=1 时才出现） -->
              <button
                v-if="devPreview"
                class="row-dev"
                type="button"
                title="DEV：把这一局的 10 个人当成「正在选人」喂给对局助手页"
                @click.stop="openGamePreview(visibleGames[index]?.gameId)">
                <AppIcon name="swords" :size="11" />
                <span>看对局助手</span>
              </button>
            </div>
            <div
              v-if="visibleGames[index]?.gameId && expandedGameId === visibleGames[index].gameId"
              class="detail">
              <MatchDetail :game-id="visibleGames[index].gameId" :my-puuid="viewerPuuid" />
            </div>
          </template>
        </div>
      </section>
    </div>

    <!-- 滚动到顶部浮标（设计稿 zRdg0）：列表顶部哨兵滚出视口才出现 -->
    <button
      v-if="showBackToTop"
      class="back-to-top"
      type="button"
      title="回到顶部"
      @click="scrollToTop">
      <AppIcon name="arrow-up" :size="14" />
      <span>回到顶部</span>
    </button>

    <!-- RightRail；未连接时不渲染（避免在拿不到数据时报错） -->
    <aside v-if="!disconnected" class="page__rail">
      <GlassCard title="常用英雄" action="全部">
        <ProgressRow
          v-for="champion in topChampions"
          :key="champion.name"
          :name="champion.name"
          :initial="champion.name.slice(0, 1)"
          :src="champion.icon"
          :games="`${champion.games} 场`"
          :percent="champion.percent"
          :tone="champion.percent >= 50 ? 'win' : 'loss'" />
        <p v-if="!topChampions.length" class="rail__empty">暂无数据</p>
      </GlassCard>

      <GlassCard title="最近队友" action="查看全部">
        <div v-for="mate in recentMates" :key="mate.puuid" class="mate">
          <Avatar :size="30" :radius="9" :initial="mate.name.slice(0, 1) || '?'" />
          <div class="mate__info">
            <div class="mate__name-row">
              <span class="mate__name">{{ mate.name }}</span>
              <span class="mate__tag">组队</span>
            </div>
            <span class="mate__rec">{{ mate.wins }} 胜 {{ mate.losses }} 负</span>
          </div>
        </div>
        <p v-if="!recentMates.length" class="rail__empty">暂无数据</p>
      </GlassCard>

      <!-- LP 变化是「本机自己攒的历史」：LCU 没有别人的 LP 历史接口，所以看别人时留空状态 -->
      <GlassCard v-if="!viewingOther" title="近 7 日 LP 变化">
        <div class="lp">
          <span class="lp__delta">{{ lpDeltaText }}</span>
          <span class="lp__unit">{{ lpDeltaUnit }}</span>
        </div>
        <MiniBarChart :bars="lpBars" />
      </GlassCard>
      <GlassCard v-else title="近 7 日 LP 变化">
        <p class="rail__empty">LP 变化是本机自己累计的历史记录，只能查看自己的。</p>
      </GlassCard>
    </aside>
  </div>
</template>

<style scoped>
.page {
  flex: 1;
  display: flex;
  gap: 20px;
  min-width: 0;
}
.page__left {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.page__rail {
  flex: none;
  width: 288px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- 查看他人（只有他人模式渲染） ---------- */
.viewing {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--r-lg);
  background: var(--blade-soft);
  border: 1px solid var(--border);
}
.viewing__text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.viewing__name {
  font-weight: 700;
  color: var(--blade-strong);
}
.viewing__spacer {
  flex: 1;
}
.viewing__back {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 12px;
  border-radius: var(--r-sm);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  transition: filter 0.15s ease;
}
.viewing__back:hover {
  filter: brightness(1.15);
  color: var(--blade-strong);
}

/* ---------- ProfileCard ---------- */
.profile {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border-glass-strong);
  backdrop-filter: blur(10px);
}
.profile__identity {
  display: flex;
  align-items: center;
  gap: 16px;
}
.profile__avatar {
  position: relative;
  flex: none;
  width: 72px;
  height: 72px;
  border-radius: 20px;
  background: var(--blade-gradient);
  display: flex;
  align-items: center;
  justify-content: center;
}
/* 真实召唤师头像；圆角加在图片上（不加在容器上），这样右下角的等级角标不会被裁掉 */
.profile__avatar-img {
  width: 100%;
  height: 100%;
  border-radius: 20px;
  object-fit: cover;
}
.profile__initial {
  font-family: var(--font-cn);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: #fff;
}
.profile__level {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-app);
  border: 2px solid var(--border-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-secondary);
}
.profile__name-block {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.profile__name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.profile__name {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile__tag {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.profile__chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.profile__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.profile__refresh {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border-radius: var(--r-md);
  background: var(--blade);
  color: #fff;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  transition: filter 0.15s ease;
}
.profile__refresh:hover {
  filter: brightness(1.08);
}
.profile__refresh:disabled {
  opacity: 0.6;
}
.profile__more {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}
.profile__divider {
  height: 1px;
  background: var(--border);
}
.profile__stats {
  display: flex;
  align-items: center;
  gap: 20px;
}
.profile__winrate {
  display: flex;
  align-items: center;
  gap: 14px;
}
.profile__wr-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.profile__wr-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.profile__wr-value {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.profile__wr-trend {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--win);
}
.profile__vdivider {
  width: 1px;
  height: 52px;
  background: var(--border);
}
.rank-card {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--r-lg);
  background: var(--bg-elevated);
}
.rank-card__emblem {
  flex: none;
  width: 46px;
  height: 46px;
  border-radius: 13px;
  background: var(--blade-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  color: var(--blade-strong);
}
.rank-card__emblem img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.rank-card__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.rank-card__queue {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.rank-card__tier {
  font-family: var(--font-cn);
  font-size: var(--fs-base);
  font-weight: 700;
  color: var(--text-primary);
}
.rank-card__record {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.rank-card__lp {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}
.rank-card__lp-value {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--blade-strong);
}
.rank-card__lp-label {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ---------- MatchSection ---------- */
.matches {
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* 设计稿（当前版）：列表是 ListScroll 视口，所以这一块要吃满剩余高度 */
  flex: 1;
  min-height: 0;
}

/* Header 下拉（设计稿 MatchHeader 的 QueueSel / PageSize） */
.hd-select {
  position: relative;
}
.hd-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.hd-btn:hover {
  border-color: var(--blade);
  color: var(--text-primary);
}
.hd-btn__lead {
  color: var(--text-muted);
}
.hd-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}
.hd-menu {
  position: absolute;
  left: 0;
  top: 30px;
  z-index: 41;
  min-width: 110px;
  padding: 4px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: 0 10px 30px #00000073;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hd-menu--right {
  left: auto;
  right: 0;
}
.hd-menu__item {
  padding: 5px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  text-align: left;
  cursor: pointer;
}
.hd-menu__item:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.hd-menu__item--active {
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-weight: 600;
}

/* DEV 预览按钮（KATA_DEV_PREVIEW=1 才出现） */
.row-wrap {
  position: relative;
}
/* 只在 hover 时出现，避免压住右侧的 10 人名单（DEV 专用） */
.row-dev {
  position: absolute;
  right: 8px;
  top: 8px;
  opacity: 0;
  transition: opacity 0.12s ease;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px dashed var(--blade);
  background: #000000a6;
  color: var(--blade-strong);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
  z-index: 5;
}
.row-wrap:hover .row-dev {
  opacity: 1;
}
.row-dev:hover {
  background: var(--blade);
  color: #fff;
}

/* 筛选（设计稿 MatchHeader 的 FilterBtn） */
.filter-box {
  position: relative;
  margin-left: 8px;
}
.filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.filter-btn--on {
  border-color: var(--blade);
  color: var(--blade-strong);
}
.filter-btn__count {
  min-width: 14px;
  height: 14px;
  border-radius: 7px;
  background: var(--blade);
  color: #fff;
  font-size: var(--fs-xs);
  line-height: 14px;
  text-align: center;
}
.filter-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}
.filter-panel {
  position: absolute;
  right: 0;
  top: 32px;
  z-index: 41;
  width: 260px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: 0 10px 30px #00000073;
}
.filter-panel__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.filter-panel__row {
  display: flex;
  gap: 6px;
}
.filter-panel__row--wrap {
  flex-wrap: wrap;
  max-height: 120px;
  overflow-y: auto;
}
.filter-panel__chip {
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.filter-panel__chip--on {
  border-color: var(--blade);
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-weight: 600;
}
.filter-panel__clear {
  margin-top: 4px;
  align-self: flex-end;
  background: transparent;
  border: none;
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.filter-panel__clear:hover {
  color: var(--text-primary);
}

/* 分页（设计稿 MatchHeader 的 PageSize / Pager） */
/* 顶部工具条控件多，这里统一收紧，避免挤成两行把标题压扁 */
.pager__size {
  margin-left: 6px;
}
.pager__size :deep(.segmented__item) {
  padding: 4px 7px;
  font-size: var(--fs-xs);
}
.pager__unit {
  margin-left: 4px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.matches :deep(.segmented__item) {
  padding: 4px 8px;
  font-size: var(--fs-xs);
}
.pager {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
}
.pager__btn {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  cursor: pointer;
}
.pager__btn:hover:not(:disabled) {
  border-color: var(--blade);
  color: var(--text-primary);
}
.pager__btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.pager__text {
  min-width: 44px;
  text-align: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.matches__sentinel {
  display: block;
  width: 100%;
  height: 1px;
  margin-bottom: -1px;
}
.back-to-top {
  position: fixed;
  right: 300px;
  bottom: 28px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--blade) 40%, var(--border));
  background: var(--glass-strong, var(--bg-elevated));
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 20px #00000059;
  backdrop-filter: blur(10px);
}
.back-to-top:hover {
  border-color: var(--blade);
  color: var(--blade-strong);
}

/* ---------------------------------------------------- 采集模式（zRdg0） */
.collect__start {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  margin-left: 8px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.collect__start:hover:not(:disabled) {
  border-color: var(--blade);
  color: var(--text-primary);
}
.collect__start:disabled {
  opacity: 0.55;
  cursor: default;
}
.collect__locked {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px dashed var(--border);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.collect {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--r-md);
  border: 1px solid color-mix(in srgb, var(--blade) 35%, var(--border));
  background: var(--blade-soft);
}
.collect__left {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: none;
}
.collect__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-muted);
}
.collect__dot--busy {
  background: var(--blade);
  animation: collect-pulse 1.2s ease-in-out infinite;
}
@keyframes collect-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}
.collect__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}
.collect__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.collect__spacer {
  flex: 1;
  min-width: 8px;
}
.collect__btn {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.collect__btn:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--border-strong);
}
.collect__btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.collect__pager {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.collect__page {
  min-width: 46px;
  text-align: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.collect__btn--primary {
  background: var(--blade);
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}
.collect__btn--primary:hover:not(:disabled) {
  color: #fff;
  filter: brightness(1.08);
}
/*
 * 设计稿（当前版）：战绩列表是 ListScroll 视口 —— clip + 右侧 3px 滚动条
 * （槽 = bg-panel，thumb = text-muted，长度按 内容/视口 比例）
 */
.matches__list {
  display: flex;
  flex-direction: column;
  gap: var(--density-row-gap, 8px);
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
  padding-right: 4px;
}
.matches__list::-webkit-scrollbar {
  width: 3px;
}
.matches__list::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}
.matches__list::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}
.matches__empty,
.rail__empty {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
/* 展开态：右上角「查看完整对局」入口 + 下面的 MatchDetail 面板 */
.detail {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: -2px;
}
.detail__head {
  display: flex;
  align-items: center;
  padding: 0 4px;
}
.detail__spacer {
  flex: 1;
}
.detail__more {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  transition: filter 0.15s ease;
}
.detail__more:hover {
  filter: brightness(1.15);
  color: var(--text-primary);
}

/* ---------- RightRail ---------- */
.mate {
  display: flex;
  align-items: center;
  gap: 12px;
}
.mate__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mate__name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.mate__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mate__tag {
  flex: none;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.mate__rec {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.lp {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.lp__delta {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--win);
}
.lp__unit {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>
