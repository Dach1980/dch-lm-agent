import {z} from 'zod'
import {zodToJsonSchema} from 'zod-to-json-schema'
import {marked} from 'marked'
import {splitSections} from './sections'
import type {Spec} from './taskSpec'

const names=z.array(z.string().max(80).regex(/^[\p{L}\p{N} _-]+$/u)).min(1).max(24)
function schema(keys:string[]){
  names.parse(keys)
  if(new Set(keys).size!==keys.length||keys.some(k=>!k.trim()||Object.hasOwn(Object.prototype,k)))
    throw Error('Недопустимое или повторное имя раздела')
  return z.object(Object.fromEntries(keys.map(k=>[k,z.string().trim().min(1)]))).strict()
}
export function responseFormat(keys:string[]){
  const { $schema, ...shape }=zodToJsonSchema(schema(keys),{$refStrategy:'none'})
  return {type:'json_schema',json_schema:{name:'task_sections',strict:true,schema:shape}}
}
export function planFields(spec:Spec,draft:string,issues:string[]){
  const all=spec.sections.map(r=>r.name)
  const parts=splitSections(draft,spec)
  const targets=issues.map(issue=>all.filter(k=>issue===k||issue.startsWith(k+' ')).sort((a,b)=>b.length-a.length)[0])
  const wanted=new Set(targets)
  const keys=draft&&issues.length&&targets.every(Boolean)
    ?all.filter(k=>wanted.has(k)||parts.get(k)?.length!==1||!parts.get(k)?.[0].trim()):all
  const previous=Object.fromEntries(keys.map(k=>[k,parts.get(k)?.join('\n')||'']))
  return {keys,previous,render(raw:string){
    let data:unknown
    try{data=JSON.parse(raw)}catch{throw Error('LM Studio не вернул целый JSON. Проверьте поддержку Structured Output и лимит ответа.')}
    const result=schema(keys).safeParse(data)
    if(!result.success)throw Error('Ответ не соответствует схеме разделов — '+result.error.issues.map(i=>i.path.join('.')||i.code).join(', '))
    return spec.sections.map(r=>{
      const value=result.data[r.name]??parts.get(r.name)?.[0]??''
      if(!value.trim()||marked.lexer(value).some(t=>t.type==='heading'&&t.raw.trimStart().startsWith('#')))
        throw Error('Пустой раздел или вложенный заголовок — '+r.name)
      const label=r.label&&!/Учебный пример/.test(value)?'Учебный пример\n\n':''
      return '## '+r.name+'\n\n'+label+value
    }).join('\n\n')
  }}
}
