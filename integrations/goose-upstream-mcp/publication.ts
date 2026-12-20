import {createHash} from 'node:crypto'
import {lessonPackage,publishLessonDraft,type LessonFile} from '../goose-desktop/lesson-pr'
import {reportText} from '../../src/main/github'
import {DraftError} from './draft-store'

const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
type Plan={
 repo:string; branch:string; visibility:'public'|'private'; revision:string;
 draft:string; diff:string; files:[LessonFile,LessonFile];
}
export function planPublication(p:Plan){
 const report='## Рецензирование изменений урока\n\n'+
  'Репозиторий: '+p.repo+'\n\nРевизия источника: `'+p.revision+'`\n\nЧерновик: `'+p.draft+'`\n\n'+
  'Изменения: текст и/или иллюстрация в указанном уроке. Это черновик для проверки; он не опубликован на сайте.\n\n'+
  p.files.map(f=>'- `'+f.path+'` (SHA-256 `'+hash(f.body)+'`)').join('\n')+'\n'
 const manifest:Parameters<typeof lessonPackage>[0]={
  destination:{githubRepo:p.repo,githubBranch:p.branch},
  visibility:p.visibility,expectedBase:p.revision,
  files:[...p.files,{path:'docs/audit/reports/dch-lesson-'+p.draft.slice(0,24)+'.md',body:reportText(report,'')}],
 }
 const pkg=lessonPackage(manifest)
 const review={repository:p.repo,targetBranch:pkg.branch,baseBranch:p.branch,baseRevision:p.revision,
  visibility:p.visibility,draft:p.draft,approvalDigest:pkg.digest,
  files:pkg.files.map(f=>({path:f.path,bytes:Buffer.byteLength(f.body),sha256:hash(f.body)})),
  patch:p.diff,newSvg:p.files[1].body,report,
 }
 const message=[
  'Создать черновой PR. Ничего не сливается и не публикуется на сайте.',
  'Репозиторий '+review.repository+'; ветка '+review.targetBranch+' → '+review.baseBranch+' ('+review.baseRevision+').',
  'Видимость '+review.visibility+'. Подтверждаемый SHA-256 пакета '+review.approvalDigest+'.',
  ...review.files.map(f=>f.path+' · '+f.bytes+' bytes · SHA-256 '+f.sha256),
  'Изменения HTML: '+review.patch, 'Точные данные нового SVG: '+review.newSvg, 'Точный текст отчёта: '+review.report,
 ].join('\n')
 if(Buffer.byteLength(message)>48_000)throw new DraftError('PREVIEW_TOO_LARGE_FOR_CONSENT')
 return {manifest,review,message}
}
export async function approveAndPublish(p:ReturnType<typeof planPublication>,deps:{
 authorize:(message:string)=>Promise<boolean>; credential:()=>string;
 stillCurrent:()=>boolean; signal:AbortSignal; fetcher:typeof fetch;
}){
 const verify=()=>{
  deps.signal.throwIfAborted()
  if(!deps.stillCurrent())throw new DraftError('PREVIEW_EXPIRED_OR_CHANGED')
 }
 verify()
 if(!(await deps.authorize(p.message)))throw new DraftError('PUBLICATION_NOT_APPROVED')
 verify()
 const token=deps.credential()
 if(!token)throw new DraftError('GITHUB_WRITE_CREDENTIAL_REQUIRED')
 for(const f of p.manifest.files)reportText(f.body,token,130_000)
 return publishLessonDraft(p.manifest,p.review.approvalDigest,token,verify,deps.signal,deps.fetcher)
}
