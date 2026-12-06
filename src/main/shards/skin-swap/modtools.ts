// 移植自 skin-swap-main.js: // src/skin-swap/mod-tools.ts
// 以及 skin-applier.ts 段的 checkGameRunning / before-quit 的 kill_hook。
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export const MOD_TOOLS_TIMEOUT = 120_000
export const OVERLAY_SETTLE_DELAY = 500

const GAME_IMAGE_NAME = 'League of Legends.exe'

export class ModToolsError extends Error {}

export interface ModToolsResult {
  stdout: string
  stderr: string
}

export async function runModTools(
  toolsDir: string,
  args: string[],
  timeout = MOD_TOOLS_TIMEOUT
): Promise<ModToolsResult> {
  const executable = path.join(toolsDir, 'mod-tools.exe')
  if (!fs.existsSync(executable)) {
    throw new ModToolsError(`mod-tools is missing: ${executable}`)
  }
  const env = { ...process.env }
  env.PATH = [toolsDir, env.PATH].filter(Boolean).join(path.delimiter)
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: toolsDir,
      env,
      windowsHide: true
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => {
      if (settled) {
        return
      }
      settled = true
      child.kill('SIGKILL')
      reject(new ModToolsError(`mod-tools timed out after ${timeout} ms`))
    }, timeout)
    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString()
    })
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString()
    })
    child.on('error', (error) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      reject(new ModToolsError(String(error)))
    })
    child.on('close', (code) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      if (code) {
        const detail = [stdout.trim(), stderr.trim()].filter(Boolean).join('\n')
        reject(new ModToolsError(detail || `mod-tools failed (exit ${code})`))
        return
      }
      resolve({ stdout: stdout.trim(), stderr: stderr.trim() })
    })
  })
}

export class OverlayProcess {
  private _child: ReturnType<typeof spawn> | null = null
  private _logPath: string | null = null

  get pid(): number | null {
    return this._child?.pid ?? null
  }

  get running(): boolean {
    return this._child !== null && this._child.exitCode === null
  }

  get logPath(): string | null {
    return this._logPath
  }

  /**
   * 后台启动 `runoverlay`。日志落到文件，方便出错时回看。
   */
  start(toolsDir: string, overlayDir: string, configPath: string, gameDir: string): void {
    const executable = path.join(toolsDir, 'mod-tools.exe')
    if (!fs.existsSync(executable)) {
      throw new ModToolsError(`mod-tools is missing: ${executable}`)
    }
    const logPath = path.join(path.dirname(overlayDir), 'overlay.log')
    fs.mkdirSync(path.dirname(logPath), { recursive: true })
    const env = { ...process.env }
    env.PATH = [toolsDir, env.PATH].filter(Boolean).join(path.delimiter)
    const child = spawn(
      executable,
      ['runoverlay', overlayDir, configPath, `--game:${gameDir}`, '--opts:configless'],
      { cwd: toolsDir, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
    )
    const logStream = fs.createWriteStream(logPath, { flags: 'w' })
    child.stdout.pipe(logStream)
    child.stderr.pipe(logStream)
    child.on('error', () => {})
    this._child = child
    this._logPath = logPath
  }

  /** 读取 overlay 日志的尾部，用于报错时给出上下文 */
  tail(limit = 1600): string {
    if (!this._logPath || !fs.existsSync(this._logPath)) {
      return ''
    }
    try {
      const text = fs.readFileSync(this._logPath, 'utf8')
      return text.slice(-limit)
    } catch {
      return ''
    }
  }

  /** 等一小会儿看进程有没有立刻退出（立刻退出说明运行失败） */
  async settled(): Promise<number | null> {
    await new Promise((resolve) => setTimeout(resolve, OVERLAY_SETTLE_DELAY))
    return this._child?.exitCode ?? null
  }

  stop(): void {
    const child = this._child
    this._child = null
    this._logPath = null
    if (!child) {
      return
    }
    if (child.exitCode === null) {
      try {
        child.kill()
      } catch {
        // 进程已经退出
      }
    }
  }
}

export interface GameProcessCheck {
  running: boolean
  detail: string
}

export function checkGameRunning(): GameProcessCheck {
  if (process.platform !== 'win32') {
    return { running: false, detail: '非 Windows 平台，跳过检测' }
  }
  const systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
  const tasklistAbs = `${systemRoot}\\System32\\tasklist.exe`
  const attempts: Array<[string, string[]]> = [
    [tasklistAbs, ['/FI', `IMAGENAME eq ${GAME_IMAGE_NAME}`, '/NH', '/FO', 'CSV']],
    ['tasklist', ['/FI', `IMAGENAME eq ${GAME_IMAGE_NAME}`, '/NH', '/FO', 'CSV']],
    [tasklistAbs, ['/FI', `IMAGENAME eq ${GAME_IMAGE_NAME}`]],
    ['tasklist', ['/FI', `IMAGENAME eq ${GAME_IMAGE_NAME}`]]
  ]
  const failures: string[] = []
  for (const [cmd, args] of attempts) {
    try {
      const output = execFileSync(cmd, args, {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 8_000
      })
      const hit = output.toLowerCase().includes(GAME_IMAGE_NAME.toLowerCase())
      if (hit) {
        return { running: true, detail: `${cmd} 命中进程` }
      }
      return { running: false, detail: `${cmd} 未发现进程（命令正常执行）` }
    } catch (error) {
      const status = (error as NodeJS.ErrnoException & { status?: number })?.status
      if (typeof status === 'number') {
        return { running: false, detail: `${cmd} 退出码 ${status}（无匹配进程）` }
      }
      const message = error instanceof Error ? error.message : String(error)
      failures.push(`${cmd}: ${message.slice(0, 80)}`)
    }
  }
  return { running: false, detail: '全部探测失败 → ' + failures.join(' | ') }
}

/** 退出时的兜底清理：强杀残留的 mod-tools 进程树。 */
export function killHook(): void {
  if (process.platform !== 'win32') {
    return
  }
  try {
    execFileSync('taskkill', ['/F', '/IM', 'mod-tools.exe', '/T'], {
      stdio: 'ignore',
      timeout: 5_000
    })
  } catch {
    // 没有残留进程
  }
}
