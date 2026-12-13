import {it,expect,vi} from 'vitest'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {snapshot} from './jobStore'
import {eligible,inScope,revision} from '../shared/jobQueue'
import {budget} from './contextBudget'
import {exclusive} from './modelLock'
import {verifyReport} from './github'
import {taskSpec} from '../shared/taskSpec'
import {checkSections,continuous} from '../shared/sections'
import {execute,initial,validate} from '../renderer/quality'
const folder='docs/tasks/family-tour-pro/',path=folder+'FTP-002.md'
const spec=taskSpec(path,'')!
it.each([349,350,351,699,700,701])('counts Unicode %i',n=>{
 const max=n<400?350:700
 const v=checkSections('### 1. Пост для ВКонтакте\r\nУчебный пример\r\n'+'😀'.repeat(n-15)+'\r\n---\r\n',{version:1,sections:[{name:'ВК',max}]})
 expect(v.stats[0]).toBe('ВК '+n+'/'+max)
 expect(v.issues.length).toBe(Number(n>max))
})
it('validates legacy headings, clip tables and both limits',()=>{
 const v=validate('### 4. Пост для ВКонтакте\n'+'я'.repeat(855)+'\n### 6. Ответ семье\n'+'б'.repeat(356),spec)
 expect(v.stats).toEqual(expect.arrayContaining(['ВК 855/700','Семья 356/350']))
 expect(continuous('| 00:00 – 00:10 |\n| 00:10 – 00:20 |',20,false)).toBe(true)
 expect(continuous('**Интервал 0–3 мин**\n**Интервал 3–15 мин**',15,true)).toBe(true)
 for(const i of [9,11])expect(continuous('0-10\n'+i+'–20',20,false)).toBe(false)
})
it('rejects duplicate headings and ignores fenced headings',()=>{
 const x={version:1 as const,sections:[{name:'X'}]}
 expect(checkSections('## X\na\n~~~\n## X\n~~~',x).issues).toEqual([])
 expect(checkSections('## X\na\n## X\nb',x).issues.length).toBe(1)
})
it('never accepts permissions from task data',()=>{
 expect(()=>taskSpec('t','~~~dch-json\n{"version":1,"sections":[{"name":"X"}],"publish":true}\n~~~')).toThrow()
})
it('preserves revision identity and folder isolation',()=>{
 const j={path,sha:'a',state:{stage:'Новое'}}
 expect(eligible(j,folder)).toBe(true)
 expect(eligible({...j,attempted:true},folder)).toBe(false)
 expect(revision(j)).not.toBe(revision({...j,review:{sha:'b'}}))
 expect(inScope(folder,[path,'docs/reviews/family-tour-pro/FTP-002.md'])).toBe(true)
 expect(inScope(folder,['docs/tasks/other/FTP-002.md'])).toBe(false)
})
it('persists queue across reopen without profile collisions',()=>{
 const root=mkdtempSync(join(tmpdir(),'queue-'))
 try{
  snapshot(root,'A','[1]');snapshot(root,'A','[2]')
  expect(snapshot(root,'A')).toBe('[2]')
  expect(snapshot(root,'B')).toBeNull()
  expect(()=>snapshot(root,'A','{}')).toThrow()
  expect(snapshot(root,'A')).toBe('[2]')
 }finally{rmSync(root,{recursive:true,force:true})}
})
it('reserves context and stops overflow',()=>{
 expect(budget('x'.repeat(8000),4096,4096)).toBe(704)
 expect(budget('x'.repeat(8000),8192,4096)).toBe(4096)
 expect(()=>budget('x'.repeat(15000),4096,4096)).toThrow()
})
it('releases lock on failure',async()=>{
 const first=exclusive('k',async()=>{throw Error('test')})
 await expect(exclusive('k',async()=>1)).rejects.toThrow('занята')
 await expect(first).rejects.toThrow('test')
 expect(await exclusive('k',async()=>1)).toBe(1)
})
it.each([403,404,409,200])('reconciles without writing %i',async status=>{
 const p='docs/audit/reports/test.md'
 const f=vi.fn().mockResolvedValueOnce(Response.json({sha:'a'.repeat(40)})).mockResolvedValueOnce(Response.json({path:p,encoding:'base64',type:'file',content:'eA=='},{status}))
 const r=verifyReport({githubRepo:'x/y',githubBranch:'main'},'pat',p,'x',new AbortController().signal,f)
 if(status===200)await expect(r).resolves.toContain('/blob/')
 else await expect(r).rejects.toThrow(String(status))
 expect(f.mock.calls.every(c=>c[1].method==='GET')).toBe(true)
})
it('passes complete review and keeps revision',async()=>{
 const state={...initial(),fast:true},prompts:string[]=[]
 const responses=['draft','x'.repeat(2100)+'END','fixed','OK']
 await execute('source',false,state,async p=>{prompts.push(p);return {content:responses.shift()!}},()=>{})
 expect(prompts[2]).toContain('END')
 expect(state.revisions).toEqual(['draft'])
})
