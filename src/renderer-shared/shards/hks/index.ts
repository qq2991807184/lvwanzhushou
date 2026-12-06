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

  async onInit() {}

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

  /** 英雄清单（championId + 中文名 + 英文别名） */
  async getHeroList() {
    return this._context.ipc.call(HKS_MAIN_NAMESPACE, 'getHeroList')
  }

  /** 单英雄攻略包（出装 / 加点 / 海克斯推荐 / 技能详情 / 大乱斗 buff） */
  async getHeroGuide(heroName: string) {
    return this._context.ipc.call(HKS_MAIN_NAMESPACE, 'getHeroGuide', heroName)
  }

  /** 海克斯图鉴 + 装备库整包（前端缓存一次） */
  async getAugmentsBundle() {
    return this._context.ipc.call(HKS_MAIN_NAMESPACE, 'getAugmentsBundle')
  }
}
