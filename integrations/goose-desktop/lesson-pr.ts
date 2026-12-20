import {createHash} from 'node:crypto'
import {target,type GitTarget} from '../../src/main/github'
import {lessonPath} from './lesson-draft'

export type LessonFile={path:string;body:string;encoding?:'base64'}
type Draft={destination:GitTarget;visibility:'public'|'private'|'internal';expectedBase:string;files:LessonFile[]}
const oid=/^[a-f0-9]{40}$/
const figureScript=/^scripts\/dch-[a-f0-9]{24}-lesson\.js$/
const reviewReport=/^docs\/audit\/reports\/dch-lesson-[a-f0-9]{24}\.md$/
const assetPath=/^lessons\/assets\/[a-z0-9][a-z0-9_-]{1,90}\.(?:svg|webp)$/
export const catalogPath='data/catalog/catalog-v3.json'
const bytes=(f:LessonFile)=>Buffer.from(f.body,f.encoding??'utf8')
export function lessonPackage(d:Draft){
 const pages=d.files.filter(f=>lessonPath.safeParse(f.path).success)
 const catalog=d.files.find(f=>f.path===catalogPath)
 if(!['public','private','internal'].includes(d.visibility)||!oid.test(d.expectedBase)||d.files.length<1||d.files.length>5||
    (catalog?(d.visibility!=='private'||pages.length!==3||!pages.some(f=>f.path.endsWith('-en.html'))||!pages.some(f=>f.path.endsWith('-zh.html'))):pages.length!==1)||
    (d.files.some(f=>figureScript.test(f.path))&&(!d.files.some(f=>f.path.endsWith('.svg')&&assetPath.test(f.path))||d.files.filter(f=>figureScript.test(f.path)).length!==1))||
    d.files.filter(f=>reviewReport.test(f.path)).length>1||
    d.files.some(f=>{
     if(!f.body.trim()||f.body.includes('\0'))return true
     if(reviewReport.test(f.path))return !!catalog||!!f.encoding||Buffer.byteLength(f.body)>12_000
     if(f.path===catalogPath)return !!f.encoding||Buffer.byteLength(f.body)>1_350_000
     if(lessonPath.safeParse(f.path).success)return !!f.encoding||Buffer.byteLength(f.body)>130_000
     if(figureScript.test(f.path))return !!f.encoding||Buffer.byteLength(f.body)>105_000
     if(!assetPath.test(f.path))return true
     if(f.path.endsWith('.svg'))return !!f.encoding||Buffer.byteLength(f.body)>40_000
     const raw=bytes(f)
     return f.encoding!=='base64'||raw.toString('base64')!==f.body||raw.length>700_000||raw.toString('ascii',0,4)!=='RIFF'||raw.toString('ascii',8,12)!=='WEBP'
    })||
    new Set(d.files.map(f=>f.path.toLowerCase())).size!==d.files.length)
  throw Error('LESSON_PACKAGE_INVALID')
 target(d.destination)
 const digest=createHash('sha256').update(JSON.stringify([d.destination.githubRepo,d.destination.githubBranch,d.visibility,d.expectedBase,d.files])).digest('hex')
 return {digest,branch:'dch/lesson-'+digest.slice(0,24),destination:{...d.destination},visibility:d.visibility,expectedBase:d.expectedBase,files:d.files.map(f=>({...f}))}
}
// Shared GitHub transport. Only callable by a trusted caller after exact full-diff approval;
// deliberately not registered as an MCP tool or exposed through a renderer API.
export async function publishLessonDraft(raw:Draft,acceptedDigest:string,token:string,guard:()=>void,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const d=lessonPackage(raw),ownerRepo=d.destination.githubRepo,base=target(d.destination)
 if(!token||acceptedDigest!==d.digest||d.branch===d.destination.githubBranch)throw Error('LESSON_APPROVAL_INVALID')
 async function call(url:string,method:'GET'|'POST'='GET',body?:unknown,missing=false){
  guard();signal.throwIfAborted()
  const r=await fetcher(url,{method,headers:{'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json',
   'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json','User-Agent':'DCH-LM-Agent'},
   body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
  guard();signal.throwIfAborted()
  if(missing&&r.status===404)return null
  if(!r.ok)throw Error(r.status===401||r.status===403?'LESSON_PERMISSION_DENIED':'LESSON_GITHUB_HTTP_'+r.status)
  return await r.json()
 }
 const head=async(branch:string)=>call(base+'/git/ref/heads/'+branch.split('/').map(encodeURIComponent).join('/'),'GET',undefined,true)
 const filesEqual=async(sha:string)=>{
  for(const file of d.files){
   const f=await call(base+'/contents/'+file.path.split('/').map(encodeURIComponent).join('/')+'?ref='+sha,'GET',undefined,true)
   if(!f||f.path!==file.path||f.type!=='file'||f.encoding!=='base64'||typeof f.content!=='string'||
      f.content.length>Math.ceil(bytes(file).length*1.5+128)||!Buffer.from(f.content,'base64').equals(bytes(file)))return false
  }
  return true
 }
 const verifyCommit=async(sha:string)=>{
  if(!oid.test(sha)||!(await filesEqual(sha)))return false
  const c=await call(base+'/commits/'+sha)
  return c.sha===sha&&c.parents?.length===1&&c.parents[0].sha===d.expectedBase&&Array.isArray(c.files)&&
   c.files.length===d.files.length&&c.files.every((x:{filename:string;status:string})=>
    ['added','modified'].includes(x.status)&&d.files.some(f=>f.path===x.filename))
 }
 const repo=await call(base)
 if(repo?.full_name?.toLowerCase()!==ownerRepo.toLowerCase()||repo.visibility!==d.visibility)throw Error('LESSON_DESTINATION_UNVERIFIED')
 const baseHead=await head(d.destination.githubBranch)
 if(baseHead?.object?.sha!==d.expectedBase)throw Error('LESSON_BASE_MOVED')
 let working=await head(d.branch)
 if(!working){
  // If response is lost, only read back; never issue a second POST in this call.
  try{await call(base+'/git/refs','POST',{ref:'refs/heads/'+d.branch,sha:d.expectedBase})}
  catch(e){if(String(e).includes('LESSON_PERMISSION_DENIED'))throw e}
  working=await head(d.branch)
 }
 let sha=working?.object?.sha
 if(!oid.test(sha??''))throw Error('LESSON_BRANCH_UNCONFIRMED')
 if(sha===d.expectedBase){
  const input={branch:{repositoryNameWithOwner:ownerRepo,branchName:d.branch},expectedHeadOid:d.expectedBase,
   message:{headline:'docs: draft lesson changes [skip ci]'},
   fileChanges:{additions:d.files.map(f=>({path:f.path,contents:bytes(f).toString('base64')}))}}
  try{
   await call('https://api.github.com/graphql','POST',{query:'mutation DchLesson($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',variables:{input}})
  }catch(e){if(String(e).includes('LESSON_PERMISSION_DENIED'))throw e}
  sha=(await head(d.branch))?.object?.sha
 }
 if(!sha||!await verifyCommit(sha))throw Error('LESSON_COMMIT_UNCONFIRMED')
 if((await head(d.destination.githubBranch))?.object?.sha!==d.expectedBase)throw Error('LESSON_BASE_MOVED_AFTER_COMMIT')
 const prList=base+'/pulls?state=open&head='+encodeURIComponent(ownerRepo.split('/')[0]+':'+d.branch)+'&base='+encodeURIComponent(d.destination.githubBranch)
 const existing=async()=>{
  const results=await call(prList)
  if(!Array.isArray(results)||results.length>1)throw Error('LESSON_PR_UNVERIFIED')
  return results[0]
 }
 let pr=await existing()
 if(!pr){
  try{await call(base+'/pulls','POST',{base:d.destination.githubBranch,head:d.branch,draft:true,title:'Черновик изменений урока',body:'Черновик DCH. Требуется проверка. Без слияния и публикации.'})}
  catch(e){if(String(e).includes('LESSON_PERMISSION_DENIED'))throw e}
  pr=await existing()
 }
 if(!pr?.draft||pr.state!=='open'||pr.head?.sha!==sha||pr.head?.ref!==d.branch||pr.base?.ref!==d.destination.githubBranch||
    pr.head?.repo?.full_name?.toLowerCase()!==ownerRepo.toLowerCase()||repo.visibility!==d.visibility||pr.base?.repo?.full_name?.toLowerCase()!==ownerRepo.toLowerCase()||repo.visibility!==d.visibility||
    !Number.isSafeInteger(pr.number)||pr.number<1)throw Error('LESSON_PR_UNVERIFIED')
 return {sha,branch:d.branch,url:'https://github.com/'+ownerRepo+'/pull/'+pr.number}
}

