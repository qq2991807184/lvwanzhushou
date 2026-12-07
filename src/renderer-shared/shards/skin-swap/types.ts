import {
  SKIN_ROLE_LABELS,
  type ApplyResult,
  type ChampionRecord,
  type GameDirectoryInfo,
  type SkinDiscoverResult,
  type SkinNetworkConfig,
  type SkinRecord,
  type SkinRoleOption,
  type SkinSource,
  type SkinSwapStateSnapshot,
  type SkinZipCandidate
} from '@shared/shards/skin-swap'

export interface UiChampion extends ChampionRecord {
  skinIds?: number[]
  alias?: string
}

export interface UiSkin extends SkinRecord {
  championName?: string
  alias?: string
  slug?: string
  author?: string
  version?: string
}

export interface SkinSwapStats {
  championCount: number
  skinCount: number
  chromaCount: number
  ownedCount: number
  missingCount: number
  roleCount: number
  rootCount: number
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

function strList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => str(item)).filter(Boolean)
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(/[;,]/).map((item) => item.trim()).filter(Boolean)
  }
  return []
}

function deriveInitials(slug: string): string {
  const clean = slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length > 1) {
    return parts.map((part) => part[0] ?? '').join('').slice(0, 4)
  }
  const word = parts[0] ?? ''
  if (word.length <= 2) return word
  return `${word[0] ?? ''}${word[word.length - 1] ?? ''}`
}

/** 官方定位（Fighter / Tank / Mage / Assassin / Marksman / Support） */
export function normalizeRoles(raw: unknown): SkinRoleOption[] {
  const result: SkinRoleOption[] = []
  const push = (keyValue: unknown, labelValue?: unknown): void => {
    const key = str(keyValue).trim()
    if (!key || result.some((item) => item.key === key)) return
    const label = str(labelValue) || SKIN_ROLE_LABELS[key] || key
    result.push({ key, label })
  }

  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      if (typeof item === 'string') {
        item.split(/[,/\s]+/).forEach((key) => push(key))
        return
      }
      const dict = asDict(item)
      if (!dict) return
      push(
        first(dict, ['key', 'id', 'value', 'name', 'role']),
        first(dict, ['label', 'nameZh', 'text', 'title', 'displayName'])
      )
    })
    return result
  }

  const dict = asDict(raw)
  if (dict) {
    Object.entries(dict).forEach(([key, value]) => push(key, value))
  }
  return result
}

