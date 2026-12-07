import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  classifyDllOrigin,
  executeClean,
  scanCleanTargets,
  type CleanerDeps,
  type HijackDllSignature
} from './cleaner'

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

/** 测试注入的签名表：key 是文件名小写，不认识的落 unknown */
const SIGNATURES: Record<string, HijackDllSignature> = {
  'd3d9.dll': {
    signer: 'CN=Pengu Loader Project, O=Pengu Loader Project',
    company: 'Pengu Loader',
    product: 'Pengu Loader',
    description: 'Pengu Loader injectable'
  },
  'netbios.dll': {
    signer: 'CN=Riot Games, Inc.',
    company: 'Riot Games',
    product: 'League of Legends',
    description: 'Riot network helper'
  },
  // version.dll 被检查过但没有签名（字段全空）→ unknown + 无数字签名
  'version.dll': { signer: '', company: '', product: '', description: '' },
  // 有第三方签名但带隐藏/系统属性 → 强制降级 unknown
  'mystery.dll': {
    signer: 'CN=Some Vendor',
    company: 'Some Vendor',
    product: '',
    description: '',
    attributes: 'Hidden, System, Archive'
  },
  // 非劫持名单名 + 无隐藏属性：即使无签名也不是候选，不进清单
  'tasbase.dll': { signer: '', company: 'TAS', product: '', description: '' }
}

const testDeps = (extra: Partial<CleanerDeps> = {}): CleanerDeps => ({
  isGameRunning: () => false,
  readSignatures: async (paths) => {
    const map = new Map<string, HijackDllSignature>()
    for (const p of paths) {
      const name = path.basename(p).toLowerCase()
      if (SIGNATURES[name]) map.set(p.toLowerCase(), SIGNATURES[name])
    }
    return map
  },
  ...extra
})

function setupFixture(): string {
  // Game/Logs 固定清理目录（目录存在才列入 safeItems）
  fs.mkdirSync(path.join(tempRoot, 'Game', 'Logs'), { recursive: true })
  // Game/：可疑 DLL + 官方目录 + 日志文件
  writeFile('Game/d3d9.dll', 2048)
  writeFile('Game/netbios.DLL', 1024)
  writeFile('Game/mystery.dll', 777)
  writeFile('Game/config/game.cfg', 32)
  writeFile('Game/data/spell.fsb', 4096)
  writeFile('Game/Log.txt', 16)
  writeFile('Game/some.log', 512)
  writeFile('Game/LeagueOfSettings.ini', 8)
  // LeagueClient/：劫持 DLL + 官方目录
  writeFile('LeagueClient/version.dll', 4096)
  writeFile('LeagueClient/tasbase.dll', 512)
  writeFile('LeagueClient/plugins/rads_user_kernel.xml', 64)
  writeFile('LeagueClient/config/league_client_settings.yaml', 32)
  writeFile('LeagueClient/crash.dmp', 256)
  return path.join(tempRoot, 'Game')
}

describe('classifyDllOrigin 来源识别', () => {
  it('Riot 签名 → official；Pengu → skin-tool；腾讯 → tencent；其余 → unknown', () => {
    expect(classifyDllOrigin('CN=Riot Games, Inc.', 'Riot Games', 'LoL', '')).toBe('official')
    expect(classifyDllOrigin('', 'Pengu Loader', 'Pengu Loader', '')).toBe('skin-tool')
    expect(classifyDllOrigin('', 'Tencent', 'WeGame', '')).toBe('tencent')
    // 微软签名的系统运行库（xinput1_3.dll 等）是游戏自带组件，必须受保护
    expect(
      classifyDllOrigin(
        'CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US',
        'Microsoft Corporation',
        'Microsoft Common Controller API',
        'Xbox Controller API'
      )
    ).toBe('official')
    expect(classifyDllOrigin('', '', '', '')).toBe('unknown')
    // 无签名无版本信息的任意文件不该被当成官方/换肤工具
    expect(classifyDllOrigin('', 'some cheat', 'hack menu', 'aimbot')).toBe('unknown')
  })
})

