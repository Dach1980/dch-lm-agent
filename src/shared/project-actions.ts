import {z} from 'zod'

// Scope is part of the IPC contract, not an optional convention in the renderer.
const projectId=z.string().uuid()
const scoped=z.object({projectId})
const thread=z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const job=scoped.extend({id:z.string().min(1).max(64)})
const revision=job.extend({revision:z.string().min(1).max(64)})
const kind=z.enum(['report','blind'])
const title=z.string().trim().min(1).max(100)
const empty=z.object({}).strict()
const globalActions={
 list:empty, folder:empty, file:empty, github:z.object({url:z.string().trim().min(1).max(640)}).strict(),
 combine:z.object({title,ids:z.tuple([projectId,projectId])}).strict(),
 select:z.object({id:z.union([projectId,z.literal('')])}).strict()
}
export const projectActions={...globalActions,
 revoke:scoped.strict(),jobs:scoped.strict(),'cancel-search':scoped.strict(),
 note:scoped.extend({noteId:projectId.optional(),text:z.string().max(600).nullable()}).strict(),
 history:scoped.extend({thread}).strict(),
 question:scoped.extend({thread,goal:z.string().trim().min(1).max(2400),includeNotes:z.boolean(),noSave:z.boolean().default(false)}).strict(),
 view:job.strict(),stop:job.extend({revision:z.string().min(1).max(64).optional()}).strict(),
 start:revision.strict(),report:revision.strict(),save:revision.strict(),
 excerpt:revision.extend({source:z.string().min(1).max(128),external:z.boolean().optional()}).strict(),
 export:revision.extend({format:z.enum(['md','docx'])}).strict(),
 previewDelivery:revision.extend({kind}).strict(),
 deliverReport:revision.extend({token:z.string().uuid()}).strict()
}
export type ProjectAction=keyof typeof projectActions
export function projectPayload(action:ProjectAction,data:Record<string,unknown>,selected:string){
 return Object.hasOwn(globalActions,action)?data:{...data,projectId:selected}
}
export const isGitHubLink=(text:string)=>/^https?:\/\/github\.com(?=[:/]|$)\S*$/i.test(text.trim())
