import { SgpSummonerLol } from '../types/summoner'
import { AxiosInstance } from 'axios'

import { SgpRegionParam } from './dto'
import {
  KATA_HEADER_FORCE_STREAM_COLLECT,
  KATA_HEADER_SGP_SERVER_ID,
  KATA_HEADER_TOKEN_TYPE,
  URL_PLACEHOLDER_SUB_ID
} from './patterns'

export class SummonerLedgeHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postSummonersByPuuids(puuids: string[], options: SgpRegionParam = {}) {
    return this._http.post<SgpSummonerLol[]>(
      `/summoner-ledge/v1/regions/${URL_PLACEHOLDER_SUB_ID}/summoners/puuids`,
      puuids,
      {
        headers: {
          [KATA_HEADER_SGP_SERVER_ID]: options.__sgpServerId,
          [KATA_HEADER_TOKEN_TYPE]: 'league-session',
          [KATA_HEADER_FORCE_STREAM_COLLECT]: 'true'
        },
        signal: options.signal
      }
    )
  }
}
