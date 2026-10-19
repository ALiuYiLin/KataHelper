import { EntitlementsToken } from '../types/entitlements'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class EntitlementsHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getEntitlementsToken(options: HttpApiRequestOptions = {}) {
    return this._http.get<EntitlementsToken>('/entitlements/v1/token', { signal: options.signal })
  }
}
