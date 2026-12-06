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
      headers: { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' }
    })
  } catch {
    return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain' } })
  }
}

/**
 * 原版海斗 web 应用（resources/hks-web）+ 数据文件（resources/hks-data）
 * 通过单一 akari 协议 domain `hksweb` 暴露（domain 即 URL 的 host 段）：
 *   akari://hksweb/index.html           → 海斗页面入口
 *   akari://hksweb/hks/data/<name>.json → 数据文件
 *
 * 页面 origin 是 akari://hksweb：
 * - 相对引用 ./app.js ./styles.css 解析为 akari://hksweb/app.js → hks-web 目录
 * - 原版代码绝对 fetch /hks/data/*.json → akari://hksweb/hks/data/... → hks-data 目录
 * - /api/* 等其余路径在 hks-web 目录下不存在 → 404，由原版代码静默处理
 */
export function createHksWebDomainHandler(): AkariProtocolDomainHandler {
  return async (rawUri: string) => {
    // 原版代码 fetch 会带缓存参数（?_hks_ts=...），必须先剥掉查询串
    const queryIndex = rawUri.indexOf('?')
    const uri = queryIndex === -1 ? rawUri : rawUri.slice(0, queryIndex)

    if (uri.startsWith('hks/data/')) {
      const file = safeJoin(resolveResource('hks-data', ''), uri.slice('hks/data/'.length))
      if (!file) return new Response('Forbidden', { status: 403 })
      return readResponse(file)
    }

    const file = safeJoin(resolveResource('hks-web', ''), uri)
    if (!file) return new Response('Forbidden', { status: 403 })
    const target = uri === '' || uri.endsWith('/') ? path.join(file, 'index.html') : file
    return readResponse(target)
  }
}
