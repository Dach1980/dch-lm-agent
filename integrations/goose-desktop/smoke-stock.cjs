const fs = require('node:fs');
const os = require('node:os');
const {join,resolve} = require('node:path');
const {createRequire} = require('node:module');
const {spawn,execFileSync} = require('node:child_process');
const net = require('node:net');
const pause = ms => new Promise(ok => setTimeout(ok,ms));
async function main(){
  const desktop=resolve(process.argv[2],'ui','desktop');
  const {chromium}=createRequire(join(desktop,'package.json'))('@playwright/test');
  const exe=join(desktop,'out','Goose-win32-x64','Goose.exe');
  const root=fs.mkdtempSync(join(os.tmpdir(),'dch-goose-stock-'));
  const dir=resolve('goose15-evidence');fs.mkdirSync(dir,{recursive:true});
  const port=await new Promise((ok,fail)=>{
    const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>ok(p));});
    s.once('error',fail);
  });
  const log=fs.openSync(join(dir,'stock-process.log'),'w');
  const child=spawn(exe,['--user-data-dir='+join(root,'desktop')],{
    cwd:root,env:{...process.env,GOOSE_PATH_ROOT:join(root,'goose-data'),ENABLE_PLAYWRIGHT:'true',PLAYWRIGHT_DEBUG_PORT:String(port)},
    stdio:['ignore',log,log]
  });
  let browser;
  try{
    for(let i=0;i<100&&!browser;i++){
      if(child.exitCode!==null)throw Error('Goose closed before the first window: '+child.exitCode);
      try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:900});}catch{await pause(400);}
    }
    if(!browser)throw Error('No Electron development socket');
    let rendered;
    for(let i=0;i<75&&!rendered;i++){
      for(const context of browser.contexts())for(const page of context.pages()){
        const state=await page.evaluate(()=>({title:document.title,text:document.body?.innerText??''})).catch(()=>null);
        if(state&&state.text.trim().length>20&&/goose/i.test(state.title+' '+state.text)){
          rendered={page,state};break;
        }
      }
      if(!rendered)await pause(400);
    }
    if(!rendered)throw Error('No rendered Goose window');
    await rendered.page.screenshot({path:join(dir,'stock-windows.png')});
    fs.writeFileSync(join(dir,'stock-result.json'),JSON.stringify({windowTitle:rendered.state.title,renderedText:rendered.state.text.slice(0,2000),upstream:'b36eb94b2627949b741a07834646bb6b41717061'},null,2));
    console.log('GOOSE15_STOCK_WINDOW_RENDERED');
  } finally{
    if(browser)await browser.close().catch(()=>{});
    if(child.pid)try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{}
    fs.closeSync(log);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
