import {describe,expect,it,vi} from 'vitest'
import {z} from 'zod'
import {projectLink,resolveProjectLink} from './github'
import {projectActions,projectPayload} from '../shared/project-actions'

const repo='Dach1980/bionic-personal-expert-ai',url='https://github.com/'+repo
const id='643e40c3-5982-4c82-a615-6566a339b136'
const oid='a'.repeat(40)
const head={sha:oid,commit:{tree:{sha:oid}}}
const meta={name:repo.split('/')[1],full_name:repo,default_branch:'develop',private:false}

it('reproduces the old strict-contract failure and scopes only actions that require a project',()=>{
 const legacy=z.object({title:z.string().trim().min(1).max(100),repo:z.string().trim().min(3).max(140),branch:z.string().trim().min(1).max(180)}).strict()
 const oldFields={title:'Bionic',repo,branch:'main'}
 const previous={...oldFields,projectId:id}
 expect(legacy.safeParse(oldFields).success).toBe(true)
 expect(legacy.safeParse(previous).error?.issues).toMatchObject([{code:'unrecognized_keys',keys:['projectId']}])
 expect(projectActions.github.safeParse(previous).success).toBe(false)
 for(const selected of ['',id]){
  for(const [action,data] of [
   ['github',{url}],['list',{}],['folder',{}],['file',{}],['select',{id}],['combine',{title:'Два',ids:[id,id]}]
  ] as const){
   const payload=projectPayload(action,data,selected)
   expect(payload).not.toHaveProperty('projectId')
   expect(projectActions[action].safeParse(payload).success).toBe(true)
   expect(projectActions[action].safeParse({...payload,projectId:selected}).success).toBe(false)
  }
 }
 expect(projectActions.history.safeParse(projectPayload('history',{thread:'chat_1'},id)).success).toBe(true)
 expect(projectActions.history.safeParse({thread:'chat_1'}).success).toBe(false)
 expect(projectActions.deliverReport.safeParse({id:'job',revision:oid,token:id}).success).toBe(false)
 expect(projectActions.export.safeParse(projectPayload('export',{id:'job',revision:oid,format:'docx',path:'x'},id)).success).toBe(false)
})

describe('repository links through the existing GitHub client',()=>{
 it.each(['/','/tree/feature%2Freview','/tree/feature/review','.git'])('uses GitHub default or explicit branch for %s without passing available credentials',async suffix=>{
  const link=projectLink(url+suffix)
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(meta)).mockResolvedValueOnce(Response.json(head))
  const existing=vi.fn(()=> 'synthetic-only')
  const r=await resolveProjectLink(link,existing,AbortSignal.timeout(1000),()=>{},fetcher)
  const ref=suffix.startsWith('/tree/')?'feature/review':'develop'
  expect(r).toEqual({title:meta.name,repo,branch:ref,access:'approved-public'})
  expect(fetcher.mock.calls.map(([url,options])=>[url,options?.method,options?.redirect,new Headers(options?.headers).get('authorization')])).toEqual([
   ['https://api.github.com/repos/'+repo,'GET','error',null],
   ['https://api.github.com/repos/'+repo+'/commits/'+encodeURIComponent(ref),'GET','error',null]
  ])
  expect(existing).not.toHaveBeenCalled()
 })
 it.each([
  'https://github.com.evil.test/a/b','https://github.com@evil.test/a/b','https://github.com/a/b/blob/main/README.md',
  'https://github.com/a/../b','https://github.com/a/b/tree/%2e%2e','http://github.com/a/b',url+'?token=hidden'
 ])('rejects invalid or out-of-scope link %s',link=>{expect(()=>projectLink(link)).toThrow(/ссылк/i)})
 it('does not request the branch if the repository metadata disagrees or access has been revoked',async()=>{
  const f=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({...meta,full_name:'other/repo'}))
  await expect(resolveProjectLink(projectLink(url),()=>'',AbortSignal.timeout(1000),()=>{},f)).rejects.toThrow('не подтвердил')
  expect(f).toHaveBeenCalledTimes(1)
  const g=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(meta)),guard=vi.fn().mockImplementationOnce(()=>{}).mockImplementation(()=>{throw Error('Проект изменился')})
  await expect(resolveProjectLink(projectLink(url),()=>'',AbortSignal.timeout(1000),guard,g)).rejects.toThrow('Проект изменился')
  expect(g).toHaveBeenCalledTimes(1)
 })
 it('reports an unavailable link and uses an existing credential only for a separately approved private link',async()=>{
  const f=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:404}))
  await expect(resolveProjectLink(projectLink(url),()=>'',AbortSignal.timeout(1000),()=>{},f)).rejects.toThrow('Нет доступа')
  expect(f).toHaveBeenCalledTimes(1)
  const g=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:404}))
   .mockResolvedValueOnce(Response.json({...meta,private:true})).mockResolvedValueOnce(Response.json(head))
  expect((await resolveProjectLink(projectLink(url),()=> 'test-only',AbortSignal.timeout(1000),()=>{},g)).access).toBe('approved-credential')
  expect(g.mock.calls.map(([,opt])=>new Headers(opt?.headers).get('authorization'))).toEqual([null,'Bearer test-only','Bearer test-only'])
 })
})
