import {createServer} from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import type {WebContents} from 'electron'

type Hooks={
 pick:(kind:'file'|'folder')=>Promise<{canceled:boolean;filePaths:string[]}>
 confirm:(kind:'save'|'revoke'|'model')=>Promise<number>
}
export async function smokeUnifiedChat(contents:WebContents,dir:string,setup:(url:string,hooks:Hooks)=>void,checks:()=>boolean){
 const a=path.join(dir,'Музей А'),b=path.join(dir,'Музей Б')
 fs.mkdirSync(a);fs.mkdirSync(b)
 const put=(root:string,file:string,text:string)=>fs.writeFileSync(path.join(root,file),text)
 put(a,'notice.md','# Выставка M-18\nПубличное открытие: 15:00.\nДоступ сотрудников: 13:30.')
 put(a,'schedule.md','# Выставка M-18\nПубличное открытие: 14:00.')
 put(b,'notice.md','# Выставка M-18\nПубличное открытие: 17:00.')
 put(b,'schedule.md','# Выставка M-18\nПубличное открытие: 17:00.')
 const files=()=>[a,b].map(root=>fs.readdirSync(root).sort().map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]))
 const originals=JSON.stringify(files())
 let loads=0,unavailable=false,posts=0,models=0,windows=0,bad=false,followup=false,sawA=false,sawB=false
 let saves=0,approvals=0,revocations=0
 const server=createServer(async(req,res)=>{
  res.setHeader('content-type','application/json')
  if(req.url==='/api/v1/models'&&req.method==='GET'){
   windows++
   res.end(JSON.stringify({models:[{key:'qwen-fixture',loaded_instances:[{id:'qwen-fixture',config:{context_length:8192}}]}]}));return
  }
  if(req.url==='/v1/models'&&req.method==='GET'){
   models++
   res.end(JSON.stringify({data:unavailable?[{id:'alternate-fixture'}]:[{id:'qwen-fixture'}]}));return
  }
  if(req.url!=='/v1/chat/completions'||req.method!=='POST'){bad=true;res.writeHead(404).end();return}
  posts++
  try{
   let raw='';for await(const chunk of req)raw+=chunk
   const body=JSON.parse(raw),prompt=JSON.parse(body.messages[1].content)
   if(body.tools||!body.response_format||body.model!=='qwen-fixture'||!Array.isArray(prompt.fragments))throw Error('wrong route')
   const fragments=prompt.fragments as {id:string;text:string}[]
   const joined=fragments.map(x=>x.text).join('\n')
   const phase=joined.includes('17:00')?'B':'A'
   if(phase==='A'&&(!joined.includes('14:00')||!joined.includes('15:00')||!joined.includes('13:30')))throw Error('missing A')
   if(phase==='B'&&(joined.includes('14:00')||joined.includes('15:00')||joined.includes('13:30')))throw Error('scope leak')
   if(phase==='A')sawA=true;else sawB=true
   if(prompt.followup?.goal.includes('M-18'))followup=true
   const answer=phase==='A'?
    'Координатору выставки M-18\n\nПодтвердите время открытия: в расписании 14:00, в объявлении 15:00. Доступ сотрудников в 13:30 не относится к открытию.\n\n| Источник | Время |\n|---|---|\n| Расписание | 14:00 |\n| Объявление | 15:00 |':
    'В обоих файлах указано 17:00.'
   const reply={state:'DONE',answer,claims:[{kind:'DIRECT',statement:phase==='A'?'Время открытия различается в источниках.':'Источники совпали.',assumptions:'',refs:fragments.map(x=>x.id).slice(0,4)}],review:[]}
   res.end(JSON.stringify({model:'qwen-fixture',usage:{prompt_tokens:110,completion_tokens:72},choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(reply)}}]}))
  }catch{bad=true;res.writeHead(500).end()}
 })
 const js=<T>(fn:string)=>contents.executeJavaScript(fn) as Promise<T>
 const evaluate=(body:string)=>js<boolean|string>(`(async()=>{
  const el=id=>document.getElementById(id)
  const wait=async(f)=>{for(let n=0;n<200;n++){if(f())return true;await new Promise(r=>setTimeout(r,50))}return false}
  const click=id=>el(id).click()
  const send=(question)=>{el('input').value=question;el('input').dispatchEvent(new Event('input'));click('send')}
  ${body}
 })()`)
 try{
  await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
  const port=(server.address() as {port:number}).port, endpoint='http://127.0.0.1:'+port+'/v1'
  // On first launch the initial renderer reads settings and probes the default endpoint.
  // Wait for that renderer's last settings write before emulating an upgraded profile.
  if(!await evaluate(`
   return await wait(()=>!!el('newChat')?.onclick&&!!el('status').textContent&&!el('status').textContent.startsWith('Проверяю список'))
  `))throw Error('UNIFIED_UI_CLEAN_SETTINGS_SETTLE')
  setup(endpoint,{
   pick:async kind=>({canceled:false,filePaths:[kind==='file'?path.join(a,'notice.md'):loads++===0?a:b]}),
   confirm:async kind=>{if(kind==='save'){saves++;return 1}if(kind==='revoke'){revocations++;return 0}approvals++;return 1}
  })
  await new Promise<void>(resolve=>{contents.once('did-finish-load',()=>resolve());contents.reload()})
  const first=await evaluate(`
   if(!await wait(()=>el('newChat')?.onclick&&el('chatList').textContent.includes('Сохранённый чат 69d701b')))return "migration-history"
   if(!el('activeSource').hidden||['profile','engine','buildIdentity','autoRoute','openLab'].some(x=>el(x).getClientRects().length))return "hidden-controls"
   if(!document.querySelector('[aria-label="Добавить источник"]'))return "add-control"
   window.alert=()=>{document.body.dataset.smokeAlert='1'}
   click('newChat');await new Promise(r=>setTimeout(r,150))
   if(!await wait(()=>el('chat').querySelector('.empty')))return "new-chat"
   el('sourceMenu').open=true;click('addSourceFolder')
   if(!await wait(()=>el('activeSourceName').textContent==='Музей А'&&el('chat').textContent.includes('Задайте вопрос')))return "folder-scope"
   const configured=await window.api.getSettings()
   if(configured.model!=='qwen-fixture'||configured.baseUrl!==${JSON.stringify(endpoint)})return "migration-model-settings"
   send('По выставке M-18 сравни открытие и доступ. Подготовь письмо с таблицей и источниками.')
   if(!await wait(()=>el('chat').querySelector('[data-project-state="DONE"] table')))return "first-result"
   const panel=el('chat').querySelector('[data-project-state="DONE"]')
   if(!panel.textContent.includes('14:00')||!panel.textContent.includes('15:00')||!panel.textContent.includes('13:30'))return "requested-values"
   const evidence=[...panel.querySelectorAll('details button')].filter(x=>x.textContent.includes('строки'))
   if(evidence.length!==2)return "source-count"
   evidence[0].click();if(!await wait(()=>[...document.querySelectorAll('dialog[open] h3')].some(x=>x.textContent.includes('строки'))))return "open-source"
   document.querySelector('dialog[open]').close()
   return true
  `)
  if(first!==true){
   const info=await js<{state:string;reason:string;alert:string}>(`({state:document.querySelector('[data-project-state]')?.dataset.projectState??'none',reason:document.querySelector('[data-project-state]')?.dataset.projectReason??'none',alert:document.body.dataset.smokeAlert??'0'})`)
   throw Error('UNIFIED_UI_FIRST_QUESTION '+first+' posts='+posts+' invalid='+Number(bad)+' state='+info.state+' reason='+info.reason+' models='+models+' windows='+windows+' alert='+info.alert)
  }
  if(posts!==1||approvals!==0||!sawA||bad)throw Error('UNIFIED_UI_ROUTE_OR_APPROVAL')
  const pic=(await contents.capturePage()).resize({width:1040}).toJPEG(76)
  if(pic.length<1500||pic.length>180000)throw Error('UNIFIED_UI_CAPTURE')
  const b64=pic.toString('base64')
  for(let i=0;i<b64.length;i+=3200)
   fs.appendFileSync(path.join(dir,'startup.log'),'DCH_UNIFIED_AFTER_JPEG '+Math.floor(i/3200)+' '+b64.slice(i,i+3200)+'\n')
  if(!await evaluate(`
   send('А что из этого нужно уточнить?')
   if(!await wait(()=>el('chat').querySelectorAll('[data-project-state="DONE"]').length===2))return false
   const save=[...el('chat').querySelectorAll('button')].find(x=>x.textContent==='Сохранить черновик…');save.click()
   return await wait(()=>!save.disabled)
  `))throw Error('UNIFIED_UI_FOLLOWUP')
  if(Number(posts)!==2||!followup||saves!==1)throw Error('UNIFIED_UI_FOLLOWUP_OR_SAVE')
  if(!await evaluate(`
   click('addSourceFolder')
   if(!await wait(()=>el('activeSourceName').textContent==='Музей Б'))return false
   send('Выставка M-18: сравни открытие по двум файлам.')
   if(!await wait(()=>el('chat').querySelector('[data-project-state="DONE"]')))return false
   if(!el('chat').textContent.includes('17:00')||el('chat').textContent.includes('14:00'))return false
   return true
  `))throw Error('UNIFIED_UI_SWITCH')
  if(Number(posts)!==3||!sawB||bad)throw Error('UNIFIED_UI_SWITCH_ROUTE')
  unavailable=true
  if(!await evaluate(`
   click('refresh')
   if(!await wait(()=>el('status').textContent.includes('Сохранённая модель не загружена')))return false
   if((await window.api.getSettings()).model!=='qwen-fixture')return false
   send('Уточни открытие M-18')
   if(!await wait(()=>el('chat').querySelector('[data-project-state="FAILED"][data-project-reason="NATIVE_MODEL_UNAVAILABLE"]')))return false
   click('projectMenu');click('project11Revoke')
   if(!await wait(()=>el('activeSource').hidden))return false
   click('newChat')
   return el('activeSource').hidden
  `))throw Error('UNIFIED_UI_UNAVAILABLE_OR_REVOKE')
  if(Number(posts)!==3||approvals||revocations!==1||JSON.stringify(files())!==originals||!checks())throw Error('UNIFIED_UI_INVARIANTS')
  fs.appendFileSync(path.join(dir,'startup.log'),'DCH_UNIFIED_UI_PASS first_post=1 followup_post=1 second_project_post=1 unavailable_post=0 intermediate_confirmations=0 canceled_save=1 revoke=1 source_files_unchanged=1 migration_fixture=1 native_picker_and_model_fixture=1\n')
 }finally{server.closeAllConnections();server.close()}
}
