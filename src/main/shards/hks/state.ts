import { makeAutoObservable } from 'mobx'

import type { HksSyncInfo } from '@shared/shards/hks'

export class HksMainState {
  dataReady = false
  syncing = false
  lastSync: HksSyncInfo | null = null

  constructor() {
    makeAutoObservable(this)
  }
}
