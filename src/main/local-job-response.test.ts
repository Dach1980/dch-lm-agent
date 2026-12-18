import {it,expect,vi} from 'vitest'
import {createServer} from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {localJobs,withLocalJobs} from './local-job'
import {parseModelPlan,parseModelStep,responseFormats} from './local-job-response'
import {snapshot} from './jobStore'

const long='PRIVATE-LINE-DO-NOT-EXPORT'+'X'.repeat(180)
const planJSON=(steps:string[],question='')=>JSON.stringify({steps,question})
it('derived LM Studio schemas match the Zod envelope and length limits; invalid diagnostics are bounded',()=>{
 const plan=responseFormats.plan.json_schema.schema
 const step=responseFormats.execute.json_schema.schema
 expect(responseFormats.plan).toMatchObject({type:'json_schema',json_schema:{strict:true}})
 expect(plan).toMatchObject({type:'object',additionalProperties:false,required:['steps','question'],properties:{
  steps:{maxItems:4,items:{maxLength:180,minLength:1}},question:{maxLength:600}}})
 expect(step).toMatchObject({additionalProperties:false,required:['state','answer','claims','review'],properties:{
  state:{enum:['DONE','NEEDS_SOURCE']},answer:{maxLength:6000},claims:{maxItems:8},review:{maxItems:24}}})
 expect(()=>parseModelPlan(planJSON([long]))).toThrow('MODEL_FIELD_TOO_LONG')
 expect(()=>parseModelPlan('not-json')).toThrow('MODEL_CONTENT_INVALID_JSON')
 expect(()=>parseModelPlan('{"steps":["Шаг"]}')).toThrow('MODEL_FIELD_MISSING')
 expect(()=>parseModelPlan(planJSON(['Два','Два']))).toThrow('MODEL_DUPLICATE_STEP')
 expect(()=>parseModelPlan(planJSON([],''))).toThrow('MODEL_PLAN_OR_QUESTION_REQUIRED')
 expect(parseModelPlan(planJSON([],'Какой документ приложить?')).steps).toEqual([])
 expect(parseModelStep('{"state":"DONE","answer":"Результат","claims":[],"review":[]}').answer).toBe('Результат')
})

