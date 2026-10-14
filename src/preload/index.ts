import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { AxiosRequestConfig } from 'axios'
import type { LcuDiscoveryResult } from '../main/utils/lcu'
import type { ChampionStatsResult, StatsLane, StatsSort } from '../main/stats/tencent101'
// Custom APIs for renderer
const api = {
  gameInfo: (): Promise<LcuDiscoveryResult> => ipcRenderer.invoke('getGameInfo'),
  isElevated: (): Promise<boolean> => ipcRenderer.invoke('isElevated'),
  relaunchAsAdmin: (): Promise<boolean> => ipcRenderer.invoke('relaunchAsAdmin'),
  windowControl: (action: 'minimize' | 'toggle-maximize' | 'close'): void =>
    ipcRenderer.send('window:control', action),
  request: (config: AxiosRequestConfig) => ipcRenderer.invoke('request', config),
  requestRaw: (
    config: AxiosRequestConfig
  ): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('requestRaw', config),
  appVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  cacheStats: (): Promise<{ bytes: number; path: string }> => ipcRenderer.invoke('app:cacheStats'),
  clearCache: (): Promise<boolean> => ipcRenderer.invoke('app:clearCache'),
  /** 弹目录选择框，返回用户选的英雄联盟安装目录（取消则 null） */
  pickLeaguePath: (): Promise<string | null> => ipcRenderer.invoke('lcu:pickPath'),
  /** 国服官方英雄统计（101.qq.com）；force=true 忽略缓存重新抓 */
  championStats: (options?: {
    lane?: StatsLane
    sort?: StatsSort
    force?: boolean
  }): Promise<ChampionStatsResult> => ipcRenderer.invoke('championStats', options)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
