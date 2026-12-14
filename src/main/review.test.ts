import {it,expect,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {taskSpec} from '../shared/taskSpec'
import {catalog,attributionIssues,parseReview,reviewFormat} from '../shared/review'
import {initial,execute,type State} from '../renderer/quality'
import {streamChat} from './llm'
import type {Settings} from '../shared/types'
const read=(suffix:string)=>readFileSync('docs/fixtures/family-tour-pro/FTP-003'+suffix+'.md','utf8')
const source=read(''),input=JSON.stringify({source,review:'B — завтрак включён в пакет',previous:'x'})
const spec=taskSpec('',source)!,old=read('-review')
const draft=old.replace('Да (по памятке)','—').replace('двумя источниками','источником A')
const evidence=[['D2','A2'],['D3','A1'],['D4','B2'],['D5','C1'],['D15','B1'],['D20','C2']].map(([claim_id,id])=>({claim_id,evidence_ids:[id],support:'supported'}))
const pass={verdict:'PASS',issues:[],evidence}
const issue={section:'ВК',severity:'error',problem:'Грамматика',recommendation:'открывается'}
const run=async(raw:string,text=draft,fast=true)=>{
 const state:State={...initial(),draft:text,issues:['Семья: Замечаний нет.'],round:3,stage:'Нужна правка',fast}
 const ask=vi.fn(async()=>({content:raw}))
 await execute(input,spec,state,ask,()=>{},true)
 expect(state.draft).toBe(text)
 expect(state.round).toBe(3)
 return {state,ask}
}
it('detects an unsupported second source even when the judge passes and review text contains that fact',async()=>{
 expect(attributionIssues(input,old,spec)).toHaveLength(1)
 expect(attributionIssues(input,draft,spec)).toEqual([])
 const {state}=await run(JSON.stringify(pass),old,false)
 expect(state.stage).toBe('Нужна правка')
 expect(state.issues[0]).toContain('В B')
})
it('can recheck an exhausted job without regeneration and advisory warnings do not trigger rewrites',async()=>{
 const {state,ask}=await run(JSON.stringify({...pass,issues:[{...issue,severity:'warning'}]}))
 expect(state.stage).toBe('На приёмку')
 expect(ask).toHaveBeenCalledTimes(1)
 expect(state.review?.warnings).toHaveLength(1)
})
it.each(['OK','{}',JSON.stringify({...pass,issues:[issue]}),JSON.stringify({...pass,verdict:'REWORK'}),JSON.stringify({...pass,evidence:evidence.slice(2)}),JSON.stringify({...pass,evidence:[...evidence,{...evidence[1],evidence_ids:['B99']}]})])('blocks inconsistent or ungrounded review %#',async raw=>{
 expect((await run(raw)).state.stage).toBe('BLOCKED')
})
it('keeps blocking findings separate from correctable errors',async()=>{
 for(const verdict of ['BLOCKED','REWORK']){
  const {state}=await run(JSON.stringify({...pass,verdict,issues:[issue]}))
  expect(state.stage).toBe(verdict==='BLOCKED'?verdict:'Нужна правка')
 }
})
it('maps a structured finding to only its target field',async()=>{
 const state:State={...initial(),draft,fast:true}
 const calls:unknown[]=[]
 const responses=[{...pass,verdict:'REWORK',issues:[issue]},{ВК:'Ресторан открывается по версии A в 07:00.'},{...pass,evidence:evidence.map(e=>({...e,evidence_ids:e.claim_id==='D15'?['A2']:e.evidence_ids,claim_id:e.claim_id==='D20'?'D13':e.claim_id==='D15'?'D11':e.claim_id}))}]
 await execute(input,spec,state,async(_,fields)=>{calls.push(fields);return {content:JSON.stringify(responses.shift())}},()=>{})
 expect(calls).toEqual(['review',['ВК'],'review'])
 expect(state.stage).toBe('На приёмку')
})
it('sends review schema via LM Studio without tools',async()=>{
 const data={choices:[{delta:{content:JSON.stringify(pass)},finish_reason:'stop'}]}
 const f=vi.fn(async(_url:string,_init:RequestInit)=>new Response('data: '+JSON.stringify(data)+'\n\n'))
 vi.stubGlobal('fetch',f)
 try{
 const r=await streamChat({baseUrl:'http://localhost:1234/v1',model:'test',systemPrompt:''} as Settings,[],null,'',new AbortController().signal,()=>{},4096,8192,'review')
 expect(parseReview(r.content,input,draft,spec).verdict).toBe('PASS')
 const body=JSON.parse(String(f.mock.calls[0][1].body))
 expect(body.response_format).toEqual(reviewFormat())
 expect(body.tools).toBeUndefined()
 }finally{vi.unstubAllGlobals()}
})
it('permits one operator repair after three attempts and keeps the original in history',async()=>{
 const {state}=await run(JSON.stringify(pass),old)
 const calls:unknown[]=[]
 const table=draft.split('## ВК')[0].replace('## Таблица','').trim()
 await execute(input,spec,state,async(_,fields)=>{
   calls.push(fields)
   return {content:JSON.stringify(fields==='review'?pass:{Таблица:table})}
 },()=>{},false,true)
 expect(calls).toEqual([['Таблица'],'review'])
 expect(state.revisions?.at(-1)).toBe(old)
 expect(state.round).toBe(4)
 expect(state.stage).toBe('На приёмку')
})
import {changes,edited} from '../renderer/editor'
it('resolves original fragments by ID without copying or fuzzy matching',()=>{
 const {refs}=catalog(input,draft,spec)
 expect([...refs.keys()]).toEqual(['A1','A2','B1','B2','C1','C2'])
 expect(refs.get('A1')?.quote).toBe('завтрак включён в пакет')
 expect(refs.get('B2')?.quote).toContain('18:00')
 const r=parseReview(JSON.stringify(pass),input,draft,spec)
 expect(r.evidence[1]).toMatchObject({sourceId:'A1',source:'A',claimId:'D3',quote:'завтрак включён в пакет'})
})
it.each([{claim_id:'D999'},{evidence_ids:['A999']},{support:'insufficient'},{support:'contradicted'}])('blocks missing ids and adverse verdicts %#',async patch=>{
 const {state}=await run(JSON.stringify({...pass,evidence:[...evidence,{...evidence[0],...patch}]}))
 expect(state.stage).toBe('BLOCKED')
})
it('manual changes invalidate approval, preserve history and allow review only',async()=>{
 const state=edited({...initial(),draft:old,stage:'На приёмку',round:4,review:parseReview(JSON.stringify(pass),input,draft,spec)},draft)
 expect(state.review).toBeUndefined()
 expect(state.stage).toBe('После редактирования')
 expect(state.revisions?.at(-1)).toBe(old)
 expect(changes(old,draft)?.some(c=>c.removed&&c.value.includes('Да (по памятке)'))).toBe(true)
 expect(()=>edited(state,' ')).toThrow()
 expect(()=>edited(state,draft)).toThrow()
 const calls:unknown[]=[]
 await execute(input,spec,state,async(_,fields)=>{calls.push(fields);return {content:JSON.stringify(pass)}},()=>{},true)
 expect(calls).toEqual(['review'])
 expect(state.round).toBe(4)
 expect(state.stage).toBe('На приёмку')
})
it.each(['004','005'])('indexes the new FTP-%s task including actual source C',n=>{
 const task=readFileSync('docs/fixtures/family-tour-pro/FTP-'+n+'.md','utf8')
 const {refs}=catalog(task,'',taskSpec('',task)!)
 expect(refs.get('B1')?.quote).toContain(n==='004'?'90 см':'16:00')
 expect(refs.get(n==='004'?'C3':'C2')?.quote).toContain(n==='004'?'присмотре':'не подтверждено')
})

it('retains row IDs but removes structural headers from new evidence requests',()=>{
 const {claims}=catalog(input,'## Таблица\n\n| Факт | Источник | Что известно |\n|---|---|---|\n| Питание | A | Завтрак включён в пакет. |',spec)
 expect(claims.has('D1')).toBe(false)
 expect(()=>parseReview(JSON.stringify({...pass,evidence:[{claim_id:'D1',evidence_ids:['A1'],support:'supported'}]}),input,draft,spec)).toThrow('Нет фрагмента черновика D1')
 expect(claims.get('D2')?.claim).toContain('Питание')
})
