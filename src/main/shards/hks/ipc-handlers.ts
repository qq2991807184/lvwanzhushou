import type { HksMainContext } from './context'
import type { HksTierService } from './data-loader'
import type { HksMainState } from './state'

export class HksIpcHandlers {
  constructor(
    private readonly _context: HksMainContext,
    private readonly _tierService: HksTierService,
    private readonly _state: HksMainState,
    private readonly _sync: () => Promise<void>,
    private readonly _getChampSelect: () => Promise<{
      inChampSelect: boolean
      supportedMode: boolean
      heroName?: string
      championId?: number
    }>
  ) {}

  register() {
    const { ipc, namespace } = this._context

    ipc.onCall(namespace, 'getTierMap', async () => {
      return this._tierService.getTierMap()
    })

    ipc.onCall(namespace, 'getLocalCounts', async () => {
      return this._tierService.getLocalCounts()
    })

    ipc.onCall(namespace, 'getChampSelect', async () => {
      return this._getChampSelect()
    })

    ipc.onCall(namespace, 'setAutoRouteWhenChampSelect', async (_, enabled: boolean) => {
      this._state.setAutoRouteWhenChampSelect(Boolean(enabled))
      await this._context.settingService.set(
        'autoRouteWhenChampSelect',
        Boolean(enabled)
      )
      return this._state.autoRouteWhenChampSelect
    })

    ipc.onCall(namespace, 'syncCloudData', async () => {
      // 手动同步与自动同步共用同一实现（HksMain._startAutoCloudSync）
      await this._sync()
      return this._state.lastSync ?? {
        savedAt: '',
        officialCount: 0,
        approvedCount: 0,
        message: '正在同步中'
      }
    })
  }
}
