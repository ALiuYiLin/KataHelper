/**
 * 应用设置 / 缓存 / 版本号的 IPC 注册（6 个 handler）。
 *
 * 系统集成开关必须由主进程落实：登录项是 OS 的、托盘是进程级资源、
 * 窗口材质是 BrowserWindow 的方法、关闭行为是窗口事件。
 * 返回值一律是**主进程这边的真实状态**，界面按它显示，不信本地缓存。
 */
import { app, ipcMain, session, type Tray } from 'electron'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { clearEmblemCache } from '../utils/emblems'
import {
  getAppSettings,
  readLaunchAtLogin,
  saveAppSettings,
  type AppSettings
} from '../utils/appSettings'

export interface AppIpcOptions {
  /** 当前托盘实例（可能为 null） */
  getTray: () => Tray | null
  /** 落地系统集成设置（登录项 / 托盘 / 窗口效果），返回真实生效情况 */
  applySystemSettings: (settings: AppSettings) => {
    settings: AppSettings
    trayActive: boolean
    launchAtLoginSupported: boolean
  }
}

export function registerAppIpc(options: AppIpcOptions): void {
  /*
   * DEV 调试开关（只读环境变量，不改任何行为）：`KATA_DEV_PREVIEW=1` 时
   * 战绩列表会出现「用这局数据看对局助手」，对局助手页会用一个真实对局造出选人会话。
   * 原来挂在 `ipc/automation.ts` 里，自动化搬进包之后挪到这里（它不属于自动化）。
   */
  ipcMain.handle('dev:flags', () => ({ preview: process.env.KATA_DEV_PREVIEW === '1' }))

  ipcMain.handle('app:settings:get', () => {
    const settings = getAppSettings()
    const tray = options.getTray()
    return {
      settings: {
        ...settings,
        launchAtLogin: readLaunchAtLogin(app.isPackaged)
      },
      trayActive: Boolean(tray && !tray.isDestroyed()),
      launchAtLoginSupported: app.isPackaged,
      windowEffectSupported: process.platform === 'win32'
    }
  })

  ipcMain.handle('app:settings:set', (_event, patch: Partial<AppSettings>) => {
    const saved = saveAppSettings(patch ?? {})
    const applied = options.applySystemSettings(saved)
    return { ...applied, windowEffectSupported: process.platform === 'win32' }
  })

  // 设置页要用的真实信息：版本号 + 缓存占用 + 清缓存
  ipcMain.handle('app:version', () => app.getVersion())

  ipcMain.handle('app:cacheStats', async () => {
    const root = app.getPath('userData')
    const dirSize = async (dir: string): Promise<number> => {
      let total = 0
      try {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name)
          if (entry.isDirectory()) {
            total += await dirSize(full)
          } else {
            total += (await stat(full)).size
          }
        }
      } catch {
        // 目录不存在就跳过
      }
      return total
    }
    let bytes = 0
    for (const name of [
      'Cache',
      'Code Cache',
      'GPUCache',
      'DawnCache',
      'blob_storage',
      'emblems'
    ]) {
      bytes += await dirSize(join(root, name))
    }
    return { bytes, path: root }
  })

  ipcMain.handle('app:clearCache', async () => {
    try {
      await session.defaultSession.clearCache()
      // 只清缓存类存储，不动 localStorage（以后 App 设置可能存那里）
      await session.defaultSession.clearStorageData({ storages: ['cachestorage', 'shadercache'] })
      // 段位徽章也一起清：下次进战绩页会重新从 CDragon 拉（顺带成了「换赛季手动更新」的入口）
      await clearEmblemCache()
      return true
    } catch {
      return false
    }
  })
}
