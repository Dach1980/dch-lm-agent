import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import mammoth from 'mammoth'
import JSZip from 'jszip'
import {localReports,reportMarkdown,cleanReport,type ReportDraft} from './project-report'
import {reportIsLong,compactResult} from '../shared/project-report'
import {makeReportDocx,isDchReportDocx} from './project-report-docx'
import {projectStore} from './project-search'
import {localJobs} from './local-job'
import {longReport} from './project-report-fixtures'

let root:string,files:string
const project='dc058fd8-ce63-4d61-8ac8-24f3ad2042de'
const id='10'+'a'.repeat(30),revision='9'.repeat(40)
const build={sha:'e'.repeat(40),version:'4.0-test'}
const draft:ReportDraft={id,revision,createdAt:'2026-12-18T05:56:00Z',goal:'Секретный вердикт перед испытанием',answer:longReport,
  status:'PARTIAL',model:'fixture',requests:1,durationMs:101,usage:{inputTokens:726,outputTokens:1450},
  reason:'MODEL_EVIDENCE_INCOMPLETE',warnings:['Не было подтверждения у организатора'],sources:[{
   id:'s_example',start:0,text:'Оригинальная строка. Открытие для посетителей: 15:00.\nКонтроль пароля: password=mustneverleak\nC:\\Users\\ops\\secret.txt',
   locator:{kind:'lines',path:'notice.md',revision:'a'.repeat(64),start:1,end:3,
    url:'https://github.com/example/example/blob/'+'a'.repeat(40)+'/notice.md#L1-L3'}
  }],evidence:[]}
