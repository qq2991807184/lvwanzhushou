// 移植自 skin-swap-main.js: // src/skin-swap/skin-catalog.ts
import fs from 'node:fs'
import path from 'node:path'

import {
  CHAMPION_NAMES_FILENAME,
  SKIN_INDEX_FILENAME,
  SKIN_NAMES_FILENAME
} from './context'

export interface SkinRecord {
  id: number
  name: string
  championId: number
  baseSkinId: number
  relativePath: string
  image: string
  author: string
  version: string
  chroma: boolean
  chromaColor: string
}

export interface SkinCatalogChampion {
  id: number
  name: string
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

export function normalizeRecord(raw: any, fallbackId: number): SkinRecord {
  return {
    id: toInt(raw.id ?? fallbackId),
    name: String(raw.name ?? ''),
    championId: toInt(raw.championId),
    baseSkinId: toInt(raw.baseSkinId),
    relativePath: String(raw.relativePath ?? ''),
    image: String(raw.image ?? ''),
    author: String(raw.author ?? ''),
    version: String(raw.version ?? ''),
    chroma: raw.chroma === true,
    chromaColor: String(raw.chromaColor ?? '')
  }
}

export function locateSkinPackage(relativePath: string, searchRoots: string[]): string | null {
  for (const root of searchRoots) {
    const candidate = path.join(root, relativePath)
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }
  return null
}

export function loadCatalog(
  assetsDirs: string[],
  _skinRoots: string[],
  fallbackAssetsDir?: string
): SkinCatalog {
  const assetsDir = assetsDirs.find((dir) =>
    fs.existsSync(path.join(dir, SKIN_INDEX_FILENAME))
  )
  if (!assetsDir) {
    const fb = fallbackAssetsDir ?? assetsDirs[assetsDirs.length - 1] ?? ''
    const fbdd = readJson(path.join(fb, CHAMPION_NAMES_FILENAME))
    const fbInfo = new Map<number, ChampionInfo>()
    if (fbdd?.data && fbdd.version) {
      for (const info of Object.values(fbdd.data) as any[]) {
        const numKey = toInt(info.key)
        if (numKey && info.id) {
          fbInfo.set(numKey, {
            name: info.name ?? '',
            title: info.title ?? '',
            enId: info.id,
            iconUrl: `https://ddragon.leagueoflegends.com/cdn/${fbdd.version}/img/champion/${info.image?.full ?? `${info.id}.png`}`
          })
        }
      }
    }
    return {
      champions: [],
      bySkin: new Map(),
      championNames: {},
      skinNames: {},
      championInfo: fbInfo
    }
  }

  const payload = readJson(path.join(assetsDir, SKIN_INDEX_FILENAME)) ?? {}
  const bySkin = new Map<number, SkinRecord>()
  const rawBySkin = payload.bySkin ?? {}
  for (const [key, raw] of Object.entries(rawBySkin)) {
    const record = normalizeRecord(raw, toInt(key))
    if (!record.relativePath) {
      continue
    }
    bySkin.set(record.id, record)
  }

  const champions: SkinCatalogChampion[] = []
  for (const raw of (payload.champions ?? []) as any[]) {
    const id = toInt(raw.id)
    const skins = ((raw.skins ?? []) as any[])
      .map((item) => bySkin.get(toInt(item.id)))
      .filter((item): item is SkinRecord => Boolean(item))
    if (!skins.length) {
      continue
    }
    champions.push({ id, name: String(raw.name ?? ''), skins })
  }

  const championInfo = new Map<number, ChampionInfo>()
  const ddragon = readJson(
    path.join(fallbackAssetsDir ?? assetsDir, CHAMPION_NAMES_FILENAME)
  )
  if (ddragon?.data && ddragon.version) {
    for (const info of Object.values(ddragon.data) as any[]) {
      const numKey = toInt(info.key)
      if (!numKey || !info.id) {
        continue
      }
      championInfo.set(numKey, {
        name: info.name ?? '',
        title: info.title ?? '',
        enId: info.id,
        iconUrl: `https://ddragon.leagueoflegends.com/cdn/${ddragon.version}/img/champion/${info.image?.full ?? `${info.id}.png`}`
      })
    }
  }

  const mergeNames = (online: unknown, fallback: unknown): Record<string, string> => ({
    ...((fallback as Record<string, string>) ?? {}),
    ...((online as Record<string, string>) ?? {})
  })

  return {
    champions,
    bySkin,
    championNames: mergeNames(
      readJson(path.join(assetsDir, CHAMPION_NAMES_FILENAME)),
      fallbackAssetsDir ? readJson(path.join(fallbackAssetsDir, CHAMPION_NAMES_FILENAME)) : {}
    ),
    skinNames: mergeNames(
      readJson(path.join(assetsDir, SKIN_NAMES_FILENAME)),
      fallbackAssetsDir ? readJson(path.join(fallbackAssetsDir, SKIN_NAMES_FILENAME)) : {}
    ),
    championInfo
  }
}
