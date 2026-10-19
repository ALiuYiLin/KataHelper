import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class RemedyHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  ackRemedyNotification(mailId: string, options: HttpApiRequestOptions = {}) {
    return this._http.put(`/lol-remedy/v1/ack-remedy-notification/${mailId}`, undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getNotifications(options: HttpApiRequestOptions = {}) {
    return this._http.get('/lol-remedy/v1/remedy-notifications', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getVerbalAbuseRemedyModalEnabled(options: HttpApiRequestOptions = {}) {
    return this._http.get('/lol-remedy/v1/config/is-verbal-abuse-remedy-modal-enabled', {
      signal: options.signal
    })
  }
}
