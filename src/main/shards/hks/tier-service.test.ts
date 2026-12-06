import { describe, expect, it } from 'vitest'

import {
  buildChampionIdMap,
  buildFinalTierMap,
  computeHksRuntimeData,
  extractOfficialLevels,
  normalizeHksLevel
} from './tier-service'

const HEROES = {
  亚索: { winRate: 55.2, alias: ['Yasuo', '疾风剑豪'] },
  剑圣: { winRate: 51.3, alias: ['MasterYi'] },
  提莫: { winRate: 44.1, alias: ['Teemo'] }
}

const OFFICIAL_DOC = {
  list: [
    {
      name: '亚索',
      combinations: [
        { level: 'SSS', desc: '强', tips: '很强', name: '常规出装', origin: 'admin' },
        { level: 'A', desc: '另一套', tips: '', name: '娱乐', origin: 'admin' }
      ]
    },
    { name: '剑圣', combinations: [{ level: 'B', desc: '一般', tips: '', name: '', origin: '' }] }
  ]
}

describe('normalizeHksLevel', () => {
  it('官方档位字符串直接生效（大小写不敏感）', () => {
    expect(normalizeHksLevel('sss')).toBe('SSS')
    expect(normalizeHksLevel(' S ')).toBe('S')
  })

  it('胜率估算分界与原版一致（56/54/52/50/47.5）', () => {
    expect(normalizeHksLevel(undefined, 56.0)).toBe('SSS')
    expect(normalizeHksLevel(undefined, 54.0)).toBe('SS')
    expect(normalizeHksLevel(undefined, 52.0)).toBe('S')
    expect(normalizeHksLevel(undefined, 50.0)).toBe('A')
    expect(normalizeHksLevel(undefined, 47.5)).toBe('B')
    expect(normalizeHksLevel(undefined, 47.4)).toBe('C')
  })

  it('无官方档位且无胜率时返回问号', () => {
    expect(normalizeHksLevel(undefined, undefined)).toBe('?')
    expect(normalizeHksLevel('', Number.NaN)).toBe('?')
  })
})

describe('extractOfficialLevels', () => {
  it('同一英雄取权重最高的一档', () => {
    const out = extractOfficialLevels(OFFICIAL_DOC)
    expect(out['亚索'].level).toBe('SSS')
    expect(out['亚索'].desc).toBe('强')
  })

  it('无效档位与无名条目被跳过', () => {
    const out = extractOfficialLevels({
      list: [{ name: 'x', combinations: [{ level: 'Z' }] }, { combinations: [{ level: 'S' }] }]
    })
    expect(out).toEqual({})
  })
})

describe('computeHksRuntimeData + buildFinalTierMap', () => {
  const runtime = computeHksRuntimeData(HEROES, [OFFICIAL_DOC])

  it('官方构筑档位优先于胜率估算', () => {
    expect(runtime.nameTierMap['亚索'].tier).toBe('SSS')
    expect(runtime.nameTierMap['亚索'].official).toBe(true)
  })

  it('无官方档位时按胜率估算', () => {
    expect(runtime.nameTierMap['剑圣'].tier).toBe('B')
    expect(runtime.nameTierMap['提莫'].tier).toBe('C')
    expect(runtime.nameTierMap['提莫'].official).toBe(false)
  })

  it('官方构筑独有的英雄也补进映射', () => {
    expect(runtime.nameTierMap['亚索'].officialTips).toBe('很强')
  })

  it('别名与 championId 双路解析', () => {
    expect(runtime.aliasToName['Yasuo']).toBe('亚索')
    expect(runtime.aliasToName['疾风剑豪']).toBe('亚索')

    const withIds = { ...runtime, championIdToName: { 1: 'Yasuo' } }
    const finalMap = buildFinalTierMap(withIds as any)
    expect(finalMap[1]?.tier).toBe('SSS')
    // 名字经别名解析成 heroes_index 的中文键
    expect(finalMap[1]?.name).toBe('亚索')
  })

  it('championsmd 直接映射 championId → 中文名', () => {
    const idMap = buildChampionIdMap({
      champions: [{ itemId: 16, name: '众星之子', title: '索拉卡', alias: 'Soraka' }]
    })
    expect(idMap[16]).toBe('众星之子')
  })
})
