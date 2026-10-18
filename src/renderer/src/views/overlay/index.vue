<script setup lang="ts">
/**
 * 悬浮小窗（设计稿 `cffUE` 小窗·符文与出装 / `Nnhun` 小窗·推荐出装 / `ScWKM` 悬浮示意）。
 *
 * 440 宽、无边框、默认置顶、不占任务栏（窗口本身由主进程 `createOverlayWindow` 建）。
 * 两个 tab：
 * - **符文推荐**：当前英雄的国服推荐符文（101 官方站，按英雄+分路统计），每套带选取率/胜率，
 *   选中后上方预览完整符文树，底部「应用」把这一套导入客户端（LCU `/lol-perks/v1/pages`）。
 * - **推荐出装**：同一份数据里的分阶段出装（起始装 / 鞋 / 核心 / 四~六件），带选取率/胜率。
 *
 * 数据链路：LCU 选人会话 → 我的英雄 + 分路 → `window.api.championStrategy()`（主进程拉 101 并缓存）。
 * 客户端没在选人时，用最近一局玩过的英雄兜底（否则小窗一片空白）。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  getChampSelectSession,
  getCurrentSummonerMatches,
  getChampionStrategy,
  type ChampionStrategyBundle,
  getPerkInventory,
  getPerkPages,
  importRunePage,
  updateRunePage
} from '@renderer/api'
import AppIcon from '@renderer/components/AppIcon.vue'
import OverlayTitlebar from '@renderer/business/overlay/OverlayTitlebar.vue'
import OverlayRunesPanel from '@renderer/business/overlay/OverlayRunesPanel.vue'
import OverlayBuildPanel from '@renderer/business/overlay/OverlayBuildPanel.vue'
import type { OverlayTitlebarVm } from '@renderer/business/overlay/OverlayTitlebar.vue'
import type { OverlayRunesVm } from '@renderer/business/overlay/OverlayRunesPanel.vue'
import type { OverlayBuildVm } from '@renderer/business/overlay/OverlayBuildPanel.vue'
import { useChampionStore } from '@renderer/store/champion'
import { useSummonerStore } from '@renderer/store/summoner'
import { getItemIconUrl } from '@renderer/store'
import type { Matches } from '@renderer/types'
import { getChampionIconUrl } from '@renderer/utils'
import { startAutoConnect } from '@renderer/utils/connection'
import { isShard, resolveStyles, shardLabel, useRuneIndex } from '@renderer/utils/runes'

type TabKey = 'runes' | 'build'

interface RuneOption {
  keystone: number
  perkIds: number[]
  pickRate: number
  winRate: number
  games: number
  styleCode: string
}

const tab = ref<TabKey>('runes')
const championId = ref(0)
const lane = ref('')
const loading = ref(true)
const error = ref('')
const strategy = ref<ChampionStrategyBundle | null>(null)
const selectedIndex = ref(0)
const applyState = ref<{ status: 'idle' | 'loading' | 'done' | 'error'; message: string }>({
  status: 'idle',
  message: ''
})

const championStore = useChampionStore()
const runes = useRuneIndex()

const champion = computed(() => {
  if (!championId.value) return null
  const champions = (championStore.champions ?? {}) as Record<string, { key: string; name: string }>
  const hit = Object.values(champions).find((item) => String(item.key) === String(championId.value))
  if (!hit) return null
  return { name: hit.name, icon: getChampionIconUrl(championId.value) }
})

const options = computed<RuneOption[]>(() => {
  const list = (strategy.value?.runes?.runes ?? []) as RuneOption[]
  return list.filter((item) => Array.isArray(item.perkIds) && item.perkIds.length >= 4)
})

const selected = computed<RuneOption | undefined>(() => options.value[selectedIndex.value])

/** 主系 / 副系 / 碎片拆开，预览和列表都用 */
function splitPerks(perkIds: number[]): {
  primary: number[]
  secondary: number[]
  shards: number[]
} {
  const runesOnly = perkIds.filter((id) => !isShard(id))
  return {
    primary: runesOnly.slice(0, 4),
    secondary: runesOnly.slice(4, 6),
    shards: perkIds.filter((id) => isShard(id))
  }
}

const selectedParts = computed(() => splitPerks(selected.value?.perkIds ?? []))

const primaryStyle = computed(() => {
  const keystone = selectedParts.value.primary[0]
  return keystone ? (runes.runeById(keystone)?.styleName ?? '') : ''
})

/** 出装：把 101 的分阶段数据摊平成一组卡片 */
interface BuildPhaseView {
  label: string
  items: { id: number; icon: string }[]
  pickRate: number
  winRate: number
}

