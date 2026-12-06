export const SKIN_SWAP_MAIN_NAMESPACE = 'skin-swap-main'
export const SKIN_SWAP_RENDERER_NAMESPACE = 'skin-swap-renderer'

/** 皮肤 id = championId * 1000 + skinIndex */
export const championIdOfSkin = (skinId: number): number => Math.floor(skinId / 1000)

/** 官方定位（ddragon tags 的六种），与 py 版 LOOT_TAG_LABELS 一致 */
export const SKIN_ROLE_LABELS: Record<string, string> = {
  Fighter: '战士',
  Tank: '坦克',
  Mage: '法师',
  Assassin: '刺客',
  Marksman: '射手',
  Support: '辅助'
}

/** 英雄条目。search 是四合一检索串：中文名 + 称号 + 英文 slug + 首字母 */
export interface ChampionRecord {
  id: number
  /** 英雄本名（如「亚索」） */
  name: string
  /** 称号（如「疾风剑豪」） */
  title: string
  /** 英文 slug（如「Yasuo」） */
  slug: string
  /** 英文首字母（如「ys」） */
  initials: string
  /** 四合一检索串，小写 */
  search: string
  /** 官方定位 key 数组（Fighter / Assassin ...） */
  roles: string[]
  icon: string
  skinCount: number
  skinIds?: number[]
  alias?: string
}

export interface SkinRecord {
  id: number
  /** 英文原名 */
  name: string
  /** 中文名（skin_names_zh_CN.json） */
  nameZh: string
  championId: number
  championName?: string
  alias?: string
  slug?: string
  baseSkinId?: number
  /** 是否为炫彩 */
  chroma: boolean
  /** 炫彩色值（#RRGGBB） */
  chromaColor: string
  relativePath?: string
  /** 远程预览图 URL（ddragon / communitydragon） */
  image: string
  author?: string
  version?: string
  /** 本地皮肤包是否命中（fantome 文件存在） */
  hit: boolean
}

export interface SkinRoleOption {
  key: string
  label: string
}

export interface SkinSource {
  root: string
  type: 'configured' | 'common' | 'scanned'
  valid: boolean
  hits: number
  sample: number
}

export interface SkinZipCandidate {
  path: string
  size: number
}

export interface SkinDiscoverResult {
  sources: SkinSource[]
  zips: SkinZipCandidate[]
  best: string
}

export interface SkinNetworkConfig {
  enabled: boolean
  preferred: string
  sources: string[]
}

export interface SkinSwapStateSnapshot {
  ready: boolean
  missing: string[]
  enabled: boolean
  appliedSkinId: number | null
  appliedSkinName: string
  gameDirectory: string
  gameDirValid: boolean
  gameRunning: boolean
  hookRunning: boolean
  watchEnabled: boolean
  watchHint: string
  watchChampionId: number
  autoFallback: boolean
  overlayEnabled: boolean
  overlayRunning: boolean
  skillCount: number
  skinCount: number
  championCount: number
  skinRoots: string[]
  network: SkinNetworkConfig
  recentLogs: string[]
  lastError: string
}

export interface GameDirectoryInfo {
  directory: string
  source: string
  valid: boolean
}

export interface ApplyResult {
  ok: boolean
  skinId?: number
  targetSkinId?: number
  mapped?: number
  rebuilt?: boolean
  message: string
}
