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
