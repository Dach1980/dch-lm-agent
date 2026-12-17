import {afterEach,expect,it,vi} from 'vitest'
import {EventEmitter} from 'node:events'
import {PassThrough,Writable} from 'node:stream'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {agentTurn} from './agent-turn'
import {ledger,queue,reserveSwitchAttempt} from './switch'

const childProcess=vi.hoisted(()=>({spawn:vi.fn()}))
vi.mock('node:child_process',()=>childProcess)
const dirs:string[]=[]
afterEach(()=>{childProcess.spawn.mockReset();for(const d of dirs.splice(0))fs.rmSync(d,{recursive:true,force:true})})
type Scenario='spawn-error'|'auto'|'ok'|'disconnect'
function mockACP(mode:Scenario,events:string[]){
 childProcess.spawn.mockImplementation(()=>{
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill:()=>true})
  const respond=(message:object)=>child.stdout.write(JSON.stringify(message)+'\n')
  const stdin=new Writable({write(bytes,_encoding,complete){
   const {id,method}=JSON.parse(String(bytes))
   complete()
   queueMicrotask(()=>{
    if(child.stdout.destroyed)return
    if(method==='initialize'){
     events.push('initialize')
     if(mode==='spawn-error')child.emit('error',Error('launch failed'))
     else respond({id,result:{protocolVersion:1}})
    }else if(method==='session/new'){
     events.push('session/new')
     respond({id,result:{sessionId:'same',modes:{currentModeId:mode==='auto'?'auto':'chat'}}})
    }else if(method==='session/prompt'){
     events.push('prompt')
     if(mode==='disconnect'){child.emit('close',1);return}
     respond({method:'session/update',params:{sessionId:'same',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'ok'}}}})
     respond({id,result:{stopReason:'end_turn'}})
    }
   })
  }})
  return Object.assign(child,{stdin})
 })
}
function setup(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dch-connect-boundary-'))
 dirs.push(dir)
 const target={githubRepo:'owner/repo',githubBranch:'work'}
 const row=queue([{path:'docs/audit/tasks/TEST.md',type:'blob',sha:'a'.repeat(40)}])[0]
 const store=ledger(dir,target),events:string[]=[]
 let writes=0
 const run=(mode:Scenario,conflict=false,ctrl=new AbortController(),state=store)=>{
  mockACP(mode,events)
  const fetcher:typeof fetch=async(_,options)=>{
   expect(options?.method).toBe('PUT')
   writes++;events.push('PUT')
   expect(state.usage().count).toBe(0)
   if(conflict)return new Response('',{status:422})
   return Response.json({content:{path:row.claim},commit:{sha:'b'.repeat(40)}},{status:201})
  }
  return agentTurn('goose',path.join(dir,'goose.exe'),dir,'input',false,ctrl.signal,{
   localTextOnly:{host:'http://127.0.0.1:1234',model:'local',apiKey:'local'},
   beforePrompt:async signal=>{
    await reserveSwitchAttempt(target,'',row,state,5,signal,()=>events.push('guard'),()=>{},fetcher)
    events.push('marked')
   }
  })
 }
 return {dir,store,events,run,writes:()=>writes,reopen:()=>ledger(dir,target),id:row.id}
}
it.each(['spawn-error','auto'] as const)('rejects %s before reservation; the same version can run afterwards',async mode=>{
 const t=setup()
 await expect(t.run(mode)).rejects.toThrow()
 expect(t.writes()).toBe(0);expect(t.store.usage().count).toBe(0)
 expect(t.store.state(t.id)).toBe('')
 expect(t.events).not.toContain('prompt')
 t.events.length=0
 await expect(t.run('ok')).resolves.toBe('ok')
 expect(t.events).toEqual(['initialize','session/new','guard','PUT','guard','marked','prompt'])
 expect(t.writes()).toBe(1);expect(t.store.usage().count).toBe(1)
})
it('handles a second-machine reservation conflict without prompt or local charge',async()=>{
 const t=setup()
 await expect(t.run('ok',true)).rejects.toThrow('422')
 expect(t.events).toEqual(['initialize','session/new','guard','PUT'])
 expect(t.writes()).toBe(1);expect(t.store.usage().count).toBe(0)
})
it('never regenerates after a disconnect past the prompt, including restart',async()=>{
 const t=setup()
 await expect(t.run('disconnect')).rejects.toThrow('закрыл канал')
 expect(t.events.filter(x=>x==='prompt')).toHaveLength(1)
 const restored=t.reopen()
 expect(restored.state(t.id)).toBe('Попытка зарегистрирована')
 expect(restored.usage().count).toBe(1)
 await expect(t.run('ok',false,new AbortController(),restored)).rejects.toThrow('Повторный запуск')
 expect(t.events.filter(x=>x==='prompt')).toHaveLength(1)
 expect(t.writes()).toBe(1)
})
it('does not open a session, write or send for an already cancelled run',async()=>{
 const t=setup(),ctrl=new AbortController()
 ctrl.abort()
 await expect(t.run('ok',false,ctrl)).rejects.toThrow('Остановлено')
 expect(t.events).toEqual([])
 expect(t.writes()).toBe(0);expect(t.store.usage().count).toBe(0)
})
it('reports an actual AbortSignal deadline without spawning or reserving',async()=>{
 const signal=AbortSignal.timeout(1)
 await new Promise<void>(resolve=>signal.addEventListener('abort',()=>resolve(),{once:true}))
 await expect(agentTurn('goose',path.resolve('goose.exe'),process.cwd(),'input',false,signal,{
  localTextOnly:{host:'http://127.0.0.1:1234',model:'fixture',apiKey:'fixture'}
 })).rejects.toMatchObject({code:'ACP_DEADLINE'})
 expect(childProcess.spawn).not.toHaveBeenCalled()
})
