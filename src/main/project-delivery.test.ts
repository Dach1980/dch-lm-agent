import {expect,it,vi} from 'vitest'
import {createHash} from 'node:crypto'
import {deliverProjectReport,type RemotePackage} from './project-delivery'
import {cleanReport,reportMarkdown,type ProjectReport} from './project-report'
import {reportPathFixture,quotePathFixture} from './project-report-fixtures'

const target={githubRepo:'owner/preview-reports',githubBranch:'review-area'}
const body='<!-- DCH_PROJECT_REPORT_V1 -->\nОчищенное сообщение.\n'
const digest=createHash('sha256').update(body).digest('hex')
const pkg={body,digest,path:'docs/audit/reports/project-report-10'+'a'.repeat(30)+'-blind-'+digest.slice(0,24)+'.md'}
const first='1'.repeat(40),next='2'.repeat(40)
function stub(kind:'success'|'lost'|'offline'|'conflict'|'existing'|'different'|'ambiguous',pkg:RemotePackage=defaultPackage){
 const {body}=pkg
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
   remote=Buffer.from(input.fileChanges.additions[0].contents,'base64').toString('utf8');current=next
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
const defaultPackage=pkg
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

const report:ProjectReport={
 schema:1,id:'10'+'b'.repeat(30),revision:first,createdAt:'2026-12-18T06:20:00Z',goal:'Проверить синтетические материалы',
 answer:reportPathFixture+'\n'+String.raw`Ссылка: file:///C:/Test Folder/версия.txt | //server/share name/лист.pdf | Готово.`,
 status:'DONE',projectId:'test',projectTitle:'Тест',build:{sha:first,version:'test'},model:'fixture',
 requests:1,durationMs:2,evidence:[],sources:[{id:'one',start:0,text:quotePathFixture}],warnings:[]
}
it.each(['report','blind'] as const)('sends exactly the redacted %s preview bytes through the HTTP transport, without mutating the local report',async kind=>{
 const original=JSON.stringify(report),markdown=reportMarkdown(report)
 const preview=cleanReport(report,kind,[])
 const expected=[
  '<!-- DCH_PROJECT_REPORT_V1 -->',
  ...(kind==='report'?['# Очищенный отчёт DCH','','Статус: Завершён локально, требуется проверка человеком','',
   'Пути ответа: [путь скрыт] | [путь скрыт] | [путь скрыт] | Итог без изменений.',
   'Ссылка: [путь скрыт] | [путь скрыт] | Готово.','',
   'Смысл выводов требует независимой проверки. Ниже только очищенные фрагменты.','']:
   ['# Материалы для независимой проверки','',
    'Сопоставьте первичные фрагменты. Отдельно отметьте подтверждённое, расхождения и сведения, которых не хватает. Для каждого замечания укажите номер источника.','']),
  '## Источник 1','','> Цитата: [путь скрыт] | «[путь скрыт]» — обычный текст.','',''
 ].join('\n')
 expect(preview.body).toBe(expected)
 const http=stub('success',{...preview,body:expected})
 expect((await deliverProjectReport(target,preview,'fake-test-token',()=>{},AbortSignal.timeout(4000),http.fetcher)).status).toBe('PUBLISHED')
 expect(http.posts()).toBe(1)
 expect(JSON.stringify(report)).toBe(original)
 expect(reportMarkdown(report)).toBe(markdown)
 expect(markdown).toContain(quotePathFixture)
 expect(markdown).toContain(reportPathFixture)
})
it.each(['report','blind'] as const)('blocks ambiguous paths in %s without a preview token or any HTTP request',async kind=>{
 const fetcher=vi.fn<typeof fetch>()
 const sourceCases=[String.raw`D:\Client Files\demo.txt находится здесь`,String.raw`«\\Сервер\Архив с пробелами`,String.raw`D:/Private/demo.txt D:\Client Files\demo.txt`]
 for(const text of sourceCases){
  const ambiguous=kind==='report'?{...report,answer:text}:{...report,sources:[{id:'one',start:0,text}]}
  await expect((async()=>{
   const preview=cleanReport(ambiguous,kind,[])
   return deliverProjectReport(target,preview,'fake-test-token',()=>{},AbortSignal.timeout(4000),fetcher)
  })()).rejects.toThrow('Публикация заблокирована: не удалось определить границы локального пути')
 }
 expect(fetcher).not.toHaveBeenCalled()
})