it.skipIf(process.env.DCH_TEST_NO_SOCKET==='1')('HTTP: complete invalid replies persist safe rejection; explicit recovery; interruption never replays',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-model-response-'))
 const model='local-fixture'
 const posts:{response_format:unknown;max_tokens:number;messages:{content:string}[]}[]=[]
 let answer='',breaking=false,results: string[]=[],reviewIncoming=false
 const server=createServer(async(req,res)=>{
  if(req.url==='/v1/models'&&req.method==='GET'){res.end(JSON.stringify({data:[{id:model}]}));return}
  if(req.url!=='/v1/chat/completions'||req.method!=='POST'){res.writeHead(404).end();return}
  let body='';for await(const chunk of req)body+=chunk
  posts.push(JSON.parse(body))
  if(breaking){res.writeHead(200,{'Content-Length':12000});res.write('{');res.socket!.destroy();return}
  const reply=reviewIncoming?JSON.stringify({state:'DONE',answer:'Записка готова',claims:[],
   review:[{prior:JSON.parse(posts.at(-1)!.messages[1].content).previous[0].id,decision:'UNKNOWN',refs:[]}]}):
   results.length?results.shift():answer
  res.end(JSON.stringify({model,usage:{prompt_tokens:418,completion_tokens:274},
   choices:[{finish_reason:'stop',message:{role:'assistant',content:reply}}]}))
 })
 try{
  await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
  const port=(server.address() as {port:number}).port
  const context=()=>({root,profile:'fixture',key:'fixture',settings:{baseUrl:'http://127.0.0.1:'+port+'/v1',model,apiKey:''}})
  const controller=()=>localJobs(context,async()=>true,()=>{})
  const value=(r:{[k:string]:unknown})=>({...r,runId:String(r.runId),revision:String(r.revision),jobId:String(r.jobId)})
  const c=controller()
  const call=withLocalJobs(c,async()=>({status:'NOT_FOUND'}),()=>true)
  const wait=async(d:{runId:string},status:string)=>vi.waitFor(()=>expect(c.view(d.runId,true)).toMatchObject({status,running:false}))
  let d=value(await call('dch_create_job',undefined,undefined,{goal:'Сопоставь документы'}))
  expect(posts).toHaveLength(0)
  const cases=[
   [planJSON([long]),{code:'MODEL_FIELD_TOO_LONG',field:'steps',index:1}],
   ['not-json '+long,{code:'MODEL_CONTENT_INVALID_JSON'}],
   [JSON.stringify({steps:['Проверка']}),{code:'MODEL_FIELD_MISSING',field:'question'}]
  ] as const
  for(const [text,diagnostic] of cases){
   answer=text
   const old=d.revision,before=posts.length
   expect((await call('dch_run_job',undefined,{jobId:d.jobId,revision:old})).status).toBe('STARTED')
   await wait(d,'RESPONSE_REJECTED')
   const reopened=controller()
   const r=reopened.view(d.runId,false,true)
   expect(r).toMatchObject({reason:diagnostic.code,response:{outcome:'rejected',diagnostic,usage:{inputTokens:418,outputTokens:274}}})
   expect(JSON.stringify(r)).not.toContain('PRIVATE-LINE')
   expect(snapshot(root,'local-job-10:fixture')).not.toContain('PRIVATE-LINE')
   expect(posts).toHaveLength(before+1)
   expect(posts.at(-1)).toMatchObject({max_tokens:850,response_format:responseFormats.plan})
   expect(reopened.start(d.runId,old,true).status).toBe('BLOCKED')
   d=value(r)
  }
  const corrected=value(c.edit(d.runId,d.revision,['Выделить существенные различия']))
  expect(corrected.revision).not.toBe(d.revision)
  expect(posts).toHaveLength(3)
  answer='{"state":"DONE","answer":"Сравнение готово","claims":[],"review":[]}'
  c.start(d.runId,corrected.revision);await wait(d,'DONE')
  expect(posts.at(-1)).toMatchObject({max_tokens:1800,response_format:responseFormats.execute})

  const v=value(c.create({goal:'Подготовь записку'},true))
  answer=planJSON(['Сверить утверждения','Подготовить записку'])
  c.start(v.runId,v.revision);await wait(v,'READY')
  const ready=value(c.view(v.runId,true))
  results=['{"state":"DONE","answer":"Подтверждена разница 12 и 15 суток","claims":[],"review":[]}',JSON.stringify({state:'DONE',answer:long})]
  const before=posts.length
  c.start(v.runId,ready.revision);await wait(v,'RESPONSE_REJECTED')
  const mid=value(controller().view(v.runId,true))
  expect(mid).toMatchObject({completed:1,response:{step:2,diagnostic:{code:'MODEL_FIELD_MISSING',field:'claims'}}})
  expect(JSON.stringify(c.view(v.runId,false,true))).not.toContain('PRIVATE-LINE')
  expect(posts.length).toBe(before+2)
  reviewIncoming=true
  c.start(v.runId,mid.revision);await wait(v,'DONE')
  expect(posts.length).toBe(before+3)
  expect(JSON.parse(posts.at(-1)!.messages[1].content).previous).toEqual([{id:expect.stringMatching(/^p_/),step:1,statement:'Подтверждена разница 12 и 15 суток'}])

  reviewIncoming=false
  const q=value(c.create({goal:'Прочитай приложение'}))
  answer=planJSON([],'Пришлите приложение.')
  c.start(q.runId,q.revision);await wait(q,'NEEDS_SOURCE')
  expect(c.view(q.runId,true)).toMatchObject({answer:'Пришлите приложение.',response:{outcome:'accepted'}})
  const b=value(c.create({goal:'Сопоставь выдержки'}));breaking=true
  c.start(b.runId,b.revision);await wait(b,'INTERRUPTED')
  const count=posts.length
  expect(controller().start(b.runId,b.revision)).toMatchObject({reason:'DISPATCH_NOT_REPLAYED'})
  expect(posts).toHaveLength(count)
 }finally{
  server.closeAllConnections();server.close()
  fs.rmSync(root,{recursive:true,force:true})
 }
},30000)
