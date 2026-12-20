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
const fetcher:typeof fetch=async(input,opts)=>{
 const url=String(input),method=opts?.method??'GET'
 const record=path.join(root,'synthetic-github.log')
 if(method!=='GET'){appendFileSync(record,'WRITE_ATTEMPT\n');throw Error('This fixture has no live or synthetic write endpoint')}
 if(url===api){appendFileSync(record,'REPO_METADATA\n');return Response.json({full_name:repo,private:false,visibility:'public'})}
 if(url===api+'/commits/main'){appendFileSync(record,'REVISION_PIN\n');return Response.json({sha:rev,commit:{tree:{sha:tree}}})}
 if(url===api+'/git/trees/'+tree+'?recursive=1'){appendFileSync(record,'TREE_PIN\n');return Response.json({sha:tree,truncated:false,tree:[{type:'blob',mode:'100644',size:original.length,path:file,sha:blob}]})}
 if(url===api+'/git/blobs/'+blob){appendFileSync(record,'BLOB_FETCH\n');return Response.json({sha:blob,encoding:'base64',content:original.toString('base64')})}
 throw Error('Unexpected GitHub-stand request')
}
const server=chatMcp(root,async d=>({width:720,height:268,svg:'<svg viewBox="0 0 720 268"><text>'+d.title+'</text></svg>'}),()=>'',fetcher,{credential:()=>{throw Error('Fixture must refuse before requesting a credential')}})
void server.connect(new StdioServerTransport()).catch(()=>{console.error('DCH_CHAT_FIXTURE_INIT_FAILED');process.exitCode=1})
