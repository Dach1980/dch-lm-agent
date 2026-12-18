import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {z} from 'zod'
import {collectEvidence,grantPublic,type EvidenceBundle} from './evidence'

const oid=z.string().regex(/^[a-f0-9]{40}$/)
const grantSchema=z.object({repo:z.string().max(140),branch:z.string().max(180),revision:oid,tree:oid}).strict()
const goalSchema=z.string().trim().min(1).max(2400)
const urlSchema=z.string().trim().min(1).max(640)
const hints={readOnlyHint:true,destructiveHint:false,openWorldHint:true,idempotentHint:true}

// The broker is spawned by the native UI on demand. One tool and one immutable
// scope per process; never expose this command, the grant, or write tools to the model.
async function serve(){
 const url=urlSchema.parse(process.argv[3]),goal=goalSchema.parse(process.argv[4])
 if(process.argv.length!==5)throw Error('MCP_SCOPE_INVALID')
 const server=new McpServer({name:'dch-project-evidence',version:'0.1.0'})
 let used=false
 server.registerTool('read_approved_project', {
  description:'Read the one repository already approved by the desktop user. Read-only, no shell, arbitrary URLs or output writes.',
  inputSchema:z.object({}).strict(),annotations:hints
 },async(_args,{signal:requestSignal})=>{
  if(used)return {isError:true,content:[{type:'text',text:'Разрешён только один запрос чтения.'}]}
  used=true
  try{
   const signal=AbortSignal.any([requestSignal,AbortSignal.timeout(60000)])
   const grant=grantSchema.parse(await grantPublic(url,signal))
   const data=await collectEvidence(grant,goal,signal)
   return {content:[{type:'text' as const,text:JSON.stringify(data)}]}
  }catch(e){
   return {isError:true,content:[{type:'text' as const,text:e instanceof Error?e.message:'Источник недоступен.'}]}
  }
 })
 await server.connect(new StdioServerTransport())
}
export async function brokerRead(node:string,bundle:string,url:string,goal:string):Promise<EvidenceBundle>{
 const client=new Client({name:'dch-desktop',version:'0.1.0'})
 const proxy=Object.fromEntries(['HTTPS_PROXY','HTTP_PROXY','NO_PROXY','https_proxy','http_proxy','no_proxy','NODE_EXTRA_CA_CERTS'].flatMap(k=>process.env[k]?[[k,process.env[k]!]]:[]))
 const transport=new StdioClientTransport({command:node,args:[...(Object.keys(proxy).length?['--use-env-proxy']:[]),bundle,'--stdio',urlSchema.parse(url),goalSchema.parse(goal)],stderr:'ignore',env:proxy})
 try{
  await client.connect(transport,{timeout:10000})
  const response=await client.callTool({name:'read_approved_project',arguments:{}},undefined,{timeout:65000})
  const content=response.content as {type:string;text?:string}[]
  if(!Array.isArray(content)||content.length!==1||content[0].type!=='text'||!content[0].text||
    content[0].text.length>64000)throw Error('Некорректный ответ инструмента чтения.')
  if(response.isError)throw Error(content[0].text)
  return JSON.parse(content[0].text) as EvidenceBundle
 }finally{await client.close()}
}
if(process.argv[2]==='--stdio')void serve().catch(()=>{process.exitCode=1})
