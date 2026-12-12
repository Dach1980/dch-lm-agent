import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {z} from 'zod'
import {textFile} from './engineering'
const input=z.object({paths:z.array(z.string().min(1).max(1024)).min(1).max(5),query:z.string().min(1).max(500),model:z.string().min(1).max(200),limit:z.number().int().min(1).max(10).default(5)}).strict()
export function vectorArgs(a:unknown){return input.parse(a)}
export function cosine(a:number[],b:number[]){
 if(!a.length||a.length!==b.length||a.some(x=>!Number.isFinite(x))||b.some(x=>!Number.isFinite(x)))throw Error('Invalid embedding dimensions')
 let dot=0,aa=0,bb=0
 for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i]}
 const score=dot/(Math.sqrt(aa)*Math.sqrt(bb))
 if(!Number.isFinite(score))throw Error('Invalid embedding norm')
 return score
}
export function embeddingUrl(base:string){
 const u=new URL(base)
 if(!['http:','https:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.username||u.password||u.search||u.hash)throw Error('Embeddings require an explicit loopback LM Studio endpoint')
 if(!u.pathname.endsWith('/v1'))u.pathname=u.pathname.replace(/\/$/,'')+'/v1'
 u.pathname+='/embeddings';return u
}
export async function vectorSearch(root:string,base:string,apiKey:string,args:unknown,signal:AbortSignal,cache?:string){
 const a=vectorArgs(args),url=embeddingUrl(base)
 const chunks:{path:string;line:number;sha256:string;text:string}[]=[]
 for(const p of [...new Set(a.paths)]){
  const d=textFile(root,p)
  for(const [i,line] of d.text.split(/\r?\n/).entries()){
   if(!line.trim())continue
   for(let n=0;n<line.length;n+=1000){
    chunks.push({path:p,line:i+1,sha256:d.sha256,text:line.slice(n,n+1000)})
    if(chunks.length>100)throw Error('Corpus exceeds 100 chunks; select smaller files')
   }
  }
 }
 if(!chunks.length)throw Error('Empty corpus')
 const key=createHash('sha256').update(JSON.stringify([root,url.href,a.model,chunks])).digest('hex')
 const file=cache&&path.join(cache,key+'.json')
 let saved:number[][]|undefined
 if(file&&fs.existsSync(file)&&fs.statSync(file).size<24000000){
  try{saved=z.array(z.array(z.number().finite()).min(1).max(8192)).length(chunks.length).parse(JSON.parse(fs.readFileSync(file,'utf8')))}catch{}
 }
 const texts=saved?[a.query]:[a.query,...chunks.map(c=>c.text)]
 const vectors:number[][]=[]
 for(let offset=0;offset<texts.length;offset+=16){
  const batch=texts.slice(offset,offset+16)
  const r=await fetch(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(apiKey||'lm-studio')},body:JSON.stringify({model:a.model,input:batch}),signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])})
  if(!r.ok)throw Error('Embeddings HTTP '+r.status)
  const j=z.object({data:z.array(z.object({index:z.number().int().nonnegative(),embedding:z.array(z.number().finite()).min(1).max(8192)})).max(16)}).parse(await r.json())
  const ordered=j.data.sort((x,y)=>x.index-y.index)
  if(ordered.length!==batch.length||ordered.some((x,i)=>x.index!==i))throw Error('Invalid embedding response')
  vectors.push(...ordered.map(x=>x.embedding))
 }
 if(saved)vectors.push(...saved)
 const result={cacheHit:!!saved,method:'local embeddings cosine',model:a.model,chunks:chunks.length,hits:chunks.map((c,i)=>({...c,score:cosine(vectors[0],vectors[i+1])})).sort((x,y)=>y.score-x.score).slice(0,a.limit)}

 if(file&&!saved){
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,JSON.stringify(vectors.slice(1)),{mode:0o600})
 }
 return result
}
