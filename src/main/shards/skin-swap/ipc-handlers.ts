import {
  SKIN_ROLE_LABELS,
  championIdOfSkin,
  type ApplyResult,
  type ChampionRecord,
  type CleanExecuteOptions,
  type CleanExecuteResult,
  type CleanScanResult,
  type GameDirectoryInfo,
  type SkinDiscoverResult,
  type SkinNetworkConfig,
  type SkinRecord as SharedSkinRecord,
  type SkinRoleOption,
  type SkinSwapStateSnapshot
} from '@shared/shards/skin-swap'
import fs from 'node:fs'
import path from 'node:path'

import type { SkinApplier } from './applier'
import type { SkinCatalog, SkinRecord } from './catalog'
import type { SkinSwapMainContext } from './context'
import {
  discover,
  downloadMissing,
  persistRoots,
  useZip,
  writeConfig
} from './discover'
import { executeClean, scanCleanTargets } from './cleaner'
import type { GameDirectoryLoader } from './game-directory'
import { checkGameRunning } from './modtools'
import { championIconUrl, skinPreviewUrl } from './preview-proxy'
import type { SkinSwapMainState } from './state'
import type { SkinSwapWatcher } from './watcher'

type CatalogProvider = () => SkinCatalog | null
type RefreshFn = () => void

export class SkinSwapIpcHandlers {
  constructor(
    private readonly _context: SkinSwapMainContext,
    private readonly _applier: SkinApplier,
    private readonly _state: SkinSwapMainState,
    private readonly _gameDirectory: GameDirectoryLoader,
    private readonly _getCatalog: CatalogProvider,
    private readonly _refresh: RefreshFn,
    private readonly _watcher: SkinSwapWatcher
  ) {}

  register(): void {
    const { ipc, namespace } = this._context

    ipc.onCall(namespace, 'getState', () => this._getState())
    ipc.onCall(namespace, 'getLogs', () => [...this._state.recentLogs])
    ipc.onCall(namespace, 'clearLog', () => {
      this._state.clearLogs()
    })

    ipc.onCall(
      namespace,
      'applySkin',
      async (
        _,
        skinId: number,
        targetSkinId = 0,
        options?: { remember?: boolean }
      ) => {
        return this.applySkin(Number(skinId) || 0, Number(targetSkinId) || 0, options)
      }
    )
    ipc.onCall(namespace, 'unapply', () => {
      const result = this._applier.unapply()
      this._state.setAppliedSkinId(null)
      this._state.setAppliedSkinName('')
      this._state.setHookRunning(false)
      this._state.setOverlayRunning(false)
      this._state.setPendingSkinId(null)
      return result
    })
    ipc.onCall(namespace, 'refresh', () => {
      this._refresh()
      return this._getState()
    })

    ipc.onCall(namespace, 'getChampions', () => this._getChampions())
    ipc.onCall(namespace, 'getSkins', (_, championId?: number) => {
      return this._getSkins(championId ? Number(championId) : undefined)
    })
    ipc.onCall(namespace, 'getRoles', () => this._getRoles())
    ipc.onCall(namespace, 'getStats', () => this._getStats())

    ipc.onCall(namespace, 'discover', (__, deep?: boolean) => this._discover(Boolean(deep)))
    ipc.onCall(namespace, 'setRoots', (_, roots: string[]) => this._setRoots(roots))
    ipc.onCall(namespace, 'useZip', (_, zipPath: string) => this._useZip(String(zipPath ?? '')))
    ipc.onCall(namespace, 'setNetwork', (_, patch: Partial<SkinNetworkConfig>) => {
      return this._setNetwork(patch ?? {})
    })

    // 三个开关都返回完整快照：渲染层把返回值 normalizeState 后直接整包替换 state，
    // 之前返回零散字段导致 UI 要等下一轮轮询才更新，开关看起来「反应慢」
    ipc.onCall(namespace, 'watchToggle', (_, enabled: boolean) => {
      this._watcher.setEnabled(Boolean(enabled))
      return this._state.snapshot()
    })
    ipc.onCall(namespace, 'setAutoFallback', (_, enabled: boolean) => {
      this._state.setAutoFallback(Boolean(enabled))
      return this._state.snapshot()
    })
    ipc.onCall(namespace, 'setOverlayEnabled', (_, enabled: boolean) => {
      this._state.setOverlayEnabled(Boolean(enabled))
      return this._state.snapshot()
    })

    ipc.onCall(namespace, 'detectGameDirectory', () => {
      const status = this._gameDirectory.detect()
      this._state.setGameDirectory(status.directory ?? '')
      return this._toGameDirectoryInfo(status)
    })
    ipc.onCall(namespace, 'setGameDirectory', (_, directory: string) => {
      const status = this._gameDirectory.setManualDirectory(String(directory ?? ''))
      this._state.setGameDirectory(status.directory ?? '')
      return this._toGameDirectoryInfo(status)
    })
    ipc.onCall(namespace, 'isGameRunning', () => checkGameRunning().running)
    ipc.onCall(namespace, 'setEnabled', (_, enabled: boolean) => {
      this._state.setEnabled(Boolean(enabled))
      return this._getState()
    })

    // 预览图统一入口：UI 只拼 akari://skinimg 本地缓存代理 URL，未来换协议不用改 UI
    ipc.onCall(namespace, 'getPreviewUrl', (_, skinId: number) => skinPreviewUrl(Number(skinId) || 0))
    ipc.onCall(namespace, 'getChampionIconUrl', (_, championId: number) =>
      championIconUrl(Number(championId) || 0)
    )

    ipc.onCall(namespace, 'scanClean', () => this._scanClean())
    ipc.onCall(namespace, 'executeClean', (_, options: CleanExecuteOptions) =>
      this._executeClean(options)
    )
  }