export function defaultSkinRoles(): SkinRoleOption[] {
  return Object.entries(SKIN_ROLE_LABELS).map(([key, label]) => ({ key, label }))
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

  const name = str(first(dict, ['name', 'championName', 'displayName']), String(id))
  const title = str(first(dict, ['title', 'championTitle', 'subTitle']))
  const slug = str(first(dict, ['slug', 'enId', 'alias', 'englishName']))
  const initials = str(first(dict, ['initials', 'abbr', 'shortName']), deriveInitials(slug))
  const alias = str(first(dict, ['alias', 'enId']), slug)
  const search = str(
    first(dict, ['search', 'searchText']),
    [name, title, slug, initials, alias].filter(Boolean).join(' ')
  ).toLowerCase()

  return {
    id,
    name,
    title,
    slug,
    initials,
    search,
    roles: normalizeRoles(first(dict, ['roles', 'tags', 'roleList', 'role'])).map((role) => role.key),
    icon: str(first(dict, ['icon', 'image', 'avatar', 'iconUrl'])),
    skinIds,
    skinCount: num(first(dict, ['skinCount', 'skinTotal']), skinIds.length),
    alias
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
  const baseSkinId = num(first(dict, ['baseSkinId', 'parentSkinId'])) || undefined
  const rawChroma = first(dict, ['chroma', 'isChroma', 'chromaFlag'])
  let chroma = false
  let chromaColor = ''

  if (Array.isArray(rawChroma)) {
    chroma = rawChroma.length > 0
    chromaColor = str(rawChroma[0])
  } else if (typeof rawChroma === 'string') {
    chroma = rawChroma.length > 0
    chromaColor = rawChroma
  } else {
    chroma = bool(rawChroma, false)
  }
  if (!chroma) {
    const explicit = first(dict, ['isChroma', 'chromaFlag'])
    if (explicit !== undefined && explicit !== null) {
      chroma = bool(explicit, false)
    } else {
      // 主皮肤的 baseSkinId 等于自身 id（skin_index 里的常态），只有 baseSkinId
      // 存在且不等于自身 id 时才当作炫彩兜底；否则主皮肤会被全部误标成炫彩
      chroma = Boolean(baseSkinId && baseSkinId !== id)
    }
  }
  if (!chromaColor) {
    chromaColor = str(first(dict, ['chromaColor', 'color', 'colorHex']))
  }

  const name = str(first(dict, ['name', 'skinName', 'displayName']), `Skin ${id}`)
  const slug = str(first(dict, ['slug', 'enId']))

  return {
    id,
    name,
    nameZh: str(first(dict, ['nameZh', 'nameCN', 'displayNameZh', 'localName']), name),
    championId,
    championName: str(first(dict, ['championName'])),
    alias: str(first(dict, ['alias']), slug),
    slug,
    baseSkinId,
    chroma,
    chromaColor,
    relativePath: str(first(dict, ['relativePath', 'path'])),
    image: str(first(dict, ['image', 'preview', 'icon', 'tilePath', 'thumbnail', 'imageUrl'])),
    author: str(first(dict, ['author'])),
    version: str(first(dict, ['version', 'patch'])),
    hit: bool(first(dict, ['hit', 'owned', 'hasPack', 'local']), false)
  }
}

export function normalizeNetwork(raw: unknown): SkinNetworkConfig {
  const dict = asDict(raw) ?? {}
  const sources = strList(first(dict, ['sources', 'lines', 'providers']))
  return {
    enabled: bool(first(dict, ['enabled', 'networkEnabled']), true),
    preferred: str(first(dict, ['preferred', 'preferredSource', 'line']), 'GitCode'),
    sources: sources.length ? sources : ['GitCode', 'gh-proxy', 'ghproxy.net', 'GitHub']
  }
}

export function normalizeDiscover(raw: unknown): SkinDiscoverResult {
  const dict = asDict(raw) ?? {}
  const rawSources = Array.isArray(raw)
    ? raw
    : Array.isArray(dict.sources)
      ? (dict.sources as unknown[])
      : []
  const sources: SkinSource[] = rawSources.map((item) => {
    const source = asDict(item) ?? {}
    return {
      root: str(first(source, ['root', 'path', 'directory'])),
      type: (() => {
        const value = str(first(source, ['type', 'source']))
        return value === 'configured' || value === 'common' || value === 'scanned'
          ? value
          : 'scanned' as const
      })(),
      valid: bool(first(source, ['valid', 'ok']), false),
      hits: num(first(source, ['hits', 'hit']), 0),
      sample: num(first(source, ['sample', 'total']), 0)
    }
  })

  const rawZips = Array.isArray(dict.zips)
    ? (dict.zips as unknown[])
    : Array.isArray(dict.archives)
      ? (dict.archives as unknown[])
      : []
  const zips: SkinZipCandidate[] = rawZips.map((item) => {
    const zip = asDict(item)
    if (zip) {
      return {
        path: str(first(zip, ['path', 'file', 'root'])),
        size: num(first(zip, ['size', 'bytes']), 0)
      }
    }
    return { path: str(item), size: 0 }
  }).filter((item) => Boolean(item.path))

  return {
    sources,
    zips,
    best: str(first(dict, ['best', 'bestRoot', 'selected']))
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
  const appliedSkinId = appliedRaw === undefined ? null : num(appliedRaw) || null

  return {
    ready: bool(first(dict, ['ready', 'initialized']), true),
    missing: strList(first(dict, ['missing', 'missingFiles'])),
    enabled: bool(first(dict, ['enabled', 'swapEnabled']), true),
    appliedSkinId,
    appliedSkinName: str(
      first(dict, ['appliedSkinName', 'appliedName']),
      appliedSkinId ? `#${appliedSkinId}` : ''
    ),
    gameDirectory: str(first(dict, ['gameDirectory', 'gameDir', 'directory'])),
    gameDirValid: bool(first(dict, ['gameDirValid', 'gameDirectoryValid']), true),
    gameRunning: bool(first(dict, ['gameRunning', 'isGameRunning'])),
    hookRunning: bool(first(dict, ['hookRunning', 'hookApplied'])),
    watchEnabled: bool(first(dict, ['watchEnabled', 'championWatch']), true),
    watchHint: str(first(dict, ['watchHint'])),
    watchChampionId: num(first(dict, ['watchChampionId', 'followChampionId']), 0),
    autoFallback: bool(first(dict, ['autoFallback']), true),
    overlayEnabled: bool(first(dict, ['overlayEnabled']), true),
    overlayRunning: bool(first(dict, ['overlayRunning'])),
    skillCount: num(first(dict, ['skillCount', 'skillFiles'])),
    skinCount: num(first(dict, ['skinCount', 'skins'])),
    championCount: num(first(dict, ['championCount', 'champions'])),
    skinRoots: strList(first(dict, ['skinRoots', 'roots', 'skinDirectories'])),
    network: normalizeNetwork(first(dict, ['network', 'download'])),
    recentLogs: normalizeLogs(first(dict, ['recentLogs', 'logs'])),
    lastError: str(first(dict, ['lastError', 'error']))
  }
}

export function normalizeStats(raw: unknown): SkinSwapStats {
  const dict = asDict(raw) ?? {}
  return {
    championCount: num(first(dict, ['championCount', 'champions'])),
    skinCount: num(first(dict, ['skinCount', 'skins'])),
    chromaCount: num(first(dict, ['chromaCount', 'chromas'])),
    ownedCount: num(first(dict, ['ownedCount', 'owned', 'hitCount'])),
    missingCount: num(first(dict, ['missingCount', 'missing'])),
    roleCount: num(first(dict, ['roleCount', 'roles'])),
    rootCount: num(first(dict, ['rootCount', 'roots', 'skinRoots']))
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
