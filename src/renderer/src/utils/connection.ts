import { ref, watch } from 'vue'
import { getChampionInfo, getGameVersion, getPRunes, getSummonerSpell } from '@renderer/api/ddragon'
import { useChampionStore, useGameStore } from '@renderer/store'
import { useConfigStore } from '@renderer/store/config'
import { useSummonerStore } from '@renderer/store/summoner'
import { lcuGet } from './request'
import { lcu } from '@10coding/kata-lcu/renderer'

/**
 * LCU 自动连接（不再有「手动连接」页面）。
 *
 * 启动即尝试发现客户端（端口与 token 来自 lockfile / 进程命令行 / Ux 日志，
 * 见 `src/main/utils/lcu.ts`），拿不到就每隔 `RETRY_MS` 重试一次；
 * 连上之后顺手把 DDragon 数据（版本 / 英雄 / 召唤师技能 / 符文）和召唤师资料拉好，
 * 这样各页面不用各自判断。
 *
 * 连接期间还有一层「健康检查」：本地请求偶尔会 401（客户端重启后 token 变了），
 * 一旦发现就切回未连接并重新走发现流程，避免一直拿着过期 token 报错。
 */
const connected = ref(false)
/** 只在**首次检测**期间为 true（界面用 `checking ? 'loading' : 'disconnected'` 显示骨架） */
const checking = ref(false)
const tried = ref(false)
const error = ref('')
const loadingGameData = ref(false)
/** 防止发现流程重入（不暴露给界面，界面看 `checking`） */
let inFlight = false

/** 主进程的发现流程要起 PowerShell + 扫目录，间隔别太短 */
const RETRY_MS = 8000
const HEALTH_MS = 20000

let retryTimer: number | undefined
let healthTimer: number | undefined

/**
 * 拉 DDragon 的版本 / 英雄 / 技能 / 符文。
 *
 * 依赖的是**外网**而不是 LCU，所以「没连上客户端」时也应该能加载 ——
 * 否则页面会一直显示 "?" 占位（实测：走 IPC 桥的浏览器环境里全部图标都缺）。
 */
export async function loadGameData(force = false): Promise<void> {
  const gameStore = useGameStore()
  const championStore = useChampionStore()
  const hasChampions = Object.keys(championStore.champions ?? {}).length > 0
  if (!force && gameStore.version && hasChampions) return
  if (loadingGameData.value) return
  loadingGameData.value = true
  try {
    const versions = await getGameVersion<string[]>()
    gameStore.version = versions?.[0] ?? gameStore.version
    const [spells, runes, champions] = await Promise.allSettled([
      getSummonerSpell(),
      getPRunes(),
      getChampionInfo<{ data: Record<string, unknown> }>()
    ])
    if (spells.status === 'fulfilled') gameStore.summoner = spells.value
    if (runes.status === 'fulfilled') gameStore.pRunes = runes.value
    if (champions.status === 'fulfilled' && champions.value?.data) {
      championStore.champions = champions.value.data
    }
  } catch {
    // 外网拿不到就保持空数组/空对象，页面自己会降级
  } finally {
    loadingGameData.value = false
  }
}

function stopRetry(): void {
  if (retryTimer !== undefined) {
    window.clearInterval(retryTimer)
    retryTimer = undefined
  }
}

function stopHealth(): void {
  if (healthTimer !== undefined) {
    window.clearInterval(healthTimer)
    healthTimer = undefined
  }
}

/** 连上以后定期确认 token 还有效；失效就回到未连接并重新发现 */
function startHealth(): void {
  if (healthTimer !== undefined) return
  healthTimer = window.setInterval(async () => {
    if (!connected.value) return
    const response = await lcuGet('/lol-summoner/v1/current-summoner')
    if (response.status === 401 || response.status === 0) {
      connected.value = false
      error.value = '客户端连接已失效，正在重新检测'
      stopHealth()
      const configStore = useConfigStore()
      configStore.appPort.value = null
      configStore.remotingAuthToken.value = null
      void startAutoConnect()
      return
    }
    // 顺带自愈：DDragon 那几个（版本 / 英雄 / 技能 / 符文）走的是外网，
    // 启动时可能失败一次就再也不补，页面会一直显示 "?" 占位。缺了就再拉一次。
    const gameStore = useGameStore()
    const championStore = useChampionStore()
    const missingGameData =
      !gameStore.version ||
      Object.keys(championStore.champions ?? {}).length === 0 ||
      Object.keys(gameStore.summoner?.data ?? {}).length === 0
    if (missingGameData && !loadingGameData.value) void loadGameData()
  }, HEALTH_MS)
}

function startRetry(): void {
  if (retryTimer !== undefined) return
  retryTimer = window.setInterval(() => {
    if (connected.value) {
      stopRetry()
      return
    }
    void connect()
  }, RETRY_MS)
}

/** 发现一次客户端；成功就把端口/token 写进 config 并预热数据 */
export async function connect(): Promise<boolean> {
  if (inFlight) return connected.value
  inFlight = true
  // 只有「首次检测」才让界面显示骨架；之后的重试不再闪加载态
  if (!tried.value) checking.value = true
  const configStore = useConfigStore()
  try {
    const result = await window.api.gameInfo()
    if (result?.ok && result.credentials) {
      configStore.appPort.value = result.credentials.appPort
      configStore.remotingAuthToken.value = result.credentials.remotingAuthToken
      connected.value = true
      error.value = ''
      stopRetry()
      startHealth()
      // 预热：游戏数据 + 召唤师资料（失败不影响已连接状态）
      void loadGameData().then(() => useSummonerStore().load(true))
      return true
    }
    connected.value = false
    error.value = result?.error ?? '未检测到英雄联盟客户端'
    return false
  } catch (err) {
    connected.value = false
    error.value = (err as Error).message
    return false
  } finally {
    inFlight = false
    checking.value = false
    tried.value = true
  }
}

/** 启动时调用一次：立刻试，失败就自动重试 */
export async function startAutoConnect(): Promise<void> {
  if (connected.value || checking.value) return
  const ok = await connect()
  if (!ok) startRetry()
}

/** 用户点「重新检测」 */
export async function reconnect(): Promise<boolean> {
  stopRetry()
  const ok = await connect()
  if (!ok) startRetry()
  return ok
}

/** 用户点「手动选择路径」：弹目录选择框 → 存起来 → 重新发现 */
export async function pickInstallPath(): Promise<boolean> {
  const picked = await lcu.pickPath()
  if (!picked) return false
  return reconnect()
}

/**
 * 页面里包住「需要 LCU 的首次拉取」。
 *
 * 删掉手动连接页之后，页面会在自动连接完成**之前**就 mount，这时候 `appPort` 还是 null，
 * 直接发请求只会拿到失败（`https://127.0.0.1:null/...`）。
 * 用这个包一层：没连上就不跑，连上（含客户端重启后重新连上）自动跑一次。
 *
 * 用法（在 `<script setup>` 顶层调用，不要在 onMounted 里）：
 * ```ts
 * useConnectedEffect(loadMastery)
 * ```
 */
export function useConnectedEffect(run: () => void | Promise<void>): void {
  watch(
    connected,
    (isConnected) => {
      if (isConnected) void run()
    },
    { immediate: true }
  )
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useConnection() {
  return {
    connected,
    checking,
    tried,
    error,
    startAutoConnect,
    reconnect,
    pickInstallPath,
    connect
  }
}
