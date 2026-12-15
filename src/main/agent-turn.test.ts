import {it,expect,afterEach} from 'vitest'
import {agentTurn} from './agent-turn'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
const dirs:string[]=[]
afterEach(()=>{for(const d of dirs.splice(0))fs.rmSync(d,{recursive:true,force:true})})
function run(engine:'goose'|'codex',reply:string,review=false,signal=AbortSignal.timeout(6000),options={}){
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'dch38-'))
 dirs.push(cwd)
 const exe=path.join(cwd,'mock')
 fs.writeFileSync(exe,'#!/usr/bin/env node\n'+`
 const send=m=>console.log(JSON.stringify(m))
 require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const {id,method,params:p,result}=JSON.parse(line)
 if(id===1)send({id,result:{protocolVersion:1,agentCapabilities:{mcpCapabilities:{http:true}}}})
 else {${reply}}
 })`,{mode:0o700})
 return agentTurn(engine,exe,cwd,'Проверка',review,signal,options)
}
const test=it.skipIf(process.platform==='win32')
test('ACP HTTP, deny permission, assemble text without thought chunks',async()=>{
 expect(await run('goose',`
 if(method==='session/new'&&p.mcpServers[0].url==='http://127.0.0.1:3786/mcp')send({id,result:{sessionId:'a'}})
 if(method==='session/prompt'&&p.prompt[0].text==='Проверка')send({id:42,method:'session/request_permission'})
 if(id===42&&result.outcome.outcome==='cancelled'){
 for(const [sessionUpdate,text] of [['agent_thought_chunk','skip'],['agent_message_chunk','о'],['agent_message_chunk','к']])
 send({method:'session/update',params:{sessionId:'a',update:{sessionUpdate,content:{type:'text',text}}}})
 send({id:3,result:{stopReason:'end_turn'}})
 }`,true)).toBe('ок')
})
test('Codex read only and no duplicate streamed text',async()=>{
 expect(await run('codex',`
 if(method==='thread/start'&&p.sandbox==='read-only'&&p.approvalPolicy==='never')send({id,result:{thread:{id:'b'}}})
 if(method==='turn/start'&&p.threadId==='b'){
 send({id,result:{}})
 send({method:'item/agentMessage/delta',params:{threadId:'b',delta:'ok'}})
 send({method:'item/completed',params:{threadId:'b',item:{type:'agentMessage',text:'ok'}}})
 send({method:'turn/completed',params:{threadId:'b',turn:{status:'completed'}}})
 }`)).toBe('ok')
})
test('abort pending call',async()=>{
 await expect(run('goose','',false,AbortSignal.timeout(100))).rejects.toThrow('Остановлено')
})
test('reject RPC failure',async()=>{
 await expect(run('goose',"send({id,error:{message:'unavailable'}})")).rejects.toThrow('unavailable')
})

import {endSession} from './agent-turn'
test('keep the same ACP conversation, report tool calls and reset between chats',async()=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'dch39-'))
 dirs.push(cwd)
 const exe=path.join(cwd,'goose')
 fs.writeFileSync(exe,'#!/usr/bin/env node\n'+`
 let n=0
 const send=m=>console.log(JSON.stringify(m))
 require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const {id,method,params:p}=JSON.parse(line)
 if(method==='initialize')send({id,result:{protocolVersion:1}})
 if(method==='session/new')send({id,result:{sessionId:'a'}})
 if(method==='session/prompt'&&p.sessionId==='a'){
 send({method:'session/update',params:{sessionId:'a',update:{sessionUpdate:'tool_call',title:'dch_status',rawInput:'SECRET'}}})
 send({method:'session/update',params:{sessionId:'a',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:p.prompt[0].text+(++n)}}}})
 send({id,result:{stopReason:'end_turn'}})
 }
 })`,{mode:0o700})
 const events:string[]=[]
 const ask=(key:string)=>agentTurn('goose',exe,cwd,key,false,AbortSignal.timeout(4000),{key,notify:v=>events.push(v)})
 try{
   expect(await ask('chat1')).toBe('chat11')
   expect(await ask('chat1')).toBe('chat12')
   expect(await ask('chat2')).toBe('chat21')
   expect(events.join()).toContain('dch_status')
   expect(events.join()).not.toContain('SECRET')
 }finally{endSession()}
})

test('Goose review queues three permissions with different option IDs',async()=>{
 const names:string[]=[]
 let busy=false
 const result=await run('goose',`
 if(method==='session/new')send({id,result:{sessionId:'a'}})
 if(method==='session/prompt')for(const [i,t] of ['status','draft','evidence'].entries()){
   const toolCallId='t'+i,title='dch: dch '+t
   send({method:'session/update',params:{sessionId:'a',update:{sessionUpdate:'tool_call',toolCallId,title}}})
   send({id:40+i,method:'session/request_permission',params:{sessionId:'a',toolCall:{toolCallId,title:i?title:undefined},options:[{kind:'allow_always',optionId:'all'},{kind:'allow_once',optionId:'ok'+i}]}})
 }
 if(id>=40){
   const o=result.outcome
   const correct=id===41?o.outcome==='cancelled':o.outcome==='selected'&&o.optionId==='ok'+(id-40)
   send({method:'session/update',params:{sessionId:'a',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:correct?String(id):'bad'}}}})
   if(id===42)send({id:3,result:{stopReason:'end_turn'}})
 }`,true,undefined,{url:'http://127.0.0.1:3786/mcp',approve:async(name:string)=>{
   names.push(busy?'overlap':name)
   busy=true
   await new Promise(resolve=>setTimeout(resolve,10))
   busy=false
   return name!=='dch_draft'
 }})
 expect(result).toBe('404142')
 expect(names).toEqual(['dch_status','dch_draft','dch_evidence'])
})

test('partial Goose answer is marked incomplete and thought chunks stay private',async()=>{
 const answer=await run('goose',`
 if(method==='session/new')send({id,result:{sessionId:'s'}})
 if(method==='session/prompt'){
   for(const [sessionUpdate,text] of [['agent_thought_chunk','SECRET'],['agent_message_chunk','Текст']])
    send({method:'session/update',params:{sessionId:'s',update:{sessionUpdate,content:{type:'text',text}}}})
   send({id,result:{stopReason:'max_tokens'}})
 }`,true)
 expect(answer).toContain('НЕ ЗАВЕРШЕНО')
 expect(answer).toContain('Текст')
 expect(answer).not.toContain('SECRET')
})
test('no text on exhaustion cannot count as success',async()=>{
 await expect(run('goose',`
 if(method==='session/new')send({id,result:{sessionId:'s'}})
 if(method==='session/prompt')send({id,result:{stopReason:'max_tokens'}})
 `,true)).rejects.toThrow('до получения текста')
})

test('planner receives the raw fragment and max_tokens signal',async()=>{
 let saved=''
 const text=await run('goose',`
 if(method==='session/new')send({id,result:{sessionId:'s'}})
 if(method==='session/prompt'){
   send({method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'часть'}}}})
   send({id,result:{stopReason:'max_tokens'}})
 }`,false,undefined,{onLimit:(s:string)=>{saved=s}})
 expect([saved,text]).toEqual(['часть','часть'])
})
