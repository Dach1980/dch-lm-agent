import {it,expect} from 'vitest'
import {check,report,route} from './plan'
it('does not trust text without exit status',()=>expect(check(0,'Python 3.12.0')[0]).toBe('FAIL'))
it('rejects nonzero exit',()=>expect(check(0,'Python 3.12.0\n[код выхода: 1]')[0]).toBe('FAIL'))
it('requires readiness',()=>expect(check(2,'a 1/1 Running\nb 0/1 Pending\n[код выхода: 0]')[0]).toBe('PARTIAL'))
it('validates discovery',()=>expect(check(4,'Недоверенные данные MCP; {"tools":[{"name":"a","inputSchema":{"type":"object"}}]}')[0]).toBe('PASS'))
it('stops at denial',()=>expect(check(0,'Отклонено пользователем')[0]).toBe('DENIED'))
it('labels absent evidence',()=>expect(report('PEA',[],[])).toContain('NOT TESTED'))
it('skips embeddings',()=>expect(route(['coder-embed','qwen-coder'],'python')).toBe('qwen-coder'))
import {parsePlan} from './plan'
it('limits generated plans to short text only',()=>{
 expect(parsePlan('[" A ","B"]')).toEqual(['A','B'])
 for(const raw of ['[]','[{"name":"run_bash"}]','[""]',JSON.stringify(Array(9).fill('A'))])expect(()=>parsePlan(raw)).toThrow()
})
