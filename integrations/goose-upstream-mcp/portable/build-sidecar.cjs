const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const esbuild=require('esbuild')

const out=path.resolve(process.argv[2]??'')
assert.ok(process.argv[2] && !fs.existsSync(out),'Pass a fresh sidecar output directory')
const npmRoot=path.join(__dirname,'node_modules')
fs.mkdirSync(out,{recursive:true})
const meta=esbuild.buildSync({
  entryPoints:[path.join(__dirname,'..','stdio.ts')],nodePaths:[npmRoot],
  bundle:true,platform:'node',target:'node24',format:'cjs',metafile:true,
  external:['playwright'],outfile:path.join(out,'dch-lesson-mcp.cjs'),legalComments:'external',
}).metafile
const packages=new Map()
for(const name of ['playwright','playwright-core']){
 const src=path.join(npmRoot,name)
 const dest=path.join(out,'node_modules',name)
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
 const pkgOut=path.join(notices,name.replace(/[^a-z0-9._-]/ig,'_'))
 fs.mkdirSync(pkgOut)
 for(const f of entries)if(fs.statSync(path.join(src,f)).isFile())fs.copyFileSync(path.join(src,f),path.join(pkgOut,f))
 fs.copyFileSync(path.join(src,'package.json'),path.join(pkgOut,'package.json'))
 inventory.push({name,version:pkg.version,license:pkg.license??null,notices:entries})
}
fs.writeFileSync(path.join(notices,'inventory.json'),JSON.stringify(inventory,null,2)+'\n')
