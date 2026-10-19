import { ElectronAPI } from '@electron-toolkit/preload'
import { AxiosRequestConfig } from 'axios'
import type { LcuDiscoveryResult } from '../main/utils/lcu'
import type {
  ChampionStatsResult,
  ChampionStrategyBundle,
  StatsLane,
  StatsSort
} from '../main/stats/tencent101'
import type { SgpRequestOptions, SgpResponse } from '../main/utils/sgp'
import type { AppSettings, AppSettingsState, AutomationState, OverlayState } from './index'
import type { AutomationLogEntry, AutomationSettings, RuleId } from '../main/utils/automation'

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
      /* ---- 自动化规则（引擎在主进程） ---- */
      automationGet: () => Promise<AutomationState>
      automationSet: (
        patch: Partial<AutomationSettings>
      ) => Promise<{ settings: AutomationSettings }>
      automationToggleRule: (
        rule: RuleId,
        enabled: boolean
      ) => Promise<{ settings: AutomationSettings }>
      automationLogs: () => Promise<AutomationLogEntry[]>
      /** DEV：预览开关（来自主进程环境变量 KATA_DEV_PREVIEW） */
      devFlags: () => Promise<{ preview: boolean }>

      /* 游戏设置快照 */
      gameSettings: {
        status: () => Promise<{
          ready: boolean
          phase: string
          configDir: string | null
          account?: { gameName?: string; tagLine?: string }
          error?: string
        }>
        list: () => Promise<GameSettingsSnapshotMeta[]>
        create: (input: {
          label: string
          scope?: Record<string, boolean>
        }) => Promise<GameSettingsSnapshotMeta>
        summary: (id: string) => Promise<{ video: string; keybinds: string; hudAudio: string }>
        export: (
          id: string,
          mode: 'file' | 'code' | 'json'
        ) => Promise<{ mode: string; path?: string; text?: string }>
        inspect: (source: { filePath?: string; text?: string }) => Promise<{
          ok: boolean
          incompatible?: boolean
          fileVersion?: string
          currentVersion?: string
          error?: string
          token?: string
          meta?: {
            label: string
            account?: string
            settings: number
            keybinds: number
            bytes: number
            clientVersion?: string
          }
        }>
        importSnapshot: (input: {
          token: string
          label?: string
        }) => Promise<GameSettingsSnapshotMeta>
        pickFile: () => Promise<string | null>
        copy: (text: string) => Promise<boolean>
        read: (id: string) => Promise<{ meta: GameSettingsSnapshotMeta; payload: unknown }>
        remove: (id: string) => Promise<void>
        preview: (id: string) => Promise<{
          count: number
          samples: Array<{ section: string; key: string; from: string | null; to: string }>
        }>
        apply: (
          id: string,
          options?: { saveRestorePoint?: boolean }
        ) => Promise<{
          ok: boolean
          changed: number
          rejected: Array<{
            section: string
            key: string
            wanted: string | null
            got: string | null
          }>
          verified: { gameSettings: boolean; inputSettings: boolean }
          needsClientRestart: boolean
          durationMs: number
          message?: string
        }>
      }
      automationClearLogs: () => Promise<{ logs: AutomationLogEntry[] }>
      automationExport: () => Promise<{ path: string; value: AutomationSettings }>
      automationImport: () => Promise<{ ok: boolean; settings: AutomationSettings; error?: string }>
      request: (config: AxiosRequestConfig) => Promise<any>
      requestRaw: (
        config: AxiosRequestConfig
      ) => Promise<{ status: number; data: any; error?: string }>
      /** SGP（客户端→后端的私有 HTTP）；token 与主机选择都在主进程里 */
      sgpRequest: (options: SgpRequestOptions) => Promise<SgpResponse>
  lcuSummoner: () => Promise<{ summoner: unknown; error?: string }>
  lcuGameflow: () => Promise<{ phase: string; error?: string }>
  lcuMatchesCurrent: () => Promise<{ status: number; data: unknown; error?: string }>
  lcuMatches: (puuid: string, begIndex: number, endIndex: number) => Promise<{ status: number; data: unknown; error?: string }>
  lcuGameDetail: (gameId: number) => Promise<{ status: number; data: unknown; error?: string }>
  lcuGameTimeline: (gameId: number) => Promise<{ status: number; data: unknown; error?: string }>
  lcuChampSelect: (kind: 'session' | 'grid' | 'pickable' | 'bannable' | 'timer') => Promise<{ status: number; data: unknown; error?: string }>
  lcuGet: (path: string, params?: Record<string, unknown>) => Promise<{ status: number; data: unknown; error?: string }>
  lcuWrite: (method: 'PATCH' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<{ status: number; data: unknown; error?: string }>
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
      /** 弹目录选择框选英雄联盟安装目录；取消返回 null */
      pickLeaguePath: () => Promise<string | null>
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
