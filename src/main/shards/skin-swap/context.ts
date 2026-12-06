import { SKIN_SWAP_MAIN_NAMESPACE } from '@shared/shards/skin-swap'

import type { AkariLogger } from '../logger-factory'
import type { MobxUtilsMain } from '../mobx-utils'
import type { AkariIpcMain } from '../ipc'
import type { SkinSwapMainState } from './state'

export { SKIN_SWAP_MAIN_NAMESPACE }

export const ENGINE_ROOT_DIRNAME = 'skin-engine'
export const MOD_TOOLS_RELATIVE_PATH = 'bin/mod-tools.exe'
export const SELECTOR_ASSETS_DIRNAME = 'selector_assets'
export const SKIN_INDEX_FILENAME = 'skin_index.json'
export const CHAMPION_NAMES_FILENAME = 'champions_zh_CN.json'
export const SKIN_NAMES_FILENAME = 'skin_names_zh_CN.json'
export const ENGINE_DATA_DIRNAME = 'skin-engine-data'

export interface SkinSwapMainContext {
  namespace: string
  logger: AkariLogger
  mobxUtils: MobxUtilsMain
  ipc: AkariIpcMain
  state: SkinSwapMainState
}
