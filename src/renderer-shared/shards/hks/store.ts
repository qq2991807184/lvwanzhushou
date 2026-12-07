import { defineStore } from 'pinia'

import type { HksSyncInfo } from '@shared/shards/hks'
import type { HksTierMap } from '@shared/shards/hks/types'

export const useHksStore = defineStore('hks', {
  state: () => {
    return {
      /** championId → 评级条目，懒加载 */
      tierMap: {} as HksTierMap,
      tierMapLoaded: false,
      syncing: false,
      lastSync: null as HksSyncInfo | null,
      /** 选人阶段自动切到海斗攻略页（主进程 state 同步） */
      autoRouteWhenChampSelect: false
    }
  }
})
