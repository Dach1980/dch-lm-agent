import http from 'node:http'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'

// Remote tools are out of scope. An explicitly trusted local server still runs
// over its own OS permissions, not inside a DCH sandbox. Only its zero-input
// read tools can be exposed; no prompt, local files or model arguments go out.
export function localReadMcpUrl(input:string){
 const match=/^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})(\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+){0,7})$/.exec(input)
 if(!match||Number(match[1])>65535||input.length>160)
  throw Error('Укажите адрес запущенного локального MCP: http://127.0.0.1:порт/mcp.')
 return new URL(input)
}

const namePattern=/^[A-Za-z][A-Za-z0-9_-]{0,47}$/
const maxBytes=48_000
export async function connectLocalReadMcp(endpoint:string,allowed:readonly string[],lifetime:AbortSignal){
 const url=localReadMcpUrl(endpoint)
 if(!allowed.length||allowed.length>8||new Set(allowed).size!==allowed.length||allowed.some(name=>!namePattern.test(name)))
  throw Error('Выберите от одного до восьми уникальных имён инструментов.')
 const signal=AbortSignal.any([lifetime,AbortSignal.timeout(90_000)])
 signal.throwIfAborted()
 const client=new Client({name:'dch-local-read',version:'0.1.0'})
 const transport=new StreamableHTTPClientTransport(url,{fetch:async(target,req)=>{
  if(String(target)!==url.href)throw Error('MCP URL не совпадает с разрешённым.')
  if(req?.method==='GET')return new Response(null,{status:405}) // no background SSE or server requests
  if(req?.method!=='POST'||typeof req.body!=='string'||Buffer.byteLength(req.body)>4096)
   throw Error('Запрос MCP не разрешён.')
  const command:unknown=JSON.parse(req.body)
  if(!command||Array.isArray(command)||typeof command!=='object'||!('method' in command)||
   !['initialize','notifications/initialized','tools/list','tools/call','notifications/cancelled'].includes(String(command.method)))
   throw Error('Метод MCP не разрешён.')
  if(command.method==='tools/call'){
   const params='params' in command?command.params:null
   if(!params||typeof params!=='object'||!('name' in params)||typeof params.name!=='string'||!allowed.includes(params.name)||
    ('arguments' in params&&JSON.stringify(params.arguments)!=='{}'))
    throw Error('Инструмент или его аргументы не разрешены.')
  }
  const h=new Headers(req.headers)
  const headers:Record<string,string>={accept:'application/json, text/event-stream','content-type':'application/json','content-length':String(Buffer.byteLength(req.body))}
  for(const name of ['mcp-protocol-version','mcp-session-id']){
   const value=h.get(name)
   if(value&&/^[A-Za-z0-9_.-]{1,128}$/.test(value))headers[name]=value
  }
  const callSignal=AbortSignal.any([signal,AbortSignal.timeout(6500),...(req.signal?[req.signal]:[])])
  const body=req.body
  const response=await new Promise<http.IncomingMessage>((resolve,reject)=>{
   const out=http.request(url,{method:'POST',agent:false,signal:callSignal,headers},resolve)
   out.on('error',reject);out.end(body)
  })
  const status=response.statusCode??502
  if(status!==200&&status!==202){response.destroy();throw Error('Локальный MCP не подтвердил запрос. HTTP '+status+'.')}
  if(status===202){response.resume();return new Response(null,{status})}
  if(!/^application\/json(?:;|$)/i.test(String(response.headers['content-type']??''))){
   response.destroy();throw Error('Требуется синхронный ответ MCP в JSON.')
  }
  const resultHeaders:Record<string,string>={'content-type':'application/json'}
  const id=response.headers['mcp-session-id']
  if(typeof id==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(id))resultHeaders['mcp-session-id']=id
  const chunks:Buffer[]=[];let size=0
  for await(const chunk of response){
   const b=Buffer.from(chunk);size+=b.length
   if(size>maxBytes){response.destroy();throw Error('Ответ MCP слишком велик.')}
   chunks.push(b)
  }
  callSignal.throwIfAborted()
  return new Response(Buffer.concat(chunks).toString('utf8'),{status,headers:resultHeaders})
 },reconnectionOptions:{maxReconnectionDelay:0,initialReconnectionDelay:0,reconnectionDelayGrowFactor:1,maxRetries:0}})
 try{
  await client.connect(transport)
  const result=await client.listTools(undefined,{signal,timeout:6500})
  if(result.nextCursor||result.tools.length>32)throw Error('Локальный MCP объявил слишком много инструментов.')
  const names=allowed.filter(name=>{
   const matches=result.tools.filter(row=>row.name===name)
   if(matches.length!==1)return false
   const t=matches[0]
   // An MCP hint is a declaration, not a sandbox. User consent for this
   // exact local server/tool is required independently of these checks.
   return t.annotations?.readOnlyHint===true&&t.annotations.destructiveHint===false&&t.annotations.openWorldHint===false&&
    t.inputSchema.type==='object'&&Object.keys(t.inputSchema.properties??{}).length===0&&
    !t.inputSchema.required?.length&&t.inputSchema.additionalProperties===false
  })
  if(names.length!==allowed.length)throw Error('Не каждый инструмент подтвердил схему чтения без аргументов.')
  let used=false
  const close=()=>client.close()
  signal.addEventListener('abort',()=>{void close().catch(()=>undefined)},{once:true})
  return {names,close,async read(name:string){
   signal.throwIfAborted()
   if(used||!names.includes(name))throw Error('В этом запросе разрешён один подтверждённый вызов MCP.')
   used=true // No automatic repeat, even if the outcome is unknown.
   const r=await client.callTool({name,arguments:{}},undefined,{signal,timeout:6500})
   signal.throwIfAborted()
   if(r.isError||!Array.isArray(r.content)||r.content.length<1||r.content.length>8||
    r.content.some(x=>x.type!=='text'||typeof x.text!=='string'))throw Error('MCP не вернул допустимый текст.')
   return r.content.map(x=>String(x.type==='text'?x.text:'')).join('\n').slice(0,12_000)
  }}
 }catch(e){await client.close();throw e}
}
