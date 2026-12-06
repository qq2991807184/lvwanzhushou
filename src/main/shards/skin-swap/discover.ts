// py 版 skin_discover 的 JS 等价实现：固定候选/浅扫/抽样验证 + 四级源单包下载 + zip 兜底。
import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate'
import fs from 'node:fs'
import path from 'node:path'

import type {
  SkinDiscoverResult,
  SkinNetworkConfig,
  SkinSource,
  SkinZipCandidate
} from '@shared/shards/skin-swap'

import type { SkinRecord } from './catalog'

const GITHUB_RAW = 'https://raw.githubusercontent.com/Alban1911/LeagueSkins/main/'
const SKIN_REPO_CONTENTS_API = 'https://api.gitcode.com/api/v5/repos/Re2347/cloneSkin/contents/'
const CSKIN_RELEASE_REPO_API = 'https://api.gitcode.com/api/v5/repos/Re2347/Cskin'
const SKIN_INDEX_REMOTE_PATH = 'selector_assets/skin_index.json'
const SKIN_REPO_GIT_REF = 'main'
const REQUEST_TIMEOUT_MS = 20_000
const SAMPLE_SIZE = 20
const MIN_VALID_RATIO = 0.8
const SCAN_SKIP = new Set([
  'windows',
  'programdata',
  'system volume information',
  '$recycle.bin',
  'node_modules',
  'appdata',
  '.git',
  'users'
])

type LogFn = (message: string) => void

interface DiscoveryConfig {
  dataRoot: string
  skinRoots?: string[]
  toolsDir?: string
  assetsDir?: string
  log?: LogFn
}

interface SourceItem extends SkinSource {
  ratio: number
}

interface DownloadSource {
  name: string
  kind: 'contents' | 'raw'
  base: string
}

interface FetchResult {
  bytes: Buffer | null
  reason?: string
  notFound?: boolean
}

export function readConfig(dataRoot: string): Record<string, any> {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dataRoot, 'config.json'), 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/** 原子写 config.json：临时文件 + rename */
export function writeConfig(dataRoot: string, patch: Record<string, unknown>): void {
  fs.mkdirSync(dataRoot, { recursive: true })
  const configPath = path.join(dataRoot, 'config.json')
  const next = { ...readConfig(dataRoot), ...patch }
  const tempPath = `${configPath}.${process.pid}.tmp`
  try {
    fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), 'utf8')
    fs.renameSync(tempPath, configPath)
  } catch (error) {
    try {
      fs.rmSync(tempPath, { force: true })
    } catch {
      // 忽略临时文件清理失败
    }
    throw error
  }
}

export function listWindowsDrives(): string[] {
  const drives: string[] = []
  for (let code = 'C'.charCodeAt(0); code <= 'Z'.charCodeAt(0); code++) {
    const drive = `${String.fromCharCode(code)}:\\`
    if (fs.existsSync(drive)) {
      drives.push(drive)
    }
  }
  return drives
}

function normalizeRoot(root: string): string {
  return path.resolve(root).toLowerCase()
}

function uniquePaths(paths: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of paths) {
    if (!item) {
      continue
    }
    const key = normalizeRoot(item)
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    out.push(path.resolve(item))
  }
  return out
}

