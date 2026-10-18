/**
 * 设置页的状态与动作（从 `views/settings/index.vue` 的 287 行 script 抽出来）。
 *
 * **单例**：状态在模块级创建一次，7 张卡片都调 `useSettingsPage()` 拿到同一份 ref，
 * 不会因为每张卡各自调一次而出现「各改各的」。
 */
import { computed, onMounted, ref } from 'vue'
import { platforms } from '@renderer/constant'
import type { Platform } from '@renderer/constant/platform'
import { useConfigStore } from '@renderer/store/config'
import { useSettingsStore } from '@renderer/store/settings'
import { useSummonerStore } from '@renderer/store/summoner'
import { useTheme } from '@renderer/store/theme'
import { getProfileIconUrl } from '@renderer/store'
import { useConnection } from '@renderer/utils/connection'
import type { SegmentOption } from '@renderer/components/ui/types'

/**
 * 设置 · 偏好与外观（设计稿帧 YTpuS，赤刃变体）
 *
 * 对应设计稿 Content 帧：LeftColumn（外观 / 常规）+ RightRail 300（账号与大区 / 数据与缓存 / 关于）。
 * 设计稿里的 TopBar（标题、所有更改已保存、窗口按钮）由 layout/ 的成品侧栏顶栏负责，本页不重复实现。
 *
 * 数据说明：
 * - 真实：版本号（IPC `app:version`）、缓存占用与清缓存（IPC `app:cacheStats` / `app:clearCache`）、
 *   账号与大区（summoner store + `platforms`）、权限与连接（`isElevated` / `relaunchAsAdmin` / LCU 端口）
 * - 本项目**没有任何持久化层**（store/config.ts 只是内存 ref，没有 electron-store / localStorage /
 *   配置文件），所以下面主题 / 密度 / 开关 / 下拉这些设置项都只有 UI + 本地 ref 状态。
 */

/**
 * 悬浮小窗的开关（设计稿 cffUE / Nnhun）。
 * 和前几组「只有 UI」的开关不同，这三项**真的会存进 localStorage** 并立刻生效
 * （见 store/settings.ts 与 utils/champSelectOverlay.ts）。
 */
const { settings } = useSettingsStore()

async function openOverlayNow(): Promise<void> {
  await window.api.overlayToggle()
}

const configStore = useConfigStore()
const summoner = useSummonerStore()

/** 我的召唤师头像（DDragon profileicon）；拿不到就空串，Avatar 会退回首字 */
const summonerAvatarUrl = computed(() => getProfileIconUrl(summoner.profile?.profileIconId))

/* ---------------- 本地设置状态（无持久化） ---------------- */

/**
 * 主题：**真的接了** `store/theme` —— 写 `<html data-theme>` 并存在 localStorage，重启后还在。
 * 设计稿这个控件只有 深色 / 浅色 / 跟随系统 三项，赤刃是按需求加进来的第四项。
 */
const { choice: theme, setTheme, options: THEME_OPTIONS } = useTheme()

// TODO(功能): 设计稿只有「强调色」这一行，没有给出可选颜色的取值/预览 → 未实现
// TODO(持久化): 目前只存在内存里，重启会丢
const accent = ref<'blade' | 'blade-strong' | 'win' | 'loss' | 'gold'>('blade')
// TODO(功能): 设计稿只有「紧凑/标准/宽松」这个控件，没有给出三档各自的版式 → 未实现
// TODO(持久化): 目前只存在内存里，重启会丢
/*
 * 界面密度 / 窗口效果 / 开机自启 / 托盘 / 关闭行为：**全部落到主进程**
 * （见 src/main/utils/appSettings.ts），这里只是显示主进程返回的真实状态。
 */
const {
  appSettings,
  trayActive,
  launchAtLoginSupported,
  windowEffectSupported,
  syncAppSettings,
  patchAppSettings
} = useSettingsStore()

const density = computed<string | number>({
  get: () => appSettings.value.density,
  set: (value) => void patchAppSettings({ density: value as 'compact' | 'standard' | 'cozy' })
})

const windowEffect = computed<boolean>({
  get: () => appSettings.value.windowEffect,
  set: (value) => void patchAppSettings({ windowEffect: value })
})

const launchAtLogin = computed<boolean>({
  get: () => appSettings.value.launchAtLogin,
  set: (value) => void patchAppSettings({ launchAtLogin: value })
})

const minimizeToTray = computed<boolean>({
  get: () => appSettings.value.minimizeToTray,
  set: (value) => void patchAppSettings({ minimizeToTray: value })
})

