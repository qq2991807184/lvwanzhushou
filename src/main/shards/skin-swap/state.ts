import { makeAutoObservable } from 'mobx'

import type {
  SkinNetworkConfig,
  SkinSwapStateSnapshot
} from '@shared/shards/skin-swap'

const DEFAULT_NETWORK: SkinNetworkConfig = {
  enabled: true,
  preferred: 'GitCode',
  sources: ['GitCode', 'gh-proxy', 'ghproxy.net', 'GitHub']
}

export class SkinSwapMainState {
  ready = false
  missing: string[] = []
  enabled = true
  appliedSkinId: number | null = null
  appliedSkinName = ''
  pendingSkinId: number | null = null
  gameDirectory = ''
  gameDirValid = false
  gameRunning = false
  hookRunning = false
  watchEnabled = true
  watchHint = ''
  watchChampionId = 0
  autoFallback = true
  overlayEnabled = true
  overlayRunning = false
  skillCount = 0
  skinCount = 0
  championCount = 0
  engineRootPath: string | null = null
  skinRoots: string[] = []
  network: SkinNetworkConfig = { ...DEFAULT_NETWORK, sources: [...DEFAULT_NETWORK.sources] }
  recentLogs: string[] = []
  lastError = ''
  /** 上次执行残留清理的时间戳（新增字段置于末尾，保持 snapshot 兼容） */
  lastCleanAt: number | null = null

  constructor() {
    makeAutoObservable(this)
  }

  setReady(ready: boolean): void {
    this.ready = ready
  }

  setMissing(missing: string[]): void {
    this.missing = [...missing]
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
  }

  setAppliedSkinId(skinId: number | null): void {
    this.appliedSkinId = skinId
  }

  setAppliedSkinName(name: string): void {
    this.appliedSkinName = name
  }

  setPendingSkinId(skinId: number | null): void {
    this.pendingSkinId = skinId
  }

  setGameDirectory(directory: string): void {
    this.gameDirectory = directory
  }

  setGameDirValid(valid: boolean): void {
    this.gameDirValid = valid
  }

  setEngineRootPath(root: string | null): void {
    this.engineRootPath = root
  }

  setGameRunning(running: boolean): void {
    this.gameRunning = running
  }

  setHookRunning(running: boolean): void {
    this.hookRunning = running
  }

  setWatchEnabled(enabled: boolean): void {
    this.watchEnabled = enabled
  }

  setWatchHint(hint: string): void {
    this.watchHint = hint
  }

  setWatchChampionId(championId: number): void {
    this.watchChampionId = championId
  }

  setAutoFallback(enabled: boolean): void {
    this.autoFallback = enabled
  }

  setOverlayEnabled(enabled: boolean): void {
    this.overlayEnabled = enabled
  }

  setOverlayRunning(running: boolean): void {
    this.overlayRunning = running
  }

  setCounts(championCount: number, skinCount: number): void {
    this.championCount = championCount
    this.skinCount = skinCount
  }

  setSkinRoots(roots: string[]): void {
    this.skinRoots = [...roots]
  }

  setNetwork(network: SkinNetworkConfig): void {
    this.network = { ...network, sources: [...network.sources] }
  }

  setLastError(message: string): void {
    this.lastError = message
  }

  setLastCleanAt(timestamp: number | null): void {
    this.lastCleanAt = timestamp
  }

  clearLogs(): void {
    this.recentLogs = []
  }

  appendLog(message: string): void {
    const line = `[${new Date().toLocaleTimeString()}] ${message}`
    const logs = [...this.recentLogs, line]
    if (logs.length > 40) {
      logs.splice(0, logs.length - 40)
    }
    this.recentLogs = logs
  }

  snapshot(): SkinSwapStateSnapshot {
    return {
      ready: this.ready,
      missing: [...this.missing],
      enabled: this.enabled,
      appliedSkinId: this.appliedSkinId,
      appliedSkinName: this.appliedSkinName,
      gameDirectory: this.gameDirectory,
      gameDirValid: this.gameDirValid,
      gameRunning: this.gameRunning,
      hookRunning: this.hookRunning,
      watchEnabled: this.watchEnabled,
      watchHint: this.watchHint,
      watchChampionId: this.watchChampionId,
      autoFallback: this.autoFallback,
      overlayEnabled: this.overlayEnabled,
      overlayRunning: this.overlayRunning,
      skillCount: this.skillCount,
      skinCount: this.skinCount,
      championCount: this.championCount,
      skinRoots: [...this.skinRoots],
      network: { ...this.network, sources: [...this.network.sources] },
      recentLogs: [...this.recentLogs],
      lastError: this.lastError,
      lastCleanAt: this.lastCleanAt
    }
  }
}
