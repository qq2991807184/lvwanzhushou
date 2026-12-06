// py 版选人联动：每 3 秒读一次 LeagueClient 同步状态，自动套用记忆皮肤。
import fs from 'node:fs'
import path from 'node:path'

import type { ApplyResult } from '@shared/shards/skin-swap'

import type { SkinCatalog } from './catalog'
import type { LeagueClientMain } from '../league-client'
import type { SkinSwapMainState } from './state'

const PREFERENCES_FILENAME = 'skin-preferences.json'
const WATCH_INTERVAL_MS = 3_000

export interface SkinWatcherOptions {
  leagueClient: LeagueClientMain
  state: SkinSwapMainState
  getCatalog: () => SkinCatalog | null
  applySkin: (skinId: number, targetSkinId?: number) => Promise<ApplyResult>
  dataRoot: string
  log?: (message: string) => void
}

export class SkinSwapWatcher {
  private _timer: NodeJS.Timeout | null = null
  private _lastKey = ''
  private _preferences: Record<string, number> = {}

  constructor(private readonly _options: SkinWatcherOptions) {
    this._preferences = this._loadPreferences()
  }

  get preferencesPath(): string {
    return path.join(this._options.dataRoot, PREFERENCES_FILENAME)
  }

  start(): void {
    if (!this._options.state.watchEnabled || this._timer) {
      return
    }
    this._timer = setInterval(() => void this._tick(), WATCH_INTERVAL_MS)
    void this._tick()
  }

  stop(): void {
    if (this._timer) {
      clearInterval(this._timer)
      this._timer = null
    }
  }

  setEnabled(enabled: boolean): { enabled: boolean; hint: string } {
    this._options.state.setWatchEnabled(enabled)
    if (enabled) {
      this.start()
    } else {
      this.stop()
      this._options.state.setWatchHint('选人联动已关闭')
    }
    return { enabled, hint: this._options.state.watchHint }
  }

  /** applySkin 成功后记录该英雄使用的皮肤。 */
  remember(championId: number, skinId: number): void {
    if (!championId || !skinId) {
      return
    }
    this._preferences[String(championId)] = skinId
    try {
      fs.mkdirSync(this._options.dataRoot, { recursive: true })
      fs.writeFileSync(this.preferencesPath, JSON.stringify(this._preferences, null, 2), 'utf8')
    } catch (error) {
      this._options.log?.(
        `写入皮肤记忆失败：${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  private _loadPreferences(): Record<string, number> {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.preferencesPath, 'utf8'))
      if (!parsed || typeof parsed !== 'object') {
        return {}
      }
      const result: Record<string, number> = {}
      for (const [key, value] of Object.entries(parsed)) {
        const skinId = Number(value)
        if (Number.isFinite(skinId) && skinId > 0) {
          result[key] = skinId
        }
      }
      return result
    } catch {
      return {}
    }
  }

  private _tick(): void {
    try {
      const data = this._options.leagueClient.data
      const session = data.champSelect.session
      if (data.gameflow.phase !== 'ChampSelect' || !session) {
        this._lastKey = ''
        this._options.state.setWatchChampionId(0)
        this._options.state.setWatchHint('未进入英雄选择')
        return
      }
      const me = session.myTeam.find((member) => member.cellId === session.localPlayerCellId)
      const championId = me?.championId ?? 0
      if (!championId) {
        this._lastKey = ''
        this._options.state.setWatchChampionId(0)
        this._options.state.setWatchHint('等待选择英雄')
        return
      }
      // 注意是 selectedSkinId（LCU 当前槽位），不是 skinId
      const selectedSkinId = me?.selectedSkinId ?? 0
      const key = `${championId}:${selectedSkinId}`
      if (key === this._lastKey) {
        return
      }
      this._lastKey = key

      const catalog = this._options.getCatalog()
      const championName =
        catalog?.champions.find((champion) => champion.id === championId)?.name ?? ''
      this._options.state.setWatchChampionId(championId)
      this._options.state.setWatchHint(
        `已选 ${championName || championId}${selectedSkinId ? `，槽位 ${selectedSkinId % 1000}` : ''}`
      )
      this._options.log?.(`选人联动：championId=${championId} selectedSkinId=${selectedSkinId}`)

      const remembered = this._preferences[String(championId)] ?? 0
      if (remembered) {
        void this._options.applySkin(remembered, selectedSkinId)
        return
      }
      if (!this._options.state.autoFallback) {
        return
      }
      const candidates = [...(catalog?.bySkin.values() ?? [])].filter(
        (skin) => Math.floor(skin.id / 1000) === championId && skin.hit
      )
      if (!candidates.length) {
        this._options.state.setWatchHint(`${this._options.state.watchHint}（无本地皮肤，自动兜底跳过）`)
        return
      }
      const pick = candidates[Math.floor(Math.random() * candidates.length)]
      void this._options.applySkin(pick.id, selectedSkinId)
    } catch (error) {
      this._options.log?.(
        `选人联动检查失败：${error instanceof Error ? error.message : String(error)}`
      )
    }
  }
}
