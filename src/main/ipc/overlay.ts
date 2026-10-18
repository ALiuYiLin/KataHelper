/**
 * 悬浮小窗的 IPC 注册（5 个 handler）。
 *
 * 窗口实例由 `main/index.ts` 持有（只有一个），这里通过 getter 访问，
 * 保证「关闭 / 隐藏 / 置顶」操作的都是同一个 BrowserWindow。
 */
import { ipcMain, type BrowserWindow } from 'electron'

export interface OverlayIpcOptions {
  /** 当前悬浮窗实例（可能已销毁） */
  getWindow: () => BrowserWindow | null
  /** 创建（或复用）悬浮窗 */
  createWindow: () => BrowserWindow
}

export function registerOverlayIpc(options: OverlayIpcOptions): void {
  ipcMain.handle('overlay:toggle', () => {
    const existing = options.getWindow()
    const alive = existing && !existing.isDestroyed() ? existing : null
    if (alive && alive.isVisible()) {
      alive.hide()
      return { open: false, pinned: alive.isAlwaysOnTop() }
    }
    const window = options.createWindow()
    window.show()
    return { open: true, pinned: window.isAlwaysOnTop() }
  })

  ipcMain.handle('overlay:close', () => {
    options.getWindow()?.close()
    return { open: false, pinned: false }
  })

  ipcMain.handle('overlay:minimize', () => {
    const window = options.getWindow()
    window?.minimize()
    return { open: true, pinned: window?.isAlwaysOnTop() ?? false }
  })

  /** 置顶开关：设计稿 TitleBar 上的 PinBtn */
  ipcMain.handle('overlay:setPin', (_event, pinned: boolean) => {
    const window = options.getWindow()
    if (!window || window.isDestroyed()) return { open: false, pinned: false }
    window.setAlwaysOnTop(Boolean(pinned), 'screen-saver')
    return { open: window.isVisible(), pinned: window.isAlwaysOnTop() }
  })

  ipcMain.handle('overlay:state', () => {
    const window = options.getWindow()
    const open = Boolean(window && !window.isDestroyed() && window.isVisible())
    return { open, pinned: window?.isAlwaysOnTop() ?? false }
  })
}
