import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {createServer} from 'node:http'
import type {AddressInfo} from 'node:net'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {exerciseDesktop} from './desktop-fixture'

const markerModel='dch-fixture-not-qwen'
const exactHash='28fa14d27b010c9f65b9e52d196c3ff86018a0f06f6ee363bb30650561a3d7e4'
const digest=(s:Buffer)=>createHash('sha256').update(s).digest('hex')
type Result={status:string,draft:string,textSha256:string,svgSha256:string,published:boolean,paragraphs?:{section:string,anchors:string[]}[]}
function toolResult(text:unknown):Result{
 if(typeof text==='string'){
  try{const value=JSON.parse(text);if(typeof value.status==='string'||value.paragraphs)return value;if(Array.isArray(value))return toolResult(value);if(value.content)return toolResult(value.content)}catch{}
  throw Error('DCH_FIXTURE_UNEXPECTED_TOOL_TEXT '+text.slice(0,140))
 }
 if(Array.isArray(text))return toolResult(text.find(x=>x.type==='text')?.text)
 throw Error('DCH_FIXTURE_UNEXPECTED_TOOL_CONTENT')
}
async function main(){
 if(process.argv.length!==5)throw Error('Expected stock goose executable, renderer JS, pinned Anchors HTML')
 const goose=path.resolve(process.argv[2]), renderer=path.resolve(process.argv[3]), source=path.resolve(process.argv[4])
 const original=fs.readFileSync(source)
 const synthetic=process.env.DCH_STOCK_SYNTHETIC==='1'
 const inputSha=digest(original)
 if(!synthetic)assert.equal(inputSha,exactHash)
 const repo=synthetic?'example/synthetic':'Dach1980/ai-research-dch-school'
 const rev=synthetic?'a'.repeat(40):'55bd95d804563972b1740604bb65fc6ae238a6df'
 const lesson=synthetic?'lessons/synthetic.html':'lessons/a-11-1-2-les-a-0189.html'
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dch-goose-original-')))
 const draftRoot=path.join(dir,'drafts')
 const bundled=process.env.DCH_STOCK_TEST_BUNDLE?path.resolve(process.env.DCH_STOCK_TEST_BUNDLE):null
 const profileCmd=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'portable/prepare-profile.cjs')
 const profile=bundled?path.join(dir,'prepared'):dir
 const desktop=process.env.DCH_STOCK_DESKTOP?path.resolve(process.env.DCH_STOCK_DESKTOP):null
 assert.ok(!desktop||bundled&&synthetic,'Desktop acceptance uses a bundled sidecar and synthetic inputs only')
 let denialVerified=false
 let config=path.join(dir,'dch.json')
 if(bundled){
  const r=spawnSync(process.execPath,[profileCmd,profile,process.env.DCH_STOCK_NODE??process.execPath,bundled,source,renderer,
    repo,rev,lesson,markerModel],{encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
  assert.match(r.stdout,/DCH_PROFILE_CREATED/)
  config=path.join(profile,'inputs','dch.json')
  if(process.env.DCH_TEST_CHROMIUM){
   const obj=JSON.parse(fs.readFileSync(config,'utf8'));obj.browserExecutable=process.env.DCH_TEST_CHROMIUM
   fs.writeFileSync(config,JSON.stringify(obj))
  }
 } else{
  fs.mkdirSync(draftRoot)
  fs.writeFileSync(config,JSON.stringify({scope:{repo,path:lesson,revision:rev,sourceSha:inputSha},source,renderer,draftRoot,browserExecutable:process.env.DCH_TEST_CHROMIUM}))
 }
 let phase=0,step=0,first:Result|undefined,second:Result|undefined,toolFailure:string|undefined
 let diagram:Record<string,unknown>
 const trace:unknown[]=[]
 const errors:string[]=[]
 const server=createServer(async(req,res)=>{
  try{
   if(req.method==='GET'&&req.url==='/v1/models'){res.setHeader('content-type','application/json');res.end(JSON.stringify({object:'list',data:[{id:markerModel,object:'model',owned_by:'local-fixture'}]}));return}
   assert.equal(req.method,'POST')
   assert.equal(req.url,'/v1/chat/completions')
   const chunks:Buffer[]=[];let bytes=0;for await(const piece of req){bytes+=piece.length;assert.ok(bytes<=1_000_000);chunks.push(piece)}
   const json=JSON.parse(Buffer.concat(chunks).toString('utf8'))
   assert.equal(json.model,markerModel)
   const available=(json.tools??[]).map((t:{function:{name:string}})=>t.function.name) as string[]
   assert.ok(!available.some(k=>/(^|__)shell$/.test(k)),'Shell unexpectedly available in acceptance fixture')
   function choose(suffix:string){
    const n=available.find(x=>x.endsWith(suffix));assert.ok(n,JSON.stringify(available));return n
   }
   if(!available.length){
    assert.ok(json.messages.some((m:{role:string,content:unknown})=>m.role==='system'&&JSON.stringify(m.content).includes('Generate a short title')))
    trace.push({phase,auxiliary:'title'})
    res.writeHead(200,{'content-type':'text/event-stream'})
    for(const [delta,finish] of [[{role:'assistant',content:'Черновик Anchors'},null],[{},'stop']]) {
     res.write('data: '+JSON.stringify({id:'title-fixture',created:1,object:'chat.completion.chunk',model:markerModel,choices:[{index:0,delta,finish_reason:finish}]})+'\n\n')
    }
    res.end('data: [DONE]\n\n');return
   }
   const previous=json.messages.filter((m:{role:string})=>m.role==='tool').at(-1)
   let call:{name:string,arguments:string}|undefined
   if(step===0)call={name:choose(phase===0?'read_lesson':'lesson_draft_status'),arguments:'{}'}
   else if(step===1){
    const data=toolResult(previous?.content)
    if(phase===0){
     const sample=data.paragraphs?.find(p=>p.anchors.some(a=>a.length>=8));assert.ok(sample)
     diagram={section:sample.section,title:'Два шага',alt:'Два этапа проверки',caption:'Якори на примере писем',nodes:[{title:'Условие',detail:'Проверь слова письма'},{title:'Вывод',detail:'Не меняй правило'}]}
     call={name:choose('create_lesson_draft'),arguments:JSON.stringify({base:'source',edits:[{section:sample.section,operation:'append',anchor:sample.anchors.find(a=>a.length>=8),prose:['Пример: фильтр отмечает срочное письмо от неизвестного отправителя.','Вопрос: изменится ли объяснение при смене темы письма? Проверьте новый текст.']}],diagram})}
    }else{
     assert.equal(data.draft,phase===1?first!.draft:second!.draft)
     call={name:choose('refine_lesson_diagram'),arguments:JSON.stringify({base:data.draft,diagram:{...diagram,title:phase===1?'Уточняем якорь':'Этот вариант не сохранять'}})}
    }
   }else if(step===2){
    if(phase===2){
     assert.match(JSON.stringify(previous?.content??''),/denied|declined|reject|not approved|permission/i)
     denialVerified=true
    }else{
    const data=toolResult(previous?.content)
    assert.equal(data.published,false)
    if(data.status!=='LOCAL_DRAFT'){
     const code=(data as Result&{code?:string}).code
     toolFailure=code&&/^[A-Z_]+$/.test(code)?code:'DCH_UNEXPECTED_TOOL_FAILURE'
    }else if(phase===0)first=data;else second=data
    }
   }else throw Error('DCH_FIXTURE_UNEXPECTED_RETRY')
   trace.push({phase,step,tool:call?.name??null,stream:json.stream===true});step++
   const id='chatcmpl-dch-local-'+phase+'-'+step
   const tool=call&&{id:'dch_call_'+phase+'_'+step,type:'function',function:call}
   const content=toolFailure?'DCH_STOCK_TOOL_REJECTED':phase===0?'DCH_STOCK_DRAFT_OK':phase===1?'DCH_STOCK_REFINE_OK':'DCH_STOCK_DENIAL_OK'
   const choice=tool?{role:'assistant',content:null,tool_calls:[tool]}:{role:'assistant',content}
   const finish=tool?'tool_calls':'stop', created=Math.floor(Date.now()/1000)
   const usage={prompt_tokens:10,completion_tokens:10,total_tokens:20}
   if(json.stream){
    res.writeHead(200,{'content-type':'text/event-stream'})
    const msg=(delta:unknown,f:string|null)=>res.write('data: '+JSON.stringify({id,created,object:'chat.completion.chunk',model:markerModel,choices:[{index:0,delta,finish_reason:f}]})+'\n\n')
    msg({role:'assistant'},null)
    msg(tool?{tool_calls:[{...tool,index:0}]}:{content},null)
    msg({},finish);res.end('data: [DONE]\n\n')
   }else{res.setHeader('content-type','application/json');res.end(JSON.stringify({id,created,object:'chat.completion',model:markerModel,choices:[{index:0,message:choice,finish_reason:finish}],usage}))}
  }catch(e){errors.push(String(e));res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'Unexpected local fixture traffic',type:'invalid_request_error'}}))}
 })
 try{
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  const endpoint='http://127.0.0.1:'+(server.address() as AddressInfo).port
  for(phase=0;phase<(desktop?3:2);phase++){
   step=0
   if(desktop){
    await exerciseDesktop({desktop,bundle:bundled!,profile,endpoint,model:markerModel,modePhase:phase,artifactDir:path.resolve(process.env.DCH_DESKTOP_EVIDENCE??'goose-desktop-evidence')})
    assert.equal(errors.length,0,errors.join('\n'));assert.equal(step,3);assert.equal(toolFailure,undefined,'DCH_STOCK_TOOL_REJECTED '+toolFailure)
    continue
   }
   const cmd=[process.execPath,'--import','tsx',fileURLToPath(new URL('./stdio.ts',import.meta.url)),config].map(a=>a.includes(' ')?JSON.stringify(a):a).join(' ')
   // Real Win32 profile paths are needed by Edge and WebView bootstrap;
   // Goose data still lives under the explicit, separate GOOSE_PATH_ROOT.
   // Pass only OS paths, never ambient service API keys or provider configuration.
   const windowsEnv:NodeJS.ProcessEnv=process.platform==='win32'?Object.fromEntries(
    ['APPDATA','LOCALAPPDATA','USERPROFILE','HOMEDRIVE','HOMEPATH','SystemDrive','windir',
     'ProgramData','ProgramFiles','ProgramFiles(x86)','ProgramW6432','CommonProgramFiles',
     'CommonProgramFiles(x86)','ComSpec','PATHEXT'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[])
   ):{}
   const child=spawn(goose,['run',...(bundled?[]:['--no-profile','--with-extension',cmd,'--no-session']),'--provider','lmstudio','--model',markerModel,'--max-turns','6','--output-format','text','--text',phase===0?'Улучши урок про якоря: текст и схема.':'Уточни только диаграмму прошлого черновика.'],{cwd:bundled?path.join(profile,'workspace'):path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url)))),env:{PATH:process.env.PATH,LANG:process.env.LANG??'C.UTF-8',SystemRoot:process.env.SystemRoot,
    TEMP:process.env.TEMP,TMP:process.env.TMP,HOME:dir,USERPROFILE:dir,XDG_CONFIG_HOME:dir,XDG_CACHE_HOME:dir,
    ...windowsEnv,GOOSE_PATH_ROOT:profile,GOOSE_MODE:'auto',GOOSE_TELEMETRY_ENABLED:'false',LMSTUDIO_HOST:endpoint,LMSTUDIO_API_KEY:'dch-fake-local-only'}})
   const log:Buffer[]=[];child.stdout.on('data',c=>log.push(c));child.stderr.on('data',c=>log.push(c))
   let timer:NodeJS.Timeout|undefined
   const code=await new Promise<number|null>((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);timer=setTimeout(()=>child.kill(),35_000)}).finally(()=>clearTimeout(timer))
   assert.equal(code,0,errors.join('\n')+'\n'+Buffer.concat(log).toString().slice(-3300))
   assert.equal(errors.length,0,errors.join('\n'))
   assert.equal(step,3,Buffer.concat(log).toString().slice(-3300))
   assert.equal(toolFailure,undefined,'DCH_STOCK_TOOL_REJECTED '+toolFailure)
   assert.match(Buffer.concat(log).toString(),phase===0?/DCH_STOCK_DRAFT_OK/:/DCH_STOCK_REFINE_OK/)
  }
  if(desktop)assert.equal(denialVerified,true)
  assert.equal(first?.textSha256,second?.textSha256);assert.notEqual(first?.svgSha256,second?.svgSha256)
  assert.equal(digest(fs.readFileSync(source)),inputSha)
  console.log(JSON.stringify({status:desktop?'DCH_STOCK_GOOSE_DESKTOP_PASS':'DCH_STOCK_GOOSE_CLI_PASS',nativeDesktop:!!desktop,denialVerified,actualGoose:true,actualMcp:true,preparedProfile:!!bundled,source:synthetic?'synthetic':'pinned_anchors',fixtureModel:true,originalUnchanged:true,textUnchanged:true,svgChanged:true,published:false,trace}))
 }finally{server.closeAllConnections();server.close();fs.rmSync(dir,{force:true,recursive:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1})

