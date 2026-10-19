/**
 * 系统 / 窗口 / SGP / 101 数据站的 IPC 注册。
 *
 * LCU 的 10 条通道已经搬进 `packages/lcu`（`window.lcu.*`），这里只剩：
 * - `window:control`：标题栏三个按钮（最小化 / 最大化切换 / 关闭）
 * - `getGameInfo` / `isElevated` / `relaunchAsAdmin`：连接探测与提权（app shell 的事）
 * - `request` / `requestRaw`：**遗留逃逸口**，等 SGP/LCU 收口完再删（见 docs/refactor-plan.md）
 * - `sgp:*`：SGP 私有 HTTP，token 全程留在主进程
 * - `championStats` / `championStrategy`：国服 101 数据站
 */
import { BrowserWindow, ipcMain } from 'electron'
import axios, { type AxiosRequestConfig } from 'axios'
import {
  getChampionStats,
  getChampionStrategy,
  type StatsLane,
  type StatsSort
} from '../stats/tencent101'
import { isElevated, relaunchAsAdmin } from '@10coding/kata-lcu/main'
import { discoverLcuCredentials } from '@10coding/kata-lcu/main'
import { sgpRequest } from '../utils/sgp'
import {
  fetchMatchListByPlayer,
  fetchPositionsByPlayer,
  fetchTeamPositions
} from '../utils/sgp/positions'

export interface SystemIpcOptions {
  /** 给 LCU 请求套上「忽略自签证书」的 agent */
  withLcuAgent: (config: AxiosRequestConfig) => AxiosRequestConfig
}

export function registerSystemIpc(options: SystemIpcOptions): void {
  ipcMain.on('window:control', (event, action: 'minimize' | 'toggle-maximize' | 'close') => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    if (action === 'minimize') {
      window.minimize()
    } else if (action === 'toggle-maximize') {
      if (window.isMaximized()) {
        window.unmaximize()
      } else {
        window.maximize()
      }
    } else if (action === 'close') {
      window.close()
    }
  })

  ipcMain.handle('getGameInfo', () => discoverLcuCredentials())
  ipcMain.handle('isElevated', () => isElevated())
  ipcMain.handle('relaunchAsAdmin', () => relaunchAsAdmin())

  ipcMain.handle('request', (_event, config: AxiosRequestConfig) => {
    return new Promise((resolve, reject) => {
      axios
        .request(options.withLcuAgent(config))
        .then((res) => {
          resolve(res.data)
        })
        .catch((error) => {
          reject(error)
        })
    })
  })

  // 带状态码的请求：LCU 里 404 往往表示「当前没有这个上下文」（例如不在选人时
  // /lol-champ-select/v1/session），不能当成异常，所以这里把状态码透给渲染层
  ipcMain.handle('requestRaw', async (_event, config: AxiosRequestConfig) => {
    try {
      const response = await axios.request({
        ...options.withLcuAgent(config),
        validateStatus: () => true
      })
      return { status: response.status, data: response.data }
    } catch (error) {
      return { status: 0, data: null, error: (error as Error).message }
    }
  })

  // SGP（客户端→后端的私有 HTTP）：token / 主机表 / 重试都在 main 里，token 不下发渲染层
  ipcMain.handle('sgp:request', (_event, requestOptions) => sgpRequest(requestOptions))
  ipcMain.handle(
    'sgp:match-list',
    (
      _event,
      puuid: string,
      startIndex: number,
      count: number,
      context: {
        appPort: string
        remotingAuthToken: string
        sgpServerId?: string
        platformId?: string
      }
    ) => fetchMatchListByPlayer(puuid, startIndex, count, context)
  )
  // 整页分路：1 个请求拿多局（替代「每局一个 SUMMARY」）
  ipcMain.handle(
    'sgp:positions-batch',
    (
      _event,
      puuid: string,
      count: number,
      context: {
        appPort: string
        remotingAuthToken: string
        sgpServerId?: string
        platformId?: string
      }
    ) => fetchPositionsByPlayer(puuid, count, context)
  )
  ipcMain.handle(
    'sgp:positions',
    (
      _event,
      gameId: number,
      context: {
        appPort: string
        remotingAuthToken: string
        sgpServerId?: string
        platformId?: string
      }
    ) => fetchTeamPositions(gameId, context)
  )

  // 国服官方英雄统计（101.qq.com）：胜率/登场率/Ban 率/梯队 + 本地每日快照（算涨跌与走势）
  ipcMain.handle(
    'championStats',
    (_event, statsOptions: { lane?: StatsLane; sort?: StatsSort; force?: boolean }) =>
      getChampionStats(statsOptions ?? {})
  )

  // 国服官方推荐出装 / 推荐符文（101 数据站，按英雄 + 分路）
  ipcMain.handle(
    'championStrategy',
    (_event, strategyOptions: { championId: number; lane?: string; itier?: number }) =>
      getChampionStrategy(strategyOptions ?? { championId: 0 })
  )
}
