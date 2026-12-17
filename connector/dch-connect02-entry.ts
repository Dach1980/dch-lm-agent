import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import {operations,callLocal,type Build} from '../src/shared/dch-connect02-ipc'

declare const __DCH_CONNECT_BUILD__:Build
const build=__DCH_CONNECT_BUILD__
const server=new McpServer({name:'dch-agent',version:build.version})
const id=z.string().regex(/^[a-f0-9]{32}$/)
const descriptions={
 dch_health:'Read the exact identity of the matching live DCH Portable app; never starts the app or a model.',
 dch_selftest:'Run one built-in local Switch fixture. No network, model, or publication.',
 dch_run_demo:'Request the single pinned DCH-CONNECT-01 demo. Requires local in-app approvals.',
 dch_status:'Read state of one locally initiated demo in the same profile.',
 dch_result:'Read the allowlisted compact result of one demo in the same profile.'
}
for(const op of operations){
 const withId=op==='dch_status'||op==='dch_result'
 const inputSchema=withId?z.object({runId:id}).strict():z.object({}).strict()
 server.registerTool(op,{description:descriptions[op],inputSchema,annotations:{
  readOnlyHint:op!=='dch_run_demo',destructiveHint:false,idempotentHint:op!=='dch_run_demo',openWorldHint:op==='dch_run_demo'
 }},async(args,extra)=>{
  const reply=await callLocal(__dirname,build,op,'runId' in args?args.runId:undefined,extra.signal)
  const text=JSON.stringify(reply)
  const safe=text.length<=1200?reply:{status:'FAILED',reason:'OUTPUT_LIMIT'}
  return {structuredContent:safe,content:[{type:'text' as const,text:JSON.stringify(safe)}]}
 })
}
void server.connect(new StdioServerTransport()).catch(()=>{console.error('DCH MCP startup failed');process.exitCode=1})
