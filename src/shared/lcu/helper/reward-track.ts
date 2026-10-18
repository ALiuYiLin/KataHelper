import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

// TODO: Add types
export class RewardTrackHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRegister(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-reward-track/register/${progressionGroupId}`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getBonusItems(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-reward-track/${progressionGroupId}/reward-track/bonus-items`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getBonusProgress(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-reward-track/${progressionGroupId}/reward-track/bonus-progress`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getFailure(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-reward-track/${progressionGroupId}/reward-track/failure`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getItems(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-reward-track/${progressionGroupId}/reward-track/items`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getProgress(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-reward-track/${progressionGroupId}/reward-track/progress`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getUnclaimedRewards(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(
      `/lol-reward-track/${progressionGroupId}/reward-track/unclaimed-rewards`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getXp(progressionGroupId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-reward-track/${progressionGroupId}/reward-track/xp`, {
      signal: options.signal
    })
  }
}
