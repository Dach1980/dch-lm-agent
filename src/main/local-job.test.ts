import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {localJobs} from './local-job'
import {snapshot} from './jobStore'
import {executeNativeReview} from './llm'
import {localJobId} from '../shared/local-job'

let root:string, profile:string
beforeEach(()=>{root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-plan-'));profile='private'})
afterEach(()=>fs.rmSync(root,{recursive:true,force:true}))
const context=()=>({root,key:profile,profile,settings:{baseUrl:'http://127.0.0.1:1235/v1',model:'test-qwen',apiKey:''}})
type Payload={goal:string;material:string;step?:string;last?:boolean;previous?:{step:number;result:string}[]}
function fixture(response:(p:Payload,n:number)=>unknown){
 const posts:Payload[]=[],limits:number[]=[]
 const calls=vi.fn<typeof fetch>(async(url,init)=>{
  expect(init?.redirect).toBe('error')
  if(String(url).endsWith('/models'))return Response.json({data:[{id:'test-qwen'}]})
  expect(String(url)).toBe('http://127.0.0.1:1235/v1/chat/completions')
  const body=JSON.parse(String(init?.body))
  expect(Object.keys(body).sort()).toEqual(['max_tokens','messages','model','response_format','stream','temperature'])
  expect(body.messages.map((x:{role:string})=>x.role)).toEqual(['system','user'])
  const payload=JSON.parse(body.messages[1].content)
  posts.push(payload);limits.push(body.max_tokens)
  return Response.json({model:'test-qwen',choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(response(payload,posts.length))}}],
    usage:{prompt_tokens:81,completion_tokens:22}})
 })
 const ask:typeof executeNativeReview=(s,p,pr,signal,before,onPost,_fetch,role,limit,structured)=>executeNativeReview(s,p,pr,signal,before,onPost,calls,role,limit,structured)
 return {ask,posts,limits}
}
type Jobs=ReturnType<typeof localJobs>
function value<T extends object>(r:T){
 if(!('runId' in r)||!('revision' in r)||typeof r.runId!=='string'||typeof r.revision!=='string')throw Error('Missing local draft')
 return r as T&{runId:string;revision:string}
}
const status=async(a:Jobs,id:string,state:string)=>vi.waitFor(()=>expect(a.view(id,true)).toMatchObject({status:state,running:false}))
const planned=(...steps:string[])=>({steps,question:''})
const done=(answer:string)=>({state:'DONE',answer,quotes:[]})

