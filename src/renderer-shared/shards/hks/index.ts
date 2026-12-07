import { Dep, IAkariShardInitDispose, Shard } from '@shared/akari-shard'

import { AkariIpcRenderer } from '../ipc'
import { LoggerRenderer } from '../logger'
import { PiniaMobxUtilsRenderer } from '../pinia-mobx-utils'
import { HKS_MAIN_NAMESPACE } from '@shared/shards/hks'
import { useHksStore } from './store'
import { HKS_RENDERER_NAMESPACE, type HksRendererContext } from './context'

/**
 * 渲染层桥接：主进程已经把 championId → 评级的最终映射算好，
 * 这里只负责拉取缓存与转发同步动作，不做档位计算。
 */
@Shard(HksRenderer.id)
export class HksRenderer implements IAkariShardInitDispose {
  static id = HKS_RENDERER_NAMESPACE

  private readonly _context: HksRendererContext

  constructor(
    @Dep(AkariIpcRenderer) ipc: AkariIpcRenderer,
    @Dep(PiniaMobxUtilsRenderer) piniaMobxUtils: PiniaMobxUtilsRenderer,
    @Dep(LoggerRenderer) logger: LoggerRenderer
  ) {
    this._context = { ipc, piniaMobxUtils, logger }
  }

  async onInit() {
    // 订阅主进程 state 同步（autoRouteWhenChampSelect 等设置字段）
    const store = useHksStore()
    await this._context.piniaMobxUtils.sync(HKS_MAIN_NAMESPACE, 'state', store)
  }

  async onDispose() {}

  /** 懒加载评级映射，只拉一次 */
  async ensureTierMap() {
    const store = useHksStore()
    if (store.tierMapLoaded) return
    try {
      store.tierMap = await this._context.ipc.call(HKS_MAIN_NAMESPACE, 'getTierMap')
      store.tierMapLoaded = true
    } catch (e) {
      this._context.logger.warn(`[hks] 评级数据拉取失败：${e}`)
    }
  }

  /** 设置：选人阶段自动切到海斗攻略页 */
  async setAutoRouteWhenChampSelect(enabled: boolean) {
    const store = useHksStore()
    store.autoRouteWhenChampSelect = Boolean(enabled)
    return this._context.ipc.call(HKS_MAIN_NAMESPACE, 'setAutoRouteWhenChampSelect', Boolean(enabled))
  }

  async syncCloudData() {
    const store = useHksStore()
    store.syncing = true
    try {
      store.lastSync = await this._context.ipc.call(HKS_MAIN_NAMESPACE, 'syncCloudData')
      // 同步成功后强制刷新缓存
      if (store.lastSync?.savedAt) {
        store.tierMap = await this._context.ipc.call(HKS_MAIN_NAMESPACE, 'getTierMap')
        store.tierMapLoaded = true
      }
    } finally {
      store.syncing = false
    }
  }

  /** 当前选人状态（海斗页面进入时判断是否打开对应英雄玩法页） */
  async getChampSelectInfo(): Promise<{
    inChampSelect: boolean
    supportedMode: boolean
    heroName?: string
    championId?: number
  }> {
    return this._context.ipc.call(HKS_MAIN_NAMESPACE, 'getChampSelect')
  }

  /**
   * 订阅选人事件推送（秒弹链路）：大乱斗选人阶段锁定/换英雄的瞬间，
   * 主进程推 { championId, heroName }。返回取消订阅函数。
   */
  onChampSelectHero(
    fn: (payload: { championId: number; heroName: string }) => void
  ): () => void {
    return this._context.ipc.onEvent(HKS_MAIN_NAMESPACE, 'champ-select-hero', fn)
  }
}
