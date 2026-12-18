const fs=require('node:fs');
const path=require('node:path');
const esbuild=require('esbuild');
const assert=require('node:assert/strict');
const out=path.resolve(process.argv[2]);
const sha=process.env.GITHUB_SHA;
assert.match(sha??'',/^[a-f0-9]{40}$/);
fs.mkdirSync(out,{recursive:true});
const dependencies=new Map();
for(const [name,file] of [['dch-main.cjs','bridge-main.ts'],['dch-mcp.cjs','mcp.ts']]){
 const result=esbuild.buildSync({entryPoints:[path.join(__dirname,file)],outfile:path.join(out,name),metafile:true,
  external:['electron','pdfjs-dist','pdfjs-dist/*'],platform:'node',bundle:true,target:'node22',format:'cjs',legalComments:'linked',
  define:{__GOOSE_DCH_BUILD__:JSON.stringify({version:'15-preview',sha})}});
 for(const source of Object.keys(result.metafile.inputs).filter(x=>x.includes('node_modules/'))){
  let dir=path.dirname(path.resolve(source));
  while(dir.includes('node_modules')&&dir!==path.dirname(dir)){
   const meta=path.join(dir,'package.json');
   if(fs.existsSync(meta)){
    const data=JSON.parse(fs.readFileSync(meta,'utf8'));
    if(data.name&&data.version){dependencies.set(data.name+'@'+data.version,{dir,name:data.name,version:data.version,license:data.license??'SEE UPSTREAM'});break;}
   }
   dir=path.dirname(dir);
  }
 }
}
const licenseDir=path.join(out,'dch-licenses');fs.mkdirSync(licenseDir,{recursive:true});
const inventory=[];
for(const {dir,name,version,license} of dependencies.values()){
 const prefix=(name+'@'+version).replace(/[^a-zA-Z0-9._-]/g,'_');
 const notices=fs.readdirSync(dir).filter(x=>/^(?:license|licence|notice|copying)(?:[.\-_]|$)/i.test(x)&&fs.statSync(path.join(dir,x)).isFile());
 for(const x of notices)fs.copyFileSync(path.join(dir,x),path.join(licenseDir,prefix+'-'+x));
 inventory.push({name,version,license,notices:notices.map(x=>prefix+'-'+x)});
}
fs.writeFileSync(path.join(licenseDir,'inventory.json'),JSON.stringify(inventory,null,2));

// The PDF.js worker resolves beside its ESM module, not inside the compiled CJS.
// Copy only the pinned runtime and ancillary font/CMap data.
const pdf=path.dirname(require.resolve('pdfjs-dist/package.json'));
for(const rel of ['package.json','LICENSE','legacy/build/pdf.mjs','legacy/build/pdf.worker.mjs','cmaps','standard_fonts']){
 const dest=path.join(out,'node_modules','pdfjs-dist',rel);
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.cpSync(path.join(pdf,rel),dest,{recursive:true});
}
const canvasRoot=path.join(path.dirname(pdf),'@napi-rs');
const native=fs.readdirSync(canvasRoot).filter(n=>n==='canvas'||
 n===`canvas-${process.platform}-${process.arch}-${process.platform==='win32'?'msvc':'gnu'}`);
for(const n of native){
 fs.cpSync(path.join(canvasRoot,n),path.join(out,'node_modules','@napi-rs',n),{recursive:true});
}
