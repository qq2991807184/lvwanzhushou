import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { executeClean, scanCleanTargets } from './cleaner'

let tempRoot = ''

beforeEach(() => {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skin-swap-cleaner-'))
})

afterEach(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true })
})

function writeFile(relative: string, size = 10): string {
  const full = path.join(tempRoot, ...relative.split('/'))
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, Buffer.alloc(Math.max(1, size), 0x61))
  return full
}

function setupFixture(): string {
  // Game/Logs 固定清理目录（目录存在才列入 safeItems）
  fs.mkdirSync(path.join(tempRoot, 'Game', 'Logs'), { recursive: true })
  // Game/：劫持 DLL + 官方目录 + 日志文件
  writeFile('Game/d3d9.dll', 2048)
  writeFile('Game/netbios.DLL', 1024)
  writeFile('Game/config/game.cfg', 32)
  writeFile('Game/data/spell.fsb', 4096)
  writeFile('Game/Log.txt', 16)
  writeFile('Game/some.log', 512)
  writeFile('Game/LeagueOfSettings.ini', 8)
  // LeagueClient/：劫持 DLL + 官方目录
  writeFile('LeagueClient/version.dll', 4096)
  writeFile('LeagueClient/plugins/rads_user_kernel.xml', 64)
  writeFile('LeagueClient/config/league_client_settings.yaml', 32)
  writeFile('LeagueClient/crash.dmp', 256)
  return path.join(tempRoot, 'Game')
}

describe('scanCleanTargets 三级分级', () => {
  it('劫持 DLL 只列 Game/ 与 LeagueClient/ 一级、大小写不敏感', () => {
    setupFixture()
    const result = scanCleanTargets(path.join(tempRoot, 'Game'))
    const labels = result.hijackDlls.map((item) => item.label)
    expect(labels).toContain('Game/d3d9.dll')
    expect(labels).toContain('Game/netbios.DLL')
    expect(labels).toContain('LeagueClient/version.dll')
    expect(result.hijackDlls).toHaveLength(3)
    // 不递归：一级之外的同名文件不列
    expect(labels.every((label) => label.includes('/'))).toBe(true)
  })

  it('safeItems：固定 CLEAN_DIRS（存在才列）+ Game/LeagueClient 一级 .log/.dmp/.tmp', () => {
    setupFixture()
    const result = scanCleanTargets(path.join(tempRoot, 'Game'))
    const labels = result.safeItems.map((item) => item.label)
    expect(labels).toContain('Game/Logs')
    expect(labels).toContain('Game/some.log')
    expect(labels).toContain('LeagueClient/crash.dmp')
    // 不存在与官方目录不该进 safeItems
    expect(labels).not.toContain('Game/config')
    expect(labels).not.toContain('Game/data')
    expect(result.safeItems.every((item) => item.kind === 'dir' || /\.log|\.dmp|\.tmp$/i.test(item.label))).toBe(true)
  })

  it('resetItems：py 白名单语义（Game 除 config/data，LeagueClient 除 config/plugins，文件除 .cfg/.ini）', () => {
    setupFixture()
    const result = scanCleanTargets(path.join(tempRoot, 'Game'))
    const labels = result.resetItems.map((item) => item.label)
    expect(labels).toContain('Game/Log.txt')
    expect(labels).toContain('Game/d3d9.dll')
    expect(labels).not.toContain('Game/config')
    expect(labels).not.toContain('Game/data')
    expect(labels).not.toContain('LeagueClient/config')
    expect(labels).not.toContain('LeagueClient/plugins')
    expect(labels.some((label) => label.endsWith('.cfg') || label.endsWith('.ini'))).toBe(false)
  })

  it('ACE 目录只列存在的固定路径', () => {
    setupFixture()
    const result = scanCleanTargets(path.join(tempRoot, 'Game'))
    // 机器上可能真实存在 ACE 目录：只断言列出的都是 ACE_DIRS 固定路径且为目录
    const allowed = new Set(['c:\\program files\\anticheatexpert', 'c:\\programdata\\anticheatexpert'])
    for (const item of result.aceDirs) {
      expect(item.kind).toBe('dir')
      expect(allowed.has(item.path.toLowerCase())).toBe(true)
    }
    const totalSize = result.totalSize
    expect(totalSize).toBeGreaterThan(0)
  })
})

