import { HKS_MAIN_NAMESPACE } from '@shared/shards/hks'

import type { AkariLogger } from '../logger-factory'
import type { MobxUtilsMain } from '../mobx-utils'
import type { AkariIpcMain } from '../ipc'

export { HKS_MAIN_NAMESPACE }

export interface HksMainContext {
  namespace: string
  logger: AkariLogger
  mobxUtils: MobxUtilsMain
  ipc: AkariIpcMain
}
