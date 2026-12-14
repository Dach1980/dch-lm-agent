import {it,expect,vi} from 'vitest'
import {recover,joinAnswer,type PartialAnswer} from './recovery'
import {loadedWindow} from '../main/contextBudget'
import {execute,initial} from './quality'

it('matches only an unambiguous loaded instance, never the advertised maximum',()=>{
 const row={key:'q',max_context_length:262144,loaded_instances:[{id:'q:1',config:{context_length:8192}}]}
 expect(loadedWindow({models:[row]},'q:1')).toBe(8192)
 expect(loadedWindow({models:[row]},'q')).toBe(8192)
 expect(loadedWindow({models:[row,row]},'q')).toBeUndefined()
 expect(loadedWindow({models:[row]},'another')).toBeUndefined()
 expect(loadedWindow({models:[{...row,loaded_instances:[]}]},'q')).toBeUndefined()
})
it('saves before extending and removes overlap',async()=>{
 const checkpoint=vi.fn()
 const ask=vi.fn().mockResolvedValueOnce({content:'До конца осталось немного',truncated:true})
   .mockResolvedValueOnce({content:'осталось немного времени.'})
 const r=await recover('task','draft',undefined,ask,checkpoint)
 expect(r.content).toBe('До конца осталось немного времени.')
 expect(checkpoint.mock.calls[0][0].text).toBe('До конца осталось немного')
 expect(checkpoint.mock.calls[1][0]).toBeUndefined()
})
it('bounds recovery and can resume after restarting',async()=>{
 let partial:PartialAnswer|undefined
 const save=(value?:PartialAnswer)=>{partial=value}
 let n=0
 const ask=vi.fn(async()=>({content:'abc'+(++n),truncated:true}))
 await expect(recover('task','draft',undefined,ask,save)).rejects.toThrow('сохранён')
 expect(ask).toHaveBeenCalledTimes(3)
 expect((await recover('task','draft',partial,async()=>({content:'z'}),save)).content).toBe('abc1abc2abc3z')
})
it('does not combine an old reply with changed inputs',async()=>{
 const old={stage:'draft',text:'old',prompt:'other'}
 expect((await recover('task','draft',old,async()=>({content:'new'}),()=>{})).content).toBe('new')
 expect(()=>joinAnswer('','')).toThrow()
})
it('recovers long revisions at the interrupted section',async()=>{
 const state={...initial(),stage:'Новое',fast:true,draft:'## Вопрос семьи\nВопрос\n### 1. Урок\n'+'Я'.repeat(4100)+'\n### 2. Семья\nтекст',issues:['отзыв']}
 const spec={version:1 as const,sections:[{name:'Урок'},{name:'Семья'}]}
 const first=vi.fn().mockResolvedValueOnce({content:'KEEP'}).mockRejectedValueOnce(Error('timeout'))
 await expect(execute('source',spec,state,first,()=>{})).rejects.toThrow('timeout')
 expect(state.chunks).toHaveLength(1)
 const second=vi.fn().mockResolvedValueOnce({content:'ответ'}).mockResolvedValueOnce({content:'OK'})
 await execute('source',spec,state,second,()=>{})
 expect(second.mock.calls[0][0]).not.toContain('Я'.repeat(40))
 expect(state.draft).toContain('Вопрос\n## Урок')
 expect(state.draft).toContain('## Семья\nответ')
 expect(state.stage).toBe('На приёмку')
})
it('stops identical continuations instead of duplicating content',async()=>{
 const ask=vi.fn(async()=>({content:'same answer',truncated:true}))
 await expect(recover('task','draft',undefined,ask,()=>{})).rejects.toThrow('повторила')
 expect(ask).toHaveBeenCalledTimes(2)
})

import {chatDraft} from './recovery'
import {manualReport} from './bionic'
it('FTP-003 repair survives empty verification and reload, only verification repeats',async()=>{
 const state={...initial(),fast:true}
 const spec={version:1 as const,sections:[{name:'ВК'},{name:'Семья'}]}
 const draft='## ВК\nУчебный пример. Завтрак\n## Семья\nУчебный пример. Выезд'
 const ask=vi.fn().mockResolvedValueOnce({content:'нет разделов'}).mockResolvedValueOnce({content:draft}).mockImplementation(()=>recover('review','Проверка',undefined,async()=>({content:''}),()=>{}))
 await expect(execute('FTP-003',spec,state,ask,()=>{})).rejects.toThrow('не вернула текст')
 const restored=JSON.parse(JSON.stringify(state))
 expect(restored.stage).toBe('Проверка')
 expect(chatDraft({state:restored})).toBe(draft)
 restored.fast=false
 const again=vi.fn(async()=>({content:'OK'}))
 await execute('FTP-003',spec,restored,again,()=>{})
 expect(again).toHaveBeenCalledTimes(1)
 expect(restored.stage).toBe('На приёмку')
 expect(restored.round).toBe(1)
})
it('labels history without promoting it',()=>{
 const state=initial()
 expect(chatDraft({state,history:[{draft:'old'}]})).toContain('Архивная версия')
 expect(state.draft).toBe('')
})
it('serializes the exact operator report and rejects missing body',()=>{
 const content='# "Inventory"\n'.repeat(250)
 expect(JSON.parse(manualReport('/bionic-report BIONIC-11B\n'+content)!)).toEqual({task_id:'BIONIC-11B',content})
 expect(()=>manualReport('/bionic-report BIONIC-11A')).toThrow()
})
