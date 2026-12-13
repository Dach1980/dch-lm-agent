import type {Spec} from './taskSpec'
const aliases:Record<string,RegExp>={
 'Урок':/^урок /i,'Таблица':/^таблица фактов/i,'Запрос':/^(черновик )?запрос/i,
 'ВК':/^пост (для )?вк/i,'Клип':/^сценарий .*клип/i,'Семья':/^ответ семье/i
}
export function splitSections(text:string,spec:Spec){
 const blocks=new Map<string,string[]>()
 const entries:{list:string[],lines:string[],index:number}[]=[]
 let fence='',active:string[]|undefined
 for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
  const mark=line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
  if(fence){
   if(mark?.startsWith(fence)&&line.trim()===mark)fence=''
   active?.push(line)
   continue
  }
  if(mark)fence=mark
  const heading=line.match(/^ {0,3}#{1,6}\s+(?:\d+[.)]\s*)?(.+?)\s*$/)?.[1]?.replaceAll('**','')
  if(!heading){active?.push(line);continue}
  const name=spec.sections.find(r=>r.name.toLowerCase()===heading.toLowerCase())?.name ??
    spec.sections.find(r=>Object.hasOwn(aliases,r.name)&&aliases[r.name].test(heading))?.name
  active=undefined
  if(!name)continue
  const list=blocks.get(name)??[]
  list.push('')
  blocks.set(name,list)
  active=[]
  // Store lines for this occurrence by reference via a separate entry below.
  entries.push({list,lines:active,index:list.length-1})
 }
 for(const {list,lines,index} of entries)
   list[index]=lines.join('\n').replace(/\n---\s*$/,'').trim()
 return blocks
}
export function continuous(body:string,end:number,minutes:boolean){
 let at=0,n=0
 const time=(a:string,b?:string)=>b===undefined?+a:(+b>=60?NaN:+a*60+ +b)/(minutes?60:1)
 for(const line of body.split('\n')){
  const m=line.replace(/[*_]/g,'').match(/^\s*[-|•]?\s*(?:(?:интервал|мин\.?)\s*)?(\d+)(?::(\d\d))?\s*[-–—]\s*(\d+)(?::(\d\d))?(?![\d:])/i)
  if(!m)continue
  const next=time(m[3],m[4])
  if(time(m[1],m[2])!==at||!(next>at))return false
  at=next;n++
 }
 return n>=2&&at===end
}
export function checkSections(text:string,spec:Spec){
 const parts=splitSections(text,spec),issues:string[]=[],stats:string[]=[]
 for(const r of spec.sections){
  const list=parts.get(r.name)??[],body=list[0]??''
  if(list.length!==1||!body.replace('Учебный пример','').trim()){
    issues.push(r.name+' — нужен один непустой раздел');continue
  }
  if(r.label&&!body.includes('Учебный пример'))issues.push(r.name+' — нет пометки Учебный пример')
  if(r.max){
   const size=Array.from(body).length
   stats.push(r.name+' '+size+'/'+r.max)
   if(size>r.max)issues.push(r.name+' сократи до '+r.max+' знаков')
  }
  const end=r.minutes??r.seconds
  if(end&&!continuous(body,end,!!r.minutes))issues.push(r.name+' — проверь непрерывность интервалов до '+end)
 }
 return {issues,stats}
}
