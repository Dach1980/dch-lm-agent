import {it,expect,vi} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {serveLocal} from '../shared/dch-connect02-ipc'
import {localJobs,withLocalJobs} from './local-job'

it.skipIf(process.env.DCH_TEST_NO_SOCKET==='1')('Desktop SDK STDIO through local IPC: one plan request, separate consent, dependent execution, no private text',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-local-plan-')),oldHome=process.env.HOME,oldLocal=process.env.LOCALAPPDATA
 process.env.HOME=root;process.env.LOCALAPPDATA=root
 const pair=path.join(root,'pair Ю');fs.mkdirSync(pair)
 const sha='a'.repeat(40),build={sha,version:'4.0.0-alpha.3.2'}
 const model='local-fixture'
 const posts:{goal:string;previous?:{statement:string}[]}[]=[]
 const server=createServer(async(req,res)=>{
  if(req.url==='/v1/models'&&req.method==='GET'){res.end(JSON.stringify({data:[{id:model}]}));return}
  if(req.url!=='/v1/chat/completions'||req.method!=='POST'){res.writeHead(404).end();return}
  let body='';for await(const chunk of req)body+=chunk
  const p=JSON.parse(JSON.parse(body).messages[1].content);posts.push(p)
  const reply=posts.length===1?{steps:['Выделить подтверждение','Составить короткую записку'],question:''}:
   {state:'DONE',answer:'-',claims:[{kind:'DIRECT',statement:'Марина приняла расчёт.',assumptions:'',refs:[p.fragments[0].id]}],
    review:posts.length===2?[]:[{prior:p.previous[0].id,decision:'RETAIN',refs:[p.fragments[0].id]}]}
  res.end(JSON.stringify({model,usage:{prompt_tokens:20,completion_tokens:10},choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(reply)}}]}))
 })
 let svc:Awaited<ReturnType<typeof serveLocal>>|undefined
 const c=new Client({name:'connect-local-plan',version:'1'})
 const phases:string[]=[]
 try{
  await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
  const port=(server.address() as {port:number}).port
  const tasks=localJobs(()=>({root,profile:'fixture',key:'fixture',settings:{baseUrl:'http://127.0.0.1:'+port+'/v1',model,apiKey:''}}),
   async j=>{phases.push(j.phase);return true},()=>{})
  const privateJob=tasks.create({goal:'Частные переговоры'})
  execFileSync(process.execPath,['scripts/build-connect02.cjs',pair],{env:{...process.env,GITHUB_SHA:sha}})
  await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(pair,'dch-mcp.cjs')],stderr:'pipe'}))
  svc=await serveLocal(pair,build,withLocalJobs(tasks,async()=>({status:'NOT_FOUND'}),()=>true))
  const call=async(name:string,args:Record<string,string>)=>(await c.callTool({name,arguments:args})).structuredContent as Record<string,unknown>
  if(!('runId' in privateJob))throw Error('Missing private run')
  expect(await call('dch_status',{runId:privateJob.runId})).toMatchObject({status:'NOT_FOUND'})
  const d=await call('dch_create_job',{goal:'Подготовь записку по итогам обсуждения',text:'Марина приняла расчёт.'})
  const runId=String(d.runId), jobId=String(d.jobId)
  expect(d).toMatchObject({status:'DRAFT',requests:0,budget:{requests:1,outputTokens:850}})
  expect(posts).toHaveLength(0)
  expect(await call('dch_run_job',{jobId,revision:String(d.revision)})).toMatchObject({status:'STARTED',phase:'plan'})
  await vi.waitFor(()=>expect(tasks.view(runId,true)).toMatchObject({status:'READY',running:false}))
  const plan=await call('dch_status',{runId})
  expect(plan).toMatchObject({plan:['Выделить подтверждение','Составить короткую записку'],budget:{requests:2}})
  expect(posts).toHaveLength(1)
  expect(await call('dch_run_job',{jobId,revision:String(plan.revision)})).toMatchObject({status:'STARTED',phase:'execute'})
  await vi.waitFor(()=>expect(tasks.view(runId,true)).toMatchObject({status:'DONE',running:false}))
  expect(posts[2].previous).toMatchObject([{step:1,statement:'Марина приняла расчёт.'}])
  expect(phases).toEqual(['plan','execute'])
  expect(await call('dch_result',{runId})).toMatchObject({completed:2,requests:3,tokens:{inputTokens:60,outputTokens:30},localReport:true,referenceCoverage:{linked:1,required:1},semanticVerification:'NOT_INDEPENDENTLY_VERIFIED'})
  expect(JSON.stringify(await call('dch_result',{runId}))).not.toContain('Марина')
 }finally{
  await c.close().catch(()=>{});svc?.close();server.closeAllConnections();server.close()
  if(oldHome===undefined)delete process.env.HOME;else process.env.HOME=oldHome
  if(oldLocal===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=oldLocal
  fs.rmSync(root,{recursive:true,force:true})
 }
},30000)
