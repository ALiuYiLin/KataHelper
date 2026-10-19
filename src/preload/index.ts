import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { AxiosRequestConfig } from 'axios'
import { createBridge } from '@10coding/kata-core/preload'
import { preload as appInfoPreload } from '@10coding/kata-app-info/preload'
import type { LcuDiscoveryResult } from '../main/utils/lcu'
import type {
  ChampionStatsResult,
  ChampionStrategyBundle,
  StatsLane,
  StatsSort
} from '../main/stats/tencent101'
import type { SgpRequestOptions, SgpResponse } from '../main/utils/sgp'
import type { AppSettings, Density } from '../main/utils/appSettings'
import type { AutomationLogEntry, AutomationSettings, RuleId } from '../main/utils/automation'

/** 自动化页一次拉回来的全部状态 */
export interface AutomationState {
  settings: AutomationSettings
  logs: AutomationLogEntry[]
  running: boolean
  implemented: RuleId[]
  titles: Record<RuleId, string>
}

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
  /* ---- 自动化规则（引擎在主进程） ---- */
  automationGet: (): Promise<AutomationState> => ipcRenderer.invoke('automation:get'),
  automationSet: (patch: Partial<AutomationSettings>): Promise<{ settings: AutomationSettings }> =>
    ipcRenderer.invoke('automation:set', patch),
  automationToggleRule: (
    rule: RuleId,
    enabled: boolean
  ): Promise<{ settings: AutomationSettings }> =>
    ipcRenderer.invoke('automation:toggleRule', rule, enabled),
  automationLogs: (): Promise<AutomationLogEntry[]> => ipcRenderer.invoke('automation:logs'),
  /** DEV：预览开关（来自主进程环境变量 KATA_DEV_PREVIEW） */
  devFlags: (): Promise<{ preview: boolean }> => ipcRenderer.invoke('dev:flags'),

  /* 游戏设置快照（设计稿 todo.md 第六节） */
  gameSettings: {
    status: () => ipcRenderer.invoke('gameSettings:status'),
    list: () => ipcRenderer.invoke('gameSettings:list'),
    create: (input: { label: string; scope?: Record<string, boolean> }) =>
      ipcRenderer.invoke('gameSettings:create', input),
    summary: (id: string) => ipcRenderer.invoke('gameSettings:summary', id),
    export: (id: string, mode: 'file' | 'code' | 'json') =>
      ipcRenderer.invoke('gameSettings:export', id, mode),
    inspect: (source: { filePath?: string; text?: string }) =>
      ipcRenderer.invoke('gameSettings:inspect', source),
    importSnapshot: (input: { token: string; label?: string }) =>
      ipcRenderer.invoke('gameSettings:import', input),
    pickFile: () => ipcRenderer.invoke('gameSettings:pickFile'),
    copy: (text: string) => ipcRenderer.invoke('gameSettings:copy', text),
    read: (id: string) => ipcRenderer.invoke('gameSettings:read', id),
    remove: (id: string) => ipcRenderer.invoke('gameSettings:remove', id),
    preview: (id: string) => ipcRenderer.invoke('gameSettings:preview', id),
    apply: (id: string, options?: { saveRestorePoint?: boolean }) =>
      ipcRenderer.invoke('gameSettings:apply', id, options)
  },
  automationClearLogs: (): Promise<{ logs: AutomationLogEntry[] }> =>
    ipcRenderer.invoke('automation:clearLogs'),
  automationExport: (): Promise<{ path: string; value: AutomationSettings }> =>
    ipcRenderer.invoke('automation:export'),
  automationImport: (): Promise<{
    ok: boolean
    settings: AutomationSettings
    error?: string
  }> => ipcRenderer.invoke('automation:import'),
  request: (config: AxiosRequestConfig) => ipcRenderer.invoke('request', config),
  requestRaw: (
    config: AxiosRequestConfig
  ): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('requestRaw', config),
  /** SGP（客户端→后端的私有 HTTP）；token 与主机选择都在主进程里 */
  sgpRequest: (options: SgpRequestOptions): Promise<SgpResponse> =>
    ipcRenderer.invoke('sgp:request', options),
  /** 当前召唤师（主进程用移植的端点类取，字段见 SummonerInfo） */
  lcuSummoner: (): Promise<{ summoner: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:summoner'),
  /** 战绩读接口（主进程用移植的 match-history 端点类取） */
  lcuMatchesCurrent: (): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:matches-current'),
  lcuMatches: (
    puuid: string,
    begIndex: number,
    endIndex: number
  ): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:matches', puuid, begIndex, endIndex),
  lcuGameDetail: (gameId: number): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:game-detail', gameId),
  lcuGameTimeline: (gameId: number): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:game-timeline', gameId),
  /** 选人读接口（主进程用移植的 champ-select 端点类取） */
  lcuChampSelect: (
    kind: 'session' | 'grid' | 'pickable' | 'bannable' | 'timer'
  ): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:champ-select', kind),
  /** 对局阶段（主进程用移植的 gameflow 端点类取） */
  lcuGameflow: (): Promise<{ phase: string; error?: string }> =>
    ipcRenderer.invoke('lcu:gameflow'),
  /** 通用 LCU GET（同一 axios 客户端；未建专门通道的端点用） */
  lcuGet: (path: string, params?: Record<string, unknown>): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:get', path, params),
  /** 通用 LCU 写操作（同一 axios 客户端） */
  lcuWrite: (
    method: 'PATCH' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown
  ): Promise<{ status: number; data: unknown; error?: string }> =>
    ipcRenderer.invoke('lcu:write', method, path, body),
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
  /** 弹目录选择框，返回用户选的英雄联盟安装目录（取消则 null） */
  pickLeaguePath: (): Promise<string | null> => ipcRenderer.invoke('lcu:pickPath'),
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
const kataBridge = createBridge().use(appInfoPreload)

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
