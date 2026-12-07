// 选人换肤浮窗：选人阶段自动出现在客户端「皮肤轮播」右侧（用户指定的锚点）。
// 预览图走 LCU 本地资源（akari://league-client 代理），每张皮肤都有图，不依赖远程。
import { getLeagueClientWindowPlacement, NATIVE_SUPPORT } from '@main/native'
import icon from '@resources/LA_ICON.ico?asset&asarUnpack'
import { compareShallow } from 'mobx'
import { z } from 'zod'

import { BaseAkariWindow } from '../base-akari-window'
import type { WindowManagerMainContext } from '../context'
import { SkinSwapWindowSettings, SkinSwapWindowState } from './state'

export class AkariSkinSwapWindow extends BaseAkariWindow<
  SkinSwapWindowState,
  SkinSwapWindowSettings
> {
  static readonly NAMESPACE_SUFFIX = 'skin-swap-window'
  static readonly HTML_ENTRY = 'skin-swap-window.html'
  static readonly TITLE = 'LvWan Skin Swap'
  static readonly BASE_WIDTH = 340
  static readonly BASE_HEIGHT = 430

  /** 收起态胶囊尺寸（仿官方皮肤面板的 − 交互：− 收起成小条，点开还原） */
  static readonly COLLAPSED_WIDTH = 200
  static readonly COLLAPSED_HEIGHT = 44

  /** 浮窗锚点：客户端宽度比例——皮肤轮播条右缘（用户框选位置，轮播条占宽约 31%~68%） */
  static readonly ANCHOR_X_RATIO = 0.68
  /** 贴客户端右/下边缘的安全边距 */
  static readonly EDGE_MARGIN = 12
  static readonly POSITION_POLL_INTERVAL = 1500

  private _positionTimer: NodeJS.Timeout | null = null

  constructor(_context: WindowManagerMainContext) {
    const state = new SkinSwapWindowState()
    const settings = new SkinSwapWindowSettings()

    super(_context, AkariSkinSwapWindow.NAMESPACE_SUFFIX, state, settings, {
      baseWidth: AkariSkinSwapWindow.BASE_WIDTH,
      baseHeight: AkariSkinSwapWindow.BASE_HEIGHT,
      // 下限放宽到胶囊尺寸：收起态要能 setSize 到 200x44
      minWidth: AkariSkinSwapWindow.COLLAPSED_WIDTH,
      minHeight: AkariSkinSwapWindow.COLLAPSED_HEIGHT,
      htmlEntry: AkariSkinSwapWindow.HTML_ENTRY,
      rememberPosition: false,
      rememberSize: false,
      repositionWindowIfInvisible: true,
      settingSchema: {
        pinned: {
          default: settings.pinned,
          schema: z.boolean(),
          transform: () => true
        },
        enabled: { default: settings.enabled, schema: z.boolean() }
      },
      browserWindowOptions: {
        title: AkariSkinSwapWindow.TITLE,
        icon,
        show: false,
        frame: false,
        resizable: false,
        focusable: true,
        maximizable: false,
        minimizable: false,
        fullscreenable: false,
        transparent: true,
        hasShadow: false,
        thickFrame: false,
        roundedCorners: false,
        skipTaskbar: true,
        autoHideMenuBar: true,
        backgroundColor: '#00000000',
        webPreferences: {
          backgroundThrottling: false
        }
      }
    })
  }

  private _watchSkinSwapWindow() {
    if (!this.settings.pinned) {
      this._settingService.set('pinned', true)
    }

    this._mobxUtils.reaction(
      () => [this.settings.enabled, this._windowManager.state.isManagerFinishedInit],
      ([enabled, finishedInit]) => {
        if (!finishedInit) {
          return
        }

        if (enabled) {
          this.createWindow()
        } else {
          this.close(true)
        }
      },
      {
        fireImmediately: true,
        equals: compareShallow,
        delay: 500
      }
    )

    // 选人阶段显示，其他阶段隐藏
    this._mobxUtils.reaction(
      () => [this._leagueClient.data.gameflow.session?.phase, this.state.ready],
      ([phase, ready]) => {
        if (!ready) {
          return
        }

        if (phase === 'ChampSelect') {
          this._applyOverlayBehavior()
          this.show()
          this._repositionToClientWindow()
          this._startPositionPoll()
        } else {
          this._stopPositionPoll()
          this.hide()
        }
      },
      { fireImmediately: true, equals: compareShallow }
    )
  }

  private _applyOverlayBehavior() {
    if (!this._window || this._window.isDestroyed()) {
      return
    }

    this._window.setSkipTaskbar(true)
    this._window.setAlwaysOnTop(true, 'screen-saver', 1)
    this._window.setIgnoreMouseEvents(false)
  }

  /**
   * 贴到客户端皮肤轮播条的右侧（用户箭头指定位置）：
   * 轮播条在客户端底部中央，其右侧空白区 = 横向 72% 起、纵向贴底收边。
   * placement 返回的是 DPI 归一化逻辑坐标，与 Electron setPosition 的 DIP 一致。
   */
  private _repositionToClientWindow() {
    if (!this._window || this._window.isDestroyed()) {
      return
    }

    try {
      const info = getLeagueClientWindowPlacement()
      if (!info || !info.width || !info.height) {
        return
      }

      const [width, height] = this._window.getSize() ?? [AkariSkinSwapWindow.BASE_WIDTH, AkariSkinSwapWindow.BASE_HEIGHT]
      const x = Math.min(
        info.left + Math.round(info.width * AkariSkinSwapWindow.ANCHOR_X_RATIO),
        info.left + info.width - width - AkariSkinSwapWindow.EDGE_MARGIN
      )
      const y = Math.max(
        info.top + AkariSkinSwapWindow.EDGE_MARGIN,
        info.top + info.height - height - AkariSkinSwapWindow.EDGE_MARGIN
      )
      this._window.setPosition(x, y)
    } catch (error) {
      // 非 Windows 或客户端窗口不可得：停在当前位置
      this._logger.debug('Failed to get league client window placement', error)
    }
  }

  private _startPositionPoll() {
    if (this._positionTimer) {
      return
    }
    this._positionTimer = setInterval(() => {
      if (this._leagueClient.data.gameflow.session?.phase === 'ChampSelect') {
        this._repositionToClientWindow()
      }
    }, AkariSkinSwapWindow.POSITION_POLL_INTERVAL)
  }

  private _stopPositionPoll() {
    if (this._positionTimer) {
      clearInterval(this._positionTimer)
      this._positionTimer = null
    }
  }

  override hide() {
    this._stopPositionPoll()
    super.hide()
  }

  override async onInit() {
    await super.onInit()

    // 收起 / 展开（仿官方皮肤面板 − 交互）：按状态改窗口尺寸并保持锚点
    this._context.ipc.onCall(this._namespace, 'collapse', () => this.setCollapsed(true))
    this._context.ipc.onCall(this._namespace, 'expand', () => this.setCollapsed(false))

    if (!NATIVE_SUPPORT.nativeInput.available) {
      this._logger.warn('Native support unavailable, skin-swap overlay disabled')
      await this._settingService.set('enabled', false)
      return
    }

    this._watchSkinSwapWindow()
  }

  async setCollapsed(collapsed: boolean): Promise<void> {
    if (!this._window || this._window.isDestroyed()) {
      return
    }
    this.state.setCollapsed(collapsed)
    const [width, height] = collapsed
      ? [AkariSkinSwapWindow.COLLAPSED_WIDTH, AkariSkinSwapWindow.COLLAPSED_HEIGHT]
      : [AkariSkinSwapWindow.BASE_WIDTH, AkariSkinSwapWindow.BASE_HEIGHT]
    this._window.setSize(width, height)
    // 尺寸变了重新贴一次锚点，保持右缘对齐轮播条右缘
    this._repositionToClientWindow()
  }

  protected override getStatePropKeys() {
    return ['collapsed'] as const
  }

  protected override getSettingPropKeys() {
    return ['enabled'] as const
  }
}
