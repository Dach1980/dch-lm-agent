const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const {join,resolve}=require('node:path');
const esbuild=require('esbuild');

async function main(){
 const home=fs.mkdtempSync(join(os.tmpdir(),'dch-model-portable-'));
 const module=join(home,'model.cjs');esbuild.buildSync({entryPoints:[join(__dirname,'model-local.ts')],outfile:module,bundle:true,platform:'node',format:'cjs',target:'node22'});
 const {localAddress,localModelGateway}=require(module);
 const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
 const {StreamableHTTPClientTransport}=require('@modelcontextprotocol/sdk/client/streamableHttp.js');
 for(const wrong of ['https://api.openai.com:443','http://8.8.8.8:1234','http://127.0.0.1:1234@10.0.0.1:99','http://127.0.0.1:1234/x','http://169.254.169.254:80'])assert.throws(()=>localAddress(wrong));
 assert.deepEqual(localAddress('http://172.30.240.1:1234/v1'),{url:'http://172.30.240.1:1234',external:true});
 const requested='fixture/9b', returned='fixture/served-9b';let exists=true,last=null,gateway;
 const app=http.createServer(async(req,res)=>{
  res.setHeader('content-type','application/json');
  if(req.method==='GET'){
   return res.end(JSON.stringify({models:[
    {type:'embedding',loaded_instances:[{id:'vectors'}]},
    {type:'llm',key:'downloaded-35b',loaded_instances:[]},
    {type:'llm',display_name:'Chat 9B',loaded_instances:exists?[{id:requested}]:[]}
   ]}));
  }
  let raw='';for await(const chunk of req)raw+=chunk;
  last={auth:req.headers.authorization,payload:JSON.parse(raw)};
  res.end(JSON.stringify({model:returned,choices:[{message:{content:'ok'}}]}));
 });
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 try{
  gateway=localModelGateway(home,'http://127.0.0.1:'+app.address().port);
  const binding=await gateway.ready;
  const toolsClient=new Client({name:'dch-scope-contract',version:'1'});
  await toolsClient.connect(new StreamableHTTPClientTransport(new URL(binding.host+'/dch-lesson/chat'),{
   requestInit:{headers:{Authorization:'Bearer '+binding.lessonToken}}
  }));
  const names=async()=>((await toolsClient.listTools()).tools.map(t=>t.name)).sort();
  assert.deepEqual(await names(),[]);
  const state=await gateway.status();assert.equal(state.selected,requested);assert.deepEqual(state.models.map(x=>x.id),[requested]);
  const privateDenied=await gateway.configure('http://172.30.240.1:1234',()=>Promise.resolve(false));
  assert.equal(privateDenied.selected,null);
  await gateway.begin('trial');
  const wire={model:requested,messages:[{role:'user',content:'sentinel'}]};
  const post=(token,payload=wire)=>fetch(binding.host+'/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  assert.equal((await post('wrong')).status,403);assert.equal(last,null);
  const reply=await post(binding.token);assert.equal(reply.status,200);assert.equal((await reply.json()).model,returned);
  assert.deepEqual(last,{auth:undefined,payload:wire});
  assert.equal((await post(binding.token)).status,409);
  assert.deepEqual(gateway.finish('trial'),{requestedModel:requested,returnedModel:returned,modelRequests:1});
  await gateway.begin('lesson-without-tools');last=null;
  gateway.permitLessons('lesson-without-tools','chat',{directory:'lessons'});
  assert.deepEqual(await names(),['draft_lesson','preview_previous_report','read_lesson']);
  const missing=await post(binding.token);
  assert.equal(missing.status,503);assert.match((await missing.json()).error.message,/инструменты/);assert.equal(last,null);
  assert.deepEqual(gateway.finish('lesson-without-tools'),{requestedModel:requested,returnedModel:null,modelRequests:0});
  await gateway.begin('local-mcp');last=null;
  let closed=0;
  gateway.permitLocal('local-mcp','chat',{source:{names:['read_marker'],close:async()=>{closed++}},
   guard:()=>{},approve:async()=>false});
  assert.deepEqual(await names(),['local_read_marker']);
  const declared=name=>({type:'function',function:{name,parameters:{type:'object',properties:{},additionalProperties:false}}});
  const scoped={...wire,tools:[declared('dchlesson__local_read_marker')],tool_choice:'auto'};
  assert.equal((await post(binding.token)).status,503);
  assert.equal((await post(binding.token,{...scoped,tools:[...scoped.tools,declared('dchlesson__read_lesson')]})).status,403);
  assert.equal(last,null);
  assert.equal((await post(binding.token,scoped)).status,200);
  assert.deepEqual(last,{auth:undefined,payload:scoped});
  const follow={...scoped,messages:[...wire.messages,{role:'user',content:'second phase'}]};
  assert.equal((await post(binding.token,follow)).status,200);
  assert.equal((await post(binding.token,{...follow,stream:true})).status,403);
  assert.deepEqual(gateway.finish('local-mcp'),{requestedModel:requested,returnedModel:returned,modelRequests:2});
  assert.equal(closed,1);
  assert.deepEqual(await names(),[]);
  await toolsClient.close();
  await gateway.begin('trial2');exists=false;last=null;
  assert.equal((await post(binding.token)).status,409);assert.equal(last,null);
  assert.deepEqual(gateway.finish('trial2'),{requestedModel:requested,returnedModel:null,modelRequests:0});
  assert.equal((await gateway.status()).selected,null);
  console.log('DCH_MODEL_TRANSPORT_PASS loaded_only=1 expired_loaded=1 private_decline=1 no_redirect_target=1 no_credential_forward=1 manual_retry_only=1 requested_actual_fields=1 local_only_tools=1 local_budget=2 scope_switch=none_lesson_local_none');
 }finally{gateway?.close();app.closeAllConnections();app.close();fs.rmSync(home,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
