import {
  Augment,
  ChallengesJson,
  ChampDetails,
  ChampionSimple,
  GameMap,
  GameMapAsset,
  GameModeMutator,
  Item,
  LootMap,
  Perk,
  Perkstyles,
  Queue,
  StrawberryHub,
  SummonerSpell
} from '../types/game-data'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class GameDataHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getSummonerSpells(options: HttpApiRequestOptions = {}) {
    return this._http.get<SummonerSpell[]>('/lol-game-data/assets/v1/summoner-spells.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getPerkstyles(options: HttpApiRequestOptions = {}) {
    return this._http.get<Perkstyles>('/lol-game-data/assets/v1/perkstyles.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getItems(options: HttpApiRequestOptions = {}) {
    return this._http.get<Item[]>('/lol-game-data/assets/v1/items.json', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getChampionSummary(options: HttpApiRequestOptions = {}) {
    return this._http.get<ChampionSimple[]>('/lol-game-data/assets/v1/champion-summary.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getGameModeMutators(options: HttpApiRequestOptions = {}) {
    return this._http.get<GameModeMutator[]>('/lol-game-data/assets/v1/game-mode-mutators.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getMaps(options: HttpApiRequestOptions = {}) {
    return this._http.get<GameMap[]>('/lol-game-data/assets/v1/maps.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getPerks(options: HttpApiRequestOptions = {}) {
    return this._http.get<Perk[]>('/lol-game-data/assets/v1/perks.json', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getQueues(options: HttpApiRequestOptions = {}) {
    return this._http.get<Queue[]>('/lol-game-data/assets/v1/queues.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getMapAssets(options: HttpApiRequestOptions = {}) {
    return this._http.get<GameMapAsset>('/lol-game-data/assets/v1/map-assets/map-assets.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getChampDetails(champId: number, options: HttpApiRequestOptions = {}) {
    return this._http.get<ChampDetails>(`/lol-game-data/assets/v1/champions/${champId}.json`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getAugments(options: HttpApiRequestOptions = {}) {
    return this._http.get<Augment[]>('/lol-game-data/assets/v1/cherry-augments.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getStrawberryHub(options: HttpApiRequestOptions = {}) {
    return this._http.get<StrawberryHub[]>('/lol-game-data/assets/v1/strawberry-hub.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getLoots(options: HttpApiRequestOptions = {}) {
    return this._http.get<LootMap>('/lol-game-data/assets/v1/loots.json', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getChallenges(options: HttpApiRequestOptions = {}) {
    return this._http.get<ChallengesJson>('/lol-game-data/assets/v1/challenges.json', {
      signal: options.signal
    })
  }
}
