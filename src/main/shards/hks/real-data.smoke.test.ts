import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  buildChampionIdMap,
  buildFinalTierMap,
  computeHksRuntimeData
} from './tier-service'

// 用打包内置的真实构筑库做冒烟验证（仅本地跑，不随 CI 依赖数据文件）
const dir = path.resolve(__dirname, '../../../../resources/hks-data')

describe('real data smoke', () => {
  it('真实数据链路可出档位', () => {
    if (!fs.existsSync(dir)) return console.warn('skip: data dir missing')
    const heroes = JSON.parse(fs.readFileSync(path.join(dir, 'heroes_index.json'), 'utf-8'))
    const admin = JSON.parse(fs.readFileSync(path.join(dir, 'cloud_admin_combination_doc.json'), 'utf-8'))
    const approved = JSON.parse(fs.readFileSync(path.join(dir, 'cloud_approved_usercreate_doc.json'), 'utf-8'))
    const cmd = JSON.parse(fs.readFileSync(path.join(dir, 'championsmd.json'), 'utf-8'))

    const data = computeHksRuntimeData(heroes.data ?? heroes, [admin, approved])
    data.championIdToName = { ...buildChampionIdMap(cmd), ...data.championIdToName }
    const finalMap = buildFinalTierMap(data)

    const cids = Object.keys(finalMap).map(Number)
    expect(cids.length).toBeGreaterThan(150)
    expect(finalMap[22]).toBeDefined() // 亚索
    expect(['SSS', 'SS', 'S', 'A', 'B', 'C']).toContain(finalMap[22].tier)
    expect(Object.values(finalMap).some((e) => e.official)).toBe(true)
  })
})
