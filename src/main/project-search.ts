import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import MiniSearch from 'minisearch'
import {EXCERPT_BUDGET,RETRIEVAL_INDEX_VERSION,excerptCost,projectIndexOptions,rankProject} from './project-retrieval'
import {request,target} from './github'
import {projectFormats,projectSegments,type Segment} from './project-formats'
import type {ProjectContext,ProjectInfo,ProjectExcerpt,ProjectRetrieval,SourceLocator} from '../shared/project-context'

type Grant={kind:'folder';root:string}|{kind:'file';root:string;name:string}|{kind:'github';repo:string;branch:string;access?:'approved-public'|'approved-credential'}|{kind:'combined';ids:string[]}
type Note={id:string;text:string}
type Project={id:string;title:string;grant:Grant;notes:Note[]}
type RecordRow={path:string;fingerprint:string;digest:string;segments:Segment[];warnings:string[]}
type Catalog={revision:string;rows:RecordRow[];warnings:string[];readFailures?:number;index?:string;indexVersion?:number}
const MAX_FILES=240,MAX_NEW_GIT=55,MAX_BYTES=3_000_000,MAX_TOTAL=36_000_000
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)&&!id.includes('..')
const sha256=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex')
const defaultCatalog:Catalog={revision:'',rows:[],warnings:[]}
const skip=new Set(['.git','node_modules','.venv','venv','dist','build','.dch','__pycache__','.idea','.env','reports12','queue37'])
const normalPath=(p:string)=>p.length<=500&&!/[\x00-\x1f:\\]/u.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!x.startsWith('.')&&!skip.has(x.toLowerCase()))
const supported=(p:string)=>normalPath(p)&&!/^docs\/audit\/reports\/project-report-/i.test(p)&&projectFormats.test(p)&&!/(?:^|[\/._-])(?:secrets?|credentials?|private[-_]?key)(?:[\/._-]|$)/i.test(p)
type Entry={id:string;name:string;body:string;seg:Segment;digest:string}
const entriesFor=(r:RecordRow):Entry[]=>r.segments.map((seg,i)=>({id:r.path+'\0'+i,name:r.path,body:seg.text,seg,digest:r.digest}))
const searchOptions=projectIndexOptions
function miniIndex(prior:Catalog,rows:RecordRow[]){
 if(prior.index&&prior.indexVersion===RETRIEVAL_INDEX_VERSION){
  try{
   const engine=MiniSearch.loadJSON<Entry>(prior.index,searchOptions)
   const prev=new Map(prior.rows.map(r=>[r.path,r.digest])),now=new Map(rows.map(r=>[r.path,r.digest]))
   for(const r of prior.rows)if(now.get(r.path)!==r.digest)engine.removeAll(entriesFor(r))
   for(const r of rows)if(prev.get(r.path)!==r.digest)engine.addAll(entriesFor(r))
   return engine
  }catch{ /* cache version or index mismatch: rebuild from parsed fragments */ }
 }
 const engine=new MiniSearch<Entry>(searchOptions);engine.addAll(rows.flatMap(entriesFor));return engine
}
const leafHash=(b:Buffer)=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
const githubTarget=(g:Extract<Grant,{kind:'github'}>)=>target({githubRepo:g.repo,githubBranch:g.branch})
const ghUrl=(repo:string,rev:string,p:string,at:Segment['at'])=>'https://github.com/'+repo+'/blob/'+rev+'/'+p.split('/').map(encodeURIComponent).join('/')+
 (at.kind==='lines'?'#L'+at.start+(at.end&&at.end>at.start?'-L'+at.end:''):'')
