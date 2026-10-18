import { AllPlayerData } from '../types/challenges-client'
import { AxiosInstance } from 'axios'

import { SgpRegionParam } from './dto'
import { KATA_HEADER_SGP_SERVER_ID, KATA_HEADER_TOKEN_TYPE } from './patterns'

export class ChallengesClientHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getAllPlayerData(puuid: string, friends: string[], options: SgpRegionParam = {}) {
    // 非常奇怪的 trailing slash，总之 leave it as is
    return this._http.post<AllPlayerData>(
      `/challenges-client/v2/all-player-data/?puuid=${puuid}`,
      friends,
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