describe('executeClean', () => {
  it('options 全 false 时不删除任何内容', async () => {
    setupFixture()
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: false,
      cleanSafeItems: false,
      cleanResetItems: false,
      cleanAceDirs: false
    }, { isGameRunning: () => false })
    expect(result.removed).toBe(0)
    expect(result.removedSize).toBe(0)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'some.log'))).toBe(true)
  })

  it('游戏运行中直接返回失败且不删除', async () => {
    setupFixture()
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: true,
      cleanSafeItems: true,
      cleanResetItems: true,
      cleanAceDirs: false
    }, { isGameRunning: () => true })
    expect(result.removed).toBe(0)
    expect(result.failed.length).toBeGreaterThan(0)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(true)
  })

  it('只删勾选项：勾 DLL+safe 不动 reset', async () => {
    setupFixture()
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: true,
      cleanSafeItems: true,
      cleanResetItems: false,
      cleanAceDirs: false
    }, { isGameRunning: () => false })
    expect(result.removed).toBeGreaterThanOrEqual(4)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(false)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'version.dll'))).toBe(false)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'some.log'))).toBe(false)
    // reset 级保留
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'Log.txt'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'data'))).toBe(true)
  })

  it('勾 reset 时按白名单语义删除（保留 config/data/plugins 与 .cfg/.ini）', async () => {
    setupFixture()
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: false,
      cleanSafeItems: false,
      cleanResetItems: true,
      cleanAceDirs: false
    }, { isGameRunning: () => false })
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'Log.txt'))).toBe(false)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'config'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'data'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'config'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'plugins'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'LeagueOfSettings.ini'))).toBe(true)
    // py 白名单语义下 resetItems 也包含劫持 DLL（文件除 .cfg/.ini 全列）
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(false)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'version.dll'))).toBe(false)
    expect(result.failed).toHaveLength(0)
  })

  it('路径前缀安全网：所有真实删除都落在安装根内，ACE 目录走独立白名单', async () => {
    setupFixture()
    const removedPaths: string[] = []
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: true,
      cleanSafeItems: true,
      cleanResetItems: true,
      cleanAceDirs: true
    }, {
      isGameRunning: () => false,
      removePath: (target) => {
        removedPaths.push(path.resolve(target))
        if (target.toLowerCase().includes('anticheatexpert')) {
          // 不真删机器上的 ACE 目录，仅验证它通过 ACE 白名单未被拒
          return
        }
        // 安全网生效则这里不可能遇到安装根之外的路径
        expect(
          path.resolve(target).toLowerCase().startsWith(path.resolve(tempRoot).toLowerCase() + path.sep)
        ).toBe(true)
        fs.rmSync(target, { recursive: true, force: true })
      }
    })
    expect(removedPaths.length).toBeGreaterThan(0)
    expect(result.failed).toHaveLength(0)
    expect(removedPaths.some((target) => target.toLowerCase().includes('anticheatexpert'))).toBe(true)
  })

  it('removePath 抛错计入 failed 且继续处理后续项', async () => {
    setupFixture()
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: true,
      cleanSafeItems: false,
      cleanResetItems: false,
      cleanAceDirs: false
    }, {
      isGameRunning: () => false,
      removePath: (target) => {
        if (target.toLowerCase().includes('d3d9')) {
          throw new Error('EBUSY')
        }
        fs.rmSync(target, { recursive: true, force: true })
      }
    })
    expect(result.failed.length).toBe(1)
    expect(result.removed).toBe(2)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'version.dll'))).toBe(false)
  })
})
