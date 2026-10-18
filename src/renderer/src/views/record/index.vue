<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@renderer/components/AppIcon.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import type { MatchRowData, SegmentOption } from '@renderer/components/ui/types'
import ProfileCard from '@renderer/business/record/ProfileCard.vue'
import RecordRail from '@renderer/business/record/RecordRail.vue'
import CollectBanner from '@renderer/business/record/CollectBanner.vue'
import MatchList from '@renderer/business/record/MatchList.vue'
import MatchToolbar from '@renderer/business/record/MatchToolbar.vue'
import { useMatchRows } from '@renderer/business/record/useMatchRows'
import { useMatchList } from '@renderer/business/record/useMatchList'
import { useCollect } from '@renderer/business/record/useCollect'
import { useRecordData } from '@renderer/business/record/useRecordData'
import { useRecordRail } from '@renderer/business/record/useRecordRail'
import { usePaging } from '@renderer/business/record/usePaging'
import type { MatchToolbarVm } from '@renderer/business/record/MatchToolbar.vue'
import type { CollectVm as CollectBannerVm } from '@renderer/business/record/CollectBanner.vue'
import type { MatchListVm } from '@renderer/business/record/MatchList.vue'
import type { ProfileVm as ProfileCardVm } from '@renderer/business/record/ProfileCard.vue'
import type { RailVm } from '@renderer/business/record/RecordRail.vue'
import { getProfileIconUrl } from '@renderer/store'
import { useConfigStore } from '@renderer/store/config'
import { useRecordStore } from '@renderer/store/record'
import { useSummonerStore } from '@renderer/store/summoner'
import { groupNumber } from '@renderer/utils/format'
import type { Game } from '@renderer/types/match'
import type { HighestRankedEntry } from '@renderer/types/rank'
import { rankEmblem, rankLabel } from '@renderer/utils/rank'
import { routerPush } from '@renderer/router'

const recordStore = useRecordStore()
const summoner = useSummonerStore()
/** 我的召唤师头像（DDragon profileicon）；拿不到就空串，`Avatar` 会退回首字占位 */
const myAvatarUrl = computed(() => getProfileIconUrl(summoner.profile?.profileIconId))
const configStore = useConfigStore()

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

/* 加载 / 刷新 / 四态已抽到 business/record/useRecordData（晚依赖用 getter 惰性取） */
const {
  refreshing,
  updatedAt,
  otherMatches,
  otherPage,
  otherPageRange,
  otherPlatformId,
  otherProfile,
  otherTierByQueue,
  friends,
  lpNotification,
  recentSummoners,
  refresh,
  retryLoad,
  loadOtherMatches,
  disconnected,
  recordState,
  statusSub,
  statusTitle,
  onStatusAction
} = useRecordData({
  queryPuuid,
  queryName,
  viewingOther,
  late: () => ({
    viewedName: viewedName.value,
    filteredGames: filteredGames.value,
    matchRows: matchRows.value,
    ensureGameDetails,
    expandedGameId: expandedGameId.value
  }),
  resetExpanded: () => {
    expandedGameId.value = null
  }
})

const filter = ref<string | number>('all')
/** 最近一次拉取失败的真实原因（`StatusCard` 的 error 态 sub 直接展示它） */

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

/** 采集结果（页面持有：`games` computed 依赖它；采集状态机在 useCollect 里） */
const collectedGames = ref<Game[] | null>(null)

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

/* 行映射（双招/符文/伤害占比/参团/标签/roster）已抽到 business/record/useMatchRows */
/* 筛选 / 详情缓存 / 展开态已抽到 business/record/useMatchList */
const {
  resultFilter,
  championFilter,
  filterOpen,
  championOptions,
  activeFilterCount,
  clearFilters,
  filteredGames,
  gameDetailCache,
  detailVersion,
  ensureGameDetails,
  expandedGameId,
  toggleDetail
} = useMatchList({ games, viewerPuuid, filter })

const { matchRows, viewerParticipant, championEntry } = useMatchRows({
  games: filteredGames,
  viewerPuuid,
  detailCache: gameDetailCache,
  detailVersion,
  viewingOther
})

/**
 * **MVP 启发式**（LCU 没有 MVP 字段，这里不做假字段）。
 * 口径：`击杀参与率(%) + KDA × 8 + 输出伤害占比(%) × 0.6`，在**全场 10 人**里取第一；
 * 第一不在胜方就退到胜方里分数最高的那个（MVP 不发给败方）。
 */
