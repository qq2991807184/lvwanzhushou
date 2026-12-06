import { existsSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { zipSync, strToU8, type Zippable } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { useZip } from './discover'

describe('useZip 流式解压', () => {
  const tmpBase = path.join(os.tmpdir(), `lvwan-usezip-test-${process.pid}`)
  let zipFile: string
  let dataRoot: string

  beforeAll(() => {
    mkdirSync(tmpBase, { recursive: true })
    dataRoot = path.join(tmpBase, 'dataRoot')
    mkdirSync(dataRoot, { recursive: true })

    // 混合 zip：deflate（strToU8 默认）+ store（level: 0）+ 目录项 + 越界项
    // looksLikeSkinRoot 要求 ≥3 个纯数字英雄目录，各含 ≥1 个皮肤目录
    const tree: Zippable = {
      'LeagueSkins-main/skins/1/1013/1013.fantome': strToU8('A'.repeat(200_000)),
      'LeagueSkins-main/skins/1/1013/1014/1014.fantome': [strToU8('store-mode-content'), { level: 0 }],
      'LeagueSkins-main/skins/157/157001/157001.fantome': strToU8('yasuo'),
      'LeagueSkins-main/skins/22/22001/22001.fantome': strToU8('ashe'),
      'LeagueSkins-main/skins/README.md': strToU8('readme'),
      'LeagueSkins-main/': new Uint8Array(0),
      '../evil.txt': strToU8('should not exist')
    }
    zipFile = path.join(tmpBase, 'pack.zip')
    writeFileSync(zipFile, Buffer.from(zipSync(tree)))
  })

  afterAll(() => {
    rmSync(tmpBase, { recursive: true, force: true })
  })

  it('deflate + store 混合条目全部落盘，内容一致', async () => {
    const result = await useZip(zipFile, dataRoot)
    expect(result.ok).toBe(true)
    expect(result.root).toBe(path.join(dataRoot, 'LeagueSkins-main', 'skins'))

    const big = path.join(dataRoot, 'LeagueSkins-main', 'skins', '1', '1013', '1013.fantome')
    expect(existsSync(big)).toBe(true)
    expect(readFileSync(big).toString().length).toBe(200_000)

    const store = path.join(dataRoot, 'LeagueSkins-main', 'skins', '1', '1013', '1014', '1014.fantome')
    expect(existsSync(store)).toBe(true)
    expect(readFileSync(store).toString()).toBe('store-mode-content')

    expect(existsSync(path.join(dataRoot, 'LeagueSkins-main', 'skins', 'README.md'))).toBe(true)
  })

  it('zip slip 越界条目被拒绝', async () => {
    expect(existsSync(path.resolve(dataRoot, '..', 'evil.txt'))).toBe(false)
  })

  it('zip 不存在时返回失败', async () => {
    const result = await useZip(path.join(tmpBase, 'missing.zip'), dataRoot)
    expect(result.ok).toBe(false)
    expect(result.message).toContain('不存在')
  })
})
