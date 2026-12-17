import {createHash} from 'node:crypto'
import {connectPrompt,connectResult,connectSources,readConnectJob} from './switch-connect'
import {instance,operations,type Build,type JobSelection,type Operation,type Reply} from '../shared/dch-connect02-ipc'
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

type Run={profile:string;started:number;status:string;phase:string;revision?:string;model:string;result?:Reply}
type Selection={binding:string;checked:number;jobs:Map<string,string>}
type QueueAccess={
 binding:()=>string;
 model:()=>string;
 list:(profile:string)=>Promise<Reply>;
}
export function localController(build:Build,profile:()=>string,
 run:(profile:string,selection:JobSelection|undefined,stage:(value:string)=>void)=>Promise<Reply>,
 available:()=>boolean,queue?:QueueAccess){
 const instanceId=instance(),jobs=new Map<string,Run>()
 const demoAttempts=new Set<string>()
 let selection:Selection|undefined
 const allowedStages=['QUEUE','APPROVAL','SOURCES','ACP','RESERVATION','MODEL','SAVING','LOCAL_RESULT']
 const exposed=(j:Run,runId?:string):Reply=>({status:j.status,stage:j.phase,revision:j.revision,model:j.model,
   kind:'live-model',sha:build.sha,tokens:'unknown',durationMs:Date.now()-j.started,runId})
 return async(op:Operation,id?:string,selected?:JobSelection):Promise<Reply>=>{
  if(!available())return {status:'DISCONNECTED',reason:'NO_OPEN_WINDOW'}
  if(op==='dch_health')return {status:'CONNECTED',version:build.version,sha:build.sha,instanceId,capabilities:[...operations]}
  if(op==='dch_selftest')return selftest()
  if(op==='dch_list_jobs'){
   if(!queue)return {status:'BLOCKED',reason:'PROFILE_NOT_CONFIGURED'}
   const p=profile(),binding=queue.binding()
   try{
    const list=await queue.list(p)
    if(profile()!==p||queue.binding()!==binding)return {status:'BLOCKED',reason:'PROFILE_CHANGED'}
    if(list.status==='OK'){
     const ready=(list.jobs as Array<JobSelection&{status:string}>).filter(x=>x.status==='READY')
     selection={binding,checked:Date.now(),jobs:new Map(ready.map(x=>[x.jobId,x.revision]))}
    }else if(selection?.binding===binding)selection=undefined
    return list
   }catch{if(selection?.binding===binding)selection=undefined;return {status:'BLOCKED',reason:'QUEUE_UNAVAILABLE'}}
  }
  if(op==='dch_run_demo'||op==='dch_run_job'){
   const p=profile(),isDemo=op==='dch_run_demo'
   if(!isDemo&&(!queue||!selected||!selection||selection.binding!==queue.binding()||
     Date.now()-selection.checked>900000||selection.jobs.get(selected.jobId)!==selected.revision))
     return {status:'BLOCKED',reason:'REFRESH_QUEUE_OR_REVISION_CHANGED'}
   if(jobs.size>=32||[...jobs.values()].some(j=>j.status==='RUNNING')||(isDemo&&demoAttempts.has(p)))
     return {status:'BLOCKED',reason:'ATTEMPT_ALREADY_REGISTERED'}
   if(isDemo)demoAttempts.add(p)
   else selection!.jobs.delete(selected!.jobId)
   const binding=queue?.binding()
   const runId=instance(),item:Run={profile:p,started:Date.now(),status:'RUNNING',phase:'QUEUE',revision:selected?.revision??fixture.revision,model:queue?.model()??'unknown'}
   jobs.set(runId,item)
   setImmediate(()=>{
    void Promise.resolve().then(()=>{
     if(profile()!==p||queue?.binding()!==binding)throw Error('Профиль изменился')
     return run(p,selected,stage=>{if(allowedStages.includes(stage))item.phase=stage})
    }).then(result=>{
     item.status='DONE'
     item.phase='LOCAL_RESULT'
     item.result={...exposed(item,runId),...result}
    }).catch(error=>{
     const message=String(error)
     const cancelled=/Отменено|Остановлено|AbortError|aborted/i.test(message)
     item.status=cancelled?'CANCELLED':'BLOCKED'
     const reason=cancelled?'OPERATOR_CANCELLED':/Профиль|Изменились настройки/i.test(message)?'PROFILE_CHANGED':
      /Версия изменилась|ревизия изменилась/i.test(message)?'REVISION_CHANGED':
      /Повторный запуск|уже взято/i.test(message)?'ATTEMPT_ALREADY_REGISTERED':'LOCAL_SWITCH_PRECONDITION_OR_FAILURE'
     item.result={...exposed(item,runId),reason}
    })
   })
   return {...exposed(item,runId),status:'STARTED'}
  }
  const j=id?jobs.get(id):undefined
  if(!j||j.profile!==profile())return {status:'NOT_FOUND'}
  if(op==='dch_result'&&j.result)return j.result
  return j.result?{...exposed(j,id),model:j.result.model,tokens:j.result.tokens,durationMs:j.result.durationMs}:exposed(j,id)
 }
}
