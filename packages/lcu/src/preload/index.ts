import { definePreload } from '@10coding/kata-core/preload'

import {
  NS,
  type ChampSelectKind,
  type GameflowResult,
  type LcuContract,
  type LcuResult,
  type LcuWriteMethod,
  type SummonerResult
} from '../contract.js'

/** 暴露到 `window.lcu`（10 个方法；不含凭据） */
export const preload = definePreload<LcuContract>(NS, (call) => ({
  get: (path, params) => call<LcuResult>('get', path, params),
  write: (method: LcuWriteMethod, path: string, body?: unknown) =>
    call<LcuResult>('write', method, path, body),
  summoner: () => call<SummonerResult>('summoner'),
  gameflow: () => call<GameflowResult>('gameflow'),
  champSelect: (kind: ChampSelectKind) => call<LcuResult>('champSelect', kind),
  matchesCurrent: () => call<LcuResult>('matchesCurrent'),
  matches: (puuid: string, begIndex: number, endIndex: number) =>
    call<LcuResult>('matches', puuid, begIndex, endIndex),
  gameDetail: (gameId: number) => call<LcuResult>('gameDetail', gameId),
  gameTimeline: (gameId: number) => call<LcuResult>('gameTimeline', gameId),
  pickPath: () => call<string | null>('pickPath')
}))
