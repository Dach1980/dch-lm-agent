import {reviewFormat} from '../shared/review'
import {responseFormat} from '../shared/structured'
function engineError(message:string){
 if(/Conflicting thinking settings/i.test(message))
   return Error('LM Studio — конфликт Thinking. Если Enable Thinking выключен, выберите Reasoning Effort → Off.')
 return Error('LM Studio — '+message.slice(0,400))
}
import {budget,loadedWindow} from './contextBudget'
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

export async function probeWindow(s:Settings,model:string){
  const base=apiBase(s)
  if(!/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/v1$/i.test(base))return
  try{
    const r=await fetch(base.slice(0,-3)+'/api/v1/models',{headers:headers(s),redirect:'error',signal:AbortSignal.timeout(2000)})
    if(r.ok)return loadedWindow(await r.json(),model)
  }catch{ /* Older runtimes and offline servers use the manual setting. */ }
}

export async function detect(): Promise<string | null> {
  const ports=new Set<number>()
  try {
    const {port}=JSON.parse(fs.readFileSync(path.join(os.homedir(),'.lmstudio','.internal','http-server-config.json'),'utf8'))
    if(Number.isInteger(Number(port))&&Number(port)>0&&Number(port)<=65535)ports.add(Number(port))
  } catch { /* use standard port */ }
  ports.add(1234)
  const urls=[...ports].flatMap(port=>['127.0.0.1','localhost'].map(host=>'http://'+host+':'+port+'/v1'))
  const results:number[]=await Promise.all(urls.map(async url=>{
    try{
      const r=await fetch(url+'/models',{redirect:'error',signal:AbortSignal.timeout(3000)})
      if(r.status===401||r.status===403)return 1
      if(r.ok&&Array.isArray((await r.json()).data))return 2
    }catch{ /* no compatible response */ }
    return 0
  }))
  const best=Math.max(...results)
  return best?urls[results.indexOf(best)]! : null
}

export async function listModels(s: Settings): Promise<string[]> {
  const url=apiBase(s)+'/models'
  const response=await fetch(url,{headers:headers(s),redirect:'error',signal:AbortSignal.timeout(7000)})
  if(response.status===401||response.status===403)throw Error('HTTP '+response.status+'. Сервер ответил. Проверьте API-ключ LM Studio в этом профиле.')
  if(!response.ok)throw Error('HTTP '+response.status+'. Проверьте порт и путь /v1.')
  const j=await response.json()
  if(!Array.isArray(j?.data))throw Error('Сервер не вернул список моделей /v1/models.')
  return j.data.map((m:{id?:unknown})=>m?.id).filter((id:unknown)=>typeof id==='string'&&id&&!/embed/i.test(id))
}

function decodeArguments(value: string): unknown {
  try { return JSON.parse(value) } catch { return value }
}

