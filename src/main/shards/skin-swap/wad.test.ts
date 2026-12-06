import { beforeAll, describe, expect, it } from 'vitest'

import { initWadHashing, readWadLayout, slotHash, wadPathHash } from './wad'

describe('wad hashing', () => {
  beforeAll(async () => {
    await initWadHashing()
  })

  it('matches the xxhash64 values measured with xxhash-wasm h64Raw', () => {
    expect(slotHash('annie', 0).toString(16)).toBe('599c1dd4b0fe6ef4')
    expect(slotHash('annie', 1).toString(16)).toBe('6eccf735a9ca38df')
    expect(slotHash('ahri', 0).toString(16)).toBe('49e643f9c8a74bc7')
    expect(slotHash('Lux', 7).toString(16)).toBe('968157cbadcf8ed1')
  })

  it('normalizes resource paths the same way as slot hashes', () => {
    expect(wadPathHash('data\\characters\\Annie\\skins\\skin0.bin')).toBe(slotHash('annie', 0))
  })
})

describe('wad layout', () => {
  it('rejects buffers that are too short or have a bad magic', () => {
    expect(readWadLayout(Buffer.alloc(8))).toBeNull()
    const bad = Buffer.alloc(272)
    bad.write('XX\x03', 0, 'latin1')
    bad[3] = 9
    expect(readWadLayout(bad)).toBeNull()
  })

  it('accepts a valid version 3 header with an empty TOC', () => {
    const wad = Buffer.alloc(272)
    wad.write('RW\x03', 0, 'latin1')
    wad[3] = 3
    wad.writeUInt32LE(0, 268)
    expect(readWadLayout(wad)).toEqual({ count: 0, tocEnd: 272 })
  })
})
