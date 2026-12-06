import { HKS_TIER_WEIGHT } from '@shared/shards/hks'
import type { HksTierEntry, HksTierMap } from '@shared/shards/hks/types'

/**
 * 海克斯大乱斗选人评级 —— 纯计算逻辑（不依赖 electron 与文件系统）。
 *
 * 行为对齐原版（海斗）hks_overlay.py：
 * - 档位优先来自官方构筑文档 combinations[].level（SSS/SS/S/A/B/C 六档）
 * - 没有官方构筑时才按胜率估算（56/54/52/50/47.5 分界）
 * - championId → 英雄中文名走 championsmd.json + heroes_index 别名多层解析
 * 数据文件加载见 data-loader.ts。
 */

interface HeroesIndexMeta {
  winRate?: number
  alias?: string[]
}

interface OfficialLevelEntry {
  level: string
  desc: string
  tips: string
  comboName: string
  origin: string
}

export type TierEntryCore = Omit<HksTierEntry, 'name'>

export interface HksRuntimeData {
  /** 中文名 → 评级（不含 name 字段，键即名字） */
  nameTierMap: Record<string, TierEntryCore>
  /** 别名（含英文 alias）→ 中文名 */
  aliasToName: Record<string, string>
  /** championId → 中文名 */
  championIdToName: Record<number, string>
}

/**
 * 档位归一化（对齐原版 _normalize_hks_overlay_level）。
 * 官方档位字符串有效直接用；否则按胜率估算；都没有返回 "?"。
 */
export function normalizeHksLevel(level: string | undefined, winRate?: number): string {
  const s = String(level ?? '').trim().toUpperCase()
  if (s in HKS_TIER_WEIGHT) {
    return s
  }
  if (typeof winRate !== 'number' || Number.isNaN(winRate)) {
    return '?'
  }
  if (winRate >= 56) return 'SSS'
  if (winRate >= 54) return 'SS'
  if (winRate >= 52) return 'S'
  if (winRate >= 50) return 'A'
  if (winRate >= 47.5) return 'B'
  return 'C'
}

/**
 * 从构筑文档（云端同步或内置的 {list: [{name, combinations: [...]}]} 形态）
 * 提取 {英雄名: 档位条目}，同一英雄取权重最高的一档。
 */
export function extractOfficialLevels(doc: any): Record<string, OfficialLevelEntry> {
  const out: Record<string, OfficialLevelEntry> = {}
  const list = Array.isArray(doc?.list) ? doc.list : []
  for (const entry of list) {
    const name = String(entry?.name ?? entry?.title ?? '').trim()
    if (!name) continue
    const combos = Array.isArray(entry?.combinations) ? entry.combinations : []
    for (const combo of combos) {
      const lvl = String(combo?.level ?? '').trim().toUpperCase()
      if (!(lvl in HKS_TIER_WEIGHT)) continue
      const cur = out[name]
      if (cur && (HKS_TIER_WEIGHT[cur.level] ?? 0) >= (HKS_TIER_WEIGHT[lvl] ?? 0)) {
        continue
      }
      out[name] = {
        level: lvl,
        desc: String(combo?.desc ?? ''),
        tips: String(combo?.tips ?? ''),
        comboName: String(combo?.name ?? ''),
        origin: String(combo?.origin ?? '')
      }
    }
  }
  return out
}

/**
 * 组装运行时数据（对齐原版 get_hks_overlay_tier_map + 多层别名映射）。
 * 纯函数，输入全部来自 JSON 解析结果，方便单测。
 */
export function computeHksRuntimeData(
  heroes: Record<string, HeroesIndexMeta>,
  officialDocs: any[]
): HksRuntimeData {
  const nameTierMap: Record<string, TierEntryCore> = {}
  const aliasToName: Record<string, string> = {}
  const championIdToName: Record<number, string> = {}

  const official: Record<string, OfficialLevelEntry> = {}
  for (const doc of officialDocs) {
    Object.assign(official, extractOfficialLevels(doc))
  }

  for (const [rawName, meta] of Object.entries(heroes ?? {})) {
    const name = rawName.trim()
    if (!name || typeof meta !== 'object' || meta === null) continue

    aliasToName[name] = name
    for (const a of meta.alias ?? []) {
      const alias = String(a ?? '').trim()
      if (alias && !(alias in aliasToName)) {
        aliasToName[alias] = name
      }
    }

    const wr = typeof meta.winRate === 'number' ? meta.winRate : undefined
    const off = official[name]
    const tier = normalizeHksLevel(off?.level, wr)
    nameTierMap[name] = {
      tier,
      winRate: typeof wr === 'number' ? Math.round(wr * 100) / 100 : 0,
      official: !!off,
      officialDesc: off?.desc ?? '',
      officialTips: off?.tips ?? ''
    }
  }

  // 官方构筑里有、heroes_index 没有的英雄补进去（winRate 用 0，纯官方档）
  for (const [name, off] of Object.entries(official)) {
    if (name in nameTierMap) continue
    nameTierMap[name] = {
      tier: normalizeHksLevel(off.level),
      winRate: 0,
      official: true,
      officialDesc: off.desc,
      officialTips: off.tips
    }
  }

  return { nameTierMap, aliasToName, championIdToName }
}

/** championsmd.json → championId → 中文名（name 字段是英雄名） */
export function buildChampionIdMap(championsmd: any): Record<number, string> {
  const out: Record<number, string> = {}
  const champs = Array.isArray(championsmd?.champions) ? championsmd.champions : []
  for (const c of champs) {
    if (c?.itemId == null) continue
    const cid = Number(c.itemId)
    if (!Number.isFinite(cid)) continue
    const name = String(c?.name ?? '').trim()
    if (name) out[cid] = name
  }
  return out
}

/** championId → 评级条目最终映射；识别失败的英雄不出现在结果里 */
export function buildFinalTierMap(data: HksRuntimeData): HksTierMap {
  const out: HksTierMap = {}
  for (const [cidStr, name] of Object.entries(data.championIdToName)) {
    const entry = data.nameTierMap[name]
    if (entry) {
      out[Number(cidStr)] = { ...entry, name }
      continue
    }
    // championsmd 名字不在 heroes_index 键里时，走别名兜底
    const resolved = data.aliasToName[name]
    if (resolved && data.nameTierMap[resolved]) {
      out[Number(cidStr)] = { ...data.nameTierMap[resolved], name: resolved }
    }
  }
  return out
}
