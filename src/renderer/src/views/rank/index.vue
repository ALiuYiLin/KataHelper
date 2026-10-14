<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import Chip from '@renderer/components/ui/Chip.vue'
import SectionHeader from '@renderer/components/ui/SectionHeader.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import type { SegmentOption } from '@renderer/components/ui/types'
import { useConfigStore } from '@renderer/store/config'
import { useSummonerStore } from '@renderer/store/summoner'
import type { HighestRankedEntry } from '@renderer/types/rank'
import { groupNumber } from '@renderer/utils/format'
import { rankLabel, winRate } from '@renderer/utils/rank'

const summoner = useSummonerStore()
const configStore = useConfigStore()

/** 设计稿顶栏里的 单双排 / 灵活组排 / 大乱斗（顶栏由 layout 提供，这里放进内容区） */
const QUEUES: SegmentOption[] = [
  { label: '单双排', value: 'solo' },
  { label: '灵活组排', value: 'flex' },
  { label: '大乱斗', value: 'aram' }
]
const queue = ref<string | number>('solo')
const page = ref(1)

const PAGE_SIZE = 7
const TOTAL_PAGES = 3

/**
 * 各段位在设计稿里的强调色。设计稿用了 宗师紫 / 翡翠青 / 黄金金 等色值，
 * tokens.css 里没有对应变量，集中在这里（其余颜色一律走 token）。
 */
const TIER_COLOR: Record<string, string> = {
  IRON: 'var(--text-muted)',
  BRONZE: '#b07d5a',
  SILVER: 'var(--text-secondary)',
  GOLD: '#c8aa6e',
  PLATINUM: '#4bc0a5',
  EMERALD: '#4bc0a5',
  DIAMOND: 'var(--blade-strong)',
  MASTER: 'var(--blade-strong)',
  GRANDMASTER: '#b34ae0',
  CHALLENGER: 'var(--blade-gold)'
}

/** 趋势柱：设计稿里 5 根柱子从浅到深 */
const SPARK_OPACITY = [0.35, 0.48, 0.61, 0.74, 0.87]

interface LadderEntry {
  rank: number
  name: string
  tag: string
  initial: string
  color: string
  tier: string
  division?: string
  lp: number
  winRate: number
  games: number
  /** 5 根趋势柱的高度（设计稿的 24px 高容器内） */
  spark: number[]
}

/**
 * 榜单全部是 mock：LCU 没有任何天梯 / 榜单接口，也没有按名字搜索召唤师、
 * 批量查他人段位的能力（只有 getRankStatsByPPUID(puuid) 能查单个已知 puuid 的当前段位，项目里还没有调用点）。
 * 这里按设计稿把名次 1-24 的假数据集中成常量，视觉与文案与设计稿一致。
 */
// TODO(数据源): 榜单需要第三方天梯数据源（或 LCU 未来接口），接入后替换 PODIUM_MOCK / LADDER_MOCK
const PODIUM_MOCK: LadderEntry[] = [
  {
    rank: 2,
    name: '月下独狼',
    tag: '',
    initial: '月',
    color: '#ff3b2f',
    tier: 'GRANDMASTER',
    lp: 986,
    winRate: 64,
    games: 1204,
    spark: []
  },
  {
    rank: 1,
    name: 'RiftKing',
    tag: '',
    initial: 'R',
    color: '#ff7e6b',
    tier: 'CHALLENGER',
    lp: 1284,
    winRate: 68,
    games: 1842,
    spark: []
  },
  {
    rank: 3,
    name: 'DarkPhoenix',
    tag: '',
    initial: 'D',
    color: '#633b4a',
    tier: 'GRANDMASTER',
    lp: 942,
    winRate: 62,
    games: 986,
    spark: []
  }
]

