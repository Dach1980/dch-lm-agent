import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {localJobs} from './local-job'
import {snapshot} from './jobStore'
import {executeNativeReview} from './llm'
import {localJobId,planBounds} from '../shared/local-job'

let root:string, profile:string
beforeEach(()=>{root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-plan-'));profile='private'})
afterEach(()=>fs.rmSync(root,{recursive:true,force:true}))
const context=()=>({root,key:profile,profile,settings:{baseUrl:'http://127.0.0.1:1235/v1',model:'test-qwen',apiKey:''}})
type Payload={goal:string;material?:string;step?:string;last?:boolean;fragments:{id:string;text:string}[];previous:{id:string;step:number;statement:string}[]}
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
const done=(answer:string)=>({state:'DONE',answer,claims:[],review:[]})
const direct=(statement:string,...refs:string[])=>({kind:'DIRECT',statement,assumptions:'',refs})
const check=(prior:string,decision:string,...refs:string[])=>({prior,decision,refs})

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
  n===2?{...done('-'),claims:[direct('Срок по второй выдержке 12 суток.',p.fragments[0].id)]}:
  (expect(p.previous).toMatchObject([{step:1,statement:'Срок по второй выдержке 12 суток.'}]),
   {...done('-'),claims:[{...direct('Черновик письма: уточнить срок.',p.fragments[0].id),kind:'RECOMMENDATION'}],
    review:[check(p.previous[0].id,'RETAIN',p.fragments[0].id)]}))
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
 expect(JSON.stringify(restarted.view(id,false,true))).not.toContain('Черновик письма: уточнить срок.')
 restarted.share(id,rev)
 expect(restarted.view(id,false,true)).toMatchObject({summary:'Рекомендация: Черновик письма: уточнить срок.'})
})
it('missing material creates a new revision without discarding completed results; validates citations',async()=>{
 const {ask,posts}=fixture((p,n)=>n===1?planned('Проверить перечень','Сверить с приложением'):
  n===2?done('Перечислены насосы'):n===3?{...done('Пришлите спецификацию насосов.'),state:'NEEDS_SOURCE'}:
  (expect(p.previous[0].statement).toBe('Перечислены насосы'),expect(p.fragments.at(-1)?.text).toBe('Спецификация насосов: P-21.'),
   {...done('-'),claims:[direct('Указана позиция P-21',p.fragments.at(-1)!.id,posts[1].fragments[0].id)],
    review:[check(p.previous[0].id,'UNKNOWN')]}))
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
 expect(a.view(d.runId,true)).toMatchObject({completed:2,reason:'MODEL_EVIDENCE_INCOMPLETE',
  referenceCoverage:{linked:0,required:1,invalidRefs:1},semanticVerification:'NOT_INDEPENDENTLY_VERIFIED',
  parts:[{answer:'Перечислены насосы'},{evidence:{revision:revised.revision,claims:[{sources:[{text:'Спецификация насосов: P-21.'}]}]}}]})
 expect(JSON.stringify(a.view(d.runId,true))).not.toContain(posts[1].fragments[0].id)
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

it('two equally long structured steps: flag only the suspicious ending and preserve the editable revision',async()=>{
 const ending=(s:string)=>'Сверить '+ 'данные '.repeat(30).slice(0,planBounds.stepChars-8-s.length)+s
 const complete=ending(' отчёт.'),cut=ending(' для')
 expect(complete.length).toBe(planBounds.stepChars)
 expect(cut.length).toBe(complete.length)
 const {ask,posts}=fixture(()=>planned(complete,cut))
 const ctl=localJobs(context,async()=>true,()=>{},ask)
 const d=value(ctl.create({goal:'Подготовь отчёт'}))
 ctl.start(d.runId,d.revision);await status(ctl,d.runId,'READY')
 const v=value(ctl.view(d.runId,true))
 expect(v).toMatchObject({plan:[complete,cut],planWarnings:[2],editable:true,requests:1})
 expect(value(ctl.view(d.runId,true)).revision).toBe(v.revision)
 const edited=value(ctl.edit(d.runId,v.revision,[complete,'Подготовить отчёт по результатам сверки.']))
 expect(edited).toMatchObject({planWarnings:[],requests:1})
 expect(ctl.start(d.runId,v.revision)).toMatchObject({status:'BLOCKED'})
 expect(posts).toHaveLength(1)
})

it.each([
 {name:'логистика',source:'В журнале: отправлено 6 коробок.\nДоставка не подтверждена.',bad:'Доставлено 6 коробок.',
  fact:'Отправлено 6 коробок.',assumptions:'Если в каждой коробке по 4 предмета.',conditional:'Всего могло быть 24 предмета.',
  unknown:'Неизвестно, доставлен ли груз.',recommendation:'Запросить подтверждение доставки.'},
 {name:'музей',source:'В описи: приобретено 3 работы.\nЦены отдельных работ не указаны.',bad:'Каждая работа стоила 15 единиц.',
  fact:'Приобретено 3 работы.',assumptions:'Если каждая работа стоила 15 единиц.',conditional:'В таком случае общая цена составила бы 45 единиц.',
  unknown:'Цена каждой работы неизвестна.',recommendation:'Запросить счета.'}
])('final review checks an erroneous linked prior against primary fragments: $name',async sample=>{
 const {ask,posts,limits}=fixture((p,n)=>{
  if(n===1)return planned('Выделить тезис','Подготовить итоговую записку по источнику')
  const [a,b]=p.fragments
  if(n===2)return {...done('-'),claims:[direct(sample.bad,a.id)]}
  expect(p.last).toBe(true)
  expect(p.previous).toMatchObject([{step:1,kind:'DIRECT',statement:sample.bad}])
  expect(p.fragments.map(s=>s.text).join('')).toBe(sample.source)
  return {...done(sample.bad),claims:[
   direct(sample.fact,a.id),{kind:'CONDITIONAL',statement:sample.conditional,assumptions:sample.assumptions,refs:[a.id]},
   {kind:'UNKNOWN',statement:sample.unknown,assumptions:'',refs:[b.id]},
   {kind:'RECOMMENDATION',statement:sample.recommendation,assumptions:'',refs:[]}
  ],review:[check(p.previous[0].id,'REJECT',b.id)]}
 })
 const ctl=localJobs(context,async()=>true,()=>{},ask)
 const d=value(ctl.create({goal:'Проверь данные и подготовь итоговую записку',text:sample.source},true))
 ctl.start(d.runId,d.revision,true);await status(ctl,d.runId,'READY')
 ctl.start(d.runId,value(ctl.view(d.runId,true)).revision,true);await status(ctl,d.runId,'DONE')
 const v=ctl.view(d.runId,true)
 expect(v).toMatchObject({completed:2,requests:3,semanticVerification:'NOT_INDEPENDENTLY_VERIFIED',referenceCoverage:{linked:2,required:2},
  modelReview:{addressed:1,expected:1,rejected:1},parts:[{unverified:false},{evidence:{review:[{statement:sample.bad,decision:'REJECT',sources:[{text:sample.source.split('\n')[1]}]}]}}]})
 expect('answer' in v?v.answer:'').not.toContain(sample.bad)
 expect('answer' in v?v.answer:'').toContain(sample.assumptions)
 expect(JSON.stringify(ctl.view(d.runId,false,true))).not.toContain(sample.source)
 expect(posts).toHaveLength(3)
 expect(limits).toEqual([850,1800,1800])
})

it('stops before dispatch if full primary material and prior claims exceed the existing bound',async()=>{
 const {ask,posts}=fixture((_p,n)=>n===1?planned('Извлечь сведения','Подготовить итог'):
  n===2?done('Черновик '.repeat(665)):{...done('unexpected')})
 const ctl=localJobs(context,async()=>true,()=>{},ask)
 const d=value(ctl.create({goal:'Подготовь итог',text:'Источник '.repeat(666)}))
 ctl.start(d.runId,d.revision);await status(ctl,d.runId,'READY')
 ctl.start(d.runId,value(ctl.view(d.runId,true)).revision);await status(ctl,d.runId,'FAILED')
 expect(ctl.view(d.runId,true)).toMatchObject({reason:'INPUT_LIMIT',completed:1,requests:2})
 expect(posts).toHaveLength(2)
})

it('one explicitly authorized project read can start without another approval, but normal and repeat starts cannot',async()=>{
 const {ask,posts}=fixture((p)=>({...done('Черновик'),claims:[direct('Источник доступен.',p.fragments[0].id)]}))
 const approve=vi.fn(async()=>false)
 const a=localJobs(context,approve,()=>{},ask)
 const base={stamp:'fixture',title:'Проект',revision:'a',notes:[],warnings:[],excerpts:[
  {text:'Исходные данные.',locator:{kind:'lines' as const,path:'notice.md',revision:'a',start:1}}
 ]}
 const d=value(a.create({goal:'Подготовь записку',mode:'single'},false,base))
 expect(a.start(d.runId,d.revision,false,true).status).toBe('STARTED')
 await status(a,d.runId,'DONE')
 expect(approve).not.toHaveBeenCalled();expect(posts).toHaveLength(1)
 expect(a.start(d.runId,d.revision,false,true).status).toBe('BLOCKED')
 const ordinary=value(a.create({goal:'Обычное поручение',mode:'single'}))
 a.start(ordinary.runId,ordinary.revision,false,true)
 await status(a,ordinary.runId,'DENIED')
 expect(approve).toHaveBeenCalledOnce();expect(posts).toHaveLength(1)
})
