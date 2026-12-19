import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

async function main(){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dch-stdio-smoke-')))
 const fixture='<!doctype html><html><body><main><section id="method"><p>Исходный абзац с описанием метода.</p></section></main></body></html>'
 const exact=process.argv[3]?path.resolve(process.argv[3]):null
 const original=exact?fs.readFileSync(exact,'utf8'):fixture
 const source=path.join(root,'input.html');fs.writeFileSync(source,original)
 const sourceSha=createHash('sha256').update(original).digest('hex')
 if(exact)assert.equal(sourceSha,'28fa14d27b010c9f65b9e52d196c3ff86018a0f06f6ee363bb30650561a3d7e4')
 const scope={repo:exact?'Dach1980/ai-research-dch-school':'example/synthetic',path:exact?'lessons/a-11-1-2-les-a-0189.html':'lessons/synthetic.html',revision:exact?'55bd95d804563972b1740604bb65fc6ae238a6df':'a'.repeat(40),sourceSha}
 const config=path.join(root,'settings.json');fs.writeFileSync(config,JSON.stringify({source,scope,draftRoot:root,
  renderer:path.resolve(process.argv[2]),browserExecutable:process.env.DCH_TEST_CHROMIUM}))
 const diagram={section:'method',title:'Два шага',alt:'Два этапа',caption:'Пример схемы',nodes:[{title:'Этап 1',detail:'Найти условие'},{title:'Этап 2',detail:'Проверить пример'}]}
 const edits=[{section:'method',operation:'append',anchor:'Исходный абзац с описанием метода.',prose:['Пример: сравните два похожих решения.','Вопрос: что изменилось? Ответ: исходное условие.']}]
 let client:Client|undefined
 async function connect(){
  const bundle=process.env.DCH_STOCK_TEST_BUNDLE
  const t=new StdioClientTransport({command:process.env.DCH_STOCK_NODE??process.execPath,
   args:bundle?[path.resolve(bundle),config]:['--import','tsx',fileURLToPath(new URL('./stdio.ts',import.meta.url)),config],stderr:'pipe'})
  t.stderr?.on('data',(b:Buffer)=>{
   for(const line of b.toString().split(/\r?\n/)){
    const marker=line.match(/"code":"([A-Z_]+)"|DCH_DRAFT_TMP_CLEANUP_FAILED/)
    if(marker)console.error('DCH_STDIO_PHASE '+(marker[1]??marker[0]))
   }
  })
  client=new Client({name:'dch-real-stdio-test',version:'1'})
  await client.connect(t)
 }
 async function call(name:string,args:Record<string,unknown>={}){
  const r=await client!.callTool({name,arguments:args})
  const c=(r.content as {text:string}[])[0]
  return JSON.parse(c.text)
 }
 try{
  await connect()
  assert.equal((await client!.listTools()).tools.length,4)
  const read=await call('read_lesson')
  const editable=read.paragraphs.find((p:{anchors:string[]})=>p.anchors.some(a=>a.length>=8))
  assert.ok(editable)
  if(!exact)assert.equal(editable.section,'method')
  diagram.section=editable.section;edits[0].section=editable.section;edits[0].anchor=editable.anchors.find((a:string)=>a.length>=8)
  if(exact)edits[0].prose=['Пример: фильтр отмечает письма как спам, когда в них есть призыв срочно перевести деньги и неизвестный адрес отправителя. Проверьте, сохранится ли метка при изменении темы письма.','Вопрос: якорь объясняет прогноз для любого письма? Ответ: нет, только в проверенных вариациях при сохранении условий.']
  if(process.env.DCH_EXPECT_BROWSER_MISSING==='1'){
   const first=await call('create_lesson_draft',{base:'source',edits,diagram})
   assert.equal(first.code,'DRAFT_BROWSER_NOT_FOUND',JSON.stringify(first))
   assert.equal((await call('lesson_draft_status')).status,'NO_DRAFT')
   assert.equal((await call('create_lesson_draft',{base:'source',edits,diagram})).status,'STOP_IDENTICAL_ERROR')
   console.log('DCH_BROWSER_NOT_FOUND_NO_DRAFT_NO_RETRY_PASS');return
  }
  const first=await call('create_lesson_draft',{base:'source',edits,diagram})
  assert.equal(first.status,'LOCAL_DRAFT',JSON.stringify(first))
  await client!.close();await connect()
  const restored=await call('lesson_draft_status')
  assert.equal(restored.draft,first.draft)
  assert.equal(restored.preview.mode,'LOCAL_PREVIEW_ONLY')
  assert.equal(restored.preview.canPublish,false)
  assert.equal(restored.preview.sourceRevision,scope.revision)
  assert.deepEqual(restored.preview.files.map((f:{path:string})=>f.path),[scope.path,first.diagramAsset])
  assert.equal(restored.preview.files[1].sha256,first.svgSha256)
  assert.ok(restored.preview.files.every((f:{bytes:number;sha256:string})=>f.bytes>0&&/^[a-f0-9]{64}$/.test(f.sha256)))

  const second=await call('refine_lesson_diagram',{base:first.draft,diagram:{...diagram,title:'Уточнение'}})
  assert.equal(second.status,'LOCAL_DRAFT',JSON.stringify(second))
  assert.notEqual(first.svgSha256,second.svgSha256)
  assert.equal(first.textSha256,second.textSha256)
  assert.equal(first.published,false);assert.equal(second.published,false)
  assert.equal(fs.readFileSync(source,'utf8'),original)
  for(const prefix of [first,second]){
   assert.equal((prefix.diff.match(/<figure/g)||[]).length,1)
   assert.match(prefix.diff,exact?/фильтр отмечает письма как спам/:/Пример: сравните/)
  }
  console.log('DCH_REAL_STDIO_SCHOOL_RENDERER_PASS process_restart=1 original_unchanged=1 svg_changed=1 text_unchanged=1 combined_draft=1 published=0 source='+ (exact?'pinned_anchors':'synthetic'))
 }finally{await client?.close();fs.rmSync(root,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1})
