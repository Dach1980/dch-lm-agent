const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {createServer}=require('node:http');
const {createRequire}=require('node:module');
const {applyPatch,parsePatch}=require('diff');
const {clickDialog,listen,wait}=require('./smoke-dch.cjs');
const school='Dach1980/ai-research-dch-school';
const lesson='lessons/a-11-1-2-les-a-0189.html';
const secondLesson='lessons/a-11-1-1-les-a-0188.html';
const source='https://github.com/'+school+'/blob/main/'+lesson;
const gitRoot='/repos/'+school;
const rev='a'.repeat(40),tree='b'.repeat(40),written='c'.repeat(40);
const token='ghp_'+'N'.repeat(36),modelId='fixture/qwen3.5-9b';
const requestText='Улучши объяснение Anchors для начинающих, добавь короткий пример и вопрос с ответом. '+source;
const secondText='Объясни новичку ограничение одиночного правила, покажи черновик. https://github.com/'+school+'/blob/main/'+secondLesson;
const designText='Упрости только схему, остальной урок оставь.';
const scriptPath='scripts/xai-anchors-1112-lesson.js';
const catalogPath='data/catalog/catalog-v3.json';
const tplPath='templates/lesson-page-template.html';
const prose='Пример: якорь описывает, когда локальная модель оставляет то же решение.';
const quiz='Вопрос: что меняется, если условие подходит меньшему числу примеров? Ответ: уменьшается охват.';
const secondProse='Правило объясняет один класс ситуаций. Для остальных случаев нужны другие правила.';
const added=(...paragraphs)=>paragraphs.map(x=>'\n<p>'+x+'</p>').join('');
const createText='Подготовь новый урок на трёх языках и добавь его в черновой каталог.';
const illustrationText='Добавь художественную иллюстрацию.';
const hash=(name,b)=>createHash(name).update(b).digest('hex');
const template='<!doctype html><html lang="{{LOCALE}}"><head><link rel="canonical" href="{{CANONICAL_URL}}"></head><body><main><h1>{{LESSON_TITLE}}</h1>{{LECTURE_CONTENT}}{{GLOSSARY_CARDS}}{{SELF_CHECK_QUESTIONS}}</main></body></html>';
const material={title:'Practice report',description:'Draft, not a release',lead:'Basic example',metadata:['Track A','Practice','Draft'],
 outcomes:['Plan a test','Read the result','Explain variation'],sections:Array.from({length:3},(_,i)=>({title:'Section '+i,paragraphs:['Plain text only.']})),
 glossary:[{term:'Scope',definition:'Allowed example'},{term:'Metric',definition:'Measured quantity'}],
 questions:[{question:'How much?',answer:'There is no number here.'},{question:'Why?',answer:'Use a source.'}],sources:[{url:'https://dchai.ru/',label:'School'}]};
const create={track:'A',code:'11.1.3',id:'les-a-9997',locales:{ru:{...material,title:'Проверка объяснения'},en:material,zh:{...material,title:'解释检查'}}};

