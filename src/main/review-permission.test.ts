import {it,expect} from 'vitest'
import {reviewPermissions} from './review-permission'
const params={sessionId:'s',toolCall:{toolCallId:'x',title:'dch: dch draft'},options:[{kind:'allow_once',optionId:'read'}]}
it('rejects mismatched session, other tools, ambiguous options and conflicting titles',()=>{
 let dialogs=0
 const gate=reviewPermissions(()=>'s',async()=>{dialogs++;return true},()=>{})
 const results:object[]=[]
 for(const patch of [{sessionId:'other'},{toolCall:{toolCallId:'x',title:'shell: dch draft'}},{options:[]},{options:[...params.options,...params.options]}])
   gate.request({...params,...patch},o=>results.push(o))
 gate.remember('x','dch: dch evidence')
 gate.request(params,o=>results.push(o))
 expect(results).toEqual(Array(5).fill({outcome:'cancelled'}))
 expect(dialogs).toBe(0)
})
it('checks session again after dialog and rejects replay',async()=>{
 let session='s',dialogs=0
 const gate=reviewPermissions(()=>session,async()=>{dialogs++;session='';return true},()=>{})
 const ask=()=>new Promise(resolve=>gate.request(params,resolve))
 expect(await Promise.all([ask(),ask()])).toEqual([{outcome:'cancelled'},{outcome:'cancelled'}])
 expect(dialogs).toBe(1)
})
it('accepts only the offered single use option',async()=>{
 const gate=reviewPermissions(()=>'s',async()=>true,()=>{})
 expect(await new Promise(resolve=>gate.request(params,resolve))).toEqual({outcome:'selected',optionId:'read'})
})
