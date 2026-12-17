import {expect,it} from 'vitest'
import {acceptsChatChange,chooseChatMode,inspectChatMode} from './switch-chat-mode'
const modes=(currentModeId:string,...ids:string[])=>({modes:{currentModeId,availableModes:ids.map(id=>({id}))}})
const config=(currentValue:string)=>({configOptions:[{id:'mode',category:'mode',type:'select',currentValue,options:[{value:'approve'},{value:'chat'}]}]})
it('accepts only positive Chat Only evidence in legacy and config response shapes',()=>{
 expect(chooseChatMode(modes('chat','approve'))).toBe('active')
 expect(chooseChatMode(config('chat'))).toBe('active')
 expect(chooseChatMode(modes('approve','approve','chat'))).toBe('session/set_mode')
 expect(chooseChatMode(config('approve'))).toBe('session/set_config_option')
 expect(()=>acceptsChatChange('session/set_mode',{})).not.toThrow()
 expect(()=>acceptsChatChange('session/set_config_option',config('chat'))).not.toThrow()
 expect(()=>acceptsChatChange('session/set_config_option',{})).toThrow()
})
it('blocks unsupported, conflicting or unconfirmed states without returning private identifiers',()=>{
 expect(()=>chooseChatMode(modes('approve','approve','auto','smart_approve'))).toThrow()
 expect(()=>chooseChatMode({...modes('chat'),...config('approve')})).toThrow()
 expect(()=>acceptsChatChange('session/set_mode',modes('approve'))).toThrow()
 expect(()=>acceptsChatChange('session/set_config_option',config('approve'))).toThrow()
 expect(JSON.stringify(inspectChatMode(modes('private ID','hidden','chat')))).not.toContain('private ID')
 expect(JSON.stringify(inspectChatMode(modes('private ID','hidden','chat')))).not.toContain('hidden')
})
