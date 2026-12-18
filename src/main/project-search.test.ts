import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {createServer} from 'node:http'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import {largeCorpus,largeQuestion,exhibitA,exhibitB,naturalQuestion,followupQuestion,unrelatedQuestion} from './project-retrieval-fixtures'
import {EXCERPT_BUDGET,excerptCost} from './project-retrieval'
import {projectStore} from './project-search'
import {localJobs} from './local-job'

let temp:string,root:string,left:string,right:string
beforeEach(()=>{
 temp=fs.mkdtempSync(path.join(os.tmpdir(),'dch-project-'));root=path.join(temp,'state');left=path.join(temp,'left');right=path.join(temp,'right')
 fs.mkdirSync(left);fs.mkdirSync(right)
})
afterEach(()=>fs.rmSync(temp,{recursive:true,force:true}))
const signal=()=>AbortSignal.timeout(20000)
const store=()=>projectStore(root,()=>{throw Error('Local project must not request credentials')})
const put=(dir:string,file:string,value:string)=>fs.writeFileSync(path.join(dir,file),value)
function pdfBody(){
 const stream='BT /F1 12 Tf 20 100 Td (Pump Flow PDF 44) Tj ET'
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream']
 let pdf='%PDF-1.4\n';const offsets=[0]
 for(const [i,o] of objects.entries()){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'}
 return pdf+'xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'
}
it.skipIf(process.env.DCH_TEST_NO_SOCKET==='1')('chat-to-document: one question selects two actual project files; local transport preserves deliverable and citations separately',async()=>{
 put(left,'agreement.md','# Срок\nПоставка через 8 суток.\n')
 put(left,'spec.txt','Поставка через 12 суток.\n')
 put(right,'agreement.md','Поставка через 99 суток.\n')
 const p=store(),a=p.add('Поставка',{kind:'folder',root:left}),b=p.add('Другой проект',{kind:'folder',root:right})
 const goal='Сравни сроки поставки 8 и 12 и подготовь письмо в виде таблицы'
 const ctx=await p.search(a.id,goal,false,signal())
 expect(ctx.excerpts.map(e=>e.locator.path).sort()).toEqual(['agreement.md','spec.txt'])
 const different=await p.search(b.id,'Поставка',false,signal())
 expect(different.excerpts[0].text).toContain('99')
 expect(JSON.stringify(ctx)).not.toContain('99 суток')
 const requests:Record<string,any>[]=[]
 const server=createServer(async(req,res)=>{
  res.setHeader('content-type','application/json')
  if(req.url==='/v1/models'&&req.method==='GET'){res.end(JSON.stringify({data:[{id:'qwen-local'}]}));return}
  if(req.url!=='/v1/chat/completions'||req.method!=='POST'){res.writeHead(404).end();return}
  let body='';for await(const chunk of req)body+=chunk
  const payload=JSON.parse(JSON.parse(body).messages[1].content);requests.push(payload)
  const refs=payload.fragments.map((f:{id:string})=>f.id)
  res.end(JSON.stringify({model:'qwen-local',choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify({
   state:'DONE',answer:'Уточните действующий срок.\n\n| Источник | Срок |\n|---|---|\n| Договор | 8 |\n| Спецификация | 12 |',
   claims:[{kind:'DIRECT',statement:'В документах 8 и 12 суток.',assumptions:'',refs}],review:[]})}}]}))
 })
 try{
 await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
 const port=(server.address() as {port:number}).port
 const make=()=>localJobs(()=>({root:p.folder(a.id),key:a.id,profile:'fixture',settings:{baseUrl:'http://127.0.0.1:'+port+'/v1',model:'qwen-local',apiKey:''},
  writeAllowed:()=>p.exists(a.id),verify:(c,s)=>p.validate(a.id,c,s)}),async()=>true,()=>{})
 const ctl=make()
 const d=ctl.create({goal,mode:'single'},false,ctx)
 if(!('runId' in d))throw Error('Draft not created')
 const id=String(d.runId)
 expect(requests).toHaveLength(0)
 expect(ctl.start(id,String(d.revision))).toMatchObject({status:'STARTED'})
 await vi.waitFor(()=>expect(ctl.view(id,true)).toMatchObject({status:'DONE',running:false}))
 expect(make().view(id,true)).toMatchObject({
  answer:'Прямое сведение: В документах 8 и 12 суток.',deliverable:expect.stringContaining('| Спецификация | 12 |'),
  requests:1,referenceCoverage:{linked:1,required:1},semanticVerification:'NOT_INDEPENDENTLY_VERIFIED'})
 expect(ctl.view(id)).toEqual({status:'NOT_FOUND'})
 expect(requests).toHaveLength(1)
 expect(requests[0].fragments).toEqual(expect.arrayContaining([expect.objectContaining({locator:expect.objectContaining({path:'agreement.md',start:1,end:3,section:'Срок'}),id:expect.stringMatching(/^s_/),text:expect.stringContaining('8 суток')})]))
 put(left,'agreement.md','# Срок\nПоставка через 15 суток.\n')
 await expect(p.validate(a.id,ctx)).rejects.toThrow('SOURCE_CHANGED')
 const changed=await p.search(a.id,'Поставка 15',false,signal())
 expect(changed.revision).not.toBe(ctx.revision)
 expect(changed.excerpts.find(e=>e.locator.path==='agreement.md')?.text).toContain('15')
 expect(changed.excerpts.some(e=>e.text.includes('8 суток'))).toBe(false)
 }finally{server.closeAllConnections();server.close()}
},15000)
it('notes are scoped, editable and revocable after restart; traversal and symlinks are denied; no match is explicit',async()=>{
 put(left,'same.md','Перечень слева')
 put(right,'same.md','Изолированный маркер справа')
 try{fs.symlinkSync(right,path.join(left,'link'),'junction')}catch{ /* Windows runner may restrict symlink creation */ }
 const p=store(),a=p.add('A',{kind:'folder',root:left}),b=p.add('B',{kind:'folder',root:right})
 const n=p.note(a.id,undefined,'ручная заметка')
 p.note(a.id,n.notes[0].id,'исправленная заметка')
 const reopened=store()
 expect((await reopened.search(a.id,'Перечень',true,signal())).notes).toEqual(['исправленная заметка'])
 expect((await reopened.search(a.id,'Перечень',false,signal())).notes).toEqual([])
 expect((await reopened.search(b.id,'справа',true,signal())).notes).toEqual([])
 const noMatch=await reopened.search(a.id,'Изолированный',true,signal())
 expect(noMatch.retrieval?.mode).toBe('ALL_READABLE')
 expect(noMatch.excerpts.map(e=>e.text)).toEqual(['Перечень слева'])
 if(fs.existsSync(path.join(left,'link')))expect(noMatch.warnings).toContain('link: LINK_SKIPPED')
 await expect(reopened.validate(a.id,{...noMatch,excerpts:[{text:'spoof',locator:{kind:'lines',path:'../right/same.md',revision:'x',start:1}}]})).rejects.toThrow('SOURCE_DENIED')
 p.note(a.id,n.notes[0].id,null)
 expect(store().info(store().get(a.id)).notes).toEqual([])
 const folder=p.folder(a.id)
 p.revoke(a.id)
 expect(fs.existsSync(folder)).toBe(false)
 await expect(reopened.search(a.id,'Перечень',false,signal())).rejects.toThrow('PROJECT_DENIED')
 expect(fs.readFileSync(path.join(left,'same.md'),'utf8')).toBe('Перечень слева')
 expect(reopened.list().map(x=>x.id)).toEqual([b.id])
})
it('text PDF, DOCX, XLSX and code preserve page, paragraph, sheet/cell, and line provenance',async()=>{
 put(left,'source.pdf',pdfBody());put(left,'build.ts','export const FlowFixture=44;\n')
 const x=new ExcelJS.Workbook();x.addWorksheet('Измерения').getCell('B3').value='Flow 44';await x.xlsx.writeFile(path.join(left,'data.xlsx'))
 const doc=new JSZip()
 doc.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
 doc.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
 doc.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Flow DOCX 44</w:t></w:r></w:p></w:body></w:document>')
 fs.writeFileSync(path.join(left,'memo.docx'),await doc.generateAsync({type:'nodebuffer'}))
 put(left,'broken.pdf','not a PDF')
 const p=store(),a=p.add('Форматы',{kind:'folder',root:left})
 const ctx=await p.search(a.id,'Flow 44',false,signal())
 expect(ctx.excerpts.map(e=>e.locator)).toEqual(expect.arrayContaining([
  expect.objectContaining({path:'source.pdf',kind:'page',start:1}),
  expect.objectContaining({path:'memo.docx',kind:'paragraphs',start:1}),
  expect.objectContaining({path:'data.xlsx',kind:'cells',sheet:'Измерения',cell:'B3',start:3}),
  expect.objectContaining({path:'build.ts',kind:'lines',start:1})
 ]))
 expect(ctx.warnings).toContain('broken.pdf: UNREADABLE_OR_UNSUPPORTED')
},30000)
it('two approved GitHub repos, pinned tree/blob reads only, cached blobs, changed SHA and revoked grant',async()=>{
 const versions:Record<string,number>={alpha:1,beta:7}
 const paths:string[]=[],blobReads:string[]=[]
 const blob=(data:string)=>createHash('sha1').update('blob '+Buffer.byteLength(data)+'\0').update(data).digest('hex')
 const fetcher:typeof fetch=vi.fn(async(url,init)=>{
  const u=new URL(String(url));paths.push(u.pathname)
  expect(u.origin).toBe('https://api.github.com')
  expect(init?.method).toBe('GET');expect(init?.redirect).toBe('error')
  const parts=u.pathname.split('/'),repo=parts[3],number=versions[repo],sha=String(number).repeat(40),tree=(repo==='alpha'?'d':'f').repeat(40)
  const body='Flow '+number, b=blob(body)
  if(parts[4]==='commits')return Response.json({sha,commit:{tree:{sha:tree}}})
  if(parts[5]==='trees')return Response.json({sha:tree,tree:[{type:'blob',path:'same.md',mode:'100644',sha:b,size:Buffer.byteLength(body)}]})
  if(parts[5]==='blobs'){blobReads.push(repo);expect(parts[6]).toBe(b);return Response.json({sha:b,encoding:'base64',content:Buffer.from(body).toString('base64')})}
  throw Error('Unexpected request')
 })
 const p=projectStore(root,()=>'fixture-token',fetcher),a=p.add('Alpha',{kind:'github',repo:'owner/alpha',branch:'main'}),b=p.add('Beta',{kind:'github',repo:'owner/beta',branch:'main'})
 const first=await p.search(a.id,'Flow',false,signal())
 expect(first.excerpts[0].locator.url).toBe('https://github.com/owner/alpha/blob/'+'1'.repeat(40)+'/same.md#L1')
 expect((await p.search(b.id,'Flow',false,signal())).excerpts[0].text).toBe('Flow 7')
 await p.search(a.id,'Flow',false,signal());expect(blobReads).toEqual(['alpha','beta'])
 versions.alpha=2
 await expect(p.validate(a.id,first,undefined,true)).rejects.toThrow('SOURCE_CHANGED')
 expect((await p.search(a.id,'Flow',false,signal())).excerpts[0].text).toBe('Flow 2')
 p.revoke(a.id);const count=paths.length
 await expect(p.search(a.id,'Flow',false,signal())).rejects.toThrow('PROJECT_DENIED')
 expect(paths).toHaveLength(count)
})

