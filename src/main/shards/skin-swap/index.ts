import { IAkariShardInitDispose, Shard } from '@shared/akari-shard'
import type { SkinNetworkConfig } from '@shared/shards/skin-swap'
import { app } from 'electron'
import path from 'node:path'

import { AkariProtocolMain } from '../akari-protocol'
import { AkariIpcMain } from '../ipc'
import { LeagueClientMain } from '../league-client'
import { AkariLogger, LoggerFactoryMain } from '../logger-factory'
import { MobxUtilsMain } from '../mobx-utils'
import { SkinApplier, resolveDataRoot, resolveEngineRoot } from './applier'
import { loadCatalog, type SkinCatalog } from './catalog'
import {
  SKIN_SWAP_MAIN_NAMESPACE,
  type SkinSwapMainContext
} from './context'
import { discover, persistRoots, readConfig, writeConfig } from './discover'
import { GameDirectoryLoader } from './game-directory'
import { SkinSwapIpcHandlers } from './ipc-handlers'
import { killHook } from './modtools'
import { createSkinImageDomainHandler } from './preview-proxy'
import { SkinSwapMainState } from './state'
import { initWadHashing } from './wad'
import { SkinSwapWatcher } from './watcher'

@Shard(SkinSwapMain.id)
export class SkinSwapMain implements IAkariShardInitDispose {
  static id = SKIN_SWAP_MAIN_NAMESPACE

  public readonly state = new SkinSwapMainState()

  private readonly _logger: AkariLogger
  private readonly _context: SkinSwapMainContext
  private readonly _ipcHandlers: SkinSwapIpcHandlers
  private readonly _gameDirectory: GameDirectoryLoader
  private readonly _applier: SkinApplier
  private readonly _watcher: SkinSwapWatcher
  private readonly _dataRoot: string
  private _catalog: SkinCatalog | null = null
  private _quitHookInstalled = false

  constructor(
    loggerFactory: LoggerFactoryMain,
    private readonly _mobxUtils: MobxUtilsMain,
    private readonly _ipc: AkariIpcMain,
    private readonly _protocol: AkariProtocolMain,
    private readonly _leagueClient: LeagueClientMain
  ) {
    this._logger = loggerFactory.create(SkinSwapMain.id)
    const engineRoot = resolveEngineRoot()
    const dataRoot = resolveDataRoot()
    this._dataRoot = dataRoot
    const config = readConfig(dataRoot)
    const savedRoots = Array.isArray(config.skinRoots)
      ? config.skinRoots.map((root: unknown) => String(root)).filter(Boolean)
      : []
    const defaultRoots = [
      path.join(dataRoot, 'skins'),
      ...(engineRoot ? [path.join(engineRoot, 'skins')] : [])
    ]
    const savedNetwork = config.network as Partial<SkinNetworkConfig> | undefined
    const network: SkinNetworkConfig = {
      enabled: savedNetwork?.enabled === undefined ? true : Boolean(savedNetwork.enabled),
      preferred: String(savedNetwork?.preferred ?? 'GitCode'),
      sources: Array.isArray(savedNetwork?.sources)
        ? savedNetwork.sources.map(String)
        : ['GitCode', 'gh-proxy', 'ghproxy.net', 'GitHub']
    }
    const log = (message: string) => {
      this._logger.info(message)
      this.state.appendLog(message)
    }

    this.state.setSkinRoots(savedRoots.length ? savedRoots : defaultRoots)
    this.state.setNetwork(network)
    writeConfig(dataRoot, { network })

    this._gameDirectory = new GameDirectoryLoader(dataRoot, (message) => this._logger.debug(message))
    this._applier = new SkinApplier({
      engineRoot,
      dataRoot,
      skinRoots: savedRoots.length ? savedRoots : defaultRoots,
      resolveGameDirectory: () => this._gameDirectory.resolve(),
      log
    })
    this._context = {
      namespace: SkinSwapMain.id,
      logger: this._logger,
      mobxUtils: this._mobxUtils,
      ipc: this._ipc,
      state: this.state
    }
    this._watcher = new SkinSwapWatcher({
      leagueClient: this._leagueClient,
      state: this.state,
      getCatalog: () => this._catalog,
      applySkin: (skinId, targetSkinId, options) =>
        this._ipcHandlers.applySkin(skinId, targetSkinId ?? 0, options),
      dataRoot,
      log
    })
    this._ipcHandlers = new SkinSwapIpcHandlers(
      this._context,
      this._applier,
      this.state,
      this._gameDirectory,
      () => this._catalog,
      () => this._reloadCatalog(),
      this._watcher
    )
  }

