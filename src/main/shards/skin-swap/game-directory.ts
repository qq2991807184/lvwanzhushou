// 移植自 skin-swap-main.js: // src/skin-swap/game-path.ts + game-directory-loader.ts
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const GAME_EXECUTABLE = 'League of Legends.exe'
const GAME_PROCESS_NAME = process.platform === 'win32' ? 'League of Legends.exe' : 'League of Legends'
const CLIENT_UX_PROCESS_NAME = process.platform === 'win32' ? 'LeagueClientUx.exe' : 'LeagueClientUx'
const GAME_DIRECTORY_STORE_FILENAME = 'game-directory.json'

const RELATIVE_CANDIDATES = [
  ['英雄联盟', 'Game'],
  ['League of Legends', 'Game'],
  ['wegameapps', '英雄联盟', 'Game'],
  ['Program Files', '腾讯游戏', '英雄联盟', 'Game'],
  ['Program Files (x86)', '腾讯游戏', '英雄联盟', 'Game'],
  ['Riot Games', 'League of Legends', 'Game']
]
const GAME_SUBDIRECTORIES = [
  'Game',
  path.join('英雄联盟', 'Game'),
  path.join('League of Legends', 'Game')
]
const WEGAME_ROOT_NAMES = ['WeGameApps', 'wegameapps', 'WeGame', 'wegame']
const WEGAME_GAME_TAILS = [
  ['Game'],
  ['League of Legends', 'Game'],
  ['英雄联盟', 'Game']
]
const EXPERIMENTAL_SERVER_PATTERN = /体验服|测试服|体验|PBE|test|beta|ptr|训练/i

export interface GameDirectoryStatus {
  directory: string | null
  source: string | null
  exists: boolean
  manualDirectory: string | null
}

export function isGameDirectory(dir: string | null | undefined): boolean {
  try {
    return Boolean(dir) && fs.existsSync(path.join(dir!, GAME_EXECUTABLE))
  } catch {
    return false
  }
}

export function normalizeGameDirectory(dir: string | null | undefined): string | null {
  const trimmed = (dir ?? '').trim().replace(/^"|"$/g, '')
  if (!trimmed) {
    return null
  }
  if (isGameDirectory(trimmed)) {
    return trimmed
  }
  for (const sub of GAME_SUBDIRECTORIES) {
    const candidate = path.join(trimmed, sub)
    if (isGameDirectory(candidate)) {
      return candidate
    }
  }
  return null
}

export function extractExecutablePathFromCommandLine(commandLine: string | null | undefined): string | null {
  const trimmed = (commandLine ?? '').trim()
  if (!trimmed) {
    return null
  }
  if (trimmed.startsWith('"')) {
    return trimmed.slice(1).split('"')[0] || null
  }
  const flagIndex = trimmed.indexOf(' --')
  const raw = (flagIndex === -1 ? trimmed : trimmed.slice(0, flagIndex)).trim()
  return raw || null
}

export function deriveGameDirectoryFromExecutable(exePath: string): string | null {
  const executableDir = path.dirname(exePath)
  if (isGameDirectory(executableDir)) {
    return executableDir
  }
  return normalizeGameDirectory(path.dirname(executableDir))
}

export function scanCommonGameDirectories(platform = process.platform): string | null {
  if (platform !== 'win32') {
    return null
  }
  const drives: string[] = []
  for (let code = 'C'.charCodeAt(0); code <= 'Z'.charCodeAt(0); code++) {
    const drive = `${String.fromCharCode(code)}:\\`
    if (fs.existsSync(drive)) {
      drives.push(drive)
    }
  }
  for (const drive of drives) {
    for (const segments of RELATIVE_CANDIDATES) {
      const candidate = path.join(drive, ...segments)
      if (isGameDirectory(candidate)) {
        return candidate
      }
    }
  }
  for (const drive of drives) {
    for (const wegameRoot of WEGAME_ROOT_NAMES) {
      const root = path.join(drive, wegameRoot)
      if (!fs.existsSync(root)) {
        continue
      }
      let names: string[] = []
      try {
        names = fs.readdirSync(root)
      } catch {
        continue
      }
      for (const name of names) {
        if (EXPERIMENTAL_SERVER_PATTERN.test(name)) {
          continue
        }
        for (const tail of WEGAME_GAME_TAILS) {
          const candidate = path.join(root, name, ...tail)
          if (isGameDirectory(candidate)) {
            return candidate
          }
        }
      }
    }
  }
  try {
    const programData = process.env.ProgramData || 'C:\\ProgramData'
    const manifest = path.join(programData, 'Riot Games', 'RiotClientInstalls.json')
    if (fs.existsSync(manifest)) {
      const json = JSON.parse(fs.readFileSync(manifest, 'utf8'))
      for (const installDir of Object.keys(json.associated_client ?? {})) {
        const normalized = normalizeGameDirectory(installDir)
        if (normalized) {
          return normalized
        }
      }
    }
  } catch {
    // 忽略损坏的清单
  }
  return null
}

