import { GiftableFriend } from '../types/store'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class StoreHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getGiftableFriends(options: HttpApiRequestOptions = {}) {
    return this._http.get<GiftableFriend[]>('/lol-store/v1/giftablefriends', {
      signal: options.signal
    })
  }
}
