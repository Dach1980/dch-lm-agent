const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const Module=require('node:module');
const {Document,Paragraph,Packer}=require('docx');
const ExcelJS=require('exceljs');

function pdf(text){
 const stream='BT /F1 14 Tf 50 700 Td ('+text+') Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
 let document='%PDF-1.4\n';const offsets=[];
 for(const [i,obj] of objects.entries()){offsets.push(document.length);document+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';}
 return document+'xref\n0 6\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
  'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+document.length+'\n%%EOF\n';
}
async function main(){
 const root=fs.mkdtempSync(join(os.tmpdir(),'dch-local-formats-'));
 const sent=new Map(),frame={url:'file:///dch-test'},sender={mainFrame:frame},event={sender,senderFrame:frame};
 const folder=join(root,'local-project'),outside=join(root,'outside');fs.mkdirSync(folder);fs.mkdirSync(outside);
 let destination=join(folder,'must-not-write.md');
 const mock={BrowserWindow:{fromWebContents:()=>({})},ipcMain:{handle:(name,fn)=>sent.set(name,fn)},
  dialog:{showOpenDialog:async(_w,opts)=>({canceled:false,filePaths:[opts.properties.includes('openFile')?join(folder,'report.docx'):folder]}),showMessageBox:async()=>({response:0}),
  showSaveDialog:async()=>({canceled:false,filePath:destination})}};
 const load=Module._load;Module._load=function(x,...args){if(x==='electron')return mock;return load.call(this,x,...args);};
 const save=process.resourcesPath;process.resourcesPath=resolve(process.argv[2],'..','..');
 try{
  fs.writeFileSync(join(folder,'report.pdf'),pdf('LAB-PDF-203'));
  fs.writeFileSync(join(folder,'report.docx'),await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('LAB-DOCX-306')]}]})));
  const workbook=new ExcelJS.Workbook();workbook.addWorksheet('Sheet1').getCell('A1').value='LAB-XLSX-409';
  await workbook.xlsx.writeFile(join(folder,'report.xlsx'));
  fs.writeFileSync(join(folder,'readme.md'),'LAB-MD-102');
  fs.writeFileSync(join(outside,'isolation.md'),'OUTSIDE-911');
  const before=Object.fromEntries(fs.readdirSync(folder).map(p=>[p,fs.readFileSync(join(folder,p))]));
  const {installDch}=require(resolve(process.argv[2]));installDch(root);
  const key='local-chat',ask=(attempt,text)=>sent.get('dch:evidence')(event,{key,attempt,text});
  const first=await ask('turn1','/папка Какие контрольные маркеры есть в документах?');
  for(const s of ['LAB-PDF-203','LAB-DOCX-306','LAB-XLSX-409','LAB-MD-102'])assert.ok(first.includes(s),s+' is missing');
  assert.ok(!first.includes('OUTSIDE-911')&&!first.includes(folder));
  const tag=first.match(/"id":"(s_[a-f0-9]+)"/)[1];
  await sent.get('dch:complete')(event,{key,attempt:'turn1',message:'msg1',text:'Источник ['+tag+']'});
  const report=sent.get('dch:report');
  assert.ok((await report(event,{key,message:'msg1',action:'blind'})).includes('LAB-'));
  await assert.rejects(report(event,{key,message:'msg1',action:'md'}),/вне исходного проекта/);
  destination=join(outside,'original.md');
  await report(event,{key,message:'msg1',action:'md'});
  const exportBefore=fs.readFileSync(destination);
  assert.ok(exportBefore.toString().includes('Какие контрольные маркеры')&&exportBefore.toString().includes('Тезис по материалам'));
  assert.ok((await ask('turn2','Где есть маркер LAB-DOCX-306?')).includes('LAB-DOCX-306'));
  await sent.get('dch:complete')(event,{key,attempt:'turn2',message:'msg2',text:'Отдельный второй ответ'});
  installDch(root);
  destination=join(outside,'reopened.md');
  await report(event,{key,message:'msg1',action:'md'});
  assert.deepEqual(fs.readFileSync(destination),exportBefore);
  assert.deepEqual(fs.readdirSync(folder),Object.keys(before));
  for(const [p,b] of Object.entries(before))assert.deepEqual(fs.readFileSync(join(folder,p)),b);
  assert.deepEqual(await report(event,{key,message:'msg1',action:'revoke'}),'Доступ отозван.');
  await assert.rejects(ask('turn3','Найди ещё'),/отозван/);
  const picked=await sent.get('dch:attachment')(event);
  const marker='[DCHFILE:'+picked.id+']';
  const answered=await sent.get('dch:evidence')(event,{key:'file-chat',attempt:'attachment-turn',text:'Прочитай документ '+marker});
  assert.ok(answered.includes('LAB-DOCX-306')&&!answered.includes('LAB-PDF-203')&&!answered.includes(marker));
  assert.equal(picked.name,'report.docx');
  await sent.get('dch:complete')(event,{key:'file-chat',attempt:'attachment-turn',message:'attachment-answer',text:'Прочитан отдельный DOCX'});
  console.log('DCH_GOOSE15_LOCAL_PASS actual_mcp=1 pdf=1 docx=1 xlsx=1 markdown=1 folder_isolation=1 export_outside_only=1 immutable_export=1 mock_picker=1 selected_file=1 revoke=1');
 }finally{Module._load=load;process.resourcesPath=save;fs.rmSync(root,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
