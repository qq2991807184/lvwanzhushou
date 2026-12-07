// 清理其他换肤软件残留：修 ACE（ACE 反作弊）扫到劫持 DLL 判作弊导致游戏起不来的问题。
// 语义对齐 py 版 webui_routes.pyc 的 clean_preview / clean_action / _clean_targets / _clean_scan_dir，
// 但按危险等级做三级分级，默认只清安全的（劫持 DLL + 日志），重置级必须用户显式勾选。
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

import fs from 'node:fs'
import path from 'node:path'

import type {
  CleanExecuteOptions,
  CleanExecuteResult,
  CleanScanResult,
  CleanTargetItem,
  HijackDllOrigin
} from '@shared/shards/skin-swap'

import { checkGameRunning } from './modtools'

/** 已知换肤工具释放的劫持/注入 DLL 名单（大小写不敏感），只扫 Game/ 与 LeagueClient/ 一级目录 */
export const HIJACK_DLL_NAMES: readonly string[] = [
  'd3d9.dll',
  'd3d9x.dll',
  'netbios.dll',
  'version.dll',
  'dxgi.dll',
  'dinput8.dll',
  'winmm.dll',
  'dsound.dll',
  'ddraw.dll',
  'xinput1_3.dll',
  'd3d10.dll',
  'd3d11.dll',
  'shellhook.dll'
]

/** py 版固定清理目录（相对安装根，存在才列出），日志/崩溃转储/炫彩截图缓存等安全项 */
export const CLEAN_DIRS: readonly string[] = [
  'Logs',
  'Crashes',
  'Game/Logs',
  'LeagueClient/Logs',
  'LeagueClient/CrashDumps',
  'Plugins/ChromaScreens'
]

/** safeItems 附加文件模式：日志 / 崩溃转储 / 临时文件 */
const CLEAN_FILE_PATTERNS = /\.(log|dmp|tmp)$/i

/** py 版重置级白名单语义：这些目录/后缀保留，其余全清 */
const RESET_KEEP_DIRS: Record<string, ReadonlySet<string>> = {
  Game: new Set(['config', 'data']),
  LeagueClient: new Set(['config', 'plugins'])
}
const RESET_KEEP_FILE_PATTERN = /\.(cfg|ini)$/i

/** ACE 反作弊残留目录（py 版 _clean_targets 固定项） */
export const ACE_DIRS: readonly string[] = [
  'C:\\Program Files\\AntiCheatExpert',
  'C:\\ProgramData\\AntiCheatExpert'
]

/** 单个 DLL 的签名/版本信息（PowerShell 读取或测试注入） */
export interface HijackDllSignature {
  signer: string
  company: string
  product: string
  description: string
  /** Windows 文件属性串（含 Hidden/System 即视为隐藏文件，正规游戏文件不会带） */
  attributes?: string
}

export interface CleanerDeps {
  /** 可注入的运行检测（单测用）；默认 checkGameRunning */
  isGameRunning?: () => boolean
  /** 删除实现（单测断言用）；默认 fs.rmSync */
  removePath?: (target: string) => void
  /** 签名读取实现（单测注入用）；默认 PowerShell 批量读取 */
  readSignatures?: (paths: string[]) => Promise<Map<string, HijackDllSignature>>
}

function isWithin(target: string, root: string): boolean {
  const resolvedTarget = path.resolve(target)
  const resolvedRoot = path.resolve(root)
  return resolvedTarget === resolvedRoot || resolvedTarget.startsWith(resolvedRoot + path.sep)
}

function statSize(target: string): number {
  try {
    return fs.statSync(target).size
  } catch {
    return 0
  }
}

function walkDirStats(dir: string): { size: number; fileCount: number; dirCount: number } {
  let size = 0
  let fileCount = 0
  let dirCount = 0
  const walk = (current: string): void => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        dirCount++
        walk(full)
      } else if (entry.isFile()) {
        fileCount++
        size += statSize(full)
      }
    }
  }
  walk(dir)
  return { size, fileCount, dirCount }
}

function fileItem(label: string, target: string): CleanTargetItem {
  return { label, path: target, kind: 'file', size: statSize(target) }
}

function dirItem(label: string, target: string): CleanTargetItem {
  const stats = walkDirStats(target)
  return {
    label,
    path: target,
    kind: 'dir',
    size: stats.size,
    fileCount: stats.fileCount,
    dirCount: stats.dirCount
  }
}

