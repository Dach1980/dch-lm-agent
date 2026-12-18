import {createHash} from 'node:crypto'
import type {ProjectContext,SourceLocator} from '../shared/project-context'
import type {ModelStep} from './local-job-response'

export type Fragment={id:string;start:number;text:string;locator?:SourceLocator}
export type PriorClaim={id:string;step:number;statement:string;kind?:ModelStep['claims'][number]['kind'];assumptions?:string}
export type EvidenceClaim=Omit<ModelStep['claims'][number],'refs'>&{sources:Fragment[];invalidRefs:number}
export type EvidenceReview=Omit<ModelStep['review'][number],'refs'>&{sources:Fragment[];statement:string}
export type EvidenceReport=ReturnType<typeof assessEvidence>

// Exact substrings of the material, never model-provided quotes. The namespace rotates on revision.
export function fragmentsFor(job:string,revision:string,material:string):Fragment[]{
 const lines=material.split(/(?<=\n)/u)
 const blocks=lines.filter(x=>x.trim()).length<=24?lines:[material]
 const out:Fragment[]=[]
 let offset=0
 for(const block of blocks){
  let start=0
  while(start<block.length){
   let end=Math.min(start+700,block.length)
   // Do not split a surrogate pair.
   if(end<block.length&&/[\uDC00-\uDFFF]/u.test(block[end]))end--
   const text=block.slice(start,end)
   if(text.trim()){
    const at=offset+start
    const id='s_'+createHash('sha256').update(JSON.stringify([job,revision,at,text])).digest('hex').slice(0,20)
    out.push({id,start:at,text})
   }
   start=end
  }
  offset+=block.length
 }
 return out
}

export function projectFragments(job:string,revision:string,context:ProjectContext):Fragment[]{
 return context.excerpts.map((e,i)=>({
  id:'s_'+createHash('sha256').update(JSON.stringify([job,revision,i,e])).digest('hex').slice(0,20),
  start:i,text:e.text,locator:e.locator
 }))
}

export function assessEvidence(result:ModelStep,fragments:Fragment[],priors:PriorClaim[],revision:string){
 const sources=new Map(fragments.map(f=>[f.id,f]))
 let invalidRefs=0
 const resolve=(refs:string[])=>{
  const unique=[...new Set(refs)],found=unique.flatMap(id=>sources.get(id)??[])
  const invalid=unique.length-found.length
  invalidRefs+=invalid
  return {found,invalid}
 }
 const claims:EvidenceClaim[]=result.claims.map(({refs,...claim})=>{
  const {found,invalid}=resolve(refs)
  return {...claim,sources:found,invalidRefs:invalid}
 })
 const required=claims.filter(c=>c.kind==='DIRECT'||c.kind==='CONDITIONAL')
 const linked=required.filter(c=>c.sources.length&&!c.invalidRefs).length
 const assumptionsMissing=required.filter(c=>c.kind==='CONDITIONAL'&&!c.assumptions).length
 const expected=new Map(priors.map(p=>[p.id,p.statement]))
 const counts=new Map<string,number>()
 for(const row of result.review)counts.set(row.prior,(counts.get(row.prior)??0)+1)
 const review:EvidenceReview[]=[]
 let invalidReviews=0
 for(const {prior,decision,refs} of result.review){
  const {found,invalid}=resolve(refs)
  if(!expected.has(prior)||counts.get(prior)!==1||invalid||
   ((decision==='RETAIN'||decision==='REVISE')&&!found.length)){invalidReviews++;continue}
  review.push({prior,decision,sources:found,statement:expected.get(prior)!})
 }
 return {revision,claims,review,referenceCoverage:{linked,required:required.length,invalidRefs,assumptionsMissing},
  modelReview:{addressed:review.length,expected:expected.size,invalidReviews,
   retained:review.filter(r=>r.decision==='RETAIN').length,revised:review.filter(r=>r.decision==='REVISE').length,
   rejected:review.filter(r=>r.decision==='REJECT').length,unknown:review.filter(r=>r.decision==='UNKNOWN').length},
  semanticVerification:'NOT_INDEPENDENTLY_VERIFIED' as const}
}

export function evidenceIncomplete(e:EvidenceReport,sourceCount:number){
 const c=e.referenceCoverage,r=e.modelReview
 return Boolean(c.invalidRefs||c.linked!==c.required||c.assumptionsMissing||
  r.addressed!==r.expected||r.invalidReviews||(sourceCount&&!e.claims.length))
}

export function reportText(answer:string,claims:EvidenceClaim[]){
 const label={DIRECT:'Прямое сведение',CONDITIONAL:'Условный расчёт',UNKNOWN:'Неизвестно',RECOMMENDATION:'Рекомендация'}
 return claims.length?claims.map(c=>label[c.kind]+
  ((c.kind==='DIRECT'||c.kind==='CONDITIONAL')&&(!c.sources.length||c.invalidRefs)?' (ссылка не подтверждена)':'')+': '+c.statement+
  (c.kind==='CONDITIONAL'?' Предпосылки: '+(c.assumptions||'не указаны'):'')).join('\n'):answer
}
