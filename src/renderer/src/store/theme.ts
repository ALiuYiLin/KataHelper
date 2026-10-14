import { computed, ref, watch } from 'vue'

/**
 * 主题：深色 / 浅色 / 赤刃（+ 跟随系统）。
 *
 * 三套令牌都写在 `styles/tokens.css` 里，挂在 `<html data-theme="dark|light|blade">` 上，
 * 所以切换主题只是改这个属性 —— 组件一律不用动。
 *
 * - `dark` / `light`：设计稿 `theme.mode` 的那两套（纯色底、无壁纸）
 * - `blade`：赤刃（深色底 + 壁纸 + 压暗层 + 红光 + 红色强调色 + 玻璃面板）
 * - `system`：跟随操作系统的深浅色（只会解析成 dark / light）
 *
 * 选择存在 localStorage（重启后还在）。设计稿的「主题」控件只有
 * 深色 / 浅色 / 跟随系统 三项，赤刃按需求作为第四项加进来。
 */
export type ThemeName = 'dark' | 'light' | 'blade'
export type ThemeChoice = ThemeName | 'system'

export const STORAGE_KEY = 'kata.theme'

export const THEME_OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' },
  { value: 'blade', label: '赤刃' },
  { value: 'system', label: '跟随系统' }
]

const CHOICES = THEME_OPTIONS.map((item) => item.value)

function loadChoice(): ThemeChoice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw && (CHOICES as string[]).includes(raw)) return raw as ThemeChoice
  } catch {
    // 没有 localStorage 就用默认
  }
  // 默认保持原来的赤刃外观
  return 'blade'
}

const prefersDark = ref(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : true
)

const choice = ref<ThemeChoice>(loadChoice())

/** 真正生效的主题：system 会解析成 dark / light */
const resolved = computed<ThemeName>(() =>
  choice.value === 'system' ? (prefersDark.value ? 'dark' : 'light') : choice.value
)

/** 只有赤刃有壁纸/压暗层/红光，另外两套是纯色底 */
const hasWallpaper = computed(() => resolved.value === 'blade')

function applyTheme(name: ThemeName = resolved.value): void {
  document.documentElement.dataset.theme = name
}

watch(resolved, (name) => applyTheme(name), { immediate: true })

watch(choice, (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // 存不下也无所谓，本次会话仍然生效
  }
})

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    prefersDark.value = event.matches
  })
}

/** 挂载前调用一次，避免首帧用错主题闪一下 */
export function initTheme(): void {
  applyTheme()
}

export function setTheme(value: ThemeChoice): void {
  choice.value = value
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useTheme() {
  return { choice, resolved, hasWallpaper, setTheme, options: THEME_OPTIONS }
}
