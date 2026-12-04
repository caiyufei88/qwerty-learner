import { spawn, spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { loadEnv } from 'vite'

const viteArgs = process.argv.slice(2)
const { values } = parseArgs({ args: viteArgs, options: { mode: { type: 'string' } }, strict: false, allowPositionals: true })
const { VITE_WORKBUDDY_RELAY_URL } = loadEnv(values.mode ?? 'development', process.cwd(), 'VITE_')
const windows = process.platform === 'win32'
const localOrigin = 'http://127.0.0.1:5173'
let relay
let stopping = false

function stopRelay() {
  const pid = relay?.pid
  if (!pid || relay.exitCode !== null || relay.signalCode !== null) return
  if (windows) {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  try {
    process.kill(-pid, 'SIGTERM')
  } catch (error) {
    if (error.code !== 'ESRCH') console.error(error)
  }
}

async function relayIsRunning() {
  try {
    const response = await fetch('http://127.0.0.1:8787/api/workbuddy/', {
      method: 'OPTIONS',
      headers: { Origin: localOrigin },
      signal: AbortSignal.timeout(1000),
    })
    return response.status === 204 && response.headers.get('Access-Control-Allow-Origin') === localOrigin
  } catch {
    return false
  }
}

async function startRelay() {
  if (VITE_WORKBUDDY_RELAY_URL?.trim() || (await relayIsRunning()) || stopping) return

  relay = spawn(
    windows ? 'npm.cmd' : 'npm',
    [
      'exec',
      '--prefer-offline',
      '--yes',
      '--package=wrangler@4.170.0',
      '--',
      'wrangler',
      'dev',
      '--config',
      'server/workbuddy/wrangler.toml',
      '--ip',
      '127.0.0.1',
      '--port',
      '8787',
      '--show-interactive-dev-session=false',
    ],
    { detached: !windows, shell: windows, stdio: ['ignore', 'inherit', 'inherit'] },
  )
  relay.once('error', (error) => console.error('WorkBuddy 接收服务启动失败。', error.message))
  relay.once('exit', async () => {
    if (!stopping && !(await relayIsRunning())) {
      console.error('WorkBuddy 接收服务已停止。请检查上方输出，再重新运行启动命令。')
    }
  })
}

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...viteArgs], { stdio: 'inherit' })
vite.once('error', (error) => {
  console.error(error.message)
  process.exitCode = 1
  stopping = true
  stopRelay()
})
vite.once('exit', (code) => {
  process.exitCode ??= code ?? 0
  stopping = true
  stopRelay()
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    process.exitCode = signal === 'SIGINT' ? 130 : 143
    stopping = true
    stopRelay()
    vite.kill(signal)
  })
}

await startRelay()
