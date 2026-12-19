import fs from 'node:fs'
import path from 'node:path'
import {z} from 'zod'
import {chromium,type Browser} from 'playwright'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {DraftError,draftStore} from './draft-store'
import {lessonMcp} from './lesson-mcp'
import {schoolBrowserRenderer} from './school-browser-renderer'

const schema=z.object({source:z.string(),renderer:z.string(),draftRoot:z.string(),scope:z.unknown(),
 browserExecutable:z.string().optional()}).strict()
function load(file:string,limit:number){
 if(!path.isAbsolute(file))throw Error('DCH_CONFIG_REQUIRES_ABSOLUTE_PATHS')
 const s=fs.lstatSync(file)
 if(!s.isFile()||s.size>limit)throw Error('DCH_CONFIG_INPUT_NOT_REGULAR_OR_TOO_LARGE')
 return new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file))
}
async function main(){
 if(process.argv.length!==3)throw Error('DCH_EXPECTS_ONE_OPERATOR_CONFIG')
 const config=schema.parse(JSON.parse(load(process.argv[2],16_000)))
 const original=load(config.source,120_000),renderer=load(config.renderer,100_000)
 if(config.browserExecutable&&!path.isAbsolute(config.browserExecutable))throw Error('DCH_BROWSER_REQUIRES_ABSOLUTE_PATH')
 let launching:Promise<Browser>|undefined
 let render:ReturnType<typeof schoolBrowserRenderer>|undefined
 const store=draftStore(config.draftRoot,config.scope,original,async(d)=>{
  // No browser launch for read/status; reviewed local configuration only, not MCP inputs.
  if(!launching)launching=chromium.launch({headless:true,
   ...(config.browserExecutable?{executablePath:config.browserExecutable}:process.platform==='win32'?{channel:'msedge' as const}:{}),
   args:['--disable-background-networking','--disable-sync','--no-first-run']}).catch((e:unknown)=>{
    launching=undefined
    const msg=e instanceof Error?e.message:''
    const failure=/executable (?:doesn.t exist|not found)|distribution .*not found|cannot find .*msedge/i.test(msg)?'DRAFT_BROWSER_NOT_FOUND':
     /timed out|timeout/i.test(msg)?'DRAFT_BROWSER_TIMEOUT':
     /closed|process did exit/i.test(msg)?'DRAFT_BROWSER_EXITED':'DRAFT_BROWSER_LAUNCH_FAILED'
    throw new DraftError(failure)
   })
  const browser=await launching
  if(!render){
   try{render=schoolBrowserRenderer(browser,renderer)}
   catch{throw new DraftError('SCHOOL_RENDERER_SHA')}
   browser.once('disconnected',()=>{launching=undefined;render=undefined})
  }
  try{return await render(d)}
  catch(e){
   const msg=e instanceof Error?e.message:''
   if(msg.includes('SVG_LABEL_OVERFLOW'))throw new DraftError('SVG_LABEL_OVERFLOW')
   if(msg.includes('SVG_ASSET_UNVERIFIED'))throw new DraftError('SVG_ASSET_UNVERIFIED')
   throw new DraftError('DRAFT_SVG_RENDER_FAILED')
  }
 })
 const transport=new StdioServerTransport(),server=lessonMcp(store)
 await server.connect(transport)
 process.stdin.once('end',()=>{void launching?.then(b=>b.close()).catch(()=>{})})
}
void main().catch(e=>{console.error(JSON.stringify({type:'DCH_STDIO_START_FAILED',name:e?.name??'Error'}));process.exitCode=1})
