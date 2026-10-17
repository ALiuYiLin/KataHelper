<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import IconButton from '@renderer/components/ui/IconButton.vue'
import { getFriends, getRecentlyPlayedSummoners, getSummonerByName } from '@renderer/api'
import { routerPush } from '@renderer/router'
import { getProfileIconUrl } from '@renderer/store'
import { useConfigStore } from '@renderer/store/config'
import { LolChatFriend, RecentlyPlayedSummoner, SummonerProfile } from '@renderer/types/lcu'
import { useConnectedEffect, useConnection } from '@renderer/utils/connection'

/**
 * 顶部搜索框（真输入框）。
 *
 * 三个来源：
 * - 好友：`getFriends()`（`@renderer/api`），本地按 `gameName` 过滤；头像用 `icon`（profileIconId）
 * - 最近队友：`getRecentlyPlayedSummoners()`，本地按 `gameName || summonerName` 过滤
 * - 精确匹配：输入里带 `#`（形如 `名字#编号`）时才发 `getSummonerByName('名字#编号')`。
 *   ⚠️ 实测只传名字会 422 INVALID_EMPTY_REQUEST，所以「名字」「编号」两段都必须非空才发请求。
 *
 * 两个本地列表在连上 LCU 后拉一次并缓存；没连上时用缓存照常搜，只是不给「精确匹配」，
 * 下拉里给一句提示，不报错（`request()` 非 2xx / 未连接都会 reject，见 docs/ui-rebuild.md §5.2）。
 */
type SearchSource = 'friend' | 'recent' | 'exact'

interface SearchResult {
  key: string
  puuid: string
  gameName: string
  tagLine: string
  source: SearchSource
  profileIconId?: number
}

const SOURCE_LABEL: Record<SearchSource, string> = {
  friend: '好友',
  recent: '最近队友',
  exact: '精确匹配'
}

/** 输入后 250ms 防抖（好友 / 最近队友是本地过滤，只有精确查询会真的发请求） */
const DEBOUNCE_MS = 250
const MAX_RESULTS = 12

const configStore = useConfigStore()
const { connected } = useConnection()

const query = ref('')
/** 防抖之后的查询词；下拉结果只认它 */
const committed = ref('')
const friends = ref<LolChatFriend[]>([])
const recentMates = ref<RecentlyPlayedSummoner[]>([])
const exactMatch = ref<SummonerProfile | null>(null)
const exactLoading = ref(false)
const focused = ref(false)
const activeIndex = ref(0)
const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)

const serverName = computed(() => configStore.platformName.value || '未知大区')

const toText = (value?: string | number | null): string =>
  value === undefined || value === null ? '' : String(value).trim()

/** 把 `名字#编号` 拆两段（`name` 字段在部分客户端里就是带 # 的完整名） */
function splitNameTag(value?: string | null): { gameName: string; tagLine: string } {
  const raw = toText(value)
  const index = raw.indexOf('#')
  if (index < 0) return { gameName: raw, tagLine: '' }
  return { gameName: toText(raw.slice(0, index)), tagLine: toText(raw.slice(index + 1)) }
}

/** 精确查询条件：必须是 `名字#编号`，两段都非空（只传名字 LCU 会 422） */
function parseNameTag(raw: string): { gameName: string; tagLine: string } | null {
  const index = raw.indexOf('#')
  if (index < 0) return null
  const { gameName, tagLine } = splitNameTag(raw)
  if (!gameName || !tagLine) return null
  return { gameName, tagLine }
}

const nameKeyword = computed(() => toText(committed.value.split('#')[0]).toLowerCase())
const tagKeyword = computed(() => {
  const index = committed.value.indexOf('#')
  return index < 0 ? '' : toText(committed.value.slice(index + 1)).toLowerCase()
})

function matchesName(gameName: string, tagLine: string): boolean {
  const keyword = nameKeyword.value
  if (!keyword) return false
  if (!gameName.toLowerCase().includes(keyword)) return false
  const tag = tagKeyword.value
  if (tag && !tagLine.toLowerCase().includes(tag)) return false
  return true
}

