// 皮肤预览图本地缓存代理：修 UI 直连 ddragon/communitydragon 时的裂图问题。
// 通过 akari 协议 domain `skinimg` 暴露：
//   akari://skinimg/skin/{skinId}.jpg      → 皮肤预览（catalog.bySkin.get(id)?.image 下载缓存）
//   akari://skinimg/champ/{championId}.png → 英雄 square 头像（ddragon，catalog.championInfo.iconUrl）
// 缓存目录 dataRoot/preview-cache/，命中直接回本地文件；并发同 URL 只 fetch 一次；
// fetch 失败返回 502 且不缓存失败结果。
import fs from 'node:fs'
import path from 'node:path'

import type { AkariProtocolDomainHandler } from '../akari-protocol/context'
import type { SkinCatalog } from './catalog'

const REQUEST_TIMEOUT_MS = 20_000
const DOWNLOAD_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 LvWanZhuShou/1.0'

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
}

export interface PreviewProxyOptions {
  /** 缓存根目录（dataRoot/preview-cache） */
  cacheDir: string
  /** SkinSwapMain 的 catalog getter */
  getCatalog: () => SkinCatalog | null
}

export interface PreviewProxyDependencies {
  /**
   * 可注入的自定义下载实现（单测用）：成功返回图片字节并自行负责写缓存，失败返回 null。
   * 默认实现 = fetch + 原子写缓存（临时文件 + rename）。
   */
  download?: (url: string, cachePath: string) => Promise<Buffer | null>
  existsSync?: (path: string) => boolean
  readFileSync?: (path: string) => Buffer
}

/** 同一 URL 的并发请求去重：只发起一次网络请求，其余等待同一 Promise */
const inflightDownloads = new Map<string, Promise<Buffer | null>>()

/** 供 UI 拼预览图 URL 的协议前缀（保持单一来源） */
export const SKINIMG_PROTOCOL_URL_BASE = 'akari://skinimg'

export function skinPreviewUrl(skinId: number): string {
  return `${SKINIMG_PROTOCOL_URL_BASE}/skin/${skinId}.jpg`
}

export function championIconUrl(championId: number): string {
  return `${SKINIMG_PROTOCOL_URL_BASE}/champ/${championId}.png`
}

function imageResponse(file: string, fallbackExt: string, bytes?: Buffer): Response {
  const ext = path.extname(file).toLowerCase() || `.${fallbackExt}`
  const body = bytes ?? fs.readFileSync(file)
  return new Response(new Uint8Array(body), {
    status: 200,
    headers: {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': 'max-age=86400'
    }
  })
}

function notFoundResponse(message = 'Not Found'): Response {
  return new Response(message, { status: 404, headers: { 'Content-Type': 'text/plain' } })
}

function badGatewayResponse(message: string): Response {
  return new Response(message, { status: 502, headers: { 'Content-Type': 'text/plain' } })
}

function toInt(value: string): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : 0
}

async function fetchImage(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': DOWNLOAD_UA },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
    if (!response.ok) {
      return null
    }
    const bytes = Buffer.from(await response.arrayBuffer())
    return bytes.length > 0 ? bytes : null
  } catch {
    return null
  }
}

/**
 * 下载并原子写缓存（临时文件 + rename），失败返回 null 且不写缓存。
 * 同 URL 并发去重：只 fetch 一次。
 */
function downloadToCache(url: string, cachePath: string): Promise<Buffer | null> {
  const inflight = inflightDownloads.get(url)
  if (inflight) {
    return inflight
  }
  const task = (async (): Promise<Buffer | null> => {
    const bytes = await fetchImage(url)
    if (!bytes) {
      return null
    }
    try {
      fs.mkdirSync(path.dirname(cachePath), { recursive: true })
      const tempPath = `${cachePath}.${process.pid}.tmp`
      fs.writeFileSync(tempPath, bytes)
      fs.renameSync(tempPath, cachePath)
    } catch {
      return null
    }
    return bytes
  })()
  inflightDownloads.set(url, task)
  void task.finally(() => {
    inflightDownloads.delete(url)
  })
  return task
}

export function createSkinImageDomainHandler(
  options: PreviewProxyOptions,
  deps: PreviewProxyDependencies = {}
): AkariProtocolDomainHandler {
  const existsSync = deps.existsSync ?? ((p: string) => fs.existsSync(p))
  const readFileSync = deps.readFileSync ?? ((p: string) => fs.readFileSync(p))
  const download = deps.download ?? downloadToCache

  return async (rawUri: string) => {
    const queryIndex = rawUri.indexOf('?')
    const uri = (queryIndex === -1 ? rawUri : rawUri.slice(0, queryIndex)).replace(/^\/+/, '')

    // 皮肤预览：skin/{skinId}.jpg
    const skinMatch = /^skin\/(\d+)\.(jpg|jpeg|png|webp)$/.exec(uri)
    if (skinMatch) {
      const skinId = toInt(skinMatch[1])
      const ext = skinMatch[2]
      const cachePath = path.join(options.cacheDir, 'skin', `${skinId}.${ext}`)
      if (existsSync(cachePath)) {
        return imageResponse(cachePath, ext, readFileSync(cachePath))
      }
      const imageUrl = options.getCatalog()?.bySkin.get(skinId)?.image
      if (!imageUrl) {
        return notFoundResponse(`skin ${skinId} not in catalog`)
      }
      const bytes = await download(imageUrl, cachePath)
      if (!bytes) {
        return badGatewayResponse(`download failed: ${imageUrl}`)
      }
      return imageResponse(cachePath, ext, bytes)
    }

    // 英雄头像：champ/{championId}.png（ddragon square icon）
    const champMatch = /^champ\/(\d+)\.(png|jpg|webp)$/.exec(uri)
    if (champMatch) {
      const championId = toInt(champMatch[1])
      const ext = champMatch[2]
      const cachePath = path.join(options.cacheDir, 'champ', `${championId}.${ext}`)
      if (existsSync(cachePath)) {
        return imageResponse(cachePath, ext, readFileSync(cachePath))
      }
      // championInfo.iconUrl 即 ddragon square 图（含 version 与 slug），与手拼 URL 等价
      const iconUrl = options.getCatalog()?.championInfo.get(championId)?.iconUrl
      if (!iconUrl) {
        return notFoundResponse(`champion ${championId} not in catalog`)
      }
      const bytes = await download(iconUrl, cachePath)
      if (!bytes) {
        return badGatewayResponse(`download failed: ${iconUrl}`)
      }
      return imageResponse(cachePath, ext, bytes)
    }

    return notFoundResponse()
  }
}
