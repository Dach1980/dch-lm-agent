import fs from 'node:fs'
import path from 'node:path'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {projectMcp} from './project-mcp'
async function boot(){
 if(process.argv.length!==3||!path.isAbsolute(process.argv[2]))throw Error('PROJECT_MANIFEST_REQUIRED')
 const config=process.argv[2],s=fs.lstatSync(config)
 if(!s.isFile()||s.size>18_000)throw Error('PROJECT_MANIFEST_UNSAFE')
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(config)))
 await projectMcp(data,fetch,()=>process.env.DCH_PROJECT_GITHUB_TOKEN??'').connect(new StdioServerTransport())
}
void boot().catch(e=>{console.error(JSON.stringify({type:'DCH_PROJECT_STDIO_START_FAILED',name:e?.name??'Error'}));process.exitCode=1})