const read=async r=>{let b='';for await(const s of r)b+=s;return JSON.parse(b)};
async function main(){
 const desk=resolve(process.argv[2],'ui','desktop'),app=resolve(process.argv[3]);
 const {chromium}=createRequire(join(desk,'package.json'))('@playwright/test');
 const root=fs.mkdtempSync(join(os.tmpdir(),'goose16-unpacked-'));
 const evidence=resolve('goose15-dch-evidence');fs.mkdirSync(evidence,{recursive:true});
 const download=async(path,sha)=>{
  const reply=await fetch('https://dchai.ru/'+path,{redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.equal(reply.status,200);const buffer=Buffer.from(await reply.arrayBuffer());assert.equal(hash('sha256',buffer),sha);return buffer;
 };
 const [bytes,script,catalog,secondBytes]=await Promise.all([
  download(lesson,'25b849828c333d4647f28ae9648c3a61c5359d3865364f3466da9a8501b7a300'),
  download(scriptPath,'7358e7e714903267019c6cee8325869a6fdb4fed27aeda377be886857a99641a'),
  download(catalogPath,'f46f4025e62c0f568bcf93b28d6426feaef99ad57f762a416d9750fb65fe32d2'),
  download(secondLesson,'5430e88ab7c348bfff709c94278fb9e264f63ea5ba99ba3e1503b5ba356ef52d')
 ]);
 const blobs=Object.entries({[lesson]:bytes,[secondLesson]:secondBytes,[scriptPath]:script,[catalogPath]:catalog,[tplPath]:Buffer.from(template)}).map(([path,data])=>
  ({path,data,sha:hash('sha1',Buffer.concat([Buffer.from('blob '+data.length+'\0'),data])),size:data.length,type:'blob',mode:'100644'}));
 const html=bytes.toString('utf8');
 let readStatus=403,branch='',content='',pr=null,fail,anchor='',section='';
 const writes=[],mcp=[],privateReads=[];
 const json=(res,x,n=200)=>res.writeHead(n,{'Content-Type':'application/json'}).end(JSON.stringify(x));
 const github=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname.replace(gitRoot,'');
   const auth=req.headers.authorization;
   if(!auth){assert.equal(p,'');return json(res,{},404)}
   assert.equal(auth,'Bearer '+token);
   if(readStatus!==200)return json(res,{},readStatus);
   if(req.method==='GET')privateReads.push(p);
   if(req.method==='POST')writes.push(p);
   if(p==='')return json(res,{full_name:school,private:true,visibility:'private',default_branch:'main'});
   if(p==='/commits/main')return json(res,{sha:rev,commit:{tree:{sha:tree}}});
   if(p==='/git/trees/'+tree)return json(res,{sha:tree,truncated:false,tree:[
    ...blobs.map(({data,...rest})=>rest),{...blobs.map(({data,...rest})=>rest)[0],path:'lessons/not-in-scope.html'}]});
   if(p.startsWith('/git/blobs/')){
    const found=blobs.find(r=>p.endsWith('/'+r.sha));assert.ok(found);
    return json(res,{sha:found.sha,encoding:'base64',content:found.data.toString('base64')});
   }
   if(p==='/git/ref/heads/main')return json(res,{object:{sha:rev}});
   if(p.startsWith('/git/ref/heads/dch/lesson-'))return branch?json(res,{object:{sha:content?written:rev}}):json(res,{},404);
   if(p==='/git/refs'){const r=await read(req);assert.equal(r.sha,rev);branch=r.ref.slice('refs/heads/'.length);return json(res,{})}
   if(p==='/graphql'){
    const {input}= (await read(req)).variables;assert.equal(input.expectedHeadOid,rev);assert.equal(input.branch.branchName,branch);
    const files=input.fileChanges.additions;assert.equal(files.length,1);assert.equal(files[0].path,lesson);
    content=files[0].contents;
    assert.equal(Buffer.from(content,'base64').toString('utf8').replace(added(prose,quiz),''),html);
    return json(res,{data:{createCommitOnBranch:{commit:{oid:written}}}});
   }
   if(p==='/contents/'+lesson){assert.equal(u.searchParams.get('ref'),written);return json(res,{path:lesson,type:'file',encoding:'base64',content})}
   if(p==='/commits/'+written)return json(res,{sha:written,parents:[{sha:rev}],files:[{filename:lesson,status:'modified'}]});
   if(p==='/pulls'&&req.method==='GET')return json(res,pr?[pr]:[]);
   if(p==='/pulls'&&req.method==='POST'){
    const r=await read(req);assert.equal(r.draft,true);assert.equal(r.head,branch);assert.equal(r.base,'main');
    pr={number:6,draft:true,state:'open',head:{sha:written,ref:branch,repo:{full_name:school}},base:{ref:'main',repo:{full_name:school}}};
    return json(res,pr,201);
   }
   throw Error('Unexpected GitHub fixture route '+p);
  }catch(e){fail=e;json(res,{error:String(e)},500)}
 });
 let modelRequests=0;
 const model=createServer(async(req,res)=>{
  try{
   if(req.method==='GET')return json(res,{models:[{type:'llm',display_name:modelId,key:modelId,loaded_instances:[{id:modelId}]}]});
   modelRequests++;
   const b=await read(req);assert.equal(b.model,modelId);assert.ok(!req.headers.authorization&&!JSON.stringify(b).includes(token));
   // Goose can append its own user-role turn context. Match the actual
   // latest fixture question before looking for native tool results.
   const lastUser=b.messages.findLastIndex(x=>x.role==='user'&&
    ['Улучши объяснение Anchors','Объясни новичку ограничение одиночного правила',designText,createText,illustrationText].some(t=>JSON.stringify(x).includes(t)));
   assert.notEqual(lastUser,-1,'Current chat question missing');
   const current=JSON.stringify(b.messages[lastUser]);
   const design=current.includes(designText),createLesson=current.includes(createText),art=current.includes(illustrationText),second=current.includes(secondLesson);
   const activeLesson=second?secondLesson:lesson;
   const tail=b.messages.slice(lastUser+1),last=tail.filter(x=>x.role==='tool').at(-1);
   const names=b.tools?.map(x=>x.function.name)??[];
   assert.ok(names.includes('dchlesson__read_lesson')&&names.includes('dchlesson__draft_lesson'),'Unexpected advertised tools: '+JSON.stringify(names));
   assert.ok(names.every(n=>n.startsWith('dchlesson__'))&&!JSON.stringify(b.messages).includes('not-in-scope'));
   let use,answer;
   const content=last?(typeof last.content==='string'?last.content:last.content?.[0]?.text??''):'';
   if(!last){use=['dchlesson__read_lesson',{path:activeLesson,...(design?{sourceScript:scriptPath}:{})}];}
   else if(content.includes('paragraphs')){
    const match=JSON.parse(content);
    const s=match.paragraphs.find(x=>x.anchors.length);
    assert.ok(s&&match.path===activeLesson);anchor=s.anchors[0];section=s.section;
    if(design)assert.equal(match.fromLocalDraft,true);
    use=['dchlesson__draft_lesson',{path:activeLesson,...(design?{diagram:{section,sourceScript:scriptPath,figure:match.figureIds[0],title:'Точность и охват',
     alt:'Точность и охват на восьми вариантах',caption:'Точность / охват',nodes:[{title:'Только a=1',detail:'75% / 50%'},{title:'a=1 и b=1',detail:'100% / 25%'}]}}:
     createLesson?{create}:art?{artwork:{section,alt:'Учебный пример',caption:'Пример',prompt:'A small neutral diagram of an envelope and a checklist'}}:
      {edits:[{section,anchor,operation:'append',prose:second?[secondProse]:[prose,quiz]}]})}];
   }else if(art){assert.match(content,/ComfyUI/);answer='ComfyUI не настроен. SVG доступен.';}
   else{
    assert.match(content,/LOCAL_DRAFT/);
    answer='Локальный черновик готов. Не опубликовано.';
   }
   if(use)mcp.push(use[0]);
   const call=use?{id:'call_dch16_'+modelRequests,type:'function',function:{name:use[0],arguments:JSON.stringify(use[1])}}:null;
   const base={id:'chatcmpl-fixture-'+modelRequests,created:Math.floor(Date.now()/1000),model:modelId};
   const end=call?'tool_calls':'stop';
   if(!b.stream)return json(res,{...base,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content:answer??null,...(call?{tool_calls:[call]}:{})},finish_reason:end}],usage:{prompt_tokens:130,completion_tokens:35,total_tokens:165}});
   res.writeHead(200,{'Content-Type':'text/event-stream'});
   for(const [delta,finish_reason] of [[{role:'assistant'},null],[call?{tool_calls:[{index:0,...call}]}:{content:answer},null],[{},end]])
    res.write('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason}]})+'\n\n');
   res.end('data: [DONE]\n\n');
  }catch(e){fail=e;json(res,{error:String(e)},500)}
 });
 let child,browser,page;
 let launchRecord;
 const events=[];
 const mark=(event,detail='')=>events.push({event,detail,when:Date.now()});
 async function selectChatPage(){
  for(const context of browser.contexts())for(const candidate of context.pages()){
   if(candidate.isClosed())continue;
   if(await candidate.locator('#dynamic-textarea:visible').count().catch(e=>{
    if(!candidate.isClosed()&&!/Target page, context or browser has been closed/.test(String(e)))throw e;
    return 0;
   }))return candidate;
  }
 }

 const log=fs.openSync(join(evidence,'desktop16.log'),'w');
 async function startDesktop(modelPort,gitPort){
  const tmp=createServer();
  const cdp=await listen(tmp);await new Promise(r=>tmp.close(r));
  child=spawn(join(app,'DCH Local.exe'),[],{cwd:root,env:{...process.env,ENABLE_PLAYWRIGHT:'true',PLAYWRIGHT_DEBUG_PORT:String(cdp),
   DCH_CI_ROOT:root,DCH_CI_LMSTUDIO:'http://127.0.0.1:'+modelPort,DCH_CI_DELIVERY:'http://127.0.0.1:'+gitPort,GOOSE_LOCALE:'en'},stdio:['ignore',log,log]});
  const proc=child;
  launchRecord={exit:null};
  const record=launchRecord;
  proc.once('exit',(code,signal)=>{record.exit={code,signal};mark('desktop-exit',record.exit);});
  proc.once('error',error=>mark('desktop-process-error',String(error)));
  for(let n=0;n<100&&!browser;n++){
   if(child.exitCode!==null)throw Error('Desktop exit '+child.exitCode);
   try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+cdp,{timeout:850})}catch{await wait(300)}
  }
  assert.ok(browser);
  browser.on('disconnected',()=>mark('cdp-disconnected'));
  for(let n=0;n<100&&!page;n++){
   page=await selectChatPage();
   if(!page)await wait(400);
  }
  assert.ok(page);
  page.on('close',()=>mark('chat-page-closed'));
  page.on('crash',()=>mark('chat-page-crashed'));
 }
 async function closeDesktop(){
  const proc=child;
  if(proc?.pid&&proc.exitCode===null&&proc.signalCode===null){
   const done=new Promise(ok=>proc.once('exit',ok));
   try{execFileSync('taskkill.exe',['/PID',String(proc.pid),'/T','/F'],{stdio:'ignore',timeout:12000});}catch(e){
    mark('taskkill',String(e));
   }
   await Promise.race([done,wait(5000)]);
   assert.ok(proc.exitCode!==null||proc.signalCode!==null,'Previous desktop did not exit');
  }
  await browser?.close().catch(()=>{});
  page=browser=child=undefined;
 }
 try{
  const modelPort=await listen(model),gitPort=await listen(github);
  await startDesktop(modelPort,gitPort);
  const allowTitle='Разрешить чтение этого урока GitHub?';
  const ask=async text=>{
   await page.locator('#dynamic-textarea:visible').fill(text);
   await page.getByRole('button',{name:/^(Send|Отправить)$/}).last().click();
  };
  let consent=clickDialog(allowTitle,'Отмена');
  await ask(requestText);await consent;
  await page.getByText('Чтение отменено. Запрос к модели не отправлен.',{exact:true}).last().waitFor({timeout:26000});
  assert.equal(modelRequests,0);assert.deepEqual(privateReads,[]);
  consent=clickDialog(allowTitle,'Разрешить чтение');
  await ask(requestText);await consent;
  const authDialog=()=>page.getByRole('dialog',{name:'Подключить GitHub'});
  const noCredential=join(root,'github-write.dpapi');
  await authDialog().getByRole('button',{name:'Отмена',exact:true}).click();
  await page.getByText('Подключение GitHub отменено. Запрос к модели не отправлен.',{exact:true}).last().waitFor({timeout:20000});
  assert.equal(modelRequests,0);assert.deepEqual(privateReads,[]);assert.ok(!fs.existsSync(noCredential));
  await ask(requestText);
  await authDialog().getByLabel('Ключ GitHub для чтения').fill(token);
  await authDialog().getByRole('button',{name:'Подключить и продолжить'}).click();
  await page.getByText(/GitHub не подтвердил доступ к уроку/).last().waitFor({timeout:20000});
  assert.equal(modelRequests,0);
  assert.ok(fs.existsSync(noCredential));
  readStatus=401;
  await ask(requestText);
  await authDialog().getByText(/Сохранённый ключ не подтвердил доступ/).waitFor();
  await authDialog().getByRole('button',{name:'Отмена',exact:true}).click();
  await page.getByText('Подключение GitHub отменено. Запрос к модели не отправлен.',{exact:true}).last().waitFor({timeout:20000});
  assert.equal(modelRequests,0);assert.deepEqual(privateReads,[]);
  readStatus=200;
  await ask(requestText);
  const summaries=()=>page.locator('details > summary').filter({hasText:/^Черновик изменений урока · не опубликован$/});
  async function waitForDraft(count){
   for(let n=0;n<150;n++){
    if(fail)throw fail;
    assert.ok(browser.isConnected()&&!launchRecord.exit,'Desktop closed before draft: '+JSON.stringify(events));
    try{
     const visible=await summaries().count();
     if(visible===count)break;
     assert.ok(visible<count,'Unexpected extra lesson draft');
     const approve=page.getByRole('button',{name:/^(Allow Once|Разрешить один раз)$/}).first();
     if(await approve.isVisible())await approve.click({timeout:2500});
    }catch(e){
     if(!/Target page, context or browser has been closed/.test(String(e))||!browser.isConnected()||launchRecord.exit)throw e;
     let replacement;
     for(let i=0;i<10&&!replacement;i++){
      const next=await selectChatPage();
      if(next&&next!==page)replacement=next;else await wait(250);
     }
     if(!replacement)throw e;
     mark('renderer-replaced');
     page=replacement;
    }
    await wait(300);
   }
   assert.equal(await summaries().count(),count);
   const summary=summaries().nth(count-1);
   const card=summary.locator('..');
   await summary.click();
   assert.equal(await card.count(),1);
   assert.ok(await card.evaluate(node=>node instanceof HTMLDetailsElement&&node.open));
   return card;
  }
  const card=await waitForDraft(1);
  await card.getByText(/\(private\)/).waitFor();
  assert.ok((await card.locator('pre').textContent()).includes('+'+'<p>'+prose+'</p>'));
  assert.ok((await card.locator('pre').textContent()).includes('+'+'<p>'+quiz+'</p>'));
  await page.screenshot({path:join(evidence,'dch16-lesson-draft.png')});
  const prButton=card.getByRole('button',{name:'Создать черновой PR в GitHub'});
  const confirmTitle='Создать черновой PR с показанным diff?';
  let confirmation=clickDialog(confirmTitle,'Отмена');
  await prButton.click();await confirmation;assert.deepEqual(writes,[]);
  confirmation=clickDialog(confirmTitle,'Создать черновик PR');
  await prButton.click();await confirmation;
  await card.getByText('https://github.com/'+school+'/pull/6',{exact:true}).waitFor({timeout:20000});
  assert.deepEqual(writes,['/git/refs','/graphql','/pulls']);
  assert.deepEqual(mcp,['dchlesson__read_lesson','dchlesson__draft_lesson']);
  const readScript=clickDialog('Разрешить чтение связанного скрипта урока?','Разрешить чтение');
  await ask(designText);
  const design=await waitForDraft(2);await readScript;
  const svg=design.getByRole('img',{name:'Точность и охват на восьми вариантах'});
  assert.equal(await svg.evaluate(async img=>{await img.decode();return img.naturalWidth;}),720);
  const svgDiff=await design.locator('pre').textContent();
  const svgPatches=parsePatch(svgDiff.split('\nДобавлен ресурс ')[0]);
  assert.equal(svgPatches.length,2);
  const svgPagePatch=svgPatches[0];
  const svgPage=applyPatch(html,svgPagePatch);
  assert.equal(typeof svgPage,'string');
  assert.equal(svgPage.replace(/src="\.\.\/scripts\/dch-[a-f0-9]{24}-lesson\.js"/,'src="../'+scriptPath+'"'),
   Buffer.from(content,'base64').toString('utf8'),'Only the illustration may differ from the previously edited lesson');
  await page.screenshot({path:join(evidence,'dch16-lesson-svg.png')});
  const readCatalog=clickDialog('Разрешить чтение шаблона и каталога школы?','Разрешить чтение');
  await ask(createText);
  const newLesson=await waitForDraft(3);await readCatalog;
  const delta=await newLesson.locator('pre').textContent();
  for(const name of [catalogPath,'les-a-9997.html','les-a-9997-en.html','les-a-9997-zh.html'])assert.ok(delta.includes(name));
  await page.screenshot({path:join(evidence,'dch16-trilingual-draft.png')});
  await ask(illustrationText);
  for(let n=0;n<150;n++){
   if(fail)throw fail;
   const approve=page.getByRole('button',{name:/^(Allow Once|Разрешить один раз)$/}).first();
   if(await approve.isVisible())await approve.click();
   if(await page.getByText('ComfyUI не настроен. SVG доступен.',{exact:true}).last().isVisible())break;
   await wait(300);
  }
  await page.getByText('ComfyUI не настроен. SVG доступен.',{exact:true}).last().waitFor({timeout:8000});
  assert.equal(await summaries().count(),3);
  assert.equal(writes.length,3);
  assert.equal(mcp.length,8);

  const revoke=clickDialog('Отозвать чтение источников для этого чата?','Отозвать');
  await ask('/revoke');await revoke;const n=modelRequests;
  await ask('Уточни предыдущую правку.');
  await page.getByText(/Доступ к источнику отозван/).last().waitFor({timeout:20000});
  assert.equal(modelRequests,n);
  await closeDesktop();
  await startDesktop(modelPort,gitPort);
  assert.ok(fs.existsSync(noCredential),'Windows-protected credential missing after restart');
  const boundary=privateReads.length;
  const secondConsent=clickDialog(allowTitle,'Разрешить чтение');
  await ask(secondText);await secondConsent;
  const rules=await waitForDraft(1),rulesDiff=await rules.locator('pre').textContent();
  assert.equal(await authDialog().isVisible(),false,'saved key was not reused after restart');
  const ruleHtml=secondBytes.toString('utf8');
  const patchedRules=applyPatch(ruleHtml,parsePatch(rulesDiff)[0]);
  assert.equal(typeof patchedRules,'string');
  assert.equal(patchedRules.replace(added(secondProse),''),ruleHtml);
  assert.ok(patchedRules.includes(secondProse));
  const firstBlob=blobs.find(b=>b.path===lesson);
  assert.ok(!privateReads.slice(boundary).some(p=>p.endsWith('/'+firstBlob.sha)),'prior lesson crossed its scope');
  assert.deepEqual(writes,['/git/refs','/graphql','/pulls']);
  assert.equal(mcp.length,10);
  await page.screenshot({path:join(evidence,'dch16-second-lesson.png')});
  fs.writeFileSync(join(evidence,'desktop16-tools.json'),JSON.stringify({sha:process.env.GITHUB_SHA,mcp,fixtureWrites:writes,privateReadRequests:privateReads.length,publicLessonSha:hash('sha256',bytes),secondLessonSha:hash('sha256',secondBytes),persistedAfterRestart:true},null,2));
  console.log('DCH16_PACKAGED_CHAT_PASS private_scope consent auth_cancel=1 auth_403=1 auth_401=1 persisted_key_restart=1 revoke actual_tool_calls=10 pr_cancel=0 pr_fixture=1 public_lesson_diff=2 svg_preserved_text=1 catalog=1 comfy_disabled=1');
 }catch(e){
  if(page)await page.screenshot({path:join(evidence,'dch16-failure.png'),timeout:3500}).catch(()=>{});
  fs.writeFileSync(join(evidence,'desktop16-failure.txt'),String(fail??e)+'\n'+JSON.stringify(events,null,2)+'\n'+(page?await page.locator('body').innerText({timeout:3000}).catch(()=>''):''));
  throw fail??e;
 }finally{
  await closeDesktop();
  fs.closeSync(log);for(const s of [model,github]){s.closeAllConnections();s.close();}
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
