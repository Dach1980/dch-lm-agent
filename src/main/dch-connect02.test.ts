import {it,expect} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import {execFileSync} from 'node:child_process'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {serveLocal,socketPath} from '../shared/dch-connect02-ipc'
import {localController,selftest} from './dch-connect02'

it('uses the pinned task and actual Switch source and quote verification with no network',async()=>{
 expect(await selftest()).toMatchObject({status:'PASS',kind:'fixture',lines:[111,142]})
})
it.skipIf(process.env.DCH_TEST_NO_SOCKET==='1')('SDK child STDIO and local IPC: live identity, wrong pair, ten reads, cancellation and reconnection',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch8-')),oldHome=process.env.HOME,oldLocal=process.env.LOCALAPPDATA
 process.env.HOME=root;process.env.LOCALAPPDATA=root
 const dir=path.join(root,'пара x'),other=path.join(root,'other')
 fs.mkdirSync(dir);fs.mkdirSync(other)
 const sha='a'.repeat(40),build={sha,version:'4.0.0-alpha.3.2'}
 let modelCalls=0,profile='default',rejectedFirst=false
 const revA='c'.repeat(40),revB='d'.repeat(40),jobA='1'.repeat(64),jobB='2'.repeat(64)
 const finished=new Set<string>()
 const ctl=()=>localController(build,()=>profile,async(_,job,stage)=>{
  if(!job){modelCalls++;throw Error('Отменено')}
  if(job.jobId===jobA&&!rejectedFirst){rejectedFirst=true;stage('APPROVAL');throw Error('Отменено')}
  modelCalls++;stage('MODEL');finished.add(job.jobId)
  return {status:'QUOTES_VERIFIED',revision:job.revision,summary:[],tokens:{inputTokens:17,outputTokens:4}}
 },()=>true,{binding:()=>profile,model:()=>'local-qwen',list:async()=>({status:'OK',jobs:[
  {jobId:jobA,revision:revA,status:finished.has(jobA)?'BLOCKED':'READY'}, {jobId:jobB,revision:revB,status:finished.has(jobB)?'BLOCKED':'READY'}
 ]})})
 let svc:Awaited<ReturnType<typeof serveLocal>>|undefined
 const clients:Client[]=[]
 try{
  execFileSync(process.execPath,['scripts/build-connect02.cjs',dir],{env:{...process.env,GITHUB_SHA:sha}})
  fs.copyFileSync(path.join(dir,'dch-mcp.cjs'),path.join(other,'dch-mcp.cjs'))
  async function connect(folder:string){
   const t=new StdioClientTransport({command:process.execPath,args:[path.join(folder,'dch-mcp.cjs')],stderr:'pipe',env:{...process.env,HOME:root,LOCALAPPDATA:root} as Record<string,string>})
   const c=new Client({name:'connect02-test',version:'1'})
   clients.push(c);await c.connect(t);return c
  }
  const client=await connect(dir), wrong=await connect(other)
  const call=async(name:string,args:Record<string,string>={},c=client)=>(await c.callTool({name,arguments:args})).structuredContent as Record<string,unknown>
  expect((await client.listTools()).tools.map(x=>x.name).sort()).toEqual(['dch_health','dch_list_jobs','dch_result','dch_run_demo','dch_run_job','dch_selftest','dch_status'])
  expect(await call('dch_health')).toMatchObject({status:'DISCONNECTED'})
  svc=await serveLocal(dir,build,ctl())
  await expect(serveLocal(dir,build,ctl())).rejects.toMatchObject({code:'EADDRINUSE'})
  const health=await call('dch_health')
  expect(health).toMatchObject({status:'CONNECTED',sha,version:build.version})
  expect(await call('dch_health',{},wrong)).toMatchObject({status:'DISCONNECTED'})
  const lease=fs.readdirSync(process.platform==='win32'?root:path.join(root,'.local','share')).find(x=>x.startsWith('dch-mcp-'))!
  const loc=path.join(process.platform==='win32'?root:path.join(root,'.local','share'),lease)
  await new Promise<void>((resolve,reject)=>{
   const target=socketPath(loc)
   const bad=net.createConnection(target)
   bad.on('error',reject);bad.on('data',()=>reject(Error('Unauthenticated reply')))
   bad.on('close',()=>resolve());bad.on('connect',()=>bad.write('{"body":"[]","auth":"no"}\n'))
  })
  for(let n=0;n<10;n++)expect((await call(n%2?'dch_status':'dch_health',n%2?{runId:'a'.repeat(32)}:{})).status).toBe(n%2?'NOT_FOUND':'CONNECTED')
  expect(await call('dch_selftest')).toMatchObject({status:'PASS',kind:'fixture'})
  expect(modelCalls).toBe(0)
  const demo=await call('dch_run_demo')
  expect(demo.status).toBe('STARTED')
  await new Promise(r=>setTimeout(r,35))
  expect(await call('dch_result',{runId:String(demo.runId)})).toMatchObject({status:'CANCELLED',reason:'OPERATOR_CANCELLED'})
  profile='pro'
  expect(await call('dch_result',{runId:String(demo.runId)})).toMatchObject({status:'NOT_FOUND'})
  profile='default'
  expect(await call('dch_run_demo')).toMatchObject({status:'BLOCKED'})
  expect(modelCalls).toBe(1)
  expect(await call('dch_list_jobs')).toMatchObject({status:'OK',jobs:[{jobId:jobA},{jobId:jobB}]})
  expect(await call('dch_run_job',{jobId:jobB,revision:revA})).toMatchObject({status:'BLOCKED'})
  profile='pro'
  expect(await call('dch_run_job',{jobId:jobB,revision:revB})).toMatchObject({status:'BLOCKED'})
  profile='default'
  const rejected=await call('dch_run_job',{jobId:jobA,revision:revA})
  expect(rejected.status).toBe('STARTED')
  await expect.poll(()=>call('dch_result',{runId:String(rejected.runId)})).toMatchObject({status:'CANCELLED',stage:'APPROVAL'})
  expect(modelCalls).toBe(1)
  await call('dch_list_jobs')
  const first=await call('dch_run_job',{jobId:jobA,revision:revA})
  expect(first.status).toBe('STARTED')
  await expect.poll(()=>call('dch_result',{runId:String(first.runId)})).toMatchObject({status:'QUOTES_VERIFIED',revision:revA})
  const concurrent=await Promise.all([call('dch_run_job',{jobId:jobB,revision:revB}),call('dch_run_job',{jobId:jobB,revision:revB})])
  expect(concurrent.map(x=>x.status).sort()).toEqual(['BLOCKED','STARTED'])
  const started=concurrent.find(x=>x.status==='STARTED')!
  await expect.poll(()=>call('dch_result',{runId:String(started.runId)})).toMatchObject({status:'QUOTES_VERIFIED',stage:'LOCAL_RESULT',tokens:{inputTokens:17,outputTokens:4}})
  for(let i=0;i<5;i++){
   await call('dch_status',{runId:String(started.runId)})
   await call('dch_result',{runId:String(started.runId)})
  }
  expect(modelCalls).toBe(3)
  svc.close()
  expect(await call('dch_health')).toMatchObject({status:'DISCONNECTED'})
  svc=await serveLocal(dir,build,ctl())
  expect((await call('dch_health')).instanceId).not.toEqual(health.instanceId)
  await call('dch_list_jobs')
  expect(await call('dch_run_job',{jobId:jobB,revision:revB})).toMatchObject({status:'BLOCKED'})
 }finally{
  svc?.close()
  await Promise.all(clients.map(c=>c.close().catch(()=>{})))
  if(oldHome===undefined)delete process.env.HOME;else process.env.HOME=oldHome
  if(oldLocal===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=oldLocal
  fs.rmSync(root,{recursive:true,force:true})
 }
},45000)

it('real child STDIO works without an app; nothing claims to be connected',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch8stdio-'))
 const c=new Client({name:'connect02-noapp',version:'1'})
 try{
  execFileSync(process.execPath,['scripts/build-connect02.cjs',root],{env:{...process.env,GITHUB_SHA:'b'.repeat(40)}})
  await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(root,'dch-mcp.cjs')],stderr:'pipe'}))
  expect((await c.listTools()).tools).toHaveLength(7)
  expect((await c.callTool({name:'dch_health',arguments:{}})).structuredContent).toMatchObject({status:'DISCONNECTED'})
  expect((await c.callTool({name:'dch_status',arguments:{runId:'../../etc'}})).isError).toBe(true)
  expect((await c.callTool({name:'dch_run_job',arguments:{jobId:'a'.repeat(64),revision:'a'.repeat(40),text:'anything'}})).isError).toBe(true)
 }finally{
  await c.close().catch(()=>{})
  fs.rmSync(root,{recursive:true,force:true})
 }
})
