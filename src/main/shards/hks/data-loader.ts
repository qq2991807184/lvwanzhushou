import fs from 'node:fs'
import path from 'node:path'

import heroesIndexJson from '@resources/hks-data/heroes_index.json?asset&asarUnpack'
import cloudAdminDocJson from '@resources/hks-data/cloud_admin_combination_doc.json?asset&asarUnpack'
import cloudApprovedDocJson from '@resources/hks-data/cloud_approved_usercreate_doc.json?asset&asarUnpack'
import championsMdJson from '@resources/hks-data/championsmd.json?asset&asarUnpack'
import heroRecommendJson from '@resources/hks-data/hero_recommend_by_hero.json?asset&asarUnpack'
import heroSkillsJson from '@resources/hks-data/hero_skills.json?asset&asarUnpack'
import heroAramBuffsJson from '@resources/hks-data/hero_aram_buffs.json?asset&asarUnpack'
import augmentsIndexJson from '@resources/hks-data/augments_index.json?asset&asarUnpack'
import augmentRecommendJson from '@resources/hks-data/augment_recommend_by_augment.json?asset&asarUnpack'
import augmentDetailJson from '@resources/hks-data/augment_detail_recommend_by_augment.json?asset&asarUnpack'
import itemsIndexJson from '@resources/hks-data/items_index.json?asset&asarUnpack'
import itemCategoriesJson from '@resources/hks-data/item_categories.json?asset&asarUnpack'
import itemTypeLabelsJson from '@resources/hks-data/item_type_labels.json?asset&asarUnpack'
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
    'championsmd.json': championsMdJson,
    'hero_recommend_by_hero.json': heroRecommendJson,
    'hero_skills.json': heroSkillsJson,
    'hero_aram_buffs.json': heroAramBuffsJson,
    'augments_index.json': augmentsIndexJson,
    'augment_recommend_by_augment.json': augmentRecommendJson,
    'augment_detail_recommend_by_augment.json': augmentDetailJson,
    'items_index.json': itemsIndexJson,
    'item_categories.json': itemCategoriesJson,
    'item_type_labels.json': itemTypeLabelsJson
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

  getLocalCounts(): { officialCount: number; approvedCount: number } {
    const admin = _readJson(_resolveDataFile('cloud_admin_combination_doc.json'))
    const approved = _readJson(_resolveDataFile('cloud_approved_usercreate_doc.json'))
    return {
      officialCount: Array.isArray(admin?.list) ? admin.list.length : 0,
      approvedCount: Array.isArray(approved?.list) ? approved.list.length : 0
    }
  }

  // ---------- 攻略数据（懒加载） ----------

  private _championsmdCache: { itemId: number; name: string; alias: string; title: string }[] | null =
    null

  /** 全英雄清单（championId + 中文名 + 英文别名，供前端拼图标 URL） */
  getHeroList(): { championId: number; name: string; alias: string }[] {
    if (!this._championsmdCache) {
      const md = _readJson(_resolveDataFile('championsmd.json'))
      const champions: { itemId: number; name: string; alias: string; title: string }[] =
        Array.isArray(md?.champions) ? md.champions : []
      this._championsmdCache = champions
    }
    const list = this._championsmdCache
    return list.map(({ itemId, name, alias }) => ({ championId: itemId, name, alias }))
  }

  private _guideCache: Record<string, any> | null = null

  private _loadGuideJsons() {
    if (this._guideCache) return this._guideCache
    const recommend = _readJson(_resolveDataFile('hero_recommend_by_hero.json'))
    const skills = _readJson(_resolveDataFile('hero_skills.json'))
    const buffs = _readJson(_resolveDataFile('hero_aram_buffs.json'))
    this._guideCache = {
      recommend: recommend ?? {},
      skills: skills?.data ?? {},
      buffs: buffs ?? {}
    }
    return this._guideCache
  }

  /** 单英雄攻略包：出装/加点/召唤师技能/海克斯推荐 + 技能详情 + 大乱斗 buff */
  getHeroGuide(heroName: string): any | null {
    const g = this._loadGuideJsons()
    const recommend = g.recommend[heroName]?.data ?? null
    if (!recommend) return null
    return {
      recommend,
      skills: g.skills[heroName] ?? null,
      aramBuff: g.buffs[heroName] ?? null
    }
  }

  private _augmentsBundleCache: any = null

  /** 海克斯图鉴 + 装备库（一次性整包，前端缓存） */
  getAugmentsBundle(): any {
    if (!this._augmentsBundleCache) {
      this._augmentsBundleCache = {
        augments: _readJson(_resolveDataFile('augments_index.json'))?.data ?? {},
        recommendByAugment: _readJson(_resolveDataFile('augment_recommend_by_augment.json')) ?? {},
        detailRecommend: _readJson(_resolveDataFile('augment_detail_recommend_by_augment.json')) ?? {},
        items: _readJson(_resolveDataFile('items_index.json'))?.data ?? {},
        itemCategories: _readJson(_resolveDataFile('item_categories.json')) ?? [],
        itemTypeLabels: _readJson(_resolveDataFile('item_type_labels.json')) ?? {}
      }
    }
    return this._augmentsBundleCache
  }
}
