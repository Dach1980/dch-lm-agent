import {active} from './profile'
import {projects} from '../shared/projects'
import {profileDir} from './profile'
import { app } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Settings } from '../shared/types'

export const DEFAULTS: Settings = {
  role:'Универсальный', baseUrl: 'http://localhost:1234/v1', apiKey: '', model: '', temperature: 0.7,
  mcpUrl: '', mcpAllowedTools: '', researchMode: true, textToolFallback: false, theme: 'system', wslDistro: '', toolsEnabled: true, readOnly: true, githubEnabled: false, githubPublish: false, githubRepo: "Dach1980/dch-lm-agent", githubBranch: "agent-reports", autoApproveWrites: false, workDir: path.join(os.homedir(), 'LMAgent'),
  systemPrompt: 'Ты — локальный ИИ-агент. Отвечай на языке пользователя. Для работы с файлами и командами используй инструменты; все файлы лежат в рабочей папке.'
}
const file = () => path.join(profileDir(), 'settings.json')

function defaults(): Settings {
 const id=active()
 if(id==='default')return {...DEFAULTS}
 const [,githubRepo,githubBranch]=projects[id]
 return {...DEFAULTS,githubRepo,githubBranch,workDir:path.join(DEFAULTS.workDir,id),researchMode:!['pro','tour','school'].includes(id),role:id==='pro'?'Методист':'Универсальный',temperature:0.3}
}
export function loadSettings(): Settings {
  try { return { ...defaults(), ...JSON.parse(fs.readFileSync(file(), 'utf8')) } } catch { return defaults() }
}
/** Сохраняет только известные ключи с корректным типом. */
export function saveSettings(input: Partial<Settings>): void {
  const clean = { ...DEFAULTS } as Record<string, unknown>
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[])
    if (typeof input[k] === typeof DEFAULTS[k]) clean[k] = input[k]
  fs.mkdirSync(path.dirname(file()), { recursive: true })
  fs.writeFileSync(file(), JSON.stringify(clean, null, 2))
}