// TODO(数据源): 同上，榜单行（4-24 名）为 mock
const LADDER_MOCK: LadderEntry[] = [
  {
    rank: 4,
    name: '一只小狐狸',
    tag: '#1028',
    initial: '一',
    color: '#5a3b63',
    tier: 'MASTER',
    lp: 610,
    winRate: 61,
    games: 824,
    spark: [12, 14, 13, 16, 18]
  },
  {
    rank: 5,
    name: 'K1lljoy',
    tag: '#1035',
    initial: 'K',
    color: '#3b4a63',
    tier: 'MASTER',
    lp: 588,
    winRate: 59,
    games: 1120,
    spark: [14, 13, 15, 14, 17]
  },
  {
    rank: 6,
    name: 'Nightfall',
    tag: '#1042',
    initial: 'N',
    color: '#3b6353',
    tier: 'DIAMOND',
    division: 'I',
    lp: 96,
    winRate: 58,
    games: 1204,
    spark: [11, 13, 12, 15, 16]
  },
  {
    rank: 7,
    name: 'Seraphine',
    tag: '#1049',
    initial: 'S',
    color: '#3b5e63',
    tier: 'DIAMOND',
    division: 'I',
    lp: 88,
    winRate: 57,
    games: 640,
    spark: [13, 12, 14, 13, 15]
  },
  {
    rank: 8,
    name: 'RiftWalker',
    tag: '#1056',
    initial: 'R',
    color: '#3b6353',
    tier: 'DIAMOND',
    division: 'I',
    lp: 74,
    winRate: 56,
    games: 986,
    spark: [10, 12, 13, 14, 15]
  },
  {
    rank: 9,
    name: '沉默的羔羊',
    tag: '#1063',
    initial: '沉',
    color: '#5a3b63',
    tier: 'DIAMOND',
    division: 'II',
    lp: 61,
    winRate: 55,
    games: 512,
    spark: [12, 11, 13, 12, 14]
  },
  {
    rank: 10,
    name: '小怪兽阿布',
    tag: '#1070',
    initial: '小',
    color: '#633b4a',
    tier: 'DIAMOND',
    division: 'II',
    lp: 47,
    winRate: 54,
    games: 1342,
    spark: [11, 12, 12, 13, 14]
  },
  {
    rank: 11,
    name: '剑意无双',
    tag: '#1077',
    initial: '剑',
    color: '#3b4a63',
    tier: 'DIAMOND',
    division: 'II',
    lp: 512,
    winRate: 53,
    games: 480,
    spark: [12, 13, 12, 14, 13]
  },
  {
    rank: 12,
    name: '星火燎原',
    tag: '#1084',
    initial: '星',
    color: '#5a3b63',
    tier: 'DIAMOND',
    division: 'II',
    lp: 498,
    winRate: 53,
    games: 703,
    spark: [10, 11, 13, 12, 14]
  },
  {
    rank: 13,
    name: 'TidalWave',
    tag: '#1091',
    initial: 'T',
    color: '#3b5e63',
    tier: 'DIAMOND',
    division: 'II',
    lp: 470,
    winRate: 52,
    games: 1150,
    spark: [13, 12, 11, 13, 12]
  },
  {
    rank: 14,
    name: '半夏微凉',
    tag: '#1098',
    initial: '半',
    color: '#633b4a',
    tier: 'DIAMOND',
    division: 'II',
    lp: 455,
    winRate: 52,
    games: 388,
    spark: [11, 12, 14, 13, 13]
  },
  {
    rank: 15,
    name: 'IronVow',
    tag: '#1105',
    initial: 'I',
    color: '#3b6353',
    tier: 'DIAMOND',
    division: 'III',
    lp: 402,
    winRate: 51,
    games: 621,
    spark: [12, 11, 12, 14, 12]
  },
  {
    rank: 16,
    name: '雾都孤影',
    tag: '#1112',
    initial: '雾',
    color: '#5a3b63',
    tier: 'DIAMOND',
    division: 'III',
    lp: 388,
    winRate: 51,
    games: 934,
    spark: [10, 12, 11, 13, 12]
  },
  {
    rank: 17,
    name: 'Lumen',
    tag: '#1119',
    initial: 'L',
    color: '#3b4a63',
    tier: 'DIAMOND',
    division: 'III',
    lp: 360,
    winRate: 50,
    games: 512,
    spark: [11, 11, 13, 12, 13]
  },
  {
    rank: 18,
    name: '长安不夜',
    tag: '#1126',
    initial: '长',
    color: '#633b4a',
    tier: 'DIAMOND',
    division: 'III',
    lp: 340,
    winRate: 50,
    games: 1226,
    spark: [12, 13, 12, 12, 14]
  },
  {
    rank: 19,
    name: 'FrostBite',
    tag: '#1133',
    initial: 'F',
    color: '#3b5e63',
    tier: 'DIAMOND',
    division: 'III',
    lp: 322,
    winRate: 49,
    games: 470,
    spark: [10, 11, 12, 13, 12]
  },
  {
    rank: 20,
    name: '无名之辈',
    tag: '#1140',
    initial: '无',
    color: '#3b6353',
    tier: 'DIAMOND',
    division: 'IV',
    lp: 300,
    winRate: 49,
    games: 856,
    spark: [11, 12, 11, 12, 13]
  },
  {
    rank: 21,
    name: 'SkyFall',
    tag: '#1147',
    initial: 'S',
    color: '#5a3b63',
    tier: 'DIAMOND',
    division: 'IV',
    lp: 288,
    winRate: 48,
    games: 1042,
    spark: [12, 11, 12, 11, 13]
  },
  {
    rank: 22,
    name: '青灯古卷',
    tag: '#1154',
    initial: '青',
    color: '#3b4a63',
    tier: 'DIAMOND',
    division: 'IV',
    lp: 266,
    winRate: 48,
    games: 398,
    spark: [10, 12, 11, 12, 12]
  },
  {
    rank: 23,
    name: 'HexCore',
    tag: '#1161',
    initial: 'H',
    color: '#633b4a',
    tier: 'DIAMOND',
    division: 'IV',
    lp: 252,
    winRate: 47,
    games: 733,
    spark: [11, 11, 12, 12, 11]
  },
  {
    rank: 24,
    name: '一叶知秋',
    tag: '#1168',
    initial: '一',
    color: '#3b5e63',
    tier: 'DIAMOND',
    division: 'IV',
    lp: 240,
    winRate: 47,
    games: 1290,
    spark: [12, 12, 11, 13, 12]
  }
]

