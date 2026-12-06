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

// ---------- 清理其他换肤软件残留（对齐 py 版 clean_preview / clean_action） ----------

export interface CleanTargetItem {
  /** 展示用相对路径 */
  label: string
  path: string
  kind: 'dir' | 'file'
  size: number
  fileCount?: number
  dirCount?: number
  /** 劫持 DLL 来源识别结果（仅 hijackDlls 里的文件携带） */
  origin?: HijackDllOrigin
  /** 签名者 / 版本信息的展示文本 */
  source?: string
  /** 隐藏/系统属性（正规游戏文件不会隐藏自己，非法注入的强特征） */
  hidden?: boolean
}

/**
 * 劫持 DLL 来源分类：
 * - skin-tool：数字签名识别为换肤工具（如 PenguLoader / 小鲸鱼客户端皮肤解锁），默认勾选
 * - official：Riot 官方签名文件，强制保护不删
 * - tencent：腾讯系组件（WeGame 等），默认不勾、建议保留
 * - unknown：识别不了来源——外挂脚本也可能用这些名字注入，默认不勾、由用户决定
 */
export type HijackDllOrigin = 'skin-tool' | 'official' | 'tencent' | 'unknown'

export interface CleanScanResult {
  gameDirectory: string
  /** Game/LeagueClient 目录下被发现的已知劫持 DLL（d3d9.dll / netbios.dll / version.dll 等） */
  hijackDlls: CleanTargetItem[]
  /** 日志 / 崩溃转储等安全可清理项 */
  safeItems: CleanTargetItem[]
  /** 重置级清单（py 版白名单语义：Game 除 config/data、LeagueClient 除 config/plugins） */
  resetItems: CleanTargetItem[]
  /** 反作弊残留目录（C:\Program Files\AntiCheatExpert 等） */
  aceDirs: CleanTargetItem[]
  totalSize: number
}

export interface CleanExecuteOptions {
  cleanHijackDlls: boolean
  /**
   * 劫持 DLL 精确清单：UI 按来源分组勾选后传入选中文件路径。
   * 传入时只删清单内且存在于扫描结果中的文件；不传时只清已识别为换肤工具来源的。
   */
  hijackPaths?: string[]
  cleanSafeItems: boolean
  /** 重置级清理依赖客户端文件校验自修复，必须用户显式勾选 */
  cleanResetItems: boolean
  cleanAceDirs: boolean
}

export interface CleanExecuteResult {
  removed: number
  removedSize: number
  failed: string[]
  logs: string[]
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
  /** 上次执行残留清理的时间戳（新增字段置于末尾，保持 snapshot 兼容） */
  lastCleanAt?: number | null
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
