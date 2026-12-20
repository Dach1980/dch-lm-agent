const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const esbuild=require('esbuild')

const out=path.resolve(process.argv[2]??'')
assert.ok(process.argv[2] && !fs.existsSync(out),'Pass a fresh sidecar output directory')
const npmRoot=path.join(__dirname,'node_modules')
fs.mkdirSync(out,{recursive:true})
const meta=esbuild.buildSync({
  entryPoints:{'dch-lesson-mcp':path.join(__dirname,'..','stdio.ts'),'dch-project-mcp':path.join(__dirname,'..','project-stdio.ts'),'dch-chat-mcp':path.join(__dirname,'..','chat-stdio.ts')},nodePaths:[npmRoot],
  bundle:true,platform:'node',target:'node24',format:'cjs',metafile:true,
  external:['playwright','pdfjs-dist'],outdir:out,outExtension:{'.js':'.cjs'},legalComments:'external',
}).metafile
const packages=new Map()
for(const name of ['playwright','playwright-core','pdfjs-dist',...fs.readdirSync(path.join(npmRoot,'@napi-rs')).map(n=>'@napi-rs/'+n)]){
 const src=path.join(npmRoot,name)
 const dest=path.join(out,'node_modules',name)
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 fs.cpSync(src,dest,{recursive:true,errorOnExist:true})
 packages.set(name,src)
}
for(const input of Object.keys(meta.inputs)){
 let current=path.dirname(path.resolve(input))
 while(current!==path.dirname(current)){
  if(current.includes(path.sep+'node_modules'+path.sep) && fs.existsSync(path.join(current,'package.json'))){
   const pkg=JSON.parse(fs.readFileSync(path.join(current,'package.json'),'utf8'))
   if(pkg.name&&pkg.version){packages.set(pkg.name,current);break}
  }
  current=path.dirname(current)
 }
}
const notices=path.join(out,'THIRD_PARTY')
fs.mkdirSync(notices)
const inventory=[]
for(const [name,src] of [...packages].sort(([a],[b])=>a.localeCompare(b))){
 const pkg=JSON.parse(fs.readFileSync(path.join(src,'package.json'),'utf8'))
 const entries=fs.readdirSync(src).filter(n=>/^(licen[sc]e|copying|notice)(?:[._-].*)?$/i.test(n))
 if(!entries.length&&name==='isarray'&&fs.existsSync(path.join(npmRoot,'isarray','LICENSE')))entries.push(path.join(npmRoot,'isarray','LICENSE'))
 if(!entries.length&&/^@napi-rs\/canvas-/.test(name))entries.push(path.join(npmRoot,'@napi-rs/canvas','LICENSE'))
 const pkgOut=path.join(notices,name.replace(/[^a-z0-9._-]/ig,'_'))
 fs.mkdirSync(pkgOut)
 for(const f of entries){const file=path.isAbsolute(f)?f:path.join(src,f);if(fs.statSync(file).isFile())fs.copyFileSync(file,path.join(pkgOut,path.basename(f)))}
 fs.copyFileSync(path.join(src,'package.json'),path.join(pkgOut,'package.json'))
 inventory.push({name,version:pkg.version,license:pkg.license??null,notices:entries.map(f=>path.basename(f))})
}
fs.writeFileSync(path.join(notices,'inventory.json'),JSON.stringify(inventory,null,2)+'\n')

