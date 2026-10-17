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

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useSettingsStore() {
  return {
    settings: state,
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
