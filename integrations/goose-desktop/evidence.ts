import MiniSearch from 'minisearch'
import {projectLink,projectGitHubError,request,target} from '../../src/main/github'
import {snapshotHead,snapshotTree,snapshotBlob,type BlobEntry} from '../../src/main/github-snapshot'
import {projectIndexOptions,rankProject,term,tokenize} from '../../src/main/project-retrieval'

const MAX_FILE=180_000,MAX_FILES=12,MAX_TEXT=7800
export type PublicGrant={repo:string;branch:string;revision:string;tree:string}
const valid=(s:string)=>s.length<=380&&!/[\x00-\x1f:\\]/u.test(s)&&s.split('/').every(x=>x&&!x.startsWith('.'))
const textFile=(p:string)=>valid(p)&&/\.(?:md|txt|rst|adoc)$/i.test(p)&&!/(?:^|[\/._-])(?:secrets?|credentials?|private[-_]?key)(?:[\/._-]|$)/i.test(p)&&!/^docs\/audit\/reports\/project-report-/i.test(p)
const checklist=(p:string)=>/(?:checklist|status|statusboard|реестр)/iu.test(p)
const proposal=(p:string)=>/(?:^|\/)(?:tasks?|plans?|proposals?)\//i.test(p)
const readme=(p:string)=>/^readme(?:\.[a-z-]+)?\.md$/i.test(p)
export const pickedScope=(files:BlobEntry[],goal:string)=>[...(goal.replace(/https?:\/\/\S+/gi,'').match(/[a-z0-9_-]+(?:\/[a-z0-9_-]+)+/gi)??[])]
 .filter(p=>valid(p)&&files.some(f=>f.path.toLowerCase().startsWith(p.toLowerCase()+'/'))).sort((a,b)=>b.length-a.length)[0]
const blobUrl=(repo:string,sha:string,p:string,start:number,end:number)=>'https://github.com/'+repo+'/blob/'+sha+'/'+p.split('/').map(encodeURIComponent).join('/')+'#L'+start+(end>start?'-L'+end:'')
const searchWords=(s:string)=>s.replace(/https?:\/\/\S+/gi,'').replace(/[/_.-]+/g,' ')
function ranked<T extends {id:string;name:string;body:string}>(docs:T[],q:string){
 const idx=new MiniSearch<T>(projectIndexOptions);idx.addAll(docs)
 return rankProject(idx,docs,q).ids.map(id=>docs.find(d=>d.id===id)!).filter(Boolean)
}

