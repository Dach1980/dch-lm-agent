import {SwitchFailure} from './switch-failure'

const allowed=new Set(['chat','auto','approve','smart_approve','ask','code'])
type Envelope={modes?:unknown;configOptions?:unknown}
export type ChatEvidence={modes:boolean;configOptions:boolean;legacyCurrent?:string;configCurrent?:string;offered:string[]}
const record=(x:unknown):Record<string,unknown>|undefined=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:undefined
const values=(x:unknown,key:string):string[]=>Array.isArray(x)?x.flatMap(item=>{
 const obj=record(item),v=obj?.[key]
 if(typeof v==='string'&&allowed.has(v))return [v]
 return key==='value'&&Array.isArray(obj?.options)?obj.options.flatMap(y=>{
  const z=record(y)?.value
  return typeof z==='string'&&allowed.has(z)?[z]:[]
 }):[]
}):[]
const identifier=(v:unknown)=>typeof v==='string'?(allowed.has(v)?v:'unknown'):undefined

export function inspectChatMode(input:Envelope){
 const modes=record(input.modes)
 const config=Array.isArray(input.configOptions)?input.configOptions.map(record).filter(x=>x?.category==='mode'||(x?.id==='mode'&&x?.type==='select')):[]
 const mode=config.length===1&&config[0]?.id==='mode'&&config[0]?.type==='select'?config[0]:undefined
 const legacyCurrent=identifier(modes?.currentModeId), configCurrent=identifier(mode?.currentValue)
 const legacyOffered=values(modes?.availableModes,'id'), configOffered=values(mode?.options,'value')
 const evidence:ChatEvidence={modes:input.modes!=null,configOptions:input.configOptions!=null,legacyCurrent,configCurrent,
  offered:[...new Set([...legacyOffered,...configOffered])].sort()}
 const conflict=config.length>1||(config.length===1&&!mode)||
  (legacyCurrent!==undefined&&configCurrent!==undefined&&legacyCurrent!==configCurrent)
 return {evidence,conflict,legacyOffered,configOffered,current:legacyCurrent??configCurrent}
}

export type ModeMethod='session/set_mode'|'session/set_config_option'
export function chooseChatMode(input:Envelope):ModeMethod|'active'{
 const m=inspectChatMode(input)
 if(m.conflict)throw new SwitchFailure('ACP_CHAT_CONFLICT','Goose сообщил противоречивый режим; материалы не переданы.')
 if(m.current==='chat')return 'active'
 if(m.legacyOffered.includes('chat'))return 'session/set_mode'
 if(m.configOffered.includes('chat'))return 'session/set_config_option'
 throw new SwitchFailure('ACP_CHAT_UNSUPPORTED','Goose не объявил Chat Only; материалы не переданы.')
}

export function acceptsChatChange(method:ModeMethod,input:Envelope){
 const m=inspectChatMode(input)
 if(m.conflict||m.current!==undefined&&m.current!=='chat')
  throw new SwitchFailure('ACP_CHAT_CONFLICT','Ответ Goose не подтверждает Chat Only.')
 if(method==='session/set_config_option'){
  if(m.evidence.configCurrent!=='chat')throw new SwitchFailure('ACP_CHAT_NOT_CONFIRMED','Нет подтверждения Chat Only в настройках сеанса.')
 }else if(Object.keys(input).some(k=>!['_meta','modes','configOptions'].includes(k))||
   ((m.evidence.modes||m.evidence.configOptions)&&m.current!=='chat'))
  throw new SwitchFailure('ACP_CHAT_NOT_CONFIRMED','Некорректный ответ о смене режима.')
 // ACP session/set_mode returns an empty object on success; the same session and request ID were checked by the client.
}
