import {it,expect,afterEach} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {excerpt,executeMission,missionStore,material,readMaterials,parsePlan,missionStepId,type Ask} from './mission'
const roots:string[]=[]
function setup(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-plan-'))
 roots.push(root)
 return {root,store:missionStore(root,'a'),signal:new AbortController().signal}
}
afterEach(()=>{for(const root of roots.splice(0))fs.rmSync(root,{recursive:true,force:true})})
const noop=()=>{}
function fake(...answers:string[]):Ask{
 return async()=>{
  const text=answers.shift()
  if(!text)throw Error('interrupted')
  return {text,limited:false}
 }
}
it('restores a committed step from disk, scopes projects and rejects changed material',async()=>{
 const {store,root,signal}=setup()
 const docs=[material('a.md','original')]
 await expect(executeMission(store,'audit','',docs,fake('1. Read\n2. Compare','first'),signal,noop)).rejects.toThrow('interrupted')
 const next=missionStore(root,'a')
 const [item]=next.list()
 expect(item.done).toBe(1)
 expect(missionStore(root,'b').list()).toEqual([])
 await expect(executeMission(next,'audit',item.id,[material('a.md','changed')],fake(),signal,noop)).rejects.toThrow('изменились')
 const report=await executeMission(next,'audit',item.id,docs,fake('second','result'),signal,noop)
 expect(report).toContain('first')
 expect(report).toContain('second')
 expect(next.list()[0].finished).toBe(true)
 expect(await executeMission(next,'audit',item.id,docs,fake(),signal,noop)).toBe(report)
})
it('continues max_tokens with a reduced context and retains both parts',async()=>{
 const {store,signal}=setup()
 const prompts:string[]=[]
 const ask:Ask=async p=>{
  prompts.push(p)
  return {text:['1. Audit','part one','part two','summary'][prompts.length-1],limited:prompts.length===2}
 }
 const report=await executeMission(store,'test','',[material('large.txt','a'.repeat(12000))],ask,signal,noop)
 expect(prompts[2]).toContain('part one')
 expect(prompts[2].length).toBeLessThan(prompts[1].length)
 expect(report).toContain('part one\npart two')
})
it('bounds retries and resumes a partial step',async()=>{
 const {store,signal}=setup()
 let i=0
 await expect(executeMission(store,'test','',[],async()=>({text:i++===0?'1. Test':'part'+i,limited:i>1}),signal,noop)).rejects.toThrow('Лимит токенов')
 expect(i).toBe(4)
 const [item]=store.list()
 expect(item.done).toBe(0)
 const report=await executeMission(store,'test',item.id,[],fake('finished','report'),signal,noop)
 expect(report).toContain('part4\nfinished')
})
it('abort during work cannot commit the interrupted node',async()=>{
 const {store}=setup(),c=new AbortController()
 await expect(executeMission(store,'test','',[],fake('1. Read','not committed'),c.signal,s=>{if(s.startsWith('Этап'))c.abort()})).rejects.toThrow()
 expect(store.list()[0].done).toBe(0)
 expect(store.list()[0].plan).toEqual(['Read'])
})
it('checks file type, JSON syntax, invalid plans, and traversal',()=>{
 const {store,root}=setup()
 const p=path.join(root,'data.json')
 fs.writeFileSync(p,'{')
 expect(readMaterials([p])[0].check).toContain('ошибка')
 expect(()=>material('secret.env','x')).toThrow()
 expect(()=>parsePlan('not a list')).toThrow()
 expect(()=>store.read('../x')).toThrow()
})
it('brings a relevant passage into the budget',()=>{
 const view=excerpt('a'.repeat(5000)+'Bionic RAG Engine'+'b'.repeat(6000),'Bionic Engine',600)
 expect(view).toContain('Bionic')
 expect(view.length).toBeLessThanOrEqual(600)
})

it('preserves long steps with equal prefixes across checkpoint and resume',async()=>{
 const {root,store,signal}=setup()
 const prefix='x'.repeat(170)
 const first=prefix+' first', second=prefix+' second'
 expect(parsePlan('1. '+first+'\n2. '+second)).toEqual([first,second])
 await expect(executeMission(store,'audit','',[],fake('1. '+first+'\n2. '+second,'one'),signal,noop)).rejects.toThrow('interrupted')
 const next=missionStore(root,'a')
 const item=next.list()[0]
 expect(item.plan).toEqual([first,second])
 expect(item.done).toBe(1)
 const prompts:string[]=[]
 const ask:Ask=async prompt=>{prompts.push(prompt);return {text:prompts.length===1?'two':'summary',limited:false}}
 const full=await executeMission(next,'audit',item.id,[],ask,signal,noop)
 expect(prompts[0]).toContain(missionStepId(item.id,1))
 expect(full).toContain(first)
 expect(full).toContain(second)
})

it('qualifies code-audit evidence without restricting creative plans',async()=>{
 const {store,signal}=setup()
 const run=(goal:string,docs:ReturnType<typeof material>[])=>executeMission(store,goal,'',docs,fake('1. Read','note','summary'),signal,noop)
 expect(await run('Проведи аудит исходного кода',[])).toMatch(/^\*\*Гипотезы, не аудит кода/)
 expect(await run('Проведи аудит исходного кода',[material('source.txt','example')])).toMatch(/^\*\*Предварительный анализ материалов/)
 expect(await run('Напиши историю',[])).toMatch(/^summary/)
})
