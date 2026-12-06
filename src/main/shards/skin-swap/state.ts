import { makeAutoObservable } from 'mobx'

import type { SkinSwapStateSnapshot } from '@shared/shards/skin-swap'

export class SkinSwapMainState {
  ready = false
  enabled = true
  appliedSkinId: number | null = null
  pendingSkinId: number | null = null
  gameDirectory = ''
  gameRunning = false
  overlayRunning = false
  skillCount = 0
  skinCount = 0
  championCount = 0
  engineRootPath: string | null = null
  recentLogs: string[] = []
  lastError = ''

  constructor() {
    makeAutoObservable(this)
  }

  setReady(ready: boolean): void {
    this.ready = ready
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
  }

  setAppliedSkinId(skinId: number | null): void {
    this.appliedSkinId = skinId
  }

  setPendingSkinId(skinId: number | null): void {
    this.pendingSkinId = skinId
  }

  setGameDirectory(directory: string): void {
    this.gameDirectory = directory
  }

  setEngineRootPath(root: string | null): void {
    this.engineRootPath = root
  }

  setGameRunning(running: boolean): void {
    this.gameRunning = running
  }

  setOverlayRunning(running: boolean): void {
    this.overlayRunning = running
  }

  setCounts(championCount: number, skinCount: number): void {
    this.championCount = championCount
    this.skinCount = skinCount
  }

  setLastError(message: string): void {
    this.lastError = message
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
      enabled: this.enabled,
      appliedSkinId: this.appliedSkinId,
      gameDirectory: this.gameDirectory,
      gameRunning: this.gameRunning,
      overlayRunning: this.overlayRunning,
      skillCount: this.skillCount,
      skinCount: this.skinCount,
      championCount: this.championCount,
      recentLogs: [...this.recentLogs],
      lastError: this.lastError
    }
  }
}
