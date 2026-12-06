import { Dep, IAkariShardInitDispose, Shard } from '@shared/akari-shard'
import {
  SKIN_SWAP_MAIN_NAMESPACE,
  SKIN_SWAP_RENDERER_NAMESPACE,
  type ApplyResult,
  type GameDirectoryInfo,
  type SkinDiscoverResult,
  type SkinNetworkConfig,
  type SkinRoleOption,
  type SkinSwapStateSnapshot
} from '@shared/shards/skin-swap'

import { AkariIpcRenderer } from '../ipc'
import {
  normalizeApplyResult,
  normalizeBoolean,
  normalizeChampions,
  normalizeDiscover,
  normalizeGameDirectoryInfo,
  normalizeLogs,
  normalizeRoles,
  normalizeSkins,
  normalizeState,
  normalizeStats,
  type SkinSwapStats,
  type UiChampion,
  type UiSkin
} from './types'

export * from './types'

/**
 * 渲染层换肤桥接。大体积皮肤索引只在主进程读取，这里只拿精简后的列表。
 */
@Shard(SkinSwapRenderer.id)
export class SkinSwapRenderer implements IAkariShardInitDispose {
  static id = SKIN_SWAP_RENDERER_NAMESPACE

  private readonly _ipc: AkariIpcRenderer

  constructor(@Dep(AkariIpcRenderer) ipc: AkariIpcRenderer) {
    this._ipc = ipc
  }

  async onInit() {}

  async onDispose() {}

  async getState(): Promise<SkinSwapStateSnapshot> {
    return normalizeState(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'getState'))
  }

  async applySkin(skinId: number): Promise<ApplyResult> {
    return normalizeApplyResult(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'applySkin', skinId)
    )
  }

  async unapply(): Promise<ApplyResult> {
    return normalizeApplyResult(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'unapply'))
  }

  async refresh(): Promise<SkinSwapStateSnapshot> {
    return normalizeState(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'refresh'))
  }

  async getChampions(): Promise<UiChampion[]> {
    return normalizeChampions(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'getChampions'))
  }

  async getSkins(championId?: number): Promise<UiSkin[]> {
    return normalizeSkins(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'getSkins', championId)
    )
  }

  async getRoles(): Promise<SkinRoleOption[]> {
    return normalizeRoles(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'getRoles'))
  }

  async discover(deep = false): Promise<SkinDiscoverResult> {
    return normalizeDiscover(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'discover', deep)
    )
  }

  async setRoots(roots: string[]): Promise<SkinSwapStateSnapshot> {
    return normalizeState(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'setRoots', roots)
    )
  }

  async useZip(path: string): Promise<SkinSwapStateSnapshot> {
    return normalizeState(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'useZip', path)
    )
  }

  async setNetwork(config: SkinNetworkConfig): Promise<SkinSwapStateSnapshot> {
    return normalizeState(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'setNetwork', config)
    )
  }

  async watchToggle(enabled: boolean): Promise<SkinSwapStateSnapshot> {
    return normalizeState(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'watchToggle', enabled)
    )
  }

  async setAutoFallback(enabled: boolean): Promise<SkinSwapStateSnapshot> {
    return normalizeState(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'setAutoFallback', enabled)
    )
  }

  async setOverlayEnabled(enabled: boolean): Promise<SkinSwapStateSnapshot> {
    return normalizeState(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'setOverlayEnabled', enabled)
    )
  }

  async clearLog(): Promise<boolean> {
    return normalizeBoolean(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'clearLog'))
  }

  async getStats(): Promise<SkinSwapStats> {
    return normalizeStats(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'getStats'))
  }

  async detectGameDirectory(): Promise<GameDirectoryInfo> {
    return normalizeGameDirectoryInfo(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'detectGameDirectory')
    )
  }

  async setGameDirectory(directory: string): Promise<GameDirectoryInfo> {
    return normalizeGameDirectoryInfo(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'setGameDirectory', directory)
    )
  }

  async getLogs(): Promise<string[]> {
    return normalizeLogs(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'getLogs'))
  }

  async isGameRunning(): Promise<boolean> {
    return normalizeBoolean(await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'isGameRunning'))
  }

  /** 总开关；主进程若尚未实现该方法，UI 会给出提示而不改变本地状态 */
  async setEnabled(enabled: boolean): Promise<SkinSwapStateSnapshot> {
    return normalizeState(
      await this._ipc.call(SKIN_SWAP_MAIN_NAMESPACE, 'setEnabled', enabled)
    )
  }
}
