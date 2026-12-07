import { makeAutoObservable, observableRef } from 'mobx'

export class SkinSwapWindowSettings {
  pinned: boolean = true

  opacity: number = 1

  enabled: boolean = true

  setEnabled(enabled: boolean) {
    this.enabled = enabled
  }

  constructor() {
    makeAutoObservable(this)
  }
}

export class SkinSwapWindowState {
  status: 'normal' | 'maximized' | 'minimized' = 'normal'

  focus: 'focused' | 'blurred' = 'focused'

  ready: boolean = false

  show: boolean = false

  /** 收起状态：收起成小胶囊条（仿官方皮肤面板的 − 交互），false = 完整面板 */
  collapsed: boolean = false

  setCollapsed(collapsed: boolean) {
    this.collapsed = collapsed
  }

  trackedBounds: import('electron').Rectangle | null = null

  setTrackedBounds(bounds: import('electron').Rectangle | null) {
    this.trackedBounds = bounds
  }

  setStatus(status: 'normal' | 'maximized' | 'minimized') {
    this.status = status
  }

  setReady(ready: boolean) {
    this.ready = ready
  }

  setShow(show: boolean) {
    this.show = show
  }

  constructor() {
    makeAutoObservable(this, {
      trackedBounds: observableRef
    })
  }
}