/**
 * 一局的战绩标签（按优先级最多 `MAX_BADGES` 个）：
 * `MVP` > 多杀 > `最高伤害` > `完美KDA` > 其它（最高承伤/治疗/补刀）。
 * 详情没拉到（`detail` 为 undefined）时只有多杀和完美KDA 这类自身标签。
 */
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
/** gameId → 被查看的人这局的胜负；「最近队友」用它给队友算胜场 */

/** DDragon 里查英雄名；查不到返回空串（避免拼出 undefined.png） */
/** 地图英文名 → 设计稿里的中文名（L3 那一行） */
/** 伤害数值 → 设计稿那种 `32.4K` */
/** 详情 → Roster 一列（按 teamId 过滤，名字取 gameName/summonerName） */
/* ------------------------------------------------------------------ *
 * 四态（设计稿帧 D6h8C）
 *
 * - `loading`      首屏还在拉（骨架屏）
 * - `error`        拉取失败 → sub 用真实错误信息，`retry` 重新拉
 * - `disconnected` 没连上 LCU（`useConnection()`）→ `reconnect` / `pick-path`
 * - `empty`        拉完了但当前筛选没有对局
 * 优先级：未连接 > 错误 > 加载 > 空。
 * ------------------------------------------------------------------ */

/** 错误态的「立即重试」：重新拉一次（详情缓存的清理在 useMatchList 里做） */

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

/**
 * 被查看的人的段位：`GET /lol-ranked/v2/tiers?summonerIds=[…]&queueTypes=[…]`
 * （vector 参数必须是 JSON 数组 → `lcuVector`，写成 `1,2` 会报 input not a collection）。
 * 这里用 `lcuGet` 而不是 `getBulkTiers`：没打过的队列 LCU 会返回非 2xx，不能当异常抛。
 * 注意这个接口**只给「已达成段位」**（tier + division），没有 LP / 赛季胜负，
 * 所以档案卡上那两个位置留 '—'，不编数（见 rankCards）。
 */

/**
 * 被查看的人的名字 / 头像 / 等级（`getSummonerByPuuid`）+ 段位。
 * 这是档案卡的补充信息：失败只是卡片空着，不影响对局列表的错误态。
 */

/** 手动刷新 / 重试：拉一次真实数据，失败的接口不阻塞其它接口 */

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

/* ---------------- 抽到 business/record/ 两个组件的视图模型 ---------------- */

const profileVm = computed<ProfileCardVm>(() => ({
  avatarUrl: viewedAvatarUrl.value,
  initial: viewedInitial.value,
  level: viewedLevel.value,
  name: viewedName.value,
  tagLine: viewedTagLine.value,
  platformName: configStore.platformName.value,
  updatedText: updatedText.value,
  viewingOther: viewingOther.value,
  friendsOnlineText:
    friendsOnline.value === null
      ? `${FRIENDS_ONLINE_MOCK} 位好友在线`
      : `${friendsOnline.value} 位好友在线`,
  summary: summary.value,
  gamesCount: matchRows.value.length,
  rankCards: rankCards.value,
  refreshing: refreshing.value,
  disconnected: disconnected.value
}))

/* 右栏数据（常用英雄 / 最近队友 / LP）已抽到 business/record/useRecordRail */
const { topChampions, recentMates, friendsOnline, lpBars, updatedText, lpDeltaText, lpDeltaUnit } =
  useRecordRail({
    games,
    filteredGames,
    viewerPuuid,
    myPuuid: computed(() => summoner.profile?.puuid ?? ''),
    viewingOther,
    recentSummoners,
    friends,
    lpNotification,
    detailCache: gameDetailCache,
    detailVersion,
    updatedAt,
    participantOf,
    viewerParticipant,
    championEntry
  })

/* 分页（UI + 两边分发）已抽到 business/record/usePaging */
const {
  queueOpen,
  sizeOpen,
  queueLabel,
  PAGE_SIZE_OPTIONS,
  currentPage,
  pageSize,
  totalGames,
  totalPages,
  pickQueue,
  pickPageSize,
  goPage
} = usePaging({
  viewingOther,
  filter,
  filters: FILTERS,
  loadedCount: computed(() => matchRows.value.length),
  otherMatches,
  otherPage,
  otherPageRange,
  loadOtherMatches,
  resetExpanded: () => {
    expandedGameId.value = null
  }
})

