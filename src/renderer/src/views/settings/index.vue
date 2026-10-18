<script setup lang="ts">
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
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import GameSettingsSnapshotCard from './GameSettingsSnapshotCard.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import Chip from '@renderer/components/ui/Chip.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import type { SegmentOption } from '@renderer/components/ui/types'
import { platforms } from '@renderer/constant'
import type { Platform } from '@renderer/constant/platform'
import { useConfigStore } from '@renderer/store/config'
import { useSettingsStore } from '@renderer/store/settings'
import { useSummonerStore } from '@renderer/store/summoner'
import { useTheme } from '@renderer/store/theme'
import { getProfileIconUrl } from '@renderer/store'
import { useConnection } from '@renderer/utils/connection'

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

onMounted(async () => {
  // 版本号与缓存占用是本页的真实数据，先取，避免后面的 LCU 调用异常时取不到
  await Promise.all([loadAppVersion(), loadCacheStats()])
  await summoner.load()
  elevated.value = await window.api.isElevated()
})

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
</script>

<template>
  <div class="page" :class="{ 'page--status': !lcuConnected }">
    <!-- 未连接态（设计稿 D6h8C）：整页覆盖，下面的左右两栏不渲染 -->
    <StatusCard
      v-if="!lcuConnected"
      :state="lcuChecking ? 'loading' : 'disconnected'"
      :sub="lcuError || undefined"
      @action="onStatusAction" />

    <template v-else>
      <!-- LeftColumn -->
      <div class="page__left">
        <!-- Appearance -->
        <section class="card card--gap-16">
          <header class="card__head">
            <div class="card__titles">
              <h2 class="card__title">外观</h2>
              <p class="card__sub">主题、强调色与界面密度</p>
            </div>
            <span class="card__flex" />
            <!-- 设计稿原文案，保持不动 -->
            <span class="tag tag--blade">浅色主题已支持</span>
          </header>

          <p class="group-label">主题</p>

          <div class="themes">
            <button
              v-for="item in THEME_OPTIONS"
              :key="item.value"
              class="theme"
              :class="{ 'theme--active': theme === item.value }"
              type="button"
              @click="setTheme(item.value)">
              <!-- 缩略图的颜色是缩略图自己的内容，不跟当前界面主题走 -->
              <span class="theme__preview" :class="`theme__preview--${item.value}`">
                <span class="theme__side" />
                <template v-if="item.value === 'system'">
                  <span class="theme__side theme__side--light" />
                </template>
                <span class="theme__bars">
                  <span class="theme__bar" />
                  <span
                    class="theme__bar theme__bar--soft"
                    :class="{ 'theme__bar--light': item.value === 'system' }" />
                  <span class="theme__accent" />
                </span>
              </span>
              <span class="theme__label-row">
                <span class="theme__label">{{ item.label }}</span>
                <span class="theme__flex" />
                <AppIcon
                  v-if="theme === item.value"
                  name="circle-check"
                  :size="14"
                  class="theme__check" />
              </span>
            </button>
          </div>

          <div class="row row--split">
            <div class="row__text">
              <h3 class="row__title">强调色</h3>
              <p class="row__desc">用于按钮、选中态与关键数据</p>
            </div>
            <div class="swatches">
              <button
                v-for="item in ACCENTS"
                :key="item.value"
                class="swatch"
                :class="{ 'swatch--active': accent === item.value }"
                :style="{ background: item.color }"
                type="button"
                @click="accent = item.value">
                <AppIcon
                  v-if="accent === item.value"
                  name="check"
                  :size="14"
                  class="swatch__check" />
              </button>
            </div>
          </div>

          <div class="row">
            <div class="row__text">
              <h3 class="row__title">界面密度</h3>
              <p class="row__desc">紧凑 = 更多数据，宽松 = 更大间距</p>
            </div>
            <span class="row__flex" />
            <Segmented v-model="density" :options="DENSITY_OPTIONS" />
          </div>

          <div class="row row--last">
            <div class="row__text">
              <h3 class="row__title">窗口效果</h3>
              <p class="row__desc">
                {{
                  windowEffectSupported
                    ? '启用亚克力模糊（Win11 22H2+）'
                    : '当前系统不支持亚克力材质'
                }}
              </p>
            </div>
            <span class="row__flex" />
            <button
              class="switch"
              :class="{ 'switch--on': windowEffect }"
              type="button"
              role="switch"
              :aria-checked="windowEffect"
              @click="windowEffect = !windowEffect">
              <span class="switch__knob" />
            </button>
          </div>
        </section>

        <!-- 游戏设置快照（设计稿 todo.md 第六节：Appearance 之后、General 之前） -->
        <GameSettingsSnapshotCard />

        <!-- General -->
        <section class="card card--gap-4">
          <header class="card__head">
            <div class="card__titles">
              <h2 class="card__title">常规</h2>
              <p class="card__sub">启动行为与语言</p>
            </div>
          </header>

          <span class="card__gap" />

          <div class="row">
            <div class="row__text">
              <h3 class="row__title">开机自动启动</h3>
              <p class="row__desc">
                {{
                  launchAtLoginSupported
                    ? '登录系统后自动在后台运行'
                    : '打包安装后才生效（开发模式下不能登记登录项）'
                }}
              </p>
            </div>
            <span class="row__flex" />
            <button
              class="switch"
              :class="{ 'switch--on': launchAtLogin }"
              type="button"
              role="switch"
              :aria-checked="launchAtLogin"
              @click="launchAtLogin = !launchAtLogin">
              <span class="switch__knob" />
            </button>
          </div>

          <div class="row">
            <div class="row__text">
              <h3 class="row__title">最小化到系统托盘</h3>
              <p class="row__desc">
                关闭窗口时保留在托盘区，随时唤出（{{ trayActive ? '托盘已就绪' : '托盘未启用' }}）
              </p>
            </div>
            <span class="row__flex" />
            <button
              class="switch"
              :class="{ 'switch--on': minimizeToTray }"
              type="button"
              role="switch"
              :aria-checked="minimizeToTray"
              @click="minimizeToTray = !minimizeToTray">
              <span class="switch__knob" />
            </button>
          </div>

          <div class="row">
            <div class="row__text">
              <h3 class="row__title">关闭窗口时退出程序</h3>
              <p class="row__desc">关闭即结束进程，不再驻留后台</p>
            </div>
            <span class="row__flex" />
            <button
              class="switch"
              :class="{ 'switch--on': quitOnClose }"
              type="button"
              role="switch"
              :aria-checked="quitOnClose"
              @click="quitOnClose = !quitOnClose">
              <span class="switch__knob" />
            </button>
          </div>

          <div class="row">
            <div class="row__text">
              <h3 class="row__title">界面语言</h3>
              <p class="row__desc">当前只支持简体中文（多语言需要整套 i18n，尚未接入）</p>
            </div>
            <span class="row__flex" />
            <label class="select">
              <span class="select__value">{{ currentLanguage }}</span>
              <select v-model="language" class="select__native">
                <option v-for="item in LANGUAGE_OPTIONS" :key="item.value" :value="item.value">
                  {{ item.label }}
                </option>
              </select>
              <AppIcon name="chevron-down" :size="14" class="select__caret" />
            </label>
          </div>
        </section>

        <!-- 悬浮小窗（设计稿 cffUE / Nnhun）：真的落到 localStorage，立刻生效 -->
        <section class="card card--gap-4">
          <header class="card__head">
            <div class="card__titles">
              <h2 class="card__title">悬浮小窗</h2>
              <p class="card__sub">盖在游戏客户端上的符文与出装面板</p>
            </div>
            <span class="row__flex" />
            <button class="icon-btn" type="button" title="立刻打开一次" @click="openOverlayNow">
              <AppIcon name="external-link" :size="14" />
            </button>
          </header>

          <span class="card__gap" />

          <div class="row">
            <div class="row__text">
              <h3 class="row__title">选人时自动打开</h3>
              <p class="row__desc">进入选人阶段（ChampSelect）时自动弹出，省得手动点</p>
            </div>
            <span class="row__flex" />
            <button
              class="switch"
              :class="{ 'switch--on': settings.overlayAutoOpen }"
              type="button"
              role="switch"
              :aria-checked="settings.overlayAutoOpen"
              @click="settings.overlayAutoOpen = !settings.overlayAutoOpen">
              <span class="switch__knob" />
            </button>
          </div>

          <div class="row">
            <div class="row__text">
              <h3 class="row__title">离开选人时自动关闭</h3>
              <p class="row__desc">只关「自动打开的」那一次，手动开的不动</p>
            </div>
            <span class="row__flex" />
            <button
              class="switch"
              :class="{ 'switch--on': settings.overlayAutoClose }"
              type="button"
              role="switch"
              :aria-checked="settings.overlayAutoClose"
              @click="settings.overlayAutoClose = !settings.overlayAutoClose">
              <span class="switch__knob" />
            </button>
          </div>

          <div class="row row--last">
            <div class="row__text">
              <h3 class="row__title">默认置顶</h3>
              <p class="row__desc">自动打开时是否压在客户端最上层</p>
            </div>
            <span class="row__flex" />
            <button
              class="switch"
              :class="{ 'switch--on': settings.overlayPinned }"
              type="button"
              role="switch"
              :aria-checked="settings.overlayPinned"
              @click="settings.overlayPinned = !settings.overlayPinned">
              <span class="switch__knob" />
            </button>
          </div>
        </section>
      </div>

      <!-- RightRail -->
      <aside class="page__rail">
        <!-- Account -->
        <section class="card card--gap-12">
          <header class="card__head">
            <div class="card__titles">
              <h2 class="card__title">账号与大区</h2>
              <p class="card__sub">当前登录的召唤师</p>
            </div>
          </header>

          <div class="account">
            <Avatar
              :size="40"
              :radius="11"
              :initial="summoner.initial || '?'"
              :src="summonerAvatarUrl"
              color="var(--blade-gradient)" />
            <div class="account__info">
              <span class="account__name">{{ accountName }}</span>
              <span class="account__sub">{{ accountSub }}</span>
            </div>
            <button class="icon-btn" type="button" title="刷新账号" @click="refreshAccount">
              <AppIcon name="refresh-cw" :size="15" />
            </button>
          </div>

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">默认大区</h3>
              <p class="row__desc">启动时自动选择的服务器</p>
            </div>
            <label class="select">
              <span class="select__value">
                {{ configStore.platformName.value || '未获取到大区' }}
              </span>
              <select v-model="platformValue" class="select__native">
                <option value="" disabled>选择大区</option>
                <optgroup v-for="group in platformGroups" :key="group.tag" :label="group.tag">
                  <option
                    v-for="item in group.list"
                    :key="`${group.tag}-${item.platformName}`"
                    :value="`${item.platformId}|${item.platformName}`">
                    {{ item.platformName }}
                  </option>
                </optgroup>
              </select>
              <AppIcon name="chevron-down" :size="14" class="select__caret" />
            </label>
          </div>

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">战绩数据来源</h3>
              <p class="row__desc">本地 LCU 更快，OP.GG 数据更全</p>
            </div>
            <label class="select">
              <span class="select__value">{{ currentDataSourceLabel }}</span>
              <select v-model="dataSource" class="select__native">
                <option v-for="item in DATA_SOURCE_OPTIONS" :key="item.value" :value="item.value">
                  {{ item.label }}
                </option>
              </select>
              <AppIcon name="chevron-down" :size="14" class="select__caret" />
            </label>
          </div>
        </section>

        <!-- 权限与连接：设计稿里没有这张卡，用于承载 isElevated / gameInfo 的真实状态 -->
        <section class="card card--gap-4">
          <header class="card__head">
            <div class="card__titles">
              <h2 class="card__title">权限与连接</h2>
              <p class="card__sub">客户端连接与系统权限</p>
            </div>
          </header>

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">LCU 连接状态</h3>
              <p class="row__desc">
                {{
                  connected ? `已连接客户端 · 端口 ${configStore.appPort.value}` : '未连接客户端'
                }}
              </p>
            </div>
            <span class="dot" :class="{ 'dot--off': !connected }" />
          </div>

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">管理员权限</h3>
              <p class="row__desc">
                {{ elevated ? '当前以管理员身份运行' : '客户端权限更高时需要管理员权限' }}
              </p>
            </div>
            <span v-if="elevated" class="state">
              <AppIcon name="circle-check" :size="14" class="state__icon" />
              <span class="state__text">已开启</span>
            </span>
            <button v-else class="ghost-btn" type="button" @click="relaunchAsAdmin">
              以管理员身份重启
            </button>
          </div>
        </section>

        <!-- DataCache -->
        <section class="card card--gap-4">
          <header class="card__head">
            <div class="card__titles">
              <h2 class="card__title">数据与缓存</h2>
              <p class="card__sub">本地存储与更新策略</p>
            </div>
          </header>

          <span class="card__gap" />

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">缓存占用</h3>
              <p class="row__desc">战绩与图标缓存 {{ cacheSizeText }}</p>
            </div>
            <span
              v-if="cacheNote"
              class="cache-note"
              :class="cacheNote.ok ? 'cache-note--ok' : 'cache-note--fail'">
              {{ cacheNote.text }}
            </span>
            <button class="ghost-btn" type="button" :disabled="cacheClearing" @click="clearCache">
              <AppIcon name="trash-2" :size="13" />
              <span>清除</span>
            </button>
          </div>

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">自动检查更新</h3>
              <p class="row__desc">发现新版本时在托盘提示</p>
            </div>
            <button
              class="switch"
              :class="{ 'switch--on': autoCheckUpdate }"
              type="button"
              role="switch"
              :aria-checked="autoCheckUpdate"
              @click="autoCheckUpdate = !autoCheckUpdate">
              <span class="switch__knob" />
            </button>
          </div>

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">数据刷新间隔</h3>
              <p class="row__desc">战绩与榜单的自动拉取频率</p>
            </div>
            <label class="select">
              <span class="select__value">{{ currentRefreshLabel }}</span>
              <select v-model.number="refreshInterval" class="select__native">
                <option
                  v-for="item in REFRESH_INTERVAL_OPTIONS"
                  :key="item.value"
                  :value="item.value">
                  {{ item.label }}
                </option>
              </select>
              <AppIcon name="chevron-down" :size="14" class="select__caret" />
            </label>
          </div>
        </section>

        <!-- About -->
        <section class="card card--gap-12">
          <header class="card__head">
            <div class="card__titles">
              <h2 class="card__title">关于</h2>
              <p class="card__sub">峡谷战报 · Rift Report</p>
            </div>
          </header>

          <div class="row row--rail">
            <div class="row__text">
              <h3 class="row__title">当前版本</h3>
              <p class="row__desc">{{ versionText }}</p>
            </div>
            <Chip tone="win" :text="UPDATE_STATUS_MOCK" />
          </div>
        </section>
      </aside>
    </template>
  </div>
