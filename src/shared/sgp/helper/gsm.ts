import { SgpGsmLedgeRegion, SgpGsmLedgeRegionGame } from '../types/gsm'
import { AxiosInstance } from 'axios'

import { SgpRegionParam } from './dto'
import {
  KATA_HEADER_SGP_SERVER_ID,
  KATA_HEADER_TOKEN_TYPE,
  URL_PLACEHOLDER_SUB_ID
} from './patterns'

export class GsmHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getByPuuid(puuid: string, options: SgpRegionParam = {}) {
    return this._http.get<SgpGsmLedgeRegion>(
      `/gsm/v1/ledge/region/${URL_PLACEHOLDER_SUB_ID}/puuid/${puuid}`,
      {
        headers: {
          [KATA_HEADER_SGP_SERVER_ID]: options.__sgpServerId,
          [KATA_HEADER_TOKEN_TYPE]: 'league-session'
        },
        signal: options.signal
      }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getByGameId(gameId: number, options: SgpRegionParam = {}) {
    return this._http.get<SgpGsmLedgeRegionGame>(
      `/gsm/v1/ledge/region/${URL_PLACEHOLDER_SUB_ID}/gameId/${gameId}`,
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