function firstLevelEntries(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

/**
 * 安装根 = Game 目录的上一级（gameDirectory 来自 game-directory.ts 的 status()，
 * 恒为含 League of Legends.exe 的 Game 目录；其余情况按自身兜底）。
 */
function installRootOf(gameDirectory: string): string {
  const resolved = path.resolve(gameDirectory)
  return path.basename(resolved).toLowerCase() === 'game' ? path.dirname(resolved) : resolved
}

/**
 * DLL 来源识别：读数字签名 + PE 版本信息，把劫持 DLL 归到四类来源。
 * 识别不了的标 unknown 并默认不勾——外挂脚本也可能用这些名字注入，不能替用户决定删不删。
 */
export function classifyDllOrigin(
  signer: string,
  company: string,
  product: string,
  description: string
): HijackDllOrigin {
  const text = `${signer} ${company} ${product} ${description}`.toLowerCase()
  if (text.includes('riot games') || text.includes('riot')) {
    return 'official'
  }
  if (text.includes('pengu')) {
    return 'skin-tool'
  }
  if (text.includes('tencent') || text.includes('腾讯') || text.includes('wegame')) {
    return 'tencent'
  }
  // 微软签名的系统运行库（如 xinput1_3.dll / dinput8.dll）是游戏自带组件，
  // 名单按文件名匹配会误报，必须归入受保护来源而不是「来源不明」
  if (text.includes('microsoft') || text.includes('微软')) {
    return 'official'
  }
  return 'unknown'
}

// eslint-disable-next-line @typescript-eslint/no-empty-interface
interface DllSignatureInfo extends HijackDllSignature {}

/**
 * 批量读 DLL 签名信息（一次 PowerShell 进程搞定，逐条 tab 分隔）。
 * 非 Windows / PowerShell 失败时返回空 Map，调用方按 unknown 兜底。
 */
async function readDllSignatures(paths: string[]): Promise<Map<string, HijackDllSignature>> {
  const result = new Map<string, DllSignatureInfo>()
  if (process.platform !== 'win32' || !paths.length) {
    return result
  }
  // 每条路径一个命令段；字段用 tab（[char]9）分隔，避免路径含空格干扰
  const seg = (p: string): string => {
    const q = p.replace(/'/g, "''")
    return (
      `$i = Get-Item -LiteralPath '${q}'; ` +
      `$s = Get-AuthenticodeSignature -LiteralPath '${q}' -ErrorAction SilentlyContinue; ` +
      `Write-Output (@($i.FullName, $s.SignerCertificate.Subject, ` +
      `$i.VersionInfo.CompanyName, $i.VersionInfo.ProductName, ` +
      `$i.VersionInfo.FileDescription, $i.Attributes) -join ([string][char]9))`
    )
  }
  const script =
    '$OutputEncoding = [Console]::OutputEncoding = [Text.Encoding]::UTF8; ' + paths.map(seg).join('; ')
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: 20_000, maxBuffer: 4 * 1024 * 1024 }
    )
    for (const line of stdout.split(/\r?\n/)) {
      const parts = line.split('\t')
      if (parts.length < 5) continue
      const [full, signer, company, product, description, attributes] = parts
      if (full && full.toLowerCase().endsWith('.dll')) {
        result.set(full.toLowerCase(), {
          signer: signer || '',
          company: company || '',
          product: product || '',
          description: description || '',
          attributes: attributes || ''
        })
      }
    }
  } catch {
    // PowerShell 不可用/超时：全部按 unknown 处理
  }
  return result
}

/** 签名信息转展示文本：签了名给签名者，没签名标注「无数字签名」 */
function describeSource(info: DllSignatureInfo | undefined): string {
  if (!info) {
    return '未识别（签名读取不可用）'
  }
  const signer = info.signer.trim()
  if (signer) {
    return signer
  }
  const meta = [info.company, info.product, info.description].map((s) => s.trim()).filter(Boolean)
  return meta.length ? `无数字签名（${meta.join(' / ')}）` : '无数字签名、无版本信息'
}