it('chat and MCP: same material, different goals, different model-generated plans; planning waits for consent and content is scoped',async()=>{
 const goals=['Определи ответственных и сроки для протокола','Сопоставь основания и подготовь вопрос поставщику']
 const plans=[['Извлечь имена и поручения','Свести их в протокол без выдуманных дат'],['Выделить расходящиеся условия','Сформулировать вопрос о действующем сроке']]
 const text='Заметки: Лена сверит 8 дней; поставщик указывает 12 дней.'
 const {ask,posts,limits}=fixture((p)=>{
  expect(p.material).toBe(text);expect(p.step).toBeUndefined()
  return planned(...plans[goals.indexOf(p.goal)])
 })
 let allow=false
 const a=localJobs(context,async j=>{expect(j.budget).toMatchObject({requests:1,outputTokens:850});return allow},()=>{},ask)
 const chat=value(a.create({goal:goals[0],text})), mcp=value(a.create({goal:goals[1],text},true))
 expect(chat).toMatchObject({status:'DRAFT',plan:[],requests:0})
 expect(a.list().map(x=>x.runId)).toEqual([mcp.runId])
 expect(a.view(chat.runId)).toEqual({status:'NOT_FOUND'})
 expect(a.start(chat.runId,chat.revision,true).status).toBe('BLOCKED')
 expect(posts).toHaveLength(0)
 a.start(chat.runId,chat.revision);await status(a,chat.runId,'DENIED');expect(posts).toHaveLength(0)
 allow=true
 a.start(chat.runId,chat.revision);await status(a,chat.runId,'READY')
 a.start(mcp.runId,mcp.revision,true);await status(a,mcp.runId,'READY')
 expect(a.view(chat.runId,true)).toMatchObject({plan:plans[0]})
 expect(a.view(mcp.runId)).toMatchObject({plan:plans[1],requests:1})
 expect(limits).toEqual([850,850])
 const rev=value(a.view(mcp.runId)).revision
 const updated=value(a.edit(mcp.runId,rev,['Развести версии предложения','Подготовить черновик ответа']))
 expect(updated.revision).not.toBe(rev)
 expect(a.start(mcp.runId,rev,true).status).toBe('BLOCKED')
 expect(a.view(mcp.runId)).toHaveProperty('plan',undefined)
 profile='other';expect(a.view(mcp.runId,true)).toEqual({status:'NOT_FOUND'})
})
it('persist, stop after first result, reopen and send only the first unstarted step with saved result',async()=>{
 const {ask,posts,limits}=fixture((p,n)=>n===1?planned('Выделить условия','Подготовить письмо'):
  n===2?done('Проверенный артефакт: срок по второй выдержке 12 суток.'):(expect(p.previous).toEqual([{step:1,result:'Проверенный артефакт: срок по второй выдержке 12 суток.'}]),done('Черновик письма готов')))
 let id=''
 const a=localJobs(context,async()=>true,()=>{
  const v=a.view(id,true)
  if('completed' in v&&v.running&&v.completed===1)a.stop(id)
 },ask)
 const d=value(a.create({goal:'Сравни две выдержки и напиши письмо',text:'А: восемь суток. Б: 12 суток.'},true));id=d.runId
 a.start(id,d.revision,true);await status(a,id,'READY')
 const rev=value(a.view(id)).revision
 expect(a.start(id,rev,true)).toMatchObject({budget:{requests:2,outputTokens:3600}})
 expect(a.start(id,rev,true).status).toBe('BLOCKED')
 await status(a,id,'PAUSED');expect(posts).toHaveLength(2)
 const restarted=localJobs(context,async()=>true,()=>{},ask)
 expect(restarted.view(id,true)).toMatchObject({completed:1,status:'PAUSED'})
 expect(restarted.start(id,rev,true)).toMatchObject({budget:{requests:1,outputTokens:1800}})
 await status(restarted,id,'DONE')
 expect(posts).toHaveLength(3);expect(limits).toEqual([850,1800,1800])
 expect(restarted.view(id,true)).toMatchObject({requests:3,completed:2,tokens:{inputTokens:243,outputTokens:66}})
 expect(JSON.stringify(restarted.view(id,false,true))).not.toContain('Черновик письма готов')
 restarted.share(id,rev)
 expect(restarted.view(id,false,true)).toMatchObject({summary:'Черновик письма готов'})
})
it('missing material creates a new revision without discarding completed results; validates citations',async()=>{
 const {ask,posts}=fixture((p,n)=>n===1?planned('Проверить перечень','Сверить с приложением'):
  n===2?done('Перечислены насосы'):n===3?{state:'NEEDS_SOURCE',answer:'Пришлите спецификацию насосов.',quotes:[]}:
  (expect(p.previous?.[0].result).toBe('Перечислены насосы'),expect(p.material).toContain('P-21'),
   {state:'DONE',answer:'Материал добавлен',quotes:[{source:'text',quote:'P-21'},{source:'text',quote:'лишняя цитата'}]}))
 const a=localJobs(context,async()=>true,()=>{},ask)
 const d=value(a.create({goal:'Сверь перечень оборудования с приложением',text:'Позиции насосов'}))
 a.start(d.runId,d.revision);await status(a,d.runId,'READY')
 const first=value(a.view(d.runId,true));a.start(d.runId,first.revision)
 await status(a,d.runId,'NEEDS_SOURCE');expect(a.view(d.runId,true)).toMatchObject({completed:1,requests:3,answer:'Пришлите спецификацию насосов.'})
 const missing=value(a.view(d.runId,true))
 expect(a.start(d.runId,missing.revision).status).toBe('BLOCKED')
 const revised=value(a.append(d.runId,missing.revision,'Спецификация насосов: P-21.'))
 expect(revised.revision).not.toBe(missing.revision)
 expect(a.start(d.runId,missing.revision).status).toBe('BLOCKED')
 a.start(d.runId,revised.revision);await status(a,d.runId,'PARTIAL')
 expect(posts).toHaveLength(4)
 expect(a.view(d.runId,true)).toMatchObject({completed:2,quotes:[{quote:'P-21'}]})
})
it('single step survives; an ambiguous dispatch stays locked after restart; request budget is hard',async()=>{
 const bad=fixture(()=>{throw Error('HTTP connection cut after dispatch')})
 const a=localJobs(context,async()=>true,()=>{},bad.ask)
 const d=value(a.create({goal:'Напиши одно короткое уточнение',mode:'single'},true))
 expect(localJobId('jobId' in d?String(d.jobId):'')).toBe(d.runId)
 expect(d).toMatchObject({status:'READY',budget:{requests:1,outputTokens:1800}})
 a.start(d.runId,d.revision,true);await status(a,d.runId,'INTERRUPTED')
 const b=localJobs(context,async()=>true,()=>{},bad.ask)
 expect(b.start(d.runId,d.revision,true)).toMatchObject({reason:'DISPATCH_NOT_REPLAYED'})
 const entries=JSON.parse(snapshot(root,'local-job-10:'+profile)!)
 snapshot(root,'local-job-10:'+profile,JSON.stringify([{...entries[0],pending:undefined,state:'PAUSED',requests:8}]))
 expect(b.start(d.runId,d.revision,true)).toMatchObject({reason:'BUDGET_OR_COMPLETION_LIMIT'})
 expect(bad.posts).toHaveLength(1)
})

