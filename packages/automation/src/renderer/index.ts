import { createClient } from '@10coding/kata-core/renderer'

import { NS, type AutomationContract } from '../contract.js'

export type * from '../contract.js'

/**
 * ```ts
 * import { automation } from '@10coding/kata-automation/renderer'
 * const state = await automation.get()
 * ```
 */
export const automation = createClient<AutomationContract>(NS)
