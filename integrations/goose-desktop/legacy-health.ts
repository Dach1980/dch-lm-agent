import {app} from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import {serveLocal,instance,type Build} from '../../src/shared/dch-connect02-ipc'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

export async function legacyHealth(resources:string,sha:string){
 const pair=path.join(resources,'legacy-dch-agent')
 const meta=path.join(pair,'dch-mcp.bundle.json')
 const st=fs.lstatSync(meta)
 if(!st.isFile()||st.isSymbolicLink()||st.size>512)throw Error('DCH_CONNECT_MANIFEST')
 const build:Build=JSON.parse(fs.readFileSync(meta,'utf8'))
 if(build.sha!==sha||typeof build.version!=='string')throw Error('DCH_CONNECT_BUILD')
 let closing=false;const id=instance()
 const running=await serveLocal(pair,build,op=>op==='dch_health'?
  {status:'CONNECTED',version:build.version,sha:build.sha,instanceId:id,capabilities:['dch_health'],product:'DCH Local 15'}:
  {status:'BLOCKED',reason:'LEGACY_OPERATION_NOT_MIGRATED'})
 app.once('before-quit',()=>{closing=true;running.close()})
 return async()=>{
  if(closing)throw Error('DCH_CONNECT_CLOSED')
  const client=new Client({name:'dch-local-verification',version:'1.0.0'})
  const transport=new StdioClientTransport({command:path.join(resources,'dch-node.exe'),args:[path.join(pair,'dch-mcp.cjs')],stderr:'ignore'})
  try{
   await client.connect(transport,{timeout:10_000})
   const list=await client.listTools()
   if(!list.tools.some(tool=>tool.name==='dch_health'))throw Error('DCH_HEALTH_MISSING')
   const response=await client.callTool({name:'dch_health',arguments:{}},undefined,{timeout:10_000})
   const result=response.structuredContent as Record<string,unknown>|undefined
   if(response.isError||result?.status!=='CONNECTED'||result.sha!==sha||result.instanceId!==id)throw Error('DCH_HEALTH_INVALID')
   return {handshake:true,health:true,sha}
  }finally{await client.close()}
 }
}
