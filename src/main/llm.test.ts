import { afterEach, describe, expect, it, vi } from 'vitest'
import { streamChat } from './llm'
import type { Settings } from '../shared/types'
const tools = [{type:'function',function:{name:'github_read_task',parameters:{type:'object'}}}]
const settings = {baseUrl:'http://localhost:1234/v1',model:'test',systemPrompt:'test',textToolFallback:true} as Settings
afterEach(() => vi.unstubAllGlobals())
describe('GitHub tool transport', () => {
  it('includes exact tool inventory and example, parses complete textual calls', async () => {
    const content = '<tool_call>{"name":"github_read_task","arguments":{"path":"docs/audit/tasks/11_BASH_REGRESSION.md"}}</tool_call>'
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
