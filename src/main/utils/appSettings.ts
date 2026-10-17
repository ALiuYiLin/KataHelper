import { app } from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

/**
 * **应用级设置**（启动行为 / 系统集成），由主进程持有并持久化。
 *
 * 为什么放主进程而不是渲染层 localStorage：
 * - 「开机自启」「托盘」「窗口材质」必须在**渲染层加载之前**就生效（甚至不需要渲染层）
 * - 「关闭窗口时退出/隐藏」是主进程的窗口事件，渲染层说了不算
 *
 * 和渲染层 `store/settings.ts` 的分工：
 * - 这里：**系统/启动**类（登录项、托盘、关闭行为、窗口材质、界面密度）
 * - 那边：**界面行为**类（悬浮小窗自动开关等），只影响渲染层自己
 *
 * 存在 `userData/settings.json`，写盘失败不影响本次运行（只在下次启动丢设置）。
 */

export type Density = 'compact' | 'standard' | 'cozy'

export interface AppSettings {
  /** 登录系统后自动启动（打包后才生效，dev 下登记的是 electron.exe） */
  launchAtLogin: boolean
  /** 关闭窗口时隐藏到系统托盘而不是退出 */
  minimizeToTray: boolean
  /** 关闭窗口即退出（优先级高于 minimizeToTray） */
  quitOnClose: boolean
  /** 窗口亚克力材质（Win11 22H2+） */
  windowEffect: boolean
  /** 界面密度 */
  density: Density
}

const DEFAULTS: AppSettings = {
  launchAtLogin: false,
  minimizeToTray: true,
  quitOnClose: false,
  windowEffect: true,
  density: 'standard'
}

const FILE_NAME = 'settings.json'

function filePath(): string {
  return join(app.getPath('userData'), FILE_NAME)
}

let current: AppSettings = { ...DEFAULTS }
let loaded = false

export function loadAppSettings(): AppSettings {
  if (loaded) return current
  loaded = true
  try {
    const raw = readFileSync(filePath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    current = {
      launchAtLogin: parsed.launchAtLogin ?? DEFAULTS.launchAtLogin,
      minimizeToTray: parsed.minimizeToTray ?? DEFAULTS.minimizeToTray,
      quitOnClose: parsed.quitOnClose ?? DEFAULTS.quitOnClose,
      windowEffect: parsed.windowEffect ?? DEFAULTS.windowEffect,
      density:
        parsed.density === 'compact' || parsed.density === 'cozy' || parsed.density === 'standard'
          ? parsed.density
          : DEFAULTS.density
    }
  } catch {
    current = { ...DEFAULTS }
  }
  return current
}

export function getAppSettings(): AppSettings {
  return { ...loadAppSettings() }
}

export function saveAppSettings(patch: Partial<AppSettings>): AppSettings {
  current = { ...loadAppSettings(), ...patch }
  try {
    writeFileSync(filePath(), JSON.stringify(current, null, 2), 'utf8')
  } catch {
    // 写不进去就算了，本次运行仍然按新值走
  }
  return { ...current }
}

/**
 * 开机自启：只有打包后才有意义。
 * dev 下 `process.execPath` 是 electron.exe，登记进去会变成「开机启动一个空壳 Electron」，
 * 所以这里明确返回 unsupported，让界面说清楚，而不是偷偷写一个坏掉的登录项。
 */
export function applyLaunchAtLogin(enabled: boolean, packaged: boolean): boolean {
  if (!packaged) return false
  try {
    app.setLoginItemSettings({ openAtLogin: enabled, path: process.execPath })
    return true
  } catch {
    return false
  }
}

/** 登录项在系统里的真实状态（界面用它对齐，而不是信本地 JSON） */
export function readLaunchAtLogin(packaged: boolean): boolean {
  if (!packaged) return false
  try {
    return Boolean(app.getLoginItemSettings().openAtLogin)
  } catch {
    return false
  }
}
