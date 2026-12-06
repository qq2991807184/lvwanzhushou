import type {
  ApplyResult,
  ChampionRecord,
  GameDirectoryInfo,
  SkinRecord,
  SkinSwapStateSnapshot
} from '@shared/shards/skin-swap'

export interface UiChampion extends ChampionRecord {
  icon?: string
  skinCount?: number
}

export interface UiSkin extends SkinRecord {
  image?: string
  author?: string
  version?: string
  chromaNames?: string[]
  isChroma?: boolean
}

type Dict = Record<string, unknown>

function asDict(value: unknown): Dict | null {
  return typeof value === 'object' && value !== null ? (value as Dict) : null
}

function first(dict: Dict, keys: string[]): unknown {
  for (const key of keys) {
    const value = dict[key]
    if (value !== undefined && value !== null) {
      return value
    }
  }
  return undefined
}

function str(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return fallback
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    const lower = value.toLowerCase()
    if (lower === 'true' || lower === '1' || lower === 'yes') return true
    if (lower === 'false' || lower === '0' || lower === 'no') return false
  }
  return fallback
}

/** 兼容主进程返回数组或 { champions: [...] } 两种形态 */
export function normalizeChampions(raw: unknown): UiChampion[] {
  const source = Array.isArray(raw)
    ? raw
    : Array.isArray(asDict(raw)?.champions)
      ? (asDict(raw)?.champions as unknown[])
      : raw && typeof raw === 'object'
        ? Object.values(raw as Dict)
        : []

  return source.map(normalizeChampion).filter((item): item is UiChampion => item !== null)
}

export function normalizeChampion(raw: unknown): UiChampion | null {
  const dict = asDict(raw)
  if (!dict) return null

  const id = num(first(dict, ['id', 'championId']))
  if (!id) return null

  const rawSkins = first(dict, ['skinIds', 'skins'])
  const skinIds = Array.isArray(rawSkins)
    ? rawSkins
        .map((item) => {
          const skinDict = asDict(item)
          return skinDict ? num(first(skinDict, ['id', 'skinId'])) : num(item)
        })
        .filter((item) => item > 0)
    : []

  return {
    id,
    name: str(first(dict, ['name', 'championName', 'title']), String(id)),
    alias: str(first(dict, ['alias', 'slug'])),
    title: str(first(dict, ['title'])),
    icon: str(first(dict, ['icon', 'image', 'avatar'])),
    skinIds,
    skinCount: num(first(dict, ['skinCount']), skinIds.length)
  }
}

/** 兼容主进程返回数组或 { skins: [...] } 两种形态 */
export function normalizeSkins(raw: unknown): UiSkin[] {
  const source = Array.isArray(raw)
    ? raw
    : Array.isArray(asDict(raw)?.skins)
      ? (asDict(raw)?.skins as unknown[])
      : raw && typeof raw === 'object'
        ? Object.values(raw as Dict)
        : []

  return source.map(normalizeSkin).filter((item): item is UiSkin => item !== null)
}

export function normalizeSkin(raw: unknown): UiSkin | null {
  const dict = asDict(raw)
  if (!dict) return null

  const id = num(first(dict, ['id', 'skinId']))
  if (!id) return null

  const championId = num(first(dict, ['championId'])) || Math.floor(id / 1000)
  const rawChroma = first(dict, ['chroma'])
  const chromaNames = Array.isArray(rawChroma)
    ? rawChroma.map((item) => str(item)).filter(Boolean)
    : undefined
  const baseSkinId = num(first(dict, ['baseSkinId'])) || undefined

  return {
    id,
    name: str(first(dict, ['name', 'skinName', 'displayName']), `Skin ${id}`),
    championId,
    championName: str(first(dict, ['championName'])),
    alias: str(first(dict, ['alias', 'slug'])),
    slug: str(first(dict, ['slug'])),
    baseSkinId,
    relativePath: str(first(dict, ['relativePath', 'path'])),
    chroma: chromaNames,
    image: str(first(dict, ['image', 'icon', 'preview', 'tilePath', 'thumbnail'])),
    author: str(first(dict, ['author'])),
    version: str(first(dict, ['version', 'patch'])),
    chromaNames,
    isChroma: bool(first(dict, ['isChroma']), Boolean(baseSkinId) || bool(rawChroma))
  }
}

export function normalizeLogs(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => str(item)).filter(Boolean)
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  }
  return []
}

export function normalizeState(raw: unknown): SkinSwapStateSnapshot {
  const dict = asDict(raw) ?? {}
  const appliedRaw = first(dict, ['appliedSkinId', 'appliedSkin', 'currentSkinId'])

  return {
    ready: bool(first(dict, ['ready', 'initialized'])),
    enabled: bool(first(dict, ['enabled', 'swapEnabled']), true),
    appliedSkinId: appliedRaw === undefined ? null : num(appliedRaw) || null,
    gameDirectory: str(first(dict, ['gameDirectory', 'gameDir', 'directory'])),
    gameRunning: bool(first(dict, ['gameRunning', 'isGameRunning'])),
    overlayRunning: bool(first(dict, ['overlayRunning'])),
    skillCount: num(first(dict, ['skillCount', 'skillFiles'])),
    skinCount: num(first(dict, ['skinCount', 'skins'])),
    championCount: num(first(dict, ['championCount', 'champions'])),
    recentLogs: normalizeLogs(first(dict, ['recentLogs', 'logs'])),
    lastError: str(first(dict, ['lastError', 'error']))
  }
}

export function normalizeGameDirectoryInfo(raw: unknown): GameDirectoryInfo {
  const dict = asDict(raw) ?? {}
  return {
    directory: str(first(dict, ['directory', 'path', 'gameDirectory'])),
    source: str(first(dict, ['source', 'from'])),
    valid: bool(first(dict, ['valid', 'ok']), Boolean(dict.directory))
  }
}

export function normalizeApplyResult(raw: unknown): ApplyResult {
  const dict = asDict(raw)
  if (!dict) {
    return { ok: false, message: str(raw, 'Unknown result') }
  }

  const skinId = first(dict, ['skinId'])
  const targetSkinId = first(dict, ['targetSkinId'])
  const mapped = first(dict, ['mapped'])

  return {
    ok: bool(first(dict, ['ok', 'success'])),
    skinId: skinId === undefined ? undefined : num(skinId) || undefined,
    targetSkinId: targetSkinId === undefined ? undefined : num(targetSkinId) || undefined,
    mapped: mapped === undefined ? undefined : num(mapped) || undefined,
    rebuilt: bool(first(dict, ['rebuilt'])),
    message: str(first(dict, ['message', 'msg', 'error']))
  }
}

export function normalizeBoolean(raw: unknown, fallback = false): boolean {
  return bool(raw, fallback)
}
