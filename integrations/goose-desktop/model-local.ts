import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {allowedToolName,serveLesson,type LessonTurn,type LocalReadLease} from './lesson-tools'
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'

type Loaded={id:string;label:string}
type Selection={url:string;model:string}
type Active=Selection&{lesson?:{key:string;scope:LessonTurn};local?:{key:string;lease:LocalReadLease};attempt:string;returned:Set<string>;requests:number;failed:boolean;seen:Set<string>;controller:AbortController}
export type ModelStatus={url:string;models:Loaded[];selected:string|null;reason:string|null}
const ports=['http://127.0.0.1:1234','http://127.0.0.1:1235']
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[\p{L}\p{N}][\p{L}\p{N}_.:/@+ -]{0,179}$/u.test(x)&&!/(?:embedding|(?:^|[-_])embed(?:[-_]|$)|^(?:github_pat_|gh[pousr]_|sk-))/i.test(x)
export function localAddress(input:string){
 const m=/^http:\/\/(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})(?:\/v1)?\/?$/.exec(input.trim())
 if(!m)throw Error('Укажите числовой локальный адрес HTTP с портом.')
 const numbers=m[1].split('.').map(Number),[a,b]=numbers,port=Number(m[2])
 if(numbers.some((v,i)=>v>255||String(v)!==m[1].split('.')[i])||port<1||port>65535||
  !(a===127||a===10||a===172&&b>=16&&b<=31||a===192&&b===168))
  throw Error('Разрешены только loopback и частные IPv4-адреса.')
 return {url:'http://'+m[1]+':'+port,external:a!==127}
}
function direct(base:string,route:string,method:'GET'|'POST',body:Buffer|undefined,signal:AbortSignal){
 // A numeric destination is fixed by the native UI. No system proxy, DNS or redirects.
 return new Promise<http.IncomingMessage>((resolve,reject)=>{
  const req=http.request(base+route,{method,signal,agent:false,headers:{
   Accept:method==='GET'?'application/json':'application/json, text/event-stream',
   ...(body?{'Content-Type':'application/json','Content-Length':body.length}:{})
  }},resolve)
  req.on('error',reject);req.end(body)
 })
}
async function collect(res:AsyncIterable<Buffer>,max:number){
 const chunks:Buffer[]=[];let size=0
 for await(const row of res){const b=Buffer.from(row);size+=b.length;if(size>max)throw Error('LM_RESPONSE_LIMIT');chunks.push(b)}
 return Buffer.concat(chunks)
}
async function loaded(url:string,signal:AbortSignal):Promise<Loaded[]>{
 const inspect=async(route:string)=>{
  const res=await direct(url,route,'GET',undefined,signal)
  if(res.statusCode===401||res.statusCode===403){res.resume();throw Error('LM Studio требует авторизацию. Проверьте локальный сервер.')}
  if([404,405,501].includes(res.statusCode??0)){res.resume();return null}
  if(res.statusCode!==200){res.resume();throw Error('LM Studio недоступна на указанном адресе.')}
  return JSON.parse((await collect(res,2_000_000)).toString('utf8'))
 }
 const latest=await inspect('/api/v1/models')
 if(latest!==null){
  if(!Array.isArray(latest?.models))throw Error('LM Studio не подтвердила состояние моделей.')
  return [...new Map<string,Loaded>(latest.models.flatMap((m:any)=>m?.type==='llm'&&Array.isArray(m.loaded_instances)?
   m.loaded_instances.flatMap((i:any)=>validId(i?.id)?[[i.id,{id:i.id,label:typeof m.display_name==='string'?m.display_name.slice(0,120):i.id}]]:[]):[])).values()]
 }
 const old=await inspect('/api/v0/models')
 if(!Array.isArray(old?.data))throw Error('Сервер не подтверждает, какие модели загружены. Нужен нативный API LM Studio.')
 return [...new Set<string>(old.data.filter((m:any)=>m?.state==='loaded'&&['llm','vlm'].includes(m.type)&&validId(m.id)).map((m:any)=>m.id))]
  .map(id=>({id,label:id}))
}
const cleanId=(x:unknown):string|null=>validId(x)?x:null
export function localModelGateway(root:string,fixture?:string,diagnostics=false){
 const file=path.join(root,'lm-studio-v1.json'),token=randomBytes(32).toString('hex')
 const lessonToken=randomBytes(32).toString('hex')
 const placeholder='dch-unselected-'+randomBytes(8).toString('hex')
 let saved:{url?:string;model?:string;manual?:boolean}={}
 try{
  const st=fs.lstatSync(file)
  if(st.isFile()&&!st.isSymbolicLink()&&st.size<1024){
   const config=JSON.parse(fs.readFileSync(file,'utf8'))
   saved={url:localAddress(config.url).url,model:cleanId(config.model)??undefined,manual:config.manual===true}
  }
 }catch{}
 const trusted=new Set<string>()
 const fixtureUrl=fixture?localAddress(fixture):undefined
 if(fixtureUrl?.external)throw Error('LM_FIXTURE_LOOPBACK_ONLY')
 let active:Active|undefined
 const save=(value:typeof saved)=>{
  const temp=file+'.'+randomBytes(6).toString('hex')+'.tmp'
  fs.writeFileSync(temp,JSON.stringify(value),{mode:0o600,flag:'wx'})
  try{fs.renameSync(temp,file)}finally{fs.rmSync(temp,{force:true})}
  saved=value
 }
 async function status():Promise<ModelStatus>{
  const candidates=saved.manual&&saved.url?[saved.url]:fixtureUrl?[fixtureUrl.url]:[...new Set([...(saved.url?[saved.url]:[]),...ports])]
  let failure='Запустите локальный сервер LM Studio и загрузите чат-модель.'
  for(const candidate of candidates){
   if(localAddress(candidate).external&&!trusted.has(candidate)){
    return {url:candidate,models:[],selected:null,reason:'Подтвердите доверие к этому адресу после запуска DCH.'}
   }
   try{
    const models=await loaded(candidate,AbortSignal.timeout(2200))
    const selected=models.some(m=>m.id===saved.model&&saved.url===candidate)?saved.model!:models.length===1?models[0].id:null
    if(models.length)return {url:candidate,models:models.slice(0,40),selected,reason:selected?null:'Выберите одну из загруженных чат-моделей.'}
    failure='Сервер доступен, но чат-модель не загружена. Загрузите её в LM Studio.'
   }catch(e){
    if(e instanceof Error&&/^(Сервер не подтверждает|LM Studio требует авторизацию)/.test(e.message))failure=e.message
   }
  }
  return {url:candidates[0]??ports[0],models:[],selected:null,reason:failure}
 }
 const reply=(res:http.ServerResponse,code:number,value:unknown)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))}
 const server=http.createServer(async(req,res)=>{
  let forwarding:Active|undefined
  try{
   const lessonMatch=/^\/dch-lesson\/([A-Za-z0-9_-]{1,120})$/.exec(req.url??'')
   if(lessonMatch){
    if(diagnostics||fixtureUrl)res.once('finish',()=>console.info('DCH16_MCP_HTTP', req.method, res.statusCode))
    const auth=Buffer.from(req.headers.authorization??''),want=Buffer.from('Bearer '+lessonToken)
    if(req.method!=='POST'||req.headers.origin!==undefined||auth.length!==want.length||!timingSafeEqual(auth,want))
     return reply(res,403,{error:'DCH_LESSON_ACCESS_DENIED'})
    const message=JSON.parse((await collect(req,240_000)).toString('utf8'))
    if((diagnostics||fixtureUrl)&&typeof message?.method==='string'){
     const method=['initialize','notifications/initialized','tools/list','tools/call'].includes(message.method)?message.method:'other'
     const scoped=active?.local?.key===lessonMatch[1]?'local_mcp':active?.lesson?.key===lessonMatch[1]?'lesson':'none'
     console.info('DCH16_MCP_METHOD',method,scoped)
    }
    const scope=active?.lesson
    const local=active?.local
    await serveLesson(req,res,scope?.key===lessonMatch[1]?scope.scope:undefined,message,fetch,local?.key===lessonMatch[1]?local.lease:undefined)
    return
   }
   if(req.method==='GET'&&req.url==='/v1/models'){
    const state=active?{models:[{id:active.model}]}:await status()
    return reply(res,200,{object:'list',data:state.models.map(x=>({id:x.id,object:'model',owned_by:'lmstudio'}))})
   }
   const turn=active
   const want=Buffer.from('Bearer '+token),got=Buffer.from(req.headers.authorization??'')
   if(req.method!=='POST'||req.url!=='/v1/chat/completions'||!turn||got.length!==want.length||!timingSafeEqual(want,got))
    return reply(res,403,{error:{message:'DCH: требуется активный подтверждённый локальный запрос.'}})
   if(turn.failed)return reply(res,409,{error:{message:'Предыдущий вызов прерван. Повторите вручную.'}})
   turn.local?.lease.guard()
   const raw=await collect(req,6_000_000),body=JSON.parse(raw.toString('utf8'))
   const fingerprint=createHash('sha256').update(raw).digest('hex')
   if(turn.seen.has(fingerprint))return reply(res,409,{error:{message:'Повтор запроса требует действия пользователя.'}})
   const provided=body?.tools
   const localNames=turn.local?.lease.source.names.map(n=>'dchlesson__local_'+n)??[]
   const invalidTools=provided!==undefined&&(!Array.isArray(provided)||provided.length>(turn.local?8:3)||
    provided.some((t:any)=>t?.type!=='function'||!(turn.local?localNames.includes(t.function?.name):allowedToolName(t.function?.name))))
   const mismatch=body?.model!==turn.model?'model':body.functions?.length?'legacy_functions':invalidTools?'tool_set':
    body.tool_choice&&body.tool_choice!=='none'&&body.tool_choice!=='auto'?'tool_choice':
    turn.requests>=(turn.lesson?7:2)?'budget':undefined
   if(mismatch){
    if(diagnostics||fixtureUrl)console.info('DCH16_REQUEST_BLOCKED',mismatch,turn.local?'local_mcp':turn.lesson?'lesson':'chat',
     turn.requests,Array.isArray(provided)?provided.length:-1)
    return reply(res,403,{error:{message:'DCH: запрос не совпадает с выбранной моделью или содержит инструменты.'}})
   }
   // A scoped request must not silently degrade into chat without the native MCP lease.
   const required=turn.lesson?(turn.lesson.scope.directory==='__out_of_scope__'
    ?['dchlesson__preview_previous_report']:['dchlesson__read_lesson','dchlesson__draft_lesson']):[]
   if([...required,...localNames].some(name=>!provided?.some((tool:any)=>tool.function.name===name))){
    if(diagnostics||fixtureUrl)console.info('DCH16_MCP_NOT_ADVERTISED',provided?.map((t:any)=>t.function.name).join(',')||'none')
    return reply(res,503,{error:{message:'DCH: инструменты для этого запроса не подключились. Изменения не внесены.'}})
   }
   const signal=AbortSignal.any([turn.controller.signal,AbortSignal.timeout(480_000)])
   // Check loaded state again immediately before generation, not merely a downloaded entry.
   if(!(await loaded(turn.url,AbortSignal.any([signal,AbortSignal.timeout(2500)]))).some(m=>m.id===turn.model))
    return reply(res,409,{error:{message:'Модель выгружена. Загрузите её в LM Studio и повторите вопрос.'}})
   signal.throwIfAborted()
   turn.seen.add(fingerprint);turn.requests++;forwarding=turn
   if(!turn.lesson&&!turn.local){delete body.tools;delete body.tool_choice}
   else if(Array.isArray(body.tools)&&turn.lesson?.scope.directory==='__out_of_scope__'){
    body.tools=body.tools.filter((t:any)=>t.function.name==='dchlesson__preview_previous_report')
    if(!body.tools.length){delete body.tools;delete body.tool_choice}
   }
   const upstream=await direct(turn.url,'/v1/chat/completions','POST',Buffer.from(JSON.stringify(body)),signal)
   res.on('close',()=>upstream.destroy())
   const code=upstream.statusCode??502
   if(code!==200){turn.failed=true;upstream.resume();return reply(res,409,{error:{message:'LM Studio отклонила запрос. Проверьте состояние модели и повторите действие.'}})}
   const type=upstream.headers['content-type']??''
   function record(raw:string){
    try{const id=cleanId(JSON.parse(raw)?.model);if(id)turn?.returned.add(id)}catch{}
   }
   if(type.includes('text/event-stream')){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'})
    let line=''
    const decoder=new TextDecoder()
    for await(const chunk of upstream){
     line+=decoder.decode(chunk,{stream:true})
     const lines=line.split('\n');line=lines.pop()??''
     if(line.length>6_000_000)throw Error('LM_STREAM_LIMIT')
     lines.filter(s=>s.startsWith('data:')).forEach(s=>record(s.slice(5).trim()))
     if(!res.write(chunk))await new Promise<void>(resolve=>{const done=()=>{res.off('drain',done);res.off('close',done);resolve()};res.once('drain',done);res.once('close',done)})
    }
    res.end()
   }else{
    const bytes=await collect(upstream,6_000_000);record(bytes.toString('utf8'))
    res.writeHead(200,{'Content-Type':'application/json'});res.end(bytes)
   }
  }catch{if(forwarding)forwarding.failed=true;if(!res.headersSent)reply(res,409,{error:{message:'Потеряно подключение к LM Studio. Повторите вручную.'}});else res.destroy()}
 })
 return {
  ready:new Promise<{host:string;placeholder:string;token:string;lessonPort:number;lessonToken:string}>((ok,fail)=>{
   server.once('error',fail);server.listen(0,'127.0.0.1',()=>{const a=server.address();if(typeof a==='object'&&a)ok({host:'http://127.0.0.1:'+a.port,placeholder,token,lessonPort:a.port,lessonToken})})
   server.unref()
  }),
  status,
  async configure(input:string,allow:(url:string)=>Promise<boolean>){
   if(active)throw Error('Дождитесь окончания ответа.')
   if(!input.trim()){const replacement={};save(replacement);return status()}
   const next=localAddress(input)
   if(next.external){
    if(!await allow(next.url))return {url:next.url,models:[],selected:null,reason:'Доверие к адресу не выдано. Данные не отправлены.'}
    trusted.add(next.url)
   }
   save({url:next.url,model:saved.url===next.url?saved.model:undefined,manual:true});return status()
  },
  async select(model:string){
   if(active)throw Error('Дождитесь окончания ответа.')
   const s=await status()
   if(!s.models.some(x=>x.id===model))throw Error('Эта чат-модель не загружена.')
   save({url:s.url,manual:saved.manual,model});return status()
  },
  async begin(attempt:string){
   if(active)throw Error('Другой локальный запрос ещё выполняется.')
   const s=await status()
   if(active)throw Error('Другой локальный запрос ещё выполняется.')
   if(!s.selected)throw Error(s.reason??'Выберите загруженную чат-модель.')
   if(!saved.manual&&saved.url!==s.url)save({url:s.url,manual:false})
   active={attempt,url:s.url,model:s.selected,returned:new Set(),requests:0,failed:false,seen:new Set(),controller:new AbortController()}
   return s.selected
  },
  assertLoopback(attempt:string){
   if(active?.attempt!==attempt||localAddress(active.url).external)throw Error('Для этого запроса используйте LM Studio на этом компьютере (127.0.0.1).')
  },
  permitLessons(attempt:string,key:string,scope:LessonTurn){
   if(active?.attempt!==attempt||active.local)throw Error('Запрос уже не активен.')
   active.lesson={key,scope}
  },
  permitLocal(attempt:string,key:string,lease:LocalReadLease){
   if(active?.attempt!==attempt||active.lesson||active.local||localAddress(active.url).external)
    throw Error('Нет подходящего локального запроса.')
   const turn=active
   turn.controller.signal.addEventListener('abort',()=>{void lease.source.close().catch(()=>undefined)},{once:true})
   turn.local={key,lease:{...lease,guard:()=>{
    if(active!==turn||turn.controller.signal.aborted)throw Error('Разрешение этого запроса закончилось.')
    lease.guard()
   }}}
  },
  finish(attempt:string){
   if(active?.attempt!==attempt)return undefined
   const turn=active;active=undefined;turn.controller.abort()
   return {requestedModel:turn.model,returnedModel:turn.returned.size===1?[...turn.returned][0]:null,modelRequests:turn.requests}
  },
  close(){active?.controller.abort();server.closeAllConnections();server.close()}
 }
}
