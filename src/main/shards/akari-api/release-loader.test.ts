import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AkariApiMainContext } from './context'
import { AkariApiReleaseLoader } from './release-loader'
import { AkariApiState } from './state'

vi.mock('electron', () => ({
  app: { getVersion: () => '1.5.3' }
}))

vi.mock('axios', () => ({
  default: { get: vi.fn() }
}))

const githubLatestRelease = {
  tag_name: 'v1.5.3',
  published_at: '2026-07-16T06:00:00.000Z',
  body: '更新内容',
  draft: false,
  prerelease: false,
  assets: [
    {
      name: 'LvWan-1.5.3-x64.7z',
      size: 2048,
      content_type: 'application/x-7z-compressed',
      browser_download_url: 'https://github.com/qq2991807184/lvwanzhushou/releases/download/v1.5.3/LvWan-1.5.3-x64.7z'
    }
  ]
}

const expectedRelease = {
  version: '1.5.3',
  publishedAt: '2026-07-16T06:00:00.000Z',
  description: '更新内容',
  artifacts: [
    {
      platform: 'win32',
      arch: 'x64',
      fileName: 'LvWan-1.5.3-x64.7z',
      size: 2048,
      contentType: 'application/x-7z-compressed',
      sha256: null,
      downloadUrl:
        'https://github.com/qq2991807184/lvwanzhushou/releases/download/v1.5.3/LvWan-1.5.3-x64.7z'
    }
  ]
}

function createContext() {
  return {
    api: { getLatestRelease: vi.fn() },
    appCommon: { settings: { locale: 'zh-CN' } },
    logger: { info: vi.fn(), warn: vi.fn() },
    state: new AkariApiState()
  } as unknown as AkariApiMainContext
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('Akari API release loader', () => {
  it('maps a GitHub release into the AkariRelease shape without filtering artifacts', async () => {
    vi.mocked(axios.get).mockResolvedValue({
      data: {
        ...githubLatestRelease,
        assets: [
          ...githubLatestRelease.assets,
          {
            name: 'LvWan-1.5.3-win.zip',
            size: 1024,
            content_type: 'application/octet-stream',
            browser_download_url: 'https://example.com/LvWan-1.5.3-win.zip'
          }
        ]
      }
    } as never)

    const context = createContext()
    const loader = new AkariApiReleaseLoader(context)

    await loader.updateLatestRelease('zh-CN')

    expect(context.state.latestRelease).toEqual({
      ...expectedRelease,
      artifacts: [
        ...expectedRelease.artifacts,
        {
          platform: 'win32',
          arch: 'x64',
          fileName: 'LvWan-1.5.3-win.zip',
          size: 1024,
          contentType: 'application/octet-stream',
          sha256: null,
          downloadUrl: 'https://example.com/LvWan-1.5.3-win.zip'
        }
      ]
    })
  })

  it('strips the v prefix so the version is a valid semver', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: githubLatestRelease } as never)

    const loader = new AkariApiReleaseLoader(createContext())
    const release = await loader.updateLatestRelease('zh-CN')

    expect(release.version).toBe('1.5.3')
  })

  it('shares an in-flight request without changing its data', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: githubLatestRelease } as never)

    const loader = new AkariApiReleaseLoader(createContext())

    const firstUpdate = loader.updateLatestRelease('zh-CN')
    const secondUpdate = loader.updateLatestRelease('zh-CN')

    await expect(firstUpdate).resolves.toEqual(expectedRelease)
    await expect(secondUpdate).resolves.toEqual(expectedRelease)
    expect(axios.get).toHaveBeenCalledTimes(1)
  })

  it('tracks whether the latest release is being updated', async () => {
    let resolveRequest!: (value: unknown) => void
    vi.mocked(axios.get).mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve
      }) as never
    )

    const context = createContext()
    const loader = new AkariApiReleaseLoader(context)

    const update = loader.updateLatestRelease('zh-CN')

    expect(context.state.isUpdatingLatestRelease).toBe(true)
    resolveRequest({ data: githubLatestRelease })
    await update
    expect(context.state.isUpdatingLatestRelease).toBe(false)
  })

  it('keeps the state clean when the repository has no release yet', async () => {
    vi.mocked(axios.get).mockRejectedValue(new Error('Request failed with status code 404'))

    const context = createContext()
    const loader = new AkariApiReleaseLoader(context)

    await expect(loader.updateLatestRelease('zh-CN')).rejects.toThrow('404')

    expect(context.state.latestRelease).toBeNull()
    expect(context.state.isUpdatingLatestRelease).toBe(false)
    expect(context.logger.warn).toHaveBeenCalled()
  })
})
