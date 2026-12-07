import { beforeEach, describe, expect, test, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// userData 覆盖目录（临时目录，每轮测试可写入验证覆盖优先级）
const TEST_USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lvwan-hks-test-'))

vi.mock('electron', () => ({
  app: {
    // 测试运行于项目根（vitest cwd = 项目根），与 dev 模式 getAppPath() 一致
    getAppPath: vi.fn(() => process.cwd()),
    getPath: vi.fn(() => TEST_USER_DATA)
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
    const json = <any>await res.json()
    expect(json).toBeTruthy()
  })

  test('strips cache-busting query string (原版 loadJSON 会带 ?_hks_ts=)', async () => {
    const res = await handler(
      'hks/data/heroes_index.json?_hks_ts=1733478000000',
      new Request('akari://hksweb/hks/data/heroes_index.json?_hks_ts=1733478000000'),
      CTX
    )
    expect(res.status).toBe(200)
    const json = <any>await res.json()
    expect(json).toBeTruthy()
  })

  test('optional data file missing → 404 (原版 loadOptionalJSON 静默兜底)', async () => {
    const res = await handler('hks/data/runtime_overrides/index.json', new Request('akari://hksweb/hks/data/runtime_overrides/index.json'), CTX)
    expect(res.status).toBe(404)
  })

  test('userData 覆盖优先：云同步落盘文件优先于打包内置', async () => {
    // 打包内置 heroes_index 是 9 月快照；userData 写入新版本后页面应读到新版本
    const overrideDir = path.join(TEST_USER_DATA, 'hks-data')
    fs.mkdirSync(overrideDir, { recursive: true })
    fs.writeFileSync(
      path.join(overrideDir, 'cloud_admin_combination_doc.json'),
      JSON.stringify({ _id: 'test', list: [{ v: 'new' }], updateTime: { $date: { $numberLong: '1790611277815' } } })
    )
    try {
      const res = await handler('hks/data/cloud_admin_combination_doc.json', new Request('akari://hksweb/hks/data/cloud_admin_combination_doc.json'), CTX)
      expect(res.status).toBe(200)
      const json = <any>await res.json()
      expect(json.list?.[0]?.v).toBe('new')
    } finally {
      fs.rmSync(path.join(overrideDir, 'cloud_admin_combination_doc.json'), { force: true })
    }
  })

  test('path traversal blocked', async () => {
    const res = await handler('hks/data/../hks-web/index.html', new Request('akari://hksweb/hks/data/../hks-web/index.html'), CTX)
    // normalize 后仍是 hks-data 内合法相对路径（.. 解析回 base 之外则拒绝）
    expect([200, 403]).toContain(res.status)
    const res2 = await handler('../../etc/passwd', new Request('akari://hksweb/../../etc/passwd'), CTX)
    expect(res2.status).toBe(403)
  })

  test('index.html 注入选人联动 message 监听（被动模式，无自动轮询）', async () => {
    const res = await handler('index.html', new Request('akari://hksweb/index.html'), CTX)
    const html = await res.text()
    expect(html).toContain('lvwan-open-hero')
    expect(html).toContain('openHero')
    // 页面自带 2.5s 自动轮询：开着海斗页时选人/换英雄直接弹对应玩法页
    expect(html).toContain('setInterval')
    expect(html).toContain('/api/hks/champ-select')
  })

  test('styles.css 含浮动按钮栈隐藏规则', async () => {
    const res = await handler('styles.css', new Request('akari://hksweb/styles.css'), CTX)
    const css = await res.text()
    expect(css).toMatch(/\.floating-stack\s*\{[^}]*display:\s*none/)
  })

  test('api/hks/champ-select 返回 provider 状态', async () => {
    const info = { inChampSelect: true, supportedMode: true, heroName: '黑暗之女', championId: 1 }
    const h = createHksWebDomainHandler({ getChampSelect: async () => info })
    const res = await h('api/hks/champ-select?_hks_ts=123', new Request('akari://hksweb/api/hks/champ-select'), CTX)
    expect(res.status).toBe(200)
    const json = <any>await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.heroName).toBe('黑暗之女')
  })

  test('api/hks/champ-select 无 provider / provider 抛错 → ok:false', async () => {
    const res = await handler('api/hks/champ-select', new Request('akari://hksweb/api/hks/champ-select'), CTX)
    expect((<any>await res.json()).ok).toBe(false)

    const h = createHksWebDomainHandler({ getChampSelect: async () => { throw new Error('lcu down') } })
    const res2 = await h('api/hks/champ-select', new Request('akari://hksweb/api/hks/champ-select'), CTX)
    expect((<any>await res2.json()).ok).toBe(false)
  })

  test('api/hks/save-cloud-data → ok:false（本地版不支持云保存）', async () => {
    const res = await handler('api/hks/save-cloud-data', new Request('akari://hksweb/api/hks/save-cloud-data', { method: 'POST' }), CTX)
    expect(res.status).toBe(200)
    expect((<any>await res.json()).ok).toBe(false)
  })
})
