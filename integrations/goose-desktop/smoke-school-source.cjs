const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {buildSync}=require('esbuild');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'school-source16-'));
 try{
  const out=path.join(dir,'source.cjs');
  buildSync({entryPoints:[path.join(__dirname,'school-source.ts')],outfile:out,bundle:true,platform:'node',format:'cjs'});
  const {schoolSource}=require(out),repo='Dach1980/ai-research-dch-school';
  const base='https://api.github.com/repos/'+repo;
  const url='https://github.com/'+repo+'/blob/main/lessons/example.html';
  const control=new AbortController();
  const calls=[];
  let rejected=false,anon=false,access=true;
  const fetcher=async(u,i)=>{
   calls.push([u,i.method,i.headers.Authorization]);
   assert.equal(i.redirect,'error');
   if(u===base){
    if(anon)return Response.json({full_name:repo,visibility:'public',private:false});
    if(i.headers.Authorization==='Bearer fixture-key'&&!rejected)return Response.json({full_name:repo,visibility:'private',private:true});
    return Response.json({}, {status:i.headers.Authorization?403:404});
   }
   assert.equal(u,base+'/commits/main');
   return Response.json({sha:'a'.repeat(40),commit:{tree:{sha:'b'.repeat(40)}}});
  };
  const guard=()=>{if(!access)throw Error('REVOKED')};
  const get=(token='fixture-key',link=url)=>schoolSource(link,()=>token,guard,control.signal,fetcher);
  await assert.rejects(get('','https://github.com/x/y/blob/main/lessons/ex.html'),/точная ссылка/);
  assert.deepEqual(calls,[]);
  await assert.rejects(get(''),/Урок закрыт/);
  assert.deepEqual(calls,[[base,'GET',undefined]]);
  rejected=true;await assert.rejects(get(),e=>e.name==='Error'&&e.rejected===true);
  rejected=false;calls.length=0;
  const result=await get();
  assert.equal(result.visibility,'private');
  assert.equal(result.file,'lessons/example.html');
  assert.deepEqual(calls,[[base,'GET',undefined],[base,'GET','Bearer fixture-key'],[base+'/commits/main','GET','Bearer fixture-key']]);
  assert.throws(()=>{access=false;result.reader.token()},/REVOKED/);
  access=true;calls.length=0;anon=true;
  assert.equal((await get()).visibility,'public');
  assert.ok(calls.every(c=>c[2]===undefined));
  assert.equal(calls.length,2);
  console.log('DCH16_SCHOOL_READ_CONTRACT_PASS scoped no_token blocked denied revoked public_no_token');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;});
