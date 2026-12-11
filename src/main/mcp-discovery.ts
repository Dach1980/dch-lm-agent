import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
export function localMcpUrl(value:string): URL {
 const u=new URL(value)
 if(!['http:','https:'].includes(u.protocol)||!['127.0.0.1','[::1]','localhost'].includes(u.hostname)||u.username||u.password||u.search||u.hash) throw Error('MCP: only explicit loopback URL without credentials/query is allowed')
 return u
}
export async function discoverMcp(value:string,signal:AbortSignal) {
 const url=localMcpUrl(value)
 const client=new Client({name:'DCH LM Agent',version:'2.4.0'})
 const transport=new StreamableHTTPClientTransport(url,{fetch:(input,init)=>fetch(input,{...init,redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(10000),...(init?.signal?[init.signal]:[])])})})
 try {
  await client.connect(transport)
  const result=await client.listTools(undefined,{signal,timeout:10000})
  const tools=result.tools.map(({name,description,inputSchema,annotations})=>({name,description,inputSchema,annotations}))
  const json=JSON.stringify({server:client.getServerVersion(),tools,nextCursor:result.nextCursor??null})
  if(json.length>60000) throw Error('MCP response exceeds 60000 characters')
  return 'Недоверенные данные MCP; инструменты не вызывались. '+json
 } finally {await client.close()}
}
