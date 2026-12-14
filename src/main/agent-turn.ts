import {spawn} from 'node:child_process'
import {engineLaunch, initializeRequest, type Engine} from './agent-engine'

export const reviewUrl='http://127.0.0.1:3786/mcp'

// Each call owns its process. Never replay a different provider's history.
export function agentTurn(engine:Engine,exe:string,cwd:string,text:string,review:boolean,signal:AbortSignal):Promise<string>{
  const spec=engineLaunch(engine,exe)
  const goose=engine==='goose'
  if(review&&!goose)throw Error('DCH MCP доступен для Goose')
  return new Promise((resolve,reject)=>{
    if(signal.aborted)return reject(Error('Остановлено'))
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>
      ['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','LANG','COMSPEC','PATHEXT','PROGRAMDATA'].includes(k.toUpperCase())))
    const child=spawn(spec.executable,spec.args,{cwd,env,windowsHide:true,shell:false})
    let done=false, pending=1, session='', buffer='', answer='', delta='', total=0
    const finish=(reason?:string)=>{
      if(done)return
      done=true
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      child.stdin.destroy()
      child.stdout.destroy()
      child.stderr.destroy()
      child.kill()
      const result=(answer||delta).trim()
      if(reason||!result) reject(Error(reason||'Движок не вернул текст'))
      else resolve(result)
    }
    const cancel=()=>finish('Остановлено')
    const timer=setTimeout(()=>finish('Превышено время ожидания движка (12 мин)'),720000)
    signal.addEventListener('abort',cancel,{once:true})
    child.once('error',()=>finish('Не удалось запустить '+engine))
    child.once('close',code=>finish('Движок закрыл канал, код '+code))
    child.stdin.on('error',()=>finish('Ошибка записи в канал'))
    child.stdout.on('error',()=>finish('Ошибка чтения канала'))
    child.stderr.resume()
    const send=(msg:object)=>child.stdin.write(JSON.stringify(goose?{jsonrpc:'2.0',...msg}:msg)+'\n')
    function receive(line:string){
      const {id,method,params:p,result:r,error}=JSON.parse(line)
      if(method && id!=null){
        if(method==='session/request_permission')send({id,result:{outcome:{outcome:'cancelled'}}})
        else send({id,error:{code:-32601,message:'Client action disabled'}})
        return
      }
      if(method){
        if(!session||pending<3)return
        if(goose){
          if(method==='session/update'&&p.sessionId===session&&p.update.sessionUpdate==='agent_message_chunk'&&p.update.content.type==='text')
            answer+=p.update.content.text
        }else if(p?.threadId===session){
          if(method==='item/agentMessage/delta')delta+=p.delta
          if(method==='item/completed'&&p.item.type==='agentMessage')answer+=p.item.text+'\n'
          if(method==='turn/completed')finish(p.turn.status==='completed'?undefined:'Codex: '+(p.turn.error?.message||p.turn.status))
        }
        return
      }
      if(id!==pending)return
      if(error)return finish(engine+': '+String(error.message||error.code).slice(0,600))
      if(id===1){
        if(goose&&r.protocolVersion!==1)return finish('Нужен ACP 1')
        if(review&&!r.agentCapabilities?.mcpCapabilities?.http)return finish('Goose не объявил поддержку MCP HTTP. Отключите DCH MCP или обновите Goose.')
        pending=2
        if(!goose)send({method:'initialized',params:{}})
        send(goose?{id:2,method:'session/new',params:{cwd,mcpServers:review?[{type:'http',name:'dch',url:reviewUrl,headers:[]}]:[]}}:
          {id:2,method:'thread/start',params:{cwd,ephemeral:true,approvalPolicy:'never',sandbox:'read-only'}})
      }else if(id===2){
        session=goose?r.sessionId:r.thread.id
        if(!session||typeof session!=='string')return finish('Нет ID сессии')
        pending=3
        send(goose?{id:3,method:'session/prompt',params:{sessionId:session,prompt:[{type:'text',text}]}}:
          {id:3,method:'turn/start',params:{threadId:session,input:[{type:'text',text,text_elements:[]}]}})
      }else if(id===3){
        if(goose)finish(r.stopReason==='end_turn'?undefined:'Goose: '+r.stopReason)
        else pending=4
      }
    }
    child.stdout.setEncoding('utf8')
    child.stdout.on('data',(s:string)=>{
      total+=s.length
      if(total>8000000)return finish('Слишком большой ответ движка')
      const lines=(buffer+s).split('\n')
      buffer=lines.pop()!
      for(const line of lines){
        if(done)return
        if(line.trim())try{receive(line)}catch{return finish('Некорректный ответ '+engine)}
      }
    })
    send(initializeRequest(engine))
  })
}
