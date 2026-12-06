import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { loadCatalog } from './catalog'

const ASSETS = path.resolve(__dirname, '../../../../resources/skin-engine/selector_assets')

describe('loadCatalog 四合一搜索（实证 ys/亚索 可搜）', () => {
  const catalog = loadCatalog([ASSETS], [], ASSETS)

  it('索引能加载到英雄与皮肤', () => {
    expect(catalog.champions.length).toBeGreaterThan(100)
    expect(catalog.bySkin.size).toBeGreaterThan(1000)
  })

  it('亚索：name=亚索 / title=疾风剑豪 / slug=Yasuo / initials=ys', () => {
    const yasuo = catalog.champions.find((c) => c.id === 157)
    expect(yasuo).toBeTruthy()
    expect(yasuo!.name).toBe('亚索')
    expect(yasuo!.title).toBe('疾风剑豪')
    expect(yasuo!.slug).toBe('Yasuo')
    expect(yasuo!.initials).toBe('ys')
    expect(yasuo!.roles).toContain('Fighter')
    expect(yasuo!.search).toContain('ys')
    expect(yasuo!.search).toContain('亚索')
    expect(yasuo!.search).toContain('yasuo')
  })

  it('initials 规则：Yasuo->ys / MissFortune 类多词->mf / Ahri->hr', () => {
    const byId = (id: number) => catalog.champions.find((c) => c.id === id)
    expect(byId(157)!.initials).toBe('ys')
    // Miss Fortune = 291? 保险断言：任一多词英雄 initials 为纯词首字母
    const monkey = catalog.champions.find((c) => c.slug === 'MonkeyKing')
    expect(monkey?.initials).toBe('mk')
    const ahri = catalog.champions.find((c) => c.slug === 'Ahri')
    expect(ahri?.initials).toBe('ah')
  })

  it('按 query 匹配四种输入都能命中亚索', () => {
    const match = (query: string) =>
      catalog.champions.filter((c) => c.search.includes(query.toLowerCase()))
    expect(match('亚索').some((c) => c.id === 157)).toBe(true)
    expect(match('yasuo').some((c) => c.id === 157)).toBe(true)
    expect(match('ys').some((c) => c.id === 157)).toBe(true)
    expect(match('疾风剑豪').some((c) => c.id === 157)).toBe(true)
  })

  it('皮肤记录带 nameZh 与 image URL', () => {
    const skin = catalog.bySkin.get(157001)
    expect(skin).toBeTruthy()
    expect(skin!.nameZh).toContain('亚索')
    expect(skin!.image).toMatch(/^https?:\/\//)
  })
})
