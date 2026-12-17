import {createHash} from 'node:crypto'
import {connectPrompt,connectResult,connectSources,readConnectJob} from './switch-connect'
import {instance,type Build,type Operation,type Reply} from '../shared/dch-connect02-ipc'
import fixture from './dch-connect02-fixture.json'

export const demoRepo='Dach1980/dch-lm-agent'
export const demoPath='docs/audit/tasks/DCH-CONNECT-01.md'
export const demoBlob='f18b0cb677efa9e90c0c1a182138de4d971b9521'
const fixturePath='src/main/mission.ts'
const gitBlob=(bytes:Buffer)=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
const task=readConnectJob(fixture.task)!
const source='https://github.com/'+demoRepo+'/blob/'+fixture.revision+'/'+fixturePath
const resultData=(text:string)=>JSON.parse(text.split('\n').filter(l=>l.startsWith('    ')).map(l=>l.slice(4)).join('\n'))

export async function selftest():Promise<Reply>{
 const started=Date.now(), b=Buffer.from(fixture.body)
 if(task.id!=='DCH-CONNECT-01'||task.revision!==fixture.revision||fixture.taskBlob!==demoBlob||
    gitBlob(Buffer.from(fixture.task))!==demoBlob||gitBlob(b)!==fixture.blob)throw Error('Fixture integrity')
 // Strict local adapter: use the existing Switch verification path, with no global fetch.
 let reads=0
 const fetcher:typeof fetch=async input=>{
  reads++
  const url=String(input)
  if(url.endsWith('/git/commits/'+fixture.revision))return Response.json({sha:fixture.revision,tree:{sha:fixture.tree}})
  if(url.endsWith('/git/trees/'+fixture.tree+'?recursive=1'))return Response.json({sha:fixture.tree,tree:[{path:fixturePath,type:'blob',mode:'100644',sha:fixture.blob,size:b.length}]})
  if(url.endsWith('/contents/'+fixturePath+'?ref='+fixture.revision))return Response.json({path:fixturePath,type:'file',sha:fixture.blob,encoding:'base64',size:b.length,content:b.toString('base64')})
  throw Error('Fixture only')
 }
 const sources=await connectSources({githubRepo:demoRepo,githubBranch:'fixture'},'',task,async()=>true,AbortSignal.timeout(2000),fetcher)
 if(reads!==3||!connectPrompt(task,sources).includes(fixture.revision))throw Error('Fixture pipeline')
 const s=sources[0], checks=[111,142], quote=(n:number)=>s.lines[n-s.start]
 if(!quote(111).includes('compact')||!quote(142).includes('plan'))throw Error('Fixture line identity')
 const claim=(n:number,q:string)=>({text:'fixture assertion',citations:[{path:s.path,start:n,end:n,quote:q}]})
 const got=resultData(connectResult(JSON.stringify({claims:[...checks.map(n=>claim(n,quote(n))),claim(111,'intentionally false')],limitations:[]}),task,sources,{repo:demoRepo,taskPath:demoPath,taskSha:demoBlob,version:'fixture'}))
 if(got.status!=='PARTIAL'||got.modelClaimsWithMatchedQuotes.length!==2||got.modelLimitationsAndValidation.length!==1)throw Error('Fixture validation')
 return {status:'PASS',kind:'fixture',checks:['pinned_git_blob','exact_lines','false_quote_rejected'],source,lines:checks,durationMs:Date.now()-started}
}

type Run={profile:string;started:number;status:string;result?:Reply}
export function localController(build:Build,profile:()=>string,run:(profile:string)=>Promise<string>,available:()=>boolean){
 const instanceId=instance(),jobs=new Map<string,Run>()
 const caps=['dch_health','dch_selftest','dch_run_demo','dch_status','dch_result']
 return async(op:Operation,id?:string):Promise<Reply>=>{
  if(!available())return {status:'DISCONNECTED',reason:'NO_OPEN_WINDOW'}
  if(op==='dch_health')return {status:'CONNECTED',version:build.version,sha:build.sha,instanceId,capabilities:caps}
  if(op==='dch_selftest')return selftest()
  if(op==='dch_run_demo'){
   const p=profile()
   if(jobs.size>=16||[...jobs.values()].some(j=>j.profile===p||j.status==='RUNNING'))return {status:'BLOCKED',reason:'ATTEMPT_ALREADY_REGISTERED'}
   const runId=instance(),item:Run={profile:p,started:Date.now(),status:'RUNNING'}
   jobs.set(runId,item)
   setImmediate(()=>{
    void run(p).then(text=>{
     const x=resultData(text)
     item.status='DONE'
     item.result={status:String(x.status),source,lines:[109,147],kind:'live-model',durationMs:Date.now()-item.started,runId}
    }).catch(error=>{
     const cancelled=/Отменено|AbortError|aborted/i.test(String(error))
     item.status=cancelled?'CANCELLED':'BLOCKED'
     item.result={status:item.status,reason:cancelled?'OPERATOR_CANCELLED':'LOCAL_SWITCH_PRECONDITION_OR_FAILURE',durationMs:Date.now()-item.started,runId,kind:'live-model'}
    })
   })
   return {status:'STARTED',runId,kind:'live-model'}
  }
  const j=id?jobs.get(id):undefined
  if(!j||j.profile!==profile())return {status:'NOT_FOUND'}
  if(op==='dch_result'&&j.result)return j.result
  return {status:j.status,runId:id,durationMs:j.result?.durationMs??Date.now()-j.started,kind:'live-model'}
 }
}
