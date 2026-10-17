import { ref, watch } from 'vue'

/**
 * 应用内**行为类**设置（不是外观）。
 *
 * 外观（主题）在 [`theme.ts`](./theme.ts)；这里放「选人时自动打开悬浮小窗」这类开关。
 * 用一个 localStorage 键存整个对象，新增字段时给默认值即可，老配置不会炸。
 * 设计稿的「设置 · 偏好与外观」里这些是开关行（帧 `GcLkK`）。
 */

const STORAGE_KEY = 'kata.settings'

export interface Settings {
  /** 进入选人阶段时自动打开悬浮小窗（设计稿 `ScWKM` 那个盖在客户端上的场景） */
  overlayAutoOpen: boolean
  /** 离开选人阶段时自动关掉（关掉的话就只弹不自动收） */
  overlayAutoClose: boolean
  /** 小窗默认置顶 */
  overlayPinned: boolean
}

const DEFAULTS: Settings = {
  overlayAutoOpen: false,
  overlayAutoClose: true,
  overlayPinned: true
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULTS }
    const parsed = JSON.parse(raw) as Partial<Settings>
    return {
      overlayAutoOpen: parsed.overlayAutoOpen ?? DEFAULTS.overlayAutoOpen,
      overlayAutoClose: parsed.overlayAutoClose ?? DEFAULTS.overlayAutoClose,
      overlayPinned: parsed.overlayPinned ?? DEFAULTS.overlayPinned
    }
  } catch {
    return { ...DEFAULTS }
  }
}

const state = ref<Settings>(load())

watch(
  state,
  (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // 存不进去就算了，不影响本次使用
    }
  },
  { deep: true }
)

/* ------------------------------------------------ 系统集成设置（主进程持有） */
/*
 * 开机自启 / 托盘 / 关闭行为 / 窗口材质 / 界面密度 这些**主进程说了算**（理由见
 * `src/main/utils/appSettings.ts` 的文件头），所以这里只做两件事：
 * 1. 启动时从主进程读一次真实状态（不信本地缓存）
 * 2. 改的时候先写主进程，再用主进程返回的状态回填
 */

export type Density = 'compact' | 'standard' | 'cozy'

export interface AppSettings {
  launchAtLogin: boolean
  minimizeToTray: boolean
  quitOnClose: boolean
  windowEffect: boolean
  density: Density
}

export interface AppSettingsState {
  settings: AppSettings
  trayActive: boolean
  launchAtLoginSupported: boolean
  windowEffectSupported: boolean
}

const appDefaults: AppSettings = {
  launchAtLogin: false,
  minimizeToTray: true,
  quitOnClose: false,
  windowEffect: true,
  density: 'standard'
}

const appState = ref<AppSettings>({ ...appDefaults })
const trayActive = ref(false)
const launchAtLoginSupported = ref(false)
const windowEffectSupported = ref(false)
/** 是否已经从主进程同步过（设置页用它决定要不要显示「不支持」） */
const appSynced = ref(false)

function adopt(payload: AppSettingsState): void {
  appState.value = payload.settings
  trayActive.value = payload.trayActive
  launchAtLoginSupported.value = payload.launchAtLoginSupported
  windowEffectSupported.value = payload.windowEffectSupported
  appSynced.value = true
  applyDensity(document.documentElement, payload.settings.density)
}

/** 界面密度：写 <html data-density>，具体间距在 tokens.css 里 */
export function applyDensity(root: HTMLElement, density: Density): void {
  root.dataset.density = density
}

export async function syncAppSettings(): Promise<void> {
  try {
    adopt(await window.api.appSettingsGet())
  } catch {
    // 主进程还没准备好时保持默认值
  }
}

/** 启动时调一次：把密度写进 <html>，免得只在设置页切过之后才生效 */
export async function initAppSettings(): Promise<void> {
  await syncAppSettings()
}

export async function patchAppSettings(patch: Partial<AppSettings>): Promise<void> {
  try {
    adopt(await window.api.appSettingsSet(patch))
  } catch {
    // 写失败就保持原值，界面不会假装成功
  }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useSettingsStore() {
  return {
    settings: state,
    /** 系统集成设置（主进程真实状态） */
    appSettings: appState,
    trayActive,
    launchAtLoginSupported,
    windowEffectSupported,
    appSynced,
    syncAppSettings,
    patchAppSettings,
    setOverlayAutoOpen(value: boolean): void {
      state.value.overlayAutoOpen = value
    },
    setOverlayAutoClose(value: boolean): void {
      state.value.overlayAutoClose = value
    },
    setOverlayPinned(value: boolean): void {
      state.value.overlayPinned = value
    }
  }
}
