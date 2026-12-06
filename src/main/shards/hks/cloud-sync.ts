import fs from 'node:fs'
import path from 'node:path'

import { app } from 'electron'

import type { HksSyncInfo } from '@shared/shards/hks'
import type { AkariLogger } from '../logger-factory'

/**
 * 海斗云端构筑数据同步 —— 对齐原版 hks_cloud.py 的 CloudBase 匿名链路。
 *
 * 链路：匿名登录拿 access_token → 按 doc_id 拉 leaderboard 集合文档 →
 * 原子写入 userData/hks-data/（读取侧优先命中该目录）。
 */

const HKS_CLOUDBASE_ENV = 'prod-0gw185q999b00902'
const HKS_CLOUDBASE_REGION = 'ap-shanghai'
const HKS_CLOUDBASE_SDK = '@cloudbase/js-sdk/3.6.1'
const HKS_CLOUDBASE_DOCS: Record<string, string> = {
  e35392d06a03dc610222450677f16abb: 'cloud_admin_combination_doc.json',
  '9cd783ff6a03e0550223dec62a0c962c': 'cloud_approved_usercreate_doc.json'
}

const TIMEOUT_MS = 25_000
let _token = ''
let _tokenExpiresAt = 0

function _writeDir(): string {
  const dir = path.join(app.getPath('userData'), 'hks-data')
  try {
    fs.mkdirSync(dir, { recursive: true })
  } catch {
    /* 目录创建失败时写入阶段会报错，不提前中断 */
  }
  return dir
}

async function _request(
  url: string,
  method: 'GET' | 'POST',
  body: unknown,
  headers: Record<string, string>
): Promise<{ status: number; bytes: Uint8Array }> {
  const init: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  }
  if (body !== null) {
    init.body = JSON.stringify(body)
    headers['Content-Type'] = 'application/json'
  }
  const res = await fetch(url, init)
  return { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) }
}

/** x-device-id 是 CloudBase 强制要求的，缺失会 400「请添加设备id」 */
function _cloudBaseHeaders(token = ''): Record<string, string> {
  const headers: Record<string, string> = {
    'X-SDK-Version': HKS_CLOUDBASE_SDK,
    'Accept-Language': 'zh-CN',
    'x-request-id': crypto.randomUUID().replaceAll('-', ''),
    'x-device-id': crypto.randomUUID().replaceAll('-', ''),
    'X-TCB-Source': 'web,unknown',
    'X-Client-Timestamp': String(Date.now()),
    'X-TCB-Region': HKS_CLOUDBASE_REGION
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  return headers
}

async function _signInAnonymous(): Promise<string> {
  if (_token && _tokenExpiresAt > Date.now() + 60_000) {
    return _token
  }
  const env = HKS_CLOUDBASE_ENV
  const url = `https://${env}.api.tcloudbasegateway.com/auth/v1/signin/anonymously?client_id=${encodeURIComponent(env)}`
  const { bytes } = await _request(url, 'POST', {}, _cloudBaseHeaders())
  let payload: any
  try {
    payload = JSON.parse(new TextDecoder('utf-8').decode(bytes))
  } catch {
    throw new Error('海斗云端匿名登录失败：响应不是 JSON')
  }
  const token = String(payload?.access_token ?? '')
  if (!token) {
    throw new Error('海斗云端匿名登录失败：未返回 access_token')
  }
  const expiresIn = Number(payload?.expires_in) || 7200
  _token = token
  _tokenExpiresAt = Date.now() + expiresIn * 1000
  return token
}

async function _fetchDoc(token: string, docId: string): Promise<any> {
  const env = HKS_CLOUDBASE_ENV
  const query = new URLSearchParams({ doc_id: docId, offset: '0', limit: '100' })
  const url =
    `https://${env}.api.tcloudbasegateway.com/v1/database/instances/(default)` +
    `/databases/(default)/collections/leaderboard/documents?${query}`
  const { status, bytes } = await _request(url, 'GET', null, _cloudBaseHeaders(token))
  const text = new TextDecoder('utf-8').decode(bytes)
  if (status !== 200) {
    throw new Error(`海斗云端文档格式异常：HTTP ${status} ${text.slice(0, 120)}`)
  }
  let payload: any
  try {
    payload = JSON.parse(text)
  } catch {
    throw new Error('海斗云端文档格式异常：响应不是 JSON')
  }
  const docs: any[] = Array.isArray(payload?.list)
    ? payload.list
    : Array.isArray(payload?.docs)
      ? payload.docs
      : []
  const doc =
    docs.find((d) => d && typeof d === 'object' && String(d?._id ?? '') === docId) ??
    (docs[0] && typeof docs[0] === 'object' ? docs[0] : null)
  if (!doc) {
    throw new Error(`海斗云端文档为空: ${docId}`)
  }
  return doc
}

/** 同步两份构筑文档到本地；任何一步失败都不抛异常，返回原因供 UI 展示 */
export async function syncHksCloudData(logger?: AkariLogger): Promise<HksSyncInfo> {
  const logs: string[] = []
  const counts: Record<string, number> = {}
  try {
    const token = await _signInAnonymous()
    logs.push('cloudbase anonymous login ok = true')

    const dir = _writeDir()
    for (const [docId, filename] of Object.entries(HKS_CLOUDBASE_DOCS)) {
      try {
        const doc = await _fetchDoc(token, docId)
        counts[filename] = Array.isArray(doc?.list) ? doc.list.length : 0
        // 原子写：先临时文件再替换，避免同步中断留下半份文档
        const target = path.join(dir, filename)
        const tmp = `${target}.tmp`
        fs.writeFileSync(tmp, JSON.stringify(doc, null, 2), 'utf-8')
        fs.renameSync(tmp, target)
        logs.push(`${filename} saved list_count=${counts[filename]} type=${String(doc?.type ?? '')}`)
      } catch (e) {
        logs.push(`${filename} 失败：${e instanceof Error ? e.message : String(e)}`)
      }
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    logger?.warn(`[hks] cloud sync failed: ${message}`)
    return { savedAt: '', officialCount: 0, approvedCount: 0, message }
  }

  if (!Object.keys(counts).length) {
    return {
      savedAt: '',
      officialCount: 0,
      approvedCount: 0,
      message: '海斗云端数据同步失败：没有任何文档拉取成功'
    }
  }
  const officialCount = counts['cloud_admin_combination_doc.json'] ?? 0
  const approvedCount = counts['cloud_approved_usercreate_doc.json'] ?? 0
  return {
    savedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    officialCount,
    approvedCount,
    message: `海斗云端数据同步完成（官方 ${officialCount} / 投稿 ${approvedCount}）`
  }
}
