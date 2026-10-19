import { GameQueue } from '../types/game-queues'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class GameQueuesHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getQueues(options: HttpApiRequestOptions = {}) {
    return this._http.get<GameQueue[]>('/lol-game-queues/v1/queues', { signal: options.signal })
  }
}