const quitOnClose = computed<boolean>({
  get: () => appSettings.value.quitOnClose,
  set: (value) => void patchAppSettings({ quitOnClose: value })
})

onMounted(() => {
  void syncAppSettings()
})

const DENSITY_OPTIONS: SegmentOption[] = [
  { label: '紧凑', value: 'compact' },
  { label: '标准', value: 'standard' },
  { label: '宽松', value: 'cozy' }
]

// TODO(功能): 界面语言需要整套 i18n，项目目前只有中文，所以先保留 UI 但不假装生效
const language = ref('zh-CN')
const LANGUAGE_OPTIONS = [{ value: 'zh-CN', label: '简体中文' }]

/** 设计稿右侧的强调色色板（颜色都走 tokens.css 的变量） */
// TODO(功能): 只有 --blade / --blade-strong / --win / --loss / --blade-gold 五个令牌，暂不能改全局强调色
const ACCENTS = [
  { value: 'blade', color: 'var(--blade)' },
  { value: 'blade-strong', color: 'var(--blade-strong)' },
  { value: 'win', color: 'var(--win)' },
  { value: 'loss', color: 'var(--loss)' },
  { value: 'gold', color: 'var(--blade-gold)' }
] as const

/* ---------------- 真实数据 ---------------- */

/** 默认大区：用 constants 里的 29 个大区真实列表，按 tag 分组 */
const platformGroups = computed(() => {
  const groups = new Map<string, Platform[]>()
  for (const item of platforms) {
    const list = groups.get(item.tag) ?? []
    list.push(item)
    groups.set(item.tag, list)
  }
  return [...groups.entries()].map(([tag, list]) => ({ tag, list }))
})

/** 选中项用 configStore.platformId 匹配（同名大区 platformId 相同，用名字兜底区分） */
const platformValue = computed({
  get: () => {
    const id = configStore.platformId.value
    if (!id) return ''
    const hit = platforms.find((item) => item.platformId === id)
    return hit ? `${hit.platformId}|${hit.platformName}` : ''
  },
  set: (value: string) => {
    configStore.platformId.value = value.split('|')[0] ?? ''
  }
})

const accountName = computed(() => summoner.nameWithTag || '未获取到召唤师')
const accountSub = computed(() => {
  const level = `Lv. ${summoner.level}`
  return summoner.solo ? `${level} · ${summoner.soloLabel}` : level
})

const connected = computed(() => Boolean(configStore.appPort.value))
const elevated = ref(false)

/* ---------------- 真实数据：版本号 / 缓存（IPC，preload 已暴露） ---------------- */

/** `window.api.appVersion()` -> 主进程 app.getVersion()（如 "1.0.0"）；拿不到时显示占位符 */
const appVersion = ref('')
/** `window.api.cacheStats()` -> { bytes, path }；拿不到（null）时显示占位符 */
const cacheBytes = ref<number | null>(null)
const cacheClearing = ref(false)
/** 清缓存的反馈文案（成功 / 失败） */
const cacheNote = ref<{ text: string; ok: boolean } | null>(null)

/** bytes -> 128.4 MB / 1.24 GB（设计稿文案是「战绩与图标缓存 128 MB」） */
function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

const versionText = computed(() => (appVersion.value ? `v${appVersion.value}` : '--'))
const cacheSizeText = computed(() =>
  cacheBytes.value === null ? '--' : formatBytes(cacheBytes.value)
)

async function loadAppVersion(): Promise<void> {
  try {
    appVersion.value = await window.api.appVersion()
  } catch {
    appVersion.value = ''
  }
}

async function loadCacheStats(): Promise<void> {
  try {
    const stats = await window.api.cacheStats()
    cacheBytes.value = typeof stats?.bytes === 'number' ? stats.bytes : null
  } catch {
    cacheBytes.value = null
  }
}

/** 清除缓存 -> 重新统计一次刷新显示，并给出成功 / 失败反馈 */
async function clearCache(): Promise<void> {
  if (cacheClearing.value) return
  cacheClearing.value = true
  cacheNote.value = null
  try {
    const ok = await window.api.clearCache()
    await loadCacheStats()
    cacheNote.value = ok ? { text: '已清除', ok: true } : { text: '清除失败', ok: false }
  } catch {
    cacheNote.value = { text: '清除失败', ok: false }
  } finally {
    cacheClearing.value = false
  }
}

async function refreshAccount(): Promise<void> {
  await summoner.load(true)
}

