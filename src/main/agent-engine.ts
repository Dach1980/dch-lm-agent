import { spawn } from 'node:child_process'
import { StringDecoder } from 'node:string_decoder'
import path from 'node:path'
export type Engine = 'goose'|'codex'
export function engineLaunch(engine: Engine, executable: string) {
 if(!path.isAbsolute(executable)||!['goose','codex'].includes(engine)) throw Error('Нужен абсолютный путь к исполняемому файлу')
 return { executable, args:engine==='goose'?['acp']:['app-server'] }
}
export function initializeRequest(engine:Engine) {
 return engine==='goose'
 ? {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:1,clientCapabilities:{},clientInfo:{name:'dch-lm-agent',version:'4.0.0-alpha.3.1'}}}
 : {id:1,method:'initialize',params:{clientInfo:{name:'dch-lm-agent',title:'DCH LM Agent',version:'4.0.0-alpha.3.1'},capabilities:{experimentalApi:false}}}
}
export function parseHandshake(line:string) {
 const m=JSON.parse(line)
 if(m.id!==1||typeof m.method==='string')return null
 if(m.error)throw Error('Движок отклонил initialize')
 if(!m.result||typeof m.result!=='object'||Array.isArray(m.result))throw Error('Некорректный initialize response')
 return m.result as Record<string,unknown>
}
/** Probe only. Never sends prompts, opens sessions, enables tools or approves agent requests. */
export async function probeEngine(engine:Engine,executable:string,cwd:string,signal:AbortSignal):Promise<string> {
 const spec=engineLaunch(engine,executable)
 if(signal.aborted)throw Error('Остановлено')
 return new Promise((resolve,reject)=>{
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','LANG'].includes(k.toUpperCase())))
  const child=spawn(spec.executable,spec.args,{cwd,env,windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']})
  const decoder=new StringDecoder('utf8')
  let buffer='',done=false
  const finish=(error?:Error,result?:string)=>{
   if(done)return; done=true;clearTimeout(timer);signal.removeEventListener('abort',abort)
   child.stdin.destroy();child.stdout.destroy();child.stderr.destroy();child.kill()
   if(error)reject(error);else resolve(result!)
  }
  const abort=()=>finish(Error('Остановлено'))
  const timer=setTimeout(()=>finish(Error('Таймаут initialize')),10000)
  signal.addEventListener('abort',abort,{once:true})
  child.on('error',()=>finish(Error('Не удалось запустить движок')))
  child.on('close',()=>finish(Error('Движок завершился до initialize')))
  child.stdin.on('error',()=>finish(Error('Ошибка канала движка')))
  child.stderr.resume()
  child.stdout.on('data',(chunk:Buffer)=>{
   buffer+=decoder.write(chunk)
   if(buffer.length>100000)return finish(Error('Ответ движка превышает лимит'))
   let index:number
   while((index=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,index).trim();buffer=buffer.slice(index+1)
    if(!line)continue
    try{
     const m=JSON.parse(line)
     if(typeof m.method==='string'&&m.id!==undefined)return finish(Error('Неожиданный запрос движка: отклонён'))
     const result=parseHandshake(line)
     if(result){
      const summary=JSON.stringify({engine,protocol:result.protocolVersion??null,server:result.agentInfo??result.serverInfo??null,capabilities:result.agentCapabilities??result.capabilities??null})
      return finish(undefined,summary)
     }
    }catch{return finish(Error('Некорректный ответ протокола'))}
   }
  })
  child.stdin.write(JSON.stringify(initializeRequest(engine))+'\n')
 })
}