// The trusted caller may invoke this only after named-repository consent.
// No auto-selection of credentials or fallback to another host.
export async function grantPublic(url:string,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<PublicGrant>{
 try{
  const link=projectLink(url),base=target({githubRepo:link.repo,githubBranch:link.branch??'main'})
  const data=await request(base,'',signal,undefined,fetcher)
  if(data?.private!==false||typeof data.full_name!=='string'||data.full_name.toLowerCase()!==link.repo.toLowerCase()||
   typeof (link.branch??data.default_branch)!=='string')throw Error('Репозиторий не подтверждён как публичный.')
  const branch:string=link.branch??data.default_branch
  const head=await snapshotHead({githubRepo:data.full_name,githubBranch:branch},'',signal,fetcher)
  return {repo:data.full_name,branch,revision:head.rev,tree:head.tree}
 }catch(error){return projectGitHubError(error)}
}

const fileHint=(goal:string)=>[...(goal.replace(/https?:\/\/\S+/gi,'').match(/[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*\.(?:md|txt|rst|adoc)\b/gi)??[])][0]
export const directoryHint=(goal:string)=>{
 const file=fileHint(goal)
 const folder=file?.includes('/')?file.slice(0,file.lastIndexOf('/')):undefined
 if(folder&&valid(folder))return folder
 return [...(goal.replace(/https?:\/\/\S+/gi,'').match(/[a-z0-9_-]+(?:\/[a-z0-9_-]+)+(?![a-z0-9_.-])/gi)??[])]
  .filter(valid).sort((a,b)=>b.length-a.length)[0]
}
export async function collectEvidence(g:PublicGrant,goal:string,signal:AbortSignal,fetcher:typeof fetch=fetch,bound?:{directory:string}){
 if(!/^[a-f0-9]{40}$/.test(g.revision)||!/^[a-f0-9]{40}$/.test(g.tree))throw Error('Нет закреплённой ревизии.')
 const head={rev:g.revision,tree:g.tree,base:target({githubRepo:g.repo,githubBranch:g.branch})}
 const tree=(await snapshotTree(head,'',signal,fetcher)).filter(f=>f.size<=MAX_FILE&&textFile(f.path))
 const explicit=fileHint(goal)?.toLowerCase()
 const scope=bound ? bound.directory||undefined : pickedScope(tree,goal)
 const allowed=tree.filter(f=>!scope||readme(f.path)||f.path.toLowerCase().startsWith(scope.toLowerCase()+'/'))
 const q=searchWords(goal)
 const byName=ranked(allowed.map(row=>({id:row.path,name:searchWords(row.path),body:'',row})),q).map(x=>x.row)
 const exactPaths=explicit?allowed.filter(x=>x.path.toLowerCase()===explicit):[]
 const exact=exactPaths.length||!explicit||explicit.includes('/')?exactPaths:allowed.filter(x=>x.path.split('/').at(-1)?.toLowerCase()===explicit)
 const empty=(unavailable:string[]=[])=>({repo:g.repo,branch:g.branch,revision:g.revision,scope,read:[] as string[],unavailable,omitted:allowed.length,sources:[] as {id:string;path:string;kind:string;start:number;end:number;text:string;url:string}[]})
 if(explicit&&exact.length!==1)return empty()
 const order=new Map<string,BlobEntry>()
 const add=(xs:BlobEntry[])=>{for(const x of xs)if(order.size<MAX_FILES)order.set(x.path,x)}
 if(explicit)add(exact)
 else {
 add(allowed.filter(x=>readme(x.path)).slice(0,1))
 add(byName.filter(x=>!proposal(x.path)).slice(0,4))
 if(scope)add(allowed.filter(x=>checklist(x.path)).slice(0,1))
 add(byName.filter(x=>proposal(x.path)).slice(0,2))
 add(byName)
 if(scope)add(allowed)
 }
 if(order.size===0)return empty()
 const candidates:{id:string;name:string;body:string;path:string;kind:string;start:number;end:number}[]=[]
 const read:string[]=[],unavailable:string[]=[]
 const documents=await Promise.all([...order.values()].map(async e=>{
  signal.throwIfAborted()
  try{return [e,new TextDecoder('utf-8',{fatal:true}).decode(await snapshotBlob(head,e,MAX_FILE,'',signal,fetcher))] as const}
  catch(err){if(signal.aborted)throw err;return [e,null] as const}
 }))
 for(const [e,text] of documents){
  if(text===null){unavailable.push(e.path);continue}
  if(!text.trim()||text.includes('\x00')||text.includes('<!-- DCH_PROJECT_REPORT_V1 -->'))continue
  read.push(e.path)
  const lines=text.replace(/\r\n?/g,'\n').split('\n')
  for(let i=0;i<lines.length&&candidates.length<1600;){
   const start=i
   while(i<lines.length&&i<start+8&&lines.slice(start,i+1).join('\n').length<=1100)i++
   if(i===start){i++;continue}
   const body=lines.slice(start,i).join('\n')
   if(body.trim())candidates.push({id:e.path+'#'+(start+1),path:e.path,name:searchWords(e.path),body,kind:proposal(e.path)?'TASK_NOT_RESULT':checklist(e.path)?'REGISTER':readme(e.path)?'OVERVIEW':/(?:result|execution|dynamic|отчет|испыт)/iu.test(e.path)?'RESULT_CANDIDATE':'DOCUMENT',start:start+1,end:i})
  }
 }
 if(!candidates.length)return empty(unavailable)
 const selected:typeof candidates=[]
 let budget=MAX_TEXT
 const include=(x:(typeof candidates)[number])=>{
  if(selected.some(e=>e.id===x.id)||budget<x.body.length+230)return
  budget-=x.body.length+230;selected.push(x)
 }
 const best=ranked(candidates,q)
 if(!best.length&&!explicit)return empty(unavailable)
 const terms=new Set(tokenize(q).map(term).filter(Boolean))
 const score=(s:string)=>new Set(tokenize(s).map(term).filter(w=>terms.has(w))).size
 const evidenceWeight=(x:(typeof candidates)[number])=>score(x.body)+(x.kind==='RESULT_CANDIDATE'?
  (/(?:actual output|фактический результат|tests?\s+\d.{0,60}pass\s+\d|тестов\s+\d.{0,60}прошло\s+\d)/iu.test(x.body)?12:
   /(?:exit [0-9]|реальный результат|испытан.*(?:PASS|FAIL))/iu.test(x.body)?3:0):0)
 const bySnippet=(a:(typeof candidates)[number],b:(typeof candidates)[number])=>evidenceWeight(b)-evidenceWeight(a)||a.start-b.start
 const bestForFile=(p:string)=>candidates.filter(x=>x.path===p).sort(bySnippet)[0]
 const anchors=[...new Set(byName.map(x=>x.path))].sort((a,b)=>score(searchWords(b))-score(searchWords(a)))
 if(explicit)for(const x of (best.length?best:candidates).slice(0,6))include(x)
 else for(const kind of ['RESULT_CANDIDATE','REGISTER','TASK_NOT_RESULT','OVERVIEW']){
  const paths=kind==='RESULT_CANDIDATE'||kind==='TASK_NOT_RESULT'?anchors:read
  for(const p of paths.filter(p=>bestForFile(p)?.kind===kind).slice(0,kind==='RESULT_CANDIDATE'||kind==='TASK_NOT_RESULT'?2:1)){
   const x=bestForFile(p);if(x)include(x)
  }
 }
 for(const x of best)if(selected.filter(y=>y.path===x.path).length<2)include(x)
 return {repo:g.repo,branch:g.branch,revision:g.revision,scope,read,unavailable,
  omitted:Math.max(0,allowed.length-read.length-unavailable.length),
  sources:selected.map(x=>({id:x.id,path:x.path,kind:x.kind,start:x.start,end:x.end,text:x.body,url:blobUrl(g.repo,g.revision,x.path,x.start,x.end)}))}
}
export type EvidenceBundle=Awaited<ReturnType<typeof collectEvidence>>