const buildPhases = computed<BuildPhaseView[]>(() => {
  const build = strategy.value?.build
  if (!build) return []
  const phases: BuildPhaseView[] = []
  const push = (
    label: string,
    list: { ids: number[]; pickRate: number; winRate: number }[]
  ): void => {
    const best = list?.[0]
    if (!best?.ids?.length) return
    phases.push({
      label,
      items: best.ids.map((id) => ({ id, icon: getItemIconUrl(id) })),
      pickRate: best.pickRate,
      winRate: best.winRate
    })
  }
  if (build.starting) push('起始装', [build.starting])
  push('鞋子', build.shoes)
  push('核心装', build.core)
  push('第四件', build.fourth)
  push('第五件', build.fifth)
  push('第六件', build.sixth)
  return phases
})

function percent(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return `${value.toFixed(1)}%`
}

/* ------------------------------------------------------------ 窗口控制 */

const pinned = ref(true)

async function pin(): Promise<void> {
  const state = await window.api.overlaySetPin(!pinned.value)
  pinned.value = state.pinned
}

function minimize(): void {
  void window.api.overlayMinimize()
}

function close(): void {
  void window.api.overlayClose()
}

/* ------------------------------------------------------------ 数据加载 */

/** 选人会话里的「我」 */
function myChampionFromSession(session: unknown): { championId: number; lane: string } {
  const record = session as {
    localPlayerCellId?: number
    myTeam?: { cellId: number; championId: number; assignedPosition: string }[]
  } | null
  if (!record?.myTeam?.length) return { championId: 0, lane: '' }
  const me =
    record.myTeam.find((item) => item.cellId === record.localPlayerCellId) ?? record.myTeam[0]
  return { championId: Number(me?.championId ?? 0), lane: String(me?.assignedPosition ?? '') }
}

async function loadStrategy(id: number, position: string): Promise<void> {
  if (!id) {
    strategy.value = null
    error.value = '客户端还没选英雄'
    loading.value = false
    return
  }
  loading.value = true
  error.value = ''
  try {
    strategy.value = await getChampionStrategy({
      championId: id,
      lane: position || undefined
    })
    selectedIndex.value = 0
    const runesResult = strategy.value?.runes
    if (runesResult && !runesResult.ok) error.value = runesResult.error ?? ''
  } catch (e) {
    error.value = (e as Error).message
    strategy.value = null
  } finally {
    loading.value = false
  }
}

async function refresh(): Promise<void> {
  const session = await getChampSelectSession().catch(() => null)
  const mine = myChampionFromSession(session?.data)
  let nextChampion = mine.championId
  let nextLane = mine.lane

  // 不在选人阶段时用「最近一局玩过的英雄」兜底，否则小窗永远是空的
  if (!nextChampion) {
    const fallback = await lastPlayedChampion()
    nextChampion = fallback.championId
    nextLane = nextLane || fallback.lane
  }

  const changed = nextChampion !== championId.value || nextLane !== lane.value
  championId.value = nextChampion
  lane.value = nextLane
  if (changed || !strategy.value) await loadStrategy(nextChampion, nextLane)
}

/** 最近一局自己的英雄 + 分路（LCU 战绩列表的第一局） */
async function lastPlayedChampion(): Promise<{ championId: number; lane: string }> {
  try {
    const summoner = useSummonerStore()
    const puuid = summoner.profile?.puuid ?? ''
    if (!puuid) return { championId: 0, lane: '' }
    // 注意：返回的是 LCU 的 product 结构 `{ games: { games: Game[] } }`，外面这层不是数组；
    // 而且 begIndex/endIndex 是闭区间，endIndex 给 0 会拿到空列表
    const product = (await getCurrentSummonerMatches({ begIndex: 0, endIndex: 4 })) as Matches
    const game = product?.games?.games?.[0]
    if (!game) return { championId: 0, lane: '' }
    const identity = (game.participantIdentities ?? []).find((item) => item.player?.puuid === puuid)
    const me = (game.participants ?? []).find(
      (item) => item.participantId === identity?.participantId
    )
    const lane = String(me?.timeline?.lane ?? '').toUpperCase()
    return {
      championId: Number(me?.championId ?? 0),
      lane:
        lane === 'BOTTOM' ||
        lane === 'MIDDLE' ||
        lane === 'TOP' ||
        lane === 'JUNGLE' ||
        lane === 'UTILITY'
          ? lane
          : ''
    }
  } catch {
    return { championId: 0, lane: '' }
  }
}

/* ------------------------------------------------------------ 应用符文 */

/* ---------------- 抽到 business/overlay/ 的视图模型 ---------------- */

