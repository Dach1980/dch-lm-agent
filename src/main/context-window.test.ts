import {it,expect} from 'vitest'
import {boundedHistory} from './context-window'
it('drops complete earlier turns',()=>{const r=boundedHistory([{role:'user',content:'x'.repeat(100)},{role:'assistant',content:'old'},{role:'tool',content:'old'},{role:'user',content:'new'}],50);expect(r.omitted).toBe(3);expect(r.messages).toEqual([{role:'user',content:'new'}])})
it('rejects oversized latest turn',()=>expect(()=>boundedHistory([{role:'user',content:'x'.repeat(100)}],50)).toThrow())
