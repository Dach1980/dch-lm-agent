import { app } from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { Attachment } from '../shared/types'

// файлы, папки и фон открытой папки; %1 — выбранный объект, %V — текущая папка
const KEYS: [string, string][] = [['*', '%1'], ['Directory', '%1'], ['Directory\\Background', '%V']]
const base = (k: string) => `HKCU\\Software\\Classes\\${k}\\shell\\LMAgent`
const reg = (args: string[]) => new Promise<boolean>(res => execFile('reg', args, { windowsHide: true }, e => res(!e)))
const command = (arg: string) =>
  app.isPackaged ? `"${process.execPath}" "${arg}"` : `"${process.execPath}" "${app.getAppPath()}" "${arg}"`

export const isMenuInstalled = async (): Promise<boolean> => process.platform === 'win32' && (await reg(['query', base('Directory')]))

export async function installMenu(): Promise<boolean> {
  if (process.platform !== 'win32') return false
  for (const [k, arg] of KEYS) {
    const b = base(k)
    const ok = (await reg(['add', b, '/ve', '/d', 'Спросить LM Agent', '/f'])) &&
      (await reg(['add', b, '/v', 'Icon', '/d', process.execPath, '/f'])) &&
      (await reg(['add', b + '\\command', '/ve', '/d', command(arg), '/f']))
    if (!ok) return false
  }
  return true
}
export async function removeMenu(): Promise<void> {
  if (process.platform === 'win32') for (const [k] of KEYS) await reg(['delete', base(k), '/f'])
}

/** Читает вложение для контекста: текст файла (до 100 КБ) или список папки. */
export function readAttachment(p: string): Attachment {
  const name = path.basename(p) || p
  try {
    const st = fs.statSync(p)
    if (st.isDirectory()) {
      const items = fs.readdirSync(p, { withFileTypes: true }).slice(0, 200).map(d => (d.isDirectory() ? d.name + '/' : d.name))
      return { path: p, name, kind: 'dir', text: items.join('\n') || '(пусто)' }
    }
    const buf = Buffer.alloc(Math.min(st.size, 100_000))
    const fd = fs.openSync(p, 'r')
    try { fs.readSync(fd, buf, 0, buf.length, 0) } finally { fs.closeSync(fd) }
    if (buf.includes(0)) return { path: p, name, kind: 'binary', text: '' }
    return { path: p, name, kind: 'file', text: buf.toString('utf8') + (st.size > buf.length ? '\n…[файл обрезан]' : '') }
  } catch { return { path: p, name, kind: 'missing', text: '' } }
}
