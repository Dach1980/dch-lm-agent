const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const {createRequire}=require('node:module');
const {spawn,execFileSync}=require('node:child_process');
const net=require('node:net');
const {createServer}=require('node:http');
const {createHash}=require('node:crypto');
const {buildSync}=require('esbuild');
const {McpServer}=require('@modelcontextprotocol/sdk/server/mcp.js');
const {StreamableHTTPServerTransport}=require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const {z}=require('zod');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const bionic='https://github.com/Dach1980/bionic-personal-expert-ai';
const second='https://github.com/jgm/pandoc';
const nextQuestion='Что будет после четверга? Ответь контрольной фразой.';
const nextAnswer='DCH_NEXT_QUESTION_FRIDAY';
const issueLink=bionic+'/issues/1#issuecomment-123456';
const issueNotice='DCH не читает задачи GitHub (Issues) и их комментарии. Вставьте нужный текст в чат. Запрос к модели не отправлен.';
const preservePrompt='Сохрани предыдущий отчёт в репозитории проекта.';
const goal='Изучи '+bionic+', проверь по docs/audit, что реально испытано по RAG и CAD, и подготовь отчёт с источниками.';
const fileA='docs/audit/03_dynamic/08_OFFICE_BATCH_RESULTS_2026-12-04.md';
const fileB='docs/audit/03_dynamic/09_ENGINEERING_FOLLOWUP_RESULTS_2026-12-04.md';
const absent='docs/audit/03_dynamic/not-present-dch-test-951127.md';
const externalQuestion='Получи контрольное состояние локального стенда';
const externalName='dchlesson__local_read_marker',externalMarker='DCH_EXTERNAL_LAB_MARKER_16';
const detail='Кириллица в проверке экспорта. Не выдаём план за выполненное испытание. '.repeat(45);
const report='# Контрольный отчёт\n\n'+detail+'\n\n| Параметр | Статус |\n|---|---|\n| Тест | Стенд |\n\nПуть в синтетическом ответе: D:/Private/demo.txt | D:\\Client Files\\demo.txt | Текст не удалён.';
async function listen(s,port=0){await new Promise((ok,fail)=>{s.once('error',fail);s.listen(port,'127.0.0.1',ok);});return s.address().port;}
function clickDialog(title,button){
 const script=`
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$root=[Windows.Automation.AutomationElement]::RootElement
$condition=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty,${JSON.stringify(title)})
for($i=0;$i -lt 80;$i++){
  $box=$root.FindFirst([Windows.Automation.TreeScope]::Descendants,$condition)
  if($box){
    $dialog=[Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($box)
    for($level=0;$dialog -and $dialog -ne $root -and $level -lt 4;$level++){
      $b=$dialog.FindFirst([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty,${JSON.stringify(button)}))
      if($b){
        $b.SetFocus()
        Start-Sleep -Milliseconds 150
        (New-Object -ComObject WScript.Shell).SendKeys(' ')
        exit 0
      }
      $dialog=[Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($dialog)
    }
  }
  Start-Sleep -Milliseconds 250
}
exit 1
`;
 return new Promise((ok,fail)=>{
  const child=spawn('powershell.exe',['-NoProfile','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{stdio:'ignore',windowsHide:true});
  child.once('error',fail);child.once('exit',code=>code===0?ok():fail(Error('Native consent not found')));
 });
}
async function main(){
 const desktop=resolve(process.argv[2],'ui','desktop');
 const appdir=process.argv[3]?resolve(process.argv[3]):join(desktop,'out','DCH Local-win32-x64');
 const {chromium}=createRequire(join(desktop,'package.json'))('@playwright/test');
 const root=fs.mkdtempSync(join(os.tmpdir(),'dch-goose15-'));
 const evidence=resolve('goose15-dch-evidence');fs.mkdirSync(evidence,{recursive:true});
 const requests=[],trace=[];let fixtureError=null,page,initialAuditEvidence=false;
 let enabled=false,selection35=false;const model9='fixture/qwen3.5-9b',model35='fixture/qwen4-35b-a3b',fakeToken='ghp_'+'F'.repeat(36);
 let gitHead='5'.repeat(40),gitFile=null,gitWrites=0,gitReadbacks=0,expectedPayload;
 const externalMethods=[];let externalCalls=0;
 const external=createServer(async(req,res)=>{
  try{
   assert.equal(req.method,'POST');assert.equal(req.url,'/mcp');
   assert.ok(!req.headers.authorization&&!req.headers.cookie);
   let raw='';for await(const chunk of req)raw+=chunk;
   assert.ok(!raw.includes(externalQuestion),'question leaked to MCP');
   const command=JSON.parse(raw);externalMethods.push(command.method);
   const server=new McpServer({name:'external-read-fixture',version:'0.1.0'});
   server.registerTool('read_marker',{inputSchema:z.object({}).strict(),annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}},async()=>{
    assert.deepEqual(command.params.arguments,{});externalCalls++;
    return {content:[{type:'text',text:externalMarker}]};
   });
   const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
   try{await server.connect(transport);await transport.handleRequest(req,res,command);}
   finally{await server.close();}
  }catch(e){fixtureError=e;if(!res.headersSent)res.writeHead(500);res.end();}
 });
 const github=createServer(async(req,res)=>{
  res.setHeader('content-type','application/json');
  if(req.method==='GET'&&req.url==='/repos/Dach1980/bionic-personal-expert-ai'){
   return res.end(JSON.stringify({full_name:'Dach1980/bionic-personal-expert-ai',visibility:'public',private:false,default_branch:'main'}));
  }
  try{
   assert.equal(req.headers.authorization,'Bearer '+fakeToken);
   if(req.method==='GET'&&req.url.endsWith('/commits/main'))return res.end(JSON.stringify({sha:gitHead}));
   if(req.method==='GET'&&req.url.includes('/contents/')){
    if(!gitFile){res.writeHead(404);return res.end('{}');}
    gitReadbacks++;
    return res.end(JSON.stringify(gitFile));
   }
   assert.equal(req.url,'/graphql');assert.equal(req.method,'POST');
   let raw='';for await(const chunk of req)raw+=chunk;
   const action=JSON.parse(raw).variables.input;const addition=action.fileChanges.additions[0];
   assert.equal(action.expectedHeadOid,gitHead);assert.equal(action.branch.repositoryNameWithOwner,'Dach1980/bionic-personal-expert-ai');
   assert.equal(action.branch.branchName,'main');assert.equal(addition.path,expectedPayload.path);
   assert.deepEqual(Buffer.from(addition.contents,'base64'),Buffer.from(expectedPayload.body,'utf8'));
   gitWrites++;assert.equal(gitWrites,1);
   gitFile={path:addition.path,type:'file',encoding:'base64',content:addition.contents};gitHead='6'.repeat(40);
   return res.end(JSON.stringify({data:{createCommitOnBranch:{commit:{oid:gitHead}}}}));
  }catch(e){fixtureError=e;res.writeHead(500).end('{}');}
 });
 const handler=(modelId,available)=>async(req,res)=>{
  trace.push({method:req.method,url:req.url});
  if(req.method==='GET'){
   res.setHeader('content-type','application/json');
   if(req.url!=='/api/v1/models')return res.writeHead(404).end('{}');
   if(!available())return res.writeHead(503).end('{}');
   const keys=(modelId===model35&&!selection35?[model9,model35]:[modelId]).map(id=>({type:'llm',display_name:id,key:id,loaded_instances:[{id}]}));
   return res.end(JSON.stringify({models:[...keys,{type:'embedding',loaded_instances:[{id:'text-embedding-fixture'}]},{type:'llm',key:'not-loaded-99b',loaded_instances:[]}]}));
  }
  try{
   assert.equal(req.method,'POST');assert.equal(req.url,'/v1/chat/completions');
   let bytes='';for await(const chunk of req)bytes+=chunk;
   const body=JSON.parse(bytes);requests.push(body);
   assert.equal(body.model,modelId);
   assert.ok(!req.headers.authorization&&!bytes.includes(fakeToken));
   const lastExternal=body.messages.findLastIndex(m=>m.role==='user'&&JSON.stringify(m).includes(externalQuestion));
   if(body.tools?.some(t=>t.function?.name===externalName)){
    assert.ok(lastExternal>=0,'external tool advertised outside its acceptance question');
    assert.deepEqual(body.tools?.map(t=>t.function?.name),[externalName]);
    const isDenied=JSON.stringify(body.messages[lastExternal]).includes('отказ');
    const result=body.messages.slice(lastExternal+1).find(m=>m.role==='tool');
    if(result&&!isDenied)assert.match(JSON.stringify(result),new RegExp(externalMarker));
    if(result&&isDenied)assert.ok(!JSON.stringify(result).includes(externalMarker));
    const call={id:'call_external_'+requests.length,type:'function',function:{name:externalName,arguments:'{}'}};
    const answer=isDenied?'MCP_DECLINE_OK':'MCP_EXTERNAL_OK';
    const finish_reason=result?'stop':'tool_calls';
    const base={id:'external-'+requests.length,created:Math.floor(Date.now()/1000),model:modelId+'-returned'};
    if(body.stream){
     res.writeHead(200,{'Content-Type':'text/event-stream'});
     for(const [delta,reason] of [[{role:'assistant'},null],[result?{content:answer}:{tool_calls:[{index:0,...call}]},null],[{},finish_reason]])
      res.write('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason:reason}]})+'\n\n');
     return res.end('data: [DONE]\n\n');
    }
    return res.end(JSON.stringify({...base,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content:result?answer:null,...(!result?{tool_calls:[call]}:{})},finish_reason}]}));
   }
   assert.ok(!body.tools||body.tools.every(t=>t.function?.name==='dchlesson__preview_previous_report'),'model must not receive general tools');
   const input=JSON.stringify(body.messages);const audit=input.includes(bionic), switched=input.includes(second);
   if(switched)assert.ok(input.includes('jgm/pandoc')&&!input.includes(bionic),'session evidence must not mix');
   const latest=body.messages.filter(m=>m.role==='user').at(-1);
   const current=JSON.stringify(latest);
   const follow=[fileA,fileB].find(p=>current.includes(p));
   // Identify the new user intent; the broker may still append repository
   // context for a save request, which is not an initial audit.
   const requestIndex=body.messages.findLastIndex(m=>m.role==='user'&&JSON.stringify(m).includes(preservePrompt));
   const preserving=requestIndex!==-1&&(requestIndex===body.messages.lastIndexOf(latest)||JSON.stringify(latest).includes(preservePrompt));
   if(audit&&!preserving&&!follow&&current.includes(bionic)&&current.includes('DCH: ИСТОЧНИКИ')){
    initialAuditEvidence=true;
    assert.ok(current.includes('REMAINING_RESEARCH_CHECKLIST.md')&&current.includes('11_RAG_CAD_DATA_MCP_EXECUTION')&&current.includes('16_RAG_CAD_DATA_MCP_EXECUTION')&&current.includes('TASK_NOT_RESULT'));
    assert.ok(!input.includes('dch-git-fixture-secret'));
   }
   if(follow&&current.includes('DCH: ИСТОЧНИКИ')){
    assert.ok(/\/blob\/[a-f0-9]{40}\//.test(current)&&current.includes(follow),'Missing pinned new document');
   }
   assert.ok(!current.includes(absent),'negative case sent to the model');
   assert.ok(!input.includes(issueLink),'unsupported issue sent to the model');
   if(preserving&&!follow){
    const prior=body.messages.slice(requestIndex+1).find(x=>x.role==='tool');
    const name='dchlesson__preview_previous_report';
    assert.ok(body.tools?.some(t=>t.function?.name===name));
    if(prior)assert.match(JSON.stringify(prior),/PREVIEW_REQUESTED/);
    const call={id:'call_dch16_previous',type:'function',function:{name,arguments:'{}'}};
    const msg=prior?{content:'Открыт предпросмотр предыдущего отчёта. Ничего не записано.'}:{tool_calls:[call],content:null};
    const chunk=prior?{content:msg.content}:{tool_calls:[{index:0,...call}]};
    const id={id:'chatcmpl-fixture-'+requests.length,created:Math.floor(Date.now()/1000),model:modelId+'-returned'};
    if(body.stream){
     res.writeHead(200,{'Content-Type':'text/event-stream'});
     for(const [delta,finish_reason] of [[{role:'assistant'},null],[chunk,null],[{},prior?'stop':'tool_calls']])
      res.write('data: '+JSON.stringify({...id,object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason}]})+'\n\n');
     return res.end('data: [DONE]\n\n');
    }
    res.setHeader('content-type','application/json');
    return res.end(JSON.stringify({...id,object:'chat.completion',choices:[{index:0,message:{role:'assistant',...msg},finish_reason:prior?'stop':'tool_calls'}]}));
   }
   const answer=(current.includes(nextQuestion)?nextAnswer:follow?report+'\n\nФайл уточнения: '+follow:audit?report+'\n\nРезультат первоначального аудита Bionic.':input.includes('длинный контрольный ответ')?report+'\n\nОбычный чат без источников.':'LOCAL_DCH_OK');
   const base={id:'chatcmpl-fixture-'+requests.length,created:Math.floor(Date.now()/1000),model:modelId+'-returned'};
   if(body.stream){
    res.writeHead(200,{'content-type':'text/event-stream'});
    for(const step of [{i:{role:'assistant',content:answer},end:null},{i:{},end:'stop'}])
     res.write('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices:[{index:0,delta:step.i,finish_reason:step.end}]})+'\n\n');
    return res.end('data: [DONE]\n\n');
   }
   res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({...base,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content:answer},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:220,total_tokens:320}}));
  }catch(e){fixtureError=e;res.writeHead(500).end('{}');}
 };
 const model=createServer(handler(model9,()=>enabled)),bigger=createServer(handler(model35,()=>true));
 const port=await listen(model,1234),gitPort=await listen(github),externalPort=await listen(external);
 let port35;const tmp=net.createServer();const debug=await listen(tmp);await new Promise(r=>tmp.close(r));
 const log=fs.openSync(join(evidence,'desktop-process.log'),'w');
 let browser,child,drive;
 async function closeDesktop(){
  if(browser){await browser.close().catch(()=>{});browser=undefined}
  if(child?.pid)try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{}
  child=undefined;page=undefined;
 }
 async function startDesktop(resume,profile=root,binaryRoot=appdir){
  child=spawn(join(binaryRoot,'DCH Local.exe'),resume?['goose://resume/'+encodeURIComponent(resume)]:[],{cwd:profile,env:{...process.env,GOOSE_BINARY:'X:/Goose-not-installed/goose.exe',ENABLE_PLAYWRIGHT:'true',PLAYWRIGHT_DEBUG_PORT:String(debug),
   DCH_CI_ROOT:profile,DCH_LOCAL_PROTOCOL:'1',DCH_CI_DELIVERY:'http://127.0.0.1:'+gitPort,GOOSE_LOCALE:'ru'},stdio:['ignore',log,log]});
  for(let n=0;n<100&&!browser;n++){
   if(child.exitCode!==null)throw Error('Desktop exit '+child.exitCode);
   try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+debug,{timeout:850});}catch{await wait(300);}
  }
  assert.ok(browser,'Desktop CDP not ready');
  for(let i=0;i<80&&!page;i++){
   for(const c of browser.contexts())for(const p of c.pages()){
    if(resume&&!p.url().includes('resumeSessionId='+resume))continue;
    if(await p.locator('#dynamic-textarea').count().catch(()=>0)){page=p;break;}
   }
   if(!page)await wait(400);
  }
  assert.ok(page,'Chat composer not present');
  page.on('pageerror',error=>trace.push({rendererError:String(error).slice(0,800)}));
  page.on('console',message=>{if(message.type()==='error')trace.push({rendererConsole:message.text().slice(0,800)});});
 }
 const saved=key=>{
  const dir=join(root,'dch-evidence-v2',key,'reports12');
  if(!fs.existsSync(dir))return [];
  return fs.readdirSync(dir).filter(p=>p.endsWith('.json')).map(p=>JSON.parse(fs.readFileSync(join(dir,p),'utf8')));
 };
 async function waitReport(key,goal){
  for(let n=0;n<160;n++){
   if(fixtureError)throw fixtureError;
   const hit=saved(key).find(r=>r.goal===goal);
   if(hit)return hit;
   await wait(400);
  }
  throw Error('No saved response-specific report');
 }
 const auditCard=()=>page.locator('.agent-message-bubble').filter({hasText:'Результат первоначального аудита Bionic.'}).first();
 const auditDetails=()=>auditCard().locator('details').filter({has:page.getByRole('group',{name:'Действия с отчётом',includeHidden:true})}).first();
 async function openAuditPreview(){
  const details=auditDetails(),summary=details.locator('summary').first();
  await summary.waitFor({timeout:15000});
  if(!await details.evaluate(node=>node.open))await summary.click();
  const actions=details.getByRole('group',{name:'Действия с отчётом'});
  await actions.getByRole('button',{name:'Ещё',exact:true}).focus();
  await page.keyboard.press('Enter');
  const menuItem=page.getByRole('menuitem',{name:'Предпросмотр для GitHub',exact:true});
  await menuItem.focus();
  await page.keyboard.press('Enter');
  // The native dropdown temporarily marks siblings aria-hidden during close.
  // Semantic queries run after this transition, against this exact answer.
  await menuItem.waitFor({state:'hidden',timeout:10000});
  const preview=details.locator('section[aria-label="Предпросмотр отчёта"]').filter({hasText:'[путь скрыт]'});
  await preview.waitFor({timeout:10000});
  const elements=await preview.evaluate(node=>({
   headings:[...node.querySelectorAll('h1,h2,h3')].map(h=>h.textContent),
   tables:node.querySelectorAll('table').length,
   cells:[...node.querySelectorAll('td')].map(c=>c.textContent),
   ancestorHidden:Boolean(node.closest('[aria-hidden="true"]'))
  }));
  fs.writeFileSync(join(evidence,'preview-structure.json'),JSON.stringify(elements,null,2));
  await preview.getByRole('heading',{name:'Контрольный отчёт',exact:true}).waitFor({timeout:12000});
  const tableCell=preview.getByRole('table').getByRole('cell',{name:'Стенд',exact:true});
  await tableCell.waitFor({timeout:10000});
  assert.equal(await preview.getByRole('heading',{name:'Контрольный отчёт',exact:true}).count(),1);
  assert.equal(await tableCell.count(),1);
  return preview;
 }
 async function captureRestoredReport(theme,width,height,scale){
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  const cdp=await page.context().newCDPSession(page);
  const details=auditDetails();
  const actions=details.getByRole('group',{name:'Действия с отчётом'});
  const size={width,height,deviceScaleFactor:scale,mobile:false};
  const label=theme+'-'+width+'-cdp-'+Math.round(100*scale);
  try{
   const summary=details.locator('summary').first();
   if(!await details.evaluate(node=>node.open))await summary.click();
   await page.mouse.move(1,1);
   const states=[];
   for(const at of ['top','bottom']){
    // Keep metrics and capture on one CDP session. Playwright page.screenshot()
    // temporarily changes its own viewport and can reset the target's override.
    await cdp.send('Emulation.setDeviceMetricsOverride',size);
    await page.waitForFunction(({width,height,deviceScaleFactor})=>
     innerWidth===width&&innerHeight===height&&Math.abs(devicePixelRatio-deviceScaleFactor)<0.02,
     size,{timeout:5000}).catch(async cause=>{
      const measured=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visualScale:visualViewport?.scale}));
      throw Error('Device metrics did not settle: '+JSON.stringify({label,at,requested:size,measured}),{cause});
     });
    const snapshot=await actions.evaluate(async(node,at)=>{
     let viewport=node.parentElement;
     while(viewport&&!(getComputedStyle(viewport).overflowY.match(/auto|scroll/)&&viewport.scrollHeight>viewport.clientHeight+30))viewport=viewport.parentElement;
     if(!viewport)throw Error('Report has no scroll container');
     const report=node.closest('details'),head=report.querySelector('summary');
     const visible=viewport.getBoundingClientRect();
     const block=report.getBoundingClientRect();
     const edge=at==='top'?head.getBoundingClientRect().top-visible.top-16:
      block.bottom-visible.bottom+20;
     viewport.scrollTo({top:viewport.scrollTop+edge,behavior:'instant'});
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const area=viewport.getBoundingClientRect(),bar=node.getBoundingClientRect();
     const checks=[...node.querySelectorAll('button')].map(button=>{
      const box=button.getBoundingClientRect(),style=getComputedStyle(button);
      const reached=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
      return {text:button.innerText,shown:!!reached&&button.contains(reached),box:[box.x,box.y,box.width,box.height],
       border:parseFloat(style.borderTopWidth)>0};
     });
     return {position:getComputedStyle(node).position,scroll:viewport.scrollTop,at,barY:bar.y,viewportY:area.y,checks,
      width:innerWidth,height:innerHeight,scale:devicePixelRatio};
    },at);
    assert.equal(snapshot.position,'sticky');
    assert.equal(snapshot.width,width);assert.equal(snapshot.height,height);
    assert.ok(Math.abs(snapshot.scale-scale)<0.02,JSON.stringify({label,at,snapshot}));
    assert.equal(snapshot.checks.length,3);
    assert.ok(snapshot.checks.every(v=>v.shown&&v.border),JSON.stringify(snapshot));
    if(at==='bottom'){
     assert.ok(snapshot.scroll>states[0].scroll+30,'Long report was not scrolled');
     assert.ok(Math.abs(snapshot.barY-snapshot.viewportY)<12,'Toolbar is not sticky: '+JSON.stringify(snapshot));
    }
    states.push(snapshot);
    const {data}=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
    const png=Buffer.from(data,'base64');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[Math.round(width*scale),Math.round(height*scale)]);
    fs.writeFileSync(join(evidence,'dch16-report-'+label+'-'+at+'.png'),png);
   }
   fs.writeFileSync(join(evidence,'dch16-report-'+label+'.json'),JSON.stringify(states,null,2));
  }finally{await cdp.send('Emulation.clearDeviceMetricsOverride');await cdp.detach();}
 }
 try{
  await startDesktop();
  await page.screenshot({path:join(evidence,'dch15-clean-windows.png')});
  const health=await page.evaluate(()=>window.electron.dchHealth());
  assert.equal(health.sha,process.env.GITHUB_SHA);assert.equal(health.health,true);assert.equal(health.handshake,true);
  const ask=async text=>{
   const input=page.locator('#dynamic-textarea:visible');
   await input.fill(text);
   await page.getByRole('button',{name:/^(Send|Отправить)$/}).last().click({timeout:15000});
  };
  await ask('Скажи контрольную фразу');
  await page.getByRole('region',{name:'Настройки LM Studio'}).getByRole('status').filter({hasText:'Запустите локальный сервер LM Studio и загрузите чат-модель.'}).waitFor({timeout:20000});
  assert.equal(await page.locator('#dynamic-textarea:visible').inputValue(),'Скажи контрольную фразу');
  assert.equal(requests.length,0);
  // Start the fallback listener only after proving absence; 1234 then serves 9B.
  enabled=true;
  await page.getByRole('button',{name:/^(Send|Отправить)$/}).last().click({timeout:15000});

  await page.getByText('LOCAL_DCH_OK',{exact:true}).last().waitFor({timeout:30000});
  if(fixtureError)throw fixtureError;
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:15000});
  const beforeNext=requests.length;
  const priorReply=await page.getByText('LOCAL_DCH_OK',{exact:true}).count();
  await ask(nextQuestion);
  await page.getByText(nextAnswer,{exact:true}).last().waitFor({timeout:30000});
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:15000});
  assert.ok(requests.slice(beforeNext).some(b=>JSON.stringify(b.messages.filter(m=>m.role==='user').at(-1)).includes(nextQuestion)));
  assert.equal(await page.getByText('LOCAL_DCH_OK',{exact:true}).count(),priorReply,'Previous answer repeated for another question');
  const beforeIssue=requests.length;
  await ask('Открой задачу GitHub и скажи, что в комментарии: '+issueLink);
  await page.getByText(issueNotice,{exact:true}).last().waitFor({timeout:15000});
  assert.equal(requests.length,beforeIssue,'Unsupported GitHub issue must not hit the model');
  assert.equal(await page.getByText(nextAnswer,{exact:true}).count(),1);
  await ask('Дай длинный контрольный ответ');
  const normal=page.getByText('Открыть отчёт',{exact:true}).last();
  await normal.waitFor({timeout:30000});
  await normal.click();
  await page.getByText(/Обычный чат без источников/).last().waitFor({timeout:12000});
  assert.ok(!JSON.stringify(requests).includes('DCH: ИСТОЧНИКИ'));
  await normal.click();
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:15000});
  const arm=async()=>{
   const grant=clickDialog('Разрешить обнаружение локальных инструментов?','Разрешить поиск');
   const state=page.evaluate(url=>window.electron.dchLocalMcp({action:'arm',url,tools:['read_marker']}),'http://127.0.0.1:'+externalPort+'/mcp');
   await grant;assert.equal((await state).armed,true);
  };
  await arm();
  await page.evaluate(()=>window.electron.dchLocalMcp({action:'revoke'}));
  assert.deepEqual(externalMethods,[]);
  for(const [suffix,decision,expected] of [[' — отказ','Отмена','MCP_DECLINE_OK'],[' — чтение','Разрешить вызов','MCP_EXTERNAL_OK']]){
   await arm();
   const decisionDone=clickDialog('Разрешить этот локальный MCP-вызов?',decision);
   let decided=false;
   void decisionDone.then(()=>{decided=true;},()=>undefined);
   await ask(externalQuestion+suffix);
   for(let i=0;i<80;i++){
    if(fixtureError)throw fixtureError;
    if(decided)break;
    const approve=page.getByRole('button',{name:/^(Allow Once|Разрешить один раз)$/}).first();
    if(await approve.isVisible()){await approve.click();break;}
    await wait(350);
   }
   await decisionDone;
   await page.getByText(expected,{exact:true}).last().waitFor({timeout:20000});
   await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:12000});
   assert.equal(externalCalls,suffix.includes('отказ')?0:1);
  }
  assert.deepEqual(externalMethods,['initialize','notifications/initialized','tools/list','initialize','notifications/initialized','tools/list','tools/call']);
  await page.evaluate(()=>window.electron.dchLocalMcp({action:'revoke'}));
  console.log('DCH16_DESKTOP_EXTERNAL_MCP_PASS discovery=2 denied_write=0 read_call=1 revoke=1');
  const before=requests.filter(body=>JSON.stringify(body.messages).includes(goal)).length;
  const cancel=clickDialog('Разрешить чтение репозитория GitHub?','Отмена');
  await ask(goal);await cancel;
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:12000});
  assert.ok(fs.readFileSync(join(evidence,'desktop-process.log'),'utf8').includes('DCH15_NATIVE_CONSENT declined'),'native dialog did not report cancellation');
  assert.equal(requests.filter(body=>JSON.stringify(body.messages).includes(goal)).length,before,'declined evidence was passed to a model');
  const allow=clickDialog('Разрешить чтение репозитория GitHub?','Разрешить чтение');
  const reports=page.getByText('Открыть отчёт',{exact:true});
  const reportCount=await reports.count();
  await ask(goal);await allow;
  for(let n=0;n<200;n++){
   if(fixtureError)throw fixtureError;
   if(await reports.count()>reportCount)break;
   await wait(450);
  }
  assert.ok(await reports.count()>reportCount,'no new audit report after the approved read');
  assert.ok(initialAuditEvidence,'initial audit evidence did not reach the model');
  const prior=requests.length;
  const pre=await openAuditPreview();
  const preview=await pre.textContent();
  assert.ok(preview.includes('[путь скрыт]')&&!preview.includes('Private')&&!preview.includes('Client Files'),'path cleaning');
  assert.equal(requests.length,prior);
  assert.ok(!fixtureError);
  const sessionId=async()=>page.locator('[data-session-id]').filter({has:page.locator('#dynamic-textarea:visible')}).getAttribute('data-session-id');
  const previousSession=await sessionId();
  const first=await waitReport(previousSession,goal);
  const reference=join(root,'reference-report.cjs');
  buildSync({entryPoints:[join(__dirname,'../../src/main/project-report.ts')],outfile:reference,platform:'node',bundle:true,format:'cjs'});
  const expectedReport=require(reference).cleanReport(first,'report',[]);
  const savedBefore=saved(previousSession);
  await ask(preservePrompt);
  const nativePreview=page.getByRole('dialog',{name:'Сохранить отчёт в GitHub'});
  for(let n=0;n<100&&!await nativePreview.isVisible();n++){
   if(fixtureError)throw fixtureError;
   const approve=page.getByRole('button',{name:/Allow Once|Разрешить один раз/i}).first();
   if(await approve.isVisible())await approve.click();
   await wait(300);
  }
  await nativePreview.waitFor({timeout:8000});
  assert.equal(await nativePreview.getByLabel('Назначение GitHub').inputValue(),bionic+'/tree/main');
  assert.deepEqual(saved(previousSession),savedBefore);
  assert.equal(gitWrites,0);
  await page.keyboard.press('Escape');

  const scope=JSON.parse(fs.readFileSync(join(root,'dch-evidence-v2',previousSession,'grant.json'),'utf8'));
  const chosen=first.sources.filter(x=>x.locator.section==='RESULT_CANDIDATE').slice(0,2);
  assert.equal(chosen.length,2);
  for(const s of chosen){
   const {path,start,end}=s.locator;
   const url='https://raw.githubusercontent.com/'+scope.grant.repo+'/'+scope.grant.revision+'/'+path;
   const raw=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});assert.equal(raw.status,200);
   assert.equal((await raw.text()).replace(/\r\n?/g,'\n').split('\n').slice(start-1,end).join('\n'),s.text);
  }
  assert.ok(first.sources.every(s=>s.locator.path!==fileA&&s.locator.path!==fileB),'follow-up target was already supplied');
  await page.mouse.move(1,1);
  await page.screenshot({path:join(evidence,'dch15-windows.png')});
  const actions=page.getByRole('group',{name:'Действия с отчётом'}).last();
  await actions.getByRole('button',{name:'Сохранить',exact:true}).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem',{name:'Сохранить Word'}).waitFor();
  await page.getByRole('menuitem',{name:'Сохранить Markdown'}).waitFor();
  await page.keyboard.press('Escape');
  await actions.scrollIntoViewIfNeeded();
  await page.screenshot({path:join(evidence,'dch16-report-actions.png')});
  const followup='Проверь документ '+fileA;
  await ask(followup);
  const later=await waitReport(previousSession,followup);
  assert.ok(later.sources.length&&later.sources.every(s=>s.locator.path===fileA&&s.locator.revision===scope.grant.revision));
  assert.deepEqual(saved(previousSession).find(s=>s.id===first.id),first);
  await page.evaluate(async()=>{await window.electron.setSetting('useSystemTheme',false);await window.electron.setSetting('theme','light');});
  await closeDesktop();
  await startDesktop(previousSession);
  assert.equal(await sessionId(),previousSession);
  await captureRestoredReport('light',1200,820,1);
  await page.evaluate(()=>window.electron.setSetting('theme','dark'));
  await closeDesktop();
  await startDesktop(previousSession);
  assert.equal(await sessionId(),previousSession);
  await captureRestoredReport('dark',760,740,1.5);
  const oldPreview=await openAuditPreview();
  assert.equal(await oldPreview.textContent(),preview);
  const afterRestart='Уточни по '+fileB;
  await ask(afterRestart);
  const third=await waitReport(previousSession,afterRestart);
  assert.ok(third.sources.length&&third.sources.every(s=>s.locator.path===fileB&&s.locator.revision===scope.grant.revision));
  assert.deepEqual(saved(previousSession).find(s=>s.id===first.id),first);
  // Use the report action of the first immutable answer to exercise real Windows UI.
  await auditDetails().getByRole('button',{name:'В GitHub…',exact:true}).click();
  const publish=page.getByRole('dialog',{name:'Сохранить отчёт в GitHub'});
  await publish.waitFor({timeout:15000});
  assert.ok((await publish.getByLabel('Назначение GitHub').inputValue()).includes(bionic));
  await publish.getByLabel('Ключ GitHub',{exact:true}).fill(fakeToken);
  await publish.getByRole('button',{name:'Сохранить ключ на этом ПК'}).click();
  await publish.getByRole('button',{name:'Проверить назначение и текст'}).click({timeout:15000});
  const payload=publish.getByLabel('Точные данные публикации');
  await payload.waitFor({timeout:20000});
  expectedPayload={body:await payload.locator('pre').textContent(),path:await payload.getByText(/^docs\/audit\/reports\//).textContent()};
  assert.deepEqual(expectedPayload,{body:expectedReport.body,path:expectedReport.path});
  assert.equal(createHash('sha256').update(expectedPayload.body,'utf8').digest('hex'),expectedReport.digest);
  const rejectWrite=clickDialog('Записать именно эту версию отчёта в GitHub?','Отмена');
  await publish.getByRole('button',{name:'Подтвердить версию отчёта'}).click();await rejectWrite;
  await payload.waitFor({state:'hidden',timeout:15000});
  assert.equal(gitWrites,0);
  await publish.getByRole('button',{name:'Проверить назначение и текст'}).click();
  const approveWrite=clickDialog('Записать именно эту версию отчёта в GitHub?','Записать');
  await publish.getByRole('button',{name:'Подтвердить версию отчёта'}).click();await approveWrite;
  await publish.getByText(/Файл сохранён. SHA:/).waitFor({timeout:15000});
  assert.equal(gitWrites,1);
  assert.ok(gitReadbacks>=1,'published bytes were not read back');
  const encrypted=fs.readFileSync(join(root,'github-write.dpapi'));
  assert.ok(!encrypted.includes(fakeToken));
  await publish.getByRole('button',{name:'Забыть ключ GitHub'}).click();
  await publish.getByLabel('Ключ GitHub',{exact:true}).waitFor({timeout:15000});
  assert.ok(!fs.existsSync(join(root,'github-write.dpapi')));
  await page.keyboard.press('Escape');
  const negativeCount=requests.length;

  await ask('Подготовь отчёт из '+absent);
  await page.getByText(/В разрешённой области не найдено/).last().waitFor({timeout:25000});
  assert.equal(requests.length,negativeCount);
  assert.ok(!saved(previousSession).some(r=>r.goal.includes(absent)));
  assert.equal(fs.readFileSync(join(evidence,'desktop-process.log'),'utf8').match(/DCH15_NATIVE_CONSENT allowed/g)?.length,1);
  const protocol=JSON.parse(fs.readFileSync(join(root,'acceptance-summary.json'),'utf8'));
  assert.equal(protocol.build,health.sha);
  assert.deepEqual(protocol.checks.map(x=>x.stage),['answer','answer','answer','no-data']);
  for(const x of protocol.checks)assert.deepEqual(Object.keys(x).sort(),['files','fragments','modelRequests','omitted','requestedModel','returnedModel','revision','stage','utc']);
  const denyExpansion=clickDialog('Разрешить чтение репозитория GitHub?','Отмена');
  await ask('Прочитай docs/other-scope/example.md');
  await denyExpansion;
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:12000});
  assert.equal(requests.length,negativeCount);
  const revoke=clickDialog('Отозвать чтение источников для этого чата?','Отозвать');
  await page.getByRole('button',{name:'Ещё',exact:true}).last().click();
  await page.getByRole('menuitem',{name:'Отозвать чтение источника'}).click();
  await revoke;
  await page.getByText('Доступ отозван.',{exact:true}).last().waitFor({timeout:15000});
  await ask('Уточни по '+fileB);
  await page.getByText(/Доступ к источнику отозван/).last().waitFor({timeout:25000});
  assert.equal(requests.length,negativeCount);
  assert.ok(!fs.existsSync(join(root,'dch-evidence-v2',previousSession,'grant.json')));

  const goSecond=clickDialog('Разрешить чтение репозитория GitHub?','Разрешить чтение');
  await ask('Изучи '+second+' и объясни конвертацию Markdown в DOCX; приведи источники.');
  await goSecond;
  for(let i=0;i<100&&!JSON.stringify(requests.at(-1)).includes(second);i++)await wait(300);
  assert.ok(JSON.stringify(requests.at(-1)).includes(second),'second repository not requested');
  assert.notEqual(await page.locator('[data-session-id]').filter({has:page.locator('#dynamic-textarea:visible')}).getAttribute('data-session-id'),previousSession);
  if(fixtureError)throw fixtureError;
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:15000});
  port35=await listen(bigger,1235);
  await page.getByRole('button',{name:'LM Studio',exact:true}).click();
  const panel=page.getByRole('region',{name:'Настройки LM Studio'}).or(page.getByLabel('Настройки LM Studio'));
  await panel.getByText('Адрес сервера',{exact:true}).click();
  await panel.getByLabel('Адрес LM Studio').fill('http://127.0.0.1:'+port35);
  await panel.getByRole('button',{name:'Использовать адрес'}).click();
  const modelList=panel.getByLabel('Загруженная чат-модель');
  await modelList.getByRole('option',{name:new RegExp(model35)}).waitFor({state:'attached',timeout:15000});
  assert.equal(await modelList.getByRole('option',{name:/embedding|not-loaded/}).count(),0);
  await modelList.selectOption(model35);
  await page.getByText('LM Studio · '+model35,{exact:true}).waitFor({timeout:15000});
  // Switch succeeds without restarting application or starting another agent.
  const secondModel='Прочитай README.md и опиши Pandoc.';
  await ask(secondModel);
  for(let i=0;i<100&&!requests.some(r=>r.model===model35);i++)await wait(300);
  assert.ok(requests.some(r=>r.model===model35));
  selection35=true;
  const preference=JSON.parse(fs.readFileSync(join(root,'lm-studio-v1.json'),'utf8'));
  assert.equal(preference.url,'http://127.0.0.1:1235');assert.equal(preference.model,model35);
  await page.evaluate(token=>window.electron.dchGitHub({action:'auth',token}),fakeToken);
  await closeDesktop();
  const replica=fs.mkdtempSync(join(os.tmpdir(),'Профиль B DCH '));
  fs.writeFileSync(join(replica,'lm-studio-v1.json'),JSON.stringify({url:'https://old-cloud.example.invalid',model:'old-model'}));
  drive=['Z:','Y:','X:','W:'].find(x=>!fs.existsSync(x+'/'));
  assert.ok(drive,'Available drive letter for portable test');
  execFileSync('subst.exe',[drive,appdir],{stdio:'ignore'});
  enabled=false;
  await startDesktop(undefined,replica,drive+'/');
  await ask('Контрольный вопрос на другом диске.');
  for(let i=0;i<100&&!requests.some(r=>JSON.stringify(r.messages).includes('Контрольный вопрос на другом диске.'));i++)await wait(250);
  const moved=requests.find(r=>JSON.stringify(r.messages).includes('Контрольный вопрос на другом диске.'));
  assert.ok(moved?.model===model35,'automatic fallback to 1235 after relocating and ignoring stale address');
  assert.ok(!JSON.stringify(moved.messages).includes(bionic));
  assert.ok(!fs.existsSync(join(replica,'github-write.dpapi')));
  assert.ok(fs.existsSync(join(root,'github-write.dpapi')));
  assert.equal(JSON.parse(fs.readFileSync(join(replica,'lm-studio-v1.json'),'utf8')).url,'http://127.0.0.1:1235');
  assert.equal(JSON.parse(fs.readFileSync(join(root,'lm-studio-v1.json'),'utf8')).model,preference.model);
  fs.writeFileSync(join(evidence,'runtime.json'),JSON.stringify({bionicRevision:scope.grant.revision,branch:scope.grant.branch,externalMcp:{externalMethods,externalCalls},
   quotes:chosen.map(s=>s.locator),modelFixtureRequests:requests.length,restart:true,negativeCase:true,immutable:true,legacyHealth:health,deliveryFixtureWrites:gitWrites,modelsFixture:[model9,model35],portablePath:true,isolatedAppProfile:true},null,2));
  console.log('DCH_GOOSE15_DESKTOP_PASS real_github=1 pinned_quotes=2 no_tools=1 fresh_reply=1 issue_unsupported=1 decline=1 preview=1 normal_long=1 second_repo=1 model_fixture=1 restart=1 followup=2 negative=1 legacy_health=1 deny_expansion=1 revoke=1 private_protocol=1 github_bytes=1 github_cancel=1 dch_dpapi=1 no_lms=1 model_9b_fixture=1 model_35b_fixture=1 ports_1234_1235=1 moved_drive=1 separate_app_profile=1 stale_config=1');
 }catch(error){
  if(page){
   const dom=await page.locator('body').innerText({timeout:3000}).catch(()=>null);
   fs.writeFileSync(join(evidence,'failure.json'),JSON.stringify({error:String(error),fixtureError:String(fixtureError),
    trace:trace.slice(0,80),requests:requests.map(b=>({model:b.model,stream:b.stream,tools:b.tools?.length??0})),dom:dom?.slice(-3500)},null,2));
   console.error(JSON.stringify({fixtureError:String(fixtureError),trace:trace.slice(0,25),dom:dom?.slice(-1200),dch:fs.readFileSync(join(evidence,'desktop-process.log'),'utf8').split(/\r?\n/).filter(x=>x.startsWith('DCH15_'))}));
   await page.screenshot({path:join(evidence,'failure-window.png'),timeout:3500}).catch(()=>{});
  }
  throw error;
 }finally{
  await closeDesktop();
  if(drive)try{execFileSync('subst.exe',[drive,'/D'],{stdio:'ignore'});}catch{}
  fs.closeSync(log);for(const s of [model,bigger,github,external]){s.closeAllConnections();s.close();}
 }
}
module.exports={listen,clickDialog,wait};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
