import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class LobbyTeamBuilderHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getChampSelectSubsetChampionList(options: HttpApiRequestOptions = {}) {
    return this._http.get<number[]>(
      '/lol-lobby-team-builder/champ-select/v1/subset-champion-list',
      { signal: options.signal }
    )
  }
}