  private _log(message: string): void {
    this._context.logger.info(message)
    this._state.appendLog(message)
  }

  private _getState(): SkinSwapStateSnapshot {
    this._state.setGameRunning(checkGameRunning().running)
    this._state.setOverlayRunning(this._applier.overlayRunning)
    const status = this._gameDirectory.status()
    if (status.directory && !this._state.gameDirectory) {
      this._state.setGameDirectory(status.directory)
    }
    this._state.setGameDirValid(Boolean(status.exists))
    const records = [...(this._getCatalog()?.bySkin.values() ?? [])]
    this._state.setCounts(
      this._getCatalog()?.champions.length ?? 0,
      records.length
    )
    this._state.setMissing(records.filter((record) => !record.hit).map((record) => String(record.id)))
    return this._state.snapshot()
  }

  /**
   * options.remember：成功后是否写入英雄记忆表（默认 true）。
   * 选人联动的「自动兜底」传 false——程序替用户随机挑的皮肤不该占记忆位。
   */
  async applySkin(
    skinId: number,
    targetSkinId = 0,
    options?: { remember?: boolean }
  ): Promise<ApplyResult> {
    if (!this._state.enabled) {
      return { ok: false, message: '换肤功能已关闭' }
    }
    const record = this._getCatalog()?.bySkin.get(skinId)
    if (!record) {
      return { ok: false, message: `未找到皮肤 ${skinId}` }
    }
    this._state.setPendingSkinId(skinId)
    this._state.setLastError('')
    try {
      if (!record.hit) {
        const roots = this._applier.skinRoots
        const localPath = await downloadMissing(
          record,
          roots,
          this._applier.dataRoot,
          this._state.network,
          (message) => this._log(message)
        )
        if (localPath) {
          record.hit = true
          this._applier.setSkinRoots(roots)
          this._state.setSkinRoots(roots)
          persistRoots(roots, this._applier.dataRoot)
        }
      }
      const result = await this._applier.apply(record, targetSkinId)
      this._state.setAppliedSkinId(skinId)
      this._state.setAppliedSkinName(record.nameZh || record.name)
      this._state.setHookRunning(result.ok && this._applier.overlayRunning)
      this._state.setOverlayRunning(this._applier.overlayRunning)
      if (options?.remember !== false) {
        this._watcher.remember(championIdOfSkin(skinId), skinId)
      }
      return result
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this._state.setLastError(message)
      this._context.logger.warn(`[skin-swap] applySkin failed: ${message}`)
      this._state.appendLog(`换肤失败：${message}`)
      return { ok: false, skinId, message }
    } finally {
      this._state.setPendingSkinId(null)
    }
  }

  private _getChampions(): ChampionRecord[] {
    const catalog = this._getCatalog()
    if (!catalog) {
      return []
    }
    return catalog.champions
      .map((champion) => ({
        id: champion.id,
        name: champion.name,
        title: champion.title,
        slug: champion.slug,
        initials: champion.initials,
        search: champion.search,
        roles: champion.roles,
        icon: champion.icon,
        skinCount: champion.skinCount,
        skinIds: champion.skinIds,
        alias: champion.alias
      }))
      .sort((a, b) => b.skinCount - a.skinCount)
  }

  private _getSkins(championId?: number): SharedSkinRecord[] {
    const catalog = this._getCatalog()
    if (!catalog) {
      return []
    }
    const records: SkinRecord[] = championId
      ? (catalog.champions.find((item) => item.id === championId)?.skins ??
        [...catalog.bySkin.values()].filter((item) => championIdOfSkin(item.id) === championId))
      : [...catalog.bySkin.values()]
    return records.map((skin) => ({
      id: skin.id,
      name: skin.name,
      nameZh: skin.nameZh,
      championId: championIdOfSkin(skin.id),
      championName: catalog.championInfo.get(skin.championId)?.name ?? '',
      alias: catalog.championInfo.get(skin.championId)?.enId ?? '',
      slug: catalog.championInfo.get(skin.championId)?.enId ?? '',
      baseSkinId: skin.baseSkinId || undefined,
      relativePath: skin.relativePath,
      image: skin.image,
      author: skin.author,
      version: skin.version,
      chroma: skin.chroma,
      chromaColor: skin.chromaColor,
      hit: skin.hit
    }))
  }

