// 选人联动行为钉：官方皮肤不兜底覆盖、同英雄切皮肤跟客户端、兜底不写记忆表
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ApplyResult, SkinSwapStateSnapshot } from '@shared/shards/skin-swap'

import { SkinSwapWatcher, type SkinWatcherOptions } from './watcher'
import type { SkinCatalog } from './catalog'
import type { LeagueClientMain } from '../league-client'
import type { SkinSwapMainState } from './state'

const okResult = (skinId: number): ApplyResult => ({ ok: true, skinId, message: '已应用' })

// 每个用例独立临时目录，避免 remember() 把记忆表写进真实文件互相污染
const tempDirs: string[] = []
afterEach(() => {
  while (tempDirs.length) {
    rmSync(tempDirs.pop() as string, { recursive: true, force: true })
  }
})

function makeDataRoot(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'skin-watcher-test-'))
  tempDirs.push(dir)
  return dir
}

function makeState(overrides: Partial<SkinSwapStateSnapshot> = {}): SkinSwapMainState {
  const state = {
    watchEnabled: true,
    watchHint: '',
    watchChampionId: 0,
    autoFallback: true,
    appliedSkinId: null as number | null,
    setWatchHint(hint: string) {
      state.watchHint = hint
    },
    setWatchChampionId(id: number) {
      state.watchChampionId = id
    },
    setWatchEnabled() {}
  }
  return Object.assign(state, overrides) as unknown as SkinSwapMainState
}

function makeLeagueClient(session: {
  championId: number
  selectedSkinId: number
} | null): LeagueClientMain {
  return {
    data: {
      gameflow: { phase: session ? 'ChampSelect' : 'None' },
      champSelect: {
        session: session
          ? {
              localPlayerCellId: 1,
              myTeam: [
                {
                  cellId: 1,
                  championId: session.championId,
                  selectedSkinId: session.selectedSkinId
                }
              ]
            }
          : null
      }
    }
  } as unknown as LeagueClientMain
}

function makeCatalog(skinIds: number[]): SkinCatalog {
  return {
    champions: [{ id: 22, name: '亚索' }],
    bySkin: new Map(
      skinIds.map((id) => [id, { id, hit: true, name: `skin${id}`, nameZh: `皮肤${id}` }])
    )
  } as unknown as SkinCatalog
}

type ApplySpy = (
  skinId: number,
  targetSkinId?: number,
  options?: { remember?: boolean }
) => Promise<ApplyResult>

function makeOptions(
  leagueClient: LeagueClientMain,
  state: SkinSwapMainState,
  applySpy: ApplySpy
): SkinWatcherOptions {
  return {
    leagueClient,
    state,
    getCatalog: () => makeCatalog([22001, 22002]),
    applySkin: applySpy,
    dataRoot: makeDataRoot()
  }
}

function tickOnce(options: SkinWatcherOptions): void {
  const watcher = new SkinSwapWatcher(options)
  // 直接调私有 _tick：构造函数不 start，避免定时器
  ;(watcher as unknown as { _tick: () => void })._tick()
}

describe('SkinSwapWatcher 选人联动', () => {
  it('英雄切换且客户端选中官方皮肤（selectedSkinId>0）时，无记忆则兜底跳过', () => {
    const apply = vi.fn(async (_skinId: number = 0, _targetSkinId = 0, _options?: { remember?: boolean }) => okResult(0))
    const state = makeState()
    const options = makeOptions(makeLeagueClient({ championId: 22, selectedSkinId: 22005 }), state, apply)
    tickOnce(options)
    expect(apply).not.toHaveBeenCalled()
    expect(state.watchHint).toContain('官方皮肤')
  })

  it('英雄切换、无记忆、客户端停在原皮时兜底随机套本地包，且不写记忆（remember=false）', () => {
    const apply = vi.fn(async (skinId: number, _targetSkinId = 0, _options?: { remember?: boolean }) => okResult(skinId))
    const state = makeState()
    const options = makeOptions(makeLeagueClient({ championId: 22, selectedSkinId: 0 }), state, apply)
    tickOnce(options)
    expect(apply).toHaveBeenCalledTimes(1)
    const [skinId, targetSkinId, optionsArg] = apply.mock.calls[0]
    expect(Math.floor(Number(skinId) / 1000)).toBe(22)
    expect(targetSkinId).toBe(0)
    expect(optionsArg).toEqual({ remember: false })
  })

  it('同一英雄内客户端切换皮肤 → 跟客户端：apply(selected, selected) 且写记忆', () => {
    const apply = vi.fn(async (skinId: number, _targetSkinId = 0, _options?: { remember?: boolean }) => okResult(skinId))
    const state = makeState({ appliedSkinId: 22001 })
    const options = makeOptions(makeLeagueClient({ championId: 22, selectedSkinId: 22001 }), state, apply)
    const watcher = new SkinSwapWatcher(options)
    const tick = (watcher as unknown as { _tick: () => void })._tick.bind(watcher)
    // 第一次：进入选人，原皮
    tick()
    expect(apply).not.toHaveBeenCalled()
    return Promise.resolve().then(() => {
      // 模拟下一轮：同一英雄切到 22002 —— 但 _tick 每次新建 leagueClient 快照，
      // 这里用同一个 watcher 与同一个 client 对象，改其返回值
      const client = options.leagueClient as unknown as {
        data: { champSelect: { session: { myTeam: Array<{ selectedSkinId: number }> } } }
      }
      client.data.champSelect.session.myTeam[0].selectedSkinId = 22002
      tick()
      expect(apply).toHaveBeenCalledTimes(1)
      const [skinId, targetSkinId, optionsArg] = apply.mock.calls[0]
      expect(skinId).toBe(22002)
      expect(targetSkinId).toBe(22002)
      expect(optionsArg).toEqual({ remember: true })
    })
  })

  it('英雄切换有记忆皮肤 → 套记忆皮肤，槽位对齐客户端选中值', () => {
    const apply = vi.fn(async (skinId: number, _targetSkinId = 0, _options?: { remember?: boolean }) => okResult(skinId))
    const state = makeState()
    const options = makeOptions(
      makeLeagueClient({ championId: 22, selectedSkinId: 22003 }),
      state,
      apply
    )
    const watcher = new SkinSwapWatcher(options)
    watcher.remember(22, 22001)
    ;(watcher as unknown as { _tick: () => void })._tick()
    expect(apply).toHaveBeenCalledWith(22001, 22003, { remember: true })
  })

  it('已套着同英雄皮肤且无记忆时，即使原皮也不再随机换', () => {
    const apply = vi.fn(async (_skinId: number = 0, _targetSkinId = 0, _options?: { remember?: boolean }) => okResult(0))
    const state = makeState({ appliedSkinId: 22002 })
    const options = makeOptions(makeLeagueClient({ championId: 22, selectedSkinId: 0 }), state, apply)
    tickOnce(options)
    expect(apply).not.toHaveBeenCalled()
  })

  it('autoFallback 关闭时不兜底', () => {
    const apply = vi.fn(async (_skinId: number = 0, _targetSkinId = 0, _options?: { remember?: boolean }) => okResult(0))
    const state = makeState({ autoFallback: false })
    const options = makeOptions(makeLeagueClient({ championId: 22, selectedSkinId: 0 }), state, apply)
    tickOnce(options)
    expect(apply).not.toHaveBeenCalled()
  })
})
