import { onBeforeUnmount, ref } from 'vue'
import { lcuGet } from '@renderer/utils'
import { useSettingsStore, type Settings } from '@renderer/store/settings'

/**
 * 选人阶段自动开/关悬浮小窗（设计稿 `ScWKM`：小窗盖在游戏客户端上）。
 *
 * 为什么轮询：LCU 只有 HTTP API，没有事件订阅（见 `utils/polling.ts` 的注释），
 * 所以只能盯 `/lol-gameflow/v1/gameflow-phase`。间隔 2 秒足够 —— 选人阶段本身是以秒计的。
 *
 * 切成两层：**纯判定** `decideOverlayAction`（可离线断言，见 scripts/verify-overlay-logic.mjs）
 * + 这里负责轮询和真正调 IPC。
 */

const POLL_MS = 2000
/** 选人阶段在 LCU 里的取值 */
const CHAMP_SELECT_PHASES = new Set(['ChampSelect'])

export type OverlayAction = 'open' | 'close' | 'none'

/**
 * 阶段变化时该干什么：
 * - 进入选人 + 开了「自动打开」→ `open`
 * - 离开选人 + 开了「自动关闭」+ 这次是我们自动开的 → `close`
 * - 其它一律 `none`
 */
export function decideOverlayAction(
  previous: string,
  next: string,
  settings: Settings,
  autoOpened: boolean
): OverlayAction {
  if (previous === next) return 'none'
  const was = CHAMP_SELECT_PHASES.has(previous)
  const now = CHAMP_SELECT_PHASES.has(next)
  if (!was && now) return settings.overlayAutoOpen ? 'open' : 'none'
  if (was && !now) return autoOpened && settings.overlayAutoClose ? 'close' : 'none'
  return 'none'
}

export function useChampSelectOverlay(): void {
  const { settings } = useSettingsStore()
  const phase = ref('')
  /** 这次小窗是不是我们自动打开的（用户手动开的不自动关） */
  let autoOpened = false
  const timer: number = window.setInterval(() => void tick(), POLL_MS)
  let busy = false

  async function tick(): Promise<void> {
    if (busy) return
    busy = true
    try {
      const result = await lcuGet<string>('/lol-gameflow/v1/gameflow-phase')
      const next = typeof result.data === 'string' ? result.data.replace(/"/g, '') : ''
      const action = decideOverlayAction(phase.value, next, settings.value, autoOpened)
      phase.value = next
      if (action === 'none') return

      if (action === 'open') {
        const state = await window.api.overlayState()
        if (state.open) return
        const opened = await window.api.overlayToggle()
        autoOpened = opened.open
        if (opened.open && !settings.value.overlayPinned) {
          await window.api.overlaySetPin(false)
        }
        return
      }

      await window.api.overlayClose()
      autoOpened = false
    } catch {
      // 客户端没连上 / 上下文切换时 LCU 会抛，忽略等下一轮
    } finally {
      busy = false
    }
  }

  void tick()

  onBeforeUnmount(() => {
    window.clearInterval(timer)
  })
}
