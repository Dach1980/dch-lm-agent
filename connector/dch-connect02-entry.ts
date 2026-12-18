import {chatProbe} from './dch-chat-probe'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import {operations,callLocal,maxToolOutput,type Build} from '../src/shared/dch-connect02-ipc'

declare const __DCH_CONNECT_BUILD__:Build
if(process.argv[2]==='--probe-chat'){
 void chatProbe(process.argv.slice(3)).then(result=>console.log(JSON.stringify(result))).catch(()=>{
  console.log(JSON.stringify({status:'BLOCKED',reason:'ACP_PROBE_SETUP_FAILED',promptSent:false}))
 })
}else if(process.argv.length===2){
const build=__DCH_CONNECT_BUILD__
const server=new McpServer({name:'dch-agent',version:build.version})
const id=z.string().regex(/^[a-f0-9]{32}$/)
const descriptions={
 dch_health:'Read the exact identity of the matching live DCH Portable app; never starts the app or a model.',
 dch_selftest:'Run one built-in local Switch fixture. No network, model, or publication.',
 dch_run_demo:'Request the single pinned DCH-CONNECT-01 demo. Requires local in-app approvals.',
 dch_status:'Read state of one locally initiated demo in the same profile.',
 dch_result:'Read the compact result of one run in the same profile.',
 dch_list_jobs:'List eligible read-only source review jobs from the current DCH profile queue. Does not invoke a model.',
 dch_create_job:'Create a free draft. Planned mode requires separate local approval for planning and execution; single mode needs one approval.',
 dch_run_job:'Request one listed source review job at the exact revision. Requires local in-app approvals.'
}
for(const op of operations){
 const withId=op==='dch_status'||op==='dch_result'
 const writes=op==='dch_run_demo'||op==='dch_run_job'||op==='dch_create_job'
 const inputSchema=withId?z.object({runId:id}).strict():op==='dch_run_job'?z.object({jobId:z.string().regex(/^[a-f0-9]{64}$/),revision:z.string().regex(/^[a-f0-9]{40}$/)}).strict():op==='dch_create_job'?z.object({goal:z.string().trim().min(1).max(2400),text:z.string().max(6000).optional(),mode:z.enum(['planned','single']).optional()}).strict():z.object({}).strict()
 server.registerTool(op,{description:descriptions[op],inputSchema,annotations:{
  readOnlyHint:!writes,destructiveHint:false,idempotentHint:!writes,openWorldHint:op!=='dch_create_job'&&(writes||op==='dch_list_jobs')
 }},async(args,extra)=>{
  const reply=await callLocal(__dirname,build,op,'runId' in args?args.runId:undefined,extra.signal,
   'jobId' in args&&'revision' in args?{jobId:args.jobId,revision:args.revision}:undefined,'goal' in args?{goal:args.goal,text:'text' in args?args.text:undefined,mode:'mode' in args?args.mode:undefined}:undefined)
  const text=JSON.stringify(reply)
  const safe=text.length<=maxToolOutput?reply:{status:'FAILED',reason:'OUTPUT_LIMIT'}
  return {structuredContent:safe,content:[{type:'text' as const,text:JSON.stringify(safe)}]}
 })
}
void server.connect(new StdioServerTransport()).catch(()=>{console.error('DCH MCP startup failed');process.exitCode=1})
}
