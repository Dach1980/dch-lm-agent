import {describe,it,expect,vi} from 'vitest'
import {target,taskPath,reportPath,reportText,readTask,publishReport} from './github'
const s={githubRepo:'Dach1980/dch-lm-agent',githubBranch:'agent-reports'}
const signal=new AbortController().signal
describe('GitHub restricted report tools',()=>{
 it.each(['../a.md','docs/tasks/../secret.md','https://evil.test/a.md','docs/tasks/a%2fb.md','.github/workflows/a.yml'])('rejects %s',p=>expect(()=>taskPath(p)).toThrow())
 it('rejects URL injection',()=>expect(()=>target({...s,githubRepo:'evil/x?foo'})).toThrow())
 it('accepts task path',()=>expect(taskPath('docs/audit/tasks/11.md')).toBe('docs/audit/tasks/11.md'))
 it('generates unique report paths',()=>expect(reportPath('TEST-11')).not.toBe(reportPath('TEST-11')))
 it('rejects path injection',()=>expect(()=>reportPath('../x')).toThrow())
 it('rejects token in content',()=>expect(()=>reportText('secret_token','secret_token')).toThrow())
 it('reads task without leaking header in result',async()=>{
  const f=vi.fn(async()=>new Response(JSON.stringify({type:'file',encoding:'base64',content:Buffer.from('Задание').toString('base64'),size:14}),{status:200}))
  expect(await readTask(s,'token','docs/tasks/a.md',signal,f)).toContain('Задание')
 })
 it('publishes create-only and returns commit-pinned link',async()=>{
  const p=reportPath('TEST-11'),sha='a'.repeat(40)
  const f=vi.fn(async(_url:unknown,init:RequestInit)=>{expect(JSON.parse(String(init.body))).not.toHaveProperty('sha');expect(init.redirect).toBe('error');return new Response(JSON.stringify({content:{path:p},commit:{sha}}),{status:201})})
  expect(await publishReport(s,'token',p,'# PASS',signal,f as typeof fetch)).toContain('/blob/'+sha+'/')
 })
 it('never reports success on failure',async()=>{
  const f=vi.fn(async()=>new Response('',{status:409}))
  await expect(publishReport(s,'token',reportPath('t'),'# report',signal,f)).rejects.toThrow('409')
 })
})

import {catalogPaths,approvedSource} from './github'
it('limits discovery to Markdown tasks and reviews',()=>{
 const tree=['docs/tasks/x.md','docs/reviews/x.md','docs/tasks/../a.md','docs/report.md','docs/tasks/a.js'].map(path=>({path,type:'blob',sha:'1'.repeat(40)}))
 expect(catalogPaths(tree)).toHaveLength(2)
})
it('rejects sources changed after discovery',async()=>{
 const fetcher=async()=>Response.json({type:'file',encoding:'base64',sha:'2'.repeat(40),content:'dGVzdA=='})
 await expect(approvedSource({githubRepo:'owner/repo',githubBranch:'main'},'x',{path:'docs/tasks/x.md',sha:'1'.repeat(40)},new AbortController().signal,fetcher)).rejects.toThrow('изменился')
})
