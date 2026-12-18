const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { randomUUID } = require('node:crypto')
const { spawn, execFileSync } = require('node:child_process')
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms))
async function main(){
 const {Client}=await import('@modelcontextprotocol/sdk/client/index.js')
 const {StdioClientTransport}=await import('@modelcontextprotocol/sdk/client/stdio.js')
 const id=randomUUID(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'dch smoke Ю-'))
 let app,client,wrong
 const env={...process.env,DCH_SMOKE_ID:id,DCH_CONNECT_SMOKE:'1'}
 for(const k of ['NODE_PATH','NODE_OPTIONS','ELECTRON_RUN_AS_NODE','ELECTRON_RENDERER_URL'])delete env[k]
 try {
  const name='DCH-LM-Agent-Portable-'+require('../package.json').version+'-x64.exe'
  const exe=path.join(dir,name)
  fs.copyFileSync(path.resolve('dist',name),exe)
  const sha=(process.env.GITHUB_SHA??execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'})).trim().toLowerCase()
  env.GITHUB_SHA=sha
  execFileSync(process.execPath,['scripts/build-connect02.cjs',dir],{env,stdio:'inherit'})
  async function connect(folder){
   const c=new Client({name:'connect02-windows-smoke',version:'1'})
   const transport=new StdioClientTransport({command:process.execPath,args:[path.join(folder,'dch-mcp.cjs')],cwd:folder,env,stderr:'inherit'})
   await c.connect(transport);return c
  }
  client=await connect(dir)
  const call=async(name,args={},c=client)=>(await c.callTool({name,arguments:args},undefined,{timeout:10000})).structuredContent
  const listed=(await client.listTools()).tools.map(x=>x.name).sort()
  if(listed.join(',')!=='dch_create_job,dch_health,dch_list_jobs,dch_result,dch_run_demo,dch_run_job,dch_selftest,dch_status')throw Error('STDIO catalog mismatch')
  if((await call('dch_health')).status!=='DISCONNECTED')throw Error('Connector accepted closed app')
  const absent=path.join(dir,'wrong pair');fs.mkdirSync(absent)
  fs.copyFileSync(path.join(dir,'dch-mcp.cjs'),path.join(absent,'dch-mcp.cjs'))
  wrong=await connect(absent)
  app=spawn(exe,[],{cwd:dir,env,stdio:'inherit',windowsHide:true})
  let exit
  app.once('exit',code=>{exit=code})
  app.once('error',()=>{exit=-1})
  const readyFile=path.join(dir,'connector.ready')
  for(let n=0;n<150&&exit===undefined&&!fs.existsSync(readyFile);n++)await delay(500)
  if(!fs.existsSync(readyFile)||fs.readFileSync(readyFile,'utf8')!==id)throw Error('Portable UI/profile smoke not ready')
  let live
  for(let n=0;n<65&&exit===undefined;n++){
   live=await call('dch_health')
   if(live.status==='CONNECTED')break
   await delay(500)
  }
  if(live?.status!=='CONNECTED'||live.sha!==sha||live.version!==require('../package.json').version||
    !/^[a-f0-9]{32}$/.test(live.instanceId))throw Error('Live Portable identity mismatch')
  if((await call('dch_health',{},wrong)).status!=='DISCONNECTED')throw Error('Accepted unrelated pair')
  if((await call('dch_selftest')).status!=='PASS')throw Error('Live fixture failed')
  const jobs=await call('dch_list_jobs')
  if(jobs?.status!=='BLOCKED'||jobs.reason!=='PROFILE_NOT_CONFIGURED')throw Error('Fresh Portable must not read GitHub')
  const rejected=await call('dch_run_job',{jobId:'a'.repeat(64),revision:sha})
  if(rejected?.status!=='BLOCKED'||rejected.reason!=='REFRESH_QUEUE_OR_REVISION_CHANGED')throw Error('Unlisted job must be blocked before consent')

  const draft=await call('dch_create_job',{goal:'Сопоставь выдержки, не отправляя письмо',text:'Источник A: срок 12 дней. Источник B: срок 14 дней.'})
  if(draft?.status!=='DRAFT'||draft.plan?.length||draft.budget?.requests!==1||draft.requests!==0||!draft.permissions?.length)throw Error('Local draft preview failed')
  if((await call('dch_list_jobs')).jobs?.[0]?.jobId!==draft.jobId)throw Error('Draft not present in local queue')
  const view=await call('dch_status',{runId:draft.runId})
  if(view.status!=='DRAFT'||view.requests!==0||view.revision!==draft.revision||view.goal||view.text)throw Error('Draft unexpectedly dispatched or exposed: '+JSON.stringify({status:view.status,requests:view.requests,sameRevision:view.revision===draft.revision,hasPrivateFields:Boolean(view.goal||view.text)}))
  if((await call('dch_run_job',{jobId:draft.jobId,revision:'0'.repeat(40)})).status!=='BLOCKED')throw Error('Stale draft accepted')

  for(let i=0;i<10;i++){
   const h=i%2?await call('dch_status',{runId:'a'.repeat(32)}):await call('dch_health')
   if(i%2?h.status!=='NOT_FOUND':h.instanceId!==live.instanceId)throw Error('Read check failed')
  }
  fs.writeFileSync(path.join(dir,'connector.ok'),id,{flag:'wx'})
  for(let n=0;n<110&&exit===undefined;n++)await delay(500)
  if(exit!==0||fs.readFileSync(path.join(dir,'startup.ok'),'utf8')!==id)throw Error('Portable startup failed: '+exit)
  if((await call('dch_health')).status!=='DISCONNECTED')throw Error('Connector claimed closed app was live')
  console.log('DCH_CONNECT03_WIN_PASS',sha,'eight tools, live IPC, fixture, fresh-profile and unlisted-job refusals, wrong pair, disconnect')
  console.log('DCH_PORTABLE_BOOT_PASS: renderer, preload, ExcelJS workbook')
 }finally{
  if(app?.pid&&app.exitCode===null){
   try{execFileSync('taskkill',['/pid',String(app.pid),'/t','/f'],{stdio:'ignore',timeout:5000})}catch{}
  }
  await Promise.all([client,wrong].filter(Boolean).map(c=>c.close().catch(()=>{})))
  const log=path.join(dir,'startup.log')
  if(fs.existsSync(log))console.log(fs.readFileSync(log,'utf8'))
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:500})
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
