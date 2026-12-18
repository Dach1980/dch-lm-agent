import {expect,it} from 'vitest'
import {createHash} from 'node:crypto'
import {deliverProjectReport} from './project-delivery'

const target={githubRepo:'owner/preview-reports',githubBranch:'review-area'}
const body='<!-- DCH_PROJECT_REPORT_V1 -->\nОчищенное сообщение.\n'
const digest=createHash('sha256').update(body).digest('hex')
const pkg={body,digest,path:'docs/audit/reports/project-report-10'+'a'.repeat(30)+'-blind-'+digest.slice(0,24)+'.md'}
const first='1'.repeat(40),next='2'.repeat(40)
function stub(kind:'success'|'lost'|'offline'|'conflict'|'existing'|'different'|'ambiguous'){
 let current=kind==='existing'||kind==='different'?next:first,remote=kind==='existing'?body:kind==='different'?'different':undefined
 let posts=0,reads=0
 const fetcher:typeof fetch=async (url,options)=>{
  expect(options?.redirect).toBe('error')
  expect(new URL(String(url)).host).toBe('api.github.com')
  if(options?.method==='POST'){
   posts++
   const {variables:{input}}=JSON.parse(String(options.body))
   expect(input).toMatchObject({expectedHeadOid:first,branch:{repositoryNameWithOwner:target.githubRepo,branchName:target.githubBranch},
    fileChanges:{additions:[{path:pkg.path,contents:Buffer.from(body).toString('base64')}]}})
   if(kind==='conflict'){current=next;return Response.json({errors:[{type:'STALE_HEAD'}]})}
   if(kind==='ambiguous')throw Error('not known')
   remote=body;current=next
   if(kind==='lost')throw Error('response lost after write')
   return Response.json({data:{createCommitOnBranch:{commit:{oid:next}}}})
  }
  reads++
  if(kind==='offline')throw Error('network down')
  if(String(url).includes('/commits/'))return Response.json({sha:current})
  if(remote===undefined)return new Response(null,{status:404})
  return Response.json({path:pkg.path,type:'file',encoding:'base64',content:Buffer.from(remote).toString('base64')})
 }
 return {fetcher,posts:()=>posts,reads:()=>reads}
}
const run=(s:ReturnType<typeof stub>,guard=()=>{},signal=AbortSignal.timeout(4000))=>deliverProjectReport(target,pkg,'fake-test-token',guard,signal,s.fetcher)
it.each(['success','lost'] as const)('checks exact bytes after %s; a new action reconciles without a duplicate',async kind=>{
 const fake=stub(kind)
 const result=await run(fake)
 expect(result.status).toBe(kind==='success'?'PUBLISHED':'ALREADY_EXISTS')
 expect(result.sha).toBe(next)
 expect(result.url).toContain('/blob/'+next+'/'+pkg.path)
 expect(fake.posts()).toBe(1)
 expect((await run(fake)).status).toBe('ALREADY_EXISTS')
 expect(fake.posts()).toBe(1)
})
it('recovers after restart when the target already contains exact bytes',async()=>{
 const existing=stub('existing')
 expect((await run(existing)).status).toBe('ALREADY_EXISTS')
 expect(existing.posts()).toBe(0)
})
it.each([['offline','DELIVERY_OFFLINE',0],['conflict','DELIVERY_VERSION_CONFLICT',1],['different','DELIVERY_VERSION_CONFLICT',0],['ambiguous','DELIVERY_UNCONFIRMED',1]] as const)(
 'fails closed for %s without an automatic retry',async(kind,reason,posts)=>{
  const fake=stub(kind);await expect(run(fake)).rejects.toThrow(reason);expect(fake.posts()).toBe(posts)
 })
it('cancel or scope revocation prevents writes and network before a permitted first read',async()=>{
 const fake=stub('success'),controller=new AbortController();controller.abort()
 await expect(run(fake,()=>{},controller.signal)).rejects.toMatchObject({name:'AbortError'})
 await expect(run(fake,()=>{throw Error('revoked')})).rejects.toThrow('revoked')
 expect(fake.posts()).toBe(0);expect(fake.reads()).toBe(0)
})
