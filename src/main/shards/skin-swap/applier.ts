// 移植自 skin-swap-main.js: // src/skin-swap/skin-applier.ts 的 SkinApplier 主流程
// 本地包定位 → aliasArchive 槽位映射 → extractArchive/import → mkoverlay → runoverlay(configless)
import { app } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { championIdOfSkin, type ApplyResult } from '@shared/shards/skin-swap'

import { locateSkinPackage, type SkinRecord } from './catalog'
import {
  ENGINE_DATA_DIRNAME,
  ENGINE_ROOT_DIRNAME,
  MOD_TOOLS_RELATIVE_PATH
} from './context'
import {
  aliasArchive,
  aliasModDirectory,
  extractArchive,
  readArchiveLayout
} from './fantome'
import type { GameDirectoryStatus } from './game-directory'
import {
  checkGameRunning,
  ModToolsError,
  OverlayProcess,
  runModTools
} from './modtools'
import { initWadHashing } from './wad'

export class SkinSwapError extends Error {
  needsElevation = false
}

export interface ApplierOptions {
  engineRoot: string | null
  dataRoot: string
  skinRoots: string[]
  resolveGameDirectory: () => GameDirectoryStatus
  log: (message: string) => void
}

export interface ApplyOutcome extends ApplyResult {
  targetIndex?: number
  overlayWadCount?: number
  overlayWadBytes?: number
}

export function resolveEngineRoot(): string | null {
  const candidates = [
    path.join(process.resourcesPath ?? '', ENGINE_ROOT_DIRNAME),
    path.join(process.resourcesPath ?? '', 'app.asar.unpacked', 'resources', ENGINE_ROOT_DIRNAME),
    path.join(app.getAppPath(), 'resources', ENGINE_ROOT_DIRNAME),
    path.join(app.getAppPath(), '..', 'resources', ENGINE_ROOT_DIRNAME)
  ]
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, MOD_TOOLS_RELATIVE_PATH))) {
      return candidate
    }
  }
  return null
}

export function resolveDataRoot(): string {
  return path.join(app.getPath('userData'), ENGINE_DATA_DIRNAME)
}

export class SkinApplier {
  private readonly _overlay = new OverlayProcess()
  private _hashingReady: Promise<void> | null = null

  constructor(private readonly _options: ApplierOptions) {}

  get engineRootPath(): string | null {
    return this._options.engineRoot
  }

  get skinRoots(): string[] {
    return [...this._options.skinRoots]
  }

  get dataRoot(): string {
    return this._options.dataRoot
  }

  setSkinRoots(roots: string[]): void {
    this._options.skinRoots = [...new Set(roots.filter(Boolean))]
  }

  addSkinRoot(root: string): void {
    if (root && !this._options.skinRoots.includes(root)) {
      this._options.skinRoots.push(root)
    }
  }

  get toolsDir(): string {
    return this._options.engineRoot ? path.join(this._options.engineRoot, 'bin') : ''
  }

  get toolsAvailable(): boolean {
    return Boolean(this.toolsDir && fs.existsSync(path.join(this.toolsDir, 'mod-tools.exe')))
  }

  get overlayRunning(): boolean {
    return this._overlay.running
  }

  get overlayLogTail(): string {
    return this._overlay.tail()
  }

  unapply(): ApplyResult {
    this._overlay.stop()
    this._options.log('Overlay stopped')
    return { ok: true, message: '已取消换肤' }
  }

  private _log(message: string): void {
    this._options.log(message)
  }

  private _clear(dir: string): void {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.mkdirSync(dir, { recursive: true })
  }

  private async _ensureHashing(): Promise<void> {
    if (!this._hashingReady) {
      this._hashingReady = initWadHashing()
    }
    await this._hashingReady
  }

  private get _injectionRoot(): string {
    return path.join(this._options.dataRoot, 'injection')
  }

  private get _modsDir(): string {
    return path.join(this._injectionRoot, 'mods')
  }

  private get _overlayDir(): string {
    return path.join(this._injectionRoot, 'overlay')
  }

  private get _cacheRoot(): string {
    return path.join(this._options.dataRoot, 'cache', 'skins')
  }

