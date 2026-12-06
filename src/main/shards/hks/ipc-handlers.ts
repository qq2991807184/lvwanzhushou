import type { HksMainContext } from './context'
import type { HksTierService } from './data-loader'
import type { HksMainState } from './state'
import { syncHksCloudData } from './cloud-sync'

export class HksIpcHandlers {
  constructor(
    private readonly _context: HksMainContext,
    private readonly _tierService: HksTierService,
    private readonly _state: HksMainState
  ) {}

  register() {
    const { ipc, namespace, logger } = this._context

    ipc.onCall(namespace, 'getTierMap', async () => {
      return this._tierService.getTierMap()
    })

    ipc.onCall(namespace, 'getLocalCounts', async () => {
      return this._tierService.getLocalCounts()
    })

    ipc.onCall(namespace, 'getHeroList', async () => {
      return this._tierService.getHeroList()
    })

    ipc.onCall(namespace, 'getHeroGuide', async (_, heroName: string) => {
      return this._tierService.getHeroGuide(heroName)
    })

    ipc.onCall(namespace, 'getAugmentsBundle', async () => {
      return this._tierService.getAugmentsBundle()
    })

    ipc.onCall(namespace, 'syncCloudData', async () => {
      if (this._state.syncing) {
        return this._state.lastSync ?? { savedAt: '', officialCount: 0, approvedCount: 0, message: '正在同步中' }
      }
      this._state.syncing = true
      try {
        const info = await syncHksCloudData(logger)
        this._state.lastSync = info
        if (info.savedAt) {
          this._tierService.reload()
        }
        return info
      } finally {
        this._state.syncing = false
      }
    })
  }
}
