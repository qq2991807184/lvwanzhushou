import {
  championIdOfSkin,
  type ApplyResult,
  type ChampionRecord,
  type GameDirectoryInfo,
  type SkinRecord as SharedSkinRecord
} from '@shared/shards/skin-swap'

import type { SkinApplier } from './applier'
import type { SkinCatalog, SkinRecord } from './catalog'
import type { SkinSwapMainContext } from './context'
import type { GameDirectoryLoader } from './game-directory'
import { checkGameRunning } from './modtools'
import type { SkinSwapMainState } from './state'

type CatalogProvider = () => SkinCatalog | null
type RefreshFn = () => void

export class SkinSwapIpcHandlers {
  constructor(
    private readonly _context: SkinSwapMainContext,
    private readonly _applier: SkinApplier,
    private readonly _state: SkinSwapMainState,
    private readonly _gameDirectory: GameDirectoryLoader,
    private readonly _getCatalog: CatalogProvider,
    private readonly _refresh: RefreshFn
  ) {}

  register(): void {
    const { ipc, namespace } = this._context

    ipc.onCall(namespace, 'getState', () => this._getState())

    ipc.onCall(namespace, 'applySkin', async (_, skinId: number, targetSkinId = 0) => {
      return this._applySkin(Number(skinId) || 0, Number(targetSkinId) || 0)
    })

    ipc.onCall(namespace, 'unapply', () => {
      const result = this._applier.unapply()
      this._state.setAppliedSkinId(null)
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

    ipc.onCall(namespace, 'getLogs', () => [...this._state.recentLogs])

    ipc.onCall(namespace, 'isGameRunning', () => checkGameRunning().running)

    ipc.onCall(namespace, 'setEnabled', (_, enabled: boolean) => {
      this._state.setEnabled(Boolean(enabled))
      return this._getState()
    })
  }

  private _getState() {
    this._state.setGameRunning(checkGameRunning().running)
    this._state.setOverlayRunning(this._applier.overlayRunning)
    const status = this._gameDirectory.status()
    if (status.directory && !this._state.gameDirectory) {
      this._state.setGameDirectory(status.directory)
    }
    return this._state.snapshot()
  }

  private async _applySkin(skinId: number, targetSkinId: number): Promise<ApplyResult> {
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
      const result = await this._applier.apply(record, targetSkinId)
      this._state.setAppliedSkinId(skinId)
      this._state.setOverlayRunning(this._applier.overlayRunning)
      return result
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this._state.setLastError(message)
      this._context.logger.warn(`[skin-swap] applySkin failed: ${message}`)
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
    return catalog.champions.map((champion) => ({
      id: champion.id,
      name: champion.name,
      alias: champion.name.toLowerCase().replace(/[^a-z0-9]/g, ''),
      icon: catalog.championInfo.get(champion.id)?.iconUrl ?? '',
      skinIds: champion.skins.map((skin) => skin.id)
    }))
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
      championId: championIdOfSkin(skin.id),
      championName: catalog.championNames[String(skin.championId)] ?? '',
      alias: catalog.championInfo.get(skin.championId)?.enId ?? '',
      slug: catalog.championInfo.get(skin.championId)?.enId ?? '',
      baseSkinId: skin.baseSkinId || undefined,
      relativePath: skin.relativePath,
      image: skin.image,
      author: skin.author,
      version: skin.version,
      chroma: skin.chroma ? [skin.chromaColor].filter(Boolean) : []
    }))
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
}
