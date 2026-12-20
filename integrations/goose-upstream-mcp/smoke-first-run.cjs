const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {discover,seed}=require('./portable/first-run.cjs');
(async()=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dch-first-run-')));
 try{
  const pack=path.join(root,'pack'),data=path.join(root,'local');
  for(const p of [pack,data])fs.mkdirSync(p);
  for(const f of ['node/node.exe','sidecar/dch-chat-mcp.cjs','assets/lesson-svg-renderer.js']){
   fs.mkdirSync(path.dirname(path.join(pack,f)),{recursive:true});fs.writeFileSync(path.join(pack,f),'synthetic');
  }
  const seen=[];
  const mock=async(url,init)=>{
   seen.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'error');
   if(url==='http://127.0.0.1:1234/api/v1/models')return Response.json({models:[{type:'llm',key:'qwen/empty',loaded_instances:[]}]});
   if(url==='http://127.0.0.1:1235/api/v1/models')return Response.json({models:[
    {type:'embedding',key:'qwen-embedding',loaded_instances:[{id:'qwen-embedding'}]},
    {type:'llm',key:'qwen/qwen3.5-9b',loaded_instances:[{id:'qwen/qwen3.5-9b'}]}
   ]});
   throw Error('Unapproved endpoint');
  };
  const d=await discover(mock);assert.deepEqual(d,{port:1235,model:'qwen/qwen3.5-9b',evidence:'loaded'});
  assert.equal(seen.length,2);
  const x=seed(pack,data,d);assert.ok(x.created);
  assert.deepEqual(fs.readdirSync(x.root).sort(),['config','dch-install.json','drafts','electron','workspace']);
  const f=path.join(x.root,'config','config.yaml'),bytes=fs.readFileSync(f);
  const c=JSON.parse(bytes.toString('utf8'));assert.equal(c.GOOSE_MODE,'approve');assert.equal(c.GOOSE_MODEL,d.model);
  assert.equal(c.extensions.developer.enabled,false);assert.equal(c.extensions.dch_lessons.args.length,3);
  assert.equal(c.LMSTUDIO_HOST,'http://127.0.0.1:1235');
  assert.equal(seed(pack,data,null).created,false);assert.ok(fs.readFileSync(f).equals(bytes));
  const missing=await discover(async()=>new Response('',{status:403}));
  assert.equal(missing,null);assert.equal(seed(pack,root,missing),null);
  assert.ok(!fs.existsSync(path.join(root,'DCH-Goose-16-user')));
  console.log('DCH_FIRST_RUN_PASS clean_profile=1 detected_loaded_qwen=1 localhost_only=1 no_manual_html_or_sha=1 unchanged_relaunch=1 no_profile_without_model=1');
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