/** 段位分布：需要全服统计，本地无法计算 */
// TODO(数据源): 段位占比要全服榜单统计，目前无接口
const TIER_DISTRIBUTION_MOCK = [
  { tier: '大师+', percent: '2.3%', width: 10, color: 'var(--blade-strong)' },
  { tier: '钻石', percent: '12.4%', width: 55, color: 'var(--blade-strong)' },
  { tier: '铂金', percent: '26.8%', width: 119, color: '#4bc0a5' },
  { tier: '黄金', percent: '31.2%', width: 138, color: '#c8aa6e' },
  { tier: '白银', percent: '18.6%', width: 82, color: 'var(--text-secondary)' },
  { tier: '青铜', percent: '8.7%', width: 38, color: '#b07d5a' }
]

/** 我的名次 / 百分位：需要全服榜单才能算，本地没有（段位 · LP · 胜率是真实数据） */
// TODO(数据源): 名次与百分位依赖全服榜单，目前只保留设计稿的展示位
const MY_RANK_MOCK = { rank: 1284, percentile: '前 12%' }

/** 大段内 100 LP 晋一个小段，I 段满 100 LP 升入下一个大段 */
const DIVISION_LADDER = ['IV', 'III', 'II', 'I']
const TIER_LADDER = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND']

function tierColor(tier?: string | null): string {
  return TIER_COLOR[(tier ?? '').toUpperCase()] ?? 'var(--text-secondary)'
}

function tierLabelOf(entry: { tier: string; division?: string }): string {
  return rankLabel(entry.tier, entry.division)
}

const visibleRows = computed<LadderEntry[]>(() =>
  LADDER_MOCK.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE)
)

const platformName = computed(() => configStore.platformName.value || '未知大区')

/** 当前选中队列对应的真实排位数据（大乱斗没有排位，取不到） */
const myEntry = computed<HighestRankedEntry | null>(() => {
  if (queue.value === 'solo') return summoner.solo
  if (queue.value === 'flex') return summoner.flex
  return null
})

const myInfoText = computed(() => {
  const entry = myEntry.value
  if (!entry || entry.isProvisional || !entry.tier) return '未定级'
  return `${rankLabel(entry.tier, entry.division)} · ${entry.leaguePoints} LP`
})

const myWinRate = computed(() => {
  const entry = myEntry.value
  if (!entry) return '—'
  return `${winRate(entry.wins, entry.losses)}%`
})

interface RankGoal {
  /** 下一目标段位，如「钻石 I」 */
  label: string
  /** 还差多少 LP；大师以上没有 100 LP 阈值，取不到就为 null */
  needed: number | null
}

