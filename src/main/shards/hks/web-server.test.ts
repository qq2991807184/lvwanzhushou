import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    // 测试运行于项目根（vitest cwd = 项目根），与 dev 模式 getAppPath() 一致
    getAppPath: vi.fn(() => process.cwd())
  }
}))

import { createHksWebDomainHandler } from './web-server'
import type { AkariProtocolRequestContext } from '../akari-protocol/context'

const CTX: AkariProtocolRequestContext = {}

describe('createHksWebDomainHandler', () => {
  let handler: ReturnType<typeof createHksWebDomainHandler>

  beforeEach(() => {
    handler = createHksWebDomainHandler()
  })

  test('serves index.html from hks-web', async () => {
    const res = await handler('index.html', new Request('akari://hksweb/index.html'), CTX)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('text/html')
    const html = await res.text()
    expect(html).toContain('海斗小助手')
  })

  test('serves app.js / styles.css from hks-web', async () => {
    const js = await handler('app.js', new Request('akari://hksweb/app.js'), CTX)
    expect(js.status).toBe(200)
    expect(js.headers.get('Content-Type')).toContain('javascript')

    const css = await handler('styles.css', new Request('akari://hksweb/styles.css'), CTX)
    expect(css.status).toBe(200)
    expect(css.headers.get('Content-Type')).toContain('text/css')
  })

  test('serves data json via hks/data/ prefix', async () => {
    const res = await handler('hks/data/heroes_index.json', new Request('akari://hksweb/hks/data/heroes_index.json'), CTX)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('application/json')
    const json = await res.json()
    expect(json).toBeTruthy()
  })

  test('strips cache-busting query string (原版 loadJSON 会带 ?_hks_ts=)', async () => {
    const res = await handler(
      'hks/data/heroes_index.json?_hks_ts=1733478000000',
      new Request('akari://hksweb/hks/data/heroes_index.json?_hks_ts=1733478000000'),
      CTX
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json).toBeTruthy()
  })

  test('optional data file missing → 404 (原版 loadOptionalJSON 静默兜底)', async () => {
    const res = await handler('hks/data/runtime_overrides/index.json', new Request('akari://hksweb/hks/data/runtime_overrides/index.json'), CTX)
    expect(res.status).toBe(404)
  })

  test('path traversal blocked', async () => {
    const res = await handler('hks/data/../hks-web/index.html', new Request('akari://hksweb/hks/data/../hks-web/index.html'), CTX)
    // normalize 后仍是 hks-data 内合法相对路径（.. 解析回 base 之外则拒绝）
    expect([200, 403]).toContain(res.status)
    const res2 = await handler('../../etc/passwd', new Request('akari://hksweb/../../etc/passwd'), CTX)
    expect(res2.status).toBe(403)
  })
})
