import { IAkariShardInitDispose, Shard } from '@shared/akari-shard'

import { AkariProtocolMain } from '../akari-protocol'
import { AkariIpcMain } from '../ipc'
import { LeagueClientMain } from '../league-client'
import { AkariLogger, LoggerFactoryMain } from '../logger-factory'
import { MobxUtilsMain } from '../mobx-utils'
import { HKS_MAIN_NAMESPACE, type HksMainContext } from './context'
import { HksIpcHandlers } from './ipc-handlers'
import { HksMainState } from './state'
import { HksTierService } from './data-loader'
import { syncHksCloudData } from './cloud-sync'
import { createHksWebDomainHandler } from './web-server'

@Shard(HksMain.id)
export class HksMain implements IAkariShardInitDispose {
  static id = HKS_MAIN_NAMESPACE

  public readonly state = new HksMainState()
  public readonly tierService = new HksTierService()

  private readonly _logger: AkariLogger
  private readonly _context: HksMainContext
  private readonly _ipcHandlers: HksIpcHandlers
  private _autoSyncTimer: NodeJS.Timeout | null = null
  private _manualSync: ((manual: boolean) => Promise<void>) | null = null

  constructor(
    loggerFactory: LoggerFactoryMain,
    private readonly _mobxUtils: MobxUtilsMain,
    private readonly _ipc: AkariIpcMain,
    private readonly _protocol: AkariProtocolMain,
    private readonly _leagueClient: LeagueClientMain
  ) {
    this._logger = loggerFactory.create(HksMain.id)
    this._context = {
      namespace: HksMain.id,
      logger: this._logger,
      mobxUtils: this._mobxUtils,
      ipc: this._ipc
    }
    this._ipcHandlers = new HksIpcHandlers(
      this._context,
      this.tierService,
      this.state,
      async () => {
        await this._manualSync?.(true)
      },
      () => this._getChampSelectInfo()
    )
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
    this._setupWebProtocol()
    this._startAutoCloudSync()
    this._setupChampSelectPush()
  }

  async onDispose() {
    if (this._autoSyncTimer) {
      clearInterval(this._autoSyncTimer)
      this._autoSyncTimer = null
    }
  }

  private _setupWebProtocol() {
    try {
      this._protocol.registerDomain(
        'hksweb',
        createHksWebDomainHandler({ getChampSelect: () => this._getChampSelectInfo() })
      )
    } catch (e) {
      this._logger.warn({
        message: `海斗 web 协议注册失败：${e instanceof Error ? e.message : String(e)}`,
        namespace: HksMain.id
      })
    }
  }

  /**
   * 选人联动信息：基于 LeagueClient 同步状态（不主动请求 LCU）。
   * 支持判断只看地图：嚎哭深渊（mapId=12）的选人阶段一律支持。
   * 实测 queueId 有 450（匹配大乱斗）、2400（国服匹配）、0（自定义房）多种，
   * 全部被 mapId=12 覆盖；嚎哭深渊不存在非大乱斗玩法，不会误命中。
   */
  private async _getChampSelectInfo() {
    const data = this._leagueClient.data
    const champSession = data.champSelect.session
    if (data.gameflow.phase !== 'ChampSelect' || !champSession) {
      return { inChampSelect: false, supportedMode: false }
    }
    const mapId = data.gameflow.session?.map?.id ?? 0
    const supportedMode = mapId === 12
    const me = champSession.myTeam.find((m) => m.cellId === champSession.localPlayerCellId)
    const championId = me?.championId ?? 0
    return {
      inChampSelect: true,
      supportedMode,
      championId,
      heroName: championId ? this.tierService.getHeroNameByChampionId(championId) : ''
    }
  }

  private _setupStateSync() {
    this._mobxUtils.propSync(HksMain.id, 'state', this.state, [
      'dataReady',
      'syncing',
      'lastSync'
    ])
  }

  /**
   * 选人事件推送（秒弹链路）：mobx reaction 盯住「大乱斗选人阶段的本地英雄 id」，
   * 锁定 / 换英雄 / 重随的瞬间推 `champ-select-hero` 事件给渲染层，
   * 由海斗页打开对应玩法页。2.5s 轮询保留作兜底，两条路径都在海斗页内幂等。
   */
  private _setupChampSelectPush() {
    this._mobxUtils.reaction(
      () => {
        const data = this._leagueClient.data
        const session = data.champSelect.session
        if (data.gameflow.phase !== 'ChampSelect' || !session) {
          return 0
        }
        const gameflowSession = data.gameflow.session
        const mapId = gameflowSession?.map?.id ?? 0
        if (mapId !== 12) {
          return 0
        }
        const me = session.myTeam?.find((m) => m.cellId === session.localPlayerCellId)
        return me?.championId ?? 0
      },
      (championId) => {
        if (!championId) {
          return
        }
        const heroName = this.tierService.getHeroNameByChampionId(championId)
        if (!heroName) {
          this._logger.warn({
            message: `选人联动：championId=${championId} 未匹配到海斗英雄名，跳过推送`,
            namespace: HksMain.id
          })
          return
        }
        this._logger.info({
          message: `选人联动推送：${championId} ${heroName}`,
          namespace: HksMain.id
        })
        this._ipc.sendEvent(HksMain.id, 'champ-select-hero', { championId, heroName })
      }
    )
  }

  /**
   * 云端构筑数据自动同步：启动 30 秒后拉一次，之后每 6 小时一轮。
   * 与手动同步共用同一套状态（syncing/lastSync），成功后重载评级映射。
   */
  private _startAutoCloudSync() {
    const run = async (manual: boolean) => {
      if (this.state.syncing) return
      this.state.syncing = true
      try {
        const info = await syncHksCloudData(this._logger)
        this.state.lastSync = info
        if (info.savedAt) {
          this.tierService.reload()
          this._logger.info({
            message: `海斗云端数据自动同步完成：${info.message}`,
            namespace: HksMain.id
          })
        } else if (manual) {
          this._logger.warn({
            message: `海斗云端数据同步失败：${info.message}`,
            namespace: HksMain.id
          })
        }
      } finally {
        this.state.syncing = false
      }
    }

    // 启动后 30 秒首拉，避开启动高峰；之后每 6 小时
    setTimeout(() => void run(false), 30_000)
    this._autoSyncTimer = setInterval(() => void run(false), 6 * 60 * 60 * 1000)
    // 暴露给 ipc-handlers 的手动同步复用（保持单一实现）
    this._manualSync = run
  }
}
