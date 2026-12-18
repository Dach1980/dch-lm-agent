import {createHash} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {expect,it} from 'vitest'
import {compactResult,desktopQueue,readUsage,sourceReview} from './dch-connect03'
import {connectPrompt,connectResult,connectSources,deliverSwitchResult} from './switch-connect'
import {ledger,prepare,queue,reserveSwitchAttempt} from './switch'
import fixture from './dch-connect02-fixture.json'
const pin='bcc9dd84b05ff45fe315ae9d23c43fbbea1e6be9'
const repo='Dach1980/dch-lm-agent', git={githubRepo:repo,githubBranch:'work'}
const blob=(text:string)=>createHash('sha1').update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex')
const file=(path:string,text:string)=>({path,sha:blob(text),type:'file',content:Buffer.from(text).toString('base64'),encoding:'base64',size:Buffer.byteLength(text)})
const primary='docs/audit/tasks/DCH-CONNECT-01.md',secondary='docs/audit/tasks/DCH-CONNECT-02-DELIVERY.md'
const blocked='docs/audit/tasks/TRAINING.md'
it('uses the existing queue and two real task descriptors, without export of source or ineligible jobs',async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'dch09-'))
 try{
  const store=ledger(folder,git)
  const another=fs.readFileSync(secondary,'utf8')
  const files=[file(primary,fixture.task),file(secondary,another),file(blocked,fixture.task.replace('source-review','training-exercise'))]
  const rows=files.map(x=>({path:x.path,sha:x.sha,type:'blob'}))
  let puts=0,sourceReads=0
  const fetcher:typeof fetch=async(url,o)=>{
   if(o?.method!=='GET')puts++
   const u=String(url)
   if(u.includes('/git/trees/'))return Response.json({tree:rows})
   const called=files.find(x=>u.includes('/contents/'+x.path+'?'))
   if(called)return Response.json(called)
   sourceReads++;throw Error('not a task descriptor')
  }
  const first=await desktopQueue(git,'',store,()=>{},undefined,fetcher)
  expect(first).toMatchObject({status:'OK',truncated:false,jobs:[
   {label:'DCH-CONNECT-01',status:'READY',revision:fixture.revision},
   {label:'DCH-CONNECT-02-DELIVERY',status:'READY',revision:pin}
  ]})
  const row=queue(rows)[0]
  store.start(row.id,500)
  expect((await desktopQueue(git,'',store,()=>{},undefined,fetcher)).jobs).toEqual(expect.arrayContaining([
   expect.objectContaining({jobId:row.id,status:'BLOCKED',reason:'ATTEMPT_ALREADY_REGISTERED'})
  ]))
  expect(puts).toBe(0);expect(sourceReads).toBe(0)
  expect(sourceReview(fixture.task.replace('source-review','training-exercise'))).toBeUndefined()
  // The operator's earlier list cannot pin an edited task descriptor at the old content hash.
  const changed:typeof fetch=async()=>Response.json(file(primary,fixture.task+'\nupdated'))
  await expect(prepare(git,'',row,AbortSignal.timeout(2000),changed)).rejects.toThrow('изменился')
  // An approved task must still verify the underlying source revision, not only its queue hash.
  const job=sourceReview(fixture.task)!
  const badPin:typeof fetch=async()=>Response.json({sha:pin,tree:{sha:'c'.repeat(40)}})
  await expect(connectSources(git,'',job,async()=>true,AbortSignal.timeout(2000),badPin)).rejects.toThrow('не подтверждён')
 }finally{fs.rmSync(folder,{recursive:true,force:true})}
})
it('keeps the compact result bounded, omits secret/source/path/false claims, retains real links and observed usage',()=>{
 const job=sourceReview(fixture.task)!
 const sources=[{path:'src/main/mission.ts',sha:fixture.blob,start:111,end:111,lines:['exact internal source line for the quote']}]
 expect(connectPrompt(job,sources)).toContain(job.revision)
 const cite={path:sources[0].path,start:111,end:111,quote:sources[0].lines[0]}
 const claims=['Есть ограничение подписи',cite.quote,'local C:\\Users\\operator\\private.txt','output password: TOPSECRET9876'].map(text=>({text,citations:[cite]}))
 const receipt=connectResult(JSON.stringify({claims:[...claims,{text:'false assertion',citations:[{...cite,quote:'false'}]}],limitations:['raw private note']}),job,sources,{repo,taskPath:primary,taskSha:blob(fixture.task),version:'preview'})
 const usage=readUsage({inputTokens:17,outputTokens:4})
 expect(readUsage({used:99,size:16384})).toBeUndefined()
 const summary=compactResult(receipt,sources,{repo,revision:job.revision,model:'local-qwen',token:'TOPSECRET9876',apiKey:'',usage})
 expect(summary).toMatchObject({status:'PARTIAL',revision:job.revision,model:'local-qwen',tokens:{inputTokens:17,outputTokens:4}})
 expect(summary.summary).toEqual(expect.arrayContaining([expect.objectContaining({text:'Есть ограничение подписи'})]))
 expect(summary.evidence).toMatchObject({matched:4,modelLimitations:1,rejected:1,hiddenText:3,reasons:['QUOTE_MISMATCH']})
 const payload=JSON.stringify(summary)
 expect(payload).toContain('#L111-L111')
 for(const v of [cite.quote,'operator','TOPSECRET','false assertion','raw private note'])expect(payload).not.toContain(v)
 expect(payload.length).toBeLessThan(1721)
})
it('a delivery failure does not consume another model turn, even with a reopened ledger',async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'dch09-'))
 try{
  const row=queue([{path:secondary,sha:'a'.repeat(40),type:'blob'}])[0],store=ledger(folder,git)
  let calls=0
  const signal=AbortSignal.timeout(3000)
  const reserve:typeof fetch=async()=>Response.json({content:{path:row.claim},commit:{sha:'b'.repeat(40)}},{status:201})
  await reserveSwitchAttempt(git,'',row,store,1,signal,()=>{},()=>{},reserve)
  calls++;store.save(row.id,'local saved')
  const methods:string[]=[]
  const fail:typeof fetch=async(_,o)=>{methods.push(o!.method!);return new Response('',{status:503})}
  await expect(deliverSwitchResult(git,'',row.result,store.read(row.id),signal,fail)).rejects.toThrow('Локальный результат сохранён')
  expect(methods).toEqual(['PUT','GET'])
  const reopened=ledger(folder,git)
  expect(reopened.read(row.id)).toBe('local saved')
  await expect(reserveSwitchAttempt(git,'',row,reopened,1,signal,()=>{},()=>{},reserve)).rejects.toThrow('Повторный запуск')
  expect(calls).toBe(1)
 }finally{fs.rmSync(folder,{recursive:true,force:true})}
})
