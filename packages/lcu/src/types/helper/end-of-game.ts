import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class EndOfGameHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  dismissStats(options: HttpApiRequestOptions = {}) {
    return this._http.post<void>('/lol-end-of-game/v1/state/dismiss-stats', undefined, {
      signal: options.signal
    })
  }
}
