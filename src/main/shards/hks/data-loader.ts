import fs from 'node:fs'
import path from 'node:path'

import heroesIndexJson from '@resources/hks-data/heroes_index.json?asset&asarUnpack'
import cloudAdminDocJson from '@resources/hks-data/cloud_admin_combination_doc.json?asset&asarUnpack'
import cloudApprovedDocJson from '@resources/hks-data/cloud_approved_usercreate_doc.json?asset&asarUnpack'
import championsMdJson from '@resources/hks-data/championsmd.json?asset&asarUnpack'
import { app } from 'electron'

import {
  buildChampionIdMap,
  buildFinalTierMap,
  computeHksRuntimeData,
  type HksRuntimeData
} from './tier-service'
import type { HksTierMap } from '@shared/shards/hks/types'

function _readJson(file: string): any | null {

  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch {
    return null
  }
}

/** 可写目录（云端同步落盘）优先，其次打包内置资源 */
function _resolveDataFile(filename: string): string {
  const override = path.join(app.getPath('userData'), 'hks-data', filename)
  if (fs.existsSync(override)) return override
  const bundled: Record<string, string> = {
    'heroes_index.json': heroesIndexJson,
    'cloud_admin_combination_doc.json': cloudAdminDocJson,
    'cloud_approved_usercreate_doc.json': cloudApprovedDocJson,
    'championsmd.json': championsMdJson
  }
  return bundled[filename] ?? override
}

export class HksTierService {
  private _runtime: HksRuntimeData | null = null

  get isReady() {
    return this._runtime !== null
  }

  /** （重）加载全部数据文件并计算映射 */
  reload() {
    const heroes = _readJson(_resolveDataFile('heroes_index.json'))
    const admin = _readJson(_resolveDataFile('cloud_admin_combination_doc.json'))
    const approved = _readJson(_resolveDataFile('cloud_approved_usercreate_doc.json'))
    const championsmd = _readJson(_resolveDataFile('championsmd.json'))

    const heroesRaw = heroes?.data ?? heroes
    const heroesData: Record<string, { winRate?: number; alias?: string[] }> =
      heroesRaw && typeof heroesRaw === 'object' ? heroesRaw : {}

    const data = computeHksRuntimeData(heroesData, [admin, approved])
    data.championIdToName = {
      ...buildChampionIdMap(championsmd),
      ...data.championIdToName
    }
    this._runtime = data
  }

  getTierMap(): HksTierMap {
    if (!this._runtime) this.reload()
    return this._runtime ? buildFinalTierMap(this._runtime) : {}
  }

  /** championId → 海斗英雄名（称号，如"黑暗之女"），无映射返回空串 */
  getHeroNameByChampionId(championId: number): string {
    if (!this._runtime) this.reload()
    return (championId && this._runtime?.championIdToName[championId]) || ''
  }

  getLocalCounts(): { officialCount: number; approvedCount: number } {
    const admin = _readJson(_resolveDataFile('cloud_admin_combination_doc.json'))
    const approved = _readJson(_resolveDataFile('cloud_approved_usercreate_doc.json'))
    return {
      officialCount: Array.isArray(admin?.list) ? admin.list.length : 0,
      approvedCount: Array.isArray(approved?.list) ? approved.list.length : 0
    }
  }
}