it('combines only two explicitly selected projects without leaking their memories; revocation cascades',async()=>{
 put(left,'same.md','Flow Alpha')
 put(right,'same.md','Flow Beta')
 const p=store(),a=p.add('A',{kind:'folder',root:left}),b=p.add('B',{kind:'folder',root:right})
 p.note(a.id,undefined,'private Alpha memory')
 const c=p.add('A+B',{kind:'combined',ids:[a.id,b.id]})
 const r=await p.search(c.id,'Flow',true,signal())
 expect(r.notes).toEqual([])
 expect(r.excerpts.map(e=>[e.text,e.locator.sourceProject])).toEqual([['Flow Alpha',a.id],['Flow Beta',b.id]])
 await p.validate(c.id,r)
 p.revoke(b.id)
 expect(p.exists(c.id)).toBe(false)
 await expect(p.validate(c.id,r)).rejects.toThrow('PROJECT_DENIED')
 expect(p.exists(a.id)).toBe(true)
})

it('source change after search blocks execution before any model request; no-answer draft stays blocked',async()=>{
 put(left,'source.md','Flow original')
 const p=store(),a=p.add('Проверка',{kind:'folder',root:left})
 const ctx=await p.search(a.id,'Flow',false,signal())
 const ask=vi.fn(async()=>{throw Error('must not dispatch')})
 const t=localJobs(()=>({root:p.folder(a.id),key:a.id,profile:'fixture',settings:{baseUrl:'http://127.0.0.1:1234/v1',model:'fixture',apiKey:''},verify:(ctx,s)=>p.validate(a.id,ctx,s)}),
  async()=>true,()=>{},ask)
 const empty=await p.search(p.add('Empty',{kind:'folder',root:right}).id,'Unrelated',false,signal())
 const missing=t.create({goal:'Unrelated',mode:'single'},false,empty)
 expect(missing).toMatchObject({status:'NEEDS_SOURCE',reason:'PROJECT_EMPTY_INDEX',requests:0,canStart:false})
 const d=t.create({goal:'Flow',mode:'single'},false,ctx)
 if(!('runId' in d))throw Error('Missing draft')
 put(left,'source.md','Flow replaced')
 t.start(d.runId,d.revision)
 await vi.waitFor(()=>expect(t.view(d.runId,true)).toMatchObject({status:'FAILED',reason:'SOURCE_CHANGED',running:false,requests:0}))
 expect(ask).not.toHaveBeenCalled()
})