describe('scanCleanTargets 三级分级 + 来源标注', () => {
  it('可疑 DLL：只列劫持名单名或隐藏属性，其余非官方 DLL 不进清单', async () => {
    setupFixture()
    const result = await scanCleanTargets(path.join(tempRoot, 'Game'), testDeps())
    const byLabel = Object.fromEntries(result.hijackDlls.map((item) => [item.label, item]))
    // Pengu 签名 → skin-tool
    expect(byLabel['Game/d3d9.dll'].origin).toBe('skin-tool')
    // 无签名 → unknown + 无数字签名说明
    expect(byLabel['LeagueClient/version.dll'].origin).toBe('unknown')
    expect(byLabel['LeagueClient/version.dll'].source).toContain('无数字签名')
    // Riot 签名的 netbios.DLL 是游戏自带 → 不列
    expect(byLabel['Game/netbios.DLL']).toBeUndefined()
    // 非劫持名单名 + 无隐藏属性的无签名 DLL（tasbase.dll）不是候选 → 不列
    expect(byLabel['LeagueClient/tasbase.dll']).toBeUndefined()
    // 有第三方签名但带隐藏属性 → 强制降级 unknown + 标注
    expect(byLabel['Game/mystery.dll'].hidden).toBe(true)
    expect(byLabel['Game/mystery.dll'].origin).toBe('unknown')
    expect(byLabel['Game/mystery.dll'].source).toContain('隐藏/系统属性')
    expect(result.hijackDlls).toHaveLength(3)
    // 一级目录之外的 .dll 不列
    for (const item of result.hijackDlls) {
      expect(item.label.startsWith('Game/') || item.label.startsWith('LeagueClient/')).toBe(true)
    }
  })

  it('safeItems：固定 CLEAN_DIRS（存在才列）+ Game/LeagueClient 一级 .log/.dmp/.tmp', async () => {
    setupFixture()
    const result = await scanCleanTargets(path.join(tempRoot, 'Game'), testDeps())
    const labels = result.safeItems.map((item) => item.label)
    expect(labels).toContain('Game/Logs')
    expect(labels).toContain('Game/some.log')
    expect(labels).toContain('LeagueClient/crash.dmp')
    // 不存在与官方目录不该进 safeItems
    expect(labels).not.toContain('Game/config')
    expect(labels).not.toContain('Game/data')
    expect(result.safeItems.every((item) => item.kind === 'dir' || /\.log|\.dmp|\.tmp$/i.test(item.label))).toBe(true)
  })

  it('resetItems：py 白名单语义（Game 除 config/data，LeagueClient 除 config/plugins，文件除 .cfg/.ini）', async () => {
    setupFixture()
    const result = await scanCleanTargets(path.join(tempRoot, 'Game'), testDeps())
    const labels = result.resetItems.map((item) => item.label)
    expect(labels).toContain('Game/Log.txt')
    expect(labels).toContain('Game/d3d9.dll')
    expect(labels).not.toContain('Game/config')
    expect(labels).not.toContain('Game/data')
    expect(labels).not.toContain('LeagueClient/config')
    expect(labels).not.toContain('LeagueClient/plugins')
    expect(labels.some((label) => label.endsWith('.cfg') || label.endsWith('.ini'))).toBe(false)
  })

  it('ACE 目录只列存在的固定路径', async () => {
    setupFixture()
    const result = await scanCleanTargets(path.join(tempRoot, 'Game'), testDeps())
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
    }, testDeps())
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
    }, testDeps({ isGameRunning: () => true }))
    expect(result.removed).toBe(0)
    expect(result.failed.length).toBeGreaterThan(0)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(true)
  })

  it('布尔勾选（无 hijackPaths）只删换肤工具来源，unknown/tencent/official 不删', async () => {
    setupFixture()
    await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: true,
      cleanSafeItems: true,
      cleanResetItems: false,
      cleanAceDirs: false
    }, testDeps())
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(false)
    // Riot 签名的 netbios.dll 与无签名的 version.dll 都必须保留
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'netbios.DLL'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'version.dll'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'some.log'))).toBe(false)
  })

  it('hijackPaths 白名单：只删勾选的文件，名单外与官方文件跳过', async () => {
    setupFixture()
    const gameDir = path.join(tempRoot, 'Game')
    const versionDll = path.join(tempRoot, 'LeagueClient', 'version.dll')
    const netbiosDll = path.join(tempRoot, 'Game', 'netbios.DLL')
    const result = await executeClean(gameDir, {
      cleanHijackDlls: true,
      hijackPaths: [versionDll, netbiosDll], // 用户明确勾了 official 的 netbios
      cleanSafeItems: false,
      cleanResetItems: false,
      cleanAceDirs: false
    }, testDeps())
    // official 签名的 netbios 不在可疑清单里 → 按名单外跳过
    expect(fs.existsSync(netbiosDll)).toBe(true)
    expect(result.logs.some((line) => line.includes('名单外'))).toBe(true)
    // unknown 的 version.dll 用户明确勾选 → 删
    expect(fs.existsSync(versionDll)).toBe(false)
    expect(result.removed).toBe(1)
    // 名单外（没勾的 d3d9）不动
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(true)
  })

  it('hijackPaths 里的安装根外路径直接忽略', async () => {
    setupFixture()
    const outside = path.join(os.tmpdir(), 'not-in-install-root.dll')
    fs.writeFileSync(outside, 'x')
    try {
      const result = await executeClean(path.join(tempRoot, 'Game'), {
        cleanHijackDlls: true,
        hijackPaths: [outside],
        cleanSafeItems: false,
        cleanResetItems: false,
        cleanAceDirs: false
      }, testDeps())
      expect(result.removed).toBe(0)
      expect(result.logs.some((line) => line.includes('名单外'))).toBe(true)
      expect(fs.existsSync(outside)).toBe(true)
    } finally {
      fs.rmSync(outside, { force: true })
    }
  })

  it('勾 reset 时按白名单语义删除（保留 config/data/plugins 与 .cfg/.ini）', async () => {
    setupFixture()
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: false,
      cleanSafeItems: false,
      cleanResetItems: true,
      cleanAceDirs: false
    }, testDeps())
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'Log.txt'))).toBe(false)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'config'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'data'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'config'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'plugins'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'LeagueOfSettings.ini'))).toBe(true)
    // py 白名单语义下 resetItems 也包含劫持 DLL（文件除 .cfg/.ini 全列）
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(false)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'netbios.DLL'))).toBe(false)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'version.dll'))).toBe(false)
    expect(result.failed).toHaveLength(0)
  })

  it('路径前缀安全网：所有真实删除都落在安装根内，ACE 目录走独立白名单', async () => {
    setupFixture()
    const removedPaths: string[] = []
    const result = await executeClean(path.join(tempRoot, 'Game'), {
      cleanHijackDlls: false,
      cleanSafeItems: true,
      cleanResetItems: true,
      cleanAceDirs: true
    }, {
      ...testDeps(),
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
      hijackPaths: [
        path.join(tempRoot, 'Game', 'd3d9.dll'),
        path.join(tempRoot, 'LeagueClient', 'version.dll')
      ],
      cleanSafeItems: false,
      cleanResetItems: false,
      cleanAceDirs: false
    }, {
      ...testDeps(),
      removePath: (target) => {
        if (target.toLowerCase().includes('d3d9')) {
          throw new Error('EBUSY')
        }
        fs.rmSync(target, { recursive: true, force: true })
      }
    })
    expect(result.failed.length).toBe(1)
    expect(result.removed).toBe(1)
    expect(fs.existsSync(path.join(tempRoot, 'Game', 'd3d9.dll'))).toBe(true)
    expect(fs.existsSync(path.join(tempRoot, 'LeagueClient', 'version.dll'))).toBe(false)
  })
})