const myGoal = computed<RankGoal | null>(() => {
  const entry = myEntry.value
  if (!entry || entry.isProvisional || !entry.tier) return null
  const tier = entry.tier.toUpperCase()
  const needed = Math.max(0, 100 - entry.leaguePoints)
  if (tier === 'MASTER') return { label: '宗师', needed: null }
  if (tier === 'GRANDMASTER') return { label: '王者', needed: null }
  if (tier === 'CHALLENGER') return null
  const tierIndex = TIER_LADDER.indexOf(tier)
  if (tierIndex < 0) return null
  const divisionIndex = DIVISION_LADDER.indexOf((entry.division ?? '').toUpperCase())
  if (divisionIndex >= 0 && divisionIndex < DIVISION_LADDER.length - 1) {
    return { label: rankLabel(tier, DIVISION_LADDER[divisionIndex + 1]), needed }
  }
  const nextTier = TIER_LADDER[tierIndex + 1]
  return { label: nextTier ? rankLabel(nextTier, 'IV') : '大师', needed }
})

const myGoalFill = computed(() => {
  const goal = myGoal.value
  if (!goal) return 0
  // 大师以上没有 100 LP 阈值，用满格表示已经越过可量化的小段天梯
  if (goal.needed === null) return 100
  return Math.min(100, Math.max(0, myEntry.value?.leaguePoints ?? 0))
})

onMounted(async () => {
  await summoner.load()
})
</script>