const titlebarVm = computed<OverlayTitlebarVm>(() => ({
  championName: champion.value?.name ?? '',
  championIcon: champion.value?.icon,
  lane: lane.value,
  title: champion.value ? `${champion.value.name} · ${lane.value || '未分配分路'}` : '尚未选英雄',
  pinned: pinned.value
}))

const runesVm = computed<OverlayRunesVm>(() => ({
  selected: Boolean(selected.value),
  keystoneIcon: runes.iconOf(selectedParts.value.primary[0]),
  primaryStyle: primaryStyle.value,
  winRateText: percent(selected.value?.winRate ?? 0),
  parts: selectedParts.value,
  options: options.value,
  selectedIndex: selectedIndex.value,
  loading: loading.value,
  error: error.value,
  runeIconOf: (id: number) => runes.iconOf(id),
  runeNameOf: (id: number) => runes.runeById(id)?.name,
  shardLabelOf: (id: number) => shardLabel(id),
  splitPerks: (ids: number[]) => splitPerks(ids),
  percentOf: (value: number) => percent(value)
}))

const buildVm = computed<OverlayBuildVm>(() => ({
  phases: buildPhases.value,
  loading: loading.value,
  error: error.value,
  percentOf: (value: number) => percent(value)
}))

async function applyRunes(): Promise<void> {
  const option = selected.value
  if (!option) return
  const { primaryStyleId, subStyleId } = resolveStyles(option.perkIds, runes.index)
  if (!primaryStyleId || !subStyleId) {
    applyState.value = {
      status: 'error',
      message: '符文系别没解析出来（DDragon 符文数据还没加载完？）'
    }
    return
  }

  const name = `卡特助手 · ${champion.value?.name ?? '英雄'}`
  const body = {
    name,
    primaryStyleId,
    subStyleId,
    selectedPerkIds: option.perkIds
  }

  applyState.value = { status: 'loading', message: '正在导入符文页…' }
  try {
    const pages = (await getPerkPages().catch(() => [])) as { id?: number; name?: string }[]
    const mine = (Array.isArray(pages) ? pages : []).find((page) =>
      String(page?.name ?? '').startsWith('卡特助手')
    )
    if (mine && Number(mine.id) > 0) {
      await updateRunePage(Number(mine.id), body)
      applyState.value = { status: 'done', message: `已更新符文页「${name}」` }
      return
    }
    const inventory = await getPerkInventory().catch(() => null)
    if (inventory?.canAddCustomPage === false) {
      applyState.value = {
        status: 'error',
        message: '自定义符文页已满，请先在客户端删掉一个'
      }
      return
    }
    await importRunePage(body)
    applyState.value = { status: 'done', message: `已导入符文页「${name}」` }
  } catch (e) {
    applyState.value = { status: 'error', message: `导入失败：${(e as Error).message}` }
  }
}

let timer: ReturnType<typeof setInterval> | null = null

onMounted(async () => {
  pinned.value = (await window.api.overlayState()).pinned
  // 小窗是独立窗口，不带主窗口的布局层，所以要自己建 LCU 连接
  await startAutoConnect()
  await refresh()
  // 选人阶段换英雄要跟着变；2 秒一次足够（这是个只读的本地接口）
  timer = setInterval(() => void refresh(), 2000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="overlay">
    <!-- 标题栏：整条可拖动，按钮区 no-drag -->
    <OverlayTitlebar :vm="titlebarVm" @toggle-pin="pin" @minimize="minimize" @close="close" />

    <div class="tabs">
      <button
        class="tabs__item"
        :class="{ 'tabs__item--active': tab === 'runes' }"
        type="button"
        @click="tab = 'runes'">
        符文推荐
      </button>
      <button
        class="tabs__item"
        :class="{ 'tabs__item--active': tab === 'build' }"
        type="button"
        @click="tab = 'build'">
        推荐出装
      </button>
    </div>

    <div class="body">
      <!-- 符文推荐 -->
      <OverlayRunesPanel v-if="tab === 'runes'" :vm="runesVm" @select="selectedIndex = $event" />

      <!-- 推荐出装 -->
      <OverlayBuildPanel v-else :vm="buildVm" />
    </div>

    <footer class="footer">
      <span
        v-if="applyState.message"
        class="footer__msg"
        :class="`footer__msg--${applyState.status}`">
        {{ applyState.message }}
      </span>
      <button
        class="footer__apply"
        type="button"
        :disabled="tab !== 'runes' || !selected || applyState.status === 'loading'"
        @click="applyRunes">
        <AppIcon name="download" :size="14" />
        <span>{{ applyState.status === 'loading' ? '导入中…' : '应用这套符文' }}</span>
      </button>
    </footer>
  </div>
</template>

<style scoped src="./overlay.css"></style>
