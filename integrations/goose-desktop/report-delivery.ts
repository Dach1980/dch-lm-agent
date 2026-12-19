import {safeStorage} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {projectLink,request,target} from '../../src/main/github'
import {lessonPackage,publishLessonDraft} from './lesson-pr'
import {cleanReport,type ProjectReport} from '../../src/main/project-report'
import {deliverProjectReport,type BranchTarget,type RemotePackage} from '../../src/main/project-delivery'

type Workspace={report:ProjectReport;guard:()=>void;defaultDestination:string;signal:AbortSignal}
type Candidate={windowId:number;key:string;message:string;destination:BranchTarget;visibility:string;pkg:RemotePackage;expires:number;epoch:number}
const tokenType=z.string().regex(/^(?:github_pat_[A-Za-z0-9_]{20,240}|ghp_[A-Za-z0-9]{28,100})$/)
const errorText:Record<string,string>={
 DELIVERY_PERMISSION_DENIED:'Нет прав записи в этот репозиторий. Проверьте права ключа GitHub.',
 DELIVERY_BRANCH_PROTECTED:'Ветка защищена. Выберите доступную ветку; файл не изменён.',
 DELIVERY_VERSION_CONFLICT:'Ветка или файл изменились. Подготовьте новый предпросмотр.',
 DELIVERY_UNCONFIRMED:'GitHub не подтвердил запись. Приложение не повторяло запись. При новом предпросмотре оно сначала сверит существующий файл.',
 DELIVERY_OFFLINE:'GitHub недоступен. Повторите вручную.',
 DELIVERY_REMOTE_UNAVAILABLE:'Не удалось открыть выбранный репозиторий или ветку.'
}
function mapError(e:unknown):never{
 const code=e instanceof Error?e.message:''
 if(/^GitHub HTTP (?:401|403|404)$/.test(code))throw Error('GitHub не подтвердил доступ. Проверьте репозиторий, ветку и права ключа.')
 throw Error(errorText[code]??'Не удалось подтвердить сохранение. Проверьте назначение и повторите без генерации отчёта.')
}
export function reportDelivery(root:string,fetcher:typeof fetch=fetch){
 const secret=path.join(root,'github-write.dpapi')
 const candidates=new Map<string,Candidate>()
 let epoch=0
 const load=()=>{
  try{
   if(!safeStorage.isEncryptionAvailable()||process.platform!=='win32')return ''
   const st=fs.lstatSync(secret)
   if(!st.isFile()||st.isSymbolicLink()||st.size>2048)return ''
   return tokenType.parse(safeStorage.decryptString(fs.readFileSync(secret)))
  }catch{return ''}
 }
 const invalidate=()=>{epoch++;candidates.clear()}
 const auth=(token:string)=>{
  if(process.platform!=='win32'||!safeStorage.isEncryptionAvailable())throw Error('Защищённое хранилище Windows недоступно; ключ не сохранён.')
  const v=tokenType.safeParse(token)
  if(!v.success)throw Error('Нужен корректный персональный ключ GitHub.')
  const staged=secret+'.'+randomUUID()+'.tmp'
  fs.writeFileSync(staged,safeStorage.encryptString(v.data),{flag:'wx',mode:0o600})
  try{fs.renameSync(staged,secret)}finally{fs.rmSync(staged,{force:true})}
  invalidate()
 }
 const lookup=async(link:ReturnType<typeof projectLink>,token:string,signal:AbortSignal)=>{
  const raw=await request(target({githubRepo:link.repo,githubBranch:link.branch??'main'}),'',signal,undefined,fetcher)
   .catch(e=>{if(/^GitHub HTTP (?:401|403|404)$/.test(String(e?.message)))return request(target({githubRepo:link.repo,githubBranch:link.branch??'main'}),token,signal,undefined,fetcher);throw e})
  if(typeof raw?.full_name!=='string'||raw.full_name.toLowerCase()!==link.repo.toLowerCase()||
   !['public','private','internal'].includes(raw.visibility)||typeof raw.private!=='boolean'||(raw.visibility==='public')===raw.private)
   throw Error('DELIVERY_REMOTE_UNAVAILABLE')
  const destination={githubRepo:raw.full_name as string,githubBranch:link.branch??String(raw.default_branch??'')}
  const base=target(destination)
  const head=await request(base+'/commits/'+encodeURIComponent(destination.githubBranch),token,signal,undefined,fetcher)
  if(!/^[a-f0-9]{40}$/.test(head?.sha??''))throw Error('DELIVERY_REMOTE_INVALID')
  return {destination,visibility:raw.visibility as string}
 }
 return {
  auth,
  readCredential(){
   const captured=epoch
   return ()=>{if(captured!==epoch)throw Error('Ключ GitHub изменился или отозван.');return load()}
  },
  forget(){invalidate();fs.rmSync(secret,{force:true})},
  async lessonDraft(raw:Parameters<typeof lessonPackage>[0],digest:string,confirm:(p:ReturnType<typeof lessonPackage>)=>Promise<boolean>,
   scopeGuard:()=>void,signal:AbortSignal){
   const p=lessonPackage(raw),token=load(),authEpoch=epoch
   const guard=()=>{
    scopeGuard();signal.throwIfAborted()
    if(epoch!==authEpoch)throw Error('Ключ или область доступа изменились.')
   }
   guard()
   if(!token)throw Error('Для черновика PR нужен сохранённый ключ GitHub с Contents и Pull requests: Read and write.')
   if(digest!==p.digest)throw Error('Черновик изменился. Откройте свежий diff.')
   if(!await confirm(p))return null
   guard()
   return await publishLessonDraft(raw,digest,token,guard,signal,fetcher)
  },
  defaults(work:Workspace){work.guard();return {destination:work.defaultDestination,authorized:!!load()}},
  async preview(windowId:number,key:string,message:string,url:string,work:Workspace){
   work.guard()
   const link=projectLink(url),token=load(),authEpoch=epoch
   if(!token)throw Error('Для записи нужен ключ GitHub с правом Contents: Read and write.')
   const pkg=cleanReport(work.report,'report',[token])
   const found=await lookup(link,token,work.signal).catch(mapError)
   work.guard();work.signal.throwIfAborted()
   if(authEpoch!==epoch)throw Error('Авторизация изменилась. Подготовьте новый предпросмотр.')
   for(const [id,p] of candidates)if(p.expires<Date.now()||p.windowId===windowId&&p.key===key&&p.message===message)candidates.delete(id)
   if(candidates.size>=50)throw Error('Слишком много открытых предпросмотров.')
   const id=randomUUID()
   candidates.set(id,{...found,windowId,key,message,pkg,epoch,expires:Date.now()+5*60_000})
   return {id,...found,path:pkg.path,body:pkg.body,digest:pkg.digest}
  },
  async commit(windowId:number,key:string,message:string,id:string,digest:string,work:Workspace,
   confirm:(p:Candidate)=>Promise<boolean>){
   const p=candidates.get(id)
   if(!p||p.expires<Date.now()||p.windowId!==windowId||p.key!==key||p.message!==message||p.pkg.digest!==digest||p.epoch!==epoch)
    throw Error('Предпросмотр устарел. Откройте его заново.')
   candidates.delete(id)
   const guard=()=>{
    work.guard();work.signal.throwIfAborted()
    if(p.epoch!==epoch||Date.now()>p.expires)throw Error('DELIVERY_PREVIEW_EXPIRED')
   }
   guard()
   if(!await confirm(p))return null
   guard()
   const token=load()
   if(!token)throw Error('Ключ GitHub отозван.')
   try{
    const live=await lookup({repo:p.destination.githubRepo,branch:p.destination.githubBranch},token,work.signal)
    guard()
    if(live.visibility!==p.visibility||live.destination.githubRepo!==p.destination.githubRepo)throw Error('DELIVERY_VERSION_CONFLICT')
    return await deliverProjectReport(p.destination,p.pkg,token,guard,work.signal,fetcher)
   }catch(e){work.guard();return mapError(e)}
  }
 }
}
