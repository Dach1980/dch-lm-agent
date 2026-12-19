const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const Module=require('node:module');
const mammoth=require('mammoth');

// Native handler contract with mocked dialogs. Each install recreates the IPC state.
async function main(){
 const root=fs.mkdtempSync(join(os.tmpdir(),'dch-report15-'));
 const sent=new Map(),frame={url:'file:///dch-test'},sender={mainFrame:frame},event={sender,senderFrame:frame};
 let exported;const filename=ext=>join(root,exported+'.'+ext);
 const mock={BrowserWindow:{fromWebContents:()=>({})},ipcMain:{handle:(name,fn)=>sent.set(name,fn)},
  dialog:{showSaveDialog:async(_win,opts)=>({canceled:false,filePath:filename(opts.filters[0].extensions[0])}),showMessageBox:async()=>({response:0})}};
 const load=Module._load;Module._load=function(x,...args){if(x==='electron')return mock;return load.call(this,x,...args);};
 try{
  const {installDch}=require(resolve(process.argv[2]));installDch(root);
  const target=(action,msg='msg-1',key='session-A')=>sent.get('dch:report')(event,{key,message:msg,action});
  const evidence=(key,attempt,text)=>sent.get('dch:evidence')(event,{key,attempt,text});
  const complete=(key,attempt,message,text)=>sent.get('dch:complete')(event,{key,attempt,message,text,model:'fixture'});
  const original='# Отчёт\n\n| Параметр | Результат |\n|---|---|\n| CAD | Тест |\n\nПути: D:/Private/demo.txt | D:\\Client Files\\demo.txt | Сохранён текст.\n\n- Первый пункт.\n\n  Второй абзац пункта.\n\n  1. Вложенный пункт.\n\nФормула: м<sup>2</sup>.';
  const key='session-A';
  await evidence(key,'attempt1','Проверить синтетический отчёт');
  assert.equal(await complete(key,'wrong','msg-2',original),false);
  assert.equal(await complete(key,'attempt1','msg-1',original),true);
  const preview=await target('report');
  await assert.rejects(target('blind'),/REVIEW_SOURCES_MISSING/);
  assert.ok(preview.includes('[путь скрыт]')&&!/Private|Client Files/.test(preview));
  exported='one';await target('md');await target('docx');
  const bytes=fs.readFileSync(filename('md'));
  assert.ok(bytes.toString().includes('Проверить синтетический отчёт'));
  const word=await mammoth.convertToHtml({buffer:fs.readFileSync(filename('docx'))});
  assert.ok(word.value.includes('<table>')&&word.value.includes('Сохранён текст'));
  assert.match(word.value,/<sup>2<\/sup>/);
  assert.match(word.value,/<p>[^<]*Первый пункт.<\/p><p>Второй абзац пункта.<\/p><p>[^<]*Вложенный пункт./);
  await assert.rejects(target('md'),/EEXIST/);
  await evidence(key,'attempt2','Второй вопрос');await complete(key,'attempt2','msg-2','Второй ответ');
  assert.ok((await target('report','msg-2')).includes('Второй ответ'));
  installDch(root);
  assert.equal(await target('report'),preview);
  exported='one-again';await target('md');assert.deepEqual(fs.readFileSync(filename('md')),bytes);
  await assert.rejects(target('report','msg-999'),/задним числом/);
  await assert.rejects(target('report','msg-1','session-B'),/задним числом/);
  await evidence(key,'attempt3','Запрос без ответа');
  assert.equal(await complete(key,'attempt3'),false);
  await assert.rejects(target('report','msg-3'),/задним числом/);
  const home=join(root,'dch-evidence-v2',key);
  fs.writeFileSync(join(home,'grant.json'),JSON.stringify({kind:'public',url:'https://github.com/test/repo',grant:{repo:'test/repo',branch:'trunk',revision:'a'.repeat(40),tree:'b'.repeat(40)},directory:'docs',until:Date.now()+3600}));
  const switchScope=sent.get('dch:scope-switch');
  assert.equal(await switchScope(event,{key,text:'Изучи https://github.com/other/project'}),true);
  assert.equal(await switchScope(event,{key,text:'Уточни https://github.com/test/repo'}),false);
  assert.equal(await target('revoke'),'Доступ отозван.');
  await assert.rejects(evidence(key,'attempt4','Прочитай ещё'),/отозван/);
  assert.ok(fs.existsSync(join(root,'one.docx'))&&!fs.existsSync(join(home,'grant.json')));
  console.log('DCH_GOOSE15_REPORT_PASS md=1 docx=1 preview=1 blind_no_sources=1 isolation=1 revoke=1 source_unchanged=1 immutable=1 persisted=1 no_backfill=1');
 }finally{Module._load=load;fs.rmSync(root,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
