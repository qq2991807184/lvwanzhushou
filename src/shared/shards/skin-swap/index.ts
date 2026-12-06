export const SKIN_SWAP_MAIN_NAMESPACE = 'skin-swap-main'
export const SKIN_SWAP_RENDERER_NAMESPACE = 'skin-swap-renderer'

/** 皮肤 id = championId * 1000 + skinIndex */
export const championIdOfSkin = (skinId: number): number => Math.floor(skinId / 1000)

export interface SkinRecord {
  id: number
  name: string
  championId: number
  championName?: string
  alias?: string
  slug?: string
  baseSkinId?: number
  relativePath?: string
  chroma?: string[]
}

export interface ChampionRecord {
  id: number
  name: string
  alias?: string
  title?: string
  skinIds?: number[]
}

export interface SkinSwapStateSnapshot {
  ready: boolean
  enabled: boolean
  appliedSkinId: number | null
  gameDirectory: string
  gameRunning: boolean
  overlayRunning: boolean
  skillCount: number
  skinCount: number
  championCount: number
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
