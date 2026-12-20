import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import {createServer} from 'node:http'
import {createServer as allocate} from 'node:net'
import path from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import type {Browser,Page} from 'playwright'

const link='https://github.com/Dach1980/ai-research-dch-school/blob/main/lessons/a-11-1-2-les-a-0189.html'
const model='qwen/fixture-9b'
const diagram={section:'method',title:'Два шага',alt:'Два этапа проверки',caption:'Порядок проверки',nodes:[{title:'Шаг 1',detail:'Проверить ввод'},{title:'Шаг 2',detail:'Проверить вывод'}]}
type Reply={status?:string;code?:string;scope?:{revision:string};draft?:string;textSha256?:string;svgSha256?:string;approvalDigest?:string;targetBranch?:string;sha?:string;url?:string}
function parseTool(value:unknown):Reply{
 if(typeof value==='string'){
  try{return parseTool(JSON.parse(value))}catch{throw Error('Invalid synthetic tool output')}
 }
 if(Array.isArray(value))return parseTool(value[0]?.text??value[0])
 if(typeof value==='object'&&value&&'content' in value)return parseTool(value.content)
 assert.ok(value&&typeof value==='object')
 return value as Reply
}
const modelPlan=[
 ['open_github_lesson','read_lesson','create_lesson_draft'],
 ['lesson_draft_status','refine_lesson_diagram'],
 ['lesson_draft_status','preview_github_draft','request_github_draft'],
 ['lesson_draft_status','preview_github_draft','request_github_draft'],
]
const done=['DCH_LINK_FIRST_PASS','DCH_LINK_RESTART_PASS','DCH_LINK_CONSENT_REFUSED','DCH_LINK_CONSENT_ACCEPTED']
async function main(){
 assert.equal(process.platform,'win32');assert.equal(process.env.GITHUB_ACTIONS,'true')
 const base=path.resolve(process.argv[2]),testBundle=path.resolve(process.argv[3]),out=path.resolve(process.argv[4])
 const profile=fs.realpathSync(path.join(process.env.LOCALAPPDATA!,'DCH-Goose-16-user'))
 const configPath=path.join(profile,'config','config.yaml')
 const initialConfig=fs.readFileSync(configPath,'utf8')
 const firstInstall=JSON.parse(fs.readFileSync(path.join(profile,'dch-install.json'),'utf8'))
 assert.equal(firstInstall.model,model)
 assert.match(initialConfig,/qwen\/fixture-9b/)
 assert.match(initialConfig,/approve/)
 const folder=path.join(profile,'drafts')
 assert.deepEqual(fs.readdirSync(folder),[],'No link or content may be seeded before a user sends a message')
 // Keep the launcher's native settings byte-for-byte. Replace only transport in the disposable extraction.
 const stockBundle=path.join(base,'sidecar','dch-chat-mcp.cjs')
 const transportGate=path.join(folder,'ci-test-transport')
 const backup=fs.readFileSync(stockBundle)
 fs.writeFileSync(transportGate,'synthetic only')
 fs.copyFileSync(testBundle,stockBundle)
 fs.mkdirSync(out,{recursive:true})
 const {chromium}=createRequire(path.join(base,'sidecar','dch-chat-mcp.cjs'))('playwright') as typeof import('playwright')
 let phase=0,step=0,before:Reply|undefined,after:Reply|undefined,approvedBranch='',failure=''
 const seen:string[]=[]
 const endpoint=createServer(async(req,res)=>{
  try{
   if(req.method==='GET'&&req.url==='/v1/models'){res.end(JSON.stringify({data:[{id:model,object:'model'}]}));return}
   if(req.method==='GET'&&req.url==='/api/v1/models'){res.end(JSON.stringify({models:[{type:'llm',key:model,loaded_instances:[{id:model}]}]}));return}
   assert.equal(req.method,'POST');assert.equal(req.url,'/v1/chat/completions')
   const parts:Buffer[]=[];let bytes=0
   for await(const item of req){parts.push(item);bytes+=item.length;assert.ok(bytes<2_000_000)}
   const j=JSON.parse(Buffer.concat(parts).toString())
   assert.equal(j.model,model)
   const tools=(j.tools??[]).map((t:{function:{name:string}})=>t.function.name) as string[]
   assert.ok(!tools.some(n=>/(^|__)shell$/.test(n)))
   const id='fixture-'+phase+'-'+step
   const plan=modelPlan[phase]
   let answer='Лабораторная проверка',call:{name:string,arguments:string}|undefined
   if(tools.length){
    const previous=j.messages.filter((m:{role:string})=>m.role==='tool').at(-1)
    const value=step?parseTool(previous?.content):undefined
    const label=plan[step]
    if(label){
     const name=tools.find(v=>v.endsWith('__'+label)||v===label);assert.ok(name,JSON.stringify(tools))
     let args:Record<string,unknown>={}
     switch(label){
      case 'open_github_lesson':
       assert.ok(j.messages.some((m:{role:string,content:unknown})=>m.role==='user'&&JSON.stringify(m.content).includes(link)))
       args={url:link};break
      case 'read_lesson':
       assert.equal(value?.status,'SOURCE_PINNED');assert.equal(value?.scope?.revision,'a'.repeat(40));break
      case 'create_lesson_draft':
       args={base:'source',diagram,edits:[{section:'method',operation:'append',anchor:'Исходный абзац с описанием метода.',prose:['Пример: сравните два результата.','Вопрос: что поменялось? Ответ: один параметр.']}]};break
      case 'refine_lesson_diagram':
       assert.equal(value?.draft,before?.draft);args={base:value?.draft,diagram:{...diagram,title:'Уточнённая схема'}};break
      case 'preview_github_draft':
       assert.equal(value?.draft,after?.draft);args={draft:value?.draft};break
      case 'request_github_draft':
       assert.match(value?.approvalDigest??'',/^[a-f0-9]{64}$/)
       assert.match(value?.targetBranch??'',/^dch\/lesson-[a-f0-9]{24}$/)
       approvedBranch=value!.targetBranch!
       args={draft:after?.draft,approvalDigest:value?.approvalDigest};break
     }
     call={name,arguments:JSON.stringify(args)}
     seen.push(label)
    }else{
     if(phase===0){assert.equal(value?.status,'LOCAL_DRAFT');before=value}
     else if(phase===1){assert.equal(value?.status,'LOCAL_DRAFT');after=value;assert.equal(after?.textSha256,before?.textSha256);assert.notEqual(after?.svgSha256,before?.svgSha256)}
     else if(phase===2)assert.equal(value?.code,'PUBLICATION_NOT_APPROVED')
     else{assert.equal(value?.status,'GITHUB_DRAFT_PR');assert.equal(value?.sha,'c'.repeat(40));assert.equal(value?.url,'https://github.com/Dach1980/ai-research-dch-school/pull/43')}
     answer=done[phase]
    }
    step++
   }
   const created=Math.floor(Date.now()/1000),finish=call?'tool_calls':'stop'
   const tool=call&&{id:'test_'+phase+'_'+step,type:'function',function:call}
   if(j.stream){
    res.writeHead(200,{'content-type':'text/event-stream'})
    const msg=(delta:unknown,done:string|null)=>res.write('data: '+JSON.stringify({id,created,object:'chat.completion.chunk',model,choices:[{index:0,delta,finish_reason:done}]})+'\n\n')
    msg({role:'assistant'},null);msg(tool?{tool_calls:[{...tool,index:0}]}:{content:answer},null);msg({},finish);res.end('data: [DONE]\n\n')
   }else res.end(JSON.stringify({id,created,object:'chat.completion',model,choices:[{index:0,message:tool?{role:'assistant',content:null,tool_calls:[tool]}:{role:'assistant',content:answer},finish_reason:finish}],usage:{prompt_tokens:9,completion_tokens:9,total_tokens:18}}))
  }catch(e){failure=String(e);res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'Synthetic Desktop fixture failed'}}))}
 })
 const desktop=path.join(base,'goose','Goose.exe')
 const allowPath=path.join(profile,'drafts','synthetic-github.log')
 try{
  await new Promise<void>((resolve,reject)=>{endpoint.once('error',reject);endpoint.listen(1234,'127.0.0.1',()=>resolve())})
  for(phase=0;phase<4;phase++){
   step=0;approvedBranch=''
   const ports=allocate()
   const port=await new Promise<number>((resolve,reject)=>{ports.once('error',reject);ports.listen(0,'127.0.0.1',()=>{
    const a=ports.address();assert.ok(a&&typeof a==='object');ports.close(()=>resolve(a.port))
   })})
   const child=spawn(desktop,['--user-data-dir='+path.join(profile,'electron'),'--remote-debugging-address=127.0.0.1','--dir',path.join(profile,'workspace')],{
    cwd:path.join(profile,'workspace'),env:{...process.env,GOOSE_PATH_ROOT:profile,GOOSE_TELEMETRY_ENABLED:'false',GOOSE_LOCALE:'en-US',
     ENABLE_PLAYWRIGHT:'1',PLAYWRIGHT_DEBUG_PORT:String(port),GOOSE_PROVIDER:'lmstudio',GOOSE_MODEL:model,LMSTUDIO_HOST:'http://127.0.0.1:1234',
     LMSTUDIO_API_KEY:'fixture-only'},windowsHide:false,stdio:'ignore'})
   let browser:Browser|undefined,page:Page|undefined
   try{
    const limit=Date.now()+28_000
    while(Date.now()<limit&&!browser){try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:1000})}catch{await sleep(300)}}
    assert.ok(browser)
    while(Date.now()<limit&&!page){page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url()!=='about:blank');if(!page)await sleep(150)}
    assert.ok(page)
    const input=page.getByTestId('chat-input');await input.waitFor({timeout:25_000})
    const prompt=[link+' Улучши текст и добавь схему. Только локальный черновик.','После перезапуска уточни только схему.','Покажи точные изменения и запроси согласие. Запись отклоняю.','Покажи этот черновик и запроси отдельное подтверждение.'][phase]
    await input.fill(prompt);await input.press('Enter')
    const ready=page.getByText(done[phase],{exact:true}).first()
    const accept=page.getByRole('button',{name:'Allow Once',exact:true}).filter({visible:true}).last()
    const submitFalse=page.getByRole('button',{name:'Submit',exact:true}).filter({visible:true}).last()
    const deadline=Date.now()+58_000
    let cancelled=false
    while(Date.now()<deadline&&!(await ready.isVisible())){
     if(failure)throw Error(failure)
     if(await accept.isVisible()&&await accept.isEnabled()){await accept.click();await sleep(400)}
     else if(phase>=2&&approvedBranch&&!cancelled&&await submitFalse.isVisible()){
      const exact=page.getByText(/Создать черновой PR/).filter({visible:true}).first()
      await exact.waitFor({timeout:7000})
      assert.ok((await exact.innerText()).includes(approvedBranch))
      assert.ok(!fs.readFileSync(allowPath,'utf8').includes('FIXTURE_WRITE_'),'Transport wrote before explicit approval')
      await page.screenshot({path:path.join(out,'dch-native-mcp-exact-preview-'+phase+'.png')})
      if(phase===3){
       const yes=page.getByRole('checkbox',{name:'Подтверждаю точные файлы и ветку'}).filter({visible:true}).last()
       await yes.check({timeout:5000})
      }
      await submitFalse.click();cancelled=true
     }else await sleep(125)
    }
    await ready.waitFor({timeout:2000})
    if(phase>=2)assert.equal(cancelled,true,'No native explicit answer')
    if(phase===2)assert.ok(!fs.readFileSync(allowPath,'utf8').includes('FIXTURE_WRITE_'))
    await page.screenshot({path:path.join(out,`dch-from-clean-launch-phase-${phase}.png`)})
   }catch(e){await page?.screenshot({path:path.join(out,`diagnostic-clean-${phase}.png`)}).catch(()=>{});throw e}
   finally{await browser?.close().catch(()=>{});if(child.pid&&child.exitCode===null)spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',timeout:9000});await sleep(1300)}
  }
  assert.deepEqual(fs.readFileSync(allowPath,'utf8').trim().split(/\r?\n/),['REPO_METADATA','REVISION_PIN','TREE_PIN','BLOB_FETCH','FIXTURE_WRITE_BRANCH','FIXTURE_WRITE_COMMIT','FIXTURE_WRITE_DRAFT_PR'])
  assert.equal(seen.length,11)
  const revisions=fs.readdirSync(folder,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()&&/^revision-\d{3}\.json$/.test(e.name))
  assert.equal(revisions.length,2)
  console.log('DCH_ACTUAL_DESKTOP_SINGLE_LINK_PASS pinned=1 restart=1 svg_only=1 native_refusal_writes=0 native_approval_fixture_writes=3 live_writes=0 fixture_github_and_model=1')
 }finally{
  fs.writeFileSync(stockBundle,backup)
  fs.rmSync(transportGate,{force:true})
  endpoint.closeAllConnections();endpoint.close()
 }
}
void main().catch(e=>{console.error(e);process.exitCode=1})