const results = computed<SearchResult[]>(() => {
  if (!committed.value || !nameKeyword.value) return []
  const list: SearchResult[] = []
  const seen = new Set<string>()

  const push = (item: SearchResult): void => {
    if (!item.puuid || !item.gameName || seen.has(item.puuid) || list.length >= MAX_RESULTS) {
      return
    }
    seen.add(item.puuid)
    list.push(item)
  }

  // 1. 精确匹配（只有带 # 的输入才会有结果）
  const exact = exactMatch.value
  if (exact?.puuid) {
    const parts = splitNameTag(toText(exact.gameName) || toText(exact.displayName))
    push({
      key: `exact:${exact.puuid}`,
      puuid: exact.puuid,
      gameName: parts.gameName,
      tagLine: toText(exact.tagLine) || parts.tagLine,
      source: 'exact',
      profileIconId: exact.profileIconId
    })
  }

  // 2. 好友
  for (const friend of friends.value) {
    const fallback = splitNameTag(friend.name)
    const gameName = toText(friend.gameName) || fallback.gameName
    const tagLine = toText(friend.gameTag) || fallback.tagLine
    if (!matchesName(gameName, tagLine)) continue
    push({
      key: `friend:${friend.puuid}`,
      puuid: toText(friend.puuid),
      gameName,
      tagLine,
      source: 'friend',
      profileIconId: friend.icon
    })
  }

  // 3. 最近一起玩的人
  for (const mate of recentMates.value) {
    const fallback = splitNameTag(toText(mate.gameName) || toText(mate.summonerName))
    const gameName = fallback.gameName
    const tagLine = toText(mate.tagLine) || fallback.tagLine
    if (!matchesName(gameName, tagLine)) continue
    push({
      key: `recent:${mate.puuid}`,
      puuid: toText(mate.puuid),
      gameName,
      tagLine,
      source: 'recent'
    })
  }

  return list
})

const activeItem = computed<SearchResult | null>(() => results.value[activeIndex.value] ?? null)

/** 空态/提示文案（永远给一句，不把异常抛出去） */
const emptyHint = computed(() => {
  if (exactLoading.value) return '正在查询召唤师…'
  if (!committed.value) return '输入名字，或 名字#编号 精确查询'
  return '没有找到匹配的召唤师，检查一下拼写、或补上 #编号 再搜'
})

/** 连上 LCU 后拉一次好友 + 最近队友并缓存（失败静默，页面照常能用） */
async function loadSearchSources(): Promise<void> {
  const [friendResult, recentResult] = await Promise.allSettled([
    getFriends(),
    getRecentlyPlayedSummoners()
  ])
  if (friendResult.status === 'fulfilled') friends.value = friendResult.value ?? []
  if (recentResult.status === 'fulfilled') recentMates.value = recentResult.value ?? []
}

useConnectedEffect(loadSearchSources)

let exactToken = 0

async function runExactLookup(raw: string): Promise<void> {
  const token = ++exactToken
  const parsed = parseNameTag(raw)
  // 没有 # / 编号为空：不发请求（会 422），也不动已有结果
  if (!parsed || !connected.value) {
    exactMatch.value = null
    exactLoading.value = false
    return
  }
  exactLoading.value = true
  try {
    const profile = await getSummonerByName(`${parsed.gameName}#${parsed.tagLine}`)
    if (token !== exactToken) return
    exactMatch.value = profile ?? null
  } catch {
    // 没这个名字（404）/ 参数不合法（422）/ 连接刚断开：一律当作「查不到」，
    // 静默降级到本地结果，不往控制台抛
    if (token !== exactToken) return
    exactMatch.value = null
  } finally {
    if (token === exactToken) exactLoading.value = false
  }
}

let debounceTimer: number | undefined

function cancelDebounce(): void {
  if (debounceTimer !== undefined) {
    window.clearTimeout(debounceTimer)
    debounceTimer = undefined
  }
}

