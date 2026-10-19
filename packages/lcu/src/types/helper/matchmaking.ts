import { GetSearch } from '../types/matchmaking'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class MatchmakingHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  accept(options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-matchmaking/v1/ready-check/accept', undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  decline(options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-matchmaking/v1/ready-check/decline', undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getSearch(options: HttpApiRequestOptions = {}) {
    return this._http.get<GetSearch>('/lol-matchmaking/v1/search', { signal: options.signal })
  }
}