function json<T>(p:string,fallback:T):T{
 try{return JSON.parse(fs.readFileSync(p,'utf8')) as T}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return fallback;throw e}
}
function save(p:string,v:unknown){
 const tmp=p+'.'+randomUUID()
 try{fs.writeFileSync(tmp,JSON.stringify(v),{mode:0o600,flag:'wx',flush:true});fs.renameSync(tmp,p)}finally{fs.rmSync(tmp,{force:true})}
}
function samePath(a:string,b:string){return process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b}
function localPath(root:string,relative:string){
 if(!normalPath(relative)||!samePath(fs.realpathSync(root),root))throw Error('SOURCE_DENIED')
 let p=root
 for(const part of relative.split('/')){
  p=path.join(p,part)
  if(fs.lstatSync(p).isSymbolicLink()||!samePath(fs.realpathSync(p),p))throw Error('SOURCE_DENIED')
 }
 return p
}
const fingerprint=(s:fs.BigIntStats)=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':')
function bytesAt(root:string,rel:string){
 const p=localPath(root,rel),st=fs.lstatSync(p)
 if(!st.isFile()||st.size>MAX_BYTES)throw Error('SOURCE_SIZE_OR_TYPE')
 const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0))
 try{
  const live=fs.fstatSync(fd)
  if(!live.isFile()||live.ino!==st.ino||live.dev!==st.dev||live.size>MAX_BYTES)throw Error('SOURCE_CHANGED')
  const b=Buffer.alloc(live.size+1),n=fs.readSync(fd,b,0,b.length,0)
  if(n!==live.size||localPath(root,rel)!==p||fs.fstatSync(fd).mtimeMs!==live.mtimeMs)throw Error('SOURCE_CHANGED')
  return b.subarray(0,n)
 }finally{fs.closeSync(fd)}
}

