const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')

const rendererSha='56dfedd86710c605382144ca679654297aeeb9cd527bd15695682a639850e5d2'
const id=/^[A-Za-z0-9._-]{1,80}\/[A-Za-z0-9._-]{1,100}$/
const lesson=/^lessons\/[^/\\]+\.html$/
const sha40=/^[a-f0-9]{40}$/
const digest=b=>createHash('sha256').update(b).digest('hex')
const regular=(p,limit)=>{const s=fs.lstatSync(p);assert.ok(s.isFile()&&s.size<=limit,'Expected a small regular file');return fs.readFileSync(p)}
const [rootIn,nodeIn,sidecarIn,sourceIn,rendererIn,repo,revision,lessonPath,model,port='1234']=process.argv.slice(2)
if(process.argv.length!==11&&process.argv.length!==12){
 console.error('Usage: prepare-profile.cjs NEW_PROFILE NODE SIDECAR SOURCE RENDERER REPO REVISION LESSON_PATH MODEL [1234|1235]')
 process.exit(2)
}
assert.ok(id.test(repo)&&sha40.test(revision)&&lesson.test(lessonPath)&&/^[a-zA-Z0-9._:/-]{1,160}$/.test(model)&&['1234','1235'].includes(port),'Invalid scope, model, or loopback port')
assert.ok(path.isAbsolute(rootIn),'Profile path must be absolute')
assert.ok(!fs.existsSync(rootIn),'Existing profiles are not modified')
const source=regular(path.resolve(sourceIn),120000),renderer=regular(path.resolve(rendererIn),100000)
assert.equal(digest(renderer),rendererSha,'Renderer differs from the approved official input')
for(const file of [source,renderer])new TextDecoder('utf-8',{fatal:true}).decode(file)
const node=path.resolve(nodeIn),server=path.resolve(sidecarIn)
assert.ok(fs.lstatSync(node).isFile()&&fs.lstatSync(server).isFile(),'Expected bundled Node and DCH sidecar')
fs.mkdirSync(rootIn,{mode:0o700})
const root=fs.realpathSync(rootIn)
for(const n of ['config','drafts','inputs','electron','workspace'])fs.mkdirSync(path.join(root,n),{mode:0o700})
fs.writeFileSync(path.join(root,'inputs','lesson.html'),source,{flag:'wx',mode:0o600})
fs.writeFileSync(path.join(root,'inputs','renderer.js'),renderer,{flag:'wx',mode:0o600})
const options=path.join(root,'inputs','dch.json')
function write(p,data){fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600})}
write(options,{source:path.join(root,'inputs','lesson.html'),renderer:path.join(root,'inputs','renderer.js'),draftRoot:path.join(root,'drafts'),scope:{repo,revision,path:lessonPath,sourceSha:digest(source)}})
write(path.join(root,'config','config.yaml'),{
 GOOSE_PROVIDER:'lmstudio',GOOSE_MODEL:model,LMSTUDIO_HOST:'http://127.0.0.1:'+port,
 GOOSE_MODE:'approve',GOOSE_TELEMETRY_ENABLED:false,
 extensions:{
  developer:{enabled:false,name:'developer',type:'builtin',description:'',timeout:300},
  dch_lessons:{enabled:true,type:'stdio',name:'DCH Lessons',description:'Pinned local lesson draft. No publication.',cmd:node,args:[server,options],envs:{},timeout:300},
 }
})
console.log(JSON.stringify({status:'DCH_PROFILE_CREATED',sourceSha:digest(source),rendererSha,loopbackPort:+port,enabledExtension:'DCH Lessons',mode:'approve',published:false}))
