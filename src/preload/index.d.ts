import { ElectronAPI } from '@electron-toolkit/preload'
import { AxiosRequestConfig } from 'axios'
import type { LcuDiscoveryResult } from '@10coding/kata-lcu/main'
import type {
  ChampionStatsResult,
  ChampionStrategyBundle,
  StatsLane,
  StatsSort
} from '../main/stats/tencent101'
import type { SgpRequestOptions, SgpResponse } from '../main/utils/sgp'
import type { AppSettings, AppSettingsState, OverlayState } from './index'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      gameInfo: () => Promise<LcuDiscoveryResult>
      isElevated: () => Promise<boolean>
      relaunchAsAdmin: () => Promise<boolean>
      windowControl: (action: 'minimize' | 'toggle-maximize' | 'close') => void
      /* ---- 悬浮小窗（设计稿 cffUE / Nnhun） ---- */
      overlayToggle: () => Promise<OverlayState>
  debugInfo: () => Promise<unknown>
  debugDump: () => Promise<unknown>
  debugLogLevel: (level?: 'normal' | 'verbose') => Promise<{ logLevel: string }>
  debugLcuEvents: (on: boolean) => Promise<{ on: boolean; mode?: string }>
  debugWindow: (action: 'show' | 'hide' | 'pin' | 'devtools', value?: boolean) => Promise<{ open?: boolean; pinned?: boolean; ok?: boolean }>
  debugLcuEventsRecent: (limit?: number) => Promise<unknown[]>
  onDebugLcuEvent: (handler: (event: unknown) => void) => () => void
      overlayClose: () => Promise<OverlayState>
      overlayMinimize: () => Promise<OverlayState>
      overlaySetPin: (pinned: boolean) => Promise<OverlayState>
      overlayState: () => Promise<OverlayState>
      /* ---- 系统集成设置（设置页的开关） ---- */
      appSettingsGet: () => Promise<AppSettingsState>
      appSettingsSet: (patch: Partial<AppSettings>) => Promise<AppSettingsState>
      /* ---- 自动化规则已迁到 packages/automation（window.automation.*） ---- */
      /** DEV：预览开关（来自主进程环境变量 KATA_DEV_PREVIEW） */
      devFlags: () => Promise<{ preview: boolean }>

      request: (config: AxiosRequestConfig) => Promise<any>
      requestRaw: (
        config: AxiosRequestConfig
      ) => Promise<{ status: number; data: any; error?: string }>
      /** SGP（客户端→后端的私有 HTTP）；token 与主机选择都在主进程里 */
      sgpRequest: (options: SgpRequestOptions) => Promise<SgpResponse>
  /* LCU 的 10 条通道已迁到 packages/lcu（window.lcu.*） */
  sgpMatchList: (puuid: string, startIndex: number, count: number, context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }) => Promise<{ games: unknown[]; gameCount: number; error?: string }>
  sgpPositionsBatch: (puuid: string, count: number, context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }) => Promise<{ byGame: Record<string, Record<string, string>>; error?: string }>
  sgpPositions: (
    gameId: number,
    context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }
  ) => Promise<{ positions: { participantId: number; teamPosition: string }[]; error?: string }>
      /** 应用版本号（app.getVersion()） */
      appVersion: () => Promise<string>
      /** 真实缓存占用 */
      cacheStats: () => Promise<{ bytes: number; path: string }>
      /** 清缓存，返回是否成功 */
      clearCache: () => Promise<boolean>
      /** 国服官方英雄统计（101.qq.com）：胜率/登场率/Ban 率/梯队 */
      championStats: (options?: {
        lane?: StatsLane
        sort?: StatsSort
        force?: boolean
      }) => Promise<ChampionStatsResult>
      /** 国服官方推荐出装 / 推荐符文（101.qq.com） */
      championStrategy: (options: {
        championId: number
        lane?: string
        itier?: number
      }) => Promise<ChampionStrategyBundle>
    }
  }
}
