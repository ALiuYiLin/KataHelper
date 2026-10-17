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
    <header class="titlebar">
      <span
        class="titlebar__chip"
        :title="champion ? `${champion.name} · ${lane || '未分配分路'}` : '尚未选英雄'">
        <i class="titlebar__av">
          <img v-if="champion?.icon" :src="champion.icon" alt="" />
          <AppIcon v-else name="swords" :size="11" />
        </i>
        <span class="titlebar__name">{{ champion?.name ?? '未选英雄' }}</span>
      </span>
      <span class="titlebar__lane">{{ lane || '—' }}</span>
      <span class="titlebar__spacer" />
      <button
        class="titlebar__btn"
        :class="{ 'titlebar__btn--on': pinned }"
        type="button"
        title="置顶"
        @click="pin">
        <AppIcon name="pin" :size="13" />
      </button>
      <button class="titlebar__btn" type="button" title="最小化" @click="minimize">
        <AppIcon name="minus" :size="13" />
      </button>
      <button class="titlebar__btn titlebar__btn--close" type="button" title="关闭" @click="close">
        <AppIcon name="x" :size="13" />
      </button>
    </header>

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
      <template v-if="tab === 'runes'">
        <section v-if="selected" class="preview">
          <header class="preview__head">
            <i class="preview__keystone">
              <img
                v-if="runes.iconOf(selectedParts.primary[0])"
                :src="runes.iconOf(selectedParts.primary[0])"
                alt="" />
            </i>
            <span class="preview__title">{{ primaryStyle }}</span>
            <span class="preview__spacer" />
            <span class="preview__rate">胜率 {{ percent(selected.winRate) }}</span>
          </header>
          <div class="preview__tree">
            <div class="preview__main">
              <span
                v-for="id in selectedParts.primary"
                :key="id"
                class="rune rune--main"
                :title="runes.runeById(id)?.name ?? ''">
                <img v-if="runes.iconOf(id)" :src="runes.iconOf(id)" alt="" />
              </span>
            </div>
            <div class="preview__sec">
              <span
                v-for="id in selectedParts.secondary"
                :key="id"
                class="rune rune--sec"
                :title="runes.runeById(id)?.name ?? ''">
                <img v-if="runes.iconOf(id)" :src="runes.iconOf(id)" alt="" />
              </span>
            </div>
            <div class="preview__shards">
              <span
                v-for="id in selectedParts.shards"
                :key="id"
                class="shard"
                :title="shardLabel(id)">
                {{ shardLabel(id).slice(0, 2) }}
              </span>
            </div>
          </div>
        </section>

        <section class="list">
          <button
            v-for="(option, index) in options"
            :key="index"
            class="option"
            :class="{ 'option--active': index === selectedIndex }"
            type="button"
            @click="selectedIndex = index">
            <i class="option__keystone">
              <img
                v-if="runes.iconOf(option.keystone)"
                :src="runes.iconOf(option.keystone)"
                alt="" />
            </i>
            <span class="option__info">
              <span class="option__name">
                {{ runes.runeById(option.keystone)?.name ?? '未知符文' }}
              </span>
              <span class="option__runes">
                <i
                  v-for="id in splitPerks(option.perkIds).primary.slice(1)"
                  :key="id"
                  class="option__rune">
                  <img v-if="runes.iconOf(id)" :src="runes.iconOf(id)" alt="" />
                </i>
                <i
                  v-for="id in splitPerks(option.perkIds).secondary.slice(0, 1)"
                  :key="`s-${id}`"
                  class="option__rune option__rune--sec">
                  <img v-if="runes.iconOf(id)" :src="runes.iconOf(id)" alt="" />
                </i>
              </span>
            </span>
            <span class="option__rates">
              <span class="option__rate">胜率 {{ percent(option.winRate) }}</span>
              <span class="option__rate option__rate--sub">
                选取 {{ percent(option.pickRate) }}
              </span>
            </span>
          </button>

          <p v-if="!options.length" class="empty">
            <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="14" />
            <span>{{ loading ? '正在拉推荐符文…' : error || '这个英雄还没有推荐符文' }}</span>
          </p>
        </section>
      </template>

      <!-- 推荐出装 -->
      <section v-else class="builds">
        <div v-for="phase in buildPhases" :key="phase.label" class="phase">
          <header class="phase__head">
            <span class="phase__label">{{ phase.label }}</span>
            <span class="phase__spacer" />
            <span class="phase__rate">胜率 {{ percent(phase.winRate) }}</span>
            <span class="phase__rate phase__rate--sub">选取 {{ percent(phase.pickRate) }}</span>
          </header>
          <div class="phase__items">
            <span v-for="item in phase.items" :key="item.id" class="item" :title="`#${item.id}`">
              <img v-if="item.icon" :src="item.icon" alt="" />
              <span v-else class="item__fallback">{{ item.id }}</span>
            </span>
          </div>
        </div>
        <p v-if="!buildPhases.length" class="empty">
          <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="14" />
          <span>{{ loading ? '正在拉推荐出装…' : error || '这个英雄还没有推荐出装' }}</span>
        </p>
      </section>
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

