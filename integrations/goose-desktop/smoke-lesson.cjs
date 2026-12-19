const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
const {StreamableHTTPClientTransport}=require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const esbuild=require('esbuild');

(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'dch-lesson16-'));
 let gateway,client;
 try{
  const bundle=path.join(temp,'lesson.cjs');
  esbuild.buildSync({stdin:{contents:`export * from './lesson-draft'; export * from './lesson-tools'; export * from './model-local'`,
    resolveDir:__dirname,loader:'ts'},bundle:true,platform:'node',format:'cjs',outfile:bundle});
  const lib=require(bundle);
  assert.equal(lib.lessonGitHubLink('https://github.com/Fixture/school/blob/main/lessons/sample.html').repoUrl,'https://github.com/Fixture/school/tree/main');
  assert.equal(lib.lessonGitHubLink('https://github.com/Fixture/school/blob/fix%2Fissue/lessons/sample.html#L15').link.branch,'fix/issue');
  assert.ok(!lib.lessonGitHubLink('https://github.com/Fixture/school/blob/main/lessons/../outside.html'));
  const an='This paragraph describes a prediction.';
  const source='<!doctype html>\n<html lang="en"><head><link rel="alternate" hreflang="ru" href="ru.html"><script src="../scripts/lesson.js"></script></head><body>'+
    '<main><section id="intro"><p>'+an+'</p><p><a href="source.html">Do not remove the link.</a></p></section>'+
    '<section id="quiz"><form><label>One<input name="q0"></label></form></section></main></body></html>';
  const op={section:'intro',anchor:an,operation:'append',prose:['Example: <script> stays text & wording.']};
  const revised=lib.reviseLesson(source,[op]);
  assert.equal(revised.replace('\n<p>Example: &lt;script&gt; stays text &amp; wording.</p>',''),source);
  assert.throws(()=>lib.reviseLesson(source,[op,op]),/пересекаются/);
  assert.throws(()=>lib.reviseLesson(source,[{...op,anchor:'Do not remove the link.'}]),/не найден/);
  assert.throws(()=>lib.reviseLesson(source,[{...op,anchor:'invented anchor'}]),/не найден/);
  assert.throws(()=>lib.lessonDiff('lessons/../outside.html',source,revised));
  assert.deepEqual(lib.readLesson(source).assets,['scripts/lesson.js']);
  const root=process.argv[2];
  if(root){
   const out=process.argv[3]??temp;
   fs.mkdirSync(out,{recursive:true});
   const files=[
    ['a-11-1-2-les-a-0189.html','anchors-1112-0',[
     'Представьте фильтр писем. Для одного письма модель решила «спам». Якорь «есть слово “скидка” и незнакомый отправитель» объясняет прогноз, только если похожие письма с этими двумя признаками обычно получают тот же ответ модели. Правило не говорит, что письмо на самом деле спам.',
     'Вопрос: если второе условие делает правило надёжнее, но оно подходит меньшему числу писем, что изменилось? Ответ: precision может вырасти, а coverage уменьшиться.'
    ]],
    ['a-11-1-1-les-a-0188.html',null,[
     'Пример: правило «если в письме есть вложение, отправить на проверку» описывает только одну ветвь принятия решения. Чтобы понять остальные случаи, нужны другие правила.'
    ]]
   ];
   for(const [name,id,prose] of files){
    const original=fs.readFileSync(path.join(root,'lessons',name),'utf8');
    const sections=lib.readLesson(original).paragraphs;
    const target=sections.find(x=>x.anchors.length&&(id?x.section===id:!['lesson-navigation','lesson-glossary','lesson-sources'].includes(x.section)));
    assert.ok(target,'editable lesson section');
    const after=lib.reviseLesson(original,[{section:target.section,anchor:target.anchors[0],prose,operation:'append'}]);
    assert.equal(after.replace(/\n<p>(?:Представьте фильтр|Пример: правило)[\s\S]*?<\/p>(?:\n<p>Вопрос:[\s\S]*?<\/p>)?/,''),original);
    fs.writeFileSync(path.join(out,name),after);
    fs.writeFileSync(path.join(out,name+'.diff'),lib.lessonDiff('lessons/'+name,original,after).diff);
    console.log('DCH16_REAL_LESSON_DRAFT',name,crypto.createHash('sha256').update(original).digest('hex'));
   }
  }
  gateway=lib.localModelGateway(temp);
  const ready=await gateway.ready;
  const url=new URL(ready.host+'/dch-lesson/example');
  const headers={Accept:'application/json, text/event-stream','Content-Type':'application/json'};
  assert.equal((await fetch(url,{method:'POST',headers,body:'{}'})).status,403);
  client=new Client({name:'dch-test',version:'1'});
  await client.connect(new StreamableHTTPClientTransport(url,{requestInit:{headers:{Authorization:'Bearer '+ready.lessonToken}}}));
  const listed=(await client.listTools()).tools.map(x=>x.name).sort();
  assert.deepEqual(listed,[],'Unscoped broker must not advertise tools');
  await assert.rejects(client.callTool({name:'read_lesson',arguments:{query:'intro'}}), e=>e.code===-32601);
  const {InMemoryTransport}=require('@modelcontextprotocol/sdk/inMemory.js');
  const bytes=Buffer.from(source),blob=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  const tree='a'.repeat(40),rev='b'.repeat(40),sourcePath='lessons/sample.html';
  let action;
  const perm=new AbortController();
  const turn={grant:{repo:'Fixture/school',branch:'main',tree,revision:rev},directory:'lessons',signal:perm.signal,
    guard:()=>perm.signal.throwIfAborted(),opened:new Map(),budget:9,onDraft:d=>{action=d},onReport:()=>{throw Error('no prior report')},
    media:{diagram:async()=>({svg:'<svg xmlns="http://www.w3.org/2000/svg"></svg>',width:720,height:200})}};
  const server=lib.lessonTools(turn,
   async (url,init)=>{
    assert.equal(new URL(url).origin,'https://api.github.com');
    assert.equal(init?.method??'GET','GET');
    if(String(url).includes('/git/trees/'+tree))return Response.json({sha:tree,truncated:false,tree:[
      {path:sourcePath,size:bytes.length,type:'blob',mode:'100644',sha:blob}]});
    if(String(url).endsWith('/git/blobs/'+blob))return Response.json({sha:blob,encoding:'base64',content:bytes.toString('base64')});
    throw Error('unexpected URL');
   });
  const [a,b]=InMemoryTransport.createLinkedPair();
  const scopeClient=new Client({name:'dch-test-scope',version:'1'});
  await server.connect(b);
  await scopeClient.connect(a);
  try{
   assert.deepEqual((await scopeClient.listTools()).tools.map(t=>t.name).sort(),['draft_lesson','preview_previous_report','read_lesson']);
   assert.ok((await scopeClient.callTool({name:'draft_lesson',arguments:{path:sourcePath,edits:[op]}})).isError);
   const reading=await scopeClient.callTool({name:'read_lesson',arguments:{path:sourcePath}});
   assert.equal(JSON.parse(reading.content[0].text).revision,rev);
   const result=await scopeClient.callTool({name:'draft_lesson',arguments:{path:sourcePath,edits:[op]}});
   assert.equal(JSON.parse(result.content[0].text).sha256,action.digest);
   assert.equal(action.diff,lib.lessonDiff(sourcePath,source,revised).diff);
   turn.previousDraft=action;
   turn.opened.clear();
   const current=await scopeClient.callTool({name:'read_lesson',arguments:{path:sourcePath}});
   assert.equal(JSON.parse(current.content[0].text).fromLocalDraft,true);
   const figure=await scopeClient.callTool({name:'draft_lesson',arguments:{path:sourcePath,diagram:{
    section:'intro',title:'Example and result',alt:'Two local steps',caption:'Read and compare',
    nodes:[{title:'Read',detail:'First step'},{title:'Compare',detail:'Second step'}]}}});
   assert.equal(JSON.parse(figure.content[0].text).status,'LOCAL_DRAFT');
   assert.equal(action.body.replace(/<figure[^]*?<\/figure>/,''),revised,'SVG edit must preserve the previous draft');
   assert.ok(action.diff.includes('Example: &lt;script&gt;'));
   assert.equal(action.files.length,2);
   perm.abort();
   assert.ok((await scopeClient.callTool({name:'draft_lesson',arguments:{path:sourcePath,edits:[op]}})).isError);
  }finally{await scopeClient.close();await server.close()}
  const allowed=lib.allowedToolName;
  assert.ok(allowed('dchlesson__read_lesson'));
  assert.ok(!allowed('developer__shell'));
  console.log('DCH16_LESSON_CONTRACT_PASS safe_plaintext=1 exact_diff=1 mcp_scoped_list=3 mcp_unscoped_list=0 unauthenticated=403 no_turn_blocked=1 unknown_tool_blocked=1 pinned_blob=1 actual_mcp_diff=1 revoked=1');
 }finally{
  await client?.close();gateway?.close();fs.rmSync(temp,{force:true,recursive:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