it('file grant never indexes a sibling or reopens the selected file on unchanged validation',async()=>{
 put(left,'chosen.md','Flow 10 permitted')
 put(left,'sibling.md','Flow 900 private')
 const p=store(),a=p.add('Selected file',{kind:'file',root:left,name:'chosen.md'})
 const ctx=await p.search(a.id,'Flow',false,signal())
 expect(ctx.excerpts.map(e=>e.locator.path)).toEqual(['chosen.md'])
 expect(JSON.stringify(ctx)).not.toContain('900 private')
 const open=vi.spyOn(fs,'openSync')
 try{await p.validate(a.id,ctx);expect(open.mock.calls.map(args=>args[0])).not.toContain(path.join(left,'chosen.md'))}
 finally{open.mockRestore()}
 const denied={...ctx,excerpts:[{...ctx.excerpts[0],locator:{...ctx.excerpts[0].locator,path:'sibling.md'}}]}
 await expect(p.validate(a.id,denied)).rejects.toThrow('SOURCE_DENIED')
 put(left,'chosen.md','Flow 11 updated')
 await expect(p.validate(a.id,ctx)).rejects.toThrow('SOURCE_CHANGED')
})

it('the prior Windows ZIP corpus survives an exact Russian question, follow-up, and irrelevant question without lexical cues',async()=>{
 for(const [name,text] of Object.entries(exhibitA))put(left,name,text)
 for(const [name,text] of Object.entries(exhibitB))put(right,name,text)
 const p=store(),a=p.add('Actual ZIP A',{kind:'folder',root:left}),b=p.add('Actual ZIP B',{kind:'folder',root:right})
 for(const q of [naturalQuestion,followupQuestion,unrelatedQuestion]){
  const ctx=await p.search(a.id,q,false,signal())
  expect(ctx.retrieval).toMatchObject({mode:'ALL_READABLE',available:2,readFailures:0})
  expect(Object.fromEntries(ctx.excerpts.map(e=>[e.locator.path,e.text]))).toEqual(exhibitA)
  expect(ctx.excerpts.reduce((n,e)=>n+excerptCost(e),0)).toBeLessThanOrEqual(EXCERPT_BUDGET)
  expect(ctx.excerpts.some(e=>e.text.includes('17:00'))).toBe(false)
 }
 expect(Object.fromEntries((await p.search(b.id,naturalQuestion,false,signal())).excerpts.map(e=>[e.locator.path,e.text]))).toEqual(exhibitB)
 p.revoke(a.id)
 await expect(p.search(a.id,naturalQuestion,false,signal())).rejects.toThrow('PROJECT_DENIED')
})

