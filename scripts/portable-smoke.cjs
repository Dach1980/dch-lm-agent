const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { randomUUID } = require('node:crypto')
const { spawnSync, execFileSync } = require('node:child_process')
const id = randomUUID()
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dch-smoke-'))
try {
  const name = 'DCH-LM-Agent-Portable-' + require('../package.json').version + '-x64.exe'
  const exe = path.join(dir,name)
  fs.copyFileSync(path.resolve('dist',name),exe)
  const sha = (process.env.GITHUB_SHA ?? execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'})).trim().toLowerCase()
  const env = {...process.env, DCH_SMOKE_ID:id, GITHUB_SHA:sha}
  for(const k of ['NODE_PATH','NODE_OPTIONS','ELECTRON_RUN_AS_NODE','ELECTRON_RENDERER_URL']) delete env[k]
  const result = spawnSync(exe, [], {cwd:dir,env,timeout:120000,stdio:'inherit'})
  const log=path.join(dir,"startup.log")
  if(fs.existsSync(log))console.log(fs.readFileSync(log,"utf8"))
  if(result.error) throw result.error
  if(result.status !== 0 || fs.readFileSync(path.join(dir,'startup.ok'),'utf8') !== id)
    throw Error('Portable startup failed: '+result.status)
  console.log('DCH_PORTABLE_BOOT_PASS: renderer, preload, ExcelJS workbook')
} finally {
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:500})
}
