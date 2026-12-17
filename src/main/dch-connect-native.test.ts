import {it,expect} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createServer} from 'node:http'
import {execFileSync} from 'node:child_process'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {serveLocal} from '../shared/dch-connect02-ipc'
import {localController,demoRepo} from './dch-connect02'
import {SwitchFailure} from './switch-failure'
import {executeNativeReview,nativeReviewBase} from './llm'
import {ledger,queue,reserveSwitchAttempt} from './switch'
import {compactResult,sourceReview} from './dch-connect03'
import {connectPrompt,connectResult} from './switch-connect'
import fixture from './dch-connect02-fixture.json'
const job=sourceReview(fixture.task)!
const eligible={baseUrl:'http://127.0.0.1:1235/v1',model:'test-qwen',apiKey:''}
it('pins Native to numeric loopback and rejects credentials, LAN, non-HTTP, or alternate paths',()=>{
 expect(nativeReviewBase(eligible)).toBe(eligible.baseUrl)
 expect(nativeReviewBase({...eligible,baseUrl:'http://localhost:1235'})).toBe(eligible.baseUrl)
 for(const baseUrl of ['https://127.0.0.1:1235/v1','http://192.168.1.1:1235/v1','http://127.0.0.1@outside/v1','http://127.0.0.1:1235/v1?x=1','http://2130706433/v1','http://127.0.0.1/tools'])
  expect(()=>nativeReviewBase({...eligible,baseUrl})).toThrow()
})
it('Native constructs only fixed role and one approved task; failed approval never creates a POST',async()=>{
 const signal=AbortSignal.timeout(2000)
 let posts=0
 const fetcher:typeof fetch=async(url,o)=>{
  expect(o?.redirect).toBe('error')
  if(String(url).endsWith('/models'))return Response.json({data:[{id:eligible.model}]})
  posts++
  const body=JSON.parse(String(o?.body))
  expect(Object.keys(body).sort()).toEqual(['max_tokens','messages','model','stream','temperature'])
  expect(body.messages.map((x:{role:string})=>x.role)).toEqual(['system','user'])
  expect(body.messages[1].content).toBe('approved')
  return Response.json({model:eligible.model,choices:[{finish_reason:'stop',message:{role:'assistant',content:'output'}}]})
 }
 const profile={...eligible,systemPrompt:'do not send',researchMode:true}
 await expect(executeNativeReview(profile,'p','approved',signal,async()=>{throw new SwitchFailure('OPERATOR_CANCELLED','stop')},()=>{},fetcher)).rejects.toMatchObject({code:'OPERATOR_CANCELLED'})
 expect(posts).toBe(0)
 await expect(executeNativeReview(profile,'p','approved',signal,async()=>{},()=>{},fetcher)).resolves.toMatchObject({text:'output',model:eligible.model})
 expect(posts).toBe(1)
})
it.skipIf(process.env.DCH_TEST_NO_SOCKET==='1')('real MCP STDIO and loopback HTTP: Native reservation, one POST, redirect, empty, break and citations',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-native-')),oldHome=process.env.HOME,oldLocal=process.env.LOCALAPPDATA
 process.env.HOME=root;process.env.LOCALAPPDATA=root
 const pair=path.join(root,'native pair Ю');fs.mkdirSync(pair)
 const sha='a'.repeat(40),build={sha,version:'4.0.0-alpha.3.2'}
 const target={githubRepo:demoRepo,githubBranch:'work'}
 const kinds=['cancel','ok','redirect','empty','break','goose','blocked-native']
 const rows=queue(kinds.filter(x=>x!=='blocked-native').map((x,i)=>({path:'docs/audit/tasks/'+x+'.md',type:'blob',sha:String(i+1).repeat(40)})))
 const rowFor=(x:string)=>rows.find(r=>r.path.endsWith('/'+(x==='blocked-native'?'goose':x==='blocked-goose'?'ok':x)+'.md'))!
 const store=ledger(root,target)
 const source={path:'src/main/mission.ts',sha:fixture.blob,start:111,end:111,lines:['exact remembered fixture citation']}
 const good={path:source.path,start:111,end:111,quote:source.lines[0]}
 const content=JSON.stringify({claims:[{text:'Подпись ограничена',citations:[good]},{text:'Ложный вывод исключается',citations:[{...good,quote:'not present'}]}],limitations:[]})
 let kind='cancel',posts=0,tripwire=0,puts=0,goose=0
 const server=createServer(async(req,res)=>{
  if(req.url==='/v1/models'&&req.method==='GET'){res.end(JSON.stringify({data:[{id:eligible.model}]}));return}
  if(req.url==='/tripwire'){tripwire++;res.end('{}');return}
  if(req.url!=='/v1/chat/completions'||req.method!=='POST'){res.writeHead(404).end();return}
  posts++
  for await(const _ of req){/* only count requests */}
  if(kind==='redirect'){res.writeHead(307,{Location:'/tripwire'}).end();return}
  if(kind==='break'){res.writeHead(200,{'Content-Length':20000});res.write('{');res.socket!.destroy();return}
  res.end(JSON.stringify({model:eligible.model,usage:{prompt_tokens:20,completion_tokens:10},choices:[{finish_reason:'stop',message:{role:'assistant',content:kind==='empty'?'':content}}]}))
 })
 let svc:Awaited<ReturnType<typeof serveLocal>>|undefined
 const c=new Client({name:'connect-native-test',version:'1'})
 try{
  await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
  const port=(server.address() as {port:number}).port,s={...eligible,baseUrl:'http://127.0.0.1:'+port+'/v1'}
  execFileSync(process.execPath,['scripts/build-connect02.cjs',pair],{env:{...process.env,GITHUB_SHA:sha}})
  await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(pair,'dch-mcp.cjs')],stderr:'pipe'}))
  svc=await serveLocal(pair,build,localController(build,()=>'default',async(p,selected,stage,choose)=>{
   const row=rows.find(x=>x.id===selected?.jobId)!
   const signal=AbortSignal.timeout(10000),prompt=connectPrompt(job,[source])
   const reserve=()=>reserveSwitchAttempt(target,'',row,store,prompt.length,signal,()=>{},()=>{},async()=>{
    puts++;return Response.json({content:{path:row.claim},commit:{sha:'b'.repeat(40)}},{status:201})
   })
   if(kind==='goose'||kind==='blocked-goose'){choose('GOOSE_ACP');await reserve();goose++;return {status:'TEST_GOOSE_MARKED'}}
   choose('DCH_NATIVE')
   const out=await executeNativeReview(s,p,prompt,signal,async()=>{
    if(kind==='cancel')throw new SwitchFailure('OPERATOR_CANCELLED','not approved')
    await reserve()
   },()=>stage('MODEL'))
   const saved=connectResult(out.text,job,[source],{repo:target.githubRepo,taskPath:row.path,taskSha:row.sha,version:build.version})
   store.save(row.id,saved)
   return compactResult(saved,[source],{repo:demoRepo,revision:job.revision,model:out.model,token:'',apiKey:'',usage:out.usage})
  },()=>true,{binding:()=>'default',model:()=>eligible.model,list:async()=>({status:'OK',jobs:[{jobId:rowFor(kind).id,revision:job.revision,status:'READY'}]})}))
  const call=async(name:string,args:Record<string,string>={})=>(await c.callTool({name,arguments:args})).structuredContent as Record<string,unknown>
  async function testCase(k:string,status:string,reason?:string){
   kind=k;await call('dch_list_jobs')
   const run=await call('dch_run_job',{jobId:rowFor(kind).id,revision:job.revision})
   expect(run.status).toBe('STARTED')
   const read=()=>call('dch_result',{runId:String(run.runId)})
   await expect.poll(read,{timeout:8000}).toMatchObject({status,...(reason?{reason}:{})})
   return read()
  }
  await testCase('cancel','CANCELLED','OPERATOR_CANCELLED')
  expect([posts,puts,store.usage().count]).toEqual([0,0,0])
  const result=await testCase('ok','PARTIAL')
  expect(result).toMatchObject({engine:'DCH_NATIVE',model:eligible.model,tokens:{inputTokens:20,outputTokens:10}})
  expect(JSON.stringify(result)).toContain('#L111-L111')
  expect(JSON.stringify(result)).not.toContain('Ложный вывод')
  expect([posts,puts,goose]).toEqual([1,1,0])
  await testCase('redirect','BLOCKED','NATIVE_HTTP_FAILED');expect([posts,tripwire]).toEqual([2,0])
  await testCase('empty','BLOCKED','NATIVE_EMPTY_RESULT');expect(posts).toBe(3)
  await testCase('break','BLOCKED','NATIVE_HTTP_FAILED');expect(posts).toBe(4)
  // Daily ceiling is five completed reservations; the same durable row cannot cross from Goose to Native.
  await testCase('goose','TEST_GOOSE_MARKED')
  await testCase('blocked-native','BLOCKED','ATTEMPT_ALREADY_REGISTERED')
  await testCase('blocked-goose','BLOCKED','ATTEMPT_ALREADY_REGISTERED')
  expect([posts,puts,goose,store.usage().count]).toEqual([4,5,1,5])
 }finally{
  svc?.close();await c.close().catch(()=>{});server.closeAllConnections();server.close()
  if(oldHome===undefined)delete process.env.HOME;else process.env.HOME=oldHome
  if(oldLocal===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=oldLocal
  fs.rmSync(root,{recursive:true,force:true})
 }
},90000)
