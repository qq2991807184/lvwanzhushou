import { IAkariShardInitDispose, Shard } from '@shared/akari-shard'

import { AkariIpcMain } from '../ipc'
import { AkariLogger, LoggerFactoryMain } from '../logger-factory'
import { MobxUtilsMain } from '../mobx-utils'
import { HKS_MAIN_NAMESPACE, type HksMainContext } from './context'
import { HksIpcHandlers } from './ipc-handlers'
import { HksMainState } from './state'
import { HksTierService } from './data-loader'

@Shard(HksMain.id)
export class HksMain implements IAkariShardInitDispose {
  static id = HKS_MAIN_NAMESPACE

  public readonly state = new HksMainState()
  public readonly tierService = new HksTierService()

  private readonly _logger: AkariLogger
  private readonly _context: HksMainContext
  private readonly _ipcHandlers: HksIpcHandlers

  constructor(
    loggerFactory: LoggerFactoryMain,
    private readonly _mobxUtils: MobxUtilsMain,
    private readonly _ipc: AkariIpcMain
  ) {
    this._logger = loggerFactory.create(HksMain.id)
    this._context = {
      namespace: HksMain.id,
      logger: this._logger,
      mobxUtils: this._mobxUtils,
      ipc: this._ipc
    }
    this._ipcHandlers = new HksIpcHandlers(this._context, this.tierService, this.state)
  }

  async onInit() {
    try {
      this.tierService.reload()
      this.state.dataReady = true
      this._logger.info({
        message: '海斗选人评级数据加载完成',
        namespace: HksMain.id
      })
    } catch (e) {
      this._logger.warn({
        message: `海斗选人评级数据加载失败：${e instanceof Error ? e.message : String(e)}`,
        namespace: HksMain.id
      })
    }

    this._setupStateSync()
    this._ipcHandlers.register()
  }

  async onDispose() {}

  private _setupStateSync() {
    this._mobxUtils.propSync(HksMain.id, 'state', this.state, [
      'dataReady',
      'syncing',
      'lastSync'
    ])
  }
}
