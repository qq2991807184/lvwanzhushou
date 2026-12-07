// 选人换肤浮窗：选人阶段以「长条」形态覆盖客户端官方皮肤轮播条的位置。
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

  /** 收起态胶囊尺寸（仿官方皮肤面板的 − 交互：− 收起成小条，点开还原） */
  static readonly COLLAPSED_WIDTH = 200
  static readonly COLLAPSED_HEIGHT = 44

  /**
   * 展开态 = 长条，尺寸跟随客户端窗口，刚好覆盖官方皮肤轮播条：
   * 轮播条横向约占客户端宽度 31%~68%（用户框选），纵向贴底。
   * 宽度 = 0.37 * 客户端宽，钳制在 [420, 800]；高度固定。
   */
  static readonly STRIP_MIN_WIDTH = 420
  static readonly STRIP_MAX_WIDTH = 800
  static readonly STRIP_HEIGHT = 150

  /** 官方轮播条左缘在客户端宽度中的比例（用户框选实测：31.5%~68.2%） */
  static readonly CAROUSEL_LEFT_RATIO = 0.315
  /** 官方轮播条宽度占客户端宽度的比例 */
  static readonly CAROUSEL_WIDTH_RATIO = 0.37
  /**
   * 浮窗底缘在客户端高度中的比例。
   * 官方轮播条下边缘实测 ~0.81；用户要求整体再抬高一点（骑在轮播条上方），
   * 取 0.78——1080p 客户端约比轮播条下边缘高 30px，不再压住「浏览技能」行。
   */
  static readonly CAROUSEL_BOTTOM_RATIO = 0.78
  /** 贴客户端边缘的安全边距（越界钳制用） */
  static readonly EDGE_MARGIN = 8
  static readonly POSITION_POLL_INTERVAL = 1500

  private _positionTimer: NodeJS.Timeout | null = null

  constructor(_context: WindowManagerMainContext) {
    const state = new SkinSwapWindowState()
    const settings = new SkinSwapWindowSettings()

    super(_context, AkariSkinSwapWindow.NAMESPACE_SUFFIX, state, settings, {
      baseWidth: AkariSkinSwapWindow.STRIP_MIN_WIDTH,
      baseHeight: AkariSkinSwapWindow.STRIP_HEIGHT,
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
   * 长条浮窗覆盖官方皮肤轮播条的位置（展开与收起同一锚点）：
   * 左缘对齐轮播条左缘（0.315），宽度 = 轮播条宽（0.37，跟随客户端），
   * 底缘对齐 0.78 高度处（略高于官方轮播条下边缘），长条比轮播条高、向上延伸盖住原画留白区。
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

      // 尺寸跟随客户端：宽度贴轮播条宽度，收起态保持胶囊尺寸
      const [w, h] = this.state.collapsed
        ? [AkariSkinSwapWindow.COLLAPSED_WIDTH, AkariSkinSwapWindow.COLLAPSED_HEIGHT]
        : [
            Math.min(
              AkariSkinSwapWindow.STRIP_MAX_WIDTH,
              Math.max(
                AkariSkinSwapWindow.STRIP_MIN_WIDTH,
                Math.round(info.width * AkariSkinSwapWindow.CAROUSEL_WIDTH_RATIO)
              )
            ),
            AkariSkinSwapWindow.STRIP_HEIGHT
          ]
      const [curW, curH] = this._window.getSize() ?? [w, h]
      if (curW !== w || curH !== h) {
        this._window.setSize(w, h)
      }

      const x = info.left + Math.round(info.width * AkariSkinSwapWindow.CAROUSEL_LEFT_RATIO)
      // 底缘对齐轮播条下边缘；窗口比轮播条高，向上延伸
      const y = Math.max(
        info.top + AkariSkinSwapWindow.EDGE_MARGIN,
        info.top + Math.round(info.height * AkariSkinSwapWindow.CAROUSEL_BOTTOM_RATIO) - h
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
    // 尺寸与位置都由 _repositionToClientWindow 统一处理（长条尺寸跟随客户端）
    this._repositionToClientWindow()
  }

  protected override getStatePropKeys() {
    return ['collapsed'] as const
  }

  protected override getSettingPropKeys() {
    return ['enabled'] as const
  }
}
