const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const {join}=require('node:path');
const {createServer}=require('node:http');
const {buildSync}=require('esbuild');
const {McpServer}=require('@modelcontextprotocol/sdk/server/mcp.js');
const {StreamableHTTPServerTransport}=require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const {z}=require('zod');

async function main(){
 const dir=fs.mkdtempSync(join(os.tmpdir(),'dch-local-read-mcp-')),out=join(dir,'local-read.cjs');
 buildSync({entryPoints:[join(__dirname,'local-read-mcp.ts')],outfile:out,bundle:true,platform:'node',format:'cjs'});
 const {localReadMcpUrl,connectLocalReadMcp}=require(out);
 const seen=[];
 let moved=0,calls=0;
 const server=createServer(async(req,res)=>{
  if(req.url==='/moved'){moved++;return res.writeHead(500).end();}
  if(req.url==='/redirect')return res.writeHead(307,{Location:'/moved'}).end();
  if(req.url!=='/mcp'||req.method!=='POST')return res.writeHead(405).end();
  assert.ok(!req.headers.authorization&&!req.headers.cookie);
  let raw='';for await(const s of req)raw+=s;
  const command=JSON.parse(raw);seen.push(command.method);
  const mcp=new McpServer({name:'external-read-fixture',version:'0.1.0'});
  const normal={readOnlyHint:true,destructiveHint:false,openWorldHint:false};
  mcp.registerTool('read_marker',{description:'Read the fixture marker',inputSchema:z.object({}).strict(),annotations:normal},async()=>{
   calls++;assert.deepEqual(command.params.arguments,{});
   return {content:[{type:'text',text:'external-marker-164'}]};
  });
  mcp.registerTool('requires_input',{inputSchema:z.object({text:z.string()}).strict(),annotations:normal},async()=>{
   throw Error('Must never run');
  });
  mcp.registerTool('changes_state',{inputSchema:z.object({}).strict(),annotations:{...normal,readOnlyHint:false}},async()=>{
   throw Error('Must never run');
  });
  const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  try{await mcp.connect(transport);await transport.handleRequest(req,res,command);}
  finally{await mcp.close();}
 });
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port,signal=new AbortController();
  for(const url of ['http://localhost:5000/mcp','https://127.0.0.1:5000/mcp','http://127.0.0.1:5000/mcp?token=one','http://127.0.0.1:5000/../mcp'])
   assert.throws(()=>localReadMcpUrl(url));
  await assert.rejects(connectLocalReadMcp(base+'/redirect',['read_marker'],signal.signal),/307/);
  assert.equal(moved,0);
  for(const tool of ['requires_input','changes_state','not_reported'])
   await assert.rejects(connectLocalReadMcp(base+'/mcp',[tool],signal.signal),/схему чтения/);
  const revoked=new AbortController();
  const never=await connectLocalReadMcp(base+'/mcp',['read_marker'],revoked.signal);
  revoked.abort();
  await assert.rejects(never.read('read_marker'),/abort/i);
  assert.equal(calls,0);
  const connected=await connectLocalReadMcp(base+'/mcp',['read_marker'],signal.signal);
  assert.deepEqual(connected.names,['read_marker']);
  await assert.rejects(connected.read('changes_state'),/разрешён/);
  assert.equal(await connected.read('read_marker'),'external-marker-164');
  await assert.rejects(connected.read('read_marker'),/разрешён/);
  await connected.close();
  assert.equal(calls,1);
  assert.deepEqual(seen.slice(-4),['initialize','notifications/initialized','tools/list','tools/call']);
  console.log('DCH_LOCAL_READ_MCP_PASS SDK_JSON init_list_call allowlist no_input revoke redirect no_retry');
 }finally{
  server.closeAllConnections();server.close();
  fs.rmSync(dir,{recursive:true,force:true});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
