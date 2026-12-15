import {router} from './switch.mjs'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
async function smoke(){
const body=!process.env.VITEST&&process.argv[2]?readFileSync(process.argv[2]):Buffer.from('Пример🌍'.repeat(500))
const id=createHash('sha256').update(body).digest('hex')
const [a,b]=InMemoryTransport.createLinkedPair()
const s=router('test/example','main',async url=>{
 const path=url.split('/contents/')[1].split('?')[0]
 if(path==='docs/audit/reports')return Response.json([{name:'plan-'+id+'.md'},{name:'other.md'}])
 const bytes=path.includes('/reviews/')?Buffer.from('Ответ'):body
 return Response.json({path,type:'file',content:bytes.toString('base64'),encoding:'base64',size:bytes.length})
})
const c=new Client({name:'test',version:'1'})
await s.connect(b)
await c.connect(a)
const call=(args,name='dch_read')=>c.callTool({name,arguments:args})
const data=r=>JSON.parse(r.content[0].text)
assert.deepEqual(data(await call({},'dch_reports')).ids,[id])
let offset=0,result=''
do{
 const p=data(await call({id,kind:'report',offset}))
 result+=p.fragment
 offset=p.next
}while(offset!==null)
assert.equal(result,body.toString())
for(const kind of ['dot','chatgpt'])assert.equal(data(await call({id,kind})).fragment,'Ответ')
for(const bad of ['../foo','0'.repeat(64)])assert.ok((await call({id:bad,kind:'report'})).isError)
await c.close()
console.log('PASS',body.length)
}
if(process.env.VITEST){
 const {it}=await import('vitest')
 it('Switch 0.1 stdio contract',smoke)
}else await smoke()
