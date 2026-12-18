import {expect,it} from 'vitest'
import {assessEvidence,evidenceIncomplete,fragmentsFor,reportText} from './local-job-evidence'
import type {ModelStep} from './local-job-response'

it('rejects unknown, cross-job and stale references and renders only exact source text',()=>{
 const material='Начало   с пробелами.\r\nСимвол 🙂 и русский текст.\n'
 const current=fragmentsFor('job1','new',material)
 const foreign=[fragmentsFor('job2','new',material)[0].id,fragmentsFor('job1','old',material)[0].id,'not-found']
 const exact=current[1]
 expect(material.slice(exact.start,exact.start+exact.text.length)).toBe(exact.text)
 const result:ModelStep={state:'DONE',answer:'ЛОЖНЫЙ ТЕКСТ',claims:[
  {kind:'DIRECT',statement:'Тезис',assumptions:'',refs:[exact.id,...foreign]},
  {kind:'CONDITIONAL',statement:'Расчёт',assumptions:'',refs:[]}
 ],review:[]}
 const e=assessEvidence(result,current,[],'new')
 expect(e.claims[0].sources).toEqual([exact])
 expect(e.referenceCoverage).toEqual({linked:0,required:2,invalidRefs:3,assumptionsMissing:1})
 expect(evidenceIncomplete(e,current.length)).toBe(true)
 expect(e.semanticVerification).toBe('NOT_INDEPENDENTLY_VERIFIED')
 expect(JSON.stringify(e)).not.toContain(foreign[0])
 expect(reportText(result.answer,e.claims)).not.toContain(result.answer)
})

it('only unique current prior decisions count; an ID is not a semantic check',()=>{
 const fs=fragmentsFor('job1','new','Текст')
 const result:ModelStep={state:'DONE',answer:'-',claims:[{kind:'DIRECT',statement:'Не следует из текста',assumptions:'',refs:[fs[0].id]}],
  review:[{prior:'one',decision:'RETAIN',refs:[fs[0].id]},{prior:'one',decision:'REJECT',refs:[]},
   {prior:'three',decision:'REVISE',refs:[]},{prior:'unknown-id',decision:'REJECT',refs:[]}]}
 const priors=['one','two','three'].map(id=>({id,step:1,statement:'Old '+id}))
 const e=assessEvidence(result,fs,priors,'new')
 expect(e.referenceCoverage).toMatchObject({linked:1,required:1})
 expect(e.modelReview).toMatchObject({addressed:0,expected:3,invalidReviews:4})
 expect(e.semanticVerification).toBe('NOT_INDEPENDENTLY_VERIFIED')
 expect(evidenceIncomplete(e,fs.length)).toBe(true)
})

it('a long or line-dense fragment list keeps all nonblank source text without splitting surrogate pairs',()=>{
 for(const s of ['x'.repeat(699)+'🙂\n xy',Array(70).fill('Строка').join('\r\n')]){
  const fs=fragmentsFor('job1','new',s)
  expect(fs.map(x=>x.text).join('')).toBe(s)
  expect(fs.every(x=>!/[\uD800-\uDBFF]$/u.test(x.text))).toBe(true)
 }
})
