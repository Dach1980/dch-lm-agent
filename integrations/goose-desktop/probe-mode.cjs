const fs=require('node:fs');
const os=require('node:os');
const {join,resolve}=require('node:path');
const readline=require('node:readline');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');

async function main(){
 const home=fs.mkdtempSync(join(os.tmpdir(),'dch-goose-mode-'));
 const p=spawn(resolve(process.argv[2]),['acp'],{cwd:home,env:{...process.env,GOOSE_PATH_ROOT:home,GOOSE_PROVIDER:'lmstudio',
  GOOSE_MODEL:'dch-probe-no-model',GOOSE_MODE:'chat',LMSTUDIO_HOST:'http://127.0.0.1:9',GOOSE_TELEMETRY_OFF:'1'},
  windowsHide:true,stdio:['pipe','pipe','ignore']});
 const waiting=new Map();let id=0;
 const stream=readline.createInterface({input:p.stdout});
 stream.on('line',line=>{
  let msg;try{msg=JSON.parse(line);}catch{return;}
  if(msg.method||!waiting.has(msg.id))return;
  waiting.get(msg.id)(msg);
 });
 function call(method,params){
  return new Promise((ok,fail)=>{
   const key=++id,t=setTimeout(()=>{waiting.delete(key);fail(Error(method+' timeout'));},8000);
   waiting.set(key,(msg)=>{clearTimeout(t);waiting.delete(key);ok(msg);});
   p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:key,method,params})+'\n');
  });
 }
 try{
  const init=await call('initialize',{protocolVersion:1,clientCapabilities:{},clientInfo:{name:'dch-goose-mode',version:'0.1.0'}});
  assert.equal(init.result?.agentInfo?.version,'1.63.0');
  const opened=await call('session/new',{cwd:home,mcpServers:[],_meta:{enabledExtensions:[]}});
  const sessionId=opened.result?.sessionId;assert.ok(sessionId);
  const changed=await call('session/set_config_option',{sessionId,configId:'mode',value:'chat'});
  const selected=changed.result?.configOptions?.find(x=>x.id==='mode')?.currentValue??null;
  const summary={goose:'1.63.0',initial:opened.result?.modes?.currentModeId,offered:opened.result?.modes?.availableModes?.map(x=>x.id),requested:'chat',reported:selected,prompts:0};
  assert.equal(summary.initial,'approve');assert.equal(summary.reported,'approve');
  assert.ok(!summary.offered.includes('chat'));
  fs.mkdirSync('goose15-dch-evidence',{recursive:true});
  fs.writeFileSync(join('goose15-dch-evidence','acp-mode.json'),JSON.stringify(summary,null,2));
  console.log('GOOSE15_CHAT_NOT_OFFERED_PASS',JSON.stringify(summary));
 }finally{
  p.stdin.end();p.kill();stream.close();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