export function encodeRelativePath(relativePath: string): string {
  return relativePath
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

function downloadSources(network: SkinNetworkConfig): DownloadSource[] {
  const all: DownloadSource[] = [
    { name: 'GitCode', kind: 'contents', base: SKIN_REPO_CONTENTS_API },
    { name: 'gh-proxy', kind: 'raw', base: `https://gh-proxy.com/${GITHUB_RAW}` },
    { name: 'ghproxy.net', kind: 'raw', base: `https://ghproxy.net/${GITHUB_RAW}` },
    { name: 'GitHub', kind: 'raw', base: GITHUB_RAW }
  ]
  const allowed = Array.isArray(network.sources) && network.sources.length
    ? network.sources
    : all.map((source) => source.name)
  const ordered = [
    ...all.filter((source) => source.name === network.preferred && allowed.includes(source.name)),
    ...all.filter((source) => source.name !== network.preferred && allowed.includes(source.name))
  ]
  return ordered.length ? ordered : all
}

function requestInit(): RequestInit {
  return {
    headers: { 'User-Agent': 'skin-engine/1.0' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  }
}

async function fetchFromContents(source: DownloadSource, escaped: string): Promise<FetchResult> {
  try {
    const url = `${source.base}${escaped}?ref=${encodeURIComponent(SKIN_REPO_GIT_REF)}`
    const response = await fetch(url, requestInit())
    if (response.status === 404) {
      return { bytes: null, notFound: true, reason: '404' }
    }
    if (!response.ok) {
      return { bytes: null, reason: `HTTP ${response.status}` }
    }
    const payload = (await response.json()) as {
      encoding?: string
      content?: string
      size?: number
    }
    if (payload.encoding?.toLowerCase() !== 'base64' || !payload.content) {
      return { bytes: null, reason: '返回内容不是 base64' }
    }
    const bytes = Buffer.from(payload.content.replace(/\s/g, ''), 'base64')
    if (!looksLikeZip(bytes)) {
      return { bytes: null, reason: '内容不是 zip' }
    }
    if (typeof payload.size === 'number' && bytes.length !== payload.size) {
      return { bytes: null, reason: '长度与声明不符' }
    }
    return { bytes }
  } catch (error) {
    return { bytes: null, reason: error instanceof Error ? error.message : String(error) }
  }
}

async function fetchFromRaw(source: DownloadSource, escaped: string): Promise<FetchResult> {
  const candidates = [escaped]
  if (/\.zip$/i.test(escaped)) {
    candidates.push(escaped.replace(/\.zip$/i, '.fantome'))
  }
  if (/\.fantome$/i.test(escaped)) {
    candidates.push(escaped.replace(/\.fantome$/i, '.zip'))
  }
  let lastReason = ''
  for (const candidate of candidates) {
    try {
      const response = await fetch(source.base + candidate, requestInit())
      if (response.status === 404) {
        lastReason = '404'
        continue
      }
      if (!response.ok) {
        lastReason = `HTTP ${response.status}`
        continue
      }
      const bytes = Buffer.from(await response.arrayBuffer())
      if (looksLikeZip(bytes)) {
        return { bytes }
      }
      lastReason = `内容不是 zip（长度 ${bytes.length}）`
    } catch (error) {
      lastReason = error instanceof Error ? error.message : String(error)
    }
  }
  return { bytes: null, notFound: lastReason === '404', reason: lastReason }
}

/** 四级线路回退下载单个皮肤包，成功返回字节数，仓库中不存在返回 -1。 */
export async function downloadSkinPackage(
  relativePath: string,
  outputPath: string,
  network: SkinNetworkConfig,
  log?: LogFn
): Promise<number> {
  const escaped = encodeRelativePath(relativePath)
  const sources = downloadSources(network)
  const failures: string[] = []
  let sawNotFound = false
  log?.(`开始下载皮肤包：${relativePath}（线路顺序：${sources.map((s) => s.name).join(' → ')}）`)
  for (const source of sources) {
    const started = Date.now()
    try {
      log?.(`尝试线路 ${source.name}…`)
      const result = source.kind === 'contents'
        ? await fetchFromContents(source, escaped)
        : await fetchFromRaw(source, escaped)
      if (result.bytes) {
        fs.mkdirSync(path.dirname(outputPath), { recursive: true })
        fs.writeFileSync(outputPath, result.bytes)
        log?.(
          `皮肤包下载成功：${relativePath}｜线路 ${source.name}｜${result.bytes.length} 字节｜耗时 ${Date.now() - started}ms`
        )
        return result.bytes.length
      }
      if (result.notFound) {
        sawNotFound = true
      }
      failures.push(`${source.name}: ${result.reason ?? '未取到内容'}`)
      log?.(`线路 ${source.name} 未取到内容（${result.reason ?? '未知原因'}），尝试下一条`)
    } catch (error) {
      failures.push(`${source.name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (sawNotFound && failures.every((failure) => failure.includes('404'))) {
    log?.(`所有线路都返回 404，该皮肤不在仓库中：${relativePath}`)
    return -1
  }
  log?.(`所有下载线路均失败：${failures.join('；')}`)
  throw new Error(`所有下载线路都失败了。${failures.join('；')}。可稍后重试，或手动下载皮肤包后导入。`)
}

/** 缺包时下载单个 fantome，下载成功后自动把 dataRoot 加入 roots。 */
export async function downloadMissing(
  record: SkinRecord,
  roots: string[],
  dataRoot: string,
  network: SkinNetworkConfig,
  log?: LogFn
): Promise<string> {
  const championId = Math.floor(record.id / 1000)
  const candidates: string[] = []
  if (record.relativePath) {
    candidates.push(`skins/${record.relativePath.replace(/\\/g, '/')}`)
  }
  candidates.push(`skins/${championId}/${record.id}/${record.id}.fantome`)
  if (record.baseSkinId && record.baseSkinId !== record.id) {
    candidates.push(`skins/${championId}/${record.baseSkinId}/${record.id}/${record.id}.fantome`)
  }

  for (const candidate of candidates) {
    const output = path.join(dataRoot, ...candidate.split('/').filter(Boolean))
    if (fs.existsSync(output)) {
      return output
    }
    try {
      const size = await downloadSkinPackage(candidate, output, network, log)
      if (size < 0) {
        continue
      }
      if (!roots.some((root) => normalizeRoot(root) === normalizeRoot(dataRoot))) {
        roots.push(dataRoot)
      }
      return output
    } catch (error) {
      log?.(`候选 ${candidate} 下载失败: ${error instanceof Error ? error.message : String(error)}`.slice(0, 120))
    }
  }
  throw new Error(`该皮肤/炫彩暂未收录（已尝试 ${candidates.length} 个仓库路径均不存在）`)
}

/** 索引兜底：从 Cskin contents API 拉取 skin_index.json 到 dataRoot。 */
export async function syncSkinIndex(dataRoot: string, log?: LogFn): Promise<boolean> {
  const url = `${CSKIN_RELEASE_REPO_API}/contents/${SKIN_INDEX_REMOTE_PATH}?ref=master`
  try {
    const response = await fetch(url, requestInit())
    if (!response.ok) {
      log?.(`索引下载失败（HTTP ${response.status}）`)
      return false
    }
    const payload = (await response.json()) as { encoding?: string; content?: string }
    if (payload.encoding?.toLowerCase() !== 'base64' || !payload.content) {
      log?.('索引内容校验失败')
      return false
    }
    const bytes = Buffer.from(payload.content.replace(/\s/g, ''), 'base64')
    if (bytes[0] !== 0x7b) {
      log?.('索引内容校验失败')
      return false
    }
    const output = path.join(dataRoot, SKIN_INDEX_REMOTE_PATH)
    fs.mkdirSync(path.dirname(output), { recursive: true })
    fs.writeFileSync(output, bytes)
    log?.(`索引已下载（${bytes.length} bytes）`)
    return true
  } catch (error) {
    log?.(`索引下载失败：${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}

function looksLikeSkinRoot(directory: string): boolean {
  try {
    const entries = fs.readdirSync(directory, { withFileTypes: true })
    const championDirs = entries
      .filter((entry) => /^\d+$/.test(entry.name) && entry.isDirectory())
      .map((entry) => entry.name)
    if (championDirs.length < 3) {
      return false
    }
    for (const championDir of championDirs.slice(0, 3)) {
      const inner = path.join(directory, championDir)
      const skinDirs = fs
        .readdirSync(inner, { withFileTypes: true })
        .filter((entry) => /^\d+$/.test(entry.name) && entry.isDirectory())
        .map((entry) => entry.name)
      for (const skinDir of skinDirs.slice(0, 1)) {
        const files = fs.readdirSync(path.join(inner, skinDir))
        if (files.some((file) => /\.(fantome|zip)$/i.test(file))) {
          return true
        }
      }
    }
    return false
  } catch {
    return false
  }
}

export function validateSkinRoot(
  root: string,
  records: SkinRecord[],
  type: SkinSource['type'] = 'common'
): SourceItem {
  const sample = records.filter((record) => Boolean(record.relativePath)).slice(0, SAMPLE_SIZE)
  if (!sample.length) {
    return { root, type, valid: false, hits: 0, sample: 0, ratio: 0 }
  }
  let hits = 0
  for (const record of sample) {
    const candidate = path.join(
      root,
      ...record.relativePath.replace(/\\/g, '/').split('/').filter(Boolean)
    )
    if (fs.existsSync(candidate)) {
      hits++
    }
  }
  const ratio = hits / sample.length
  return { root, type, valid: ratio >= MIN_VALID_RATIO, hits, sample: sample.length, ratio }
}

function commonCandidates(config: DiscoveryConfig): string[] {
  const out: string[] = []
  const push = (candidate?: string | null): void => {
    if (candidate) {
      out.push(path.resolve(candidate))
    }
  }
  if (config.toolsDir) {
    push(path.join(config.toolsDir, '..', 'skins'))
  }
  if (config.assetsDir) {
    push(path.join(path.dirname(config.assetsDir), 'skins'))
  }
  push(path.join(config.dataRoot, 'skins'))
  for (const drive of listWindowsDrives()) {
    push(path.join(drive, '换肤资源包', 'LeagueSkins-main', 'skins'))
    push(path.join(drive, 'skin', 'LeagueSkins-main', 'skins'))
    push(path.join(drive, 'LeagueSkins-main', 'skins'))
  }
  return uniquePaths(out).filter((candidate) => fs.existsSync(candidate))
}

interface ScanResult {
  dirs: string[]
  zips: SkinZipCandidate[]
}

function shallowScanDrives(log?: LogFn): ScanResult {
  const dirs: string[] = []
  const zips: SkinZipCandidate[] = []
  const addZip = (file: string): void => {
    try {
      zips.push({ path: file, size: fs.statSync(file).size })
    } catch {
      // 忽略无法读取的 zip
    }
  }
  for (const drive of listWindowsDrives()) {
    const started = Date.now()
    try {
      const top = fs.readdirSync(drive, { withFileTypes: true })
      for (const entry of top) {
        const lower = entry.name.toLowerCase()
        if (SCAN_SKIP.has(lower)) {
          continue
        }
        const full = path.join(drive, entry.name)
        if (!entry.isDirectory()) {
          if (lower.endsWith('.zip') && /leagueskins|换肤|skin/i.test(entry.name)) {
            addZip(full)
          }
          continue
        }
        if (/leagueskins|换肤/i.test(entry.name)) {
          const inner = path.join(full, 'skins')
          if (fs.existsSync(inner) && looksLikeSkinRoot(inner)) {
            dirs.push(inner)
          } else if (looksLikeSkinRoot(full)) {
            dirs.push(full)
          }
        }
        try {
          for (const child of fs.readdirSync(full, { withFileTypes: true })) {
            const childLower = child.name.toLowerCase()
            const childFull = path.join(full, child.name)
            if (!child.isDirectory()) {
              if (childLower.endsWith('.zip') && childLower.includes('leagueskins')) {
                addZip(childFull)
              }
              continue
            }
            if (SCAN_SKIP.has(childLower) || !childLower.includes('leagueskins')) {
              continue
            }
            const inner = path.join(childFull, 'skins')
            if (fs.existsSync(inner) && looksLikeSkinRoot(inner)) {
              dirs.push(inner)
            }
          }
        } catch {
          // 二级目录不可读，跳过
        }
      }
      log?.(`扫描 ${drive} 完成，耗时 ${Date.now() - started}ms`)
    } catch {
      // 盘符不可读，跳过
    }
  }
  return { dirs: uniquePaths(dirs), zips }
}

/** 固定候选 + 可选深扫，按命中率排序，best 为第一个有效根。 */
export function discover(
  records: SkinRecord[],
  options: DiscoveryConfig & { deep?: boolean } = { dataRoot: '' }
): SkinDiscoverResult {
  const { deep = false, log } = options
  const sources: SourceItem[] = []
  const configuredRoots = uniquePaths(options.skinRoots ?? [])

  for (const root of configuredRoots) {
    if (!fs.existsSync(root)) {
      continue
    }
    sources.push(validateSkinRoot(root, records, 'configured'))
  }

  const configuredKeys = new Set(configuredRoots.map(normalizeRoot))
  for (const root of commonCandidates(options)) {
    if (configuredKeys.has(normalizeRoot(root))) {
      continue
    }
    sources.push(validateSkinRoot(root, records, 'common'))
  }

  let zips: SkinZipCandidate[] = []
  if (deep) {
    const found = shallowScanDrives(log)
    zips = found.zips.filter((zip) => !fs.existsSync(path.join(path.dirname(zip.path), 'skins')))
    const known = new Set(sources.map((source) => normalizeRoot(source.root)))
    for (const root of found.dirs) {
      if (known.has(normalizeRoot(root))) {
        continue
      }
      known.add(normalizeRoot(root))
      sources.push(validateSkinRoot(root, records, 'scanned'))
    }
  }

  sources.sort((a, b) => b.ratio - a.ratio || (a.type === 'configured' ? -1 : 1) - (b.type === 'configured' ? -1 : 1))
  const valid = sources.filter((source) => source.valid)
  return {
    sources: sources.map(({ root, type, valid: isValid, hits, sample }) => ({
      root,
      type,
      valid: isValid,
      hits,
      sample
    })),
    zips,
    best: valid[0]?.root ?? ''
  }
}

export class SourceDiscovery {
  constructor(private readonly _config: DiscoveryConfig) {}

  setRecords(_records: SkinRecord[]): void {
    // 兼容 py 版 setRecords 调用；records 直接传给 discover，无需缓存
  }

  discover(records: SkinRecord[], deep = false): SkinDiscoverResult {
    return discover(records, { ...this._config, deep })
  }

  downloadMissing(
    record: SkinRecord,
    roots: string[],
    network: SkinNetworkConfig
  ): Promise<string> {
    return downloadMissing(record, roots, this._config.dataRoot, network, this._config.log)
  }

  async useZip(zipPath: string): Promise<{ ok: boolean; root: string; message: string }> {
    return useZip(zipPath, this._config.dataRoot, this._config.log)
  }

  applyRoots(roots: string[]): string[] {
    return applyRoots(roots, this._config.dataRoot)
  }
}

/** 解压 zip 到 dataRoot，返回 dataRoot 下最像皮肤根的路径。 */
export async function useZip(
  zipPath: string,
  dataRoot: string,
  log?: LogFn
): Promise<{ ok: boolean; root: string; message: string }> {
  const file = path.resolve(zipPath)
  if (!fs.existsSync(file)) {
    return { ok: false, root: '', message: 'zip 文件不存在' }
  }
  log?.(`解压 ${file} -> ${dataRoot}（首次可能需要数分钟，磁盘需 ≥10GB 余量）`)
  try {
    const dataRootResolved = path.resolve(dataRoot) + path.sep
    let entryCount = 0
    // fflate 流式解压：逐 entry 写盘，内存只占单个数据块。
    // 整包 unzipSync 会把整个 zip 全量读进内存，大包（数 GB 级）会撑爆内存，必须流式。
    await new Promise<void>((resolve, reject) => {
      const pendingWrites: fs.WriteStream[] = []
      const unzipper = new Unzip((entry) => {
        const normalized = entry.name.replace(/\\/g, '/').replace(/^\/+/, '')
        const relative = normalized.split('/').filter(Boolean)
        const target = path.resolve(dataRoot, ...relative)
        // zip slip 防护：解析结果必须仍在 dataRoot 内（带分隔符，防同级前缀目录绕过）
        // 目录 entry 与越界 entry 不调用 start()，fflate 即不会为其解压数据
        if (!target.startsWith(dataRootResolved)) return
        if (normalized.endsWith('/')) {
          fs.mkdirSync(target, { recursive: true })
          return
        }
        fs.mkdirSync(path.dirname(target), { recursive: true })
        const out = fs.createWriteStream(target)
        pendingWrites.push(out)
        // 注意 fflate 的 AsyncFlateStreamHandler 是 (err, data, final) 三参数签名，
        // 数据在第二位；把数据误当首位会导致文件落盘 0 字节
        entry.ondata = (err, data, final) => {
          if (err) {
            out.destroy(err)
            return
          }
          if (data && data.length > 0) {
            out.write(Buffer.from(data.buffer, data.byteOffset, data.byteLength))
          }
          if (final) {
            out.end()
            entryCount += 1
            if (entryCount % 500 === 0) log?.(`已解压 ${entryCount} 个文件…`)
          }
        }
        entry.start()
      })
      unzipper.register(UnzipInflate)
      // store（无压缩）模式的文件（图片等）需要 UnzipPassThrough，否则 start() 会抛错
      unzipper.register(UnzipPassThrough)

      const input = fs.createReadStream(file)
      input
        .on('data', (chunk: Buffer) => {
          // Buffer 是 Uint8Array 的子类，直接按视图传递避免额外拷贝
          unzipper.push(new Uint8Array(chunk.buffer as ArrayBuffer, chunk.byteOffset, chunk.byteLength))
        })
        .on('end', () => {
          try {
            // final=true：fflate 同步流走完全部数据，所有 ondata 已同步执行完
            unzipper.push(new Uint8Array(0), true)
          } catch (error) {
            reject(error)
            return
          }
          // 等全部写盘流 flush 完成，避免返回后文件未落全
          Promise.all(pendingWrites.map((stream) => new Promise<void>((done) => stream.on('close', done))))
            .then(() => resolve())
            .catch(reject)
        })
        .on('error', reject)
    })
    log?.(`解压完成，共 ${entryCount} 个文件`)
    const candidates = [
      path.join(dataRoot, 'LeagueSkins-main', 'skins'),
      path.join(dataRoot, 'skins'),
      path.join(path.dirname(file), 'LeagueSkins-main', 'skins')
    ]
    const root = candidates.find((candidate) => looksLikeSkinRoot(candidate)) ?? ''
    return {
      ok: Boolean(root),
      root,
      message: root ? `已解压到 ${root}` : '解压完成，但未找到 skins 目录'
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, root: '', message: `解压失败：${message}` }
  }
}

export function persistRoots(roots: string[], dataRoot: string): string[] {
  const normalized = uniquePaths(roots).map((root) => root.replace(/\\/g, '/'))
  writeConfig(dataRoot, { skinRoots: normalized })
  return normalized
}

export function applyRoots(roots: string[], dataRoot: string): string[] {
  return persistRoots(roots, dataRoot)
}
