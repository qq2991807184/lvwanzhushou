// 逐行移植自 skin-swap-main.js: // src/skin-swap/wad.ts
// 保留原始算法与全部校验逻辑，不做重构。
import { decompress } from 'fzstd'
import xxhash from 'xxhash-wasm'

const TOC_OFFSET = 272
const TOC_ENTRY_SIZE = 32
const RAW_ENTRY_TYPE = 0
const ZSTD_ENTRY_TYPE = 3
const MAGIC = Buffer.from([82, 87, 3])
const VERSION_BYTES = new Set([3, 4])
const COUNT_OFFSET = 268

interface WadEntry {
  pathHash: bigint
  dataOffset: number
  compressedSize: number
  decompressedSize: number
  entryType: number
  checksum: bigint
}

interface WadLayout {
  count: number
  tocEnd: number
}

export interface AliasResult {
  wad: Buffer
  recognized: boolean
  rewritten: number
}

let xxhash64: ((input: Uint8Array, seed?: bigint) => bigint) | null = null

export async function initWadHashing(): Promise<void> {
  if (xxhash64) {
    return
  }
  const api = await xxhash()
  xxhash64 = api.h64Raw
}

function hash64(input: Buffer): bigint {
  if (!xxhash64) {
    throw new Error('WAD hashing is not initialized; call initWadHashing() first')
  }
  return xxhash64(input)
}

export function slotHash(champion: string, skinIndex: number): bigint {
  const text = `data/characters/${champion.toLowerCase()}/skins/skin${skinIndex}.bin`
  return hash64(Buffer.from(text, 'utf8'))
}

export function wadPathHash(resourcePath: string): bigint {
  return hash64(Buffer.from(resourcePath.replace(/\\/g, '/').toLowerCase(), 'utf8'))
}

export function readWadLayout(wad: Buffer): WadLayout | null {
  if (wad.length < TOC_OFFSET) {
    return null
  }
  if (!wad.subarray(0, 3).equals(MAGIC) || !VERSION_BYTES.has(wad[3])) {
    return null
  }
  const count = wad.readUInt32LE(COUNT_OFFSET)
  const tocEnd = TOC_OFFSET + count * TOC_ENTRY_SIZE
  return tocEnd <= wad.length ? { count, tocEnd } : null
}

function readEntry(wad: Buffer, index: number): WadEntry | null {
  const offset = TOC_OFFSET + index * TOC_ENTRY_SIZE
  if (offset + TOC_ENTRY_SIZE > wad.length) {
    return null
  }
  return {
    pathHash: wad.readBigUInt64LE(offset),
    dataOffset: wad.readUInt32LE(offset + 8),
    compressedSize: wad.readUInt32LE(offset + 12),
    decompressedSize: wad.readUInt32LE(offset + 16),
    entryType: wad[offset + 20] & 15,
    checksum: wad.readBigUInt64LE(offset + 24)
  }
}

export function isWadStructurallyValid(wad: Buffer): boolean {
  const layout = readWadLayout(wad)
  if (!layout) {
    return false
  }
  for (let index = 0; index < layout.count; index++) {
    const entry = readEntry(wad, index)
    if (!entry) {
      return false
    }
    const dataEnd = entry.dataOffset + entry.compressedSize
    if (entry.dataOffset < layout.tocEnd || dataEnd > wad.length) {
      return false
    }
    if (entry.entryType === RAW_ENTRY_TYPE && entry.compressedSize !== entry.decompressedSize) {
      return false
    }
    if (entry.entryType !== RAW_ENTRY_TYPE && entry.entryType !== ZSTD_ENTRY_TYPE) {
      continue
    }
  }
  return true
}

function decompressEntry(wad: Buffer, entry: WadEntry): Buffer | null {
  const compressed = wad.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize)
  if (entry.entryType === RAW_ENTRY_TYPE) {
    return compressed
  }
  if (entry.entryType !== ZSTD_ENTRY_TYPE) {
    return null
  }
  try {
    return Buffer.from(decompress(compressed))
  } catch {
    return null
  }
}

function parsePropSlot(raw: Buffer): { champion: string; skinIndex: number } | null {
  const text = raw.toString('latin1')
  const match = /data\/characters\/([^/]+)\/skins\/skin(\d+)\.bin/i.exec(text)
  if (!match) {
    return null
  }
  const skinIndex = Number.parseInt(match[2], 10)
  return Number.isFinite(skinIndex) ? { champion: match[1], skinIndex } : null
}

function normalizeChampionHint(hint: string): string {
  return hint.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function aliasWad(
  wad: Buffer,
  sourceIndex: number,
  targetIndex: number,
  championHint: string
): AliasResult | null {
  const layout = readWadLayout(wad)
  if (!layout) {
    return null
  }
  const fallbackChampion = normalizeChampionHint(championHint)
  if (!fallbackChampion) {
    return null
  }
  const rebuilt = Buffer.from(wad)
  const mappedHashes = new Set<string>()
  for (let index = 0; index < layout.count; index++) {
    const entry = readEntry(rebuilt, index)
    if (entry) {
      mappedHashes.add(entry.pathHash.toString(16))
    }
  }
  let recognized = false
  let rewritten = 0
  for (let index = 0; index < layout.count; index++) {
    const offset = TOC_OFFSET + index * TOC_ENTRY_SIZE
    const entry = readEntry(rebuilt, index)
    if (!entry) {
      return null
    }
    const dataEnd = entry.dataOffset + entry.compressedSize
    if (entry.dataOffset < layout.tocEnd || dataEnd > rebuilt.length) {
      return null
    }
    const raw = decompressEntry(rebuilt, entry)
    if (!raw || raw.length < 4 || raw.subarray(0, 4).toString('latin1') !== 'PROP') {
      continue
    }
    const parsed = parsePropSlot(raw)
    const champion = parsed ? parsed.champion : fallbackChampion
    if (parsed && parsed.skinIndex !== sourceIndex) {
      continue
    }
    if (!parsed) {
      const loose = new RegExp(`${escapeRegExp(champion)}skin0*${sourceIndex}(?!\\d)`, 'i')
      if (!loose.test(raw.toString('latin1'))) {
        continue
      }
    }
    const baseHash = slotHash(champion, 0)
    const sourceHash = slotHash(champion, sourceIndex)
    const targetHash = slotHash(champion, targetIndex)
    if (entry.pathHash !== baseHash && entry.pathHash !== sourceHash && entry.pathHash !== targetHash) {
      continue
    }
    recognized = true
    if (entry.pathHash === targetHash) {
      continue
    }
    if (mappedHashes.has(targetHash.toString(16))) {
      continue
    }
    rebuilt.writeBigUInt64LE(targetHash, offset)
    mappedHashes.add(targetHash.toString(16))
    rewritten++
  }
  if (!recognized) {
    return null
  }
  if (!isWadStructurallyValid(rebuilt)) {
    return null
  }
  return { wad: rebuilt, recognized, rewritten }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
