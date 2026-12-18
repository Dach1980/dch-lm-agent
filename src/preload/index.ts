import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { PlanCard, ReportRef, Attachment, Chat, ChatMeta, Delta, Message, Settings, ShellInfo, StreamResult, ToolChunk } from '../shared/types'

const inv = <T>(ch: string, ...a: unknown[]) => ipcRenderer.invoke(ch, ...a) as Promise<T>
const api = {
  project11:(profile:string,action:string,value?:unknown)=>inv<unknown>('project11',profile,action,value),
  localJob:(profile:string,action:string,value?:unknown)=>inv<unknown>('local-job',profile,action,value),
  onLocalJob:(cb:()=>void)=>ipcRenderer.on('local-job:update',()=>cb()),
  switchQueue:(profile:string,action:string,id="")=>inv<import("../shared/switch").Listing|string>("switch:queue",profile,action,id),
  onAgentStep:(cb:(id:string,label:string)=>void)=>{ipcRenderer.on('engine:step',(_e,id,label)=>cb(id,label))},
  resetEngine:()=>ipcRenderer.send('engine:reset'),
  report:(profile:string,ref:ReportRef,action:'view'|'save'|'publish')=>inv<string>('mission:report',profile,ref,action),
  missions:(profile:string)=>inv<Array<{scope:string,id:string,goal:string,plan:string[],done:number,finished:boolean,files:string[]}>>('mission:list',profile),
  agentTurn:(id:string,profile:string,engine:string,text:string,review:boolean,chat:string,task:string,resume='',withFiles=false)=>inv<string|PlanCard>('engine:turn',id,profile,engine,text,review,chat,task,resume,withFiles),
  queueSnapshot:(key:string,data?:string):string|null=>{
    const r=ipcRenderer.sendSync('queue:snapshot',key,data)
    if(r.error)throw Error(r.error)
    return r.value
  },
  grant:(folder:string)=>inv<boolean>('queue:grant',folder),
  modelWindow:(model:string)=>inv<number|undefined>('lm:window',model),
  resources:(processes=false)=>inv<string>('center:resources',processes),
  profile:()=>inv<string>("profile:current"), switchProfile:(id:string)=>inv<void>("profile:switch",id), folder:(create:boolean)=>inv<string>("profile:folder",create),
  catalog:()=>inv<{path:string,sha:string}[]>("tasks:catalog"), sources:(rows:{path:string,sha:string}[],folder="")=>inv<string[]>("tasks:sources",rows,folder),
  probeEngine: (engine:'goose'|'codex') => inv<string>('engine:probe',engine),
  getSettings: () => inv<Settings>('settings:get'),
  setSettings: (s: Settings) => inv<void>('settings:set', s),
  github: { openReport:(url:string)=>inv<void>('github:open-report',url), setToken: (t:string)=>inv<void>('github:token:set',t), status:()=>inv<boolean>('github:token:status'), clear:()=>inv<void>('github:token:clear') },
  pickDir: () => inv<string | null>('dir:pick'),
  detect: () => inv<string | null>('lm:detect'),
  models: () => inv<{ ok: true; models: string[] } | { ok: false; error: string }>('lm:models'),
  stream: (p: { id: string; messages: Message[]; withTools: boolean; stageModel?:string; fields?:string[]|'review'; stageLimit?:number;windowSize?:number;autoFolder?:string;simple?:boolean;chatId?:string }) => inv<StreamResult>('chat:stream', p),
  abort: (id: string) => ipcRenderer.send('chat:abort', id),
  pathOf: (f: File) => webUtils.getPathForFile(f),
  reveal: (p: string) => inv<void>('shell:reveal', p),
  exportChat: (id: string) => inv<boolean>('chat:export', id),
  attach: {
    pick: () => inv<string[]>('attach:pick'),
    read: (p: string) => inv<Attachment>('attach:read', p),
    onPaths: (cb: (p: string[]) => void) => { ipcRenderer.on('attach:paths', (_e, p: string[]) => cb(p)) }
  },
  explorer: { status: () => inv<boolean>('menu:status'), set: (on: boolean) => inv<boolean>('menu:set', on) },
  shells: () => inv<ShellInfo>('shells:info'),
  allowChatWorkspace:(chatId:string)=>inv<boolean>('chat:workspace',chatId),
  runTool: (p: { id: string; name: string; args: string }) => inv<string>('tool:run', p),
  onToolChunk: (cb: (d: ToolChunk) => void) => { ipcRenderer.on('tool:chunk', (_e, d: ToolChunk) => cb(d)) },
  onDelta: (cb: (d: Delta) => void) => { ipcRenderer.on('chat:delta', (_e, d: Delta) => cb(d)) },
  chats: {
    list: () => inv<ChatMeta[]>('chats:list'),
    get: (id: string) => inv<Chat>('chats:get', id),
    save: (c: Chat) => inv<void>('chats:save', c),
    remove: (id: string) => inv<void>('chats:delete', id)
  }
}
contextBridge.exposeInMainWorld('api', api)
export type Api = typeof api
