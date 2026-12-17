const {app} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const dir = process.env.PORTABLE_EXECUTABLE_DIR
if (dir && /^[a-f0-9-]{36}$/.test(process.env.DCH_SMOKE_ID || '')) {
  const log = line => fs.appendFileSync(path.join(dir,'startup.log'),String(line)+'\n')
  log('bootstrap')
  process.on('uncaughtException',e=>{log(e.stack);app.exit(1)})
  process.on('unhandledRejection',e=>{log(e?.stack || e);app.exit(1)})
  app.on('ready',()=>log('ready'))
  app.on('web-contents-created',(_,wc)=>{
    wc.on('did-finish-load',()=>log('renderer'))
    wc.on('did-fail-load',(_,code,msg)=>log(code+' '+msg))
    wc.on('preload-error',(_,file,e)=>log(e.stack))
  })
  setTimeout(()=>{log('timeout');app.exit(1)},process.env.DCH_CONNECT_SMOKE==='1'?105000:45000).unref()
  try { require('../out/main/index.js') } catch(e) { log(e.stack); app.exit(1) }
} else require('../out/main/index.js')
