import 'reflect-metadata'

import { app } from 'electron'

import { bootstrap } from './bootstrap'

if (process.platform === 'win32') {
  // 必须与 electron-builder.yml 的 appId 一致。沿用上游的 sugar.cocoa.league-akari
  // 会让 Windows 任务栏按该 ID 取到原版 League Akari 的图标与通知分组。
  app.setAppUserModelId('com.lvwan.desktop')
}

const gotTheLock = app.requestSingleInstanceLock()

if (gotTheLock) {
  bootstrap()
} else {
  app.quit()
}
