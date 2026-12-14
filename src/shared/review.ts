import {z} from 'zod'
import {zodToJsonSchema} from 'zod-to-json-schema'
import {marked} from 'marked'
import {splitSections} from './sections'
import type {Spec} from './taskSpec'

const text=z.string().trim().min(1)
const schema=z.object({
  verdict:z.enum(['PASS','REWORK','BLOCKED']),
  evidence:z.array(z.object({section:text,claim:text,source:text,quote:text}).strict()),
  issues:z.array(z.object({section:text,severity:z.enum(['error','warning']),problem:text,recommendation:text}).strict())
}).strict()
export function reviewFormat(){
  const {$schema,...shape}=zodToJsonSchema(schema,{$refStrategy:'none'})
  return {type:'json_schema',json_schema:{name:'task_review',strict:true,schema:shape}}
}
export function sources(input:string){
  let raw=input
  try{const ctx=JSON.parse(input);if(typeof ctx.source==='string')raw=ctx.source}catch{}
  const entries=new Map<string,string>()
  for(const para of raw.split(/\r?\n\s*\r?\n/)){
    const tags=[...para.matchAll(/(?:^|\s)([A-ZА-Я])\s+[—–-]\s+/gu)]
    tags.forEach((m,i)=>{
      const part=para.slice(m.index!+m[0].length,tags[i+1]?.index).trim()
      entries.set(m[1],((entries.get(m[1])||'')+' '+part).trim())
    })
  }
  return entries
}
const norm=(s:string)=>s.toLowerCase().replace(/\s+/g,' ').trim()
// A literal match in one source cannot automatically justify "yes" in another.
export function attributionIssues(input:string,draft:string,spec:Spec){
 const refs=sources(input), issues:string[]=[]
 if(refs.size<2)return issues
 for(const [section,blocks] of splitSections(draft,spec)){
  for(const token of marked.lexer(blocks.join('\n'))){
   if(token.type!=='table')continue
   const ids=token.header.map((c:{text:string})=>c.text.replace(/\*\*/g,'').trim().match(/^(?:источник\s+)?([A-ZА-Я])$/iu)?.[1]?.toUpperCase())
   if(ids[0])continue
   for(const row of token.rows){
    const fact=norm(row[0].text.replace(/\*\*/g,''))
    const hits=[...refs].filter(([,body])=>fact&&norm(body).includes(fact)).map(([id])=>id)
    if(!hits.length)continue
    row.forEach((cell:{text:string},i:number)=>{
      const id=ids[i]
      if(id&&refs.has(id)&&!hits.includes(id)&&/^да(?:$|[\s(.,])/iu.test(cell.text.replace(/\*\*/g,'').trim()))
        issues.push(section+' Проверь «'+fact+'». Формулировка есть в '+hits.join(', ')+'. В '+id+' прямого совпадения нет. Укажи доказательство или убери подтверждение и исправь статус.')
    })
   }
  }
 }
 return issues
}
export function reviewPrompt(input:string,draft:string,spec:Spec){
 const refs=Object.fromEntries(sources(input))
 return 'Проверь требования, арифметику, язык, сроки, гарантии и каждую привязку факта к источнику. Не считай общий факт подтверждением от каждого источника. Проверяй даже отдельные ячейки таблицы. В evidence укажи проверенные утверждения: section — точное имя раздела, claim — дословный фрагмент из него, source — буква, quote — дословная цитата ТОЛЬКО из соответствующей записи refs. Для PASS дай хотя бы одно доказательство по каждой букве refs. Если refs пуст, evidence оставь пустым. При ложной ссылке укажи ошибку и способ исправления. В issues только реальные дефекты, никаких сообщений об отсутствии замечаний. section — имя раздела или «Документ». PASS без ошибок, допустимы warning. REWORK требует error. BLOCKED с error, если проверка невозможна. Ответ JSON.\n'+JSON.stringify({input,refs,sections:spec.sections,draft})
}
export function parseReview(raw:string,input:string,draft:string,spec:Spec){
 let result
 try{result=schema.parse(JSON.parse(raw))}catch{throw Error('Рецензия не соответствует JSON Schema')}
 const refs=sources(input), parts=splitSections(draft,spec)
 const errors:string[]=[],warnings:string[]=[]
 for(const item of result.issues){
  if(item.section!=='Документ'&&!parts.has(item.section))throw Error('Неизвестный раздел замечания')
  const line=item.section+' '+item.problem+' → '+item.recommendation
  ;(item.severity==='error'?errors:warnings).push(line)
 }
 if((result.verdict==='PASS')!==!errors.length)throw Error('Вердикт противоречит списку ошибок')
 const checked=new Set<string>()
 for(const e of result.evidence){
  if(!refs.get(e.source)?.includes(e.quote)||!parts.get(e.section)?.[0]?.includes(e.claim))
    throw Error('Не найдена точная цитата рецензента для источника '+e.source.slice(0,20))
  checked.add(e.source)
 }
 if(result.verdict==='PASS'&&refs.size!==checked.size)throw Error('Не все источники проверены для PASS')
 return {errors,warnings,verdict:result.verdict,evidence:result.evidence}
}
