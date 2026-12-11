import { StringDecoder } from 'node:string_decoder'
import { execFile, spawn } from 'node:child_process'
import type { ShellInfo } from '../shared/types'
import { toWslPath } from './wslpaths'

const probe = (cmd: string, args: string[]) =>
  new Promise<Buffer | null>(res =>
    execFile(cmd, args, { encoding: 'buffer', timeout: 5000, windowsHide: true }, (e, out) => res(e ? null : (out as Buffer))))

export async function detectShells(): Promise<ShellInfo> {
  const info: ShellInfo = { platform: process.platform, powershell: null, distros: [] }
  if (process.platform !== 'win32') return info
  if (await probe('pwsh', ['-NoLogo', '-Command', 'exit 0'])) info.powershell = 'pwsh'
  else if (await probe('powershell.exe', ['-NoLogo', '-Command', 'exit 0'])) info.powershell = 'powershell.exe'
  const out = await probe('wsl.exe', ['-l', '-q'])
  if (out) {
    const text = out.includes(0) ? out.toString('utf16le') : out.toString('utf8') // wsl.exe обычно отдаёт UTF-16LE
    info.distros = text.replace(/\0/g, '').split(/\r?\n/).map(s => s.trim()).filter(s => s && !/^docker-desktop/i.test(s))
  }
  return info
}

export interface RunOpts {
  shell: 'powershell' | 'bash'; command: string; cwd: string; distro: string; info: ShellInfo
  signal: AbortSignal; onChunk: (t: string) => void; timeoutMs?: number
}

export function build(o: RunOpts): [string, string[]] {
  if (o.shell === 'powershell')
    return [o.info.powershell ?? 'powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ${o.command}`]]
  if (o.info.platform === 'win32')
    return ['wsl.exe', [...(o.distro ? ['-d', o.distro] : []), '--cd', toWslPath(o.cwd), '--exec', 'bash', '--noprofile', '--norc', '-s']]
  return ['/bin/bash', ['--noprofile', '--norc', '-s']]
}

const clip = (s: string) => (s.length > 8000 ? s.slice(0, 3000) + '\n…[вывод обрезан]…\n' + s.slice(-4500) : s)

export function runShell(o: RunOpts): Promise<string> {
  if (o.signal.aborted) return Promise.resolve('Остановлено')
  const [file, args] = build(o)
  return new Promise(resolve => {
    let out = '', head = '', tail = '', reason = '', sent = 0, total = 0
    const stdout = new StringDecoder('utf8'), stderr = new StringDecoder('utf8')
    const child = spawn(file, args, { cwd: o.cwd, windowsHide: true })
    const kill = () => {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
      else child.kill('SIGKILL')
    }
    const timer = setTimeout(() => { reason = 'Превышено время ожидания'; kill() }, o.timeoutMs ?? 60000)
    o.signal.addEventListener('abort', () => { reason = 'Остановлено пользователем'; kill() }, { once: true })
    const data = (t: string) => { total += t.length; if(total<=8000)out+=t; head=(head+t).slice(0,3000); tail=(tail+t).slice(-4500); if (sent < 32000) { const piece = t.slice(0, 32000 - sent); sent += piece.length; o.onChunk(piece) } }
    child.stdout.on('data', d => data(stdout.write(d)))
    child.stderr.on('data', d => data(stderr.write(d)))
    child.stdin.on('error', () => {})
    child.stdin.end(o.shell === 'bash' ? o.command + '\n' : undefined)
    child.on('error', e => { clearTimeout(timer); resolve('Ошибка запуска: ' + e.message) })
    child.on('close', code => {
      clearTimeout(timer)
      data(stdout.end()); data(stderr.end())
      resolve((total>8000?head+'\n…[вывод обрезан]…\n'+tail:out) + (total > 8000 ? '\n[Вывод сокращён; исходная длина: ' + total + ' символов]' : '') + (reason ? `\n[${reason}]` : `\n[код выхода: ${code}]`))
    })
  })
}
