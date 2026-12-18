import {z} from 'zod'
export const localDraftSchema=z.object({
 goal:z.string().trim().min(1).max(2400),
 text:z.string().max(6000).optional(),
 mode:z.enum(['planned','single']).optional()
}).strict().refine(x=>!/[\u0000]/.test(x.goal+(x.text??'')))
export type LocalDraft=z.infer<typeof localDraftSchema>
export const planBounds={steps:4,stepChars:180,questionChars:600} as const
export const localStepSchema=z.string().trim().min(1).max(planBounds.stepChars).regex(/^[^\x00-\x1f\x7f]+$/u)
export const localPlanSchema=z.array(localStepSchema).min(1).max(planBounds.steps)
export const localId=(v:unknown):v is string=>typeof v==='string'&&/^10[a-f0-9]{30}$/.test(v)
export const jobIdFor=(id:string)=>id+id
export const localJobId=(v:string)=>v.length===64&&v.slice(0,32)===v.slice(32)&&localId(v.slice(0,32))?v.slice(0,32):undefined

// An advisory boundary signal, not a length-based rejection or a judgement of plan quality.
export function planWarnings(steps:string[]){
 return steps.flatMap((step,i)=>{
  if(step.length<planBounds.stepChars-10)return []
  const tail=step.trimEnd()
  const dangling=/[,;:–—-]$|(?:^|\s)(?:и|или|для|с|по|на|в|из|от|до|без|and|or|for|with|to|of|the|a|an)$/iu.test(tail)
  const open=(tail.match(/[([{]/g)?.length??0)>(tail.match(/[)\]}]/g)?.length??0)
  return dangling||open?[i+1]:[]
 })
}
