import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {DCH_REPORT_MARKER} from '../shared/project-report'
import type {EvidenceClaim,Fragment} from './local-job-evidence'
import type {DeliveryKind} from '../shared/project-report'

export type ReportDraft={
 id:string;revision:string;createdAt:string;goal:string;answer:string;status:'DONE'|'PARTIAL';
 model:string;sourceDestination?:string;requests?:number;durationMs?:number;usage?:{inputTokens:number;outputTokens:number};
 evidence:EvidenceClaim[];sources:Fragment[];warnings:string[];reason?:string
}
export type ProjectReport=ReportDraft&{schema:1;projectId:string;projectTitle:string;build:{sha:string;version:string;builtAt?:string}}
const idOK=(id:string)=>typeof id==='string'&&/^10[a-f0-9]{30}$/.test(id)
const hex=(text:string)=>createHash('sha256').update(text).digest('hex')
const safeLine=(s:string)=>s.replace(/[\x00-\x1f\x7f]/g,' ').trim()
export function localReports(root:string,projectId:string,allowed:()=>boolean){
 const dir=path.join(root,'reports12')
 const location=(id:string)=>{
  if(!idOK(id)||!allowed())throw Error('REPORT_ACCESS_DENIED')
  return path.join(dir,id+'.json')
 }
 function read(id:string):ProjectReport|undefined{
  const file=location(id)
  try{
   const stat=fs.lstatSync(file)
   if(!stat.isFile()||stat.isSymbolicLink()||stat.size>1024*1024)throw Error('REPORT_FILE_INVALID')
   const value=JSON.parse(fs.readFileSync(file,'utf8')) as ProjectReport
   if(value.schema!==1||value.id!==id||value.projectId!==projectId||
      !['DONE','PARTIAL'].includes(value.status)||typeof value.answer!=='string'||
      !Array.isArray(value.sources)||!Array.isArray(value.evidence)||!Array.isArray(value.warnings))throw Error('REPORT_FILE_INVALID')
   return value
  }catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return;throw e}
 }
 function save(draft:ReportDraft,title:string,build:ProjectReport['build']){
  const file=location(draft.id)
  const prior=read(draft.id)
  if(prior){
   if(prior.revision!==draft.revision||prior.answer!==draft.answer)throw Error('REPORT_REVISION_CONFLICT')
   return prior
  }
  const value:ProjectReport={schema:1,projectId,projectTitle:safeLine(title),build,...draft}
  const out=JSON.stringify(value)
  if(Buffer.byteLength(out)>1024*1024)throw Error('REPORT_SIZE_LIMIT')
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const staged=path.join(dir,randomUUID()+'.tmp')
  try{
   fs.writeFileSync(staged,out,{encoding:'utf8',mode:0o600,flag:'wx',flush:true})
   if(!allowed())throw Error('REPORT_ACCESS_DENIED')
   try{fs.linkSync(staged,file)}catch(e){
    if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e
    const saved=read(draft.id)
    if(saved?.revision!==draft.revision||saved.answer!==draft.answer)throw Error('REPORT_REVISION_CONFLICT')
    return saved
   }
   return value
  }finally{fs.rmSync(staged,{force:true})}
 }
 return {read,save}
}
const statusText=(x:ProjectReport)=>x.status==='PARTIAL'?'Частичный результат':'Завершён локально, требуется проверка человеком'
function sourceLabel(s:Fragment){
 const p=s.locator
 if(!p)return 'Позиция '+(s.start+1)
 const where=p.kind==='lines'?'строки '+p.start+'–'+(p.end??p.start):p.kind==='page'?'страница '+p.start:
  p.kind==='paragraphs'?'абзац '+p.start:'лист «'+p.sheet+'», '+p.cell
 return [p.sourceTitle,p.path,where,p.section,'ревизия '+p.revision].filter((v):v is string=>!!v).map(safeLine).join(' · ')
}
const literal=(s:string)=>s.replace(/[<>&]/g,x=>x==='<'?'&lt;':x==='>'?'&gt;':'&amp;')
const qualified=(c:EvidenceClaim)=>c.kind==='UNKNOWN'?'Не установлено':c.kind==='CONDITIONAL'?'Условный расчёт':c.kind==='RECOMMENDATION'?'Рекомендация':'Тезис по материалам'
export function reportMarkdown(r:ProjectReport){
 const out=[DCH_REPORT_MARKER,'# Локальный отчёт','',
  '**Проект:** '+literal(r.projectTitle),'**Задача:** '+literal(safeLine(r.goal)),'**Статус:** '+statusText(r),'',r.answer.trim(),'',
  '## Источники и проверяемые утверждения','']
 if(r.evidence.length)for(const claim of r.evidence){
  out.push('- **'+qualified(claim)+'**: '+literal(safeLine(claim.statement))+
   (claim.assumptions?' Условия: '+literal(safeLine(claim.assumptions))+'.':'')+
   (claim.sources.length?' Источники: '+claim.sources.map(s=>s.id).join(', ')+'.':''))
 }
 if(r.sources.length)for(const s of r.sources){
  out.push('','### '+s.id+' · '+literal(sourceLabel(s)),...(s.text.split(/\r?\n/).map(line=>'> '+literal(line))))
  if(s.locator?.url&&/^https:\/\/github\.com\//.test(s.locator.url))out.push('','[Открыть закреплённый источник]('+s.locator.url.replace(/[()]/g,ch=>encodeURIComponent(ch))+')')
 }
 if(!r.sources.length)out.push('Подтверждающие фрагменты отсутствуют.')
 out.push('','## Ограничения','',
  'Смысл выводов не проверен независимо. Наличие ссылки подтверждает принадлежность фрагмента, а не истинность вывода.',
  ...(r.warnings.map(x=>'- '+literal(safeLine(x)))),'','## Версия и расход','',
  '- ID: '+r.id,'- Дата UTC: '+r.createdAt,'- Ревизия задания: '+r.revision,
  '- Версия: '+r.build.version,'- SHA приложения: '+r.build.sha,'- Модель: '+r.model,
  '- Запросов: '+(r.requests??'не измерялось'),'- Длительность: '+(r.durationMs===undefined?'не измерялась':r.durationMs+' мс'),
  '- Токены: '+(r.usage?r.usage.inputTokens+' входных, '+r.usage.outputTokens+' выходных':'неизвестно'))
 if(r.reason)out.push('- Код ограничения: '+r.reason)
 return out.join('\n')+'\n'
}

// Work on the whole path, before URL/credential replacements can erase its prefix.
// A space is legal inside a path. Never redact just the first word of a candidate.
function hideLocalPaths(text:string){
 const quotes:Record<string,string>={'"':'"',"'":"'",'«':'»','“':'”','‘':'’','\x60':'\x60','<':'>'}
 const ambiguous=()=>{throw Error('Публикация заблокирована: не удалось определить границы локального пути. Уберите путь из материала или заключите его в кавычки. Локальный отчёт не изменён.')}
 return text.split(/(\r?\n)/).map(line=>{
  const start=/(?<![\p{L}\p{N}_])(?:[a-z]:[\\/]|file:\/{2}(?:\/?[a-z]:[\\/])?|smb:\/{2})|\\\\|(?<![:\p{L}\p{N}_/])\/\/(?=[^/\s])|(?<![:\p{L}\p{N}_/])\/(?:home|Users|mnt|var|tmp|workspace)\//giu
  let out='',cursor=0
  for(let m=start.exec(line);m;m=start.exec(line)){
   const from=m.index,after=start.lastIndex,closer=quotes[line[from-1]]
   let to=after
   if(closer){
    to=line.indexOf(closer,after)
    while(to>=0&&line[to+1]&&!/[\s.,!?;:|)\]}]/u.test(line[to+1]))to=line.indexOf(closer,to+1)
    if(to<0)ambiguous()
   }else{
    // Pipe and tab are not legal in Windows names and delimit table cells.
    // Other punctuation can occur in a name: do not split at commas or spaces.
    const edge=line.slice(after).search(/[|\t]/)
    const segment=line.slice(after,edge<0?undefined:after+edge).trimEnd()
    const candidate=segment.replace(/[.,!?;:)\]}]+$/u,'')
    if(/[<>"«»“”‘’\x60]/u.test(candidate)||/[\p{L}]:[\\/]/u.test(candidate)||
       /(?:\.[\p{L}\p{M}\p{N}_-]+)[,.!?;:]?\s+\S/u.test(candidate)||
       (/\s/u.test(candidate)&&!/(?:[\\/]|[^\s.]\.[\p{L}\p{M}\p{N}_-]+)$/u.test(candidate)))ambiguous()
    to=after+candidate.length
   }
   out+=line.slice(cursor,from)+'[путь скрыт]'
   cursor=to
   start.lastIndex=to
  }
  return out+line.slice(cursor)
 }).join('')
}
// No raw paths, source URLs, attachment macros or credentials can enter a remote preview.
function redact(s:string,knownSecrets:string[]){
 let out=hideLocalPaths(s.replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,''))
 for(const x of knownSecrets.filter(x=>x&&x.length>=4))out=out.split(x).join('[скрыто]')
 out=out.replace(/-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/gi,'[ключ скрыт]')
  .replace(/-----BEGIN [^-]+-----[\s\S]*$/gi,'[ключ скрыт]')
  .replace(/\b(?:github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9_]+|sk-[A-Za-z0-9_-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{9,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g,'[секрет скрыт]')
  .replace(/\bBearer\s+[^\s,;]+/gi,'[секрет скрыт]')
  .replace(/(?:password|passwd|secret|token|api[ _-]?key|authorization|пароль|токен|секрет|ключ[ _-]?api)["']?\s*[:=]\s*[^\r\n]+/giu,'[учётные данные скрыты]')
  .replace(/!\[([^\]]*)\]\([^\n]*?\)/g,'[изображение скрыто]')
  .replace(/\[([^\]\n]+)\]\([^\n]*?\)/g,'$1')
  .replace(/(?:https?:\/\/|ftp:\/\/|file:\/\/|smb:\/\/|mailto:|www\.)[^\s<>"'\]]+/gi,'[ссылка скрыта]')
  .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'[адрес скрыт]')
 return literal(out)
}
export function cleanReport(r:ProjectReport,kind:DeliveryKind,secrets:string[]){
 const clean=(s:string)=>redact(s,secrets)
 const out=[DCH_REPORT_MARKER]
 if(kind==='blind'){
  if(!r.sources.length)throw Error('REVIEW_SOURCES_MISSING')
  out.push('# Материалы для независимой проверки','',
   'Сопоставьте первичные фрагменты. Отдельно отметьте подтверждённое, расхождения и сведения, которых не хватает. Для каждого замечания укажите номер источника.','')
 }else{
  out.push('# Очищенный отчёт DCH','','Статус: '+statusText(r),'',clean(r.answer),'',
   'Смысл выводов требует независимой проверки. Ниже только очищенные фрагменты.','')
 }
 for(const [i,s] of r.sources.entries())out.push('## Источник '+(i+1),'',...clean(s.text).split(/\r?\n/).map(line=>'> '+line),'')
 const body=out.join('\n')+'\n'
 if(Buffer.byteLength(body)>160_000)throw Error('REPORT_PUBLISH_SIZE_LIMIT')
 // Short token-like fragments are not replaced globally to avoid corrupting unrelated prose.
 if(secrets.some(x=>x.length>=4&&body.includes(x)))throw Error('REPORT_SECRET_DETECTED')
 const digest=hex(body)
 return {kind,body,digest,path:'docs/audit/reports/project-report-'+r.id+'-'+kind+'-'+digest.slice(0,24)+'.md'}
}