<template>
  <div class="page">
    <div class="page__left">
      <!-- Podium：前三名 -->
      <section class="podium">
        <article
          v-for="entry in PODIUM_MOCK"
          :key="entry.rank"
          class="podium__card"
          :class="{ 'podium__card--first': entry.rank === 1 }">
          <span class="podium__medal">{{ entry.rank }}</span>
          <Avatar
            :size="entry.rank === 1 ? 68 : 56"
            :radius="entry.rank === 1 ? 20 : 16"
            :initial="entry.initial"
            :color="entry.color"
            :alt="entry.name" />
          <span class="podium__name">{{ entry.name }}</span>
          <Chip
            class="podium__tier"
            icon="gem"
            :text="tierLabelOf(entry)"
            :style="{ color: tierColor(entry.tier) }" />
          <div class="podium__lp">
            <span class="podium__lp-value">{{ groupNumber(entry.lp) }}</span>
            <span class="podium__lp-unit">LP</span>
          </div>
          <div class="podium__meta">
            <span class="podium__wr">{{ entry.winRate }}% 胜率</span>
            <span class="podium__sep" />
            <span class="podium__games">{{ groupNumber(entry.games) }} 场</span>
          </div>
        </article>
      </section>

      <!-- 队列筛选：设计稿在顶栏，顶栏由 layout 统一提供，这里落在内容区 -->
      <SectionHeader title="巅峰榜单">
        <Segmented v-model="queue" :options="QUEUES" />
      </SectionHeader>

      <!-- Leaderboard -->
      <section class="board">
        <header class="board__head">
          <span class="board__th board__th--rank">排名</span>
          <span class="board__th board__th--name">召唤师</span>
          <span class="board__th board__th--tier">段位</span>
          <span class="board__th board__th--lp">LP</span>
          <span class="board__th board__th--wr">胜率</span>
          <span class="board__th board__th--games">场次</span>
          <span class="board__th board__th--spark">趋势</span>
        </header>

        <div v-for="row in visibleRows" :key="row.rank" class="board__row">
          <span class="board__rank">{{ row.rank }}</span>
          <div class="board__summoner">
            <Avatar
              :size="36"
              :radius="11"
              :initial="row.initial"
              :color="row.color"
              :alt="row.name" />
            <div class="board__names">
              <span class="board__name">{{ row.name }}</span>
              <span class="board__tag">{{ row.tag }}</span>
            </div>
          </div>
          <div class="board__tier" :style="{ color: tierColor(row.tier) }">
            <AppIcon name="gem" :size="13" />
            <span class="board__tier-text">{{ tierLabelOf(row) }}</span>
          </div>
          <span class="board__lp">{{ groupNumber(row.lp) }}</span>
          <span class="board__wr">{{ row.winRate }}%</span>
          <span class="board__games">{{ groupNumber(row.games) }}</span>
          <div class="board__spark">
            <span
              v-for="(bar, index) in row.spark"
              :key="index"
              class="board__bar"
              :style="{ height: `${bar}px`, opacity: SPARK_OPACITY[index] }" />
          </div>
        </div>

        <span class="board__grow" />

        <footer class="board__foot">
          <span class="board__info">榜单前 200 名 · 每 1 小时更新一次</span>
          <span class="board__grow" />
          <button
            class="board__pager board__pager--icon"
            type="button"
            :disabled="page <= 1"
            @click="page = Math.max(1, page - 1)">
            <AppIcon name="chevron-left" :size="15" />
          </button>
          <button
            v-for="index in TOTAL_PAGES"
            :key="index"
            class="board__pager"
            :class="{ 'board__pager--active': index === page }"
            type="button"
            @click="page = index">
            {{ index }}
          </button>
          <button
            class="board__pager board__pager--icon"
            type="button"
            :disabled="page >= TOTAL_PAGES"
            @click="page = Math.min(TOTAL_PAGES, page + 1)">
            <AppIcon name="chevron-right" :size="15" />
          </button>
        </footer>
      </section>
    </div>

    <!-- RightRail -->
    <aside class="page__rail">
      <!-- MyRank：段位 / LP / 胜率走真实数据 -->
      <section class="myrank">
        <div class="myrank__head">
          <span class="myrank__title">我的排名</span>
          <span class="myrank__grow" />
          <span class="myrank__scope">{{ platformName }}</span>
        </div>
        <div class="myrank__rank">
          <span class="myrank__hash">#</span>
          <span class="myrank__num">{{ groupNumber(MY_RANK_MOCK.rank) }}</span>
          <span class="myrank__grow" />
          <span class="myrank__pct">{{ MY_RANK_MOCK.percentile }}</span>
        </div>
        <div class="myrank__info">
          <AppIcon name="gem" :size="14" class="myrank__gem" />
          <span class="myrank__tier">{{ myInfoText }}</span>
          <span class="myrank__grow" />
          <span class="myrank__wr">{{ myWinRate }}</span>
        </div>
        <div v-if="myGoal" class="myrank__goal">
          <div class="myrank__goal-labels">
            <span class="myrank__goal-l">距离{{ myGoal.label }}</span>
            <span class="myrank__grow" />
            <span v-if="myGoal.needed !== null" class="myrank__goal-r">
              还需 {{ myGoal.needed }} LP
            </span>
          </div>
          <div class="myrank__track">
            <div class="myrank__fill" :style="{ width: `${myGoalFill}%` }" />
          </div>
        </div>
      </section>

      <!-- TierDistribution -->
      <section class="dist">
        <div class="dist__head">
          <span class="dist__title">段位分布</span>
          <span class="dist__grow" />
          <span class="dist__sub">全服占比</span>
        </div>
        <div v-for="row in TIER_DISTRIBUTION_MOCK" :key="row.tier" class="dist__row">
          <span class="dist__tier">{{ row.tier }}</span>
          <span class="dist__bar">
            <span class="dist__fill" :style="{ width: `${row.width}px`, background: row.color }" />
          </span>
          <span class="dist__grow" />
          <span class="dist__pct">{{ row.percent }}</span>
        </div>
      </section>
    </aside>
  </div>
</template>

<style scoped>
/* 对应设计稿 Content: gap 20 */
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
  width: 280px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- Podium ---------- */
.podium {
  display: flex;
  align-items: flex-end;
  gap: 16px;
}
.podium__card {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.podium__card--first {
  gap: 12px;
  padding: 24px;
  border-color: var(--blade-gold);
}
.podium__medal {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary);
}
.podium__card--first .podium__medal {
  width: 34px;
  height: 34px;
  background: var(--blade-gold);
  color: var(--bg-app);
  font-size: 16px;
}
.podium__name {
  font-family: var(--font-cn);
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.podium__card--first .podium__name {
  font-size: 16px;
}
.podium__tier :deep(.chip__text) {
  font-weight: 600;
}
.podium__lp {
  display: flex;
  align-items: flex-end;
  gap: 4px;
}
.podium__lp-value {
  font-family: var(--font-body);
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
}
.podium__card--first .podium__lp-value {
  font-size: 24px;
  color: var(--blade-gold);
}
.podium__lp-unit {
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--text-muted);
}
.podium__meta {
  display: flex;
  align-items: center;
  gap: 8px;
}
.podium__wr {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--win);
}
.podium__sep {
  width: 1px;
  height: 10px;
  background: var(--border);
}
.podium__games {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}

