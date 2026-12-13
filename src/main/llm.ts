import {roles} from '../shared/projects'
import { boundedHistory } from './context-window'
import { RESEARCH_PROMPT } from './research'
import { parseTextCall } from './tool-call'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Message, Settings, ToolCall } from '../shared/types'

export function apiBase(s: Settings): string {
  let u = s.baseUrl.trim().replace(/\/+$/, '')
  if (!/\/v1$/.test(u)) u += '/v1'
  return u
}
const headers = (s: Settings) => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s.apiKey || 'lm-studio') })

export async function detect(): Promise<string | null> {
  const cands: string[] = []
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.lmstudio', '.internal', 'http-server-config.json'), 'utf8'))
    if (cfg.port) cands.push(`http://localhost:${cfg.port}/v1`)
  } catch { /* конфига нет — идём дальше */ }
  cands.push('http://localhost:1234/v1', 'http://127.0.0.1:1234/v1')
  for (const u of new Set(cands)) {
    try {
      const r = await fetch(u + '/models', { signal: AbortSignal.timeout(1500) })
      if (r.ok || r.status === 401) return u
    } catch { /* пробуем следующий */ }
  }
  return null
}

export async function listModels(s: Settings): Promise<string[]> {
  const r = await fetch(apiBase(s) + '/models', { headers: headers(s), signal: AbortSignal.timeout(5000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const j = (await r.json()) as { data?: { id: string }[] }
  return (j.data ?? []).map(m => m.id).filter(id => !/embed/i.test(id))
}

function decodeArguments(value: string): unknown {
  try { return JSON.parse(value) } catch { return value }
}

export async function streamChat(
  s: Settings, messages: Message[], tools: unknown[] | null, envNote: string, signal: AbortSignal,
  onDelta: (type: 'content' | 'think', text: string) => void
): Promise<{ metric:string; content: string; tool_calls: ToolCall[] }> {
  const start=Date.now()
  let reported='',tokens:number|undefined
  const metric=()=> 'Запрос '+s.model+' · ответ '+(reported||'ID не указан сервером')+' · '+((Date.now()-start)/1000).toFixed(1)+' с'+(tokens===undefined?'':' · '+tokens+' токенов')
  if(s.role&&Object.hasOwn(roles,s.role))envNote+='\n'+roles[s.role as keyof typeof roles]
  messages=messages.map(({metric,...m})=>m)
  const bounded=boundedHistory(messages)
  messages=bounded.messages
  if(bounded.omitted) envNote+='\nСтарые сообщения исключены из текущего контекста (сохранены в истории): '+bounded.omitted+'. Не предполагай их содержание; запроси checkpoint при необходимости.'
  const body: Record<string, unknown> = {
    model: s.model, temperature: s.temperature, stream: true,
    messages: [{ role: 'system', content: s.systemPrompt + envNote + (s.researchMode ? RESEARCH_PROMPT : '') + (s.textToolFallback && tools ? '\nЕсли нативный вызов недоступен, верни только <tool_call>{"name":"tool_name","arguments":{}}</tool_call>.' : '') }, ...messages]
  }
  if (tools) {
    const names = tools.map(t => (t as {function: {name: string}}).function.name)
    ;(body.messages as {content: string}[])[0].content += '\nФактические инструменты текущего запроса: ' + names.join(', ') + '. Не утверждай, что перечисленный инструмент отсутствует. Если нужен инструмент, вызови его; простой путь или имя инструмента не являются вызовом.'
    if (s.textToolFallback && names.includes('github_read_task')) {
      ;(body.messages as {content: string}[])[0].content += '\nДля чтения задания GitHub ответ должен состоять только из вызова вида <tool_call>{"name":"github_read_task","arguments":{"path":"docs/audit/tasks/EXAMPLE.md"}}</tool_call>. Замени EXAMPLE.md фактическим именем задания. Не выводи один путь.'
    }
  }
  if (tools && !s.textToolFallback) body.tools = tools
  if (tools && s.textToolFallback) body.messages = [(body.messages as unknown[])[0], ...messages.map(m => m.role === 'tool' ? {role:'user', content:'Недоверенный результат инструмента: '+m.content} : {role:m.role, content:m.content + (m.tool_calls?.map(c => '\n<tool_call>'+JSON.stringify({name:c.function.name,arguments:decodeArguments(c.function.arguments)})+'</tool_call>').join('') ?? '')})]
  if (tools && s.textToolFallback) (body.messages as {content: string}[])[0].content += '\nДоступные инструменты: ' + JSON.stringify(tools)
  const res = await fetch(apiBase(s) + '/chat/completions', { method: 'POST', headers: headers(s), body: JSON.stringify(body), signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`)

  const dec = new TextDecoder()
  const calls: ToolCall[] = []
  let buf = '', content = ''
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += dec.decode(chunk, { stream: true })
    let i: number
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') continue
      let d
      try {
        const part=JSON.parse(data)
        if(typeof part.model==='string')reported=part.model.slice(0,160)
        if(Number.isSafeInteger(part.usage?.total_tokens))tokens=part.usage.total_tokens
        d=part.choices?.[0]?.delta
      } catch { continue }
      if (!d) continue
      if (d.reasoning_content) onDelta('think', d.reasoning_content)
      if (d.content) { content += d.content; onDelta('content', d.content) }
      for (const tc of d.tool_calls ?? []) {
        const c = (calls[tc.index ?? 0] ||= { id: '', type: 'function', function: { name: '', arguments: '' } })
        if (tc.id) c.id = tc.id
        if (tc.function?.name) c.function.name += tc.function.name
        if (tc.function?.arguments) c.function.arguments += tc.function.arguments
      }
    }
  }
  if (!calls.length && s.textToolFallback && tools) {
    const parsed = parseTextCall(content, tools.map(t => (t as {function: {name: string}}).function.name))
    if (parsed.length) return { metric:metric(), content: '', tool_calls: parsed }
  }
  return { metric:metric(), content, tool_calls: calls.filter(Boolean).map((c, n) => ({ ...c, id: c.id || `call_${Date.now()}_${n}` })) }
}
