import { IAkariShardInitDispose, Shard } from '@shared/akari-shard'
import { app } from 'electron'
import path from 'node:path'

import { AkariIpcMain } from '../ipc'
import { AkariLogger, LoggerFactoryMain } from '../logger-factory'
import { MobxUtilsMain } from '../mobx-utils'
import { SkinApplier, resolveDataRoot, resolveEngineRoot } from './applier'
import { loadCatalog, type SkinCatalog } from './catalog'
import {
  SKIN_SWAP_MAIN_NAMESPACE,
  type SkinSwapMainContext
} from './context'
import { GameDirectoryLoader } from './game-directory'
import { SkinSwapIpcHandlers } from './ipc-handlers'
import { killHook } from './modtools'
import { SkinSwapMainState } from './state'
import { initWadHashing } from './wad'

@Shard(SkinSwapMain.id)
export class SkinSwapMain implements IAkariShardInitDispose {
  static id = SKIN_SWAP_MAIN_NAMESPACE

  public readonly state = new SkinSwapMainState()

  private readonly _logger: AkariLogger
  private readonly _context: SkinSwapMainContext
  private readonly _ipcHandlers: SkinSwapIpcHandlers
  private readonly _gameDirectory: GameDirectoryLoader
  private readonly _applier: SkinApplier
  private _catalog: SkinCatalog | null = null
  private _quitHookInstalled = false

  constructor(
    loggerFactory: LoggerFactoryMain,
    private readonly _mobxUtils: MobxUtilsMain,
    private readonly _ipc: AkariIpcMain
  ) {
    this._logger = loggerFactory.create(SkinSwapMain.id)
    const engineRoot = resolveEngineRoot()
    const dataRoot = resolveDataRoot()
    const log = (message: string) => {
      this._logger.info(message)
      this.state.appendLog(message)
    }

    this._gameDirectory = new GameDirectoryLoader(dataRoot, (message) => this._logger.debug(message))
    this._applier = new SkinApplier({
      engineRoot,
      dataRoot,
      skinRoots: [path.join(dataRoot, 'skins'), ...(engineRoot ? [path.join(engineRoot, 'skins')] : [])],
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
    this._ipcHandlers = new SkinSwapIpcHandlers(
      this._context,
      this._applier,
      this.state,
      this._gameDirectory,
      () => this._catalog,
      () => this._reloadCatalog()
    )
  }

  async onInit(): Promise<void> {
    this._reloadCatalog()
    await initWadHashing()
    this.state.setEngineRootPath(this._applier.engineRootPath)
    const status = this._gameDirectory.status()
    this.state.setGameDirectory(status.directory ?? '')
    this.state.setReady(true)
    this._mobxUtils.propSync(SkinSwapMain.id, 'state', this.state, [
      'ready',
      'enabled',
      'appliedSkinId',
      'gameDirectory',
      'gameRunning',
      'overlayRunning',
      'championCount',
      'skinCount',
      'recentLogs',
      'lastError'
    ])
    this._ipcHandlers.register()
    if (!this._quitHookInstalled) {
      this._quitHookInstalled = true
      app.on('before-quit', killHook)
    }
    this._logger.info(`skin-swap 已加载，engineRoot=${this._applier.engineRootPath ?? '<none>'}`)
  }

  async onDispose(): Promise<void> {
    this._applier.unapply()
    app.off('before-quit', killHook)
  }

  private _reloadCatalog(): void {
    const engineRoot = this._applier.engineRootPath
    const assetsDir = engineRoot ? path.join(engineRoot, 'selector_assets') : ''
    try {
      this._catalog = loadCatalog([assetsDir], [], assetsDir)
      this.state.setCounts(
        this._catalog.champions.length,
        this._catalog.bySkin.size
      )
    } catch (error) {
      this._catalog = null
      this.state.setLastError(error instanceof Error ? error.message : String(error))
    }
  }
}
