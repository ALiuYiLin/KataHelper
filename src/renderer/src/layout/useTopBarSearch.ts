/**
 * 顶部搜索框（真输入框）的全部逻辑。
 *
 * 从 `layout/TopBar.vue` 原样搬到这里的 script 部分，组件只负责模板与样式。
 *
 * 三个来源：
 * - 好友：`getFriends()`（`@renderer/api`），本地按 `gameName` 过滤；头像用 `icon`（profileIconId）
 * - 最近队友：`getRecentlyPlayedSummoners()`，本地按 `gameName || summonerName` 过滤
 * - 精确匹配：输入里带 `#`（形如 `名字#编号`）时才发 `getSummonerByName('名字#编号')`。
 *   ⚠️ 实测只传名字会 422 INVALID_EMPTY_REQUEST，所以「名字」「编号」两段都必须非空才发请求。
 *
 * 两个本地列表在连上 LCU 后拉一次并缓存；没连上时用缓存照常搜，只是不给「精确匹配」，
 * 下拉里给一句提示，不报错。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getFriends, getRecentlyPlayedSummoners, getSummonerByName, getSummonerIconMap } from '@renderer/api'
import { routerPush } from '@renderer/router'
import { getProfileIconUrl } from '@renderer/store'
import type { LolChatFriend, RecentlyPlayedSummoner, SummonerProfile } from '@renderer/types/lcu'
import { useConnectedEffect, useConnection } from '@renderer/utils/connection'

export type SearchSource = 'friend' | 'recent' | 'exact'

export interface SearchResult {
  key: string
  puuid: string
  gameName: string
  tagLine: string
  source: SearchSource
  profileIconId?: number
}

export const SOURCE_LABEL: Record<SearchSource, string> = {
  friend: '好友',
  recent: '最近队友',
  exact: '精确匹配'
}

/** 输入后 250ms 防抖（好友 / 最近队友是本地过滤，只有精确查询会真的发请求） */
const DEBOUNCE_MS = 250
const MAX_RESULTS = 12

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useTopBarSearch() {
  const { connected } = useConnection()

  const query = ref('')
  /** 防抖之后的查询词；下拉结果只认它 */
  const committed = ref('')
  const friends = ref<LolChatFriend[]>([])
  const recentMates = ref<RecentlyPlayedSummoner[]>([])
  /** puuid → 头像 id（recently-played-summoners 不带，单独批量取） */
  const recentIcons = ref<Record<string, number>>({})
  const exactMatch = ref<SummonerProfile | null>(null)
  const exactLoading = ref(false)
  const focused = ref(false)
  const activeIndex = ref(0)
  const rootRef = ref<HTMLElement | null>(null)
  const inputRef = ref<HTMLInputElement | null>(null)
  const panelRef = ref<HTMLElement | null>(null)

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
        source: 'recent',
        profileIconId: recentIcons.value[mate.puuid]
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
    if (recentResult.status === 'fulfilled') {
      recentMates.value = recentResult.value ?? []
      // 最近队友接口不带头像 id，补一次（内部按 20 个一片；拿不到就保持首字）
      try {
        recentIcons.value = await getSummonerIconMap(
          recentMates.value.map((mate) => mate.puuid)
        )
      } catch {
        // 头像失败不影响搜索
      }
    }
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

  return {
    SOURCE_LABEL,
    connected,
    query,
    focused,
    activeIndex,
    rootRef,
    inputRef,
    panelRef,
    results,
    emptyHint,
    getProfileIconUrl,
    clearQuery,
    openResult,
    onInputKeydown
  }
}
