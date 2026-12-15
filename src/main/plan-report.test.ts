import {it,expect,vi} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {missionStore,executeMission} from './mission'
import {card,readPlan,publishPlan,destination} from './plan-report'
const s={githubRepo:'example/reports',githubBranch:'main'}
it('stores a short card while preserving the original completed plan after restart',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'plan-report-'))
 try{
  const store=missionStore(root,'demo')
  const responses=['1. Test','private long note','Отчёт '.repeat(2100)]
  const report=await executeMission(store,'demo','',[],async()=>({text:responses.shift()!,limited:false}),new AbortController().signal,()=>{})
  const ref={id:store.list()[0].id,scope:store.scope}
  expect(card(root,ref).content.length).toBeLessThan(400)
  expect(JSON.stringify(card(root,ref))).not.toContain('private long note')
  expect(readPlan(root,ref).report).toEqual(report)
  expect(()=>readPlan(root,{...ref,scope:'../../'})).toThrow()
  expect(()=>readPlan(root,{...ref,id:'../'})).toThrow()
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})
it('posts full UTF-8 once and verifies an existing identical file without rewriting',async()=>{
 const body='Полный отчёт'.repeat(5000),p=destination(s,body),sha='a'.repeat(40)
 const api=vi.fn().mockResolvedValueOnce(new Response('{}',{status:422}))
 .mockResolvedValueOnce(Response.json({sha}))
 .mockResolvedValueOnce(Response.json({type:'file',path:p,encoding:'base64',content:Buffer.from(body).toString('base64')}))
 expect(await publishPlan(s,'mockToken',body,api)).toContain('/blob/'+sha+'/'+p)
 expect(api.mock.calls.map(x=>x[1].method)).toEqual(['PUT','GET','GET'])
 expect(Buffer.from(JSON.parse(api.mock.calls[0][1].body).content,'base64').toString()).toBe(body)
 expect(destination(s,body+'x')).not.toBe(p)
})
it('rejects possible credentials and oversized reports before network access',async()=>{
 const api=vi.fn()
 for(const body of ['github_pat_test','password=12345678','x'.repeat(900001)])
  await expect(publishPlan(s,'key',body,api)).rejects.toThrow()
 expect(api).not.toHaveBeenCalled()
})
