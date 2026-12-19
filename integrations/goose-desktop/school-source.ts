import {projectLink,request,target} from '../../src/main/github'
import {snapshotHead} from '../../src/main/github-snapshot'
import {lessonGitHubLink} from './lesson-draft'

export const schoolRepo='dach1980/ai-research-dch-school'
export async function schoolSource(url:string,credential:()=>string,assertAccess:()=>void,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const lesson=lessonGitHubLink(url)
 if(!lesson||lesson.link.repo.toLowerCase()!==schoolRepo||!lesson.link.branch)throw Error('Нужна точная ссылка на урок школы.')
 const {repo,branch}=projectLink(lesson.repoUrl),base=target({githubRepo:repo,githubBranch:branch!})
 const call:typeof fetch=async(input,init)=>{
  assertAccess();signal.throwIfAborted()
  const u=new URL(String(input)),query=u.search
  const rest=u.href.startsWith(base+'/')?u.pathname.slice(new URL(base).pathname.length):''
  if((init?.method??'GET')!=='GET'||u.hash||(!rest&&u.href!==base)||
     (rest!=='/commits/'+encodeURIComponent(branch!)&&!/^\/git\/(?:trees|blobs)\/[a-f0-9]{40}$/.test(rest)&&rest!=='')||
     (query&&(query!=='?recursive=1'||!rest.startsWith('/git/trees/'))))throw Error('SCHOOL_READ_OUTSIDE_SCOPE')
  const response=await fetcher(u.href,{...init,redirect:'error',signal:AbortSignal.any([signal,...(init?.signal?[init.signal]:[])])})
  assertAccess();signal.throwIfAborted()
  return response
 }
 const info=await request(base,'',signal,undefined,call).catch(e=>{
  if(!/^GitHub HTTP (?:401|403|404)$/.test(String(e?.message)))throw e
  const key=credential()
  if(!key)throw Error('Урок закрыт. Укажите ключ с доступом к школе в существующем диалоге GitHub, не в чате.')
  return request(base,key,signal,undefined,call)
 })
 if(info?.full_name?.toLowerCase()!==schoolRepo||
    !((info.visibility==='public'&&info.private===false)||(info.visibility==='private'&&info.private===true)))
  throw Error('GitHub не подтвердил видимость репозитория школы.')
 const token=info.private?credential():''
 if(info.private&&!token)throw Error('Ключ GitHub отозван.')
 const head=await snapshotHead({githubRepo:info.full_name,githubBranch:branch!},token,signal,call)
 return {grant:{repo:info.full_name as string,branch:branch!,revision:head.rev,tree:head.tree},
  visibility:info.private?'private' as const:'public' as const,reader:{token:()=>{assertAccess();return token},fetcher:call},file:lesson.file}
}
