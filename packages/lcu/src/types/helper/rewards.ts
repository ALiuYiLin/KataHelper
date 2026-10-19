import { RewardsGrant, RewardsGroup } from '../types/rewards'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export interface PostGrantSelectionDto {
  grantId: string
  selections: string[]
  rewardGroupId: string
  selection?: string
}

// not sure what this is for
// further investigation needed
export interface PostCelebrationsFscDto {
  fsc?: any
  id: string
  canvas?: any
  media?: any
  rewards?: any
}

export class RewardsHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postCelebrationsFsc(data: PostCelebrationsFscDto, options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-rewards/v1/celebrations/fsc', data, { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getGrants(status?: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<RewardsGrant[]>('/lol-rewards/v1/grants', {
      signal: options.signal,
      params: {
        status
      }
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  patchGrantsView(data: any, options: HttpApiRequestOptions = {}) {
    return this._http.patch('/lol-rewards/v1/grants/view', data, { signal: options.signal })
  }

  postGrantSelection(
    grantId: string,
    data: PostGrantSelectionDto,
    options: HttpApiRequestOptions = {}
  ) {
    return this._http.post(`/lol-rewards/v1/grants/${grantId}/select`, data, {
      signal: options.signal
    })
  }

  // filter it or 50000 lines of json :)
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getGroups(types?: string[], options: HttpApiRequestOptions = {}) {
    return this._http.get<RewardsGroup[]>('/lol-rewards/v1/groups', {
      signal: options.signal,
      params: {
        types
      }
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postRewardReplay(data: { rewardGroupId: string }, options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-rewards/v1/reward/replay', data, { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postSelectBulk(data: { selection: string[] }, options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-rewards/v1/select-bulk', data, { signal: options.signal })
  }
}