async function listHijackDlls(
  installRoot: string,
  deps: CleanerDeps = {}
): Promise<CleanTargetItem[]> {
  // 候选集收窄：换肤工具实际只会丢「经典劫持名 DLL」（proxy 劫持名名单），
  // 再加一条兜底——带隐藏/系统属性的 DLL（非法注入的强特征）。
  // 其余非官方签名的 DLL（腾讯组件、游戏自带运行库等）不进清单，避免清理面板一大屏噪音。
  const found: { label: string; full: string }[] = []
  for (const sub of ['Game', 'LeagueClient']) {
    for (const entry of firstLevelEntries(path.join(installRoot, sub))) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.dll')) {
        const full = path.join(installRoot, sub, entry.name)
        found.push({ label: `${sub}/${entry.name}`, full })
      }
    }
  }
  if (!found.length) {
    return []
  }
  const proxyNameSet = new Set(HIJACK_DLL_NAMES.map((name) => name.toLowerCase()))
  const readSignatures = deps.readSignatures ?? readDllSignatures
  const signatures = await readSignatures(found.map((f) => f.full))
  const items: CleanTargetItem[] = []
  for (const f of found) {
    const info = signatures.get(f.full.toLowerCase())
    const origin = info
      ? classifyDllOrigin(info.signer, info.company, info.product, info.description)
      : 'unknown'
    // 隐藏/系统属性是非法注入的强特征（正规游戏文件不会隐藏自己）：即使有签名也降级为 unknown
    const hidden = /hidden|system/i.test(info?.attributes ?? '')
    const inProxyList = proxyNameSet.has(path.basename(f.full).toLowerCase())
    if (!inProxyList && !hidden) {
      continue
    }
    if (origin === 'official' && !hidden) {
      continue
    }
    items.push({
      ...fileItem(f.label, f.full),
      origin: hidden ? 'unknown' : origin,
      source: hidden ? `${describeSource(info)}（隐藏/系统属性）` : describeSource(info),
      hidden: hidden || undefined
    })
  }
  return items
}

function listSafeItems(installRoot: string): CleanTargetItem[] {
  const items: CleanTargetItem[] = []
  for (const rel of CLEAN_DIRS) {
    const full = path.join(installRoot, ...rel.split('/'))
    if (!fs.existsSync(full)) {
      continue
    }
    items.push(dirItem(rel, full))
  }
  for (const sub of ['Game', 'LeagueClient']) {
    for (const entry of firstLevelEntries(path.join(installRoot, sub))) {
      if (entry.isFile() && CLEAN_FILE_PATTERNS.test(entry.name)) {
        const full = path.join(installRoot, sub, entry.name)
        items.push(fileItem(`${sub}/${entry.name}`, full))
      }
    }
  }
  return items
}

/**
 * 重置级清单（py 版白名单语义，标注清楚）：
 * Game/ 一级：目录除 config、data 全列；文件除 .cfg/.ini 全列。
 * LeagueClient/ 一级：目录除 config、plugins 全列；文件同上。
 * 官方文件被误删时由客户端启动时的完整性校验自修复，但仍属重置级，必须显式勾选。
 */
function listResetItems(installRoot: string): CleanTargetItem[] {
  const items: CleanTargetItem[] = []
  for (const sub of Object.keys(RESET_KEEP_DIRS)) {
    const keepDirs = RESET_KEEP_DIRS[sub]
    for (const entry of firstLevelEntries(path.join(installRoot, sub))) {
      if (keepDirs.has(entry.name.toLowerCase())) {
        continue
      }
      if (entry.isFile() && RESET_KEEP_FILE_PATTERN.test(entry.name)) {
        continue
      }
      const full = path.join(installRoot, sub, entry.name)
      const label = `${sub}/${entry.name}`
      items.push(entry.isDirectory() ? dirItem(label, full) : fileItem(label, full))
    }
  }
  return items
}

function listAceDirs(): CleanTargetItem[] {
  return ACE_DIRS.filter((dir) => fs.existsSync(dir)).map((dir) => dirItem(dir, dir))
}

export async function scanCleanTargets(
  gameDirectory: string,
  deps: CleanerDeps = {}
): Promise<CleanScanResult> {
  const installRoot = installRootOf(gameDirectory)
  const hijackDlls = await listHijackDlls(installRoot, deps)
  const safeItems = listSafeItems(installRoot)
  const resetItems = listResetItems(installRoot)
  const aceDirs = listAceDirs()
  const totalSize = [...hijackDlls, ...safeItems, ...resetItems, ...aceDirs].reduce(
    (sum, item) => sum + item.size,
    0
  )
  return { gameDirectory: gameDirectory, hijackDlls, safeItems, resetItems, aceDirs, totalSize }
}

