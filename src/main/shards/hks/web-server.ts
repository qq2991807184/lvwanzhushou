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
 * 通过 akari:// 协议暴露：
 *   akari://local/hksweb/index.html   → 海斗页面入口
 *   akari://local/hks/data/<name>.json → 数据文件
 *
 * 页面内相对引用 ./app.js ./styles.css 解析为 akari://local/hksweb/...，
 * 绝对 fetch /hks/data/*.json 解析为 akari://local/hks/data/...，
 * 分别命中下面两个 domain handler。
 */
export function createHksWebDomainHandler(): AkariProtocolDomainHandler {
  return async (uri: string) => {
    const file = safeJoin(resolveResource('hks-web', ''), uri)
    if (!file) return new Response('Forbidden', { status: 403 })
    // 默认入口
    const target = uri === '' || uri.endsWith('/') ? path.join(file, 'index.html') : file
    return readResponse(target)
  }
}

export function createHksDataDomainHandler(): AkariProtocolDomainHandler {
  return async (uri: string) => {
    const file = safeJoin(resolveResource('hks-data', ''), uri)
    if (!file) return new Response('Forbidden', { status: 403 })
    return readResponse(file)
  }
}
