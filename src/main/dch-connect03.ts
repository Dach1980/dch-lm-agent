import {prepare,scan,ledger} from './switch'
import {readConnectJob,type ConnectJob,type PinnedSource} from './switch-connect'
import {reportText,type GitTarget} from './github'
import {maxToolOutput,type JobSelection,type Reply} from '../shared/dch-connect02-ipc'

export const allowedTask=(p:string)=>/^docs\/(?:audit\/)?tasks\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.md$/.test(p)&&!p.includes('..')
export function sourceReview(body:string):ConnectJob|undefined{
 const task=readConnectJob(body)
 return task?.operation==='source-review'&&task.mode==='report'&&task.sources.every(x=>/\.(?:[cm]?[jt]sx?|py|rs|sql)$/i.test(x.path))?task:undefined
}
export type QueueView=JobSelection&{label:string;purpose:string;status:'READY'|'BLOCKED';reason?:string}
export async function desktopQueue(s:GitTarget,token:string,store:ReturnType<typeof ledger>,guard:()=>void,blocked?:string,fetcher=fetch):Promise<Reply>{
 const signal=AbortSignal.timeout(5500)
 const rows=await scan(s,token,signal,fetcher)
 guard()
 const byName=rows.filter(r=>allowedTask(r.path)).sort((a,b)=>a.path.localeCompare(b.path,'en'))
 const candidates=[...byName.filter(r=>r.state==='Новое'),...byName.filter(r=>r.state!=='Новое')].slice(0,12)
 const jobs:QueueView[]=[]
 let incomplete=false
 for(let i=0;i<candidates.length&&jobs.length<5&&!signal.aborted;i+=4){
  const found=await Promise.all(candidates.slice(i,i+4).map(async row=>{
   try{
    const {body}=await prepare(s,token,row,signal,fetcher)
    const task=sourceReview(body)
    if(!task)return
    reportText(task.id,token,100)
    const reason=row.state!=='Новое'||store.state(row.id)?'ATTEMPT_ALREADY_REGISTERED':blocked
    const leading=task.criterion.split(/[.!?](?:\s|$)/,1)[0].replace(/\s+/g,' ').slice(0,100)
    let purpose='Проверка кода по закреплённым строкам'
    if(leading&&!/[<>{}`\/]|https?:|@/i.test(leading)){
     try{purpose=reportText(leading,token,400)}catch{/* Keep the fixed purpose. */}
    }
    return {jobId:row.id,revision:task.revision,label:task.id,purpose,
     status:reason?'BLOCKED':'READY',...(reason?{reason}:{})} satisfies QueueView
   }catch{incomplete=true;return}
  }))
  for(const entry of found)if(entry&&jobs.length<5)jobs.push(entry)
  guard()
 }
 return {status:'OK',jobs,truncated:incomplete||signal.aborted||jobs.length===5||byName.length>candidates.length}
}

const normalized=(v:string)=>v.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase()
export type Usage={inputTokens:number;outputTokens:number}
export function readUsage(usage:unknown):Usage|undefined{
 if(!usage||typeof usage!=='object')return
 const {inputTokens,outputTokens}=usage as Record<string,unknown>
 if(typeof inputTokens==='number'&&typeof outputTokens==='number'&&Number.isSafeInteger(inputTokens)&&Number.isSafeInteger(outputTokens)&&inputTokens>=0&&outputTokens>=0)return {inputTokens,outputTokens}
}
/** Only verified references and text screened for literal source/secret/path leakage leave the app.
 *  Raw source, raw model limitations and raw errors always stay local. */
export function compactResult(receipt:string,sources:PinnedSource[],m:{repo:string;revision:string;model:string;token:string;apiKey:string;usage?:Usage}):Reply{
 const x=JSON.parse(receipt.split('\n').filter(l=>l.startsWith('    ')).map(l=>l.slice(4)).join('\n'))
 const excerpt=normalized(sources.flatMap(s=>s.lines).join(' '))
 const safeText=(v:string)=>{
  try{reportText(v,m.token,3600);reportText(v,m.apiKey,3600)}catch{return ''}
  if(/[\x00-\x1f\x7f`<>]|https?:\/\/|(?:[A-Za-z]:[\\/]|\\\\|(?:^|\s)[~.]?\/)|(?:sk-[a-zA-Z0-9_-]{12,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]+\.)/i.test(v))return ''
  const cleaned=normalized(v)
  const span=32
  if(sources.some(s=>s.lines.some(l=>{const n=normalized(l);return n.length>=10&&cleaned.includes(n)})))return ''
  for(let i=0;i+span<=cleaned.length;i++)if(excerpt.includes(cleaned.slice(i,i+span)))return ''
  return v.slice(0,250)
 }
 const status=['QUOTES_VERIFIED','PARTIAL','UNVERIFIED'].includes(x.status)?x.status:'UNVERIFIED'
 const visible:Reply={status,revision:m.revision,model:safeText(m.model)||'unknown',tokens:m.usage??'unknown',
  summary:[],limitations:['Проверено совпадение цитат, не истинность вывода. Испытания не выполнялись.']}
 const notes=visible.limitations as string[]
 const legacyCount=x.modelLimitationsAndValidation?.length??0
 const evidence={matched:x.modelClaimsWithMatchedQuotes.length,modelLimitations:x.modelLimitations?.length??0,
   rejected:x.rejectedClaims?.length??0,hiddenText:0,omittedLinks:0,omittedClaims:0,
   reasons:[...new Set<string>([...(x.validationCodes??[]),...(x.rejectedClaims??[]).map((c:{reason:string})=>c.reason)])]}
 visible.evidence=evidence
 if(evidence.modelLimitations||evidence.rejected||evidence.reasons.length||legacyCount)
  notes.push('Подробности проверки и ограничения модели в локальном отчёте.')
 const entries=visible.summary as {text:string;references:string[]}[]
 const candidates=x.modelClaimsWithMatchedQuotes.map((claim:{modelClaim:string;references:{path:string;start:number;end:number}[]})=>{
  const screened=safeText(claim.modelClaim)
  if(!screened)evidence.hiddenText++
  const references=claim.references.filter(c=>sources.some(s=>s.path===c.path&&s.start<=c.start&&c.end<=s.end&&c.start<=c.end))
   .map(c=>'https://github.com/'+m.repo+'/blob/'+m.revision+'/'+c.path+'#L'+c.start+'-L'+c.end)
  return {text:screened||'Точная цитата подтверждена; формулировка в локальном отчёте.',references,linkCount:claim.references.length}
 })
 for(const c of candidates){
  const references=c.references.slice(0,2)
  if(references.length){
   entries.push({text:c.text,references})
   if(JSON.stringify(visible).length<=maxToolOutput-340){evidence.omittedLinks+=c.linkCount-references.length;continue}
   entries.pop()
  }
  evidence.omittedClaims++
  evidence.omittedLinks+=c.linkCount
 }
 return visible
}
