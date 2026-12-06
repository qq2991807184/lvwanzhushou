import { LEAGUE_AKARI_REPOSITORY } from '@shared/constants/common'
import {
  type AkariApiLanguage,
  type AkariRelease,
  type AkariReleaseArtifact,
  AkariReleaseSchema
} from '@shared/shards/akari-api'
import axios from 'axios'
import { app } from 'electron'

import type { AkariApiMainContext } from './context'

/**
 * 自更新数据源。
 *
 * 原实现读上游 Akari 服务端（akari-api.yuru-yuri.com）的 /releases，那个服务只返回
 * LeagueAkari 官方制品，装在二创版本上会把客户端换回官方包。这里改成本仓库的
 * GitHub Releases，返回结构在 mapGitHubRelease 里映射回原有的 AkariRelease，
 * 下游 SelfUpdateController / SelfUpdateExecutor 的逻辑一行不用改。
 *
 * 仓库还没发 release 时 GitHub 返回 404，由调用方 catch 后降级（不弹升级提示）。
 */
const LATEST_RELEASE_ENDPOINT = `https://api.github.com/repos/${LEAGUE_AKARI_REPOSITORY}/releases/latest`

interface GitHubReleaseAsset {
  name: string
  size: number
  content_type: string
  browser_download_url: string
}

interface GitHubLatestRelease {
  tag_name: string
  published_at: string | null
  body: string | null
  draft: boolean
  prerelease: boolean
  assets: GitHubReleaseAsset[]
}

/**
 * 从制品文件名推断平台。Windows 产物由 electron-builder 生成，文件名里通常只有
 * 版本号和架构（LvWan-1.5.3-x64.7z），所以认不出 mac/linux 时按 win32 处理。
 */
function inferArtifactPlatform(fileName: string): string {
  const lower = fileName.toLowerCase()

  if (lower.includes('mac') || lower.includes('darwin') || lower.includes('dmg')) {
    return 'darwin'
  }

  if (lower.includes('linux') || lower.includes('appimage') || lower.includes('deb')) {
    return 'linux'
  }

  return 'win32'
}

function inferArtifactArch(fileName: string): string {
  const lower = fileName.toLowerCase()

  if (lower.includes('arm64') || lower.includes('aarch64')) {
    return 'arm64'
  }

  if (lower.includes('ia32') || lower.includes('x86') || lower.includes('32bit')) {
    return 'ia32'
  }

  return 'x64'
}

function mapGitHubRelease(release: GitHubLatestRelease): AkariRelease {
  const artifacts: AkariReleaseArtifact[] = release.assets.map((asset) => ({
    platform: inferArtifactPlatform(asset.name),
    arch: inferArtifactArch(asset.name),
    fileName: asset.name,
    size: asset.size,
    contentType: asset.content_type,
    // GitHub release 元数据里不带 sha256，留 null，下游会跳过校验
    sha256: null,
    downloadUrl: asset.browser_download_url
  }))

  return {
    // tag 形如 v1.5.3，去掉前缀才是 semver，下游 gt() 才能比较
    version: release.tag_name.replace(/^v/i, ''),
    publishedAt: release.published_at ?? new Date().toISOString(),
    description: release.body ?? '',
    artifacts
  }
}

export class AkariApiReleaseLoader {
  private _updatePromise: Promise<AkariRelease> | null = null

  constructor(private readonly _context: AkariApiMainContext) {}

  updateLatestRelease(language: AkariApiLanguage) {
    if (this._updatePromise) {
      return this._updatePromise
    }

    this._context.state.setUpdatingLatestRelease(true)

    const updatePromise = this._fetchLatestRelease(language)
      .then((release) => {
        this._context.state.setLatestRelease(release)
        this._context.logger.info('Updated latest release')
        return release
      })
      .catch((error) => {
        this._context.logger.warn(`Update latest release failed (${language})`, error)
        throw error
      })
      .finally(() => {
        this._context.state.setUpdatingLatestRelease(false)
        if (this._updatePromise === updatePromise) {
          this._updatePromise = null
        }
      })

    this._updatePromise = updatePromise
    return updatePromise
  }

  private async _fetchLatestRelease(language: AkariApiLanguage): Promise<AkariRelease> {
    const response = await axios.get<GitHubLatestRelease>(LATEST_RELEASE_ENDPOINT, {
      timeout: 15_000,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        // GitHub API 强制要求 UA，缺了直接 403
        'User-Agent': `LvWan/${app.getVersion()} (${language})`
      }
    })

    return AkariReleaseSchema.parse(mapGitHubRelease(response.data))
  }
}
