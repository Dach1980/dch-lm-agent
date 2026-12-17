import {chooseChatMode,acceptsChatChange,inspectChatMode,type ModeMethod,type ChatEvidence} from './switch-chat-mode'
import {SwitchFailure,type SwitchReason} from './switch-failure'
import {reviewPermissions,type Approve} from './review-permission'
import {gooseTextEnvironment,type LocalTextOnly} from './switch-local'
import {spawn} from 'node:child_process'
import {engineLaunch, initializeRequest, type Engine} from './agent-engine'

export const reviewUrl='http://127.0.0.1:3786/mcp'

type Notify=(message:string)=>void
type Options={probeHome?:string;onChatEvidence?:(value:ChatEvidence)=>void;onAgentVersion?:(value:string)=>void;onUsage?:(usage:unknown)=>void,onLimit?:(fragment:string)=>void,approve?:Approve, key?:string, notify?:Notify, url?:string, localTextOnly?:LocalTextOnly, beforePrompt?:(signal:AbortSignal)=>Promise<void>}
type Live={key:string,close:()=>void,ask:(text:string,signal:AbortSignal,notify:Notify)=>Promise<string>}
let live:Live|undefined
export function endSession(){live?.close();live=undefined}
function acpAbort(signal:AbortSignal){
 return signal.reason?.name==='TimeoutError'
  ?new SwitchFailure('ACP_DEADLINE','Остановлено: истёк заданный срок ACP')
  :new SwitchFailure('OPERATOR_CANCELLED','Остановлено')
}


