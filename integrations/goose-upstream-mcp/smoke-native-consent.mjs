/* Independent executable-only probe. No GitHub/network/write credentials. */
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {realpathSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'

const file=fileURLToPath(import.meta.url)
const message='Create fixture draft in example/test, branch dch/lesson-fixture. Exact digest: '+'a'.repeat(64)+'. No live writes.'
async function extension(){
  const mcp=new McpServer({name:'dch-elicitation-probe',version:'0.1.0'})
  mcp.registerTool('native_consent_probe',{description:'Ask native Goose confirmation without writing',inputSchema:z.object({})},async()=>{
   const supported=mcp.server.getClientCapabilities()?.elicitation
   if(!supported)return {content:[{type:'text',text:'CAPABILITY_ABSENT'}],isError:true}
   const result=await mcp.server.elicitInput({mode:'form',message,requestedSchema:{type:'object',
    properties:{confirm:{type:'boolean',title:'Exact destination and bytes',default:false}},required:['confirm'],
   }},{timeout:8000})
   const decision=result.action==='accept'&&result.content?.confirm===true?'CONSENT_EXPLICIT':'CONSENT_NOT_GRANTED'
   return {content:[{type:'text',text:decision}]}
  })
  await mcp.connect(new StdioServerTransport())
}
function probe(goose){
 const base=realpathSync(mkdtempSync(path.join(os.tmpdir(),'goose-consent-')))
 try{
  const env={...process.env,GOOSE_TELEMETRY_ENABLED:'false',GOOSE_PATH_ROOT:base}
  for(const name of ['CONFIG','DATA','STATE','CACHE']){
   const p=path.join(base,name.toLowerCase());mkdirSync(p);env['XDG_'+name+'_HOME']=p
  }
  for(const [action,want] of [
   [{action:'decline'},'CONSENT_NOT_GRANTED'],[{action:'acceptSchemaDefaults'},'CONSENT_NOT_GRANTED'],
   [{action:'accept',content:{confirm:true}},'CONSENT_EXPLICIT'],
  ]){
   const payload={steps:[{action:'callTool',name:'native_consent_probe',arguments:{}}],elicitation:action}
   const run=spawnSync(goose,['mcp-probe',`"${process.execPath}" "${file}" --extension`,'--script','-'],
      {encoding:'utf8',timeout:15000,env,input:JSON.stringify(payload)})
   assert.equal(run.status,0,run.stderr)
   const data=JSON.parse(run.stdout)
   assert.equal(data.results[0]?.result?.content?.[0]?.text,want,run.stdout)
  }
  console.log('GOOSE_1_63_NATIVE_ELICITATION_PASS reject_default_false_accept_true no_live_writes')
 }finally{rmSync(base,{recursive:true,force:true})}
}
if(process.argv[2]==='--extension')await extension()
else probe(process.argv[2])
