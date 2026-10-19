import { SummonerInfo, SummonerProfile } from '../types/summoner'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class SummonerHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getCurrentSummoner(options: HttpApiRequestOptions = {}) {
    return this._http.get<SummonerInfo>('/lol-summoner/v1/current-summoner', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getSummoner(id: number, options: HttpApiRequestOptions = {}) {
    return this._http.get<SummonerInfo>(`/lol-summoner/v1/summoners/${id}`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getSummonerByPuuid(puuid: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<SummonerInfo>(`/lol-summoner/v2/summoners/puuid/${puuid}`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getSummonerByName(name: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<SummonerInfo>(`/lol-summoner/v1/summoners?name=${name}`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  checkAvailability(name: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<boolean>(
      `/lol-summoner/v1/check-name-availability-new-summoners/${name}`,
      { signal: options.signal }
    )
  }

  updateSummonerProfile(
    data: { inventory?: string; key: string; value: any },
    options: HttpApiRequestOptions = {}
  ) {
    return this._http.post('/lol-summoner/v1/current-summoner/summoner-profile', data, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  updateSummonerName(name: string, options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-summoner/v1/current-summoner/name', name, {
      signal: options.signal
    })
  }

  // 疑似不可用
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  newSummonerName(name: string, options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-summoner/v1/summoners', { name }, { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  setSummonerBackgroundSkin(skinId: number, options: HttpApiRequestOptions = {}) {
    return this.updateSummonerProfile(
      {
        key: 'backgroundSkinId',
        value: skinId
      },
      options
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  setSummonerBackgroundAugments(augmentId: string, options: HttpApiRequestOptions = {}) {
    return this.updateSummonerProfile(
      {
        key: 'backgroundSkinAugments',
        value: augmentId
      },
      options
    )
  }

  getSummonerAliases(
    nameTagList: { gameName: string; tagLine: string }[],
    options: HttpApiRequestOptions = {}
  ) {
    return this._http.post<SummonerInfo[]>('/lol-summoner/v1/summoners/aliases', nameTagList, {
      signal: options.signal
    })
  }

  async getSummonerAlias(name: string, tag: string, options: HttpApiRequestOptions = {}) {
    const response = await this.getSummonerAliases([{ gameName: name, tagLine: tag }], options)
    const result = response.data[0]
    return result || null
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getCurrentSummonerProfile(options: HttpApiRequestOptions = {}) {
    return this._http.get<SummonerProfile>('/lol-summoner/v1/current-summoner/summoner-profile', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getSummonerProfile(puuid: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<SummonerProfile>(`/lol-summoner/v1/summoner-profile`, {
      signal: options.signal,
      params: { puuid }
    })
  }

  // 新号命名
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  saveAlias(gameName: string, tagLine?: string, options: HttpApiRequestOptions = {}) {
    return this._http.post(
      '/lol-summoner/v1/save-alias',
      { gameName, tagLine },
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  putSummonerIcon(iconId: number, options: HttpApiRequestOptions = {}) {
    return this._http.put(
      '/lol-summoner/v1/current-summoner/icon',
      { profileIconId: iconId },
      { signal: options.signal }
    )
  }
}
