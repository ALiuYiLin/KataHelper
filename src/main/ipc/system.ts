/**
 * 系统 / 窗口 / LCU 直通 / 统计接口的 IPC 注册（10 个 handler）。
 *
 * - `window:control`：标题栏三个按钮（最小化 / 最大化切换 / 关闭）
 * - `request` / `requestRaw`：渲染层直通 LCU（后者把状态码透出来，404 是正常状态而非异常）
 * - `sgp:request`：SGP 私有 HTTP，token 全程留在主进程
 * - `championStats` / `championStrategy`：国服 101 数据站
 */
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import axios, { type AxiosRequestConfig } from 'axios'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  getChampionStats,
  getChampionStrategy,
  type StatsLane,
  type StatsSort
} from '../stats/tencent101'
import { discoverLcuCredentials } from '../utils/lcu'
import { sgpRequest } from '../utils/sgp'
import {
  fetchMatchListByPlayer,
  fetchPositionsByPlayer,
  fetchTeamPositions
} from '../utils/sgp/positions'
import { lcuGetRaw } from '../utils/lcu/raw'
import { lcuWrite, type LcuWriteMethod } from '../utils/lcu/write'
import { fetchCurrentSummoner } from '../utils/lcu/summoner'
import { fetchGameflowPhase } from '../utils/lcu/gameflow'
import { fetchChampSelect, type ChampSelectKind } from '../utils/lcu/champSelect'
import {
  fetchCurrentSummonerMatches,
  fetchGameDetail,
  fetchGameTimeline,
  fetchSummonerMatches
} from '../utils/lcu/matchHistory'
import { isElevated, relaunchAsAdmin } from '../utils/lcu'

export interface SystemIpcOptions {
  /** 给 LCU 请求套上「忽略自签证书」的 agent */
  withLcuAgent: (config: AxiosRequestConfig) => AxiosRequestConfig
}

export function registerSystemIpc(options: SystemIpcOptions): void {
  // IPC test
  ipcMain.on('ping', () => console.log('pong'))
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
  // 通用 LCU GET（未建专门通道的调用点用；同一个 axios 客户端）
  ipcMain.handle('lcu:get', (_event, path: string, params?: Record<string, unknown>) =>
    lcuGetRaw(path, params)
  )
  // 通用 LCU 写操作（选人改动作 / 完成 / 改我的选择）
  ipcMain.handle('lcu:write', (_event, method: LcuWriteMethod, path: string, body?: unknown) =>
    lcuWrite(method, path, body)
  )
  // 当前召唤师（走移植的 LeagueClientHttpApiAxiosHelper.summoner）
  ipcMain.handle('lcu:summoner', () => fetchCurrentSummoner())
  // 对局阶段（走移植的 gameflow 端点类）
  ipcMain.handle('lcu:gameflow', () => fetchGameflowPhase())
  // 选人读接口（走移植的 champ-select 端点类）
  ipcMain.handle('lcu:champ-select', (_event, kind: ChampSelectKind) => fetchChampSelect(kind))
  // 战绩读接口（走移植的 match-history 端点类）
  ipcMain.handle('lcu:matches-current', () => fetchCurrentSummonerMatches())
  ipcMain.handle('lcu:matches', (_event, puuid: string, begIndex: number, endIndex: number) =>
    fetchSummonerMatches(puuid, begIndex, endIndex)
  )
  ipcMain.handle('lcu:game-detail', (_event, gameId: number) => fetchGameDetail(gameId))
  ipcMain.handle('lcu:game-timeline', (_event, gameId: number) => fetchGameTimeline(gameId))
  // 只回「每局 10 人的分路」，用移植的端点类解析（不必把整份 SUMMARY 传回渲染层）
  // 整页对局列表（SGP 源；每局自带 10 人 stats）
  ipcMain.handle(
    'sgp:match-list',
    (
      _event,
      puuid: string,
      startIndex: number,
      count: number,
      context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }
    ) => fetchMatchListByPlayer(puuid, startIndex, count, context)
  )
  // 整页分路：1 个请求拿多局（替代「每局一个 SUMMARY」）
  ipcMain.handle(
    'sgp:positions-batch',
    (
      _event,
      puuid: string,
      count: number,
      context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }
    ) => fetchPositionsByPlayer(puuid, count, context)
  )
  ipcMain.handle(
    'sgp:positions',
    (
      _event,
      gameId: number,
      context: { appPort: string; remotingAuthToken: string; sgpServerId?: string; platformId?: string }
    ) => fetchTeamPositions(gameId, context)
  )

  // 「未连接」卡片上的「手动选择路径」：让用户指定英雄联盟安装目录，
  // 存到 userData，之后发现 LCU 凭证时会把这里一起算进候选目录
  ipcMain.handle('lcu:pickPath', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择英雄联盟安装目录',
      properties: ['openDirectory']
    })
    if (result.canceled || !result.filePaths.length) return null
    const chosen = result.filePaths[0]
    try {
      await writeFile(
        join(app.getPath('userData'), 'lcu-path.json'),
        JSON.stringify({ path: chosen }, null, 2),
        'utf8'
      )
    } catch {
      // 存不下也返回，至少这次能用它去发现
    }
    return chosen
  })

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