/**
 * 按勾选项执行清理。安全网：
 * 1. 所有待删路径 resolve 后必须位于安装根或 ACE 目录内，越界项直接拒绝并计入 failed；
 * 2. Riot 官方签名的 DLL 强制跳过（即使被勾选也不删，官方文件删了游戏起不来）；
 * 3. 劫持 DLL 走 hijackPaths 白名单（UI 按来源分组勾选后传入选中路径），只删名单内的。
 * 游戏运行中直接返回失败（劫持 DLL 被占用删不掉，且运行中清理毫无意义）。
 */
export async function executeClean(
  gameDirectory: string,
  options: CleanExecuteOptions,
  deps: CleanerDeps = {}
): Promise<CleanExecuteResult> {
  const isGameRunning = deps.isGameRunning ?? (() => checkGameRunning().running)
  const removePath =
    deps.removePath ??
    ((target: string) => {
      fs.rmSync(target, { recursive: true, force: true })
    })

  const logs: string[] = []
  const failed: string[] = []

  if (isGameRunning()) {
    logs.push('游戏正在运行，请先完全退出游戏后再执行清理')
    return { removed: 0, removedSize: 0, failed: ['游戏正在运行，请先完全退出游戏后再执行清理'], logs }
  }

  const installRoot = installRootOf(gameDirectory)
  if (!fs.existsSync(installRoot)) {
    logs.push(`安装根不存在：${installRoot}`)
    return { removed: 0, removedSize: 0, failed: [installRoot], logs }
  }

  const allowedRoots = [installRoot, ...ACE_DIRS]
  const scan = await scanCleanTargets(gameDirectory, deps)
  const targets: CleanTargetItem[] = []
  if (options.cleanHijackDlls) {
    if (options.hijackPaths?.length) {
      // 按用户勾选的文件清单清理；名单外的一律不碰
      for (const selected of options.hijackPaths) {
        const resolved = path.resolve(selected)
        const item = scan.hijackDlls.find((d) => path.resolve(d.path) === resolved)
        if (!item) {
          logs.push(`忽略名单外路径：${selected}`)
          continue
        }
        if (item.origin === 'official') {
          logs.push(`跳过官方签名文件（不建议删除）：${item.label}`)
          continue
        }
        targets.push(item)
      }
    } else {
      // 兼容旧布尔勾选：只清已识别为换肤工具来源的，unknown 不删
      targets.push(...scan.hijackDlls.filter((item) => item.origin === 'skin-tool'))
    }
  }
  if (options.cleanSafeItems) {
    targets.push(...scan.safeItems)
  }
  if (options.cleanResetItems) {
    targets.push(...scan.resetItems)
  }
  if (options.cleanAceDirs) {
    targets.push(...scan.aceDirs)
  }

  let removed = 0
  let removedSize = 0

  for (const target of targets) {
    // 安全网：路径必须落在安装根或 ACE 目录内，防越界误删
    if (!allowedRoots.some((root) => isWithin(target.path, root))) {
      const message = `拒绝越界路径：${target.path}`
      logs.push(message)
      failed.push(target.path)
      continue
    }
    try {
      removePath(target.path)
      removed += 1
      removedSize += target.size
      logs.push(`已删除 ${target.label}（${target.size} 字节）`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      logs.push(`删除失败 ${target.label}：${message}`)
      failed.push(target.path)
    }
  }

  if (!targets.length) {
    logs.push('未勾选任何清理项，未删除任何内容')
  } else {
    logs.push(`清理完成：删除 ${removed} 项 / ${removedSize} 字节，失败 ${failed.length} 项`)
  }
  return { removed, removedSize, failed, logs }
}

/** taskkill 兜底：py 版 clean_action 在删除前先关闭占用进程（当前仅在确认需要时手动调用） */
export function killLeagueProcesses(): void {
  if (process.platform !== 'win32') {
    return
  }
  for (const image of ['LeagueClient.exe', 'LeagueClientUx.exe', 'League of Legends.exe']) {
    try {
      execFileSync('taskkill', ['/F', '/IM', image, '/T'], { stdio: 'ignore', timeout: 8_000 })
    } catch {
      // 没有该进程
    }
  }
}