export function agentTurn(engine:Engine,exe:string,cwd:string,text:string,review:boolean,signal:AbortSignal,options:Options={}):Promise<string>{
  const spec=engineLaunch(engine,exe)
  const goose=engine==='goose'
  if(review&&!goose)throw Error('DCH MCP доступен для Goose')
  if(options.localTextOnly&&(!goose||review))throw Error('Режим без инструментов поддерживается только в обычном Goose ACP')
  if(options.probeHome&&(!options.localTextOnly||options.beforePrompt))throw Error('Недопустимый режим диагностики ACP')
  if(options.beforePrompt&&!options.localTextOnly)throw Error('Граница отправки разрешена только для Switch Chat Only')
  const key=goose&&!review&&!options.localTextOnly?options.key:undefined
  let notify=options.notify||(()=>{})
  if(key&&live?.key===key)return live.ask(text,signal,notify)
  endSession()
  notify('Запуск · '+engine)
  return new Promise((resolve,reject)=>{
    if(signal.aborted)return reject(acpAbort(signal))
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>
      ['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','LANG','COMSPEC','PATHEXT','PROGRAMDATA'].includes(k.toUpperCase())))
    if(options.probeHome)Object.assign(env,{HOME:options.probeHome,USERPROFILE:options.probeHome,
      APPDATA:options.probeHome,LOCALAPPDATA:options.probeHome,XDG_CONFIG_HOME:options.probeHome,
      XDG_DATA_HOME:options.probeHome,XDG_STATE_HOME:options.probeHome,XDG_CACHE_HOME:options.probeHome,
      GOOSE_PATH_ROOT:options.probeHome})
    let child:ReturnType<typeof spawn>
    try{child=spawn(spec.executable,spec.args,{cwd,env:options.localTextOnly?{...env,...gooseTextEnvironment(options.localTextOnly)}:env,windowsHide:true,shell:false,stdio:'pipe'})}
    catch{return reject(new SwitchFailure('ACP_SPAWN_FAILED','Не удалось запустить '+engine))}
    if(!child.stdin||!child.stdout||!child.stderr){child.kill();return reject(new SwitchFailure('ACP_CHANNEL_READ_FAILED','Нет каналов ACP'))}
    const stdin=child.stdin,stdout=child.stdout,stderr=child.stderr
    let done=false, pending=1, session='', buffer='', answer='', delta='', total=0
    let waiting=true
    let modeRequest:ModeMethod|undefined,modeTimer:ReturnType<typeof setTimeout>|undefined
    const handoff=new AbortController()
    let idle:ReturnType<typeof setTimeout>|undefined
    const close=()=>{
      if(done)return
      done=true
      handoff.abort()
      if(live?.close===close)live=undefined
      clearTimeout(idle)
      clearTimeout(modeTimer)
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      stdin.destroy();stdout.destroy();stderr.destroy();child.kill()
    }
    const titles=new Map<string,string>()
    const finish=(reason?:string,code:SwitchReason='ACP_TURN_FAILED',typed?:SwitchFailure)=>{
      if(done)return
      const result=(answer||delta).trim()
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      if(!waiting){close();return}
      waiting=false
      if(goose&&reason==='Goose: max_tokens'){
        close()
        notify('Достигнут лимит токенов · ответ не завершён')
        if(options.onLimit){options.onLimit(result);return resolve(result)}
        if(!result)return reject(Error('Goose исчерпал лимит токенов до получения текста. Сократите объём проверки.'))
        return resolve('**НЕ ЗАВЕРШЕНО · max_tokens. Частичный текст, итоговый вердикт недействителен.**\n\n'+result+'\n\n**Конец фрагмента · проверка не завершена.**')
      }
      if(reason||!result){close();reject(typed??new SwitchFailure(reason?code:'ACP_EMPTY_RESULT',reason||'Движок не вернул текст'));return}
      if(key){
        idle=setTimeout(close,15*60*1000)
        live={key,close,ask:(next,nextSignal,listener)=>new Promise<string>((ok,fail)=>{
          if(done||waiting||nextSignal.aborted)return fail(Error('Сессия недоступна'))
          clearTimeout(idle)
          live=undefined;waiting=true;resolve=ok;reject=fail;signal=nextSignal;notify=listener
          total=0;answer='';delta='';pending++
          timer=deadline()
          signal.addEventListener('abort',cancel,{once:true})
          notify('Goose · продолжение сессии')
          send({id:pending,method:'session/prompt',params:{sessionId:session,prompt:[{type:'text',text:next}]}})
        })}
      }else close()
      resolve(result)
    }
    const cancel=()=>{const failure=acpAbort(signal);finish(failure.message,failure.code,failure)}
    const deadline=()=>setTimeout(()=>finish('Превышено время ожидания движка (12 мин)','ACP_DEADLINE'),720000)
    let timer=deadline()
    signal.addEventListener('abort',cancel,{once:true})
    let spawned=false
    child.once('spawn',()=>{spawned=true})
    child.once('error',()=>finish(spawned?'Ошибка процесса ACP':'Не удалось запустить '+engine,spawned?'ACP_PROCESS_CLOSED':'ACP_SPAWN_FAILED'))
    child.once('close',code=>finish('Движок закрыл канал, код '+code,'ACP_PROCESS_CLOSED'))
    stdin.on('error',()=>finish('Ошибка записи в канал','ACP_CHANNEL_WRITE_FAILED'))
    stdout.on('error',()=>finish('Ошибка чтения канала','ACP_CHANNEL_READ_FAILED'))
    stderr.resume()
    const send=(msg:object)=>stdin.write(JSON.stringify(goose?{jsonrpc:'2.0',...msg}:msg)+'\n')
    const permissions=reviewPermissions(
      ()=>goose&&review&&options.url&&waiting&&!done&&!signal.aborted&&pending>=3?session:'',
      options.approve,msg=>notify(msg))
    function ready(){
      if(options.probeHome){queueMicrotask(()=>{if(!done){close();resolve('CHAT_CONFIRMED')}});return}
        const prompt=()=>{
          if(done)return
          if(signal.aborted||handoff.signal.aborted)return cancel()
          if(!stdin.writable)return finish('ACP закрыл канал до отправки','ACP_CHANNEL_WRITE_FAILED')
          notify('Отправка запроса')
          pending=3
          send(goose?{id:3,method:'session/prompt',params:{sessionId:session,prompt:[{type:'text',text}]}}:
            {id:3,method:'turn/start',params:{threadId:session,input:[{type:'text',text,text_elements:[]}]}})
        }
        if(!options.beforePrompt){queueMicrotask(prompt);return}
        // Prepare and send within this one ACP session. Ignore duplicate handshake responses.
        pending=0
        if(signal.aborted)return cancel()
        if(!stdin.writable)return finish('ACP не готов к отправке','ACP_CHANNEL_WRITE_FAILED')
        const before=options.beforePrompt
        const sendSignal=AbortSignal.any([signal,handoff.signal])
        void Promise.resolve().then(()=>{sendSignal.throwIfAborted();return before(sendSignal)}).then(prompt)
          .catch(error=>{
            if(error instanceof SwitchFailure)return finish(error.message,error.code,error)
            if(sendSignal.aborted)return cancel()
            return finish('Не удалось подготовить резерв','RESERVATION_PRECHECK_FAILED')
          })
    }
    function receive(line:string){
      const {id,method,params:p,result:r,error}=JSON.parse(line)
      if(method && id!=null){
        if(options.localTextOnly&&method==='session/request_permission'){
          send({id,result:{outcome:{outcome:'cancelled'}}})
          return finish('Goose запросил инструмент; выполнение остановлено','ACP_CHAT_VIOLATION')
        }
        if(method==='session/request_permission')permissions.request(p,outcome=>{if(!done)send({id,result:{outcome}})})
        else send({id,error:{code:-32601,message:'Client action disabled'}})
        return
      }
      if(method){
        if(!waiting||!session)return
        if(goose){
          if(method!=='session/update'||p.sessionId!==session)return
          const u=p.update
          if(options.localTextOnly&&(['tool_call','tool_call_update'].includes(u.sessionUpdate)||(u.sessionUpdate==='current_mode_update'&&u.currentModeId!=='chat')))
            return finish('Goose вышел за пределы Chat Only; выполнение остановлено','ACP_CHAT_VIOLATION')
          if(options.localTextOnly&&u.sessionUpdate==='config_option_update'){
            const mode=inspectChatMode(u)
            if(mode.conflict||mode.current!==undefined&&mode.current!=='chat')
              return finish('Goose сообщил смену режима; выполнение остановлено','ACP_CHAT_VIOLATION')
          }
          if(pending<3||pending===90)return
          if(review&&u.sessionUpdate==='tool_call')permissions.remember(u.toolCallId,u.title)
          if(u.sessionUpdate==='agent_message_chunk'&&u.content.type==='text'){
            if(!answer)notify('Формирование ответа')
            answer+=u.content.text
          }
          if(u.sessionUpdate==='tool_call'&&u.title&&titles.size<500)titles.set(u.toolCallId,String(u.title).slice(0,100))
          if(['tool_call','tool_call_update'].includes(u.sessionUpdate))
            notify('Инструмент · '+String(u.title||titles.get(u.toolCallId)||u.kind||u.toolCallId).slice(0,100)+' · '+(u.status||'вызов'))
          if(u.sessionUpdate==='plan')notify('План · этапов '+u.entries.length)
        }else if(pending>=3&&p?.threadId===session){
          if(method==='item/started'&&p.item.type!=='reasoning')notify('Codex · '+p.item.type)
          if(method==='item/agentMessage/delta')delta+=p.delta
          if(method==='item/completed'&&p.item.type==='agentMessage')answer+=p.item.text+'\n'
          if(method==='turn/completed')finish(p.turn.status==='completed'?undefined:'Codex: '+(p.turn.error?.message||p.turn.status))
        }
        return
      }
      if(id!==pending)return
      if(goose&&id===3&&options.localTextOnly&&r&&typeof r==='object')options.onUsage?.(r.usage)
      if(error)return finish(options.localTextOnly?'Goose отклонил запрос ACP':engine+': '+String(error.message||error.code).slice(0,600),
        pending===1?'ACP_INITIALIZE_FAILED':pending===2?'ACP_SESSION_NEW_FAILED':pending===90?'ACP_CHAT_REJECTED':'ACP_TURN_FAILED')
      if(!r||typeof r!=='object')return finish('ACP не вернул объект результата',pending===1?'ACP_INITIALIZE_FAILED':pending===2?'ACP_SESSION_NEW_FAILED':pending===90?'ACP_CHAT_NOT_CONFIRMED':'ACP_PROTOCOL_INVALID')
      if(id===1){
        const agentVersion=r.agentInfo?.version
        if(options.onAgentVersion&&typeof agentVersion==='string'&&/^v?\d{1,5}\.\d{1,5}\.\d{1,5}(?:-(?:alpha|beta|rc)[.\d]{0,10})?$/.test(agentVersion))options.onAgentVersion(agentVersion)
        if(goose&&r.protocolVersion!==1)return finish('Нужен ACP 1','ACP_VERSION_UNSUPPORTED')
        if(review&&!r.agentCapabilities?.mcpCapabilities?.http)return finish('Goose не объявил поддержку MCP HTTP. Отключите DCH MCP или обновите Goose.')
        notify('Создание сессии')
        pending=2
        if(!goose)send({method:'initialized',params:{}})
        send(goose?{id:2,method:'session/new',params:{cwd,mcpServers:review?[{type:'http',name:'dch',url:options.url||reviewUrl,headers:[]}]:[]}}:
          {id:2,method:'thread/start',params:{cwd,ephemeral:true,approvalPolicy:'never',sandbox:'read-only'}})
      }else if(id===2){
        session=goose?r.sessionId:r.thread.id
        if(!session||typeof session!=='string')return finish('Нет ID сессии','ACP_SESSION_NEW_FAILED')
        if(!options.localTextOnly){ready();return}
        options.onChatEvidence?.(inspectChatMode(r).evidence)
        try{
          const selected=chooseChatMode(r)
          if(selected==='active'){ready();return}
          modeRequest=selected
          pending=90
          modeTimer=setTimeout(()=>finish('Goose не подтвердил смену режима вовремя','ACP_CHAT_TIMEOUT'),10000)
          send({id:90,method:selected,params:selected==='session/set_mode'?{sessionId:session,modeId:'chat'}:
            {sessionId:session,configId:'mode',value:'chat'}})
        }catch(e){if(e instanceof SwitchFailure)return finish(e.message,e.code,e);throw e}
      }else if(id===90&&modeRequest){
        clearTimeout(modeTimer)
        try{
          acceptsChatChange(modeRequest,r)
          const m=inspectChatMode(r)
          if(m.evidence.modes||m.evidence.configOptions)options.onChatEvidence?.(m.evidence)
          modeRequest=undefined
          ready()
        }catch(e){if(e instanceof SwitchFailure)return finish(e.message,e.code,e);throw e}
      }else if(id>=3){
        if(goose)finish(r.stopReason==='end_turn'?undefined:'Goose: '+r.stopReason)
        else pending=4
      }
    }
    stdout.setEncoding('utf8')
    stdout.on('data',(s:string)=>{
      total+=s.length
      if(total>8000000)return finish('Слишком большой ответ движка')
      const lines=(buffer+s).split('\n')
      buffer=lines.pop()!
      for(const line of lines){
        if(done)return
        if(line.trim())try{receive(line)}catch{return finish('Некорректный ответ '+engine,'ACP_PROTOCOL_INVALID')}
      }
    })
    send(initializeRequest(engine))
  })
}
