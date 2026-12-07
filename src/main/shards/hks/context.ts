import { HKS_MAIN_NAMESPACE } from '@shared/shards/hks'

import type { SetterSettingService } from '../setting-factory/setter-setting-service'
import type { AkariLogger } from '../logger-factory'
import type { MobxUtilsMain } from '../mobx-utils'
import type { AkariIpcMain } from '../ipc'
import type { HksMainState } from './state'

export { HKS_MAIN_NAMESPACE }

export interface HksMainContext {
  namespace: string
  logger: AkariLogger
  mobxUtils: MobxUtilsMain
  ipc: AkariIpcMain
  settingService: SetterSettingService<HksMainState>
}
