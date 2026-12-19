import type {Fragment} from '../../src/main/local-job-evidence'

const fields=['tests','pass','fail','skipped'] as const
type Field=(typeof fields)[number]
type Counts=Record<Field,number>
const labels:Record<Field,string>={tests:'тесты',pass:'прошли',fail:'не прошли',skipped:'пропущены'}
function sourceCounts(text:string){
 const entries:Counts[]=[]
 // Also accept a complete contiguous summary embedded in a line (e.g. a
 // Markdown audit quoting a runner). Do not combine disconnected counters.
 const inline=/\btests\s*[:=]?\s*(\d{1,8})\s*[,;|]\s*pass\s*[:=]?\s*(\d{1,8})\s*[,;|]\s*fail\s*[:=]?\s*(\d{1,8})\s*[,;|]\s*skipped\s*[:=]?\s*(\d{1,8})\b/gi
 for(const m of text.matchAll(inline))
  entries.push({tests:Number(m[1]),pass:Number(m[2]),fail:Number(m[3]),skipped:Number(m[4])})
 for(const m of text.matchAll(/(?:^|\n)(?:[#>\s]*)(tests|pass|fail|skipped)\s*[:=]?\s*(\d{1,8})\s*(?=\r?\n|$)/gi)){
  const key=m[1].toLowerCase() as Field
  const last=entries.at(-1)
  if(key==='tests')entries.push({tests:Number(m[2]),pass:-1,fail:-1,skipped:-1})
  else if(last){last[key]=last[key]===-1?Number(m[2]):-2}
 }
 return entries.filter(row=>fields.every(f=>row[f]>=0)&&row.pass+row.fail+row.skipped<=row.tests)
}
export function contradictingTestCounts(answer:string,sources:Fragment[]):string[]{
 const result=new Set<string>()
 for(const original of answer.split(/\r?\n/)){
  const line=original.replace(/\*\*|__|\x60/g,'')
  const cited=sources.filter(src=>line.includes('['+src.id+']')||(src.locator?.url&&line.includes(src.locator.url)))
  if(cited.length!==1)continue
  const rows=sourceCounts(cited[0].text)
  if(rows.length!==1)continue
  const row=rows[0]
  const compare=(f:Field,n:number)=>{if(row[f]!==n)result.add('Счётчик «'+labels[f]+'»: в ответе '+n+', в источнике ['+cited[0].id+'] '+row[f]+'.')}
  for(const match of line.matchAll(/\b(tests|pass|fail|skipped)\s*[:=]?\s*(\d{1,8})\b/gi))
   compare(match[1].toLowerCase() as Field,Number(match[2]))
  for(const match of line.matchAll(/(\d{1,8})\s+(?:из|of)\s+(\d{1,8})\s+(пропущ[а-яё]*|прош[а-яё]*|не\s+прош[а-яё]*|skipped|passed|failed)(?![a-zа-яё])/giu)){
   const word=match[3].toLowerCase()
   compare('tests',Number(match[2]))
   compare(word.startsWith('проп')||word==='skipped'?'skipped':word.startsWith('не')||word==='failed'?'fail':'pass',Number(match[1]))
  }
 }
 return [...result].slice(0,12)
}
