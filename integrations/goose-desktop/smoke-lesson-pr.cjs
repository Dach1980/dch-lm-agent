const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'dch-draft-pr-'));
 try{
  const bundle=path.join(temp,'lesson-pr.cjs');
  require('esbuild').buildSync({entryPoints:[path.join(__dirname,'lesson-pr.ts')],outfile:bundle,bundle:true,platform:'node',format:'cjs'});
  const {publishLessonDraft,lessonPackage}=require(bundle);
  const a='a'.repeat(40),b='b'.repeat(40),git={githubRepo:'Fixture/school',githubBranch:'main'};
  const d={destination:git,visibility:'public',expectedBase:a,files:[
   {path:'lessons/example.html',body:'<p>Азбука</p>\n'},
   {path:'lessons/assets/example.svg',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'}
  ]};
  const {digest,branch}=lessonPackage(d);
  let base=a,head=null,pr=null,write=[],revoked=false,tamper=false,denied=false;
  const guard=()=>{if(revoked)throw Error('REVOKED')};
  const res=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});
  const fixture=async(url,init)=>{
   assert.equal(init.redirect,'error');
   assert.equal(init.headers.Authorization,'Bearer fixture-only');
   const p=new URL(url).pathname.replace('/repos/Fixture/school','');
   if(init.method==='POST')write.push(p);
   if(p==='')return res({full_name:git.githubRepo,visibility:'public'});
   if(p==='/git/ref/heads/main')return res({object:{sha:base}});
   if(p==='/git/ref/heads/'+branch)return head?res({object:{sha:head}}):res({},404);
   if(p==='/git/refs'){
    if(denied)return res({},403);
    assert.deepEqual(JSON.parse(init.body),{ref:'refs/heads/'+branch,sha:a});head=a;return res({});
   }
   if(p==='/graphql'){
    const {input}=JSON.parse(init.body).variables;
    assert.equal(input.expectedHeadOid,a);assert.equal(input.branch.branchName,branch);
    assert.deepEqual(input.fileChanges.additions.map(x=>({path:x.path,body:Buffer.from(x.contents,'base64').toString()})),d.files);
    head=b;throw Error('fixture loses committed response');
   }
   if(p==='/commits/'+b)return res({sha:b,parents:[{sha:a}],files:d.files.map(f=>({filename:f.path,status:'added'}))});
   if(p.startsWith('/contents/')){
    const name=p.slice('/contents/'.length),file=d.files.find(x=>x.path===name);
    assert.equal(new URL(url).searchParams.get('ref'),b);
    return res({path:name,type:'file',encoding:'base64',content:Buffer.from(tamper?'bad':file.body).toString('base64')});
   }
   if(p==='/pulls'&&init.method==='GET')return res(pr?[pr]:[]);
   if(p==='/pulls'){
    const x=JSON.parse(init.body);
    assert.equal(x.draft,true);assert.equal(x.head,branch);assert.equal(x.base,'main');
    pr={number:1,draft:true,state:'open',head:{sha:b,ref:branch,repo:{full_name:git.githubRepo}},
     base:{ref:'main',repo:{full_name:git.githubRepo}}};throw Error('fixture loses created PR response');
   }
   throw Error('unexpected fixture route '+p);
  };
  const submit=(hash=digest)=>publishLessonDraft(d,hash,'fixture-only',guard,new AbortController().signal,fixture);
  await assert.rejects(submit('0'.repeat(64)),/APPROVAL/);assert.deepEqual(write,[]);
  revoked=true;await assert.rejects(submit(),/REVOKED/);assert.deepEqual(write,[]);revoked=false;
  base='d'.repeat(40);await assert.rejects(submit(),/BASE_MOVED/);assert.deepEqual(write,[]);base=a;
  denied=true;await assert.rejects(submit(),/PERMISSION_DENIED/);assert.deepEqual(write,['/git/refs']);write=[];denied=false;
  const receipt=await submit();
  assert.equal(receipt.sha,b);assert.equal(receipt.url,'https://github.com/Fixture/school/pull/1');
  assert.deepEqual(write,['/git/refs','/graphql','/pulls']);
  write=[];assert.deepEqual(await submit(),receipt);assert.deepEqual(write,[]);
  tamper=true;await assert.rejects(submit(),/COMMIT_UNCONFIRMED/);assert.deepEqual(write,[]);
  console.log('DCH16_PR_FIXTURE_PASS atomic=2 exact_bytes=1 no_approval=0 revoked=0 moved=0 denied=1 lost_commit=1 lost_pr=1 duplicate=0 readback_mismatch=blocked');
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;});
