import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

import type { AkariProtocolDomainHandler } from '../akari-protocol/context'

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
}

/** 项目内置资源目录（dev = 项目根 / 打包后 = app.asar 内 resources，fs 自动落到 unpacked） */
function resolveResource(dir: string, filename: string): string {
  return path.join(app.getAppPath(), 'resources', dir, filename)
}

/**
 * 数据文件解析：与 data-loader 一致，优先 userData/hks-data（云同步落盘目录），
 * 不存在时回落到打包内置的 resources/hks-data。
 */
function resolveDataFile(filename: string): string {
  const override = path.join(app.getPath('userData'), 'hks-data', filename)
  if (fs.existsSync(override)) return override
  return resolveResource('hks-data', filename)
}

function safeJoin(baseDir: string, relative: string): string | null {
  const resolved = path.resolve(baseDir, relative)
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) {
    return null
  }
  return resolved
}

function readResponse(file: string): Response {
  try {
    const body = fs.readFileSync(file)
    const ext = path.extname(file).toLowerCase()
    return new Response(new Uint8Array(body), {
      status: 200,
      headers: {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        // 关键：禁掉 Chromium 对协议响应的缓存。曾出现 iframe 拿着旧版
        // index.html 跑了一整局（页面轮询根本不存在，接口 11 分钟零请求）。
        'Cache-Control': 'no-store'
      }
    })
  } catch {
    return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain' } })
  }
}

/** 选人联动状态（由 HksMain 基于 LCU 同步状态提供） */
export interface HksChampSelectInfo {
  inChampSelect: boolean
  supportedMode: boolean
  heroName?: string
  championId?: number
}

export interface HksWebHandlerOptions {
  getChampSelect?: () => Promise<HksChampSelectInfo>
  /** 选人联动接口响应变化时落盘（排查「不弹」用，不刷屏） */
  onChampSelectDebug?: (summary: string) => void
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  })
}

/**
 * 原版海斗 web 应用（resources/hks-web）+ 数据文件（resources/hks-data）
 * 通过单一 akari 协议 domain `hksweb` 暴露（domain 即 URL 的 host 段）：
 *   akari://hksweb/index.html           → 海斗页面入口
 *   akari://hksweb/hks/data/<name>.json → 数据文件
 *   akari://hksweb/api/hks/champ-select → 选人联动状态（轮询用）
 *
 * 页面 origin 是 akari://hksweb：
 * - 相对引用 ./app.js ./styles.css 解析为 akari://hksweb/app.js → hks-web 目录
 * - 原版代码绝对 fetch /hks/data/*.json → akari://hksweb/hks/data/... → hks-data 目录
 * - 其余 /api/* 仅支持 champ-select 与 save-cloud-data，其它 404 静默
 */
export function createHksWebDomainHandler(options: HksWebHandlerOptions = {}): AkariProtocolDomainHandler {
  // 记录上一次响应摘要，变化才回调（2.5s 轮询下避免刷日志）
  let lastDebugSummary = ''

  return async (rawUri: string) => {
    // 原版代码 fetch 会带缓存参数（?_hks_ts=...），必须先剥掉查询串
    const queryIndex = rawUri.indexOf('?')
    const uri = queryIndex === -1 ? rawUri : rawUri.slice(0, queryIndex)

    if (uri === 'api/hks/champ-select') {
      if (!options.getChampSelect) return jsonResponse({ ok: false })
      try {
        const data = await options.getChampSelect()
        const summary = JSON.stringify(data)
        if (summary !== lastDebugSummary) {
          lastDebugSummary = summary
          options.onChampSelectDebug?.(`champ-select API 响应变化：${summary}`)
        }
        return jsonResponse({ ok: true, data })
      } catch (e) {
        // LCU 未连接、接口临时不可用都返回 ok:false，由页面静默处理
        if (lastDebugSummary !== 'error') {
          lastDebugSummary = 'error'
          options.onChampSelectDebug?.(`champ-select API 调用异常：${e instanceof Error ? e.message : String(e)}`)
        }
        return jsonResponse({ ok: false })
      }
    }

    if (uri === 'api/hks/save-cloud-data') {
      return jsonResponse({ ok: false, message: '本地版不支持云端保存，数据保存在当前客户端' })
    }

    if (uri.startsWith('hks/data/')) {
      const filename = uri.slice('hks/data/'.length)
      // 仅允许纯文件名（可带一层子目录），防止借助路径穿越读 userData 下其它文件
      if (!/^([\w-]+\/)?[\w-]+\.json$/.test(filename)) return new Response('Forbidden', { status: 403 })
      return readResponse(resolveDataFile(filename))
    }

    const file = safeJoin(resolveResource('hks-web', ''), uri)
    if (!file) return new Response('Forbidden', { status: 403 })
    const target = uri === '' || uri.endsWith('/') ? path.join(file, 'index.html') : file
    return readResponse(target)
  }
}
