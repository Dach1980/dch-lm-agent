import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type {WebContents} from 'electron'
import mammoth from 'mammoth'
import {longReport,reportQuestion,quotePathFixture} from './project-report-fixtures'
import {exhibitA as plainExhibitA,exhibitB,naturalQuestion,followupQuestion,unrelatedQuestion,largeCorpus,largeQuestion} from './project-retrieval-fixtures'

type Hooks={
 pick:(kind:'file'|'folder')=>Promise<{canceled:boolean;filePaths:string[]}>
 confirm:(kind:'save'|'revoke'|'model'|'github')=>Promise<number>;
 githubFetch?:typeof fetch
 exportFile?:(format:'md'|'docx')=>Promise<{canceled:boolean;filePath?:string}>
}
export async function smokeUnifiedChat(contents:WebContents,dir:string,setup:(url:string,hooks:Hooks)=>void,checks:()=>boolean){
 const a=path.join(dir,'Музей А'),b=path.join(dir,'Музей Б'),large=path.join(dir,'Большая папка')
 const exhibitA={...plainExhibitA,'notice.md':plainExhibitA['notice.md']+quotePathFixture+'\n'}
 const fixtures=[exhibitA,exhibitB,largeCorpus]
 const dirs=[a,b,large]
 dirs.forEach((root,i)=>{
  fs.mkdirSync(root)
  for(const [name,text] of Object.entries(fixtures[i]))fs.writeFileSync(path.join(root,name),text)
 })
 const files=()=>dirs.map(root=>fs.readdirSync(root).sort().map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]))
 const originals=JSON.stringify(files())
 const exportFolder=path.join(dir,'Report export');fs.mkdirSync(exportFolder)
 const ephemeralQuestion='Составь краткую справку о времени открытия без сохранения.'
 let loads=0,unavailable=false,posts=0,models=0,windows=0,bad=false,followup=false,sawA=false,sawB=false,sawLarge=false,sawUnknown=false
 let saves=0,approvals=0,revocations=0
 const repo='Dach1980/bionic-personal-expert-ai',githubUrl='https://github.com/'+repo
 const bionicText='Bionic. Проверочный интервал резервного копирования: 45 минут.'
 const commit='a'.repeat(40),tree='c'.repeat(40),branch='not-main',otherBranch='review/local'
 const bionicBytes=Buffer.from(bionicText)
 const blob=createHash('sha1').update('blob '+bionicBytes.length+'\0').update(bionicBytes).digest('hex')
 const ghRequests:string[]=[]
 let ghPrompts=0,ghDenied=true,ghInvalid=false,sawGitHub=false
 const server=createServer(async(req,res)=>{
  res.setHeader('content-type','application/json')
  if(req.url?.startsWith('/github-fixture/')){
   const route=req.url.slice('/github-fixture'.length),base='/repos/'+repo
   ghRequests.push(route)
   if(req.method!=='GET'||req.headers.authorization){ghInvalid=true;res.writeHead(400).end();return}
   if(route===base){res.end(JSON.stringify({name:repo.split('/')[1],full_name:repo,default_branch:branch,private:false}));return}
   if(route===base+'/commits/'+branch||route===base+'/commits/'+encodeURIComponent(otherBranch)){
    res.end(JSON.stringify({sha:commit,commit:{tree:{sha:tree}}}));return
   }
   if(route===base+'/git/trees/'+tree+'?recursive=1'){
    res.end(JSON.stringify({sha:tree,truncated:false,tree:[{type:'blob',mode:'100644',path:'README.md',sha:blob,size:bionicBytes.length}]}));return
   }
   if(route===base+'/git/blobs/'+blob){res.end(JSON.stringify({sha:blob,encoding:'base64',content:bionicBytes.toString('base64')}));return}
   res.writeHead(404).end('{}');return
  }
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
   const fragments=prompt.fragments as {id:string;text:string;locator:{path:string;revision?:string;url?:string}}[]
   const realFixture=(files:Record<string,string>)=>Object.entries(files).every(([name,text])=>
    fragments.some(f=>f.locator.path===name&&f.text===text))
   const only=(files:Record<string,string>)=>fragments.every(f=>Object.hasOwn(files,f.locator.path))&&realFixture(files)
   const phase=prompt.goal==='Какой проверочный интервал резервного копирования?'?'G':prompt.goal===largeQuestion?'L':fragments.some(f=>f.text.includes('17:00'))?'B':'A'
   if(phase==='A'){
    if(!only(exhibitA)||prompt.retrieval?.mode!=='ALL_READABLE')throw Error('missing exact A fragments')
    if(![naturalQuestion,followupQuestion,unrelatedQuestion,reportQuestion,ephemeralQuestion].includes(prompt.goal))throw Error('unexpected A question')
    sawA=true
   }else if(phase==='B'){
    if(!only(exhibitB)||prompt.retrieval?.mode!=='ALL_READABLE')throw Error('scope leak')
    sawB=true
   }else if(phase==='G'){
    if(fragments.length!==1||!realFixture({'README.md':bionicText})||fragments[0].locator.revision!==commit||
       fragments[0].locator.url!=='https://github.com/'+repo+'/blob/'+commit+'/README.md#L1')throw Error('wrong GitHub source')
    sawGitHub=true
   }else{
    if(prompt.retrieval?.mode!=='RANKED'||fragments.length>8||!fragments.some(f=>f.locator.path==='procedure.txt')||
      !fragments.some(f=>f.locator.path==='registry.txt')||!(prompt.retrieval?.semanticHits>0)||fragments.some(f=>/public opening/.test(f.text)))throw Error('large corpus recall/scope')
    sawLarge=true
   }
   if(prompt.goal===followupQuestion&&prompt.followup?.goal===naturalQuestion)followup=true
   const unknown=prompt.goal===unrelatedQuestion
   if(unknown)sawUnknown=true
   const answer=prompt.goal===reportQuestion?longReport:unknown?'В материалах проекта нет сведений о ближайшем роддоме.':
    phase==='A'?'Координатору выставки M-18\n\nПодтвердите время открытия: в расписании 14:00, в объявлении 15:00. Доступ сотрудников в 13:30 не относится к открытию.\n\n| Источник | Время |\n|---|---|\n| Расписание | 14:00 |\n| Объявление | 15:00 |':
    phase==='B'?'В обоих файлах указано 17:00.':phase==='G'?'Проверочный интервал: 45 минут.':'Поверка приборов: 18 месяцев.'
   const reply={state:'DONE',answer,claims:[{kind:unknown?'UNKNOWN':'DIRECT',statement:unknown?'Запрошенные сведения отсутствуют.':phase==='A'?'Время открытия различается в источниках.':phase==='B'?'Источники совпали.':phase==='G'?'Проверочный интервал: 45 минут.':'Указан интервал поверки.',assumptions:'',refs:unknown?[]:fragments.map(x=>x.id).slice(0,4)}],review:[]}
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
   pick:async kind=>({canceled:false,filePaths:[kind==='file'?path.join(a,'notice.md'):dirs[loads++]??large]}),
   confirm:async kind=>{
    if(kind==='github'){ghPrompts++;if(ghDenied){ghDenied=false;return 1}return 0}
    if(kind==='save'){saves++;return 1}if(kind==='revoke'){revocations++;return 0}approvals++;return 1
   },
   githubFetch:async(url,options)=>{
    const remote=new URL(String(url))
    if(remote.origin!=='https://api.github.com'||!remote.pathname.startsWith('/repos/')||
       options?.method!=='GET'||options.redirect!=='error'||new Headers(options.headers).has('Authorization')){
     ghInvalid=true;throw Error('Unexpected GitHub network request in smoke')
    }
    return fetch('http://127.0.0.1:'+port+'/github-fixture'+remote.pathname+remote.search,options)
   },
   exportFile:async format=>{saves++;return saves===1?{canceled:true}:{canceled:false,filePath:path.join(exportFolder,'DCH-Synthetic.'+format)}}
  })
  await new Promise<void>(resolve=>{contents.once('did-finish-load',()=>resolve());contents.reload()})
  const first=await evaluate(`
   if(!await wait(()=>el('newChat')?.onclick&&el('chatList').textContent.includes('Сохранённый чат 69d701b')))return "migration-history"
   if(!el('activeSource').hidden||['profile','engine','buildIdentity','autoRoute','openLab'].some(x=>el(x).getClientRects().length))return "hidden-controls"
   if(!document.querySelector('[aria-label="Добавить источник"]'))return "add-control"
   window.alert=(message)=>{document.body.dataset.smokeAlert='1';document.body.dataset.smokeMessage=String(message)}
   click('newChat');await new Promise(r=>setTimeout(r,150))
   if(!await wait(()=>el('chat').querySelector('.empty')))return "new-chat"
   el('sourceMenu').open=true;click('addSourceFolder')
   if(!await wait(()=>el('activeSourceName').textContent==='Музей А'&&el('chat').textContent.includes('Задайте вопрос')))return "folder-scope"
   const configured=await window.api.getSettings()
   if(configured.model!=='qwen-fixture'||configured.baseUrl!==${JSON.stringify(endpoint)})return "migration-model-settings"
   send(${JSON.stringify(naturalQuestion)})
   if(!await wait(()=>el('chat').querySelector('[data-project-state="DONE"] table')))return "first-result"
   const panel=el('chat').querySelector('[data-project-state="DONE"]')
   if(!panel.textContent.includes('14:00')||!panel.textContent.includes('15:00')||!panel.textContent.includes('13:30'))return "requested-values"
   panel.querySelector('details summary')?.click()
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
  const capture=async(tag:string)=>{
   const pic=(await contents.capturePage()).resize({width:1040}).toJPEG(76)
   if(pic.length<1500||pic.length>180000)throw Error('UNIFIED_UI_CAPTURE '+tag)
   const b64=pic.toString('base64')
   for(let i=0;i<b64.length;i+=3200)
    fs.appendFileSync(path.join(dir,'startup.log'),tag+' '+Math.floor(i/3200)+' '+b64.slice(i,i+3200)+'\n')
  }
  await capture('DCH_UNIFIED_AFTER_JPEG')
  if(!await evaluate(`
   send(${JSON.stringify(followupQuestion)})
   if(!await wait(()=>el('chat').querySelectorAll('[data-project-state="DONE"]').length===2))return false
   const open=[...el('chat').querySelectorAll('button')].find(x=>x.textContent==='Открыть отчёт');open.click()
   if(!await wait(()=>document.querySelector('dialog.project-report-dialog[open]')))return false
   const dialog=document.querySelector('dialog.project-report-dialog[open]')
   const save=[...dialog.querySelectorAll('button')].find(x=>x.textContent==='Сохранить Markdown');save.click()
   if(!await wait(()=>dialog.textContent.includes('Экспорт отменён.')))return false
   dialog.close();return true
  `))throw Error('UNIFIED_UI_FOLLOWUP')
  if(Number(posts)!==2||!followup||saves!==1)throw Error('UNIFIED_UI_FOLLOWUP_OR_SAVE')
  if(!await evaluate(`
   send(${JSON.stringify(unrelatedQuestion)})
   if(!await wait(()=>el('chat').querySelectorAll('[data-project-state="DONE"]').length===3))return false
   const body=[...el('chat').querySelectorAll('[data-project-state="DONE"]')].at(-1)
   return body.textContent.includes('нет сведений')&&!body.querySelector('details button')
  `))throw Error('UNIFIED_UI_UNRELATED')
  if(Number(posts)!==3||!sawUnknown)throw Error('UNIFIED_UI_UNRELATED_ROUTE')
  if(!await evaluate(`
   send(${JSON.stringify(reportQuestion)})
   if(!await wait(()=>el('chat').querySelectorAll('[data-project-state="DONE"]').length===4))return false
   const body=[...el('chat').querySelectorAll('[data-project-state="DONE"]')].at(-1)
   if(body.textContent.includes('Конец локального отчёта')||!body.textContent.includes('Время открытия различается'))return false
   const open=[...body.querySelectorAll('button')].find(x=>x.textContent==='Открыть отчёт');open.click()
   if(!await wait(()=>document.querySelector('dialog.project-report-dialog[open] .project-report-content table')))return false
   const dialog=document.querySelector('dialog.project-report-dialog[open]')
   if(!dialog.textContent.includes('Конец локального отчёта'))return false
   return true
  `))throw Error('REPORT12_LONG_OPEN')
  await capture('DCH_REPORT_VIEW_JPEG')
  if(!await evaluate(`
   const dialog=document.querySelector('dialog.project-report-dialog[open]')
   const action=(label)=>[...dialog.querySelectorAll('button')].find(x=>x.textContent===label)
   for(const [label,ordinary] of [['Предпросмотр для GitHub',true],['Подготовить независимую проверку',false]]){
    action(label).click()
    if(!await wait(()=>document.querySelector('dialog[open] .project-report-preview')))return false
    const body=document.querySelector('dialog[open] .project-report-preview')
    const preview=body.closest('dialog')
    if(!body.textContent.includes('public opening')||body.textContent.includes('Конец локального отчёта')!==ordinary||
       !body.textContent.includes('Цитата: [путь скрыт] | «[путь скрыт]» — обычный текст.')||
       /Private|Client Files|demo[.]txt|Отдел Проектов|смета[.]docx|Сервер|Общий Архив|план[.]xlsx|Часть А|акт сверки[.]pdf/.test(body.textContent)||
       !preview.textContent.includes('Публикация отключена настройками.')||[...preview.querySelectorAll('button')].some(b=>!b.hidden&&b.textContent.includes('Подтвердить публикацию')))return false
    if(ordinary&&!body.textContent.includes('Пути ответа: [путь скрыт] | [путь скрыт] | [путь скрыт] | Итог без изменений.'))return false
    preview.close()
   }
   const md=action('Сохранить Markdown');md.click();if(!await wait(()=>!md.disabled&&dialog.textContent.includes('Сохранено.')))return false
   const docx=action('Сохранить DOCX');docx.click();if(!await wait(()=>!docx.disabled&&dialog.textContent.includes('Сохранено.')))return false
   dialog.close()
   el('project12NoSave').checked=true
   send(${JSON.stringify(ephemeralQuestion)})
   if(!await wait(()=>el('chat').querySelectorAll('[data-project-state="DONE"]').length===5))return false
   return el('chat').textContent.includes('Этот запрос не сохранён.')
  `))throw Error('REPORT12_EXPORT_OR_VOLATILE')
  const md=fs.readFileSync(path.join(exportFolder,'DCH-Synthetic.md'),'utf8')
  const rendered=await mammoth.convertToHtml({buffer:fs.readFileSync(path.join(exportFolder,'DCH-Synthetic.docx'))})
  if(!md.includes('Конец локального отчёта')||!md.includes(quotePathFixture)||!md.includes('D:/Private/demo.txt')||!rendered.value.includes('Конец локального отчёта')||!rendered.value.includes('<table>')||
     !rendered.value.includes('https://example.org/review')||Number(posts)!==5||Number(saves)!==3)throw Error('REPORT12_FORMAT_BYTES')
  if(!await evaluate(`
   click('addSourceFolder')
   if(!await wait(()=>el('activeSourceName').textContent==='Музей Б'))return false
   send('Когда открытие для посетителей?')
   if(!await wait(()=>el('chat').querySelector('[data-project-state="DONE"]')))return false
   if(!el('chat').textContent.includes('17:00')||el('chat').textContent.includes('14:00'))return false
   return true
  `))throw Error('UNIFIED_UI_SWITCH')
  if(Number(posts)!==6||!sawB||bad)throw Error('UNIFIED_UI_SWITCH_ROUTE')
  if(!await evaluate(`
   click('addSourceFolder')
   if(!await wait(()=>el('activeSourceName').textContent==='Большая папка'))return false
   send(${JSON.stringify(largeQuestion)})
   if(!await wait(()=>el('chat').querySelector('[data-project-state="DONE"]')))return false
   return el('chat').textContent.includes('18 месяцев')
  `))throw Error('UNIFIED_UI_LARGE')
  if(Number(posts)!==7||!sawLarge||bad)throw Error('UNIFIED_UI_LARGE_ROUTE')
  unavailable=true
  if(!await evaluate(`
   click('refresh')
   if(!await wait(()=>el('status').textContent.includes('Сохранённая модель не загружена')))return false
   if((await window.api.getSettings()).model!=='qwen-fixture')return false
   send(${JSON.stringify(largeQuestion)})
   if(!await wait(()=>el('chat').querySelector('[data-project-state="FAILED"][data-project-reason="NATIVE_MODEL_UNAVAILABLE"]')))return false
   click('projectMenu');click('project11Revoke')
   if(!await wait(()=>el('activeSource').hidden))return false
   click('newChat')
   return el('activeSource').hidden
  `))throw Error('UNIFIED_UI_UNAVAILABLE_OR_REVOKE')
  if(Number(posts)!==7||approvals||revocations!==1||JSON.stringify(files())!==originals||!checks())throw Error('UNIFIED_UI_INVARIANTS')
  unavailable=false
  const ghUI='const G='+JSON.stringify({repo,githubUrl,bionicText,commit,branch,otherBranch})+'\n'
  if(!await evaluate(ghUI+`
   const profile=el('profile').value,link=G.githubUrl
   // The former renderer always appended projectId, even for an unscoped connection.
   try{await window.api.project11(profile,'github',{title:'Bionic',repo:'Dach1980/bionic-personal-expert-ai',branch:'main',projectId:''});return false}
   catch(e){if(!String(e).includes('некорректные данные проекта'))return false}
   send(link)
   if(!await wait(()=>el('send').getAttribute('aria-label')==='Отправить'))return false
   return el('activeSource').hidden&&el('input').value===link
  `)||ghPrompts!==1||ghRequests.length!==0)throw Error('GITHUB_LINK_DECLINE_OR_CONTRACT')
  if(!await evaluate(`
   document.body.dataset.smokeMessage=''
   send('https://github.com/Dach1980/dch-fixture-unavailable')
   return await wait(()=>document.body.dataset.smokeMessage.includes('Нет доступа к репозиторию'))
    &&el('activeSource').hidden
  `)||Number(ghPrompts)!==2||Number(ghRequests.length)!==1)throw Error('GITHUB_LINK_UNAVAILABLE')
  if(!await evaluate(ghUI+`
   send(G.githubUrl)
   if(!await wait(()=>el('activeSourceName').title===G.repo+' @ '+G.branch&&el('input').value===''))return false
   const settings=await window.api.getSettings()
   if(settings.githubEnabled||!settings.readOnly||document.querySelector('dialog[open]'))return false
   send('Какой проверочный интервал резервного копирования?')
   if(!await wait(()=>el('chat').querySelector('[data-project-state="DONE"] details button')))return false
   const answer=el('chat').querySelector('[data-project-state="DONE"]')
   if(!answer.textContent.includes('45 минут')||answer.textContent.includes('15:00'))return false
   answer.querySelector('details').open=true
   answer.querySelector('details button').click()
   if(!await wait(()=>document.querySelector('dialog[open] h3')))return false
   const dialog=document.querySelector('dialog[open]')
   return dialog.textContent.includes(G.bionicText)&&dialog.textContent.includes('Открыть в GitHub')&&dialog.textContent.includes(G.commit)
  `)||Number(ghPrompts)!==3||Number(posts)!==8||!sawGitHub||ghInvalid)throw Error('GITHUB_LINK_DEFAULT_OR_SOURCE')
  await capture('DCH_GITHUB_LINK_JPEG')
  if(!await evaluate(ghUI+`
   document.querySelector('dialog[open]').close()
   click('projectMenu')
   if(!await wait(()=>[...el('project11Pick').options].some(o=>o.textContent==='Музей Б')))return false
   el('project11Pick').value=[...el('project11Pick').options].find(o=>o.textContent==='Музей Б').value
   el('project11Pick').dispatchEvent(new Event('change'))
   if(!await wait(()=>el('activeSourceName').textContent==='Музей Б'&&!document.querySelector('dialog[open]')))return false
   el('sourceMenu').open=true;click('addSourceRepo')
   if(document.querySelector('dialog[open]')||document.activeElement!==el('input')||!el('input').placeholder.includes('ссылку'))return false
   send(G.githubUrl+'/tree/'+G.otherBranch)
   if(!await wait(()=>el('activeSourceName').title===G.repo+' @ '+G.otherBranch))return false
   const state=await window.api.project11(el('profile').value,'list',{})
   try{await window.api.project11(el('profile').value,'jobs',{projectId:[...el('project11Pick').options].find(o=>o.textContent==='Музей Б').value});return false}
   catch(e){return String(e).includes('Другой проект выбран')&&state.projects.filter(x=>x.kind==='github').length===2}
  `)||Number(ghPrompts)!==4||Number(posts)!==8||ghInvalid||!ghRequests.includes('/repos/'+repo+'/commits/'+encodeURIComponent(otherBranch))||
   JSON.stringify(files())!==originals)throw Error('GITHUB_LINK_PLUS_SCOPE')
  fs.appendFileSync(path.join(dir,'startup.log'),'DCH_GITHUB_LINK_UI_PASS old_contract=1 denied_no_http=1 unavailable=1 no_project=1 other_project=1 bionic_url=1 real_default_not_main=1 explicit_branch=1 exact_pinned_read=1 scoped_ipc=1 public_no_token=1 no_write=1\n')
  fs.appendFileSync(path.join(dir,'startup.log'),'DCH_UNIFIED_UI_PASS natural_post=1 exact_english_fragments=2 followup_post=1 unrelated_unknown_post=1 second_project_post=1 large_ranked_post=1 unavailable_post=0 intermediate_confirmations=0 canceled_save=1 revoke=1 source_files_unchanged=1 migration_fixture=1 native_picker_and_model_fixture=1\n')
  fs.appendFileSync(path.join(dir,'startup.log'),'DCH_REPORT12_UI_PASS short_inline=1 long_compact=1 full_dialog=1 markdown_roundtrip=1 docx_table_cyrillic_link=1 no_save_request=1 denied_save=1 blind_preview=1 github_not_sent=1 model_fixture=1\n')
  fs.appendFileSync(path.join(dir,'startup.log'),'DCH_REPORT12_PATH_UI_PASS ordinary_preview=1 blind_preview=1 original_export_unchanged=1 github_not_sent=1\n')
 }finally{server.closeAllConnections();server.close()}
}