export async function streamChat(
  s: Settings, messages: Message[], tools: unknown[] | null, envNote: string, signal: AbortSignal,
  onDelta: (type: 'content' | 'think', text: string) => void, stageLimit?:number, windowSize?:number, fields?:string[]|'review'
): Promise<{ truncated?:boolean; metric:string; content: string; tool_calls: ToolCall[] }> {
  const start=Date.now()
  let first=0, generated=0
  let reported='',tokens:number|undefined
  let promptTokens:number|undefined,limit=0
  const metric=()=> 'Запрос '+s.model+' · ответ '+(reported||'ID не указан сервером')+' · '+((Date.now()-start)/1000).toFixed(1)+' с'+(first?' · первый токен '+((first-start)/1000).toFixed(2)+' с':'')+
    (generated>1 && first && Date.now()>first?' · '+((generated-1)*1000/(Date.now()-first)).toFixed(2)+' ток/с':stageLimit?' · скорость недоступна':'')+(tokens===undefined?'':' · '+tokens+' токенов')+(limit&&windowSize?' · вход '+(promptTokens??'н/д')+' · выход '+(generated||'н/д')+' · лимит '+limit+' · окно '+windowSize+(truncated?' · обрыв':''):'')
  if(s.role&&Object.hasOwn(roles,s.role))envNote+='\n'+roles[s.role as keyof typeof roles]
  messages=messages.map(({metric,reportRef,...m})=>metric?.startsWith('LangGraph')&&m.content.length>900?{...m,content:m.content.slice(0,320)+'… [полный отчёт в плане]'}:m)
  const bounded=boundedHistory(messages)
  messages=bounded.messages
  if(bounded.omitted) envNote+='\nСтарые сообщения исключены из текущего контекста (сохранены в истории): '+bounded.omitted+'. Не предполагай их содержание; запроси checkpoint при необходимости.'
  const body: Record<string, unknown> = {
    model: s.model, temperature: s.temperature, stream: true,
    messages: [{ role: 'system', content: s.systemPrompt + envNote + (s.researchMode ? RESEARCH_PROMPT : '') + (s.textToolFallback && tools ? '\nЕсли нативный вызов недоступен, верни только <tool_call>{"name":"tool_name","arguments":{}}</tool_call>.' : '') }, ...messages]
  }
  if(fields)body.response_format=fields==='review'?reviewFormat():responseFormat(fields)
  if(stageLimit){body.max_tokens=limit=windowSize?budget(JSON.stringify(body.messages),windowSize,stageLimit):stageLimit; body.stream_options={include_usage:true}}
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
  if (!res.ok) throw engineError(`HTTP ${res.status}: ${await res.text()}`)

  const dec = new TextDecoder()
  const calls: ToolCall[] = []
  let truncated=false,finished=false,thinking=false,broken=false
  let buf = '', content = ''
  async function* frames(){
    for await(const chunk of res.body as unknown as AsyncIterable<Uint8Array>)yield dec.decode(chunk,{stream:true})
    yield dec.decode()+'\n'
  }
  for await (const chunk of frames()) {
    buf += chunk
    let i: number
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') {finished=true;continue}
      let d,part
      try {part=JSON.parse(data)}catch{broken=true;continue}
      if(part?.error)throw engineError(String(part.error.message??part.error))
      try {
        if(part.choices?.[0]?.finish_reason==='stop')finished=true
        if(part.choices?.[0]?.finish_reason==='tool_calls')finished=true
        if((tools||stageLimit||fields) && part.choices?.[0]?.finish_reason==='length') truncated=true
        if(Number.isSafeInteger(part.usage?.prompt_tokens))promptTokens=part.usage.prompt_tokens
        if(Number.isSafeInteger(part.usage?.completion_tokens))generated=part.usage.completion_tokens
        if(typeof part.model==='string')reported=part.model.slice(0,160)
        if(Number.isSafeInteger(part.usage?.total_tokens))tokens=part.usage.total_tokens
        d=part.choices?.[0]?.delta
      } catch { broken=true;continue }
      if (!d) continue
      if (!first && (d.reasoning_content||d.content))first=Date.now()
      if(d.reasoning_content)thinking=true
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
  if(broken&&(tools||stageLimit||fields))throw Error('Повреждён поток LM Studio. Проверьте журнал сервера. Инструменты не вызваны.')
  if(tools){
    const publish=calls.filter(c=>c.function.name==='github_publish_report')
    if(publish.length){
      const fail='Публикация остановлена до отправки. Для Bionic введите /bionic-report BIONIC-11A или BIONIC-11B и полный отчёт с новой строки.'
      if(truncated||!finished||calls.length!==1)throw Error(fail)
      try{
        const a=JSON.parse(publish[0].function.arguments)
        if(typeof a.task_id!=='string'||typeof a.content!=='string'||!a.content.trim())throw Error()
      }catch{throw Error(fail)}
    }
    if(truncated||(!finished&&calls.length))throw Error('Вызов инструмента оборван. Запуск отменён.')
  }
  if(stageLimit&&!content.trim()&&thinking)throw Error('Получены только рассуждения без ответа. Отключите Thinking для модели и повторите этап.'+ (truncated?' Достигнут лимит ответа.':''))
  if(fields&&(truncated||!finished))throw Error('Структурированный ответ оборван. Проверьте лимит и повторите этап. Черновик не заменён.')
  if(windowSize&&stageLimit&&!finished)truncated=true
  if(truncated&&windowSize&&!tools)return {truncated:true,metric:metric(),content,tool_calls:[]}
  if(truncated) throw Error('Ответ оборван по лимиту. Проверьте контекст и повторите этап.')
  if (!calls.length && s.textToolFallback && tools) {
    const parsed = parseTextCall(content, tools.map(t => (t as {function: {name: string}}).function.name))
    if (parsed.length) return { metric:metric(), content: '', tool_calls: parsed }
  }
  return { metric:metric(), content, tool_calls: calls.filter(Boolean).map((c, n) => ({ ...c, id: c.id || `call_${Date.now()}_${n}` })) }
}
