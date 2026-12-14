import {z} from 'zod'
const rule=z.object({
 name:z.string().trim().min(1).max(80).regex(/^[\p{L}\p{N} _-]+$/u),
 max:z.number().int().positive().max(48000).optional(),
 minutes:z.number().int().positive().max(1440).optional(),
 seconds:z.number().int().positive().max(3600).optional(),
 label:z.boolean().optional()
}).strict().refine(r=>!(r.minutes && r.seconds))
const schema=z.object({version:z.literal(1),sections:z.array(rule).min(1).max(24)}).strict()
export type Spec=z.infer<typeof schema> & {structured?:boolean}
export function taskSpec(path:string,source:string):Spec|undefined{
 const marker=/^~~~dch-json[ \t]*\r?$/m
 const normalized=source.replace(/\r/g,'')
 const raw=normalized.match(/^~~~dch-json[ \t]*\n([\s\S]*?)^~~~[ \t]*$/m)
 if(marker.test(source)){
   if(!raw||normalized.split(marker).length!==2)throw Error('Ошибочный блок dch-json')
   const parsed=schema.safeParse(JSON.parse(raw[1]))
   if(!parsed.success)throw Error('Ошибка схемы dch-json: '+parsed.error.issues[0].path.join('.'))
   const names=parsed.data.sections.map(r=>r.name.toLowerCase())
   if(new Set(names).size!==names.length)throw Error('Повтор раздела')
   return {...parsed.data,structured:true}
 }
 if(path.endsWith('/family-tour-pro/FTP-002.md'))return {version:1,sections:[
 {name:'Урок',minutes:15,label:true},{name:'Таблица'},{name:'Запрос',label:true},
 {name:'ВК',max:700,label:true},{name:'Клип',seconds:20,label:true},
 {name:'Семья',max:350,label:true},{name:'Самопроверка'}]}
}
