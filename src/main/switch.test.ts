import {it,expect} from 'vitest'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {ledger,prepare,queue,reserve,scan,switchRead,hash} from './switch'
const s={githubRepo:'owner/repo',githubBranch:'feature/switch'}
const signal=new AbortController().signal
const body='Тест рецензии'
const blob={path:'docs/audit/reviews/'+hash('report')+'.dot.md',type:'blob',sha:createHash('sha1').update('blob '+Buffer.byteLength(body)+'\0'+body).digest('hex')}
const row=queue([blob])[0]
it('MCP returns task and dot review without hidden paths',async()=>{
 const rows=await switchRead('dch_queue',()=>scan(s,'secret',signal,async url=>{
  expect(String(url)).toContain('feature%2Fswitch')
  return Response.json({tree:[blob,{...blob,path:'docs/tasks/QA.md'},{...blob,path:'docs/tasks/../oops.md'}]})
 }))
 expect(rows).toHaveLength(2)
 expect(rows[0]).toEqual(row)
})
it('reads exact UTF8 blob and rejects substituted bytes',async()=>{
 const read=(text:string)=>switchRead('dch_source',()=>prepare(s,'secret',row,signal,async()=>Response.json({...blob,type:'file',content:Buffer.from(text).toString('base64'),encoding:'base64',size:Buffer.byteLength(text)})))
 expect((await read(body)).prompt).toContain(body)
 await expect(read('changed')).rejects.toThrow()
})
it('blocks duplicate across machines and allows changed task',async()=>{
 let claimed=false
 const put:typeof fetch=async(_,opts)=>{
  expect(opts?.method).toBe('PUT')
  expect(JSON.parse(String(opts?.body)).sha).toBeUndefined()
  if(claimed)return new Response('',{status:422})
  claimed=true
  return Response.json({content:{path:row.claim},commit:{sha:blob.sha}},{status:201})
 }
 await reserve(s,'secret',row,signal,put)
 await expect(reserve(s,'secret',row,signal,put)).rejects.toThrow()
 expect(queue([blob,{...blob,path:row.claim}])[0].state).toBe('Зарезервировано')
 expect(queue([blob,{...blob,path:row.result}])[0].state).toBe('Опубликовано')
 expect(queue([{...blob,sha:'a'.repeat(40)}])[0].id).not.toBe(row.id)
})
it('limits launches across restarts and isolates branches',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'switch-'))
 try{
  const log=ledger(root,s)
  log.start(row.id,12000)
  expect(()=>ledger(root,s).start(row.id,1)).toThrow()
  log.save(row.id,body)
  expect(ledger(root,s).read(row.id)).toBe(body)
  expect(ledger(root,{...s,githubBranch:'main'}).state(row.id)).toBe('')
  for(let i=0;i<4;i++)log.start(hash(String(i)),6000)
  expect(()=>log.check(1)).toThrow()
  expect(()=>log.read('../test')).toThrow()
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})
