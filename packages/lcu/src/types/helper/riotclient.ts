import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class RiotClientHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  killUx(options: HttpApiRequestOptions = {}) {
    return this._http.post('/riotclient/kill-ux', undefined, { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  launchUx(options: HttpApiRequestOptions = {}) {
    return this._http.post('/riotclient/launch-ux', undefined, { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  restartUx(options: HttpApiRequestOptions = {}) {
    return this._http.post('riotclient/kill-and-restart-ux', undefined, { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  splash(options: HttpApiRequestOptions = {}) {
    return this._http.put('/riotclient/splash', undefined, { signal: options.signal })
  }
}