async function relaunchAsAdmin(): Promise<void> {
  await window.api.relaunchAsAdmin()
}

async function loadAll(): Promise<void> {
  await syncAppSettings()
  await refreshAccount()
  await Promise.all([loadAppVersion(), loadCacheStats()])
  elevated.value = await window.api.isElevated()
}
/* ---------------- 设计稿里没有真实来源的展示值 ---------------- */

// TODO(功能): 没有更新检查实现，无法判断是否最新
const UPDATE_STATUS_MOCK = '已是最新'
// TODO(持久化): 目前只存在内存里，重启会丢
const dataSource = ref('lcu')
const DATA_SOURCE_OPTIONS = [
  { value: 'lcu', label: 'LCU 本地' },
  { value: 'opgg', label: 'OP.GG' }
]
// TODO(持久化): 目前只存在内存里，重启会丢
const refreshInterval = ref(15)
const REFRESH_INTERVAL_OPTIONS = [
  { value: 5, label: '5 分钟' },
  { value: 15, label: '15 分钟' },
  { value: 30, label: '30 分钟' },
  { value: 60, label: '60 分钟' }
]
// TODO(功能): 自动检查更新需要更新服务，暂未实现
const autoCheckUpdate = ref(true)

const currentLanguage = computed(
  () => LANGUAGE_OPTIONS.find((item) => item.value === language.value)?.label ?? '简体中文'
)
const currentRefreshLabel = computed(
  () => REFRESH_INTERVAL_OPTIONS.find((item) => item.value === refreshInterval.value)?.label ?? ''
)
const currentDataSourceLabel = computed(
  () => DATA_SOURCE_OPTIONS.find((item) => item.value === dataSource.value)?.label ?? ''
)

/* ---------------- 未连接态（设计稿 D6h8C） ---------------- */

/**
 * 全局自动连接的 LCU 状态（`utils/connection`）。本页已有的 `connected`（是否有 LCU 端口）
 * 保留给「权限与连接」卡片，这里用 `lcuConnected` 区分。
 *
 * 处理方式：未连接时**整页覆盖**成状态卡。理由是「账号与大区」卡直接依赖 summoner store
 * （未连接时账号名是「未获取到召唤师」、等级 0），整页状态卡比留一堆空值卡片更清楚；
 * 代价是「外观 / 常规 / 数据与缓存 / 关于」这些与 LCU 无关的本地设置项在未连接时也看不到，
 * 恢复连接后原样出现（这些设置项本身仍是内存态，没有持久化，不受影响）。
 * `lcuChecking`（正在发现客户端）走加载态，避免刚启动就报「未检测到客户端」。
 */
const {
  connected: lcuConnected,
  checking: lcuChecking,
  error: lcuError,
  reconnect,
  pickInstallPath
} = useConnection()

/** StatusCard 抛出的动作 key：reconnect / pick-path（其余 key 本页没有） */
async function onStatusAction(key: string): Promise<void> {
  if (key === 'reconnect') await reconnect()
  if (key === 'pick-path') await pickInstallPath()
}

/** 设置页所有状态与动作（单例）：7 张卡片和 index.vue 都调这个 */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useSettingsPage() {
  return {
    settings,
    openOverlayNow,
    configStore,
    summoner,
    summonerAvatarUrl,
    theme,
    setTheme,
    THEME_OPTIONS,
    accent,
    ACCENTS,
    density,
    DENSITY_OPTIONS,
    windowEffect,
    launchAtLogin,
    minimizeToTray,
    quitOnClose,
    language,
    LANGUAGE_OPTIONS,
    currentLanguage,
    trayActive,
    launchAtLoginSupported,
    windowEffectSupported,
    platformGroups,
    platformValue,
    accountName,
    accountSub,
    refreshAccount,
    connected,
    elevated,
    appVersion,
    cacheBytes,
    cacheClearing,
    cacheNote,
    versionText,
    cacheSizeText,
    clearCache,
    relaunchAsAdmin,
    dataSource,
    DATA_SOURCE_OPTIONS,
    refreshInterval,
    REFRESH_INTERVAL_OPTIONS,
    autoCheckUpdate,
    UPDATE_STATUS_MOCK,
    currentRefreshLabel,
    currentDataSourceLabel,
    lcuConnected,
    lcuChecking,
    lcuError,
    reconnect,
    pickInstallPath,
    onStatusAction,
    /** 页面挂载时拉一次版本 / 缓存 / 账号 */
    init: loadAll
  }
}
