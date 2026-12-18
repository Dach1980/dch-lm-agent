import {localDraftSchema,type LocalDraft} from './local-job'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import {execFileSync} from 'node:child_process'
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'

export const operations=['dch_health','dch_selftest','dch_run_demo','dch_status','dch_result','dch_list_jobs','dch_run_job','dch_create_job'] as const
export type Operation=typeof operations[number]
export type Reply=Record<string,unknown>
export type Build={version:string;sha:string}
type Lease={instanceId:string;token:string}
const fullSha=/^[a-f0-9]{40}$/
const keyPattern=/^[a-f0-9]{64}$/
const idPattern=/^[a-f0-9]{32}$/
const maxBytes=24576
export const maxToolOutput=2000
export type JobSelection={jobId:string;revision:string}
const mac=(token:string,body:string)=>createHmac('sha256',Buffer.from(token,'hex')).update(body).digest('hex')
const validMac=(a:unknown,b:string)=>typeof a==='string'&&keyPattern.test(a)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))
export const instance=()=>randomBytes(16).toString('hex')
const windows=()=>process.platform==='win32'
function location(pair:string,build:Build){
 if(!fullSha.test(build.sha))throw Error('Invalid build identity')
 const base=fs.realpathSync(pair)
 const id=createHash('sha256').update((windows()?base.toLowerCase():base)+'\0'+build.sha).digest('hex').slice(0,20)
 const parent=windows()?process.env.LOCALAPPDATA:path.join(os.homedir(),'.local','share')
 if(!parent||!path.isAbsolute(parent))throw Error('Missing user data directory')
 return path.join(parent,'dch-mcp-'+id)
}
export function socketPath(dir:string){
 // One listener per canonical pair AND user data directory, even if Electron's lock fails.
 return windows()?'\\\\.\\pipe\\dch-connect02-'+createHash('sha256').update(dir.toLowerCase()).digest('hex').slice(0,40):path.join(dir,'live.sock')
}
function ensurePrivate(dir:string,write:boolean){
 let created=false
 if(write){
  if(!windows())fs.mkdirSync(path.dirname(dir),{recursive:true,mode:0o700})
  try{fs.mkdirSync(dir,{mode:0o700});created=true}
  catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e}
 }
 const st=fs.lstatSync(dir)
 if(!st.isDirectory()||st.isSymbolicLink())throw Error('Invalid IPC directory')
 if(!windows()){
  if(st.uid!==process.getuid?.()||(st.mode&0o077)!==0)throw Error('Unsafe IPC directory')
  return
 }
 const root=process.env.SystemRoot
 if(!root||!path.isAbsolute(root))throw Error('Missing SystemRoot')
 // A dedicated directory is owner-only before any lease is written. No secrets in arguments.
 const snippet=`
 $ErrorActionPreference='Stop'
 $d=$env:DCH_CONNECT_ACL_DIR
 $stage='identity'
 try {
   $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
   $stage='reparse'
   if([IO.File]::GetAttributes($d) -band [IO.FileAttributes]::ReparsePoint){throw 'reparse'}
   $stage='initial_owner'
   $existing=[IO.Directory]::GetAccessControl($d)
   if($existing.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value -and $env:DCH_CONNECT_ACL_NEW -ne '1'){throw 'owner'}
   ${write?`$stage='write_dacl'
   $acl=[Security.AccessControl.DirectorySecurity]::new()
   $acl.SetOwner($sid)
   $acl.SetAccessRuleProtection($true,$false)
   $inherit=[Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [Security.AccessControl.InheritanceFlags]::ObjectInherit
   $rule=[Security.AccessControl.FileSystemAccessRule]::new(
      $sid,[Security.AccessControl.FileSystemRights]::FullControl,$inherit,
      [Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow)
   $acl.AddAccessRule($rule)
   [IO.Directory]::SetAccessControl($d,$acl)`:''}
   $stage='verify_owner'
   $acl=[IO.Directory]::GetAccessControl($d)
   if($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value){throw 'owner'}
   $stage='verify_dacl'
   if(-not $acl.AreAccessRulesProtected){throw 'inheritance'}
   $rules=$acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
   if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $sid.Value -or
      $rules[0].AccessControlType -ne [Security.AccessControl.AccessControlType]::Allow -or
      ($rules[0].FileSystemRights -band [Security.AccessControl.FileSystemRights]::FullControl) -ne [Security.AccessControl.FileSystemRights]::FullControl){throw 'access'}
 } catch { [Console]::Error.WriteLine('DCH_ACL_'+$stage+' '+$_.Exception.GetType().Name); exit 5 }
 `
 try{
  execFileSync(path.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe'),
   ['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(snippet,'utf16le').toString('base64')],
   {env:{...process.env,DCH_CONNECT_ACL_DIR:dir,DCH_CONNECT_ACL_NEW:created?'1':'0'},windowsHide:true,stdio:['ignore','ignore','pipe'],timeout:8000})
 }catch(e){
  const msg=String((e as {stderr?:unknown}).stderr??'').match(/DCH_ACL_[a-z_]+ [A-Za-z0-9]+/)
  throw Error(msg?.[0]??'DCH_ACL_CHECK_FAILED')
 }

}
function serverLease(dir:string):Lease|null{
 try{
  ensurePrivate(dir,false)
  const file=path.join(dir,'endpoint.json'), st=fs.lstatSync(file)
  if(st.isSymbolicLink()||!st.isFile()||st.size>512)return null
  const v=JSON.parse(fs.readFileSync(file,'utf8'))
  return idPattern.test(v?.instanceId)&&keyPattern.test(v?.token)?v:null
 }catch{return null}
}
function frame(sock:net.Socket,callback:(data:string)=>void, timeout=6000){
 let data='',done=false
 sock.setEncoding('utf8').setTimeout(timeout)
 sock.on('timeout',()=>sock.destroy())
 sock.on('data',chunk=>{
  if(done)return sock.destroy()
  data+=chunk
  if(Buffer.byteLength(data)>maxBytes)return sock.destroy()
  const i=data.indexOf('\n')
  if(i>=0){done=true;if(i!==data.length-1)return sock.destroy();callback(data.slice(0,i))}
 })
}
export async function serveLocal(pair:string,build:Build,dispatch:(op:Operation,runId?:string,selection?:JobSelection,draft?:LocalDraft)=>Promise<Reply>|Reply){
 const dir=location(pair,build)
 ensurePrivate(dir,true)
 const lease={instanceId:instance(),token:randomBytes(32).toString('hex')}
 const endpoint=socketPath(dir)
 const nonces=new Set<string>(), connections=new Set<net.Socket>()
 let closed=false
 const server=net.createServer(sock=>{
  if(closed||connections.size>=12)return sock.destroy()
  connections.add(sock)
  sock.on('error',()=>{})
  sock.once('close',()=>connections.delete(sock))
  frame(sock,txt=>{
   let m
   try{m=JSON.parse(txt)}catch{return sock.destroy()}
   if(!m||typeof m.body!=='string'||!validMac(m.auth,mac(lease.token,m.body)))return sock.destroy()
   let r
   try{r=JSON.parse(m.body)}catch{return sock.destroy()}
   if(!r||!idPattern.test(r.nonce)||r.sha!==build.sha||r.instanceId!==lease.instanceId||
     !operations.includes(r.op)||nonces.has(r.nonce)||nonces.size>=16384||
     (['dch_status','dch_result'].includes(r.op)?!idPattern.test(r.runId):r.runId!==undefined)||
     (r.op==='dch_run_job'?typeof r.jobId!=='string'||!keyPattern.test(r.jobId)||typeof r.revision!=='string'||!fullSha.test(r.revision):r.jobId!==undefined||r.revision!==undefined)||
     (r.op==='dch_create_job'?!localDraftSchema.safeParse(r.draft).success:r.draft!==undefined)||
     Object.keys(r).some(k=>!['draft','nonce','sha','instanceId','op','runId','jobId','revision'].includes(k)))return sock.destroy()
   nonces.add(r.nonce)
   void Promise.resolve().then(()=>dispatch(r.op,r.runId,r.op==='dch_run_job'?{jobId:r.jobId,revision:r.revision}:undefined,r.draft)).catch(()=>({status:'FAILED',reason:'LOCAL_CHECK_FAILED'})).then(result=>{
    const body=JSON.stringify({nonce:r.nonce,instanceId:lease.instanceId,result})
    if(JSON.stringify(result).length>maxToolOutput||Buffer.byteLength(body)>12000)return sock.destroy()
    if(!closed)sock.end(JSON.stringify({body,auth:mac(lease.token,body)})+'\n')
   })
  })
 })
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(endpoint,resolve)})
 server.on('error',()=>{})
 const leaseFile=path.join(dir,'endpoint.json'), temp=path.join(dir,lease.instanceId+'.tmp')
 const close=()=>{
  if(closed)return
  closed=true
  try{if(JSON.parse(fs.readFileSync(leaseFile,'utf8')).instanceId===lease.instanceId)fs.unlinkSync(leaseFile)}catch{}
  for(const sock of connections)sock.destroy()
  server.close()
 }
 try{fs.writeFileSync(temp,JSON.stringify(lease),{flag:'wx',mode:0o600});fs.renameSync(temp,leaseFile)}
 catch(e){close();try{fs.unlinkSync(temp)}catch{};throw e}
 return {instanceId:lease.instanceId,close}
}
export async function callLocal(pair:string,build:Build,op:Operation,runId?:string,signal?:AbortSignal,selection?:JobSelection,draft?:LocalDraft):Promise<Reply>{
 const disconnected={status:'DISCONNECTED',reason:'NO_MATCHING_LIVE_APP'}
 if(signal?.aborted)return {status:'CANCELLED'}
 let dir:string
 try{dir=location(pair,build)}catch{return disconnected}
 const lease=serverLease(dir)
 if(!lease)return disconnected
 const nonce=instance(),body=JSON.stringify({nonce,sha:build.sha,instanceId:lease.instanceId,op,runId,draft,jobId:selection?.jobId,revision:selection?.revision})
 const wire=JSON.stringify({body,auth:mac(lease.token,body)})+'\n'
 if(Buffer.byteLength(wire,'utf8')>maxBytes)return {status:'BLOCKED',reason:'INPUT_LIMIT'}
 return new Promise(resolve=>{
  let settled=false
  const sock=net.createConnection(socketPath(dir))
  const finish=(r:Reply)=>{if(settled)return;settled=true;signal?.removeEventListener('abort',cancel);sock.destroy();resolve(r)}
  const cancel=()=>finish({status:'CANCELLED'})
  signal?.addEventListener('abort',cancel,{once:true})
  if(signal?.aborted)return cancel()
  sock.on('error',()=>finish(disconnected))
  sock.on('close',()=>finish(disconnected))
  sock.once('connect',()=>sock.write(wire))
  frame(sock,txt=>{
   try{
    const m=JSON.parse(txt)
    if(typeof m?.body!=='string'||!validMac(m.auth,mac(lease.token,m.body)))return finish(disconnected)
    const r=JSON.parse(m.body)
    if(r?.nonce!==nonce||r.instanceId!==lease.instanceId||!r.result||typeof r.result!=='object')return finish(disconnected)
    return finish(r.result)
   }catch{return finish(disconnected)}
  },op==='dch_list_jobs'?15000:6000)
 })
}
