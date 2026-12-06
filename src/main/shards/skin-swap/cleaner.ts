// 清理其他换肤软件残留：修 ACE（ACE 反作弊）扫到劫持 DLL 判作弊导致游戏起不来的问题。
// 语义对齐 py 版 webui_routes.pyc 的 clean_preview / clean_action / _clean_targets / _clean_scan_dir，
// 但按危险等级做三级分级，默认只清安全的（劫持 DLL + 日志），重置级必须用户显式勾选。
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import type {
  CleanExecuteOptions,
  CleanExecuteResult,
  CleanScanResult,
  CleanTargetItem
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

export interface CleanerDeps {
  /** 可注入的运行检测（单测用）；默认 checkGameRunning */
  isGameRunning?: () => boolean
  /** 删除实现（单测断言用）；默认 fs.rmSync */
  removePath?: (target: string) => void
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

function hijackDllName(name: string): boolean {
  return HIJACK_DLL_NAMES.includes(name.toLowerCase())
}

function listHijackDlls(installRoot: string): CleanTargetItem[] {
  const items: CleanTargetItem[] = []
  for (const sub of ['Game', 'LeagueClient']) {
    for (const entry of firstLevelEntries(path.join(installRoot, sub))) {
      if (entry.isFile() && hijackDllName(entry.name)) {
        const full = path.join(installRoot, sub, entry.name)
        items.push(fileItem(`${sub}/${entry.name}`, full))
      }
    }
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

export function scanCleanTargets(gameDirectory: string): CleanScanResult {
  const installRoot = installRootOf(gameDirectory)
  const hijackDlls = listHijackDlls(installRoot)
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
 * 按勾选项执行清理。安全网：所有待删路径 resolve 后必须位于安装根或 ACE 目录内，
 * 越界项直接拒绝并计入 failed，不删除。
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
  const scan = scanCleanTargets(gameDirectory)
  const targets: CleanTargetItem[] = []
  if (options.cleanHijackDlls) {
    targets.push(...scan.hijackDlls)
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