<style scoped>
.overlay {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--bg-app);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  overflow: hidden;
}

/* --------------------------------------------------------------- 标题栏 */
.titlebar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 8px 0 12px;
  background: var(--bg-elevated);
  -webkit-app-region: drag;
}
.titlebar__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 2px;
  border-radius: 999px;
  background: var(--bg-panel);
  max-width: 220px;
}
.titlebar__av {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}
.titlebar__av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.titlebar__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.titlebar__lane {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.titlebar__spacer {
  flex: 1;
}
.titlebar__btn {
  -webkit-app-region: no-drag;
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
}
.titlebar__btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.titlebar__btn--on {
  color: var(--blade-strong);
  background: var(--blade-soft);
}
.titlebar__btn--close:hover {
  background: var(--loss);
  color: #fff;
}

/* ------------------------------------------------------------------ tabs */
.tabs {
  flex: none;
  display: flex;
  gap: 4px;
  height: 34px;
  padding: 4px 8px;
  border-bottom: 1px solid var(--border);
}
.tabs__item {
  flex: 1;
  height: 26px;
  border-radius: var(--r-sm);
  background: transparent;
  border: none;
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.tabs__item--active {
  background: var(--bg-hover);
  color: var(--text-primary);
  font-weight: 600;
}

/* ------------------------------------------------------------------ body */
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  overflow-y: auto;
}

/* 预览 */
.preview {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: var(--r-lg);
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.preview__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.preview__keystone {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.preview__keystone img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.preview__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.preview__spacer {
  flex: 1;
}
.preview__rate {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}
.preview__tree {
  display: flex;
  align-items: center;
  gap: 10px;
}
.preview__main,
.preview__sec,
.preview__shards {
  display: flex;
  align-items: center;
  gap: 4px;
}
.rune {
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.rune--main {
  width: 30px;
  height: 30px;
}
.rune--sec {
  width: 26px;
  height: 26px;
  opacity: 0.9;
}
.rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.shard {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--slot);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

/* 列表 */
.list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.option {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 8px;
  border-radius: var(--r-md);
  background: var(--bg-panel);
  border: 1px solid transparent;
  cursor: pointer;
  text-align: left;
}
.option:hover {
  border-color: var(--border-strong);
}
.option--active {
  border-color: var(--blade);
  background: var(--blade-soft);
}
.option__keystone {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.option__keystone img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.option__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.option__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.option__runes {
  display: flex;
  gap: 3px;
}
.option__rune {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.option__rune--sec {
  opacity: 0.75;
}
.option__rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.option__rates {
  flex: none;
  width: 74px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}
.option__rate {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}
.option__rate--sub {
  color: var(--text-muted);
}

/* 出装 */
.builds {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.phase {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.phase__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.phase__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.phase__spacer {
  flex: 1;
}
.phase__rate {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}
.phase__rate--sub {
  color: var(--text-muted);
}
.phase__items {
  display: flex;
  gap: 6px;
}
.item {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.item__fallback {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.empty {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px 2px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ----------------------------------------------------------------- footer */
.footer {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px 10px;
  border-top: 1px solid var(--border);
}
.footer__msg {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.footer__msg--done {
  color: var(--win);
}
.footer__msg--error {
  color: var(--loss);
}
.footer__apply {
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border-radius: 10px;
  background: var(--blade);
  color: #fff;
  border: none;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: pointer;
}
.footer__apply:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
