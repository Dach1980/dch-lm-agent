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

import {evidencePage} from './evidence-page'
it('FTP-003 archive keeps IDs, separates six header links and pages 24 facts over MCP',async()=>{
 const header='| Факт | Источник | Что известно |'
 const row='| Питание | A | Завтрак включён в пакет. |'
 const draft=[header,'|---|---|---|',row].join('\n')
 const evidence=Array.from({length:30},(_,i)=>({...job.state.review.evidence[0],claimId:i<6?'D1':'D2',claim:i<6?header:row,sourceId:'A'+i}))
 const doc=reviewData(JSON.stringify([{...job,state:{draft,review:{evidence}}}]),'FTP-003')
 expect(doc.structural).toEqual({D1:6})
 expect(doc.links).toHaveLength(24)
 const server=await openReview(doc,()=>{})
 const client=new Client({name:'check',version:'1'})
 try{
   await client.connect(new StreamableHTTPClientTransport(new URL(server.url)))
   async function read(args:object){
    const res=await client.callTool({name:'dch_evidence',arguments:{...args}})
    return JSON.parse((res.content as {text:string}[])[0].text)
   }
   expect(await read({claimId:'D1'})).toEqual({claimId:'D1',kind:'table_header',excluded:6})
   const page=await read({offset:0})
   expect(page.next).toBeNull()
   expect(page.groups[0].refs).toHaveLength(24)
   expect(page.groups[0].claimId).toBe('D2')
   expect(JSON.stringify(page)).not.toMatch(/supported|PASS/)
   expect((await client.callTool({name:'dch_evidence',arguments:{offset:0,claimId:'D1'}})).isError).toBe(true)
 }finally{await client.close();server.close()}
})
it('pages keep long quotes intact and advance monotonically',()=>{
 const links=Array.from({length:43},(_,i)=>({...job.state.review.evidence[0],quote:'я'.repeat(530)+i}))
 let offset:number|null=0
 const quotes:string[]=[]
 while(offset!==null){
   const page:ReturnType<typeof evidencePage>=evidencePage(links,offset)
   expect(JSON.stringify(page.groups).length).toBeLessThanOrEqual(3200)
   quotes.push(...page.groups.flatMap(g=>g.refs.map(r=>r[1])))
   if(page.next!==null)expect(page.next).toBeGreaterThan(offset)
   offset=page.next
 }
 expect(quotes).toEqual(links.map(l=>l.quote))
 expect(()=>evidencePage(links,44)).toThrow()
 expect(()=>evidencePage([{...links[0],quote:'a'.repeat(4000)}],0)).toThrow('D2')
})
it('distinguishes empty draft, legacy missing evidence and invalid evidence',()=>{
 const read=(state:unknown)=>reviewData(JSON.stringify([{...job,state}]),'FTP-003')
 expect(()=>read({draft:''})).toThrow('непустой')
 expect(read({draft:'x',review:{}}).links).toEqual([])
 expect(()=>read({draft:'x',review:{evidence:[{}]}})).toThrow('формат')
})
