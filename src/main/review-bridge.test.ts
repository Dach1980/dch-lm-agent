import {it,expect} from 'vitest'
import {reviewData,openReview} from './review-bridge'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
const job={path:'docs/tasks/family-tour-pro/FTP-003.md',state:{stage:'На приёмку',draft:'Завтрак включён',round:4,review:{verdict:'PASS',evidence:[{claimId:'D2',claim:'Питание',sourceId:'A1',quote:'завтрак включён в пакет',support:'supported'}]}}}
it('rejects ambiguous, missing and out-of-scope snapshots',()=>{
 for(const data of [[job,job],[],[{...job,archived:true}]])expect(()=>reviewData(JSON.stringify(data),'FTP-003')).toThrow()
 expect(()=>reviewData(null,'../x')).toThrow()
})
it('roundtrips through SDK without previous verdict, other jobs or support labels',async()=>{
 const events:string[]=[]
 const server=await openReview(reviewData(JSON.stringify([job,{path:'other',state:{draft:'PRIVATE'}}]),'FTP-003'),s=>events.push(s))
 const client=new Client({name:'check',version:'1'})
 try{
   expect((await fetch(new URL('/mcp',server.url))).status).toBe(403)
   expect((await fetch(server.url,{headers:{Origin:'https://example.org'}})).status).toBe(403)
   await client.connect(new StreamableHTTPClientTransport(new URL(server.url)))
   expect((await client.listTools()).tools).toHaveLength(3)
   const result=[]
   for(const name of ['dch_status','dch_draft','dch_evidence','dch_evidence']){
     const response=await client.callTool({name,arguments:result.length===3?{claimId:'D2'}:{}})
     expect(response.isError).toBeFalsy()
     result.push(response.content)
   }
   expect(JSON.stringify(result)).toContain('A1')
   expect(JSON.stringify(result)).not.toMatch(/PRIVATE|supported|PASS|приёмку|round|verdict/)
   expect(events).toHaveLength(4)
 }finally{await client.close();server.close()}
 await expect(fetch(server.url)).rejects.toThrow()
})
