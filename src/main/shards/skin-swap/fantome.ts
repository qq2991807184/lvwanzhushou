// 移植自 skin-swap-main.js: // src/skin-swap/fantome.ts
// 原版用 fflate 的 unzipSync/zipSync，这里保持一致；路径校验（zip slip 防护）
// 与 archive layout 判定逻辑逐行保留。
import fs from 'node:fs'
import path from 'node:path'

import { unzipSync, zipSync } from 'fflate'

import { aliasWad } from './wad'

export class FantomeError extends Error {}

interface ArchiveEntry {
  name: string
  data: Buffer
}

function normalizeEntryName(name: string): string {
  return name.replace(/\\/g, '/')
}

function assertSafeEntryName(name: string): void {
  const normalized = normalizeEntryName(name)
  const parts = normalized.split('/').filter(Boolean)
  if (
    normalized.startsWith('/') ||
    parts.includes('..') ||
    (normalized.length >= 2 && /[a-z]/i.test(normalized[0]) && normalized[1] === ':')
  ) {
    throw new FantomeError(`skin package contains an invalid path: ${name}`)
  }
}

function readArchive(buffer: Buffer): ArchiveEntry[] {
  let entries: ArchiveEntry[]
  try {
    const extracted = unzipSync(new Uint8Array(buffer))
    entries = Object.entries(extracted)
      .filter(([name]) => !name.endsWith('/'))
      .map(([name, data]) => {
        assertSafeEntryName(name)
        return { name, data: Buffer.from(data) }
      })
  } catch (error) {
    if (error instanceof FantomeError) {
      throw error
    }
    throw new FantomeError(`skin package is not a valid fantome archive: ${String(error)}`)
  }
  return entries
}

export function readArchiveLayout(buffer: Buffer): 'packed' | 'expanded' {
  const entries = readArchive(buffer)
  let packedWads = 0
  let expandedFiles = 0
  for (const entry of entries) {
    const lowered = normalizeEntryName(entry.name).toLowerCase()
    if (!lowered.startsWith('wad/') || lowered.endsWith('/')) {
      continue
    }
    if (lowered.endsWith('.wad.client')) {
      packedWads++
    } else if (lowered.includes('.wad.client/')) {
      expandedFiles++
    }
  }
  if (expandedFiles > 0) {
    return 'expanded'
  }
  if (packedWads > 0) {
    return 'packed'
  }
  throw new FantomeError('skin package contains no packed or expanded WAD entries')
}

export function extractArchive(buffer: Buffer, destination: string): void {
  const entries = readArchive(buffer)
  fs.rmSync(destination, { recursive: true, force: true })
  fs.mkdirSync(destination, { recursive: true })
  for (const entry of entries) {
    const target = path.join(destination, entry.name)
    const root = path.resolve(destination)
    const resolved = path.resolve(target)
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      throw new FantomeError('skin package contains an invalid path')
    }
    fs.mkdirSync(path.dirname(resolved), { recursive: true })
    fs.writeFileSync(resolved, entry.data)
  }
}

export function aliasArchive(
  buffer: Buffer,
  sourceIndex: number,
  targetIndex: number
): Buffer | null {
  const entries = readArchive(buffer)
  let recognized = false
  const rewritten = entries.map((entry) => {
    const lowered = normalizeEntryName(entry.name).toLowerCase()
    if (!lowered.startsWith('wad/') || !lowered.endsWith('.wad.client')) {
      return entry
    }
    const championHint = path.basename(entry.name).slice(0, -'.wad.client'.length)
    const result = aliasWad(entry.data, sourceIndex, targetIndex, championHint)
    if (!result) {
      return entry
    }
    recognized = true
    return { name: entry.name, data: result.wad }
  })
  if (!recognized) {
    return null
  }
  const packed: Record<string, Uint8Array> = {}
  for (const entry of rewritten) packed[entry.name] = new Uint8Array(entry.data)
  return Buffer.from(zipSync(packed))
}

export function aliasModDirectory(modDir: string, sourceIndex: number, targetIndex: number): string[] {
  const wadRoot = path.join(modDir, 'WAD')
  const mapped: string[] = []
  if (!fs.existsSync(wadRoot)) {
    return mapped
  }
  const walk = (dir: string): string[] => {
    const found: string[] = []
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name)
      if (item.isDirectory()) {
        found.push(...walk(full))
      } else if (item.name.toLowerCase().endsWith('.wad.client')) {
        found.push(full)
      }
    }
    return found
  }
  for (const wadPath of walk(wadRoot)) {
    const original = fs.readFileSync(wadPath)
    const championHint = path.basename(wadPath).slice(0, -'.wad.client'.length)
    const result = aliasWad(original, sourceIndex, targetIndex, championHint)
    if (!result) {
      continue
    }
    if (!result.wad.equals(original)) {
      fs.writeFileSync(wadPath, result.wad)
    }
    mapped.push(path.relative(modDir, wadPath))
  }
  return mapped
}
