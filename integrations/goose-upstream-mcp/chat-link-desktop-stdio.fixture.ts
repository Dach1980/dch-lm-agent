/** Disposable Windows CI bundle only; never installed in a delivery ZIP. */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {appendFileSync,readFileSync} from 'node:fs'
import path from 'node:path'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {chatMcp} from './chat-stdio'
const root=process.argv[2]
assert.equal(readFileSync(path.join(root,'ci-test-transport'),'utf8'),'synthetic only')
assert.equal(process.platform,'win32')
const repo='Dach1980/ai-research-dch-school',api='https://api.github.com/repos/'+repo
const file='lessons/a-11-1-2-les-a-0189.html',rev='a'.repeat(40),tree='b'.repeat(40)
const original=Buffer.from('<!doctype html><html><body><main><section id="method"><p>Исходный абзац с описанием метода.</p></section></main></body></html>')
const blob=createHash('sha1').update('blob '+original.length+'\0').update(original).digest('hex')
const written='c'.repeat(40),auth='disposable-fixture-write-only'
let branch='',working='',pr=false,fields:Record<string,string>={}
const get=()=>new Response('{}',{status:404})
const fetcher:typeof fetch=async(input,opts)=>{
 const url=String(input),method=opts?.method??'GET'
 const record=path.join(root,'synthetic-github.log')
 const token=new Headers(opts?.headers).get('authorization')
 if(token){
  assert.equal(token,'Bearer '+auth)
  const body=opts?.body?JSON.parse(String(opts.body)):undefined
  if(url===api&&method==='GET')return Response.json({full_name:repo,visibility:'public'})
  if(url===api+'/git/ref/heads/main'&&method==='GET')return Response.json({object:{sha:rev}})
  if(url.startsWith(api+'/git/ref/heads/dch/lesson-')&&method==='GET')return branch&&url.endsWith('/'+branch)?Response.json({object:{sha:working}}):get()
  if(url===api+'/git/refs'&&method==='POST'){
   assert.match(body.ref,/^refs\/heads\/dch\/lesson-[a-f0-9]{24}$/);assert.equal(body.sha,rev)
   branch=body.ref.slice(11);working=rev;appendFileSync(record,'FIXTURE_WRITE_BRANCH\n')
   return Response.json({ref:body.ref},{status:201})
  }
  if(url==='https://api.github.com/graphql'&&method==='POST'){
   const x=body.variables.input
   assert.equal(x.branch.repositoryNameWithOwner,repo);assert.equal(x.branch.branchName,branch);assert.equal(x.expectedHeadOid,rev)
   fields=Object.fromEntries(x.fileChanges.additions.map((a:{path:string;contents:string})=>[a.path,a.contents]))
   assert.equal(Object.keys(fields).length,3);assert.ok(Object.keys(fields).some(k=>k.startsWith('docs/audit/reports/')))
   working=written;appendFileSync(record,'FIXTURE_WRITE_COMMIT\n')
   return Response.json({data:{createCommitOnBranch:{commit:{oid:written}}}})
  }
  if(url.startsWith(api+'/contents/')&&method==='GET'){
   const name=decodeURIComponent(url.slice((api+'/contents/').length).split('?')[0])
   assert.ok(url.endsWith('?ref='+written))
   return fields[name]?Response.json({path:name,type:'file',encoding:'base64',content:fields[name]}):get()
  }
  if(url===api+'/commits/'+written&&method==='GET')return Response.json({sha:written,parents:[{sha:rev}],files:Object.keys(fields).map(filename=>({filename,status:'added'}))})
  const draft={draft:true,state:'open',number:43,head:{sha:written,ref:branch,repo:{full_name:repo}},base:{ref:'main',repo:{full_name:repo}}}
  if(url.startsWith(api+'/pulls?')&&method==='GET')return Response.json(pr?[draft]:[])
  if(url===api+'/pulls'&&method==='POST'){
   assert.equal(body.base,'main');assert.equal(body.head,branch);assert.equal(body.draft,true)
   pr=true;appendFileSync(record,'FIXTURE_WRITE_DRAFT_PR\n')
   return Response.json(draft,{status:201})
  }
  throw Error('Unexpected fixture write/read')
 }
 if(method!=='GET')throw Error('Unexpected unauthenticated method')
 if(url===api){appendFileSync(record,'REPO_METADATA\n');return Response.json({full_name:repo,private:false,visibility:'public'})}
 if(url===api+'/commits/main'){appendFileSync(record,'REVISION_PIN\n');return Response.json({sha:rev,commit:{tree:{sha:tree}}})}
 if(url===api+'/git/trees/'+tree+'?recursive=1'){appendFileSync(record,'TREE_PIN\n');return Response.json({sha:tree,truncated:false,tree:[{type:'blob',mode:'100644',size:original.length,path:file,sha:blob}]})}
 if(url===api+'/git/blobs/'+blob){appendFileSync(record,'BLOB_FETCH\n');return Response.json({sha:blob,encoding:'base64',content:original.toString('base64')})}
 throw Error('Unexpected GitHub-stand request')
}
const server=chatMcp(root,async d=>({width:720,height:268,svg:'<svg viewBox="0 0 720 268"><text>'+d.title+'</text></svg>'}),()=>'',fetcher,{credential:()=>auth})
void server.connect(new StdioServerTransport()).catch(()=>{console.error('DCH_CHAT_FIXTURE_INIT_FAILED');process.exitCode=1})
