const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawn}=require('node:child_process')
const {createHash}=require('node:crypto')
const checks=[
 ['Goose.exe','432b2fde411299a34eb0b400b57190bd8aa8eedf5f788bc4fc5f3c58a2d8757d'],
 ['resources/bin/goose.exe','b2bce1eabef581ddb9d3c465b01b8026de4e70fca13fb5ed5cd418a95f155abf'],
 ['resources/app.asar','bdeabf319e0ff13c4ed675f02f2cb6ec7611163f2d8f9250bbce8ec7334fe9b4'],
]
async function sha(p){const h=createHash('sha256');for await(const b of fs.createReadStream(p))h.update(b);return h.digest('hex')}
async function launch(){
 assert.equal(process.platform,'win32','This entry point is for the Windows x64 package')
 assert.equal(process.arch,'x64')
 assert.equal(process.argv.length,3,'Usage: bundled node.exe launch-stock.cjs ABSOLUTE_PREPARED_PROFILE')
 assert.ok(path.isAbsolute(process.argv[2]),'Expected absolute profile path')
 const profile=fs.realpathSync(process.argv[2])
 const marker=fs.existsSync(path.join(profile,'dch-install.json'))?path.join(profile,'dch-install.json'):path.join(profile,'inputs','dch.json')
 assert.ok(fs.lstatSync(marker).isFile(),'DCH_PROFILE_NOT_INITIALIZED')
 const stock=path.join(__dirname,'goose')
 for(const [name,expected] of checks)assert.equal(await sha(path.join(stock,name)),expected,'Stock release digest mismatch: '+name)
 const electron=path.join(profile,'electron'),cwd=path.join(profile,'workspace')
 for(const d of [electron,cwd])assert.ok(fs.lstatSync(d).isDirectory() && fs.realpathSync(d)===d,'Unsafe profile directory')
 const env={...process.env,GOOSE_PATH_ROOT:profile}
 for(const k of Object.keys(env)){
  if(/^(?:ENABLE_PLAYWRIGHT|PLAYWRIGHT_DEBUG_PORT|NODE_OPTIONS|ELECTRON_RUN_AS_NODE|ELECTRON_ENABLE_LOGGING|EXTENSIONS|GOOSE_CONFIG_DIR|GOOSE_EXTERNAL_BACKEND.*|GOOSE_PROVIDER|GOOSE_MODEL|GOOSE_MODE|LMSTUDIO_HOST|LMSTUDIO_API_KEY|DCH_PROJECT_GITHUB_TOKEN|DCH_SCHOOL_GITHUB_(?:WRITE_)?TOKEN)$/i.test(k))delete env[k]
 }
 const child=spawn(path.join(stock,'Goose.exe'),['--user-data-dir='+electron,'--dir',cwd],{cwd,env,detached:true,stdio:'ignore',windowsHide:false})
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject)})
 child.unref()
 console.log('GOOSE_STOCK_STARTED')
}
launch().catch(e=>{console.error(String(e));process.exitCode=1})



