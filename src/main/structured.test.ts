import {it,expect,vi,afterEach} from 'vitest'
import {readFileSync} from 'node:fs'
import {taskSpec} from '../shared/taskSpec'
import {planFields,responseFormat} from '../shared/structured'
import {splitSections,checkSections} from '../shared/sections'
import {execute,initial} from '../renderer/quality'
import {streamChat} from './llm'
import type {Settings} from '../shared/types'
const fixture=(id:string)=>readFileSync('docs/fixtures/family-tour-pro/FTP-'+id+'.md','utf8')
const source=fixture('003'),spec=taskSpec('FTP-003.md',source)!
const keys=['Таблица','ВК','Семья']
const fields={Таблица:'| A | B | C |\n|---|---|---|\n| 07:00 | 06:30 | 06:45 |',ВК:'Выезд за 15 минут до открытия по A.',Семья:'Выдача пайка не подтверждена.'}
it.each(['003','004','005'])('derives strict fields from FTP-%s',id=>{
 const rules=taskSpec('',fixture(id))!
 const names=rules.sections.map(s=>s.name)
 expect(responseFormat(names).json_schema.schema).toMatchObject({type:'object',additionalProperties:false,required:names})
})
it('reads the observed FTP-003 headings and reports both overflows',()=>{
 const old=fixture('003-output')
 expect(checkSections(old,spec).issues).toEqual(['ВК сократи до 700 знаков','Семья сократи до 350 знаков'])
})
it('repairs only failed fields, keeps facts, then requests independent review',async()=>{
 const state={...initial(),fast:true}
 const calls:(string[]|'review'|undefined)[]=[]
 const responses=[JSON.stringify({...fields,ВК:'а'.repeat(701),Семья:'б'.repeat(351)}),JSON.stringify({ВК:fields.ВК,Семья:fields.Семья}),JSON.stringify({verdict:'PASS',issues:[],evidence:[{claim_id:'D2',evidence_ids:['A2','B1','C1'],support:'supported'},{claim_id:'D3',evidence_ids:['A2'],support:'supported'},{claim_id:'D4',evidence_ids:['C2'],support:'supported'}]})]
 await execute(source,spec,state,async(_,k)=>{calls.push(k);return {content:responses.shift()!}},()=>{})
 expect(calls).toEqual([keys,['ВК','Семья'],'review'])
 expect(splitSections(state.draft,spec).get('Таблица')).toEqual([fields.Таблица])
 expect(state.stage).toBe('На приёмку')
 expect(state.draft.match(/Учебный пример/g)).toHaveLength(2)
})
it('never promotes malformed, incomplete, extra or injected fields',()=>{
 const plan=planFields(spec,'',[])
 for(const raw of ['{','{}',JSON.stringify({...fields,ВК:' '}),JSON.stringify({...fields,extra:'x'}),JSON.stringify({...fields,Семья:'## ВК\nx'})])
  expect(()=>plan.render(raw)).toThrow()
})
it('preserves previous result on invalid repair',async()=>{
 const draft=planFields(spec,'',[]).render(JSON.stringify(fields))
 const state={...initial(),draft,fast:true,issues:['Семья уточнить']}
 await expect(execute(source,spec,state,async()=>({content:'{}'}),()=>{})).rejects.toThrow('схеме')
 expect(state.draft).toBe(draft)
})
afterEach(()=>vi.unstubAllGlobals())
const send=()=>streamChat({baseUrl:'http://localhost:1234/v1',model:'test',systemPrompt:''} as Settings,[],null,'',new AbortController().signal,()=>{},8192,8192,keys)
it('sends response_format through LM Studio API with no tools',async()=>{
 const content=JSON.stringify(fields)
 const f=vi.fn(async(_url:string,_init:RequestInit)=>new Response('data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}]})+'\n\n'))
 vi.stubGlobal('fetch',f)
 expect((await send()).content).toBe(content)
 const body=JSON.parse(String(f.mock.calls[0][1].body))
 expect(body.response_format).toEqual(responseFormat(keys))
 expect(body.tools).toBeUndefined()
})
it.each([200,500])('surfaces template conflict at status %i',async status=>{
 const data=JSON.stringify({error:{message:'Jinja Exception: Conflicting thinking settings: enable_thinking=false with reasoning_effort=high.'}})
 vi.stubGlobal('fetch',async()=>new Response(status===200?'data: '+data+'\n\n':data,{status}))
 await expect(send()).rejects.toThrow('Reasoning Effort')
})
it('rejects partial JSON even with DONE',async()=>{
 vi.stubGlobal('fetch',async()=>new Response('data: {"choices":[{"delta":{"content":"{"},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n'))
 await expect(send()).rejects.toThrow('оборван')
})