function commitQuery(raw: string): void {
  committed.value = raw.trim()
  activeIndex.value = 0
  void runExactLookup(committed.value)
}

watch(query, (value) => {
  cancelDebounce()
  if (!value.trim()) {
    commitQuery('')
    return
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = undefined
    commitQuery(value)
  }, DEBOUNCE_MS)
})

watch(results, () => {
  if (activeIndex.value >= results.value.length) activeIndex.value = 0
})

watch(activeIndex, () => {
  void nextTick(() => {
    const node = panelRef.value?.querySelector<HTMLElement>('.topbar__item--active')
    node?.scrollIntoView({ block: 'nearest' })
  })
})

function clearQuery(): void {
  query.value = ''
  commitQuery('')
}

function moveActive(step: number): void {
  const total = results.value.length
  if (!total) return
  activeIndex.value = (activeIndex.value + step + total) % total
}

function openResult(item: SearchResult): void {
  if (!item.puuid) return
  routerPush({
    path: '/record',
    query: {
      puuid: item.puuid,
      name: item.tagLine ? `${item.gameName}#${item.tagLine}` : item.gameName
    }
  })
  clearQuery()
  focused.value = false
  inputRef.value?.blur()
}

function onInputKeydown(event: KeyboardEvent): void {
  // 中文输入法组字中的 Enter/↑/↓ 不算选中操作
  if (event.isComposing) return
  if (event.key === 'Enter') {
    const item = activeItem.value
    if (!item) return
    event.preventDefault()
    openResult(item)
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveActive(1)
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveActive(-1)
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    clearQuery()
    inputRef.value?.blur()
  }
}

/** Ctrl/Cmd + K：聚焦搜索框 */
function onGlobalKeydown(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    focused.value = true
    inputRef.value?.focus()
    inputRef.value?.select()
  }
}

/** 点页面别处：关下拉 + 失焦 */
function onDocumentMousedown(event: MouseEvent): void {
  const root = rootRef.value
  const target = event.target as Node | null
  if (root && target && root.contains(target)) return
  focused.value = false
  if (document.activeElement === inputRef.value) inputRef.value?.blur()
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  document.addEventListener('mousedown', onDocumentMousedown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  document.removeEventListener('mousedown', onDocumentMousedown)
  cancelDebounce()
})

const minimize = (): void => window.api.windowControl('minimize')
const toggleMaximize = (): void => window.api.windowControl('toggle-maximize')
const close = (): void => window.api.windowControl('close')
</script>

<template>
  <header class="topbar drag">
    <div ref="rootRef" class="topbar__search no-drag" :class="{ 'topbar__search--focus': focused }">
      <AppIcon name="search" :size="16" class="topbar__search-icon" />
      <input
        ref="inputRef"
        v-model="query"
        class="topbar__input"
        type="text"
        placeholder="搜索召唤师（名字#编号）或好友…"
        autocomplete="off"
        spellcheck="false"
        @focus="focused = true"
        @blur="focused = false"
        @keydown="onInputKeydown" />
      <button
        v-if="query"
        class="topbar__clear"
        type="button"
        aria-label="清空"
        @mousedown.prevent
        @click="clearQuery">
        <AppIcon name="x" :size="12" />
      </button>
      <span class="topbar__kbd">Ctrl K</span>

      <div v-if="focused" ref="panelRef" class="topbar__panel" @mousedown.prevent>
        <span v-if="!connected" class="topbar__hint topbar__hint--warn">
          未连接客户端，只能搜本地缓存的最近队友与好友；精确查询需要客户端在线
        </span>

        <button
          v-for="(item, index) in results"
          :key="item.key"
          class="topbar__item"
          :class="{ 'topbar__item--active': index === activeIndex }"
          type="button"
          @click="openResult(item)">
          <Avatar
            :size="28"
            :radius="8"
            :initial="item.gameName.slice(0, 1) || '?'"
            :src="getProfileIconUrl(item.profileIconId)" />
          <span class="topbar__item-main">
            <span class="topbar__item-name">{{ item.gameName }}</span>
            <span v-if="item.tagLine" class="topbar__item-tag">#{{ item.tagLine }}</span>
          </span>
          <span class="topbar__item-source" :class="`topbar__item-source--${item.source}`">
            {{ SOURCE_LABEL[item.source] }}
          </span>
        </button>

        <span v-if="!results.length" class="topbar__hint">{{ emptyHint }}</span>
      </div>
    </div>

    <span class="topbar__flex" />

    <button class="topbar__server no-drag" type="button">
      <span class="topbar__server-dot" />
      <span class="topbar__server-text">{{ serverName }}</span>
      <AppIcon name="chevron-down" :size="13" class="topbar__server-caret" />
    </button>

    <IconButton icon="refresh-cw" />
    <IconButton icon="bell" badge />

    <span class="topbar__divider" />

    <IconButton icon="minus" @click="minimize" />
    <IconButton icon="square" @click="toggleMaximize" />
    <IconButton icon="x" @click="close" />
  </header>
