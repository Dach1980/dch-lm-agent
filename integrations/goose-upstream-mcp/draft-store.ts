import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {z} from 'zod'
import {edits,figureInLesson,lessonDiff,lessonPath,readLesson,reviseLesson} from '../goose-desktop/lesson-draft'
import {diagramSpec} from '../goose-desktop/lesson-media'

const sha=/^[a-f0-9]{64}$/
const hash=(value:string)=>createHash('sha256').update(value).digest('hex')
const scopeSchema=z.object({
 repo:z.string().regex(/^[A-Za-z0-9_.-]{1,80}\/[A-Za-z0-9_.-]{1,100}$/),
 revision:z.string().regex(/^[a-f0-9]{40}$/),path:lessonPath,sourceSha:z.string().regex(sha),
}).strict()
const diagram=diagramSpec.omit({sourceScript:true,figure:true})
const requestSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('create'),base:z.literal('source'),edits,diagram}).strict(),
 z.object({kind:z.literal('refine_diagram'),base:z.string().regex(sha),diagram}).strict(),
])
export const createInput=requestSchema.options[0].omit({kind:true})
export const refinementInput=requestSchema.options[1].omit({kind:true})
export type Request=z.infer<typeof requestSchema>
type Diagram=z.infer<typeof diagram>
type Asset={svg:string;width:number;height:number}
const assetSchema=z.object({svg:z.string().min(10).max(38_000),width:z.literal(720),height:z.union([z.literal(268),z.literal(438)])}).strict()
const packetSchema=z.object({
 scopeKey:z.string().regex(sha),number:z.number().int().min(1).max(100),base:z.string(),op:z.string().regex(sha),
 section:z.string(),textHtml:z.string().max(130_000),body:z.string().max(130_000),
 svg:assetSchema,file:z.string(),digest:z.string().regex(sha),
}).strict()
type Packet=z.infer<typeof packetSchema>
export class DraftError extends Error{constructor(readonly code:string){super(code)}}
const insist=(ok:unknown,code:string)=>{if(!ok)throw new DraftError(code)}
function code(e:unknown){return (e as NodeJS.ErrnoException)?.code}
const phaseFailure=(e:unknown,phase:string)=>{
 if(e instanceof DraftError)return e
 const known=new Set(['EACCES','EPERM','ENOENT','ENOSPC','EBUSY','EXDEV','ENOTSUP','EROFS'])
 const op=code(e)
 return new DraftError(op&&known.has(op)?phase+'_'+op:phase)
}
function regular(file:string,limit:number){
 const st=fs.lstatSync(file)
 insist(st.isFile()&&st.size<=limit,'DRAFT_STORAGE_UNSAFE')
 return fs.readFileSync(file,'utf8')
}
function directory(dir:string){
 fs.mkdirSync(dir,{mode:0o700})
 insist(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir,'DRAFT_STORAGE_UNSAFE')
}
function stable(x:unknown):string{
 if(Array.isArray(x))return '['+x.map(stable).join(',')+']'
 if(x&&typeof x==='object')return '{'+Object.entries(x).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>JSON.stringify(k)+':'+stable(v)).join(',')+'}'
 return JSON.stringify(x)
}
function itemHash(unsigned:Omit<Packet,'digest'>){return hash(stable(unsigned))}
export function draftStore(root:string,rawScope:unknown,original:string,render:(d:Diagram)=>Promise<Asset>){
 const scope=scopeSchema.parse(rawScope)
 insist(Buffer.byteLength(original)<=120_000&&hash(original)===scope.sourceSha,'SOURCE_SHA_MISMATCH')
 readLesson(original)
 const scopeKey=hash(stable(scope))
 const dir=path.join(root,scopeKey)
 insist(path.isAbsolute(root)&&path.normalize(root)===root&&fs.realpathSync(root)===root&&fs.lstatSync(root).isDirectory(),'DRAFT_STORAGE_UNSAFE')
 try{directory(dir)}catch(e){if(code(e)!=='EEXIST')throw e}
 insist(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir,'DRAFT_STORAGE_UNSAFE')
 const file=(n:number)=>path.join(dir,'revision-'+String(n).padStart(3,'0')+'.json')
 function journal(){
  insist(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir,'DRAFT_STORAGE_UNSAFE')
  const names=fs.readdirSync(dir).filter(n=>/^revision-\d{3}\.json$/.test(n)).sort()
  insist(names.length<=100,'DRAFT_HISTORY_LIMIT')
  const all:Packet[]=[]
  for(const name of names){
   const n=all.length+1
   insist(name===path.basename(file(n)),'DRAFT_HISTORY_CORRUPT')
   const packet=packetSchema.parse(JSON.parse(regular(file(n),550_000)))
   const {digest,...unsigned}=packet
   insist(packet.scopeKey===scopeKey&&packet.number===n&&packet.base===(all.at(-1)?.digest??'source')&&digest===itemHash(unsigned),'DRAFT_HISTORY_CORRUPT')
   all.push(packet)
  }
  return all
 }
 function reply(p:Packet,reused=false){
  return {status:'LOCAL_DRAFT',reused,path:scope.path,revision:scope.revision,draft:p.digest,sequence:p.number,published:false,
   textSha256:hash(p.textHtml),svgSha256:hash(p.svg.svg),diagramAsset:p.file,diff:lessonDiff(scope.path,original,p.body).diff}
 }
 async function apply(input:unknown){
  const req=requestSchema.parse(input),op=hash(stable(req)),all=journal()
  const duplicate=all.find(p=>p.op===op)
  if(duplicate)return reply(duplicate,true)
  const previous=all.at(-1)
  insist(req.base===(previous?.digest??'source'),'DRAFT_CONFLICT_READ_STATUS')
  insist(req.kind==='create'?!previous:previous?.section===req.diagram.section,'DRAFT_SECTION_CONFLICT')
  insist(all.length<100,'DRAFT_HISTORY_LIMIT')
  let textHtml:string
  try{textHtml=req.kind==='create'?reviseLesson(original,req.edits):previous!.textHtml}
  catch(e){throw phaseFailure(e,'DRAFT_EDIT_REJECTED')}
  let svg:z.infer<typeof assetSchema>
  try{svg=assetSchema.parse(await render(req.diagram))}
  catch(e){throw phaseFailure(e,'DRAFT_RENDER_REJECTED')}
  insist(!/<\/?(?:script|image|foreignObject)\b|(?:href|onload)=|var\(/i.test(svg.svg),'SVG_ASSET_UNVERIFIED')
  const filename='dch-'+hash(svg.svg).slice(0,24)+'.svg'
  const href='../'.repeat(scope.path.split('/').length-2)+'assets/'+filename
  // Rebuild exactly one DCH figure from the immutable text layer; no duplicate and no text drift.
  let body:string
  try{body=figureInLesson(textHtml,req.diagram.section,undefined,href,req.diagram.alt,req.diagram.caption,svg.width,svg.height)}
  catch(e){throw phaseFailure(e,'DRAFT_FIGURE_INSERT_REJECTED')}
  const unsigned={scopeKey,number:all.length+1,base:req.base,op,section:req.diagram.section,textHtml,body,svg,
   file:'lessons/assets/'+filename}
  const packet={...unsigned,digest:itemHash(unsigned)}
  let result:ReturnType<typeof reply>
  try{result=reply(packet)} // validate diff size before any write
  catch(e){throw phaseFailure(e,'DRAFT_DIFF_REJECTED')}
  const serialized=JSON.stringify(packet)
  insist(Buffer.byteLength(serialized)<=550_000,'DRAFT_STORAGE_LIMIT')
  insist(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir,'DRAFT_STORAGE_UNSAFE')
  const tmp=path.join(dir,'.pending-'+randomUUID())
  try{
   const fd=fs.openSync(tmp,'wx',0o600)
   try{fs.writeFileSync(fd,serialized);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   // Atomic no-clobber publish on one volume (NTFS or POSIX); no overwrite after conflicting claims.
   try{fs.linkSync(tmp,file(packet.number))}catch(e){
    if(code(e)!=='EEXIST')throw e
    const winner=journal().find(p=>p.op===op)
    if(winner)return reply(winner,true)
    throw new DraftError('DRAFT_CONFLICT_READ_STATUS')
   }
   return result
  }catch(e){throw phaseFailure(e,'DRAFT_STORAGE_WRITE_FAILED')}
  finally{try{fs.rmSync(tmp,{force:true})}catch{console.error('DCH_DRAFT_TMP_CLEANUP_FAILED')}}
 }
 function status(){
  const p=journal().at(-1)
  if(!p)return {status:'NO_DRAFT' as const,revision:scope.revision,published:false}
  return {...reply(p),preview:{
   repository:scope.repo,sourceRevision:scope.revision,mode:'LOCAL_PREVIEW_ONLY',canPublish:false,
   files:[{path:scope.path,bytes:Buffer.byteLength(p.body),sha256:hash(p.body)},
    {path:p.file,bytes:Buffer.byteLength(p.svg.svg),sha256:hash(p.svg.svg)}],
  }}
 }
 function exactPublication(digest:string){
  const p=journal().at(-1)
  insist(p&&p.digest===digest,'PREVIEW_EXPIRED_OR_CHANGED')
  return {draft:p!.digest,diff:lessonDiff(scope.path,original,p!.body).diff,
   files:[{path:scope.path,body:p!.body},{path:p!.file,body:p!.svg.svg}] as
    [{path:string,body:string},{path:string,body:string}]}
 }
 return {apply,status,exactPublication,
  read:()=>({scope,...readLesson(original),draft:journal().at(-1)?.digest??null})}
}