  async onInit(): Promise<void> {
    this._reloadCatalog()
    await initWadHashing()
    this.state.setEngineRootPath(this._applier.engineRootPath)
    const status = this._gameDirectory.status()
    this.state.setGameDirectory(status.directory ?? '')
    this.state.setGameDirValid(Boolean(status.exists))

    this._discoverRoots()
    this.state.setReady(true)
    this._mobxUtils.propSync(SkinSwapMain.id, 'state', this.state, [
      'ready',
      'missing',
      'enabled',
      'appliedSkinId',
      'appliedSkinName',
      'gameDirectory',
      'gameDirValid',
      'gameRunning',
      'hookRunning',
      'watchEnabled',
      'watchHint',
      'watchChampionId',
      'autoFallback',
      'overlayEnabled',
      'overlayRunning',
      'championCount',
      'skinCount',
      'skillCount',
      'skinRoots',
      'network',
      'recentLogs',
      'lastError',
      'lastCleanAt'
    ])
    this._ipcHandlers.register()
    this._setupPreviewProxy()
    this._watcher.start()
    if (!this._quitHookInstalled) {
      this._quitHookInstalled = true
      app.on('before-quit', killHook)
    }
    this._logger.info(`skin-swap 已加载，engineRoot=${this._applier.engineRootPath ?? '<none>'}`)
  }

  async onDispose(): Promise<void> {
    this._watcher.stop()
    this._applier.unapply()
    app.off('before-quit', killHook)
  }

  /**
   * 注册 akari 协议 domain `skinimg`（皮肤预览图本地缓存代理），照 HksMain._setupWebProtocol 风格。
   */
  private _setupPreviewProxy(): void {
    try {
      this._protocol.registerDomain(
        'skinimg',
        createSkinImageDomainHandler({
          cacheDir: path.join(this._dataRoot, 'preview-cache'),
          getCatalog: () => this._catalog
        })
      )
    } catch (e) {
      this._logger.warn(`skinimg 协议注册失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  private _discoverRoots(): void {
    const engineRoot = this._applier.engineRootPath
    try {
      const result = discover([...(this._catalog?.bySkin.values() ?? [])], {
        deep: false,
        dataRoot: this._dataRoot,
        skinRoots: this._applier.skinRoots,
        toolsDir: engineRoot ? path.join(engineRoot, 'bin') : undefined,
        assetsDir: engineRoot ? path.join(engineRoot, 'selector_assets') : undefined,
        log: (message) => this.state.appendLog(message)
      })
      if (result.best) {
        this._applier.addSkinRoot(result.best)
        this.state.setSkinRoots(this._applier.skinRoots)
        persistRoots(this._applier.skinRoots, this._dataRoot)
        this._reloadCatalog()
      }
      this.state.appendLog(`皮肤源发现完成：${result.sources.length} 个候选，best=${result.best || '<none>'}`)
    } catch (error) {
      this.state.setLastError(error instanceof Error ? error.message : String(error))
    }
  }

  private _reloadCatalog(): void {
    const engineRoot = this._applier.engineRootPath
    const assetsDir = engineRoot ? path.join(engineRoot, 'selector_assets') : ''
    try {
      this._catalog = loadCatalog(
        [assetsDir, path.join(this._dataRoot, 'selector_assets')],
        this._applier.skinRoots,
        assetsDir
      )
      const records = [...this._catalog.bySkin.values()]
      this.state.setCounts(this._catalog.champions.length, records.length)
      this.state.setMissing(records.filter((record) => !record.hit).map((record) => String(record.id)))
    } catch (error) {
      this._catalog = null
      this.state.setLastError(error instanceof Error ? error.message : String(error))
    }
  }
}
