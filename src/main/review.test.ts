import {it,expect,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {taskSpec} from '../shared/taskSpec'
import {attributionIssues,parseReview,reviewFormat} from '../shared/review'
import {initial,execute,type State} from '../renderer/quality'
import {streamChat} from './llm'
import type {Settings} from '../shared/types'
const read=(suffix:string)=>readFileSync('docs/fixtures/family-tour-pro/FTP-003'+suffix+'.md','utf8')
const source=read(''),input=JSON.stringify({source,review:'B — завтрак включён в пакет',previous:'x'})
const spec=taskSpec('',source)!,old=read('-review')
const draft=old.replace('Да (по памятке)','—').replace('двумя источниками','источником A')
const evidence=['07:00','06:30','06:45'].map((quote,i)=>({section:'Таблица',source:'ABC'[i],quote,claim:quote}))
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
it.each(['OK','{}',JSON.stringify({...pass,issues:[issue]}),JSON.stringify({...pass,verdict:'REWORK'}),JSON.stringify({...pass,evidence:evidence.slice(1)}),JSON.stringify({...pass,evidence:[...evidence,{...evidence[1],quote:'завтрак включён в пакет'}]})])('blocks inconsistent or ungrounded review %#',async raw=>{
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
 const responses=[{...pass,verdict:'REWORK',issues:[issue]},{ВК:'Ресторан открывается по версии A в 07:00.'},pass]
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
