import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {z} from 'zod'
import {collectEvidence,grantPublic,type EvidenceBundle,type PublicGrant} from './evidence'
import {projectStore} from '../../src/main/project-search'
import type {ProjectContext} from '../../src/shared/project-context'

const oid=z.string().regex(/^[a-f0-9]{40}$/)
const grantSchema=z.object({repo:z.string().max(140),branch:z.string().max(180),revision:oid,tree:oid}).strict()
const argsSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('public'),url:z.string().url().max(640),directory:z.string().max(380).optional(),pin:grantSchema.optional()}).strict(),
 z.object({kind:z.literal('local'),home:z.string().max(3000),id:z.string().uuid()}).strict()
])
type Scope=z.infer<typeof argsSchema>
const goalSchema=z.string().trim().min(1).max(2400)
// Exactly one fixed-scope read per process, not advertised to the model.
async function serve(){
 const scope=argsSchema.parse(JSON.parse(process.argv[3]))
 if(process.argv.length!==4)throw Error('MCP_SCOPE_INVALID')
 const server=new McpServer({name:'dch-project-evidence',version:'0.2.0'})
 let used=false
 server.registerTool('read_approved_project', {
  description:'Read one desktop-approved source; no shell, arbitrary URLs, or source modification.',
  inputSchema:z.object({goal:goalSchema}).strict(),annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:scope.kind==='public',idempotentHint:true}
 },async({goal},{signal:requestSignal})=>{
  if(used)return {isError:true,content:[{type:'text',text:'Разрешён только один запрос чтения.'}]}
  used=true
  try{
   const signal=AbortSignal.any([requestSignal,AbortSignal.timeout(60000)])
   let data:unknown
   if(scope.kind==='local'){
    const projects=projectStore(scope.home,()=>'')
    const selected=projects.list().find(p=>p.id===scope.id)
    if(selected?.kind!=='folder'&&selected?.kind!=='file')throw Error('Нет разрешения на папку.')
    data=await projects.search(scope.id,goal,false,signal,false)
   }else{
    const grant=scope.pin??grantSchema.parse(await grantPublic(scope.url,signal))
    const bundle=await collectEvidence(grant,goal,signal,fetch,scope.directory===undefined?undefined:{directory:scope.directory})
    data={grant,bundle}
   }
   return {content:[{type:'text' as const,text:JSON.stringify(data)}]}
  }catch(e){
   return {isError:true,content:[{type:'text' as const,text:scope.kind==='local'?'Не удалось прочитать разрешённую папку.':e instanceof Error?e.message:'Источник недоступен.'}]}
  }
 })
 await server.connect(new StdioServerTransport())
}
async function requestRead(node:string,bundle:string,scope:Scope,goal:string,signal?:AbortSignal):Promise<unknown>{
 const client=new Client({name:'dch-desktop',version:'0.2.0'})
 const proxy=scope.kind==='public'?Object.fromEntries(['HTTPS_PROXY','HTTP_PROXY','NO_PROXY','https_proxy','http_proxy','no_proxy','NODE_EXTRA_CA_CERTS'].flatMap(k=>process.env[k]?[[k,process.env[k]!]]:[])):{}
 const transport=new StdioClientTransport({command:node,args:[...(Object.keys(proxy).length?['--use-env-proxy']:[]),bundle,'--stdio',JSON.stringify(argsSchema.parse(scope))],stderr:'ignore',env:proxy})
 try{
  signal?.throwIfAborted()
  await client.connect(transport,{timeout:10000})
  const response=await client.callTool({name:'read_approved_project',arguments:{goal:goalSchema.parse(goal)}},undefined,{timeout:65000,signal})
  const content=response.content as {type:string;text?:string}[]
  if(!Array.isArray(content)||content.length!==1||content[0].type!=='text'||!content[0].text||
    content[0].text.length>64000)throw Error('Некорректный ответ инструмента чтения.')
  if(response.isError)throw Error(content[0].text)
  return JSON.parse(content[0].text)
 }finally{await client.close()}
}
export async function brokerRead(node:string,bundle:string,url:string,goal:string,pin?:PublicGrant,directory?:string,signal?:AbortSignal){
 const data=await requestRead(node,bundle,{kind:'public',url,pin,directory},goal,signal) as {grant:unknown;bundle:EvidenceBundle}
 return {grant:grantSchema.parse(data.grant),bundle:data.bundle}
}
export async function brokerLocal(node:string,bundle:string,home:string,id:string,goal:string,signal?:AbortSignal){
 return await requestRead(node,bundle,{kind:'local',home,id},goal,signal) as ProjectContext
}
if(process.argv[2]==='--stdio')void serve().catch(()=>{process.exitCode=1})
