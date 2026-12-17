import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {agentTurn} from '../src/main/agent-turn'
import {desktopFailure} from '../src/main/switch-failure'
import type {ChatEvidence} from '../src/main/switch-chat-mode'

export async function chatProbe(args:string[]){
 const exe=args[0]??path.join(os.homedir(),'.local','bin',process.platform==='win32'?'goose.exe':'goose')
 if(args.length>1||!path.isAbsolute(exe))return {status:'BLOCKED',reason:'ACP_GOOSE_PATH_INVALID'}
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'dch-chat-probe-'))
 let agentVersion:string|undefined,advertised:ChatEvidence|undefined,confirmation:ChatEvidence|undefined
 try{
  await agentTurn('goose',exe,home,'',false,AbortSignal.timeout(35000),{
   probeHome:home,onAgentVersion:value=>{agentVersion=value},onChatEvidence:value=>{if(advertised)confirmation=value;else advertised=value},
   localTextOnly:{host:'http://127.0.0.1:9',model:'dch-probe-no-model',apiKey:'dch-probe-no-key'}
  })
  return {status:'CHAT_CONFIRMED',agentVersion,advertised,confirmation,promptSent:false}
 }catch(e){
  return {...desktopFailure(e),agentVersion,advertised,confirmation,promptSent:false}
 }finally{try{fs.rmSync(home,{recursive:true,force:true,maxRetries:3,retryDelay:100})}catch{/* The scratch home has only synthetic configuration. */}}
}