export function projectStore(root:string,token:()=>string,fetcher:typeof fetch=fetch){
 const dir=path.join(root,'projects11')
 const folder=(id:string)=>{if(!validId(id))throw Error('PROJECT_DENIED');return path.join(dir,id)}
 const get=(id:string)=>{const p=json<Project|null>(path.join(folder(id),'project.json'),null);if(!p)throw Error('PROJECT_DENIED');return p}
 const info=(p:Project):ProjectInfo=>({id:p.id,title:p.title,kind:p.grant.kind,location:p.grant.kind==='folder'?p.grant.root:p.grant.kind==='file'?path.join(p.grant.root,p.grant.name):p.grant.kind==='github'?p.grant.repo+' @ '+p.grant.branch:p.grant.ids.map(id=>get(id).title).join(' + '),notes:p.notes})
 const put=(p:Project)=>save(path.join(folder(p.id),'project.json'),p)
 const exists=(id:string)=>validId(id)&&fs.existsSync(path.join(folder(id),'project.json'))
 function add(title:string,grant:Grant){
  if(typeof title!=='string'||!title.trim()||title.length>100)throw Error('PROJECT_NAME_REQUIRED')
  if(grant.kind==='folder'){
   const resolved=fs.realpathSync(grant.root)
   if(!fs.statSync(resolved).isDirectory()||resolved===path.parse(resolved).root)throw Error('CHOOSE_A_PROJECT_FOLDER')
   grant={kind:'folder',root:resolved}
  }else if(grant.kind==='file'){
   const root=fs.realpathSync(grant.root),name=grant.name
   if(path.basename(name)!==name||!supported(name)||!fs.lstatSync(localPath(root,name)).isFile())throw Error('UNSUPPORTED_PROJECT_FILE')
   grant={kind:'file',root,name}
  }else if(grant.kind==='github')githubTarget(grant)
  else if(grant.ids.length!==2||new Set(grant.ids).size!==2||grant.ids.some(id=>get(id).grant.kind==='combined'))throw Error('CHOOSE_TWO_DISTINCT_PROJECTS')
  const p={id:randomUUID(),title:title.trim(),grant,notes:[]}
  fs.mkdirSync(folder(p.id),{recursive:true,mode:0o700});put(p);return info(p)
 }
 const list=()=>fs.existsSync(dir)?fs.readdirSync(dir).filter(id=>exists(id)).map(id=>info(get(id))):[]
 const revoke=(id:string)=>{
  get(id)
  for(const other of fs.readdirSync(dir).filter(x=>x!==id&&exists(x))){
   const p=get(other)
   if(p.grant.kind==='combined'&&p.grant.ids.includes(id))fs.rmSync(folder(other),{recursive:true,force:true})
  }
  fs.rmSync(folder(id),{recursive:true,force:true})
 }
 function note(id:string,n:unknown,content:unknown){
  const p=get(id)
  if(n!==undefined&&(!validId(n)||!p.notes.some(x=>x.id===n)))throw Error('NOTE_NOT_FOUND')
  if(content===null)p.notes=p.notes.filter(x=>x.id!==n)
  else{
   if(typeof content!=='string'||!content.trim()||content.length>600||n===undefined&&p.notes.length>=25)throw Error('NOTE_LIMIT')
   const item={id:typeof n==='string'?n:randomUUID(),text:content.trim()}
   p.notes=[...p.notes.filter(x=>x.id!==n),item]
  }
  put(p);return info(p)
 }
 const stamp=(p:Project)=>sha256(JSON.stringify([p.id,p.grant,p.notes]))
 const ghToken=(g:Extract<Grant,{kind:'github'}>)=>g.access==='approved-public'?'':token()
 const ghHead=async(g:Extract<Grant,{kind:'github'}>,signal:AbortSignal)=>{
  const base=githubTarget(g)
  const r=await request(base+'/commits/'+encodeURIComponent(g.branch),ghToken(g),signal,undefined,fetcher)
  if(!/^[a-f0-9]{40}$/.test(r.sha)||!/^[a-f0-9]{40}$/.test(r.commit?.tree?.sha))throw Error('GITHUB_HEAD_UNVERIFIED')
  return {rev:r.sha as string,tree:r.commit.tree.sha as string,base}
 }
 async function refresh(p:Project,signal:AbortSignal,persist=true){
  const cache=path.join(folder(p.id),'catalog.json'),prior=json(cache,defaultCatalog)
  const cached=new Map(prior.rows.map(r=>[r.path,r])),rows:RecordRow[]=[],warnings:string[]=[]
  let total=0,visited=0,seenFiles=0,remoteReads=0,readFailures=0,budget=false
  const warn=(code:string,name?:string)=>{if(['SOURCE_SIZE_LIMIT','UNREADABLE_OR_UNSUPPORTED','DIRECTORY_UNREADABLE','SOURCE_UNAVAILABLE'].includes(code))readFailures++;if(warnings.length<45)warnings.push(name?name+': '+code:code)}
  const accept=async(name:string,fingerprint:string,size:number,read:()=>Promise<Buffer>)=>{
   signal.throwIfAborted()
   if(size>MAX_BYTES||size<0){warn('SOURCE_SIZE_LIMIT',name);return}
   if(rows.length>=MAX_FILES||total+size>MAX_TOTAL){budget=true;return}
   total+=size
   const old=cached.get(name)
   if(old?.fingerprint===fingerprint){rows.push(old);return}
   try{
    const b=await read()
    const result=await projectSegments(name,b)
    if(!result.warnings.includes('OWN_DCH_REPORT'))rows.push({path:name,fingerprint,digest:sha256(b),...result})
   }catch(e){if(signal.aborted)throw e;warn('UNREADABLE_OR_UNSUPPORTED',name)}
  }
  let revision=''
  if(p.grant.kind==='folder'||p.grant.kind==='file'){
   const {root}=p.grant
   if(!samePath(fs.realpathSync(root),root)||!fs.statSync(root).isDirectory())throw Error('PROJECT_FOLDER_CHANGED')
   const walk=async(prefix:string,depth:number)=>{
    if(depth>15||visited>=2400){budget=true;return}
    const at=prefix?localPath(root,prefix):root
    let entries:fs.Dirent[]
    try{entries=fs.readdirSync(at,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))}
    catch{warn('DIRECTORY_UNREADABLE',prefix);return}
    for(const entry of entries){
     if(++visited>2400){budget=true;break}
     const name=prefix?prefix+'/'+entry.name:entry.name
     if(!normalPath(name))continue
     try{
      if(entry.isSymbolicLink()){warn('LINK_SKIPPED',name);continue}
      if(entry.isDirectory()){await walk(name,depth+1);continue}
      if(!entry.isFile()||!supported(name)){if(entry.isFile())seenFiles++;continue}
      const st=fs.lstatSync(localPath(root,name),{bigint:true})
      await accept(name,fingerprint(st),Number(st.size),async()=>bytesAt(root,name))
     }catch(e){if(signal.aborted)throw e;warn('SOURCE_UNAVAILABLE',name)}
    }
   }
   if(p.grant.kind==='file'){
    const {name}=p.grant
    try{
    const st=fs.lstatSync(localPath(root,name),{bigint:true})
    await accept(name,fingerprint(st),Number(st.size),async()=>bytesAt(root,name))
   }catch(e){if(signal.aborted)throw e;warn('SOURCE_UNAVAILABLE',name)}
   }else await walk('',0)
   revision=sha256(JSON.stringify(rows.map(r=>[r.path,r.digest])))
  }else if(p.grant.kind==='github'){
   const grant=p.grant
   const head=await ghHead(grant,signal);revision=head.rev
   const result=await request(head.base+'/git/trees/'+head.tree+'?recursive=1',ghToken(grant),signal,undefined,fetcher)
   if(result.sha!==head.tree||result.truncated||!Array.isArray(result.tree))throw Error('GITHUB_TREE_INCOMPLETE')
   for(const e of result.tree){
    if(e.type!=='blob'||typeof e.path!=='string'||!['100644','100755'].includes(e.mode)||!supported(e.path)||!/^[a-f0-9]{40}$/.test(e.sha)||!Number.isSafeInteger(e.size))continue
    if(cached.get(e.path)?.fingerprint!==e.sha&&remoteReads>=MAX_NEW_GIT){budget=true;continue}
    await accept(e.path,e.sha,e.size,async()=>{
     remoteReads++
     const b=await request(head.base+'/git/blobs/'+e.sha,ghToken(grant),signal,undefined,fetcher)
     if(b.sha!==e.sha||b.encoding!=='base64'||typeof b.content!=='string'||b.content.length>Math.ceil(MAX_BYTES*1.5))throw Error('GITHUB_BLOB_INVALID')
     const bytes=Buffer.from(b.content,'base64')
     if(bytes.length!==e.size||leafHash(bytes)!==e.sha)throw Error('GITHUB_BLOB_MISMATCH')
     return bytes
    })
   }
  }
  if(seenFiles)warn('UNSUPPORTED_EXTENSIONS_'+seenFiles)
  if(budget)warn('INDEX_LIMIT')
  for(const r of rows)for(const w of r.warnings)warn(w,r.path)
  signal.throwIfAborted()
  if(stamp(get(p.id))!==stamp(p))throw Error('PROJECT_CHANGED')
  const index=miniIndex(prior,rows)
  if(persist)save(cache,{revision,rows,warnings,readFailures,indexVersion:RETRIEVAL_INDEX_VERSION,index:JSON.stringify(index)})
  return {revision,rows,warnings,readFailures,index}
 }
 async function search(id:string,q:string,includeNotes:boolean,signal:AbortSignal,persist=true):Promise<ProjectContext>{
  const p=get(id)
  if(p.grant.kind==='combined'){
   const contexts=await Promise.all(p.grant.ids.map(id=>search(id,q,false,signal,persist)))
   if(stamp(get(p.id))!==stamp(p))throw Error('PROJECT_CHANGED')
   const members=p.grant.ids.map((id,i)=>({id,stamp:contexts[i].stamp,revision:contexts[i].revision}))
   const combined=contexts.map((c,i)=>c.excerpts.map(e=>({...e,locator:{...e.locator,sourceProject:members[i].id,sourceTitle:c.title}})))
   const all=combined.flat()
   const full=contexts.every(c=>c.retrieval?.mode==='ALL_READABLE')&&all.reduce((n,e)=>n+excerptCost(e),0)<=EXCERPT_BUDGET
   let budget=EXCERPT_BUDGET
   const excerpts=full?all:[0,1,2].flatMap(i=>combined.flatMap(items=>{
    const e=items[i];if(!e||excerptCost(e)>budget)return []
    budget-=excerptCost(e);return [e]
   }))
   const available=contexts.reduce((n,c)=>n+(c.retrieval?.available??0),0)
   const readFailures=contexts.reduce((n,c)=>n+(c.retrieval?.readFailures??0),0)
   const mode:ProjectRetrieval['mode']=excerpts.length?full?'ALL_READABLE':'RANKED':available?'NO_MATCH':readFailures?'READ_ERRORS':'EMPTY_INDEX'
   return {members,stamp:stamp(p),title:p.title,revision:sha256(JSON.stringify(members)),excerpts,notes:includeNotes?p.notes.slice(-6).map(n=>n.text.slice(0,350)):[],retrieval:{mode,available,readFailures},
    warnings:contexts.flatMap(c=>c.warnings.map(w=>c.title+' / '+w)).slice(0,45)}
  }
  const c=await refresh(p,signal,persist)
  const docs=c.rows.flatMap(entriesFor),byId=new Map(docs.map(r=>[r.id,r]))
  const rowByPath=new Map(c.rows.map(r=>[r.path,r]))
  const excerpt=(r:Entry):ProjectExcerpt=>{
   const revision=p.grant.kind==='github'?c.revision:r.digest
   const locator:SourceLocator={path:r.name,revision,...r.seg.at,...(p.grant.kind!=='github'?{fileStamp:rowByPath.get(r.name)?.fingerprint}:{})}
   if(p.grant.kind==='github')locator.url=ghUrl(p.grant.repo,revision,r.name,r.seg.at)
   return {text:r.body,locator}
  }
  // For a small explicit scope, do not let an index miss discard any readable fragment.
  // Stop measuring as soon as the existing serialized context budget has been exceeded.
  const readable:ProjectExcerpt[]=[]
  let cost=0,full=docs.length>0&&p.grant.kind!=='github'
  if(full)for(const d of docs){
   const e=excerpt(d);cost+=excerptCost(e)
   if(cost>EXCERPT_BUDGET){full=false;break}
   readable.push(e)
  }
  let excerpts:ProjectExcerpt[]=full?readable:[],semanticHits=0
  if(!full&&docs.length){
   const ranked=rankProject(c.index,docs,q)
   const hitFiles=new Map<string,number>(),seen=new Set<string>(),related=new Set(ranked.semantic)
   let budget=EXCERPT_BUDGET
   // First diversify files, then use a second fragment from the same file if there's room.
   for(const n of [1,2])for(const id of ranked.ids){
    if(excerpts.length>=8)break
    const r=byId.get(id);if(!r||seen.has(id))continue
    const count=hitFiles.get(r.name)??0
    if(count>=n)continue
    const e=excerpt(r),cost=excerptCost(e)
    if(cost>budget)continue
    excerpts.push(e);seen.add(id);hitFiles.set(r.name,count+1);budget-=cost
    if(related.has(id))semanticHits++
   }
  }
  signal.throwIfAborted()
  const mode:ProjectRetrieval['mode']=full?'ALL_READABLE':excerpts.length?'RANKED':docs.length?'NO_MATCH':c.readFailures?'READ_ERRORS':'EMPTY_INDEX'
  return {stamp:stamp(p),title:p.title,revision:c.revision,excerpts,notes:includeNotes?p.notes.slice(-6).map(n=>n.text.slice(0,350)):[],
   retrieval:{mode,available:docs.length,readFailures:c.readFailures,...(semanticHits?{semanticHits}:{})},warnings:c.warnings}
 }
 async function validate(id:string,ctx:ProjectContext,signal?:AbortSignal,checkRemote=false){
  const p=get(id)
  if(stamp(p)!==ctx.stamp)throw Error('PROJECT_CHANGED')
  if(p.grant.kind==='combined'){
   if(!ctx.members||ctx.members.length!==p.grant.ids.length||ctx.members.some((m,i)=>m.id!==(p.grant as Extract<Grant,{kind:'combined'}>).ids[i]))throw Error('PROJECT_CHANGED')
   for(const m of ctx.members){
    await validate(m.id,{...ctx,...m,excerpts:ctx.excerpts.filter(e=>e.locator.sourceProject===m.id)},signal,checkRemote)
   }
  }else if(p.grant.kind==='folder'||p.grant.kind==='file'){
   for(const f of new Map(ctx.excerpts.map(e=>[e.locator.path,e.locator])).values())
    if(p.grant.kind==='file'&&f.path!==p.grant.name)throw Error('SOURCE_DENIED')
    else if(f.fileStamp){
     const st=fs.lstatSync(localPath(p.grant.root,f.path),{bigint:true})
     if(!st.isFile()||fingerprint(st)!==f.fileStamp)throw Error('SOURCE_CHANGED')
    }else if(sha256(bytesAt(p.grant.root,f.path))!==f.revision)throw Error('SOURCE_CHANGED')
  }else if(checkRemote){
   const remote=await ghHead(p.grant,signal??AbortSignal.timeout(20000))
   if(stamp(get(id))!==ctx.stamp||remote.rev!==ctx.revision)throw Error('SOURCE_CHANGED')
  }
 }
 return {add,list,get,info,exists,folder,revoke,note,search,validate}
}
