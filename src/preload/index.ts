import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { AxiosRequestConfig } from 'axios'
import { createBridge } from '@10coding/kata-core/preload'
import { preload as lcuPreload } from '@10coding/kata-lcu/preload'
import { preload as appInfoPreload } from '@10coding/kata-app-info/preload'
import { preload as gameSettingPreload } from '@10coding/kata-game-setting/preload'
import { preload as automationPreload } from '@10coding/kata-automation/preload'
import type { LcuDiscoveryResult } from '@10coding/kata-lcu/main'
import type {
  ChampionStatsResult,
  ChampionStrategyBundle,
  StatsLane,
  StatsSort
} from '../main/stats/tencent101'
import type { SgpRequestOptions, SgpResponse } from '../main/utils/sgp'
import type { AppSettings, Density } from '../main/utils/appSettings'

/** 系统集成设置的主进程真实状态 */
export interface AppSettingsState {
  settings: AppSettings
  trayActive: boolean
  launchAtLoginSupported: boolean
  windowEffectSupported: boolean
}

export type { AppSettings, Density }

/** 悬浮小窗的状态：是否显示、是否置顶 */
export interface OverlayState {
  open: boolean
  pinned: boolean
}
// Custom APIs for renderer
const api = {
  gameInfo: (): Promise<LcuDiscoveryResult> => ipcRenderer.invoke('getGameInfo'),
  isElevated: (): Promise<boolean> => ipcRenderer.invoke('isElevated'),
  relaunchAsAdmin: (): Promise<boolean> => ipcRenderer.invoke('relaunchAsAdmin'),
  windowControl: (action: 'minimize' | 'toggle-maximize' | 'close'): void =>
    ipcRenderer.send('window:control', action),
  /* ---- 悬浮小窗（设计稿 cffUE / Nnhun） ---- */
  overlayToggle: (): Promise<OverlayState> => ipcRenderer.invoke('overlay:toggle'),

  /* ---------- 调试面（主进程只在 dev 注册 handler） ---------- */
  debugInfo: (): Promise<unknown> => ipcRenderer.invoke('debug:info'),
  debugDump: (): Promise<unknown> => ipcRenderer.invoke('debug:dump'),
  debugLogLevel: (level?: 'normal' | 'verbose'): Promise<{ logLevel: string }> =>
    ipcRenderer.invoke('debug:log-level', level),
  debugLcuEvents: (on: boolean): Promise<{ on: boolean; mode?: string }> =>
    ipcRenderer.invoke('debug:lcu-events', on),
  debugWindow: (
    action: 'show' | 'hide' | 'pin' | 'devtools',
    value?: boolean
  ): Promise<{ open?: boolean; pinned?: boolean; ok?: boolean }> =>
    ipcRenderer.invoke('debug:window', action, value),
  debugLcuEventsRecent: (limit?: number): Promise<unknown[]> =>
    ipcRenderer.invoke('debug:lcu-events:recent', limit),
  onDebugLcuEvent: (handler: (event: unknown) => void): (() => void) => {
    const listener = (_e: unknown, payload: unknown): void => handler(payload)
    ipcRenderer.on('debug:lcu-event', listener)
    return () => ipcRenderer.removeListener('debug:lcu-event', listener)
  },
  overlayClose: (): Promise<OverlayState> => ipcRenderer.invoke('overlay:close'),
  overlayMinimize: (): Promise<OverlayState> => ipcRenderer.invoke('overlay:minimize'),
  overlaySetPin: (pinned: boolean): Promise<OverlayState> =>
    ipcRenderer.invoke('overlay:setPin', pinned),
  overlayState: (): Promise<OverlayState> => ipcRenderer.invoke('overlay:state'),
  /* ---- 系统集成设置（设置页的开关） ---- */
  appSettingsGet: (): Promise<AppSettingsState> => ipcRenderer.invoke('app:settings:get'),
  appSettingsSet: (patch: Partial<AppSettings>): Promise<AppSettingsState> =>
    ipcRenderer.invoke('app:settings:set', patch),
  /* ---- 自动化规则已迁到 packages/automation（window.automation.*） ---- */
  /** DEV：预览开关（来自主进程环境变量 KATA_DEV_PREVIEW） */
  devFlags: (): Promise<{ preview: boolean }> => ipcRenderer.invoke('dev:flags'),

  request: (config: AxiosRequestConfig) => ipcRenderer.invoke('request', config),
  requestRaw: (
    config: AxiosRequestConfig
  ): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('requestRaw', config),
  /** SGP（客户端→后端的私有 HTTP）；token 与主机选择都在主进程里 */
  sgpRequest: (options: SgpRequestOptions): Promise<SgpResponse> =>
    ipcRenderer.invoke('sgp:request', options),
  /* LCU 的 10 条通道已迁到 packages/lcu（window.lcu.*） */
  /** 整页对局列表（SGP 源；每局自带 10 人 stats） */
  sgpMatchList: (
    puuid: string,
    startIndex: number,
    count: number,
    context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }
  ): Promise<{ games: unknown[]; gameCount: number; error?: string }> =>
    ipcRenderer.invoke('sgp:match-list', puuid, startIndex, count, context),
  /** 整页分路：一次拿多局的 teamPosition（key: gameId → participantId → 位置） */
  sgpPositionsBatch: (
    puuid: string,
    count: number,
    context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }
  ): Promise<{ byGame: Record<string, Record<string, string>>; error?: string }> =>
    ipcRenderer.invoke('sgp:positions-batch', puuid, count, context),
  /** 某局 10 人的分路（SGP SUMMARY.teamPosition，主进程解析） */
  sgpPositions: (
    gameId: number,
    context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }
  ): Promise<{ positions: { participantId: number; teamPosition: string }[]; error?: string }> =>
    ipcRenderer.invoke('sgp:positions', gameId, context),
  appVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  cacheStats: (): Promise<{ bytes: number; path: string }> => ipcRenderer.invoke('app:cacheStats'),
  clearCache: (): Promise<boolean> => ipcRenderer.invoke('app:clearCache'),
  /** 弹目录选择框，返回用户选的英雄联盟安装目录（取消则 null）→ packages/lcu `pickPath` */
  /** 国服官方英雄统计（101.qq.com）；force=true 忽略缓存重新抓 */
  championStats: (options?: {
    lane?: StatsLane
    sort?: StatsSort
    force?: boolean
  }): Promise<ChampionStatsResult> => ipcRenderer.invoke('championStats', options),
  /** 国服官方推荐出装 / 推荐符文（101.qq.com，按英雄 + 分路） */
  championStrategy: (options: {
    championId: number
    lane?: string
    itier?: number
  }): Promise<ChampionStrategyBundle> => ipcRenderer.invoke('championStrategy', options)
}

/* ---------------- 包化试点：packages/* 的 preload 在这里被合并 ----------------
 *
 * Electron 每个窗口只认一个 preload 文件，所以「每包一个 preload」不是运行时概念，
 * 而是构建期概念：这些 import 被 Rollup 打进同一个 `out/preload/index.js`。
 * 注册顺序 = window 上命名空间的顺序，显式且可 grep。
 */
const kataBridge = createBridge()
  .use(lcuPreload)
  .use(appInfoPreload)
  .use(gameSettingPreload)
  .use(automationPreload)

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
    // 包化表面（window.appInfo … + window.__kata.surface()）
    kataBridge.expose()
  } catch (error) {
    console.error(error)
  }
} else {
  // 无 contextIsolation 时 contextBridge 不可用（本应用始终开启隔离，这里只是兜底）
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
