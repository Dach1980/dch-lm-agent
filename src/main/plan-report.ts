import {z} from 'zod'
import {createHash} from 'node:crypto'
import {missionStore} from './mission'
import {publishReport,verifyReport,target,type GitTarget} from './github'
import type {ReportRef} from '../shared/types'
const refSchema=z.object({id:z.string().uuid(),scope:z.string().regex(/^[a-f0-9]{64}$/)})
export function readPlan(root:string,ref:ReportRef){
 const {id,scope}=refSchema.parse(ref)
 const run=missionStore(root,'',scope).read(id)
 if(!run.report.trim())throw Error('План ещё не завершён')
 return run
}
export function card(root:string,ref:ReportRef){
 const r=readPlan(root,ref)
 const first=r.report.split('### Материалы и ограничения')[0].trim()
 const excerpt=first.split(/\r?\n/).map(x=>x.replace(/^#+\s*/,'').trim()).filter(Boolean).join(' ')
 return {reportRef:ref,content:'Отчёт готов · '+r.notes.length+' этапов · '+r.report.length+' знаков\n\n'+excerpt.slice(0,320)+(excerpt.length>320?'…':'')}
}
export function destination(s:GitTarget,body:string){
 target(s)
 return 'docs/audit/reports/plan-'+createHash('sha256').update(body).digest('hex')+'.md'
}
export async function publishPlan(s:GitTarget,token:string,body:string,fetcher=fetch){
 const path=destination(s,body)
 try{
  return await publishReport(s,token,path,body,AbortSignal.timeout(25000),fetcher)
 }catch(error){
  if(!(error instanceof Error)||!(/HTTP (409|422|5\d\d)|timeout|fetch failed|не подтверждена/i.test(error.message)))throw error
  try{return await verifyReport(s,token,path,body,AbortSignal.timeout(25000),fetcher)}
  catch{throw Error('Публикация не подтверждена. Проверьте '+path+' в GitHub. '+error.message)}
 }
}
