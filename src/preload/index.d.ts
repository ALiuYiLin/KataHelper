import { ElectronAPI } from '@electron-toolkit/preload'
import { AxiosRequestConfig } from 'axios'
import type { LcuDiscoveryResult } from '../main/utils/lcu'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      gameInfo: () => Promise<LcuDiscoveryResult>
      isElevated: () => Promise<boolean>
      relaunchAsAdmin: () => Promise<boolean>
      windowControl: (action: 'minimize' | 'toggle-maximize' | 'close') => void
      request: (config: AxiosRequestConfig) => Promise<any>
    }
  }
}
