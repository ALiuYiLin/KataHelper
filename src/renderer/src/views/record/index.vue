<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import Chip from '@renderer/components/ui/Chip.vue'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import MatchRow from '@renderer/components/ui/MatchRow.vue'
import MatchDetail from './MatchDetail.vue'
import MiniBarChart from '@renderer/components/ui/MiniBarChart.vue'
import ProgressRow from '@renderer/components/ui/ProgressRow.vue'
import SectionHeader from '@renderer/components/ui/SectionHeader.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import WinRateDonut from '@renderer/components/ui/WinRateDonut.vue'
import type { MatchRowData, MiniBar, SegmentOption } from '@renderer/components/ui/types'
import {
  countOnlineFriends,
  getFriends,
  getLpChangeNotification,
  getRecentlyPlayedSummoners
} from '@renderer/api'
import { getQueue } from '@renderer/constant'
import { getItemIconUrl } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
import { useConfigStore } from '@renderer/store/config'
import { useRecordStore } from '@renderer/store/record'
import { useSummonerStore } from '@renderer/store/summoner'
import type {
  LolChatFriend,
  RankedLpNotification,
  RecentlyPlayedSummoner
} from '@renderer/types/lcu'
import type { Game } from '@renderer/types/match'
import type { HighestRankedEntry } from '@renderer/types/rank'
import { getChampionIconUrl } from '@renderer/utils'
import {
  formatDuration,
  kdaRatio,
  kdaText,
  laneName,
  perMinute,
  timeAgo
} from '@renderer/utils/format'
import { rankEmblem, rankLabel } from '@renderer/utils/rank'

/**
 * `RankedLpNotification` 在 `types/lcu.ts` 里按未知字段兜底写成了索引签名，
 * 这里只补一个本页面要读的可选字段（不改 types/ 目录）。
 */
type LpChange = RankedLpNotification & { division?: string }

const recordStore = useRecordStore()
const championStore = useChampionStore()
const summoner = useSummonerStore()
const configStore = useConfigStore()

const filter = ref<string | number>('all')
const refreshing = ref(false)
const updatedAt = ref<number>(Date.now())

const FILTERS: SegmentOption[] = [
  { label: '全部', value: 'all' },
  { label: '单双排', value: 420 },
  { label: '灵活组排', value: 440 },
  { label: '大乱斗', value: 450 }
]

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

const games = computed<Game[]>(() => recordStore.recentMatches?.games?.games ?? [])

/** 展开中的对局：点某一行展开设计稿 i7WJ81 的「对局展开态」 */
const expandedGameId = ref<number | null>(null)

function toggleDetail(gameId?: number): void {
  if (!gameId) return
  expandedGameId.value = expandedGameId.value === gameId ? null : gameId
}

const filteredGames = computed<Game[]>(() => {
  if (filter.value === 'all') return games.value
  return games.value.filter((game) => game.queueId === filter.value)
})

/** 当前召唤师的身份（participantIdentities 里按 puuid 找自己） */
function myIdentity(game: Game): { participantId?: number; puuid?: string } | undefined {
  const puuid = summoner.profile?.puuid
  const list = game.participantIdentities ?? []
  return list.find((item) => item.player?.puuid === puuid) ?? list[0]
}

function myParticipant(game: Game): Game['participants'][number] | undefined {
  const identity = myIdentity(game)
  return game.participants?.find((item) => item.participantId === identity?.participantId)
}

/** 我在这局的 teamId；判不出来返回 undefined */
function myTeamId(game: Game): number | undefined {
  return myParticipant(game)?.teamId
}

