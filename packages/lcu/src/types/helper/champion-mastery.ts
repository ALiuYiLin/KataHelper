import { Mastery, PlayerChampionMastery } from '../types/champion-mastery'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class ChampionMasteryHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getPlayerChampionMasteryTopN(puuid: string, count = 3, options: HttpApiRequestOptions = {}) {
    return this._http.post<PlayerChampionMastery>(
      `/lol-champion-mastery/v1/${puuid}/champion-mastery/top`,
      { skipCache: true },
      { signal: options.signal, params: { count } }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getPlayerChampionMastery(puuid: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<Mastery[]>(`/lol-champion-mastery/v1/${puuid}/champion-mastery`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  ackNotifications(options: HttpApiRequestOptions = {}) {
    return this._http.post<void>('/lol-champion-mastery/v1/notifications/ack', undefined, {
      signal: options.signal
    })
  }
}