</template>

<style scoped>
.topbar {
  position: relative;
  /* 让搜索下拉盖住下面的内容区 */
  z-index: 30;
  flex: none;
  height: var(--topbar-h);
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 24px;
  background: var(--glass-topbar);
  border-bottom: 1px solid var(--border-topbar);
  backdrop-filter: blur(10px);
}
.topbar__search {
  position: relative;
  width: 360px;
  height: 40px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  border-radius: 12px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
.topbar__search:hover {
  border-color: var(--border-strong);
}
/* 焦点态：边框 + 底色 + 一圈 blade 光晕，全部走 tokens */
.topbar__search--focus {
  background: var(--bg-elevated);
  border-color: var(--blade);
  box-shadow: 0 0 0 3px var(--blade-soft);
}
.topbar__search-icon {
  color: var(--text-muted);
}
.topbar__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  background: transparent;
  border: none;
  outline: none;
  /* 无边框窗口：输入框自己也不能是拖拽区，否则点不进去 */
  -webkit-app-region: no-drag;
  /* base.css 里 body 是 user-select: none，这里要放开，否则选不中文字 */
  user-select: text;
  -webkit-user-select: text;
  cursor: text;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
}
.topbar__input::placeholder {
  font-family: var(--font-cn);
  color: var(--text-muted);
}
.topbar__clear {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--bg-hover);
  color: var(--text-muted);
  cursor: pointer;
}
.topbar__clear:hover {
  color: var(--text-primary);
}
.topbar__kbd {
  flex: none;
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--bg-elevated);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}
.topbar__panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 352px;
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--r-lg);
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: 0 18px 40px var(--glass-strong);
  /* 下拉也要明确 no-drag（顶栏整体是 drag） */
  -webkit-app-region: no-drag;
}
.topbar__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 10px;
  border-radius: var(--r-md);
  text-align: left;
  cursor: pointer;
}
.topbar__item--active {
  background: var(--bg-hover);
}
.topbar__item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 2px;
  overflow: hidden;
}
.topbar__item-name {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.topbar__item-tag {
  flex: none;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.topbar__item-source {
  flex: none;
  padding: 2px 7px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.topbar__item-source--friend {
  background: var(--badge-green-bg);
  color: var(--badge-green-fg);
}
.topbar__item-source--recent {
  background: var(--badge-blue-bg);
  color: var(--badge-blue-fg);
}
.topbar__item-source--exact {
  background: var(--blade-soft);
  color: var(--blade-strong);
}
.topbar__hint {
  padding: 10px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: 1.5;
  color: var(--text-muted);
}
.topbar__hint--warn {
  color: var(--blade-gold);
}
.topbar__flex {
  flex: 1;
}
.topbar__server {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-radius: var(--r-md);
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.topbar__server-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--blade-gold);
}
.topbar__server-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.topbar__server-caret {
  color: var(--text-muted);
}
.topbar__divider {
  width: 1px;
  height: 20px;
  background: var(--border);
}
</style>
