import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import {projectMcp} from './project-mcp'

const repo='example/fixture-private',rev='a'.repeat(40),tree='b'.repeat(40),file='sources/README.md'
const body=Buffer.from('PRIVATE_READ_FIXTURE_ONLY\n','utf8')
const blob=createHash('sha1').update('blob '+body.length+'\0').update(body).digest('hex')
const fake='fixture_token_NOT_A_SECRET_01'
const base='https://api.github.com/repos/'+repo
async function probe(root:string,kind:'public-github'|'private-github',scenario:'missing'|'denied'|'ok'){
 let requests=0,secretReads=0
 const fetcher:typeof fetch=async(input,init)=>{
  requests++
  assert.equal(init?.method,'GET');assert.equal(init?.redirect,'error')
  const headers=new Headers(init?.headers)
  assert.equal(headers.get('Authorization'),kind==='private-github'?'Bearer '+fake:null)
  const url=new URL(String(input))
  assert.equal(url.origin,'https://api.github.com')
  assert.ok(url.href.startsWith(base))
  const endpoint=url.href.slice(base.length)
  if(scenario==='denied')return new Response('{}',{status:403})
  if(endpoint==='')return Response.json({full_name:repo,private:kind==='private-github'})
  if(endpoint==='/commits/'+rev)return Response.json({sha:rev,commit:{tree:{sha:tree}}})
  if(endpoint==='/git/trees/'+tree+'?recursive=1')return Response.json({sha:tree,truncated:false,tree:[{path:file,sha:blob,size:body.length,mode:'100644',type:'blob'}]})
  if(endpoint==='/git/blobs/'+blob)return Response.json({sha:blob,encoding:'base64',content:body.toString('base64')})
  throw Error('UNEXPECTED_ENDPOINT')
 }
 const s=projectMcp({id:'fixture',root,title:'Synthetic',build:{sha:'c'.repeat(40),version:'fixture'},sources:[{
  kind,id:'bounded',repository:repo,revision:rev,file,blob,
 }]},fetcher,()=>{secretReads++;return scenario==='missing'?'':fake})
 const [it,st]=InMemoryTransport.createLinkedPair()
 const cli=new Client({name:'dch-auth-fixture',version:'1'})
 await s.connect(st);await cli.connect(it)
 try{
  async function read(){const r=await cli.callTool({name:'read_project_source',arguments:{id:'bounded'}});const txt=(r.content as {text:string}[])[0].text;assert.ok(!txt.includes(fake));return JSON.parse(txt)}
  const r=await read()
  if(scenario==='missing'){assert.equal(r.code,'PROJECT_GITHUB_CREDENTIAL_REQUIRED');assert.equal(requests,0)}
  else if(scenario==='denied'){assert.equal(r.code,'PROJECT_GITHUB_HTTP_403');assert.equal(requests,1);assert.equal((await read()).code,'PROJECT_IDENTICAL_READ_STOPPED');assert.equal(requests,1)}
  else{assert.ok(r.fragments[0].text.includes('PRIVATE_READ_FIXTURE_ONLY'));assert.equal(r.fragments[0].locator.revision,rev);assert.equal(requests,4)}
  assert.equal(secretReads,kind==='private-github'?1:0)
 }finally{await cli.close()}
}
async function main(){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dch-auth-')))
 try{
  await probe(root,'private-github','missing')
  await probe(root,'private-github','denied')
  await probe(root,'private-github','ok')
  await probe(root,'public-github','ok')
  console.log('DCH_AUTH_FIXTURE_PASS private_authorized_get=4 missing_credential_get=0 denied_get=1 repeated_get=0 public_bearer=none redirects=blocked write=0')
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
void main().catch(e=>{console.error(e);process.exitCode=1})
