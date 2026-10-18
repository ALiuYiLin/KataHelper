import { RankedStats } from '../types/ranked'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class RankedHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getCurrentRankedStats(options: HttpApiRequestOptions = {}) {
    return this._http.get<RankedStats>('/lol-ranked/v1/current-ranked-stats', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRankedStats(puuid: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<RankedStats>(`/lol-ranked/v1/ranked-stats/${puuid}`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  acknowledgeEosNotification(id: string, options: HttpApiRequestOptions = {}) {
    return this._http.post(`/lol-ranked/v1/eos-notifications/${id}/acknowledge`, undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  acknowledgeNotification(id: string, options: HttpApiRequestOptions = {}) {
    return this._http.post(`/lol-ranked/v1/notifications/${id}/acknowledge`, undefined, {
      signal: options.signal
    })
  }
}
