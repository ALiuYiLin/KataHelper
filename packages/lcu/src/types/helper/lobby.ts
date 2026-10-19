import {
  EogStatus,
  Lobby,
  LobbyMember,
  QueueEligibility,
  ReceivedInvitation
} from '../types/lobby'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class LobbyHttpApi {
  constructor(private _http: AxiosInstance) {}

  createCustomLobby(
    mode: string,
    mapId: number,
    spectatorPolicy: string,
    lobbyName: string,
    lobbyPassword: string | null,
    isCustom: boolean,
    options: HttpApiRequestOptions = {}
  ) {
    return this._http.post<Lobby>(
      '/lol-lobby/v2/lobby',
      {
        customGameLobby: {
          configuration: {
            gameMode: mode,
            gameMutator: '',
            gameServerRegion: '',
            mapId,
            mutators: { id: 1 }, // 1 自选 2 征召 3 禁用 4 全随机
            spectatorPolicy,
            teamSize: 5
          },
          lobbyName,
          lobbyPassword
        },
        isCustom
      },
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  createQueueLobby(queueId: number, options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-lobby/v2/lobby', { queueId }, { signal: options.signal })
  }

  /**
   * 提升为房主
   * @param summonerId 目标召唤师 ID
   */

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  promote(summonerId: string | number, options: HttpApiRequestOptions = {}) {
    return this._http.post<number>(`/lol-lobby/v2/lobby/members/${summonerId}/promote`, undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  kick(summonerId: string | number, options: HttpApiRequestOptions = {}) {
    return this._http.post<number>(`/lol-lobby/v2/lobby/members/${summonerId}/kick`, undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getMembers(options: HttpApiRequestOptions = {}) {
    return this._http.get<LobbyMember[]>('/lol-lobby/v2/lobby/members', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getLobby(options: HttpApiRequestOptions = {}) {
    return this._http.get<Lobby>('/lol-lobby/v2/lobby', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  deleteLobby(options: HttpApiRequestOptions = {}) {
    return this._http.delete('/lol-lobby/v2/lobby', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  searchMatch(options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-lobby/v2/lobby/matchmaking/search', undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  deleteSearchMatch(options: HttpApiRequestOptions = {}) {
    return this._http.delete('/lol-lobby/v2/lobby/matchmaking/search', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  playAgain(options: HttpApiRequestOptions = {}) {
    return this._http.post('/lol-lobby/v2/play-again', undefined, { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getEogStatus(options: HttpApiRequestOptions = {}) {
    return this._http.get<EogStatus>('/lol-lobby/v2/party/eog-status', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  acceptReceivedInvitation(invitationId: string, options: HttpApiRequestOptions = {}) {
    return this._http.post(`/lol-lobby/v2/received-invitations/${invitationId}/accept`, undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  declineReceivedInvitation(invitationId: string, options: HttpApiRequestOptions = {}) {
    return this._http.post(
      `/lol-lobby/v2/received-invitations/${invitationId}/decline`,
      undefined,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getReceivedInvitations(options: HttpApiRequestOptions = {}) {
    return this._http.get<ReceivedInvitation[]>('/lol-lobby/v2/received-invitations', {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getEligiblePartyQueues(options: HttpApiRequestOptions = {}) {
    return this._http.post<QueueEligibility[]>('/lol-lobby/v2/eligibility/party', undefined, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getEligibleSelfQueues(options: HttpApiRequestOptions = {}) {
    return this._http.post<QueueEligibility[]>('/lol-lobby/v2/eligibility/self', undefined, {
      signal: options.signal
    })
  }

  setPlayerSlotsStrawberry1(
    championId: number,
    mapId = 1,
    difficultyId = 1,
    options: HttpApiRequestOptions = {}
  ) {
    return this._http.put<void>(
      '/lol-lobby/v1/lobby/members/localMember/player-slots',
      [{ championId, positionPreference: 'UNSELECTED', spell1: mapId, spell2: difficultyId }],
      { signal: options.signal }
    )
  }

  setStrawberryMapId(
    data: { contentId: string; itemId: number },
    options: HttpApiRequestOptions = {}
  ) {
    return this._http.put<void>('/lol-lobby/v2/lobby/strawberryMapId', data, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postInvitation(summonerIds: number[], options: HttpApiRequestOptions = {}) {
    return this._http.post(
      `/lol-lobby/v2/lobby/invitations`,
      summonerIds.map((id) => ({ toSummonerId: id })),
      { signal: options.signal }
    )
  }
}
