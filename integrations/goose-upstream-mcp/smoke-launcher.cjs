const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawn,spawnSync}=require('node:child_process');
const {createServer}=require('node:http');
const {setTimeout:sleep}=require('node:timers/promises');

(async()=>{
 assert.equal(process.platform,'win32');
 assert.equal(process.env.GITHUB_ACTIONS,'true','Windows CI only');
 const base=path.resolve(process.argv[2]);
 const profile=path.join(process.env.LOCALAPPDATA,'DCH-Goose-16-user');
 assert.ok(!fs.existsSync(profile),'Acceptance must start with no prepared profile');
 let listRequests=0,pid;
 const api=createServer((req,res)=>{
  if(req.method==='GET'&&req.url==='/api/v1/models'){
   listRequests++;res.writeHead(200,{'content-type':'application/json'});
   res.end(JSON.stringify({models:[{type:'llm',key:'qwen/fixture-9b',loaded_instances:[{id:'qwen/fixture-9b'}]}]}));
  }else if(req.method==='GET'&&req.url==='/v1/models'){
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:'qwen/fixture-9b'}]}));
  }else{res.writeHead(404);res.end();}
 });
 const stockExe=path.join(base,'goose','Goose.exe');
 const findWindow=()=>{
  const script="$s=@(Get-Process -Name Goose -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq $env:DCH_TEST_STOCK_EXE -and $_.MainWindowHandle -ne 0 }); if ($s.Count -eq 1) { Write-Output $s[0].Id }";
  const v=spawnSync('pwsh.exe',['-NoProfile','-Command',script],{env:{...process.env,DCH_TEST_STOCK_EXE:stockExe},encoding:'utf8',timeout:4000,windowsHide:true});
  return /^\s*\d+\s*$/.test(v.stdout??'')?Number(v.stdout):undefined;
 };
 try{
  await new Promise((resolve,reject)=>{api.once('error',reject);api.listen(1234,'127.0.0.1',resolve)});
  const exe=path.join(base,'DCH Goose.exe');
  const go=spawn(exe,[],{cwd:base,stdio:'ignore',windowsHide:false});
  const code=await new Promise((resolve,reject)=>{
   const t=setTimeout(()=>{go.kill();reject(Error('FIRST_RUN_LAUNCHER_TIMED_OUT'));},34_000);
   go.once('error',e=>{clearTimeout(t);reject(e)});
   go.once('close',c=>{clearTimeout(t);resolve(c)});
  });
  assert.equal(code,0);
  const deadline=Date.now()+26_000;
  while(Date.now()<deadline&&!pid){pid=findWindow();if(!pid)await sleep(500);}
  assert.ok(pid,'Original packaged Goose did not create a visible native window');
  const raw=fs.readFileSync(path.join(profile,'config','config.yaml'),'utf8');
  assert.match(raw,/lmstudio/);assert.match(raw,/qwen\/fixture-9b/);
  assert.match(raw,/dch-chat-mcp/);
  assert.ok(!fs.existsSync(path.join(profile,'drafts','active-source.json')));
  assert.ok(listRequests>=1);
  console.log('DCH_WIN_FIRST_RUN_PASS zero_profile=1 directly_launched_packaged_winexe=1 stock_native_window=1 model_lists_requested='+listRequests+' self_prepared_profile=1 local_model_discovery_fixture=1 no_manual_inputs=1');
 }finally{
  pid??=findWindow();
  if(pid)spawnSync('taskkill.exe',['/PID',String(pid),'/T','/F'],{timeout:8000,stdio:'ignore'});
  api.closeAllConnections();api.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