beforeEach(()=>{root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-report-'));files=path.join(root,'sources');fs.mkdirSync(files)})
afterEach(()=>fs.rmSync(root,{recursive:true,force:true}))

it('preserves long Cyrillic, table, URL, source SHA and cost across recovery; DOCX opens with table, links and page break',async()=>{
 expect(reportIsLong(longReport)).toBe(true)
 expect(reportIsLong('Короткое письмо.\n\nУточните время открытия.')).toBe(false)
 expect(compactResult(longReport,[{kind:'DIRECT',statement:'14:00 против 15:00.'},{kind:'UNKNOWN',statement:'Время не подтверждено.'}]))
  .toEqual({summary:'14:00 против 15:00.',caveats:['Время не подтверждено.']})
 const opened=localReports(root,project,()=>true)
 const r=opened.save(draft,'Выставка',build)
 const recovered=localReports(root,project,()=>true).read(id)!
 expect(recovered).toEqual(r)
 expect(recovered.answer.endsWith('подтверждения.')).toBe(true)
 expect(fs.readdirSync(path.join(root,'reports12'))).toEqual([id+'.json'])
 expect(opened.save(draft,'Выставка',build)).toEqual(r)
 expect(()=>opened.save({...draft,answer:'Перезаписать'},'Выставка',build)).toThrow('REPORT_REVISION_CONFLICT')
 expect(()=>localReports(root,'другой-проект',()=>true).read(id)).toThrow('REPORT_FILE_INVALID')
 expect(()=>localReports(root,project,()=>false).read(id)).toThrow('REPORT_ACCESS_DENIED')
 const md=reportMarkdown(recovered)
 expect(md).toContain('| Расписание | 14:00 | не указано |')
 expect(md).toContain('Конец локального отчёта.')
 expect(md).toContain('726 входных, 1450 выходных')
 expect(md).toContain(draft.sources[0].locator!.revision)
 fs.writeFileSync(path.join(files,'export-a.md'),md)
 const bytes=await makeReportDocx(recovered)
 fs.writeFileSync(path.join(files,'export-b.docx'),bytes)
 expect(await isDchReportDocx(bytes)).toBe(true)
 const raw=await mammoth.extractRawText({buffer:bytes})
 expect(raw.value).toContain('Конец локального отчёта')
 const html=await mammoth.convertToHtml({buffer:bytes})
 expect(html.value).toContain('<table>')
 expect(html.value).toContain('https://example.org/review')
 const doc=await JSZip.loadAsync(bytes)
 expect(await doc.file('word/document.xml')!.async('string')).toContain('w:pageBreakBefore')
 const store=projectStore(path.join(root,'state'),()=>{throw Error('offline')})
 const source=store.add('Экспорт',{kind:'folder',root:files})
 const context=await store.search(source.id,'локальный отчёт',false,AbortSignal.timeout(10000))
 expect(context.excerpts).toEqual([]) // Even renamed exports are never indexed as primary sources.
},15000)

it('blind review gives evidence without title, goal, previous verdict or credentials; ordinary preview is exact and redacted',()=>{
 const r=localReports(root,project,()=>true).save({...draft,answer:draft.answer+'\n\ngithub_pat_REALLY_SECRET\nНи для кого: SKIP-THE-VERDICT https://private.company/#TOKEN=123\nДля понимания: пароль: user-secret\nКлюч: '+ 'qwen-local-key'},'Личный проект',build)
 const blind=cleanReport(r,'blind',['qwen-local-key']),report=cleanReport(r,'report',['qwen-local-key'])
 expect(blind.body).toContain('Открытие для посетителей: 15:00.')
 for(const artifact of [blind,report]){
  expect(artifact.body).not.toMatch(/REALLY_SECRET|ops\\secret|mustneverleak|user-secret|qwen-local-key|private\.company/)
  expect(artifact.path.endsWith(artifact.digest.slice(0,24)+'.md')).toBe(true)
 }
 expect(blind.body).not.toMatch(/Секретный вердикт|Личный проект|SKIP-THE-VERDICT|14:00|1450/)
 expect(report.body).toContain('Отчёт о проверке расписания')
 expect(cleanReport(r,'report',['qwen-local-key'])).toEqual(report)
})

it('no-save search and generation do not touch catalog, history or reports, and are not recoverable',async()=>{
 fs.writeFileSync(path.join(files,'notice.md'),'Прибытие: 13:30.\n')
 const p=projectStore(path.join(root,'state'),()=>{throw Error('offline')})
 const a=p.add('Проект',{kind:'folder',root:files}),project=p.folder(a.id)
 const fragments=await p.search(a.id,'Когда прибытие?',false,AbortSignal.timeout(10000),false)
 const captured=vi.fn()
 const turn:Parameters<typeof localJobs>[3]=async(_settings,_profile,prompt,signal,pre,post,_fetch,_role,_limit,structured)=>{
  const data=JSON.parse(prompt)
  await pre(signal);post();structured?.received({usage:{inputTokens:1,outputTokens:1}})
  return {model:'fixture',usage:{inputTokens:1,outputTokens:1},text:JSON.stringify({state:'DONE',answer:'Прибытие в 13:30.',claims:[
   {kind:'DIRECT',statement:'Прибытие в 13:30.',assumptions:'',refs:[data.fragments[0].id]}],review:[]})}
 }
 const make=()=>localJobs(()=>({root:project,key:a.id,profile:'fixture',settings:{baseUrl:'http://127.0.0.1:1234/v1',model:'fixture',apiKey:''},
  writeAllowed:()=>p.exists(a.id),captureReport:captured}),async()=>true,()=>{},turn)
 const instance=make(),job=instance.create({goal:'Когда прибытие?',mode:'single'},false,{...fragments,noSave:true})
 if(!('runId' in job))throw Error('No draft')
 instance.start(job.runId,job.revision,false,true)
 await vi.waitFor(()=>expect(instance.view(job.runId,true)).toMatchObject({status:'DONE',running:false}))
 expect(instance.report(job.runId)?.answer).toBe('Прибытие в 13:30.')
 expect(captured).not.toHaveBeenCalled()
 expect(fs.readdirSync(project)).toEqual(['project.json'])
 expect(make().view(job.runId,true)).toEqual({status:'NOT_FOUND'})
 instance.dropVolatile()
 expect(instance.view(job.runId,true)).toEqual({status:'NOT_FOUND'})
})
