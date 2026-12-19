const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {buildSync}=require('esbuild');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lesson-media16-'));
 try{
  const out=path.join(dir,'media.cjs');
  buildSync({stdin:{contents:"export * from './lesson-media';export * from './lesson-draft';export * from './school-catalog'",resolveDir:__dirname,loader:'ts'},outfile:out,bundle:true,platform:'node',format:'cjs'});
  const {comfyArtwork,figureInLesson,stageNewLesson}=require(out),proof=[];
  const id='fdbd97a2-4719-4420-a9b4-c4c06acd6811';
  const png=Buffer.alloc(33);Buffer.from('89504e470d0a1a0a','hex').copy(png);png.write('IHDR',12);png.writeUInt32BE(768,16);png.writeUInt32BE(512,20);
  const fixture=async(u,i)=>{
   assert.equal(new URL(u).origin,'http://127.0.0.1:8188');assert.equal(i.redirect,'error');
   const p=new URL(u).pathname;proof.push(p);
   if(p==='/prompt'){
    assert.equal(i.method,'POST');
    const {prompt}=JSON.parse(i.body);
    assert.deepEqual(Object.values(prompt).map(n=>n.class_type),['CheckpointLoaderSimple','CLIPTextEncode','CLIPTextEncode','EmptyLatentImage','KSampler','VAEDecode','PreviewImage']);
    assert.equal(prompt['2'].inputs.text,'Тестовое изображение');
    return Response.json({prompt_id:id,node_errors:{}});
   }
   if(p==='/history/'+id)return Response.json({[id]:{status:{completed:true},outputs:{7:{images:[{type:'temp',subfolder:'',filename:'dch-test.png'}]}}}});
   if(p==='/view'){assert.equal(new URL(u).searchParams.get('filename'),'dch-test.png');return new Response(png);}
   throw Error('unexpected path');
  };
  const signal=new AbortController().signal;
  assert.deepEqual(await comfyArtwork('Тестовое изображение','example.safetensors',signal,fixture),png);
  assert.deepEqual(proof,['/prompt','/history/'+id,'/view']);
  await assert.rejects(comfyArtwork('Тестовое изображение',undefined,signal,fixture),/SVG/);
  await assert.rejects(comfyArtwork('Тестовое изображение','example.safetensors',signal,async()=>new Response('',{status:404})),/SVG/);
  const html='<main><section id="intro"><p>Text</p><figure id="a"><svg></svg></figure></section></main>';
  const changed=figureInLesson(html,'intro','a','assets/dch-'+('1'.repeat(24))+'.svg','Меньше < текста','Caption',720,268);
  assert.ok(changed.includes('alt="Меньше &lt; текста"'));
  assert.equal(changed.replace(/<figure.*<\/figure>/,'<figure id="a"><svg></svg></figure>'),html);
  assert.throws(()=>figureInLesson(html,'intro','wrong','assets/dch-'+('1'.repeat(24))+'.svg','alt','caption',720,268));
  const template='<!doctype html><html lang="{{LOCALE}}"><head><link rel="canonical" href="{{CANONICAL_URL}}"></head><body><main><h1>{{LESSON_TITLE}}</h1>{{LECTURE_CONTENT}}{{GLOSSARY_CARDS}}{{SELF_CHECK_QUESTIONS}}</main></body></html>';
  const entry={title:'Draft learning',description:'Draft, not a release',lead:'Basic example',metadata:['Track A','Practice','Draft'],
   outcomes:['Plan a test','Read the result','Explain variation'],sections:Array.from({length:3},(_,i)=>({title:'Section '+i,paragraphs:['Plain text only.']})),
   glossary:[{term:'Scope',definition:'Allowed example'},{term:'Metric',definition:'Measured quantity'}],
   questions:[{question:'How much?',answer:'There is no number here.'},{question:'Why?',answer:'Use a source.'}],sources:[{url:'https://dchai.ru/',label:'School'}]};
  const input={track:'A',code:'11.1.3',id:'les-a-9997',locales:{ru:entry,en:entry,zh:entry}};
  const catalog=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):JSON.stringify({schema_version:3,status:'migration_staging',
   themes:[{uid:'thm-a-11',track_uid:'trk-a',code:'11'}],modules:[{uid:'mod-a-11-01',theme_uid:'thm-a-11',number:1}],lessons:[]},null,2);
  const staged=stageNewLesson(template,catalog,input,()=>false);
  assert.equal(staged.files.length,4);
  const parsed=JSON.parse(staged.modified);
  const created=parsed.lessons.pop();
  assert.equal(created.status,'draft');assert.equal(created.access,'registered');
  assert.deepEqual(parsed,JSON.parse(catalog));
  assert.deepEqual(Object.values(created.url_i18n),staged.files.slice(0,3).map(f=>f.path));
  assert.throws(()=>stageNewLesson(template,catalog,input,()=>true),/существует/);
  console.log('DCH16_MEDIA_CONTRACT_PASS comfy_routes=3 comfy_offline=1 svg_replace_preserves_paragraph=1 catalog_trilingual_draft=1');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;});