</template>

<style scoped>
/* 对应设计稿 Content：左右两列，gap 20 */
.page {
  flex: 1;
  display: flex;
  gap: 20px;
  min-width: 0;
}
/* 未连接态（设计稿 D6h8C）：整页只剩一张状态卡，撑满内容区宽度 */
.page--status {
  flex-direction: column;
  gap: 16px;
}
.page__left {
  /* 设计稿（当前版）：左栏改滚动容器（LeftScroll clip + 覆盖式 ScrollBar），
     卡片总高 1161 > 视口 893，必须滚 */
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
  padding-right: 4px;
}
.page__left::-webkit-scrollbar {
  width: 3px;
}
.page__left::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}
.page__left::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}
.page__rail {
  flex: none;
  width: 300px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- 卡片（设计稿 #0B0E149E / #212A38 / 圆角 18） ---------- */
.card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
/* 设计稿里各卡的 gap 不同：外观 16 / 常规 4 / 账号 12 / 缓存 4 / 关于 12 */
.card--gap-16 {
  gap: 16px;
}
.card--gap-4 {
  gap: 4px;
}
.card--gap-12 {
  gap: 12px;
}
.card__gap {
  flex: none;
  height: 8px;
}
.card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 18px;
}
.card__titles {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.card__title {
  font-family: var(--font-cn);
  /* 设计稿：面板标题 = $fs-lg(18)，副标题 = $fs-sm(14) */
  font-size: var(--fs-lg);
  font-weight: 700;
  color: var(--text-primary);
}
.card__sub {
  margin-top: 2px;
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.card__flex {
  flex: 1;
}
.group-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 500;
  color: var(--text-secondary);
}

/* ---------- 通用行（设计稿 padding [11 0] + 下边框） ---------- */
.row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 11px 0;
  border-bottom: 1px solid var(--border);
}
/* 每张卡的最后一行不带分隔线（设计稿里各卡的末行都没有 stroke） */
.card > .row:last-child {
  border-bottom: none;
}
.row--split {
  padding: 4px 0;
}
.row--rail {
  padding: 9px 0;
}
.row__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.row__flex {
  flex: 1;
}
.row__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 500;
  color: var(--text-primary);
}
.row__desc {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ---------- 主题卡 ---------- */
.tag {
  flex: none;
  padding: 3px 9px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.tag--blade {
  background: var(--blade-soft);
  color: var(--blade-strong);
}
.themes {
  display: flex;
  gap: 12px;
}
.theme {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  text-align: left;
  transition: border-color 0.15s ease;
}
.theme--active {
  border-color: var(--blade);
}
.theme__preview {
  display: flex;
  gap: 12px;
  height: 54px;
  padding: 8px 12px;
  border-radius: var(--r-sm);
  overflow: hidden;
}
/* 预览用色是缩略图本身的内容，不是界面主题（深色缩略图 = 深色背景 / 浅色缩略图 = 白底） */
.theme__preview--dark {
  background: #0a0d13;
}
.theme__preview--light {
  background: #ffffff;
}
/* 赤刃：深色底 + 左上一点红光（对应壁纸上的 BladeGlow） */
.theme__preview--blade {
  background: linear-gradient(125deg, #3a1519 0%, #14090c 42%, #0a0d13 100%);
}
/* 红刃壁纸：同一张壁纸，红光比赤刃更深 */
.theme__preview--ember {
  background: linear-gradient(125deg, #331014 0%, #160b0d 44%, #0a0d13 100%);
}
/* 暗金：黑金，左上透一点暖光 */
.theme__preview--gold {
  background: linear-gradient(125deg, #2b2312 0%, #14110a 46%, #0a0d13 100%);
}
/* 跟随系统：左半深色 + 右半浅色 */
.theme__preview--system {
  background: linear-gradient(270deg, #0a0d13 0%, #ffffff 100%);
}
.theme__side {
  flex: none;
  width: 26px;
  height: 38px;
  border-radius: 5px;
  background: #1a2230;
  opacity: 0.9;
}
.theme__side--light {
  background: #e7ebf3;
  margin-left: auto;
}
.theme__bars {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 4px;
}
.theme__preview--system .theme__bars {
  margin-left: auto;
}
.theme__bar {
  width: 56px;
  height: 7px;
  border-radius: 3px;
  background: #2a3448;
}
.theme__bar--soft {
  width: 38px;
  opacity: 0.55;
}
.theme__bar--light {
  background: #ffffff;
}
.theme__accent {
  width: 22px;
  height: 8px;
  border-radius: 4px;
  /* 缩略图里的强调色方块：跟着「被预览的那套主题」的强调色走 */
  background: #4c8dff;
}
.theme__preview--light .theme__accent {
  background: #2e6fe0;
}
.theme__preview--blade .theme__accent {
  background: #ff3b2f;
}
.theme__preview--ember .theme__accent {
  background: #d9432f;
}
.theme__preview--gold .theme__accent {
  background: #d4a537;
}
.theme__preview--system .theme__accent {
  background: linear-gradient(90deg, #4c8dff 0%, #2e6fe0 100%);
}
.theme__label-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.theme__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.theme--active .theme__label {
  font-weight: 600;
  color: var(--text-primary);
}
.theme__flex {
  flex: 1;
}
.theme__check {
  color: var(--blade);
}

/* ---------- 强调色色板 ---------- */
.swatches {
  display: flex;
  gap: 8px;
}
.swatch {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid transparent;
}
.swatch--active {
  border-color: var(--text-primary);
}
.swatch__check {
  color: #fff;
}

/* ---------- 开关（设计稿 42x24 / 圆角 12 / knob 18） ---------- */
.switch {
  flex: none;
  width: 42px;
  height: 24px;
  display: flex;
  align-items: center;
  padding: 3px;
  border-radius: 12px;
  background: var(--bg-hover);
  transition: background 0.15s ease;
}
.switch--on {
  background: var(--blade);
  justify-content: flex-end;
}
.switch__knob {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--text-muted);
  transition: background 0.15s ease;
}
.switch--on .switch__knob {
  background: #fff;
}

/* ---------- 下拉选择 ---------- */
.select {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  padding: 0 12px;
  border-radius: 9px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
}
.select__value {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  white-space: nowrap;
}
.select__native {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
.select__caret {
  color: var(--text-muted);
}

/* ---------- 账号卡 ---------- */
.account {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 12px;
  background: var(--bg-elevated);
}
.account__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.account__name {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.account__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.icon-btn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  transition: color 0.15s ease;
}
.icon-btn:hover {
  color: var(--text-primary);
}

/* ---------- 权限与连接 ---------- */
.dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--win);
}
.dot--off {
  background: var(--text-muted);
}
.state {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 7px;
  background: var(--win-soft);
}
.state__icon {
  color: var(--win);
}
.state__text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--win);
}

/* ---------- 幽灵按钮 ---------- */
.ghost-btn {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: var(--r-sm);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  transition:
    background 0.15s ease,
    color 0.15s ease;
}
.ghost-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.ghost-btn:disabled {
  color: var(--text-muted);
  cursor: default;
}
.ghost-btn:disabled:hover {
  background: var(--bg-elevated);
  color: var(--text-muted);
}

/* 清缓存的成功 / 失败反馈（真实动作结果） */
.cache-note {
  flex: none;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.cache-note--ok {
  color: var(--win);
}
.cache-note--fail {
  color: var(--loss);
}
</style>
