const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const Module=require('node:module');
const mammoth=require('mammoth');

// Native handler contract, with explicit synthetic dialogs. No GitHub write or model.
async function main(){
 const root=fs.mkdtempSync(join(os.tmpdir(),'dch-report15-'));
 const sent=new Map(),frame={url:'file:///dch-test'},sender={mainFrame:frame},event={sender,senderFrame:frame};
 const filename=ext=>join(root,'document.'+ext);
 const mock={BrowserWindow:{fromWebContents:()=>({})},ipcMain:{handle:(name,fn)=>sent.set(name,fn)},
  dialog:{showSaveDialog:async(_win,opts)=>({canceled:false,filePath:filename(opts.filters[0].extensions[0])}),showMessageBox:async()=>({response:0})}};
 const load=Module._load;Module._load=function(x,...args){if(x==='electron')return mock;return load.call(this,x,...args);};
 try{
  require(resolve(process.argv[2])).installDch(root);
  const target=sent.get('dch:report'),key='session-A',hash='a'.repeat(40);
  const original='# Отчёт\n\n| Параметр | Результат |\n|---|---|\n| CAD | Тест |\n\nПути: D:/Private/demo.txt | D:\\Client Files\\demo.txt | Сохранён текст.';
  const grant={key,goal:'Проверить синтетический отчёт',bundle:{repo:'test/repo',revision:hash,branch:'trunk',sources:[
   {id:'r',path:'docs/test.md',start:2,end:2,text:'Исходная цитата.',url:'https://github.com/test/repo/blob/'+hash+'/docs/test.md#L2'}
  ]}};
  const home=join(root,'dch-evidence',key);
  fs.mkdirSync(home,{recursive:true});fs.writeFileSync(join(home,'source.json'),JSON.stringify(grant));
  const args={key,message:'msg-1',model:'fixture',text:original};
  assert.equal(await target(event,{...args,action:'persist'}),null);
  const preview=await target(event,{...args,action:'report'}),blind=await target(event,{...args,action:'blind'});
  assert.ok(preview.includes('[путь скрыт]')&&!/Private|Client Files/.test(preview));
  assert.ok(blind.includes('Исходная цитата')&&!blind.includes('Сохранён текст'));
  assert.ok(!JSON.stringify(await target(event,{...args,key:'session-B',action:'report'})).includes('Исходная цитата'));
  await target(event,{...args,action:'md'});
  await target(event,{...args,action:'docx'});
  assert.ok(fs.readFileSync(filename('md'),'utf8').includes(original));
  const report=await mammoth.convertToHtml({buffer:fs.readFileSync(filename('docx'))});
  assert.ok(report.value.includes('<table>')&&report.value.includes('Исходная цитата')&&report.value.includes('Сохранён текст'));
  await assert.rejects(target(event,{...args,action:'md'}),/EEXIST/);
  const switchScope=sent.get('dch:scope-switch');
  assert.equal(await switchScope(event,{key,text:'Изучи https://github.com/other/project'}),true);
  assert.equal(await switchScope(event,{key,text:'Уточни https://github.com/test/repo'}),false);
  assert.equal(await target(event,{...args,action:'revoke'}),'Доступ отозван.');
  await assert.rejects(target(event,{...args,action:'persist'}),/отозван/);
  assert.ok(fs.existsSync(filename('docx'))&&!fs.existsSync(join(home,'source.json')));
  console.log('DCH_GOOSE15_REPORT_PASS md=1 docx=1 preview=1 blind=1 isolation=1 revoke=1 source_unchanged=1');
 }finally{Module._load=load;fs.rmSync(root,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
