// py 版选人联动移植（skin_swap.py _watch_loop），并修复 py 版也存在的兜底冲突：
// 用户已拥有并在客户端选中官方皮肤时，随机兜底会把另一张本地皮肤映射到该槽位，
// 官方皮肤的自带动画资源和被替换的模型混在一起，进游戏就看不到动画/动作。
// 修复规则：官方皮肤选中（selectedSkinId > 0）时兜底跳过；兜底随机皮肤不写记忆表。
import fs from 'node:fs'
import path from 'node:path'

import { championIdOfSkin, type ApplyResult } from '@shared/shards/skin-swap'

import type { SkinCatalog } from './catalog'
import type { LeagueClientMain } from '../league-client'
import type { SkinSwapMainState } from './state'

const PREFERENCES_FILENAME = 'skin-preferences.json'
const WATCH_INTERVAL_MS = 3_000

export interface SkinWatcherOptions {
  leagueClient: LeagueClientMain
  state: SkinSwapMainState
  getCatalog: () => SkinCatalog | null
  applySkin: (
    skinId: number,
    targetSkinId?: number,
    options?: { remember?: boolean }
  ) => Promise<ApplyResult>
  dataRoot: string
  log?: (message: string) => void
}

export class SkinSwapWatcher {
  private _timer: NodeJS.Timeout | null = null
  private _lastChampion = 0
  private _lastSelection = 0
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
      this._lastChampion = 0
      this._lastSelection = 0
      this.start()
    } else {
      this.stop()
      this._options.state.setWatchHint('选人联动已关闭')
    }
    return { enabled, hint: this._options.state.watchHint }
  }

  /** applySkin 成功后记录该英雄使用的皮肤（renderer/手动路径走这条）。 */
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

  private _hint(championId: number, selectedSkinId: number, extra = ''): void {
    const catalog = this._options.getCatalog()
    const championName =
      catalog?.champions.find((champion) => champion.id === championId)?.name ?? ''
    this._options.state.setWatchChampionId(championId)
    this._options.state.setWatchHint(
      `已选 ${championName || championId}` +
        `${selectedSkinId ? `，槽位 ${selectedSkinId % 1000}` : ''}${extra ? `（${extra}）` : ''}`
    )
  }

  private _apply(
    skinId: number,
    targetSkinId: number,
    remember: boolean,
    reason: string
  ): void {
    void this._options
      .applySkin(skinId, targetSkinId, { remember })
      .then((result) => {
        // ipc 层把应用失败折叠成 ok:false 返回，不抛异常，这里补一条日志
        if (!result.ok) {
          this._options.log?.(`${reason}未生效：${result.message}`)
        }
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        this._options.log?.(`${reason}失败：${message}`)
        this._options.state.setWatchHint(`${reason}失败：${message.slice(0, 60)}`)
      })
  }

  private _tick(): void {
    try {
      const data = this._options.leagueClient.data
      const session = data.champSelect.session
      if (data.gameflow.phase !== 'ChampSelect' || !session) {
        this._lastChampion = 0
        this._lastSelection = 0
        this._options.state.setWatchChampionId(0)
        this._options.state.setWatchHint('未进入英雄选择')
        return
      }
      const me = session.myTeam.find((member) => member.cellId === session.localPlayerCellId)
      const championId = me?.championId ?? 0
      if (!championId) {
        this._lastChampion = 0
        this._lastSelection = 0
        this._options.state.setWatchChampionId(0)
        this._options.state.setWatchHint('等待选择英雄')
        return
      }
      // 注意是 selectedSkinId（LCU 当前槽位），不是 skinId
      const selectedSkinId = me?.selectedSkinId ?? 0

      // 换英雄和换皮肤是两件事，必须分开处理（py 版同款注释）：
      // 英雄变了才算换人；英雄没变而皮肤槽位变了，是用户在客户端里主动换皮肤。
      const champChanged = championId !== this._lastChampion
      this._lastChampion = championId

      this._hint(championId, selectedSkinId)
      this._options.log?.(
        `选人联动：championId=${championId} selectedSkinId=${selectedSkinId}` +
          `${champChanged ? '（换英雄）' : ''}`
      )

      // ① 同一英雄内客户端切了皮肤 → 跟客户端走。
      // 官方皮肤是用户自己选的：本地有这张皮肤的包就原样套包，没有就保持官方，
      // 绝不拿别的皮肤覆盖这个槽位（覆盖官方动画资源会丢动画）。
      if (!champChanged && selectedSkinId && selectedSkinId !== this._lastSelection) {
        this._lastSelection = selectedSkinId
        if (this._options.state.appliedSkinId !== selectedSkinId) {
          this._options.log?.(`客户端切换皮肤 -> ${selectedSkinId}`)
          this._apply(selectedSkinId, selectedSkinId, true, '同步客户端皮肤')
        }
        return
      }
      this._lastSelection = selectedSkinId

      // ② 英雄没变不重复套（首次进入选人也不套，等用户挑或走兜底）
      if (!champChanged) {
        return
      }

      const remembered = this._preferences[String(championId)] ?? 0
      if (remembered) {
        if (this._options.state.appliedSkinId === remembered) {
          return
        }
        this._options.log?.(`检测到选人 ${championId} -> 记忆皮肤 ${remembered}`)
        this._apply(remembered, selectedSkinId, true, '记忆皮肤')
        return
      }

      // ③ 无记忆走兜底
      if (!this._options.state.autoFallback) {
        return
      }
      // 已经套着这个英雄的皮肤就别动（可能上一局选的还在生效）
      const appliedNow = this._options.state.appliedSkinId ?? 0
      if (appliedNow && championIdOfSkin(appliedNow) === championId) {
        return
      }
      // 用户在客户端选了官方皮肤（selectedSkinId > 0 说明选的不是原皮）→ 不兜底覆盖，
      // 官方皮肤原样进游戏；只有停在原皮时才随机套本地包。
      if (selectedSkinId > 0) {
        this._hint(championId, selectedSkinId, '客户端已选官方皮肤，自动兜底跳过')
        this._options.log?.(
          `选人 ${championId}：客户端已选官方皮肤 ${selectedSkinId}，兜底跳过避免动画冲突`
        )
        return
      }
      const candidates = [...(this._options.getCatalog()?.bySkin.values() ?? [])].filter(
        (skin) => Math.floor(skin.id / 1000) === championId && skin.hit
      )
      if (!candidates.length) {
        this._options.state.setWatchHint(`${this._options.state.watchHint}（无本地皮肤，自动兜底跳过）`)
        return
      }
      const pick = candidates[Math.floor(Math.random() * candidates.length)]
      // 兜底是程序替用户挑的，不写记忆表（py 版 remember=False 语义）
      this._apply(pick.id, selectedSkinId, false, '自动兜底')
    } catch (error) {
      this._options.log?.(
        `选人联动检查失败：${error instanceof Error ? error.message : String(error)}`
      )
    }
  }
}