/* ---------- Leaderboard ---------- */
/* 设计稿 Leaderboard 是 fill_container + 内部 Grow：有富余高度时撑满，不够时按内容高度（不裁切） */
.board {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
  overflow: hidden;
}
.board__head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}
.board__th {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}
.board__row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 20px;
  border-bottom: 1px solid var(--border);
}
.board__th--rank,
.board__rank {
  flex: none;
  width: 56px;
  text-align: center;
}
.board__th--name,
.board__summoner {
  flex: 1;
  min-width: 0;
}
.board__th--tier,
.board__tier {
  flex: none;
  width: 110px;
}
.board__th--lp,
.board__lp {
  flex: none;
  width: 96px;
  text-align: right;
}
.board__th--wr,
.board__wr {
  flex: none;
  width: 84px;
  text-align: right;
}
.board__th--games,
.board__games {
  flex: none;
  width: 88px;
  text-align: right;
}
.board__th--spark,
.board__spark {
  flex: none;
  width: 90px;
}
.board__th--spark {
  text-align: right;
}
.board__rank {
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
}
.board__summoner {
  display: flex;
  align-items: center;
  gap: 12px;
}
.board__names {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.board__name {
  font-family: var(--font-cn);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.board__tag {
  font-family: var(--font-body);
  font-size: 10px;
  color: var(--text-muted);
}
.board__tier {
  display: flex;
  align-items: center;
  gap: 7px;
}
.board__tier-text {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.board__lp {
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}
.board__wr {
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--win);
}
.board__games {
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--text-secondary);
}
.board__spark {
  height: 24px;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 4px;
}
.board__bar {
  width: 6px;
  border-radius: 2px;
  background: var(--blade);
}
.board__grow {
  flex: 1;
}
/* 设计稿 TableFoot 没有 gap：翻页按钮是紧贴的一组 */
.board__foot {
  display: flex;
  align-items: center;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
}
.board__info {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.board__pager {
  flex: none;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}
.board__pager--icon {
  color: var(--text-muted);
}
.board__pager:disabled {
  cursor: default;
}
.board__pager--active {
  background: var(--blade);
  color: #fff;
}

/* ---------- MyRank ---------- */
.myrank {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--blade);
}
.myrank__head,
.myrank__rank,
.myrank__info,
.myrank__goal-labels {
  display: flex;
  align-items: center;
}
.myrank__rank {
  align-items: flex-end;
  gap: 6px;
}
.myrank__grow {
  flex: 1;
}
.myrank__title {
  font-family: var(--font-cn);
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}
.myrank__scope {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.myrank__hash {
  font-family: var(--font-body);
  font-size: 14px;
  font-weight: 700;
  color: var(--text-muted);
}
.myrank__num {
  font-family: var(--font-body);
  font-size: 26px;
  font-weight: 700;
  color: var(--blade-strong);
}
.myrank__pct {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--blade-gold);
}
.myrank__info {
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
}
.myrank__gem {
  color: var(--blade-strong);
}
.myrank__tier {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}
.myrank__wr {
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 600;
  color: var(--win);
}
.myrank__goal {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.myrank__goal-l {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.myrank__goal-r {
  font-family: var(--font-cn);
  font-size: 10px;
  font-weight: 600;
  color: var(--blade-strong);
}
.myrank__track {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.myrank__fill {
  height: 100%;
  border-radius: 3px;
  background: var(--blade);
}

/* ---------- TierDistribution ---------- */
.dist {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.dist__head,
.dist__row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dist__grow {
  flex: 1;
}
.dist__title {
  font-family: var(--font-cn);
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}
.dist__sub {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.dist__tier {
  flex: none;
  width: 44px;
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-secondary);
}
.dist__bar {
  flex: none;
  width: 138px;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.dist__fill {
  display: block;
  height: 100%;
  border-radius: 3px;
}
.dist__pct {
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--text-secondary);
}
</style>
