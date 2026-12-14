import { afterEach, describe, expect, it, vi } from 'vitest'
import { streamChat } from './llm'
import type { Settings } from '../shared/types'
const tools = [{type:'function',function:{name:'github_read_task',parameters:{type:'object'}}}]
const settings = {baseUrl:'http://localhost:1234/v1',model:'test',systemPrompt:'test',textToolFallback:true} as Settings
afterEach(() => vi.unstubAllGlobals())
describe('GitHub tool transport', () => {
  it('includes exact tool inventory and example, parses complete textual calls', async () => {
    const content = '{"name":"github_read_task","arguments":{"path":"docs/audit/tasks/11_BASH_REGRESSION.md"}}'
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response('data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n'))
    vi.stubGlobal('fetch',fetch)
    const result = await streamChat(settings,[],tools,'',new AbortController().signal,()=>{})
    const body = JSON.parse(String(fetch.mock.calls[0][1].body))
    expect(body.messages[0].content).toContain('Фактические инструменты текущего запроса: github_read_task')
    expect(body.messages[0].content).toContain('<tool_call>{"name":"github_read_task"')
    expect(result.tool_calls[0].function.name).toBe('github_read_task')
    expect(JSON.parse(result.tool_calls[0].function.arguments).path).toBe('docs/audit/tasks/11_BASH_REGRESSION.md')
  })
  it('does not execute a bare path', async () => {
    vi.stubGlobal('fetch',vi.fn(async () => new Response('data: '+JSON.stringify({choices:[{delta:{content:'docs/audit/tasks/11_BASH_REGRESSION.md'}}]})+'\n\n')))
    expect((await streamChat(settings,[],tools,'',new AbortController().signal,()=>{})).tool_calls).toEqual([])
  })
})
it('reports actual stream metadata without passing old metrics back',async()=>{
 const f=vi.fn(async(_url:string,_init:RequestInit)=>new Response('data: {"model":"actual","choices":[{"delta":{"content":"hi"}}]}\n\ndata: {"usage":{"total_tokens":25},"choices":[]}\n\n'))
 vi.stubGlobal('fetch',f)
 const r=await streamChat(settings,[{role:'user',content:'hi',metric:'HIDDEN'}],null,'',new AbortController().signal,()=>{})
 expect(r.metric).toContain('actual');expect(r.metric).toContain('25 токенов')
 expect(f.mock.calls[0][1].body).not.toContain('HIDDEN')
})
import {detect,listModels} from './llm'
it('discovery ignores unrelated HTTP 200 and never sends an API key',async()=>{
 const f=vi.fn(async (url:string,options:RequestInit)=>url.includes('127.0.0.1:1234')?Response.json({data:[]}):new Response('html'))
 vi.stubGlobal('fetch',f)
 expect(await detect()).toBe('http://127.0.0.1:1234/v1')
 expect(f.mock.calls.every(([,o])=>!o.headers&&o.redirect==='error')).toBe(true)
})
it('reports authorization separately from connection refusal',async()=>{
 vi.stubGlobal('fetch',async()=>new Response('',{status:401}))
 await expect(listModels(settings)).rejects.toThrow('API-ключ')
})
it('distinguishes malformed catalog from an empty server',async()=>{
 vi.stubGlobal('fetch',async()=>Response.json({status:'ok'}))
 await expect(listModels(settings)).rejects.toThrow('список')
 vi.stubGlobal('fetch',async()=>Response.json({data:[]}))
 expect(await listModels(settings)).toEqual([])
})
it('limits stage output, requests counts and detects truncation',async()=>{
 const fetch=vi.fn(async(_url:string,_init:RequestInit)=>new Response('data: {"choices":[{"delta":{"content":"draft"},"finish_reason":"length"}]}\n\n'))
 vi.stubGlobal('fetch',fetch)
 await expect(streamChat(settings,[],null,'',new AbortController().signal,()=>{},768)).rejects.toThrow('лимиту')
 expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toMatchObject({max_tokens:768,stream_options:{include_usage:true}})
})
it('returns incomplete center output with measured usage and no reasoning',async()=>{
 const body={choices:[{delta:{content:'текст',reasoning_content:'hidden'},finish_reason:'length'}],usage:{prompt_tokens:120,completion_tokens:10,total_tokens:130}}
 vi.stubGlobal('fetch',async()=>new Response('data: '+JSON.stringify(body)+'\n\n'))
 const r=await streamChat(settings,[],null,'',new AbortController().signal,()=>{},8192,8192)
 expect(r.truncated).toBe(true)
 expect(r.content).toBe('текст')
 expect(r.metric).toContain('вход 120 · выход 10')
})

it.each(['length','tool_calls','disconnect'])('blocks broken BIONIC publication %s',async reason=>{
 const args=JSON.stringify({task_id:'BIONIC-11A',content:'x'.repeat(1000)})
 const delta={tool_calls:[{index:0,function:{name:'github_publish_report',arguments:reason==='tool_calls'?args.slice(0,578):args}}]}
 const data={choices:[{delta,finish_reason:reason==='disconnect'?null:reason}]}
 vi.stubGlobal('fetch',async()=>new Response('data: '+JSON.stringify(data)+'\n\n'))
 await expect(streamChat(settings,[],tools,'',new AbortController().signal,()=>{})).rejects.toThrow('Публикация остановлена')
})
it('distinguishes thinking-only verification',async()=>{
 vi.stubGlobal('fetch',async()=>new Response('data: {"choices":[{"delta":{"reasoning_content":"private"},"finish_reason":"length"}]}\n\n'))
 await expect(streamChat(settings,[],null,'',new AbortController().signal,()=>{},4096,8192)).rejects.toThrow('только рассуждения')
})
it('assembles a complete split report before operator confirmation',async()=>{
 const args=JSON.stringify({task_id:'BIONIC-11A',content:'Отчёт'.repeat(250)})
 const sse=[args.slice(0,578),args.slice(578)].map((part,i)=>{
   const delta={tool_calls:[{index:0,function:{name:i?'':'github_publish_report',arguments:part}}]}
   return 'data: '+JSON.stringify({choices:[{delta,finish_reason:i?'tool_calls':null}]})+'\n\n'
 }).join('')
 vi.stubGlobal('fetch',async()=>new Response(sse))
 const r=await streamChat({...settings,textToolFallback:false},[],[{function:{name:'github_publish_report'}}],'',new AbortController().signal,()=>{})
 expect(r.tool_calls[0].function.arguments).toBe(args)
})
