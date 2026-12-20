const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

const supported=[1234,1235];
const modelId=/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/;
function qwen(id){return typeof id==='string'&&modelId.test(id)&&/qwen/i.test(id)&&!/embed|rerank/i.test(id);}
async function getJson(url,transport=fetch){
 try{
  const r=await transport(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(1900),headers:{Accept:'application/json'}});
  if(!r.ok||!r.body)return null;
  const reader=r.body.getReader();const buf=[];let size=0;
  try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>262144)return null;buf.push(Buffer.from(x.value));}}
  finally{await reader.cancel().catch(()=>{});}
  return JSON.parse(Buffer.concat(buf).toString('utf8'));
 }catch{return null;}
}
async function discover(transport=fetch){
 for(const port of supported){
  const base='http://127.0.0.1:'+port;
  const r=await getJson(base+'/api/v1/models',transport);
  if(Array.isArray(r?.models)){
   const ids=r.models.filter(x=>x.type==='llm'&&qwen(x.key)).flatMap(x=>Array.isArray(x.loaded_instances)?
     x.loaded_instances.map(v=>qwen(v?.id)?v.id:x.key):[]);
   if(ids.length)return {port,model:ids[0],evidence:'loaded'};
   continue;
  }
  const legacy=await getJson(base+'/v1/models',transport);
  const id=Array.isArray(legacy?.data)?legacy.data.map(x=>x?.id).find(qwen):null;
  if(id)return {port,model:id,evidence:'api-listed'};
 }
 return null;
}
function write(p,x){fs.writeFileSync(p,JSON.stringify(x,null,2)+'\n',{flag:'wx',mode:0o600});}
function seed(appBase,userData,chosen){
 const parent=fs.realpathSync(userData);
 const root=path.join(parent,'DCH-Goose-16-user');
 const required=['config','workspace','electron','drafts'];
 if(fs.existsSync(root)){
  assert.ok(fs.lstatSync(root).isDirectory()&&!fs.lstatSync(root).isSymbolicLink(),'DCH_PROFILE_UNSAFE');
  for(const d of required){const p=path.join(root,d);assert.ok(fs.lstatSync(p).isDirectory()&&fs.realpathSync(p)===p,'DCH_PROFILE_UNSAFE');}
  assert.ok(fs.lstatSync(path.join(root,'config','config.yaml')).isFile(),'DCH_PROFILE_UNSAFE');
  return {root,created:false};
 }
 if(!chosen)return null;
 const bin=path.join(appBase,'node','node.exe'),sidecar=path.join(appBase,'sidecar','dch-chat-mcp.cjs');
 const renderer=path.join(appBase,'assets','lesson-svg-renderer.js');
 for(const f of [bin,sidecar,renderer])assert.ok(fs.lstatSync(f).isFile(),'DCH_PACKAGE_INCOMPLETE');
 const staging=fs.mkdtempSync(path.join(parent,'.dch-goose-init-'));
 try{
  for(const d of required)fs.mkdirSync(path.join(staging,d),{mode:0o700});
  write(path.join(staging,'dch-install.json'),{version:1,driver:'stock',port:chosen.port,model:chosen.model,modelDetection:chosen.evidence});
  write(path.join(staging,'config','config.yaml'),{
   GOOSE_PROVIDER:'lmstudio',GOOSE_MODEL:chosen.model,LMSTUDIO_HOST:'http://127.0.0.1:'+chosen.port,
   GOOSE_MODE:'approve',GOOSE_TELEMETRY_ENABLED:false,extensions:{
    developer:{enabled:false,name:'developer',type:'builtin',description:'',timeout:300},
    dch_lessons:{enabled:true,type:'stdio',name:'DCH Lessons',description:'Read an approved GitHub lesson by its link; edit a local draft with approval.',cmd:bin,
     args:[sidecar,path.join(root,'drafts'),renderer],envs:{},timeout:300},
   },
  });
  fs.renameSync(staging,root);
  return {root,created:true};
 }finally{fs.rmSync(staging,{recursive:true,force:true});}
}
async function main(){
 assert.equal(process.platform,'win32');
 const data=process.env.LOCALAPPDATA;
 assert.ok(data&&path.isAbsolute(data),'DCH_PROFILE_UNAVAILABLE');
 const existing=fs.existsSync(path.join(data,'DCH-Goose-16-user'));
 const result=seed(__dirname,data,existing?null:await discover());
 if(!result){console.error('DCH_LM_STUDIO_QWEN_NOT_FOUND');process.exitCode=3;return;}
 const r=spawnSync(process.execPath,[path.join(__dirname,'launch-stock.cjs'),result.root],{stdio:'inherit',windowsHide:true,timeout:18_000});
 if(r.error||r.status!==0)throw Error('DCH_STOCK_LAUNCH_FAILED');
}
module.exports={getJson,discover,seed};
if(require.main===module)main().catch(e=>{console.error(String(e?.message??'DCH_FIRST_RUN_FAILED'));process.exitCode=1;});
