const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const {createRequire}=require('node:module');
const {spawn,execFileSync}=require('node:child_process');
const net=require('node:net');
const {createServer}=require('node:http');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const bionic='https://github.com/Dach1980/bionic-personal-expert-ai';
const second='https://github.com/jgm/pandoc';
const goal='Изучи '+bionic+', проверь по docs/audit, что реально испытано по RAG и CAD, и подготовь отчёт с источниками.';
const detail='Кириллица в проверке экспорта. Не выдаём план за выполненное испытание. '.repeat(27);
const report='# Контрольный отчёт\n\n'+detail+'\n\n| Параметр | Статус |\n|---|---|\n| Тест | Стенд |\n\nПуть в синтетическом ответе: D:/Private/demo.txt | D:\\Client Files\\demo.txt | Текст не удалён.';
async function listen(s){await new Promise((ok,fail)=>{s.once('error',fail);s.listen(0,'127.0.0.1',ok);});return s.address().port;}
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
 const appdir=join(desktop,'out','DCH Local-win32-x64');
 const {chromium}=createRequire(join(desktop,'package.json'))('@playwright/test');
 const root=fs.mkdtempSync(join(os.tmpdir(),'dch-goose15-'));
 const evidence=resolve('goose15-dch-evidence');fs.mkdirSync(evidence,{recursive:true});
 const requests=[],trace=[];let fixtureError=null,page;
 const model=createServer(async(req,res)=>{
  trace.push({method:req.method,url:req.url});
  if(req.method==='GET'){
   res.setHeader('content-type','application/json');return res.end(JSON.stringify({object:'list',data:[{id:'dch-fixture',object:'model',owned_by:'fixture'}]}));
  }
  try{
   assert.equal(req.method,'POST');assert.equal(req.url,'/v1/chat/completions');
   let bytes='';for await(const chunk of req)bytes+=chunk;
   const body=JSON.parse(bytes);requests.push(body);
   assert.equal(body.model,'dch-fixture');assert.ok(!body.tools||body.tools.length===0,'model must not receive tools');
   const input=JSON.stringify(body.messages);const audit=input.includes(bionic), switched=input.includes(second);
   if(switched)assert.ok(input.includes('jgm/pandoc')&&!input.includes(bionic),'session evidence must not mix');
   if(audit){
    assert.ok(input.includes('REMAINING_RESEARCH_CHECKLIST.md')&&input.includes('11_RAG_CAD_DATA_MCP_EXECUTION')&&input.includes('16_RAG_CAD_DATA_MCP_EXECUTION')&&input.includes('TASK_NOT_RESULT'));
    assert.ok(!input.includes('dch-git-fixture-secret'));
   }
   const answer=(audit?report:input.includes('длинный контрольный ответ')?report+'\n\nОбычный чат без источников.':'LOCAL_DCH_OK');
   const base={id:'chatcmpl-fixture-'+requests.length,created:Math.floor(Date.now()/1000),model:'dch-fixture'};
   if(body.stream){
    res.writeHead(200,{'content-type':'text/event-stream'});
    for(const step of [{i:{role:'assistant',content:answer},end:null},{i:{},end:'stop'}])
     res.write('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices:[{index:0,delta:step.i,finish_reason:step.end}]})+'\n\n');
    return res.end('data: [DONE]\n\n');
   }
   res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({...base,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content:answer},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:220,total_tokens:320}}));
  }catch(e){fixtureError=e;res.writeHead(500).end('{}');}
 });
 const port=await listen(model);const tmp=net.createServer();const debug=await listen(tmp);await new Promise(r=>tmp.close(r));
 const log=fs.openSync(join(evidence,'desktop-process.log'),'w');
 const child=spawn(join(appdir,'DCH Local.exe'),[],{cwd:root,env:{...process.env,ENABLE_PLAYWRIGHT:'true',PLAYWRIGHT_DEBUG_PORT:String(debug),
  DCH_CI_ROOT:root,DCH_CI_LMSTUDIO:'http://127.0.0.1:'+port,GOOSE_LOCALE:'ru'},stdio:['ignore',log,log]});
 let browser;
 try{
  for(let n=0;n<100&&!browser;n++){
   if(child.exitCode!==null)throw Error('Desktop exit '+child.exitCode);
   try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+debug,{timeout:850});}catch{await wait(300);}
  }
  assert.ok(browser,'Desktop CDP not ready');
  for(let i=0;i<80&&!page;i++){
   for(const c of browser.contexts())for(const p of c.pages()){
    if(await p.locator('#dynamic-textarea').count().catch(()=>0)){page=p;break;}
   }
   if(!page)await wait(400);
  }
  assert.ok(page,'Chat composer not present');
  const ask=async text=>{
   const input=page.locator('#dynamic-textarea:visible');
   await input.fill(text);
   await page.getByRole('button',{name:/^(Send|Отправить)$/}).last().click({timeout:15000});
  };
  page.on('pageerror',error=>trace.push({rendererError:String(error).slice(0,800)}));
  page.on('console',message=>{if(message.type()==='error')trace.push({rendererConsole:message.text().slice(0,800)});});
  await ask('Скажи контрольную фразу');
  await page.getByText('LOCAL_DCH_OK',{exact:true}).last().waitFor({timeout:30000});
  if(fixtureError)throw fixtureError;
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:15000});
  await ask('Дай длинный контрольный ответ');
  const normal=page.getByText('Открыть отчёт',{exact:true}).last();
  await normal.waitFor({timeout:30000});
  await normal.click();
  await page.getByText(/Обычный чат без источников/).last().waitFor({timeout:12000});
  assert.ok(!JSON.stringify(requests).includes('DCH: ИСТОЧНИКИ'));
  await normal.click();
  await page.locator('button[aria-label="Stop"]:visible').waitFor({state:'hidden',timeout:15000});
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
  assert.ok(requests.some(r=>JSON.stringify(r.messages).includes('TASK_NOT_RESULT')),'audit evidence did not reach the model');
  await reports.last().click();
  const prior=requests.length;
  await page.getByRole('button',{name:'Предпросмотр для GitHub'}).last().click();
  const pre=page.locator('details[open] pre').filter({hasText:'[путь скрыт]'}).last();
  await pre.waitFor({timeout:10000});
  const preview=await pre.textContent();
  assert.ok(preview.includes('[путь скрыт]')&&!preview.includes('Private')&&!preview.includes('Client Files'),'path cleaning');
  assert.equal(requests.length,prior);
  assert.ok(!fixtureError);
  const scopes=fs.readdirSync(join(root,'dch-evidence')).flatMap(key=>{
   const resolved=join(root,'dch-evidence',key,'source.json');
   return fs.existsSync(resolved)?[JSON.parse(fs.readFileSync(resolved,'utf8')).bundle]:[];
  });
  assert.equal(scopes.length,1);
  // Compare exact lines against the actual immutable GitHub commit in a second,
  // independent read (not against the model's paraphrase).
  const chosen=scopes[0].sources.filter(x=>x.kind==='RESULT_CANDIDATE').slice(0,2);
  assert.equal(chosen.length,2);
  for(const s of chosen){
   const url='https://raw.githubusercontent.com/'+scopes[0].repo+'/'+scopes[0].revision+'/'+s.path;
   const raw=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});assert.equal(raw.status,200);
   assert.equal((await raw.text()).replace(/\r\n?/g,'\n').split('\n').slice(s.start-1,s.end).join('\n'),s.text);
  }
  await page.screenshot({path:join(evidence,'dch15-windows.png')});
  const old=page.locator('[data-session-id]').filter({has:page.locator('#dynamic-textarea:visible')});
  const previousSession=await old.getAttribute('data-session-id');
  const goSecond=clickDialog('Разрешить чтение репозитория GitHub?','Разрешить чтение');
  await ask('Изучи '+second+' и объясни конвертацию Markdown в DOCX; приведи источники.');
  await goSecond;
  for(let i=0;i<100&&!JSON.stringify(requests.at(-1)).includes(second);i++)await wait(300);
  assert.ok(JSON.stringify(requests.at(-1)).includes(second),'second repository not requested');
  assert.notEqual(await page.locator('[data-session-id]').filter({has:page.locator('#dynamic-textarea:visible')}).getAttribute('data-session-id'),previousSession);
  if(fixtureError)throw fixtureError;
  fs.writeFileSync(join(evidence,'runtime.json'),JSON.stringify({bionicRevision:scopes[0].revision,branch:scopes[0].branch,
   read:scopes[0].read,omitted:scopes[0].omitted,quotes:chosen.map(({path,start,end,url})=>({path,start,end,url})),modelFixtureRequests:requests.length},null,2));
  console.log('DCH_GOOSE15_DESKTOP_PASS real_github=1 pinned_quotes=2 no_tools=1 decline=1 preview=1 normal_long=1 second_repo=1 model_fixture=1');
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
  if(browser)await browser.close().catch(()=>{});
  if(child.pid)try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{}
  fs.closeSync(log);model.closeAllConnections();model.close();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
