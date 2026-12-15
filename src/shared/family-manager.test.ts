import {expect,it} from 'vitest'
import {managerDraft} from './family-manager'
const a={text:'По A доступ с 12:00',date:'2026-12-15',confirmed:true}
const b={text:'По B доступ с 14:00',date:'2026-12-15',confirmed:true}
it('keeps both conflicting sources and does not promise either to family',()=>{
 const r=managerDraft({topic:'early',question:'Можно раньше?',sources:[a,b],conflict:true})
 expect(r.internal).toContain(a.text);expect(r.internal).toContain(b.text)
 expect(r.family).not.toContain('12:00');expect(r.family).not.toContain('14:00')
 expect(r.supplier).toContain('стоимость')
})
it('passes only dated confirmed details into the customer draft',()=>{
 const r=managerDraft({topic:'early',question:'Можно раньше?',sources:[a,{...b,date:''}],conflict:false})
 expect(r.family).toContain(a.text);expect(r.family).not.toContain(b.text)
 expect(r.family).not.toContain('отмечено');expect(r.family).toContain('уточняем')
})
it('does not promise child supervision without evidence',()=>{
 const r=managerDraft({topic:'children',question:'Будет присмотр?',sources:[],conflict:false})
 expect(r.family).toContain('подтверждения нет');expect(r.supplier).toContain('присмотр')
 expect(()=>managerDraft({topic:'early',question:' ',sources:[],conflict:false})).toThrow()
})
