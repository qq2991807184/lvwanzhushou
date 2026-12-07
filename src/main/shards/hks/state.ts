import { makeAutoObservable } from 'mobx'

import type { HksSyncInfo } from '@shared/shards/hks'

export class HksMainState {
  dataReady = false
  syncing = false
  lastSync: HksSyncInfo | null = null

  /** 选人阶段自动把主窗口切到海斗攻略页（与对局页自动切换互斥，海斗优先） */
  autoRouteWhenChampSelect = false

  constructor() {
    makeAutoObservable(this)
  }

  setAutoRouteWhenChampSelect(enabled: boolean): void {
    this.autoRouteWhenChampSelect = enabled
  }
}
