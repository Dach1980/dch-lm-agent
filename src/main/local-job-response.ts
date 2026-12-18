import {z} from 'zod'
import {zodToJsonSchema} from 'zod-to-json-schema'
import {localStepSchema,planBounds} from '../shared/local-job'

const planner=z.object({steps:z.array(localStepSchema).max(planBounds.steps),question:z.string().trim().max(planBounds.questionChars)}).strict()
const reference=z.string().min(1).max(64)
const step=z.object({state:z.enum(['DONE','NEEDS_SOURCE']),answer:z.string().trim().min(1).max(6000),
 claims:z.array(z.object({kind:z.enum(['DIRECT','CONDITIONAL','UNKNOWN','RECOMMENDATION']),
  statement:z.string().trim().min(1).max(450),assumptions:z.string().trim().max(250),refs:z.array(reference).max(4)}).strict()).max(8),
 review:z.array(z.object({prior:reference,decision:z.enum(['RETAIN','REVISE','REJECT','UNKNOWN']),
  refs:z.array(reference).max(4)}).strict()).max(24)}).strict()

export type ModelStep=z.infer<typeof step>
export type LegacyQuote={source:'goal'|'text';quote:string}
export type ModelPhase='plan'|'execute'
export type ModelDiagnostic={code:string;field?:'steps'|'question'|'state'|'answer'|'claims'|'review';index?:number}
function format(name:string,schema:z.ZodTypeAny){
 const {$schema:version,...shape}=zodToJsonSchema(schema,{$refStrategy:'none',target:'jsonSchema7'})
 // Keep the portable grammar subset. Text/control-character checks remain authoritative in Zod.
 const transport=JSON.parse(JSON.stringify(shape,(key,value)=>key==='pattern'?undefined:value))

 return {type:'json_schema' as const,json_schema:{name,strict:true,schema:transport}}
}
export const responseFormats={plan:format('dch_local_plan',planner),execute:format('dch_local_step',step)}
export class ModelResponseError extends Error{
 constructor(readonly diagnostic:ModelDiagnostic){super(diagnostic.code)}
}
function decode(s:string){
 try{return JSON.parse(s.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\x60{3}$/,''))}
 catch{throw new ModelResponseError({code:'MODEL_CONTENT_INVALID_JSON'})}
}
function valid<T>(schema:z.ZodType<T>,raw:string):T{
 const result=schema.safeParse(decode(raw))
 if(result.success)return result.data
 const item=result.error.issues[0]
 const path=item?.path??[], root=path[0]
 const field=root==='steps'||root==='question'||root==='state'||root==='answer'||root==='claims'||root==='review'?root:undefined
 const index=(field==='steps'||field==='claims'||field==='review')&&typeof path[1]==='number'?path[1]+1:undefined
 const subtype=item?.code
 // Never persist Zod messages, input values, unknown keys, or arbitrary path segments.
 const code=subtype==='too_big'?'MODEL_FIELD_TOO_LONG':subtype==='too_small'?'MODEL_FIELD_TOO_SHORT':
  subtype==='invalid_type'&&item.received==='undefined'?'MODEL_FIELD_MISSING':'MODEL_SCHEMA_MISMATCH'
 throw new ModelResponseError({code,field,index})
}
export function parseModelPlan(raw:string){
 const p=valid(planner,raw)
 if(Boolean(p.steps.length)===Boolean(p.question))throw new ModelResponseError({code:'MODEL_PLAN_OR_QUESTION_REQUIRED'})
 const duplicate=p.steps.findIndex((s,i)=>p.steps.indexOf(s)!==i)
 if(duplicate>=0)throw new ModelResponseError({code:'MODEL_DUPLICATE_STEP',field:'steps',index:duplicate+1})
 return p
}
export const parseModelStep=(raw:string)=>valid(step,raw)