/* 采集状态机 + 客户端分页已抽到 business/record/useCollect */
const {
  collecting,
  collectPages,
  collectScanned,
  collectError,
  collectHits,
  collectPage,
  collectPageCount,
  visibleGames,
  visibleRows,
  startCollect,
  stopCollect,
  backToNormal
} = useCollect({
  collectedGames,
  viewerPuuid,
  filteredGames,
  matchRows,
  filter,
  otherPlatformId,
  onBackToNormal: refresh,
  onResetExpanded: () => {
    expandedGameId.value = null
  }
})

const toolbarVm = computed<MatchToolbarVm>(() => ({
  collecting: collecting.value,
  collectedGames: Boolean(collectedGames.value),
  queueOpen: queueOpen.value,
  sizeOpen: sizeOpen.value,
  filterOpen: filterOpen.value,
  queueLabel: queueLabel.value,
  activeFilterCount: activeFilterCount.value,
  resultFilter: resultFilter.value,
  championFilter: championFilter.value,
  championOptions: championOptions.value,
  pageSize: pageSize.value,
  page: currentPage.value,
  pageCount: totalPages.value,
  totalGames: totalGames.value,
  totalGamesText: groupNumber(totalGames.value),
  filter: filter.value,
  loadedCount: matchRows.value.length,
  filters: FILTERS,
  pageSizeOptions: PAGE_SIZE_OPTIONS
}))

const collectVm = computed<CollectBannerVm>(() => ({
  collecting: collecting.value,
  pages: collectPages.value,
  scanned: collectScanned.value,
  hits: collectHits.value,
  error: collectError.value,
  page: collectPage.value,
  pageCount: collectPageCount.value
}))

const listVm = computed<MatchListVm>(() => ({
  rows: visibleRows.value,
  games: visibleGames.value,
  expandedGameId: expandedGameId.value,
  devPreview: devPreview.value,
  viewerPuuid: viewerPuuid.value,
  recordState: recordState.value
}))
const railVm = computed<RailVm>(() => ({
  topChampions: topChampions.value,
  recentMates: recentMates.value.map((mate) => ({
    puuid: mate.puuid,
    name: mate.name,
    wins: mate.wins,
    losses: mate.losses
  })),
  viewingOther: viewingOther.value,
  lpDeltaText: lpDeltaText.value,
  lpDeltaUnit: lpDeltaUnit.value,
  lpBars: lpBars.value
}))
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
      <!-- ProfileCard -->
      <ProfileCard v-if="!disconnected" :vm="profileVm" @refresh="retryLoad" />

      <!-- MatchSection -->
      <section class="matches">
        <span ref="listSentinel" class="matches__sentinel" aria-hidden="true" />
        <!-- 表头工具栏（队列下拉 / 采集 / 筛选面板 / 每页 / 翻页） -->
        <MatchToolbar
          :vm="toolbarVm"
          @toggle-queue="queueOpen = !queueOpen"
          @toggle-size="sizeOpen = !sizeOpen"
          @toggle-filter="filterOpen = !filterOpen"
          @pick-queue="pickQueue"
          @pick-page-size="pickPageSize"
          @clear-filters="clearFilters"
          @start-collect="startCollect"
          @go-page="goPage"
          @set-result="resultFilter = $event"
          @set-champion="championFilter = $event" />

        <!-- 采集模式横幅（设计稿 zRdg0 的 CollectBanner） -->
        <CollectBanner
          v-if="collectedGames"
          :vm="collectVm"
          @prev="collectPage -= 1"
          @next="collectPage += 1"
          @continue="startCollect"
          @stop="stopCollect"
          @back="backToNormal" />

        <!-- 四态（设计稿帧 D6h8C）：状态卡自己给状态 + 原因 + 下一步 -->
        <StatusCard
          v-if="recordState"
          :state="recordState"
          :title="statusTitle"
          :sub="statusSub"
          :loading-text="viewingOther ? `正在拉取「${viewedName}」的近期对局…` : undefined"
          @action="onStatusAction" />

        <!-- 出状态卡时列表让位（否则「未连接」下面还挂着上次缓存的对局，自相矛盾） -->
        <!-- 对局列表（行 + 展开详情 + DEV 预览） -->
        <MatchList :vm="listVm" @toggle="toggleDetail" @preview="openGamePreview" />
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

    <!-- RightRail -->
    <RecordRail v-if="!disconnected" :vm="railVm" />
  </div>
</template>

<style scoped src="./record.css"></style>
