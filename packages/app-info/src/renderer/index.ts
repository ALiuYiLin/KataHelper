import { createClient } from '@10coding/kata-core/renderer'

import { NS, type AppInfoContract } from '../contract.js'

export type { AppInfoContract, CacheStats } from '../contract.js'

/**
 * ```ts
 * import { appInfo } from '@10coding/kata-app-info/renderer'
 * const bytes = (await appInfo.cacheStats()).bytes
 * ```
 */
export const appInfo = createClient<AppInfoContract>(NS)
