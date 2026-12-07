import { IAkariShardInitDispose, Shard } from '@shared/akari-shard'

import { BrowserWindow } from 'electron'
import { z } from 'zod'

import { AkariProtocolMain } from '../akari-protocol'
import { AkariIpcMain } from '../ipc'
import { LeagueClientMain } from '../league-client'
import { AkariLogger, LoggerFactoryMain } from '../logger-factory'
import { MobxUtilsMain } from '../mobx-utils'
import { SettingFactoryMain } from '../setting-factory'
import { SetterSettingService } from '../setting-factory/setter-setting-service'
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
  private readonly _settingService: SetterSettingService<HksMainState>
  private readonly _context: HksMainContext
  private readonly _ipcHandlers: HksIpcHandlers
  private _autoSyncTimer: NodeJS.Timeout | null = null
  private _manualSync: ((manual: boolean) => Promise<void>) | null = null
  /** iframe 注入重试定时器 */
  private _pushRetryTimer: NodeJS.Timeout | null = null

  constructor(
    loggerFactory: LoggerFactoryMain,
    private readonly _mobxUtils: MobxUtilsMain,
    private readonly _ipc: AkariIpcMain,
    private readonly _protocol: AkariProtocolMain,
    private readonly _leagueClient: LeagueClientMain,
    settingFactory: SettingFactoryMain
  ) {
    this._logger = loggerFactory.create(HksMain.id)
    this._settingService = settingFactory.register(
      HksMain.id,
      {
        autoRouteWhenChampSelect: {
          default: this.state.autoRouteWhenChampSelect,
          schema: z.boolean()
        }
      },
      this.state
    )
    this._context = {
      namespace: HksMain.id,
      logger: this._logger,
      mobxUtils: this._mobxUtils,
      ipc: this._ipc,
      settingService: this._settingService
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
    await this._settingService.applyToState()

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
    if (this._pushRetryTimer) {
      clearInterval(this._pushRetryTimer)
      this._pushRetryTimer = null
    }
  }

  private _setupWebProtocol() {
    try {
      this._protocol.registerDomain(
        'hksweb',
        createHksWebDomainHandler({
          getChampSelect: () => this._getChampSelectInfo(),
          onChampSelectDebug: (summary) => this._logger.info({ message: summary, namespace: HksMain.id })
        })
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
   * 所有模式都支持：只要处于英雄选择阶段就推送对应英雄玩法页
   * （大乱斗/嚎哭深渊是海斗数据的主场，召唤师峡谷也可作参考）。
   */
  private async _getChampSelectInfo() {
    const data = this._leagueClient.data
    const champSession = data.champSelect.session
    if (data.gameflow.phase !== 'ChampSelect' || !champSession) {
      return { inChampSelect: false, supportedMode: false }
    }
    const supportedMode = true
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
      'lastSync',
      'autoRouteWhenChampSelect'
    ])
  }

  /**
   * 选人事件推送（秒弹链路）：mobx reaction 盯住「大乱斗选人阶段的本地英雄 id」，
   * 锁定 / 换英雄 / 重随的瞬间推 `champ-select-hero` 事件给渲染层，
   * 由海斗页打开对应玩法页。2.5s 轮询保留作兜底，两条路径都在海斗页内幂等。
   */
  private _setupChampSelectPush() {
    // 选人悬浮/交换会在几百毫秒内连续变化（实测 170ms 一次交替），防抖合并成一次推送
    let debounceTimer: NodeJS.Timeout | null = null

    this._mobxUtils.reaction(
      () => {
        const data = this._leagueClient.data
        const session = data.champSelect.session
        if (data.gameflow.phase !== 'ChampSelect' || !session) {
          return 0
        }
        const me = session.myTeam?.find((m) => m.cellId === session.localPlayerCellId)
        return me?.championId ?? 0
      },
      (championId) => {
        if (debounceTimer) {
          clearTimeout(debounceTimer)
          debounceTimer = null
        }

        // 退出选人阶段：清掉待推送与重试
        if (!championId) {
          if (this._pushRetryTimer) {
            clearInterval(this._pushRetryTimer)
            this._pushRetryTimer = null
          }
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

        debounceTimer = setTimeout(() => {
          debounceTimer = null
          this._logger.info({
            message: `选人联动推送：${championId} ${heroName}`,
            namespace: HksMain.id
          })
          // 链路一：渲染层订阅（HksGuide 收到后提示 + postMessage）
          this._ipc.sendEvent(HksMain.id, 'champ-select-hero', { championId, heroName })
          // 链路二（主链路）：主进程直接往 iframe 里注入 openHero 调用。
          // 不依赖页面轮询和 postMessage 跨 origin 投递，带上重试覆盖「页面还没加载完」。
          this._pushToHksPage(heroName)
        }, 400)
      }
    )
  }

  /**
   * 直接在主窗口的 akari://hksweb iframe frame 里执行 openHero。
   * 通过 WebFrameMain.executeJavaScript 注入，绕开 postMessage 与页面轮询两条
   * 曾被验证不可靠的路径；每秒重试直到页面就绪（openHero 可用）或超时。
   */
  private _pushToHksPage(heroName: string) {
    if (this._pushRetryTimer) {
      return
    }

    let attempts = 0
    const stop = () => {
      if (this._pushRetryTimer) {
        clearInterval(this._pushRetryTimer)
        this._pushRetryTimer = null
      }
    }

    const attempt = async () => {
      try {
        const win = BrowserWindow.getAllWindows().find((w) =>
          w.webContents.getURL().includes('main-window')
        )
        const frames = win?.webContents.mainFrame.framesInSubtree ?? []
        const frame = frames.find((f) => f.url.startsWith('akari://hksweb'))
        if (!frame) {
          // 海斗页没开着：静默放弃（联动只对打开的页面生效）
          this._logger.info({ message: '选人联动：主窗口内未找到海斗页 iframe', namespace: HksMain.id })
          stop()
          return
        }
        const applied = await frame.executeJavaScript(
          `typeof openHero === 'function' ? (openHero(${JSON.stringify(heroName)}, 'builds', { pushHistory: false }), true) : false`
        )
        if (applied === true) {
          this._logger.info({ message: `选人联动：iframe 注入 openHero 成功（${heroName}）`, namespace: HksMain.id })
          stop()
          return
        }
      } catch (e) {
        this._logger.warn({
          message: `选人联动：iframe 注入异常 ${e instanceof Error ? e.message : String(e)}`,
          namespace: HksMain.id
        })
      }
      if (++attempts >= 15) {
        this._logger.warn({ message: '选人联动：iframe 注入重试超时，放弃本轮', namespace: HksMain.id })
        stop()
      }
    }

    attempt()
    this._pushRetryTimer = setInterval(attempt, 1000)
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