function commandLinesFor(processName: string): string[] {
  if (process.platform !== 'win32') {
    return []
  }
  try {
    const output = execFileSync('wmic', ['process', 'where', `name='${processName}'`, 'get', 'CommandLine'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 8_000
    })
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  } catch {
    return []
  }
}

function detectFromRunningClient(): string | null {
  for (const processName of [GAME_PROCESS_NAME, CLIENT_UX_PROCESS_NAME]) {
    for (const line of commandLinesFor(processName)) {
      const exePath = extractExecutablePathFromCommandLine(line)
      if (!exePath) {
        continue
      }
      const directory = deriveGameDirectoryFromExecutable(exePath)
      if (directory) {
        return directory
      }
    }
  }
  return null
}

interface Store {
  manual: string | null
  lastKnown: string | null
}

export class GameDirectoryLoader {
  private _store: Store

  constructor(
    private readonly _dataRoot: string,
    private readonly _log: (message: string) => void = () => {}
  ) {
    this._store = this._readStore()
  }

  private get _storePath(): string {
    return path.join(this._dataRoot, GAME_DIRECTORY_STORE_FILENAME)
  }

  private _readStore(): Store {
    try {
      const raw = fs.readFileSync(this._storePath, 'utf8')
      const parsed = JSON.parse(raw)
      return {
        manual: typeof parsed.manual === 'string' ? parsed.manual : null,
        lastKnown: typeof parsed.lastKnown === 'string' ? parsed.lastKnown : null
      }
    } catch {
      return { manual: null, lastKnown: null }
    }
  }

  private _writeStore(): void {
    try {
      fs.mkdirSync(this._dataRoot, { recursive: true })
      fs.writeFileSync(this._storePath, JSON.stringify(this._store, null, 2))
    } catch (error) {
      this._log(`Failed to persist game directory: ${String(error)}`)
    }
  }

  private _remember(directory: string): void {
    if (this._store.lastKnown === directory) {
      return
    }
    this._store.lastKnown = directory
    this._writeStore()
  }

  status(): GameDirectoryStatus {
    const resolved = this._resolveSyncLayers()
    return {
      directory: resolved.directory,
      source: resolved.source,
      exists: resolved.directory ? isGameDirectory(resolved.directory) : false,
      manualDirectory: this._store.manual
    }
  }

  resolve(options?: { skipManual?: boolean }): GameDirectoryStatus {
    const resolved = this._resolveSyncLayers(options)
    if (resolved.directory) {
      return { ...resolved, exists: true, manualDirectory: this._store.manual }
    }
    const fromProcess = detectFromRunningClient()
    if (fromProcess) {
      this._remember(fromProcess)
      return {
        directory: fromProcess,
        source: 'client-process',
        exists: true,
        manualDirectory: this._store.manual
      }
    }
    return { ...resolved, exists: false, manualDirectory: this._store.manual }
  }

  detect(): GameDirectoryStatus {
    const resolved = this.resolve({ skipManual: true })
    this._log(`Game directory detection finished: ${resolved.directory ?? '<none>'}`)
    return resolved
  }

  setManualDirectory(directory: string): GameDirectoryStatus {
    const normalized = normalizeGameDirectory(directory ?? '')
    if (!normalized) {
      return this.status()
    }
    this._store.manual = normalized
    this._store.lastKnown = normalized
    this._writeStore()
    return {
      directory: normalized,
      source: 'manual',
      exists: true,
      manualDirectory: normalized
    }
  }

  clearManualDirectory(): GameDirectoryStatus {
    this._store.manual = null
    this._writeStore()
    return this.status()
  }

  private _resolveSyncLayers(options?: { skipManual?: boolean }): {
    directory: string | null
    source: string | null
  } {
    if (!options?.skipManual) {
      const fromManual = normalizeGameDirectory(this._store.manual ?? '')
      if (fromManual) {
        return { directory: fromManual, source: 'manual' }
      }
    }
    const fromEnv = normalizeGameDirectory((process.env.AATROX_GAME_DIR ?? '').trim())
    if (fromEnv) {
      this._remember(fromEnv)
      return { directory: fromEnv, source: 'env' }
    }
    if (this._store.lastKnown && isGameDirectory(this._store.lastKnown)) {
      return { directory: this._store.lastKnown, source: 'cached' }
    }
    const fromScan = scanCommonGameDirectories()
    if (fromScan) {
      this._remember(fromScan)
      return { directory: fromScan, source: 'scan' }
    }
    return { directory: null, source: null }
  }
}
