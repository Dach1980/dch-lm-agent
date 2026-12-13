import {profileDir} from './profile'
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { Chat, ChatMeta } from '../shared/types'

const dir = () => path.join(profileDir(), 'chats')
const file = (id: string) => {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error('Некорректный id чата')
  return path.join(dir(), id + '.json')
}
export function listChats(): ChatMeta[] {
  if (!fs.existsSync(dir())) return []
  const out: ChatMeta[] = []
  for (const f of fs.readdirSync(dir()).filter(f => f.endsWith('.json'))) {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(dir(), f), 'utf8')) as Chat
      out.push({ id: c.id, title: c.title, updated: c.updated })
    } catch { /* битый файл пропускаем */ }
  }
  return out.sort((a, b) => b.updated - a.updated)
}
export const getChat = (id: string): Chat => JSON.parse(fs.readFileSync(file(id), 'utf8'))
export function saveChat(c: Chat): void {
  fs.mkdirSync(dir(), { recursive: true })
  fs.writeFileSync(file(c.id), JSON.stringify(c))
}
export const deleteChat = (id: string): void => fs.rmSync(file(id), { force: true })
