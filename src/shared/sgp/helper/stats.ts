import { SgpStatsEndOfGameGame } from '../types/stats'
import { AxiosInstance } from 'axios'

import { SgpRegionParam } from './dto'
import {
  KATA_HEADER_SGP_SERVER_ID,
  KATA_HEADER_TOKEN_TYPE,
  URL_PLACEHOLDER_SUB_ID
} from './patterns'

export class StatsHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getEogByGameIdAndPuuid(gameId: number, puuid: string, options: SgpRegionParam = {}) {
    return this._http.get<SgpStatsEndOfGameGame>(
      `/stats/endOfGame/region/${URL_PLACEHOLDER_SUB_ID}/gameId/${gameId}/puuid/${puuid}`,
      {
        headers: {
          [KATA_HEADER_SGP_SERVER_ID]: options.__sgpServerId,
          [KATA_HEADER_TOKEN_TYPE]: 'league-session'
        },
        signal: options.signal
      }
    )
  }
}
