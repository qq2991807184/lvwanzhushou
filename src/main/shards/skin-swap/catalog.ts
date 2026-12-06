// 移植自 skin-swap-main.js: // src/skin-swap/skin-catalog.ts
// 对齐 py 版绿玩助手：英雄四合一检索、皮肤中文名/命中状态都在这里算好。
import fs from 'node:fs'
import path from 'node:path'

import {
  SKIN_ROLE_LABELS,
  type ChampionRecord,
  type SkinRecord as SharedSkinRecord
} from '@shared/shards/skin-swap'

import {
  CHAMPION_NAMES_FILENAME,
  SKIN_INDEX_FILENAME,
  SKIN_NAMES_FILENAME
} from './context'

export interface SkinRecord extends SharedSkinRecord {
  relativePath: string
  author: string
  version: string
}

export interface SkinCatalogChampion extends ChampionRecord {
  skins: SkinRecord[]
}

export interface ChampionInfo {
  name: string
  title: string
  enId: string
  iconUrl: string
}

export interface SkinCatalog {
  champions: SkinCatalogChampion[]
  bySkin: Map<number, SkinRecord>
  championNames: Record<string, string>
  skinNames: Record<string, string>
  championInfo: Map<number, ChampionInfo>
}

function readJson(file: string): any {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function toInt(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  return Number.isFinite(parsed) ? parsed : 0
}

function initialsOf(slug: string): string {
  const compact = slug.replace(/'/g, '')
  const parts = compact
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
  if (parts.length > 1) {
    // 多词取每词首字母：Miss Fortune -> mf、Monkey King -> mk
    return parts.map((part) => part[0]).join('').toLowerCase()
  }
  if (compact.length < 2) return compact.toLowerCase()
  // 全大写缩写（DRX 等）原样小写
  if (compact === compact.toUpperCase()) return compact.toLowerCase()
  // 单词取「首字母 + 后续第一个辅音」：Yasuo -> ys、Sett -> st、Ahri -> ah、Vi -> vi。
  // py 版按「英文首字母」拼 search，两键缩写命中习惯输入
  const second = compact
    .slice(1)
    .split('')
    .find((ch) => /[a-z]/i.test(ch) && !/[aeiou]/i.test(ch)) ?? compact[1] ?? ''
  return `${compact[0]}${second}`.toLowerCase()
}

function rolesOf(tags: unknown): string[] {
  if (!Array.isArray(tags)) {
    return []
  }
  return tags
    .map((tag) => String(tag))
    .filter((tag): tag is keyof typeof SKIN_ROLE_LABELS =>
      Object.prototype.hasOwnProperty.call(SKIN_ROLE_LABELS, tag)
    )
}

export function normalizeRecord(
  raw: any,
  fallbackId: number,
  nameZh = '',
  skinRoots: string[] = []
): SkinRecord {
  const record: SkinRecord = {
    id: toInt(raw.id ?? fallbackId),
    name: String(raw.name ?? ''),
    nameZh: String(nameZh || ''),
    championId: toInt(raw.championId),
    baseSkinId: toInt(raw.baseSkinId),
    relativePath: String(raw.relativePath ?? ''),
    image: String(raw.image ?? ''),
    author: String(raw.author ?? ''),
    version: String(raw.version ?? ''),
    chroma: raw.chroma === true,
    chromaColor: String(raw.chromaColor ?? ''),
    hit: false
  }
  if (record.relativePath) {
    record.hit = Boolean(locateSkinPackage(record.relativePath, skinRoots))
  }
  return record
}

export function locateSkinPackage(relativePath: string, searchRoots: string[]): string | null {
  for (const root of searchRoots) {
    if (!root) {
      continue
    }
    const candidate = path.join(root, ...relativePath.replace(/\\/g, '/').split('/').filter(Boolean))
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }
  return null
}

function championInfoFromDdragon(ddragon: any): Map<number, ChampionInfo> {
  const result = new Map<number, ChampionInfo>()
  if (!ddragon?.data || !ddragon.version) {
    return result
  }
  for (const [slug, info] of Object.entries(ddragon.data) as [string, any][]) {
    const numKey = toInt(info.key)
    if (!numKey || !slug) {
      continue
    }
    result.set(numKey, {
      // ddragon 汉化包里 name 是称号、title 是本名，这里按共享类型语义归位
      name: String(info.title ?? ''),
      title: String(info.name ?? ''),
      enId: slug,
      iconUrl: `https://ddragon.leagueoflegends.com/cdn/${ddragon.version}/img/champion/${info.image?.full ?? `${slug}.png`}`
    })
  }
  return result
}

function championRecordFromRaw(
  id: number,
  info: ChampionInfo | undefined,
  tags: unknown,
  skins: SkinRecord[]
): SkinCatalogChampion {
  const name = info?.name ?? ''
  const title = info?.title ?? ''
  const slug = info?.enId ?? ''
  const initials = initialsOf(slug)
  return {
    id,
    name,
    title,
    slug,
    initials,
    roles: rolesOf(tags),
    search: `${name} ${title} ${slug} ${initials}`.toLowerCase(),
    icon: info?.iconUrl ?? '',
    skinCount: skins.length,
    skinIds: skins.map((skin) => skin.id),
    skins
  }
}

export function loadCatalog(
  assetsDirs: string[],
  skinRoots: string[],
  fallbackAssetsDir?: string
): SkinCatalog {
  const assetsDir = assetsDirs.find((dir) =>
    Boolean(dir) && fs.existsSync(path.join(dir, SKIN_INDEX_FILENAME))
  )
  const ddragonDir = fallbackAssetsDir ?? assetsDir ?? assetsDirs[assetsDirs.length - 1] ?? ''
  const ddragon = readJson(path.join(ddragonDir, CHAMPION_NAMES_FILENAME))
  const championInfo = championInfoFromDdragon(ddragon)
  if (!assetsDir) {
    return {
      champions: [],
      bySkin: new Map(),
      championNames: ddragon?.data ?? {},
      skinNames: {},
      championInfo
    }
  }

  const mergeNames = (online: unknown, fallback: unknown): Record<string, string> => ({
    ...((fallback as Record<string, string>) ?? {}),
    ...((online as Record<string, string>) ?? {})
  })
  const skinNames = mergeNames(
    readJson(path.join(assetsDir, SKIN_NAMES_FILENAME)),
    fallbackAssetsDir ? readJson(path.join(fallbackAssetsDir, SKIN_NAMES_FILENAME)) : {}
  )
  const championNames = mergeNames(
    readJson(path.join(assetsDir, CHAMPION_NAMES_FILENAME)),
    fallbackAssetsDir ? readJson(path.join(fallbackAssetsDir, CHAMPION_NAMES_FILENAME)) : {}
  )

  const payload = readJson(path.join(assetsDir, SKIN_INDEX_FILENAME)) ?? {}
  const bySkin = new Map<number, SkinRecord>()
  const rawBySkin = payload.bySkin ?? {}
  for (const [key, raw] of Object.entries(rawBySkin)) {
    const rawRecord = raw as any
    const id = toInt(rawRecord?.id ?? key)
    const record = normalizeRecord(
      rawRecord,
      toInt(key),
      skinNames[String(id)] ?? skinNames[String(toInt(key))] ?? '',
      skinRoots
    )
    if (!record.relativePath) {
      continue
    }
    bySkin.set(record.id, record)
  }

  const champions: SkinCatalogChampion[] = []
  const ddragonEntries = new Map<string, any>()
  for (const [slug, info] of Object.entries(ddragon?.data ?? {}) as [string, any][]) {
    ddragonEntries.set(String(info.key), { ...info, slug })
  }
  for (const raw of (payload.champions ?? []) as any[]) {
    const id = toInt(raw.id)
    const skins = ((raw.skins ?? []) as any[])
      .map((item) => bySkin.get(toInt(item.id)))
      .filter((item): item is SkinRecord => Boolean(item))
    if (!skins.length) {
      continue
    }
    const ddragonEntry = ddragonEntries.get(String(id))
    champions.push(
      championRecordFromRaw(
        id,
        championInfo.get(id),
        ddragonEntry?.tags ?? raw.tags,
        skins
      )
    )
  }

  return { champions, bySkin, championNames, skinNames, championInfo }
}