/** gameId → 我这局的胜负；「最近队友」用它给队友算胜场 */
const winByGameId = computed<Map<number, boolean>>(() => {
  const map = new Map<number, boolean>()
  for (const game of games.value) {
    const stats = myParticipant(game)?.stats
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

const matchRows = computed<MatchRowData[]>(() =>
  filteredGames.value.map((game) => {
    const participant = myParticipant(game)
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
      )
    }
  })
)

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

/** 常用英雄：按已加载对局现算 */
const topChampions = computed(() => {
  const bucket = new Map<number, { name: string; icon?: string; games: number; wins: number }>()
  for (const game of games.value) {
    const participant = myParticipant(game)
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
 * 最近一起玩过的人（GET /lol-match-history/v1/recently-played-summoners，实测 174 条 / 19 局，1 次请求）。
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

/** 最近队友：按一起玩过的场次排序，取前 4（设计稿） */
const recentMates = computed(() => {
  const myPuuid = summoner.profile?.puuid
  const myTeamByGameId = new Map<number, number>()
  for (const game of games.value) {
    const teamId = myTeamId(game)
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

async function refresh(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  await Promise.allSettled([
    summoner.load(true),
    recordStore.updateRecentMatches(),
    loadRecentlyPlayed(),
    loadFriends(),
    loadLpChange()
  ])
  updatedAt.value = Date.now()
  refreshing.value = false
}

onMounted(async () => {
  await summoner.load()
  if (!games.value.length) {
    await recordStore.updateRecentMatches()
  }
  const platformId = recordStore.recentMatches?.platformId
  if (platformId) {
    configStore.platformId.value = platformId
  }
  updatedAt.value = Date.now()
  void loadRecentlyPlayed()
  void loadFriends()
  void loadLpChange()
})

/** 排位卡：设计稿里两张（单双 / 灵活），没打过的显示未定级 */
function rankDisplay(entry: HighestRankedEntry | null): {
  tier: string
  record: string
  lp: number
  emblem: string
} {
  const ranked = Boolean(entry && entry.tier && !entry.isProvisional)
  const total = entry ? entry.wins + entry.losses : 0
  return {
    tier: ranked ? rankLabel(entry?.tier, entry?.division) : '未定级',
    record: total ? `${entry?.wins}胜 ${entry?.losses}负` : '暂无对局',
    lp: entry?.leaguePoints ?? 0,
    emblem: ranked ? rankEmblem(entry?.tier) : ''
  }
}

const rankCards = computed(() => [
  { queue: '单双排位', ...rankDisplay(summoner.solo) },
  { queue: '灵活组排', ...rankDisplay(summoner.flex) }
])
</script>

<template>
  <div class="page">
    <div class="page__left">
      <!-- ProfileCard -->
      <section class="profile">
        <div class="profile__identity">
          <div class="profile__avatar">
            <span class="profile__initial">{{ summoner.initial || '?' }}</span>
            <span class="profile__level">{{ summoner.level }}</span>
          </div>
          <div class="profile__name-block">
            <div class="profile__name-row">
              <span class="profile__name">{{ summoner.gameName || '未获取到召唤师' }}</span>
              <span v-if="summoner.tagLine" class="profile__tag">#{{ summoner.tagLine }}</span>
            </div>
            <div class="profile__chips">
              <Chip icon="server" :text="configStore.platformName.value || '未知大区'" />
              <Chip icon="history" :text="`${updatedText}更新`" />
              <Chip
                icon="users"
                :text="
                  friendsOnline === null
                    ? `${FRIENDS_ONLINE_MOCK} 位好友在线`
                    : `${friendsOnline} 位好友在线`
                " />
            </div>
          </div>
          <div class="profile__actions">
            <button class="profile__refresh" type="button" :disabled="refreshing" @click="refresh">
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
              <img v-if="card.emblem" :src="card.emblem" alt="" />
              <AppIcon v-else name="shield" :size="22" />
            </div>
            <div class="rank-card__info">
              <span class="rank-card__queue">{{ card.queue }}</span>
              <span class="rank-card__tier">{{ card.tier }}</span>
              <span class="rank-card__record">{{ card.record }}</span>
            </div>
            <div class="rank-card__lp">
              <span class="rank-card__lp-value">{{ card.lp }}</span>
              <span class="rank-card__lp-label">LP</span>
            </div>
          </div>
        </div>
      </section>

      <!-- MatchSection -->
      <section class="matches">
        <SectionHeader title="对局记录" :sub="`最近 ${matchRows.length} 场 · 单双排 / 灵活组排`">
          <Segmented v-model="filter" :options="FILTERS" />
        </SectionHeader>

        <div class="matches__list">
          <template v-for="(row, index) in matchRows" :key="index">
            <MatchRow
              :match="row"
              :expanded="expandedGameId === filteredGames[index]?.gameId"
              @click="toggleDetail(filteredGames[index]?.gameId)" />
            <MatchDetail
              v-if="filteredGames[index]?.gameId && expandedGameId === filteredGames[index].gameId"
              :game-id="filteredGames[index].gameId"
              :my-puuid="summoner.profile?.puuid ?? ''" />
          </template>
          <p v-if="!matchRows.length" class="matches__empty">没有符合条件的对局</p>
        </div>
      </section>
    </div>

    <!-- RightRail -->
    <aside class="page__rail">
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

      <GlassCard title="近 7 日 LP 变化">
        <div class="lp">
          <span class="lp__delta">{{ lpDeltaText }}</span>
          <span class="lp__unit">{{ lpDeltaUnit }}</span>
        </div>
        <MiniBarChart :bars="lpBars" />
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

/* ---------- ProfileCard ---------- */
.profile {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  border-radius: var(--r-xl);
  background: #0b0e149e;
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
.profile__initial {
  font-family: var(--font-cn);
  font-size: 28px;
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
  font-size: 9px;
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
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile__tag {
  font-family: var(--font-body);
  font-size: 14px;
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
  font-size: 13px;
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
  font-size: 11px;
  color: var(--text-muted);
}
.profile__wr-value {
  font-family: var(--font-cn);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}
.profile__wr-trend {
  font-family: var(--font-cn);
  font-size: 11px;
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
  font-size: 11px;
  color: var(--text-muted);
}
.rank-card__tier {
  font-family: var(--font-cn);
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}
.rank-card__record {
  font-family: var(--font-body);
  font-size: 11px;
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
  font-size: 15px;
  font-weight: 700;
  color: var(--blade-strong);
}
.rank-card__lp-label {
  font-family: var(--font-body);
  font-size: 10px;
  color: var(--text-muted);
}

/* ---------- MatchSection ---------- */
.matches {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.matches__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.matches__empty,
.rail__empty {
  font-family: var(--font-cn);
  font-size: 12px;
  color: var(--text-muted);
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
  font-size: 12px;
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
  font-size: 9px;
  font-weight: 600;
}
.mate__rec {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.lp {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.lp__delta {
  font-family: var(--font-body);
  font-size: 20px;
  font-weight: 700;
  color: var(--win);
}
.lp__unit {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
</style>
