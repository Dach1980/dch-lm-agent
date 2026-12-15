import {it,expect,vi} from 'vitest'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {connectPrompt,connectResult,connectSources,deliverSwitchResult,readConnectJob,type ConnectJob} from './switch-connect'
import {gooseTextEnvironment,requireChatMode,switchGooseLocal} from './switch-local'
import {ledger,hash} from './switch'

const revision='a'.repeat(40), tree='b'.repeat(40), taskSha='d'.repeat(40)
const signal=new AbortController().signal
const metadata={repo:'owner/repo',taskPath:'docs/audit/tasks/TEST.md',taskSha,version:'4.0.0-alpha.3.2'}
function fixture(file:string,text:string,operation:ConnectJob['operation']='source-review'){
 const d:ConnectJob={version:1,id:'TEST-01',operation,revision,mode:'report',sources:[{path:file,start:1,end:2}],criterion:'Дай проверяемый результат, укажи ограничения.'}
 const buf=Buffer.from(text),blob=createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex')
 const fn=(kind='ok'):typeof fetch=>vi.fn(async input=>{
  const url=String(input)
  if(url.endsWith('/git/commits/'+revision))return Response.json({sha:kind==='revision'?taskSha:revision,tree:{sha:tree}})
  if(url.endsWith('/git/trees/'+tree+'?recursive=1'))return Response.json({sha:tree,tree:kind==='missing'?[]:[{path:file,mode:kind==='symlink'?'120000':'100644',type:'blob',sha:blob,size:buf.length}]})
  if(url.endsWith('/contents/'+file+'?ref='+revision)){
   if(kind==='missingContent')return new Response('',{status:404})
   return Response.json({type:'file',path:file,sha:blob,size:buf.length,encoding:'base64',content:(kind==='blob'?Buffer.alloc(buf.length,65):buf).toString('base64')})
  }
  throw Error('Unexpected request '+url)
 })
 return {d,blob,fn}
}
const bionic={githubRepo:'owner/bionic',githubBranch:'work'}
const family={githubRepo:'owner/family',githubBranch:'work'}
const allow=async()=>true
it('Bionic fixture passes real pinned lines and verifies the error branch without claiming PostgreSQL tests',async()=>{
 const file='src/worker.rs', line='Err(_) => mark_failed(),'
 const f=fixture(file,'match embeddings {\n'+line+'\n}')
 const fetcher=f.fn()
 const sources=await connectSources(bionic,'',f.d,allow,signal,fetcher)
 expect(fetcher).toHaveBeenCalledTimes(3)
 expect(connectPrompt(f.d,sources)).toContain(line)
 const result=connectResult(JSON.stringify({claims:[{text:'Есть отдельная ветка ошибки.',citations:[{path:file,start:2,end:2,quote:line}]}],limitations:['PostgreSQL не запускался.']}),f.d,sources,{...metadata,repo:bionic.githubRepo})
 expect(result).toContain('/blob/'+revision+'/'+file+'#L2-L2')
 expect(result).toContain('"testsExecuted": []')
 expect(result).toContain('PostgreSQL не запускался.')
 expect(result).toContain(f.blob)
 expect(result).toContain(taskSha)
})
it('Family exercise cites both conflicting values and does not pick one in the answer key',async()=>{
 const file='docs/example.md', a='A: глубина 60 см.',b='B: глубина 90 см.'
 const f=fixture(file,a+'\n'+b,'training-exercise')
 const sources=await connectSources(family,'',f.d,allow,signal,f.fn())
 const prompt=connectPrompt(f.d,sources)
 expect(prompt).toContain('упражнение и эталон')
 expect(prompt).toContain(a);expect(prompt).toContain(b)
 const claim={text:'Упражнение: сравните A и B. Эталон: обе версии сохраняем, достоверная глубина не установлена.',citations:[{path:file,start:1,end:2,quote:a+'\n'+b}]}
 const result=connectResult(JSON.stringify({claims:[claim],limitations:[]}),f.d,sources,{...metadata,repo:family.githubRepo})
 expect(result).toContain('QUOTES_VERIFIED');expect(result).toContain('обе версии сохраняем')
 const falseQuote=connectResult(JSON.stringify({claims:[{...claim,text:'Глубина точно 70 см.',citations:[{path:file,start:1,end:1,quote:'70 см'}]}],limitations:[]}),f.d,sources,metadata)
 expect(falseQuote).toContain('UNVERIFIED');expect(falseQuote).not.toContain('70 см')
})
it('refusal and chat-only fetch no sources; rewritten or missing material fails closed',async()=>{
 const f=fixture('src/worker.rs','one\ntwo'), fetcher=f.fn()
 await expect(connectSources(bionic,'',f.d,async()=>false,signal,fetcher)).rejects.toThrow('не прочитаны')
 await expect(connectSources(bionic,'',{...f.d,mode:'chat-only'},allow,signal,fetcher)).rejects.toThrow('chat-only')
 expect(fetcher).not.toHaveBeenCalled()
 for(const k of ['revision','missing','missingContent','symlink','blob'])await expect(connectSources(bionic,'',f.d,allow,signal,f.fn(k))).rejects.toThrow()
 const secret=fixture('src/worker.rs','api_key = abcdef1234\nbody')
 await expect(connectSources(bionic,'',secret.d,allow,signal,secret.fn())).rejects.toThrow('секреты')
 const spec=(x:unknown)=>'~~~dch-connect\n'+JSON.stringify(x)+'\n~~~'
 expect(readConnectJob('legacy task')).toBeUndefined()
 expect(readConnectJob(spec(f.d))).toEqual(f.d)
 for(const p of ['../../secrets.txt','https://outside.test/a.txt','private-keys/a.txt'])
  expect(()=>readConnectJob(spec({...f.d,sources:[{path:p,start:1,end:2}]}))).toThrow()
})
it('restart prevents duplicate launches, isolates profiles and retries delivery without regeneration',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-connect-'))
 const one=path.join(root,'bionic'), two=path.join(root,'pro'), id=hash('task'), result='docs/audit/reports/switch-'+id+'-result.md'
 let modelCalls=0
 try{
  const log=ledger(one,bionic)
  log.start(id,110)
  log.save(id,'saved answer '+(++modelCalls))
  const restarted=ledger(one,bionic)
  expect(restarted.state(id)).toBe('Готово локально')
  expect(()=>restarted.start(id,20)).toThrow()
  expect(ledger(two,bionic).state(id)).toBe('')
  expect(()=>ledger(two,bionic).read(id)).toThrow()
  expect(ledger(one,family).state(id)).toBe('')
  const saved=restarted.read(id)
  await expect(deliverSwitchResult(bionic,'',result,saved,signal,async()=>new Response('',{status:503}))).rejects.toThrow('Локальный результат сохранён')
  expect(restarted.read(id)).toBe(saved)
  let ambiguousWrites=0
  const verify:typeof fetch=async (input,opts)=>{
   const href=String(input)
   if(opts?.method==='PUT'){ambiguousWrites++;return new Response('',{status:503})}
   if(href.includes('/commits/'))return Response.json({sha:revision})
   return Response.json({type:'file',encoding:'base64',path:result,content:Buffer.from(saved).toString('base64')})
  }
  expect(await deliverSwitchResult(bionic,'',result,restarted.read(id),signal,verify)).toContain(revision)
  expect([modelCalls,ambiguousWrites]).toEqual([1,1])
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})
it('requires local LM Studio and confirmed ACP Chat Only before supplying text',()=>{
 const local=switchGooseLocal({baseUrl:'http://127.0.0.1:1234/v1',model:'local',apiKey:''})
 expect(gooseTextEnvironment(local)).toMatchObject({GOOSE_MODE:'chat',OPENAI_HOST:'http://127.0.0.1:1234',GOOSE_PROVIDER:'openai'})
 expect(()=>switchGooseLocal({baseUrl:'https://remote.test/v1',model:'local',apiKey:''})).toThrow()
 expect(()=>requireChatMode({modes:{currentModeId:'auto'}})).toThrow('не переданы')
 expect(()=>requireChatMode({})).toThrow('не переданы')
 expect(()=>requireChatMode({modes:{currentModeId:'chat'}})).not.toThrow()
})

it('does not accept an invalid JSON answer for the actual demo task',()=>{
 const task=readConnectJob(fs.readFileSync(new URL('../../docs/audit/tasks/DCH-CONNECT-01.md',import.meta.url),'utf8'))!
 expect(task.id).toBe('DCH-CONNECT-01')
 const output=connectResult('Я всё проверил.',task,[],metadata)
 expect(output).toContain('"status": "UNVERIFIED"')
 expect(output).toContain('"modelClaimsWithMatchedQuotes": []')
 expect(output).not.toContain('Я всё проверил.')
})
