// 钉住主皮肤/炫彩判定：skin_index 的主皮肤 baseSkinId 等于自身 id，不能据此判成炫彩
import { describe, expect, it } from 'vitest'

import { normalizeSkin, normalizeSkins } from './types'

describe('normalizeSkin 主皮肤/炫彩判定', () => {
  it('chroma=false 且 baseSkinId 等于自身 id → 主皮肤（不能被 baseSkinId 兜底误标）', () => {
    const skin = normalizeSkin({
      id: 74001,
      name: '_poolparty',
      chroma: false,
      baseSkinId: 74001
    })
    expect(skin?.chroma).toBe(false)
  })

  it('chroma=true → 炫彩；显式 isChroma 字段优先', () => {
    expect(normalizeSkin({ id: 74016, chroma: true, chromaColor: '#D33528' })?.chroma).toBe(true)
    expect(normalizeSkin({ id: 74016, isChroma: 'true', baseSkinId: 74001 })?.chroma).toBe(true)
  })

  it('无 chroma 字段的老数据：baseSkinId 存在且不等于自身 id 才算炫彩', () => {
    expect(normalizeSkin({ id: 34026, baseSkinId: 34001 })?.chroma).toBe(true)
    expect(normalizeSkin({ id: 34001, baseSkinId: 34001 })?.chroma).toBe(false)
    expect(normalizeSkin({ id: 34002 })?.chroma).toBe(false)
  })

  it('normalizeSkins 批量：skin_index 74 号（9 主 + 17 炫彩）不会被整体误标', () => {
    const raw = Array.from({ length: 26 }, (_, i) => ({
      id: 74001 + i,
      chroma: i >= 9,
      baseSkinId: 74001 + i,
      chromaColor: i >= 9 ? '#D33528' : ''
    }))
    const skins = normalizeSkins(raw)
    expect(skins.filter((s) => !s.chroma)).toHaveLength(9)
    expect(skins.filter((s) => s.chroma)).toHaveLength(17)
  })
})