  private _getRoles(): SkinRoleOption[] {
    const catalog = this._getCatalog()
    const keys = new Set<string>()
    for (const champion of catalog?.champions ?? []) {
      for (const role of champion.roles) {
        keys.add(role)
      }
    }
    return [...keys].map((key) => ({ key, label: SKIN_ROLE_LABELS[key] ?? key }))
  }

  private _getStats(): { championCount: number; skinCount: number; ownedCount: number } {
    const catalog = this._getCatalog()
    const records = [...(catalog?.bySkin.values() ?? [])]
    return {
      championCount: catalog?.champions.length ?? 0,
      skinCount: records.length,
      ownedCount: records.filter((record) => record.hit).length
    }
  }

  private _discover(deep: boolean): SkinDiscoverResult {
    const engineRoot = this._applier.engineRootPath
    return discover([...(this._getCatalog()?.bySkin.values() ?? [])], {
      deep,
      dataRoot: this._applier.dataRoot,
      skinRoots: this._applier.skinRoots,
      toolsDir: engineRoot ? path.join(engineRoot, 'bin') : undefined,
      assetsDir: engineRoot ? path.join(engineRoot, 'selector_assets') : undefined,
      log: (message) => this._log(message)
    })
  }

  private _setRoots(roots: string[]): { valid: boolean; message: string } {
    const normalized = (Array.isArray(roots) ? roots : [])
      .map((root) => String(root).trim())
      .filter(Boolean)
      .filter((root) => fs.existsSync(root))
    if (!normalized.length) {
      return { valid: false, message: '没有可用的皮肤目录' }
    }
    this._applier.setSkinRoots(normalized)
    this._state.setSkinRoots(normalized)
    persistRoots(normalized, this._applier.dataRoot)
    this._refresh()
    return { valid: true, message: `已设置 ${normalized.length} 个皮肤目录` }
  }

  private async _useZip(zipPath: string): Promise<{ ok: boolean; message: string }> {
    const result = await useZip(zipPath, this._applier.dataRoot, (message) => this._log(message))
    if (result.ok && result.root) {
      const roots = this._applier.skinRoots
      if (!roots.includes(result.root)) {
        roots.push(result.root)
      }
      this._applier.setSkinRoots(roots)
      this._state.setSkinRoots(roots)
      persistRoots(roots, this._applier.dataRoot)
      this._refresh()
    }
    return { ok: result.ok, message: result.message }
  }

  private _setNetwork(patch: Partial<SkinNetworkConfig>): SkinNetworkConfig {
    const current = this._state.network
    const next: SkinNetworkConfig = {
      enabled: patch.enabled === undefined ? current.enabled : Boolean(patch.enabled),
      preferred: patch.preferred === undefined ? current.preferred : String(patch.preferred),
      sources: Array.isArray(patch.sources) ? patch.sources.map(String) : [...current.sources]
    }
    this._state.setNetwork(next)
    writeConfig(this._applier.dataRoot, { network: next })
    return next
  }

  private _toGameDirectoryInfo(status: {
    directory: string | null
    source: string | null
    exists: boolean
  }): GameDirectoryInfo {
    return {
      directory: status.directory ?? '',
      source: status.source ?? '',
      valid: status.exists
    }
  }

  private async _scanClean(): Promise<CleanScanResult> {
    const status = this._gameDirectory.status()
    if (!status.directory) {
      return {
        gameDirectory: '',
        hijackDlls: [],
        safeItems: [],
        resetItems: [],
        aceDirs: [],
        totalSize: 0
      }
    }
    return scanCleanTargets(status.directory)
  }

  private async _executeClean(options: CleanExecuteOptions): Promise<CleanExecuteResult> {
    const status = this._gameDirectory.status()
    if (!status.directory) {
      return {
        removed: 0,
        removedSize: 0,
        failed: ['未找到游戏目录，请先在设置里定位游戏目录'],
        logs: ['未找到游戏目录，请先在设置里定位游戏目录']
      }
    }
    const result = await executeClean(status.directory, {
      cleanHijackDlls: options?.cleanHijackDlls === true,
      hijackPaths: Array.isArray(options?.hijackPaths)
        ? options.hijackPaths.map((p) => String(p))
        : undefined,
      cleanSafeItems: options?.cleanSafeItems === true,
      cleanResetItems: options?.cleanResetItems === true,
      cleanAceDirs: options?.cleanAceDirs === true
    })
    this._state.setLastCleanAt(Date.now())
    for (const line of result.logs) {
      this._log(`[clean] ${line}`)
    }
    return result
  }
}
