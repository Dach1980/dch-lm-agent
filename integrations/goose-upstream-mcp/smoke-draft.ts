import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import {draftStore} from './draft-store'
import {lessonMcp} from './lesson-mcp'

async function main(){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dch-upstream-smoke-')))
 const original='<!doctype html><html><body><main><section id="method"><p>Исходный абзац с описанием метода.</p></section><section id="related"><p>Эту секцию не изменяем.</p></section></main></body></html>'
 const scope={repo:'example/synthetic',path:'lessons/synthetic.html',revision:'a'.repeat(40),sourceSha:createHash('sha256').update(original).digest('hex')}
 let renders=0,fail=false
 const render=async(d:{title:string})=>{
  ++renders
  if(fail)throw Error('fixture renderer error')
  return {svg:'<svg xmlns="http://www.w3.org/2000/svg"><title>'+d.title+'</title></svg>',width:720,height:268}
 }
 const diagram={section:'method',title:'Исходная схема',alt:'Два этапа',caption:'Два этапа',nodes:[{title:'Этап 1',detail:'Одно условие'},{title:'Этап 2',detail:'Проверка'}]}
 const inputs={base:'source',edits:[{section:'method',operation:'append',anchor:'Исходный абзац с описанием метода.',prose:['Пример: сравните два похожих решения.','Вопрос: что изменилось? Ответ: исходное условие.']}],diagram}
 let store=draftStore(root,scope,original,render)
 let server=lessonMcp(store)
 let active:Client|undefined
 async function connect(){
  const [c,s]=InMemoryTransport.createLinkedPair()
  await server.connect(s)
  active=new Client({name:'dch-test',version:'1'})
  await active.connect(c)
  return active
 }
 let client=await connect()
 async function call(name:string,args:Record<string,unknown>={}){
  const r=await client.callTool({name,arguments:args})
  const c=(r.content as {text:string}[])[0]
  return JSON.parse(c.text)
 }
 try{
  assert.deepEqual((await client.listTools()).tools.map(t=>t.name),['read_lesson','create_lesson_draft','refine_lesson_diagram','lesson_draft_status'])
  assert.equal((await call('read_lesson')).scope.path,scope.path)
  fail=true
  assert.equal((await call('create_lesson_draft',inputs)).status,'DRAFT_REJECTED')
  assert.equal((await call('create_lesson_draft',inputs)).status,'STOP_IDENTICAL_ERROR')
  assert.equal(renders,1)
  assert.equal((await call('lesson_draft_status')).status,'NO_DRAFT')
  fail=false
  const created=await call('create_lesson_draft',{...inputs,diagram:{...diagram,title:'Схема по исправленному запросу'}})
  assert.equal(created.sequence,1);assert.match(created.diff,/Пример: сравните/);assert.match(created.diff,/<figure/)
  assert.equal((await call('create_lesson_draft',{...inputs,diagram:{...diagram,title:'Схема по исправленному запросу'}})).reused,true)
  assert.equal(renders,2)
  await active!.close();await server.close()
  store=draftStore(root,scope,original,render);server=lessonMcp(store);client=await connect()
  const restored=await call('lesson_draft_status');assert.equal(restored.draft,created.draft)
  const refined=await call('refine_lesson_diagram',{base:created.draft,diagram:{...diagram,title:'Уточнённая схема'}})
  assert.equal(refined.sequence,2);assert.equal(refined.textSha256,created.textSha256)
  assert.notEqual(refined.svgSha256,created.svgSha256)
  assert.equal((refined.diff.match(/<figure/g)||[]).length,1)
  assert.equal((await call('refine_lesson_diagram',{base:created.draft,diagram:{...diagram,title:'Устаревшая правка'}})).code,'DRAFT_CONFLICT_READ_STATUS')
  const a={kind:'refine_diagram',base:refined.draft,diagram:{...diagram,title:'Параллельная A'}}
  const b={...a,diagram:{...diagram,title:'Параллельная B'}}
  const competing=await Promise.allSettled([store.apply(a),store.apply(b)])
  assert.equal(competing.filter(v=>v.status==='fulfilled').length,1)
  const last=await call('lesson_draft_status');assert.equal(last.sequence,3);assert.equal(last.textSha256,created.textSha256);assert.equal(last.published,false)
  assert.throws(()=>draftStore(root,{...scope,sourceSha:'b'.repeat(64)},original,render),/SOURCE_SHA_MISMATCH/)
  const untouched=draftStore(root,{...scope,revision:'c'.repeat(40)},original,render);assert.equal(untouched.status().status,'NO_DRAFT')
  console.log('DCH_UPSTREAM_DRAFT_STORE_PASS atomic=1 restart=1 diff=1 input_hash=1 isolated_revision=1 no_publish=1 duplicate=1 rejected_repeat=1 conflict=1 text_preserved=1 mcp_sdk=1 fixture_svg=1')
 }finally{await active?.close();await server.close();fs.rmSync(root,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1})
