import { SgpRankedStats } from '../types/ranked'
import { AxiosInstance } from 'axios'

import { SgpRegionParam } from './dto'
import { KATA_HEADER_SGP_SERVER_ID, KATA_HEADER_TOKEN_TYPE } from './patterns'

export class LeaguesLedgeHttpApi {
  constructor(private _http: AxiosInstance) {}

  /**
   * 注：此 API 无法跨区
   */
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRankedStatsByPuuid(puuid: string, options: SgpRegionParam = {}) {
    return this._http.get<SgpRankedStats>(`/leagues-ledge/v2/rankedStats/puuid/${puuid}`, {
      headers: {
        [KATA_HEADER_SGP_SERVER_ID]: options.__sgpServerId,
        [KATA_HEADER_TOKEN_TYPE]: 'league-session'
      },
      signal: options.signal
    })
  }
}
