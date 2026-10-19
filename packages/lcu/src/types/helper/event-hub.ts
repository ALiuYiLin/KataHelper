import {
  EventChapters,
  EventDetailsData,
  EventHubEvents,
  EventInfo,
  EventNarrativeButtonData,
  EventObjectivesBanner,
  EventPassBundle2,
  EventProgressInfoData,
  EventProgressionPurchaseData,
  EventRewardTrackBonusItem,
  EventRewardTrackBonusProgress,
  EventRewardTrackItem,
  EventRewardTrackUnclaimedRewards,
  EventRewardTrackXP
} from '../types/event-hub'
import { AxiosInstance } from 'axios'

import type { HttpApiRequestOptions } from '../request-options'

export class EventHubHttpApi {
  constructor(private _http: AxiosInstance) {}

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getEvents(options: HttpApiRequestOptions = {}) {
    return this._http.get<EventHubEvents[]>('/lol-event-hub/v1/events', { signal: options.signal })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getChapters(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventChapters>(`/lol-event-hub/v1/events/${eventId}/chapters`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getEventDetailsData(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventDetailsData>(
      `/lol-event-hub/v1/events/${eventId}/event-details-data`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getInfo(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventInfo>(`/lol-event-hub/v1/events/${eventId}/info`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getIsGracePeriod(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<boolean>(`/lol-event-hub/v1/events/${eventId}/is-grace-period`, {
      signal: options.signal
    })
  }

  // TODO: Add type
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getNarrative(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-event-hub/v1/events/${eventId}/narrative`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getObjectivesBanner(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventObjectivesBanner>(
      `/lol-event-hub/v1/events/${eventId}/objectives-banner`,
      { signal: options.signal }
    )
  }

  // TODO: Add type
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getPassBackgroundData(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-event-hub/v1/events/${eventId}/pass-background-data`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getPassBundles(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventPassBundle2>(`/lol-event-hub/v1/events/${eventId}/pass-bundles`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getProgressInfoData(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventProgressInfoData>(
      `/lol-event-hub/v1/events/${eventId}/progress-info-data`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getProgressionPurchaseData(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventProgressionPurchaseData>(
      `/lol-event-hub/v1/events/${eventId}/progression-purchase-data`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postPurchaseOffer(eventId: string, data: any, options: HttpApiRequestOptions = {}) {
    return this._http.post(`/lol-event-hub/v1/events/${eventId}/purchase-offer`, data, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackBonusItems(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventRewardTrackBonusItem[]>(
      `/lol-event-hub/v1/events/${eventId}/reward-track/bonus-items`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackBonusProgress(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventRewardTrackBonusProgress>(
      `/lol-event-hub/v1/events/${eventId}/reward-track/bonus-progress`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postRewardTrackClaimAll(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.post<void>(
      `/lol-event-hub/v1/events/${eventId}/reward-track/claim-all`,
      undefined,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackCounter(eventId: string, beforeEpoch: number, options: HttpApiRequestOptions = {}) {
    return this._http.get<number>(`/lol-event-hub/v1/events/${eventId}/reward-track/counter`, {
      signal: options.signal,
      params: { beforeEpoch }
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackFailure(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-event-hub/v1/events/${eventId}/reward-track/failure`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackItems(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventRewardTrackItem[]>(
      `/lol-event-hub/v1/events/${eventId}/reward-track/items`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackProgress(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-event-hub/v1/events/${eventId}/reward-track/progress`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackUnclaimedRewards(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventRewardTrackUnclaimedRewards>(
      `/lol-event-hub/v1/events/${eventId}/reward-track/unclaimed-rewards`,
      { signal: options.signal }
    )
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getRewardTrackXP(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get<EventRewardTrackXP>(
      `/lol-event-hub/v1/events/${eventId}/reward-track/xp`,
      { signal: options.signal }
    )
  }

  // TODO: Add type
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getTokenShop(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-event-hub/v1/events/${eventId}/token-shop`, {
      signal: options.signal
    })
  }

  // TODO: Add type
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getTokenShopCategoriesOffers(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-event-hub/v1/events/${eventId}/token-shop/categories-offers`, {
      signal: options.signal
    })
  }

  // TODO: Add type
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getTokenShopTokenBalance(eventId: string, options: HttpApiRequestOptions = {}) {
    return this._http.get(`/lol-event-hub/v1/events/${eventId}/token-shop/token-balance`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getNavigationButtonData(options: HttpApiRequestOptions = {}) {
    return this._http.get<EventNarrativeButtonData>(`/lol-event-hub/v1/navigation-button-data`, {
      signal: options.signal
    })
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  postPurchaseItem(data: any, options: HttpApiRequestOptions = {}) {
    return this._http.post(`/lol-event-hub/v1/purchase-item`, data, { signal: options.signal })
  }

  // TODO: Add type
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getSkins(options: HttpApiRequestOptions = {}) {
    return this._http.get<{}>(`/lol-event-hub/v1/skins`, { signal: options.signal })
  }

  // TODO: Add type
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getTokenUpsell(options: HttpApiRequestOptions = {}) {
    return this._http.get<any[]>(`/lol-event-hub/v1/token-upsell`, { signal: options.signal })
  }
}