  private get _buildStampPath(): string {
    return path.join(this._injectionRoot, 'overlay-build.json')
  }

  private _reusableOverlay(key: string): boolean {
    try {
      if (!fs.existsSync(path.join(this._overlayDir, 'cslol-config.json'))) {
        return false
      }
      if (this._listOverlayWads().count === 0) {
        return false
      }
      const stamp = JSON.parse(fs.readFileSync(this._buildStampPath, 'utf8'))
      return Boolean(stamp && stamp.key === key)
    } catch {
      return false
    }
  }

  private _writeBuildStamp(key: string, skinId: number, targetIndex: number): void {
    try {
      fs.mkdirSync(this._injectionRoot, { recursive: true })
      fs.writeFileSync(
        this._buildStampPath,
        JSON.stringify({ key, skinId, targetIndex, at: Date.now() })
      )
    } catch {
      // 标记写入失败不影响换肤本身
    }
  }

  private _listOverlayWads(): { count: number; bytes: number } {
    const root = this._overlayDir
    let count = 0
    let bytes = 0
    if (!fs.existsSync(root)) {
      return { count, bytes }
    }
    const walk = (dir: string): void => {
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, item.name)
        if (item.isDirectory()) {
          walk(full)
        } else if (item.name.toLowerCase().endsWith('.wad.client')) {
          count++
          try {
            bytes += fs.statSync(full).size
          } catch {
            // 忽略失效文件
          }
        }
      }
    }
    walk(root)
    return { count, bytes }
  }

  private _sourceIndices(record: SkinRecord): number[] {
    const indices = [record.id % 1000]
    const base = (record.baseSkinId ?? 0) % 1000
    if (
      championIdOfSkin(record.baseSkinId ?? 0) === championIdOfSkin(record.id) &&
      !indices.includes(base)
    ) {
      indices.push(base)
    }
    return indices
  }

  async apply(record: SkinRecord, targetSkinId = 0): Promise<ApplyOutcome> {
    const skinId = record.id
    let archive = locateSkinPackage(record.relativePath ?? '', this._options.skinRoots)
    if (!archive) {
      throw new SkinSwapError('未找到本地皮肤包，请先下载该皮肤')
    }
    if (!this.toolsAvailable) {
      throw new SkinSwapError('mod-tools 缺失')
    }

    const gameDirectory = this._options.resolveGameDirectory()
    const gameDir = gameDirectory.directory
    if (!gameDir) {
      throw new SkinSwapError(
        '没有找到英雄联盟的游戏目录，请手动选择游戏安装目录下的 Game 文件夹'
      )
    }
    this._log(`Game directory resolved: ${gameDir} (source=${gameDirectory.source ?? 'unknown'})`)
    const gameCheck = checkGameRunning()
    this._log(`Game process check: running=${gameCheck.running} (${gameCheck.detail})`)
    if (gameCheck.running) {
      throw new SkinSwapError('游戏进程正在运行，请结束本局后再应用其他皮肤')
    }

    this._overlay.stop()
    await this._ensureHashing()

    const toolsDir = this.toolsDir
    try {
      const cacheDir = path.join(this._cacheRoot, String(skinId))
      fs.mkdirSync(cacheDir, { recursive: true })
      const cached = path.join(cacheDir, 'skin.fantome')
      const sourceIndices = this._sourceIndices(record)
      const champion = championIdOfSkin(skinId)
      const sameChampionTarget =
        targetSkinId === 0 || championIdOfSkin(targetSkinId) === champion
      const targetIndex = sameChampionTarget ? (targetSkinId > 0 ? targetSkinId % 1000 : 0) : 0
      const source = fs.readFileSync(archive)
      const layout = readArchiveLayout(source)
      this._log(`Apply requested: skinId=${skinId} targetIndex=${targetIndex} layout=${layout}`)

      const stat = fs.statSync(archive)
      const buildKey = `v2:${skinId}:${targetIndex}:${stat.size}:${stat.mtimeMs}:${gameDir}`
      if (this._reusableOverlay(buildKey)) {
        try {
          const config = path.join(this._overlayDir, 'cslol-config.json')
          const existing = this._listOverlayWads()
          this._overlay.start(toolsDir, this._overlayDir, config, gameDir)
          if ((await this._overlay.settled()) === null) {
            this._log(`复用已构建的覆盖层（skinId=${skinId} wads=${existing.count}）`)
            return {
              ok: true,
              skinId,
              targetSkinId,
              targetIndex,
              mapped: existing.count,
              rebuilt: false,
              overlayWadCount: existing.count,
              overlayWadBytes: existing.bytes,
              message: '已应用（复用覆盖层）'
            }
          }
          this._overlay.stop()
        } catch {
          this._overlay.stop()
          this._log('复用覆盖层失败，改为完整重建')
        }
      }

      let mapped = false
      if (sameChampionTarget && layout === 'packed') {
        for (const sourceIndex of sourceIndices) {
          const rewritten = aliasArchive(source, sourceIndex, targetIndex)
          if (rewritten) {
            fs.writeFileSync(cached, rewritten)
            mapped = true
            this._log(`Slot mapping completed: sourceIndex=${sourceIndex} targetIndex=${targetIndex}`)
            break
          }
        }
        if (!mapped && targetIndex !== 0) {
          throw new SkinSwapError('皮肤包无法映射到客户端选中的槽位')
        }
      }
      if (!mapped) {
        fs.copyFileSync(archive, cached)
      }
      fs.writeFileSync(
        path.join(cacheDir, 'meta.json'),
        JSON.stringify({ skinId, localPath: archive, layout }, null, 2)
      )

      this._clear(this._modsDir)
      const modName = `skin_${skinId}`
      const modDir = path.join(this._modsDir, modName)
      if (layout === 'expanded') {
        const stageRoot = path.join(os.tmpdir(), 'CskinImport')
        fs.mkdirSync(stageRoot, { recursive: true })
        const importStage = fs.mkdtempSync(path.join(stageRoot, `${skinId}-`))
        const stagedMod = path.join(importStage, 'mod')
        try {
          await runModTools(toolsDir, [
            'import', cached, stagedMod, `--game:${gameDir}`, '--noTFT'
          ])
          if (!fs.existsSync(stagedMod)) {
            throw new SkinSwapError('mod-tools import 没有产出 mod 目录')
          }
          fs.cpSync(stagedMod, modDir, { recursive: true })
          if (sameChampionTarget) {
            for (const sourceIndex of sourceIndices) {
              const touched = aliasModDirectory(modDir, sourceIndex, targetIndex)
              if (touched.length) {
                mapped = true
                break
              }
            }
          }
        } finally {
          fs.rmSync(importStage, { recursive: true, force: true })
        }
      } else {
        extractArchive(fs.readFileSync(cached), modDir)
      }

      this._clear(this._overlayDir)
      await runModTools(toolsDir, [
        'mkoverlay',
        this._modsDir,
        this._overlayDir,
        `--game:${gameDir}`,
        `--mods:${modName}`,
        '--noTFT',
        '--ignoreConflict'
      ])
      const config = path.join(this._overlayDir, 'cslol-config.json')
      const { count, bytes } = this._listOverlayWads()
      if (count === 0) {
        throw new SkinSwapError(`mkoverlay 未生成 .wad.client 文件：${this._overlay.tail(600)}`)
      }
      this._overlay.start(toolsDir, this._overlayDir, config, gameDir)
      const exitCode = await this._overlay.settled()
      if (exitCode !== null) {
        const detail = this._overlay.tail(1200)
        this._overlay.stop()
        throw new SkinSwapError(detail || '覆盖层没有启动')
      }
      this._writeBuildStamp(buildKey, skinId, targetIndex)
      this._log(`Overlay armed: skinId=${skinId} wads=${count} bytes=${bytes}`)
      return {
        ok: true,
        skinId,
        targetSkinId,
        targetIndex,
        mapped: mapped ? 1 : 0,
        rebuilt: true,
        overlayWadCount: count,
        overlayWadBytes: bytes,
        message: '已应用'
      }
    } catch (error) {
      this._overlay.stop()
      if (error instanceof ModToolsError) {
        throw new SkinSwapError(error.message)
      }
      throw error
    }
  }
}
