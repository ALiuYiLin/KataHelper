import { PlayerNotifications } from '../types/player-notifications'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class PlayerNotificationsHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postNotification(data: Partial<PlayerNotifications>, options: HttpApiRequestOptions = {}) {
    return this._http.post('/player-notifications/v1/notifications', data, {
      signal: options.signal
    })
  }

  /**
   * 一个预设通知
   */
  createTitleDetailsNotification(
    title: string,
    details: string,
    options: HttpApiRequestOptions = {}
  ) {
    return this.postNotification(
      {
        critical: true,
        data: {
          details,
          title
        },
        detailKey: 'pre_translated_details',
        dismissible: true,
        state: 'toast',
        titleKey: 'pre_translated_title',
        type: 'default'
      },
      options
    )
  }
}