it('rejects optional external LangSmith tracing before any checkpointed work or model request',async()=>{
 const {ask,posts}=fixture(()=>done('do not send'))
 const a=localJobs(context,async()=>true,()=>{},ask)
 const d=value(a.create({goal:'Подготовь записку',mode:'single'}))
 vi.stubEnv('LANGSMITH_TRACING','true')
 try{
  a.start(d.runId,d.revision)
  await status(a,d.runId,'FAILED')
  expect(a.view(d.runId,true)).toMatchObject({reason:'LOCAL_TRACING_MUST_BE_DISABLED',requests:0})
  expect(posts).toHaveLength(0)
 }finally{vi.unstubAllEnvs()}
})

it('a 347f855 snapshot with pending dispatch and usage is not upgraded to a known rejection',()=>{
 const {ask,posts}=fixture(()=>done('do not send'))
 const a=localJobs(context,async()=>true,()=>{},ask)
 const d=value(a.create({goal:'Сопоставить документы'}))
 const [entry]=JSON.parse(snapshot(root,'local-job-10:'+profile)!)
 snapshot(root,'local-job-10:'+profile,JSON.stringify([{...entry,state:'INTERRUPTED',requests:1,knownUsage:1,
  usage:{inputTokens:418,outputTokens:274},pending:{phase:'plan',index:0,revision:d.revision}}]))
 const reopened=localJobs(context,async()=>true,()=>{},ask)
 expect(reopened.view(d.runId,true)).toMatchObject({status:'INTERRUPTED',reason:'DISPATCH_NOT_REPLAYED'})
 expect(()=>reopened.edit(d.runId,d.revision,['Не разрешать обход блокировки'])).toThrow('STALE_OR_ATTEMPTED')
 expect(reopened.start(d.runId,d.revision)).toMatchObject({reason:'DISPATCH_NOT_REPLAYED'})
 expect(posts).toHaveLength(0)
})
