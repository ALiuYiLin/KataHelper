import { LoginQueueState } from '../types/login'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class LoginHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  dodge(options: HttpApiRequestOptions = {}) {
    return this._http.post(
      '/lol-login/v1/session/invoke',
      {
        data: ['', 'teambuilder-draft', 'quitV2', '']
      },
      {
        signal: options.signal,
        params: {
          destination: 'lcdsServiceProxy',
          method: 'call',
          args: '["", "teambuilder-draft", "quitV2", ""]'
        }
      }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getLoginQueueState(options: HttpApiRequestOptions = {}) {
    return this._http.get<LoginQueueState>('/lol-login/v1/login-queue-state', {
      signal: options.signal
    })
  }
}
