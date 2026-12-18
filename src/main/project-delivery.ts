import {createHash} from 'node:crypto'
import {target} from './github'

export type BranchTarget={githubRepo:string;githubBranch:string}
export type RemotePackage={path:string;body:string;digest:string}
export type DeliveryResult={status:'PUBLISHED'|'ALREADY_EXISTS';url:string;sha:string}
const fullSha=/^[a-f0-9]{40}$/
const remotePath=/^docs\/audit\/reports\/project-report-10[a-f0-9]{30}-(?:report|blind)-[a-f0-9]{24}\.md$/
const sha256=(s:string)=>createHash('sha256').update(s).digest('hex')
const mutation='mutation SendProjectReview($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }'

export async function deliverProjectReport(settings:BranchTarget,pkg:RemotePackage,token:string,guard:()=>void,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<DeliveryResult>{
 const base=target(settings)
 if(!remotePath.test(pkg.path)||pkg.digest!==sha256(pkg.body)||!pkg.path.endsWith('-'+pkg.digest.slice(0,24)+'.md')||
   !token||Buffer.byteLength(pkg.body)>160_000)throw Error('DELIVERY_INVALID')
 const auth={Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json','User-Agent':'DCH-LM-Agent'}
 async function get(url:string,missing=false){
  guard();signal.throwIfAborted()
  let r:Response
  try{r=await fetcher(url,{method:'GET',headers:auth,redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})}
  catch{throw Error('DELIVERY_OFFLINE')}
  guard()
  if(missing&&r.status===404)return null
  if(!r.ok)throw Error(r.status===401||r.status===403?'DELIVERY_PERMISSION_DENIED':'DELIVERY_REMOTE_UNAVAILABLE')
  try{return await r.json()}catch{throw Error('DELIVERY_REMOTE_INVALID')}
 }
 const head=async()=>{
  const r=await get(base+'/commits/'+encodeURIComponent(settings.githubBranch))
  if(!fullSha.test(r?.sha??''))throw Error('DELIVERY_REMOTE_INVALID')
  return r.sha as string
 }
 const verify=async(sha:string)=>{
  const row=await get(base+'/contents/'+pkg.path+'?ref='+sha,true)
  if(!row)return false
  if(row.path!==pkg.path||row.type!=='file'||row.encoding!=='base64'||typeof row.content!=='string'||
   row.content.length>230_000||!Buffer.from(row.content,'base64').equals(Buffer.from(pkg.body,'utf8')))throw Error('DELIVERY_VERSION_CONFLICT')
  return true
 }
 const result=(status:DeliveryResult['status'],sha:string):DeliveryResult=>({status,sha,url:'https://github.com/'+settings.githubRepo+'/blob/'+sha+'/'+pkg.path})
 const before=await head()
 if(await verify(before))return result('ALREADY_EXISTS',before)
 // The only write: add exactly the previewed bytes, and fail if the branch moved.
 // GitHub commits atomically against expectedHeadOid; a race cannot overwrite an existing report.
 const input={branch:{repositoryNameWithOwner:settings.githubRepo,branchName:settings.githubBranch},expectedHeadOid:before,
  message:{headline:'docs: add DCH project report [skip ci]'},fileChanges:{additions:[{path:pkg.path,contents:Buffer.from(pkg.body,'utf8').toString('base64')}]}}
 guard();signal.throwIfAborted()
 let committed:string|undefined
 let protectedBranch=false
 try{
  const response=await fetcher('https://api.github.com/graphql',{method:'POST',headers:auth,redirect:'error',
   signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),body:JSON.stringify({query:mutation,variables:{input}})})
  if(response.status===401||response.status===403)throw Error('DELIVERY_PERMISSION_DENIED')
  if(response.ok){
   const data=await response.json()
   const oid=data?.data?.createCommitOnBranch?.commit?.oid
   if(fullSha.test(oid??''))committed=oid
   protectedBranch=Array.isArray(data?.errors)&&data.errors.some((e:{message?:string})=>/(?:protected branch|repository rule|branch protection)/i.test(e?.message??''))
  }
 }catch(e){if(e instanceof Error&&e.message==='DELIVERY_PERMISSION_DENIED')throw e}
 guard();signal.throwIfAborted()
 // Even a successful mutation response is not enough: verify immutable bytes before returning a link.
 // After an ambiguous response, reconcile by GET only; never retry the write automatically.
 try{
  if(committed&&await verify(committed))return result('PUBLISHED',committed)
  const after=await head()
  if(await verify(after))return result('ALREADY_EXISTS',after)
  if(after!==before)throw Error('DELIVERY_VERSION_CONFLICT')
 }catch(e){if(e instanceof Error&&e.message==='DELIVERY_VERSION_CONFLICT')throw e}
 if(protectedBranch)throw Error('DELIVERY_BRANCH_PROTECTED')
 throw Error('DELIVERY_UNCONFIRMED')
}