it('large scoped corpus handles Russian inflection and latent co-occurrence, not a document-keyword shortcut',async()=>{
 for(const [name,text] of Object.entries(largeCorpus))put(left,name,text)
 put(right,'registry.txt','Манометр — калибровали на складе. Секретный срок: 99 лет.')
 const p=store(),a=p.add('Большой корпус',{kind:'folder',root:left})
 const ctx=await p.search(a.id,largeQuestion,false,signal())
 expect(ctx.retrieval).toMatchObject({mode:'RANKED',available:30,semanticHits:expect.any(Number)})
 expect(ctx.retrieval?.semanticHits).toBeGreaterThan(0)
 expect(ctx.excerpts.map(x=>x.locator.path)).toEqual(expect.arrayContaining(['procedure.txt','registry.txt']))
 expect(ctx.excerpts.some(x=>x.text.includes('18 месяцев'))).toBe(true)
 expect(ctx.excerpts.some(x=>x.text.includes('99 лет'))).toBe(false)
 expect(ctx.excerpts.reduce((n,e)=>n+excerptCost(e),0)).toBeLessThanOrEqual(EXCERPT_BUDGET)
 expect(ctx.excerpts.length).toBeLessThanOrEqual(8)
 const negative=await p.search(a.id,unrelatedQuestion,false,signal())
 expect(negative.retrieval).toMatchObject({mode:'NO_MATCH',readFailures:0,available:30})
 expect(negative.excerpts).toHaveLength(0)
})

it('distinguishes no readable indexed text from errors reading selected material',async()=>{
 put(right,'corrupt.docx','not an archive')
 const p=store(),empty=p.add('Пустой',{kind:'folder',root:left}),error=p.add('Нечитаемый',{kind:'folder',root:right})
 const a=await p.search(empty.id,'Что в документации?',false,signal()),b=await p.search(error.id,'Что в документации?',false,signal())
 expect(a.retrieval).toEqual({mode:'EMPTY_INDEX',available:0,readFailures:0})
 expect(b.retrieval).toEqual({mode:'READ_ERRORS',available:0,readFailures:1})
 expect(b.warnings).toContain('corrupt.docx: UNREADABLE_OR_UNSUPPORTED')
})
