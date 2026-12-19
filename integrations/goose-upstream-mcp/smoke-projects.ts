import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
const deps=createRequire(new URL('./portable/package.json',import.meta.url))
const {Client}=deps('@modelcontextprotocol/sdk/client/index.js') as typeof import('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=deps('@modelcontextprotocol/sdk/client/stdio.js') as typeof import('@modelcontextprotocol/sdk/client/stdio.js')
const {InMemoryTransport}=deps('@modelcontextprotocol/sdk/inMemory.js') as typeof import('@modelcontextprotocol/sdk/inMemory.js')
const {Document,Packer,Paragraph}=deps('docx') as typeof import('docx')
const ExcelJS=deps('exceljs') as typeof import('exceljs')
const mammoth=deps('mammoth') as typeof import('mammoth')

const sha=(v:Buffer)=>createHash('sha256').update(v).digest('hex')
function fixturePdf(){
 const text='BT /F1 18 Tf 80 740 Td (DCH_SOURCE_PDF_417) Tj ET'
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(text)+' >>\nstream\n'+text+'\nendstream',
 ]
 let out='%PDF-1.4\n'
 const offsets=[0]
 for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}
 const xref=Buffer.byteLength(out)
 return Buffer.from(out+'xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+
  'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n','ascii')
}
async function main(){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dch-project-tools-')))
 const client=new Client({name:'dch-project-smoke',version:'1'})
 try{
  const book=new ExcelJS.Workbook();book.addWorksheet('Fixture').getCell('B3').value='DCH_SOURCE_XLSX_623'
  const samples=[
   {id:'pdf',file:'sample.pdf',want:'DCH_SOURCE_PDF_417',kind:'page',bytes:fixturePdf()},
   {id:'word',file:'sample.docx',want:'DCH_SOURCE_DOCX_519',kind:'paragraphs',bytes:await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('DCH_SOURCE_DOCX_519')]}]}))},
   {id:'excel',file:'sample.xlsx',want:'DCH_SOURCE_XLSX_623',kind:'cells',bytes:Buffer.from(await book.xlsx.writeBuffer())},
  ]
  const revision='4bc64afbc60cebc5cdd754a5054fad844d0b5fd8'
  const remote={kind:'public-github',repository:'Dach1980/bionic-personal-expert-ai',revision,file:'README.md',blob:'9eb58a19a98c7dc8c168cd4242f7faea4a4e679d',id:'bionic'}
  const local=samples.map(x=>{fs.writeFileSync(path.join(root,x.file),x.bytes);return {kind:'local',id:x.id,file:x.file,sha:sha(x.bytes)}})
  const testedRemote=process.env.DCH_BIONIC_LIVE==='1'
  const config={id:'fixture',title:'Проект стенда',root,sources:testedRemote?[...local,remote]:local,build:{sha:'a'.repeat(40),version:'test-only'}}
  const bundle=process.env.DCH_PROJECT_TEST_BUNDLE
  if(bundle){
   const p=path.join(root,'manifest.json');fs.writeFileSync(p,JSON.stringify(config))
   await client.connect(new StdioClientTransport({command:process.env.DCH_STOCK_NODE??process.execPath,args:[path.resolve(bundle),p],stderr:'pipe'}))
  }else{
   const [it,st]=InMemoryTransport.createLinkedPair()
   const {projectMcp}=await import('./project-mcp')
   await projectMcp(config).connect(st);await client.connect(it)
  }
  async function call(name:string,args:Record<string,unknown>={}){
   const v=await client.callTool({name,arguments:args})
   return JSON.parse((v.content as {text:string}[])[0].text)
  }
  assert.equal((await call('list_project_sources')).sources.length,testedRemote?4:3)
  assert.equal((await call('read_project_source',{id:'not-approved'})).code,'PROJECT_SOURCE_NOT_APPROVED')
  assert.equal((await call('export_project_report',{title:'Проверка',answer:'Нет источника',refs:['DCH-'+'b'.repeat(20)]})).code,'PROJECT_EVIDENCE_NOT_READ')
  const refs:string[]=[]
  for(const x of samples){
   const r=await call('read_project_source',{id:x.id})
   const f=r.fragments?.find((i:{text:string})=>i.text.includes(x.want))
   assert.ok(f,JSON.stringify(r))
   assert.equal(f.locator.kind,x.kind);refs.push(f.id)
  }
  if(testedRemote){
   const c=await call('read_project_source',{id:remote.id})
   assert.ok(c.fragments?.length,JSON.stringify(c))
   assert.ok(c.fragments.every((x:{locator:{url:string}})=>x.locator.url==='https://github.com/'+remote.repository+'/blob/'+revision+'/README.md'))
   refs.push(c.fragments[0].id)
  }
  const args={title:'Проверка проекта',answer:'### Проверенный отрывок\n\nТри локальных документа прочитаны. Это стенд.',refs}
  const one=await call('export_project_report',args)
  assert.equal(one.status,'LOCAL_REPORT',JSON.stringify(one))
  assert.equal(one.published,false);assert.deepEqual(await call('export_project_report',args),one)
  const md=fs.readFileSync(path.join(root,one.files[0].name))
  const word=fs.readFileSync(path.join(root,one.files[1].name))
  assert.equal(sha(md),one.files[0].sha256);assert.equal(sha(word),one.files[1].sha256)
  const wordText=await mammoth.extractRawText({buffer:word})
  assert.ok(wordText.value.includes('Три локальных документа прочитаны.'))
  for(const x of samples)assert.ok(md.toString('utf8').includes(x.want))
  fs.appendFileSync(path.join(root,one.files[0].name),'tampered fixture')
  assert.equal((await call('export_project_report',args)).code,'PROJECT_EXPORT_CONFLICT')
  console.log(JSON.stringify({status:'DCH_PROJECT_SMOKE_PASS',verifiedFormats:['PDF','DOCX','XLSX'],markdown:true,word:true,pinnedPublicBionic:testedRemote,actualStdio:!!bundle,writeNetwork:false,tamperBlocked:true,unknownSourceBlocked:true}))
 }finally{await client.close();fs.rmSync(root,{force:true,recursive:true})}
}
void main().catch(e=>{console.error(e);process.exitCode=1})
