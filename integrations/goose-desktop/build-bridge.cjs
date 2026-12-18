const fs=require('node:fs');
const path=require('node:path');
const esbuild=require('esbuild');
const assert=require('node:assert/strict');
const out=path.resolve(process.argv[2]);
const sha=process.env.GITHUB_SHA;
assert.match(sha??'',/^[a-f0-9]{40}$/);
fs.mkdirSync(out,{recursive:true});
for(const [name,file] of [['dch-main.cjs','bridge-main.ts'],['dch-mcp.cjs','mcp.ts']]){
 esbuild.buildSync({entryPoints:[path.join(__dirname,file)],outfile:path.join(out,name),
  external:['electron'],platform:'node',bundle:true,target:'node22',format:'cjs',legalComments:'linked',
  define:{__GOOSE_DCH_BUILD__:JSON.stringify({version:'15-preview',sha})}});
}
