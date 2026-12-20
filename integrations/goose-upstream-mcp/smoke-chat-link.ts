import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {ElicitRequestSchema} from '@modelcontextprotocol/sdk/types.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import {chatMcp} from './chat-stdio'

async function main(){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dch-chat-link-')))
 const repo='Dach1980/ai-research-dch-school',file='lessons/a-11-1-2-les-a-0189.html'
 const link='https://github.com/'+repo+'/blob/main/'+file
 const api='https://api.github.com/repos/'+repo
 const rev='a'.repeat(40),tree='b'.repeat(40)
 const original=Buffer.from('<!doctype html><html><body><main><section id="method"><p>Исходный абзац с описанием метода.</p></section></main></body></html>')
 const blob=createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex')
 const reqs:string[]=[],posts:string[]=[]
 let branch='',working='',pr=false,privateStand=false,readSecret='',fields:Record<string,string>={}
 const written='c'.repeat(40), auth='fixture-write-only',readAuth='synthetic-fixture-read-only'

 const fetcher:typeof fetch=async(u,init)=>{
  const url=String(u)
  assert.equal(init?.redirect,'error')
  const authorization=new Headers(init?.headers).get('authorization')
  if(privateStand&&(url===api||url.startsWith(api+'/'))){
   assert.equal(init?.method,'GET')
   if(authorization!=='Bearer '+readAuth)return new Response('{}',{status:authorization?401:404})
   if(url===api)return Response.json({full_name:repo,private:true,visibility:'private'})
   if(url===api+'/commits/main')return Response.json({sha:rev,commit:{tree:{sha:tree}}})
   if(url===api+'/git/trees/'+tree+'?recursive=1')return Response.json({sha:tree,truncated:false,tree:[{type:'blob',mode:'100644',size:original.length,path:file,sha:blob}]})
   if(url===api+'/git/blobs/'+blob)return Response.json({sha:blob,encoding:'base64',content:original.toString('base64')})
   throw Error('Unexpected private request')
  }
  if(authorization){
   assert.equal(authorization,'Bearer '+auth)
   const method=init?.method
   const body=init?.body?JSON.parse(String(init.body)):undefined
   const missing=()=>new Response('{}',{status:404})
   if(method==='POST')posts.push(url)
   if(url===api&&method==='GET')return Response.json({full_name:repo,visibility:'public'})
   if(url===api+'/git/ref/heads/main'&&method==='GET')return Response.json({object:{sha:rev}})
   if(url.startsWith(api+'/git/ref/heads/dch/lesson-')&&method==='GET')return branch&&url.endsWith('/'+branch)?Response.json({object:{sha:working}}):missing()
   if(url===api+'/git/refs'&&method==='POST'){
    assert.match(body.ref,/^refs\/heads\/dch\/lesson-[a-f0-9]{24}$/)
    assert.equal(body.sha,rev);branch=body.ref.slice(11);working=rev;return Response.json({ref:body.ref},{status:201})
   }
   if(url==='https://api.github.com/graphql'&&method==='POST'){
    const x=body.variables.input
    assert.equal(x.branch.repositoryNameWithOwner,repo);assert.equal(x.branch.branchName,branch);assert.equal(x.expectedHeadOid,rev)
    fields=Object.fromEntries(x.fileChanges.additions.map((a:{path:string;contents:string})=>[a.path,a.contents]))
    working=written;return Response.json({data:{createCommitOnBranch:{commit:{oid:written}}}})
   }
   if(url.startsWith(api+'/contents/')&&method==='GET'){
    const name=decodeURIComponent(url.slice((api+'/contents/').length).split('?')[0])
    assert.ok(url.endsWith('?ref='+written));return fields[name]?Response.json({path:name,type:'file',encoding:'base64',content:fields[name]}):missing()
   }
   if(url===api+'/commits/'+written&&method==='GET')return Response.json({sha:written,parents:[{sha:rev}],files:Object.keys(fields).map(filename=>({filename,status:'added'}))})
   const record={draft:true,state:'open',number:43,head:{sha:written,ref:branch,repo:{full_name:repo}},base:{ref:'main',repo:{full_name:repo}}}
   if(url.startsWith(api+'/pulls?')&&method==='GET')return Response.json(pr?[record]:[])
   if(url===api+'/pulls'&&method==='POST'){
    assert.equal(body.base,'main');assert.equal(body.head,branch);assert.equal(body.draft,true);pr=true
    return Response.json(record,{status:201})
   }
   throw Error('Unexpected write/read in the test stand')
  }
  assert.equal(init?.method,'GET')
  assert.equal(authorization,null)
  reqs.push(url)
  if(url===api)return Response.json({full_name:repo,private:false,visibility:'public'})
  if(url===api+'/commits/main')return Response.json({sha:rev,commit:{tree:{sha:tree}}})
  if(url===api+'/git/trees/'+tree+'?recursive=1')return Response.json({sha:tree,truncated:false,tree:[{type:'blob',mode:'100644',size:original.length,path:file,sha:blob}]})
  if(url===api+'/git/blobs/'+blob)return Response.json({sha:blob,encoding:'base64',content:original.toString('base64')})
  throw Error('Request outside test stand')
 }
 const never=()=>{throw Error('Public repo attempted to read token')}
 let client:Client|undefined
 let allow=false,elicits=0,screen=''
 async function connect(write=false,native=true){
  const [it,st]=InMemoryTransport.createLinkedPair()
  const s=chatMcp(root,async d=>({width:720,height:268,svg:'<svg viewBox="0 0 720 268"><text>'+d.title+'</text></svg>'}),privateStand?()=>readSecret:never,fetcher,write?{credential:()=>auth}:undefined)
  await s.connect(st)
  client=new Client({name:'chat-link-fixture',version:'0.1'},write&&native?{capabilities:{elicitation:{form:{}}}}:{})
  const consentClient=client as unknown as {setRequestHandler:(schema:unknown,callback:
   (req:{params:{message:string}})=>Promise<{action:'accept'|'decline',content?:{confirm:boolean}}>)=>void}
  if(write&&native)consentClient.setRequestHandler(ElicitRequestSchema,async({params})=>{
   elicits++;screen=params.message
   return allow?{action:'accept',content:{confirm:true}}:{action:'decline'}
  })
  await client.connect(it)
 }
 async function call(tool:string,args:Record<string,unknown>={}){
  const res=await client!.callTool({name:tool,arguments:args});return JSON.parse((res.content as {text:string}[])[0].text)
 }
 try{
  await connect();assert.equal((await call('read_lesson')).code,'OPEN_GITHUB_LESSON_FIRST')
  assert.equal((await call('open_github_lesson',{url:'https://github.com/example/wrong/blob/main/'+file})).published,false)
  assert.equal(reqs.length,0)
  const opened=await call('open_github_lesson',{url:link});assert.equal(opened.status,'SOURCE_PINNED',JSON.stringify(opened));assert.equal(opened.scope.revision,rev)
  const r=await call('read_lesson');assert.equal(r.scope.path,file)
  const diagram={section:'method',title:'Процедура',alt:'Два шага',caption:'Порядок',nodes:[{title:'Шаг 1',detail:'Проверить ввод'},{title:'Шаг 2',detail:'Проверить вывод'}]}
  const draft=await call('create_lesson_draft',{base:'source',diagram,edits:[{section:'method',operation:'append',anchor:'Исходный абзац с описанием метода.',prose:['Пример: сравните два варианта.','Вопрос: что было изменено? Ответ: один параметр.']}]})
  assert.equal(draft.status,'LOCAL_DRAFT',JSON.stringify(draft))
  await client!.close();await connect();
  const old=await call('lesson_draft_status');assert.equal(old.draft,draft.draft);assert.equal(old.preview.canPublish,false)
  const next=await call('refine_lesson_diagram',{base:old.draft,diagram:{...diagram,title:'Уточнённый порядок'}})
  assert.equal(next.status,'LOCAL_DRAFT',JSON.stringify(next));assert.equal(next.textSha256,old.textSha256);assert.notEqual(next.svgSha256,old.svgSha256)
  assert.equal(reqs.length,4);assert.equal(next.published,false);
  await client!.close();await connect(true,false)
  const params=(p:{approvalDigest:string})=>({draft:next.draft,approvalDigest:p.approvalDigest})
  let preview=await call('preview_github_draft',{draft:next.draft})
  assert.equal((await call('request_github_draft',params(preview))).code,'NATIVE_CONSENT_UNAVAILABLE')
  assert.equal(posts.length,0)
  await client!.close();await connect(true,true)
  preview=await call('preview_github_draft',{draft:next.draft})
  assert.equal((await call('request_github_draft',{...params(preview),approvalDigest:'1'.repeat(64)})).code,'PREVIEW_EXPIRED_OR_CHANGED')
  assert.equal(elicits,0)
  assert.equal((await call('request_github_draft',params(preview))).code,'PUBLICATION_NOT_APPROVED')
  assert.equal(posts.length,0);assert.equal(elicits,1)
  assert.equal((await call('request_github_draft',params(preview))).code,'PREVIEW_EXPIRED_OR_CHANGED')
  allow=true
  await call('preview_github_draft',{draft:next.draft})
  const committed=await call('request_github_draft',params(preview))
  assert.equal(committed.status,'GITHUB_DRAFT_PR',JSON.stringify(committed));assert.equal(committed.sha,written)
  assert.equal(posts.length,3);assert.equal(pr,true);assert.equal(elicits,2)
  assert.ok(screen.includes(preview.approvalDigest)&&screen.includes(preview.targetBranch))
  for(const row of preview.files){
   assert.ok(screen.includes(row.path)&&screen.includes(row.sha256))
   assert.equal(createHash('sha256').update(Buffer.from(fields[row.path],'base64')).digest('hex'),row.sha256)
  }
  console.log('DCH_PUBLICATION_FIXTURE_PASS no_native_consent=0_post declined=0_post replay=0_post approved_fixture=3_post exact_bytes_and_draft_readback=pass')
  await client!.close();privateStand=true;await connect()
  const absent=await call('open_github_lesson',{url:link})
  assert.equal(absent.code,'GITHUB_CREDENTIAL_REQUIRED')
  readSecret='wrong-fixture-key'
  const denied=await call('open_github_lesson',{url:link})
  assert.equal(denied.code,'GITHUB_CREDENTIAL_REJECTED')
  assert.ok(!JSON.stringify(denied).includes(readSecret))
  readSecret=readAuth
  const authorized=await call('open_github_lesson',{url:link})
  assert.equal(authorized.visibility,'private');assert.equal(authorized.scope.revision,rev)
  assert.ok(!JSON.stringify(authorized).includes(readAuth))
  readSecret=''
  const revoked=await call('open_github_lesson',{url:link})
  assert.equal(revoked.code,'GITHUB_CREDENTIAL_REQUIRED')
  assert.equal(posts.length,3)
  console.log('DCH_CHAT_PRIVATE_FIXTURE_PASS unauthenticated=404 wrong_key=401 authorized_pinned=1 credential_never_in_chat=1')
  console.log('DCH_CHAT_LINK_PASS input_url_only=1 github_get=4 snapshot_sha=1 restored=1 text_unchanged=1 svg_changed=1 live_github_writes=0')
 }finally{await client?.close();fs.rmSync(root,{recursive:true,force:true})}
}
void main().catch(e=>{console.error(e);process.exitCode=1})
