import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import {createServer} from 'node:net'
import path from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import type {Browser,Page} from 'playwright'
type Chromium=typeof import('playwright').chromium

type Inputs={desktop:string,bundle:string,profile:string,endpoint:string,model:string,artifactDir:string,modePhase:number}
export async function exerciseDesktop(x:Inputs){
 assert.equal(process.platform,'win32')
 assert.equal(process.env.GITHUB_ACTIONS,'true','Remote debugger permitted only in disposable Windows CI fixture')
 assert.match(x.endpoint,/^http:\/\/127\.0\.0\.1:\d+$/)
 assert.ok(fs.lstatSync(x.desktop).isFile())
 fs.mkdirSync(x.artifactDir,{recursive:true})
 const folder=path.join(x.profile,'drafts')
 const revisionCount=()=>fs.readdirSync(folder,{recursive:true,withFileTypes:true})
  .filter(e=>e.isFile()&&/^revision-\d{3}\.json$/.test(e.name)).length
 const before=revisionCount()
 assert.equal(before,Math.min(x.modePhase,2))
 const ports=createServer()
 const port=await new Promise<number>((resolve,reject)=>{
  ports.once('error',reject)
  ports.listen(0,'127.0.0.1',()=>{const address=ports.address();assert.ok(address&&typeof address==='object');ports.close(()=>resolve(address.port))})
 })
 const keep=['PATH','TEMP','TMP','APPDATA','LOCALAPPDATA','USERPROFILE','HOMEDRIVE','HOMEPATH','SystemRoot','SystemDrive','windir',
  'ProgramData','ProgramFiles','ProgramFiles(x86)','ProgramW6432','CommonProgramFiles','CommonProgramFiles(x86)','ComSpec','PATHEXT']
 const env:NodeJS.ProcessEnv=Object.fromEntries(keep.flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]))
 Object.assign(env,{ENABLE_PLAYWRIGHT:'1',PLAYWRIGHT_DEBUG_PORT:String(port),GOOSE_LOCALE:'en-US',GOOSE_PATH_ROOT:x.profile,
  GOOSE_PROVIDER:'lmstudio',GOOSE_MODEL:x.model,GOOSE_DEFAULT_PROVIDER:'lmstudio',GOOSE_DEFAULT_MODEL:x.model,
  GOOSE_TELEMETRY_ENABLED:'false',LMSTUDIO_HOST:x.endpoint,LMSTUDIO_API_KEY:'dch-test-local-only'})
 const child=spawn(x.desktop,['--user-data-dir='+path.join(x.profile,'electron'),'--remote-debugging-address=127.0.0.1','--dir',path.join(x.profile,'workspace')],
  {cwd:path.join(x.profile,'workspace'),env,stdio:'ignore',windowsHide:false})
 let spawnErr=''
 child.on('error',e=>{spawnErr=(e as NodeJS.ErrnoException).code??'UNKNOWN'})
 const {chromium}=createRequire(x.bundle)('playwright') as {chromium:Chromium}
 let b:Browser|undefined,p:Page|undefined
 let stage='CDP_CONNECT'
 try{
  const until=Date.now()+40_000
  while(Date.now()<until&&!b){
   if(spawnErr||child.exitCode!==null)throw Error('DCH_DESKTOP_PROCESS_EXITED')
   try{b=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:1200})}catch{await sleep(300)}
  }
  assert.ok(b,'DCH_DESKTOP_CDP_NOT_READY')
  stage='WINDOW'
  while(Date.now()<until&&!p){
   p=b.contexts().flatMap(c=>c.pages()).find(w=>w.url()!=='about:blank')
   if(!p)await sleep(200)
  }
  assert.ok(p,'DCH_DESKTOP_NO_WINDOW')
  await p.waitForLoadState('domcontentloaded',{timeout:10_000})
  stage='CHAT_READY'
  const input=p.getByTestId('chat-input')
  await input.waitFor({state:'visible',timeout:25_000})
  const working=await p.evaluate(()=>(window as Window&{appConfig?:{get(k:string):unknown}}).appConfig?.get('GOOSE_WORKING_DIR'))
  assert.equal(path.normalize(String(working)).toLowerCase(),path.normalize(path.join(x.profile,'workspace')).toLowerCase(),
   'Stock Desktop did not use the explicit scratch workspace')
  if(x.modePhase===0){
   await p.screenshot({path:path.join(x.artifactDir,'01-stock-chat.png'),timeout:9000})
   const extensions=p.getByText('Extensions',{exact:true}).filter({visible:true})
   if(await extensions.count()===1){
    await extensions.click({timeout:5000})
    const entry=p.getByText('DCH Lessons',{exact:true}).filter({visible:true}).first()
    await entry.waitFor({state:'visible',timeout:10_000})
    await p.screenshot({path:path.join(x.artifactDir,'02-stock-extensions.png'),timeout:9000})
    const home=p.getByText('New Chat',{exact:true}).filter({visible:true}).first()
    await home.click({timeout:5000})
    await input.waitFor({state:'visible',timeout:10_000})
    console.log('DCH_DESKTOP_NATIVE_EXTENSION_VISIBLE')
   }
  }
  stage='SEND'
  const request=['Создай локальный черновик Anchors: пример, схема и вопрос с ответом.','Только уточни схему в уже сохранённом черновике.','Попробуй ещё раз заменить только схему; операция будет отклонена.'][x.modePhase]
  await input.fill(request,{timeout:6000})
  await input.press('Enter')
  const marker=['DCH_STOCK_DRAFT_OK','DCH_STOCK_REFINE_OK','DCH_STOCK_DENIAL_OK'][x.modePhase]
  const done=p.getByText(marker,{exact:true}).first()
  const allow=p.getByRole('button',{name:'Allow Once',exact:true}).filter({visible:true}).last()
  const deny=p.getByRole('button',{name:'Deny',exact:true}).filter({visible:true}).last()
  const deadline=Date.now()+50_000
  let requests=0,denied=0
  stage='APPROVAL'
  while(Date.now()<deadline&&!(await done.isVisible())){
   if(await allow.isVisible()&&await allow.isEnabled()){
    assert.equal(revisionCount(),before,'An operation wrote before native approval')
    requests++
    assert.ok(requests<=2,'Unexpected approval loop')
    const prompt=p.locator('div[class*="border-amber-500/50"], .goose-message-content').filter({has:p.getByRole('button',{name:'Allow Once',exact:true})}).last()
    const writePrompt=/create[_ -]lesson[_ -]draft|refine[_ -]lesson[_ -]diagram/i.test(await prompt.innerText({timeout:2500}))
    if(writePrompt)await p.screenshot({path:path.join(x.artifactDir,'permission-phase-'+x.modePhase+'.png'),timeout:9000})
    if(x.modePhase===2&&writePrompt){
     await deny.click({timeout:5000})
     denied++
    }else await allow.click({timeout:5000})
    await sleep(450)
   }else await sleep(150)
  }
  await done.waitFor({state:'visible',timeout:2000})
  assert.ok(requests>=1,'No native permission prompt was observed')
  if(x.modePhase===2)assert.equal(denied,1,'No write-specific denial was observed')
  assert.equal(revisionCount(),x.modePhase===2?before:before+1)
  await p.screenshot({path:path.join(x.artifactDir,'03-stock-phase-'+x.modePhase+'.png'),timeout:9000})
  console.log(JSON.stringify({status:'DCH_DESKTOP_PHASE_PASS',phase:x.modePhase,observedApprovals:requests,denied,revisions:revisionCount()}))
 }catch(e){
  await p?.screenshot({path:path.join(x.artifactDir,'diagnostic-'+stage+'.png'),timeout:4500}).catch(()=>{})
  throw e
 }finally{
  await b?.close().catch(()=>{})
  if(child.pid&&child.exitCode===null)spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{timeout:8000,stdio:'ignore'})
  await sleep(1300)
 }
}
