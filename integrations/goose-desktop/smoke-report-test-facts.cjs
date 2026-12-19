const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const dir=mkdtempSync(join(tmpdir(),'dch-facts-'));
try{
 const outfile=join(dir,'facts.cjs');
 require('esbuild').buildSync({entryPoints:[join(__dirname,'report-test-facts.ts')],outfile,bundle:true,platform:'node',format:'cjs'});
 const {contradictingTestCounts:f}=require(outfile);
 const row=(tests,pass,fail,skipped)=>({id:'s_example',text:`# tests ${tests}\n# pass ${pass}\n# fail ${fail}\n# skipped ${skipped}`});
 assert.match(f('1 из 1 пропущен [s_example]',[row(1,1,0,0)])[0],/в источнике \[s_example\] 0/);
 assert.equal(f('1 из 1 пропущен [s_example]',[row(1,0,0,1)]).length,0);
 assert.equal(f('tests 7, pass 6, fail 0, skipped 1 [s_example]',[row(7,6,0,1)]).length,0);
 assert.equal(f('tests 7, pass 7, fail 0, skipped 0 [s_example]',[row(7,6,0,1)]).length,2);
 assert.equal(f('1 из 1 пропущен [s_example]',[{id:'s_example',text:'tests 1'}]).length,0);
 assert.equal(f('1 из 1 пропущен', [row(1,1,0,0)]).length,0);
 const inline={id:'s_example',text:'Actual output: **tests 1, pass 1, fail 0, skipped 0, exit 0**'};
 assert.equal(f('**1 из 1 пропущен** [s_example]',[inline]).length,1);
 assert.equal(f('1 из 1 прошёл [s_example]',[inline]).length,0);
 assert.match(f('1 из 1 прошёл [s_example]',[row(1,0,0,1)])[0],/в источнике \[s_example\] 0/);
 assert.equal(f('1 из 1 пропущен [s_example]',[{...inline,text:inline.text+'\n'+row(1,0,0,1).text}]).length,0);
 console.log('DCH16_REPORT_COUNTERS_PASS neg_and_pos mixed no_evidence no_unbound_claim');
}finally{rmSync(dir,{recursive:true,force:true});}
