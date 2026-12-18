import MiniSearch from 'minisearch'
import {newStemmer} from 'snowball-stemmers'
import {eng,rus} from 'stopword'
import {Matrix,SingularValueDecomposition} from 'ml-matrix'
import type {ProjectExcerpt} from '../shared/project-context'

export const RETRIEVAL_INDEX_VERSION=2
export const EXCERPT_BUDGET=4700
const DOC_LIMIT=104,TERM_LIMIT=448
const ru=newStemmer('russian'),en=newStemmer('english')
const normalize=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/ё/g,'е')
const stops=new Set([...eng,...rus].map(normalize))
const roots=new Map<string,string>()
export const tokenize=(s:string)=>normalize(s).match(/[\p{L}\p{N}_]+/gu)??[]
export function term(word:string){
 if(stops.has(word)||word.length>90)return null
 if(word.length<3||!/^(?:[а-я]+|[a-z]+)$/u.test(word))return word
 const old=roots.get(word);if(old!==undefined)return old
 const root=(/^[а-я]+$/u.test(word)?ru:en).stem(word)
 // Keep common word forms cached but do not retain an unbounded vocabulary.
 if(roots.size>=50000)roots.clear()
 roots.set(word,root||word);return root||word
}
export const projectIndexOptions={fields:['name','body'],tokenize,processTerm:term}

type IndexDoc={id:string;name:string;body:string}
type DocTerms={id:string;freq:Map<string,number>}
const terms=(s:string)=>tokenize(s).flatMap(w=>term(w)??[])
function vectorize(d:IndexDoc):DocTerms{
 const freq=new Map<string,number>()
 for(const t of terms(d.body+' '+d.name))freq.set(t,(freq.get(t)??0)+1)
 return {id:d.id,freq}
}
function spread<T extends IndexDoc>(docs:T[],initial:string[]){
 const byId=new Map(docs.map(e=>[e.id,e])),seen=new Set<string>(),out:T[]=[]
 const add=(id:string)=>{const entry=byId.get(id);if(entry&&!seen.has(id)){seen.add(id);out.push(entry)}}
 for(const id of initial.slice(0,40))add(id)
 // Sample across the whole scoped corpus, including documents with zero direct term matches.
 const remaining=Math.min(docs.length,DOC_LIMIT-out.length)
 for(let i=0;i<remaining;i++)add(docs[Math.min(docs.length-1,Math.floor((i+0.5)*docs.length/remaining))].id)
 // Fill holes caused by overlap with lexical anchors without exceeding the matrix bound.
 for(let i=0;i<docs.length&&out.length<DOC_LIMIT;i++)add(docs[i].id)
 return out
}

// Local latent semantic indexing over a bounded candidate matrix.
// It propagates query anchors via co-occurrence, not a bilingual dictionary or model call.
function latentCandidates(docs:IndexDoc[],query:string,anchors:string[]):string[]{
 if(docs.length<3||!anchors.length)return []
 const sample=spread(docs,anchors).map(vectorize)
 const queryFreq=vectorize({id:'',body:query,name:''}).freq
 const occurrences=new Map<string,number>()
 for(const d of sample)for(const token of d.freq.keys())occurrences.set(token,(occurrences.get(token)??0)+1)
 const vocab=[...occurrences].filter(([w,n])=>n>=2||queryFreq.has(w)).sort((a,b)=>
  Number(queryFreq.has(b[0]))-Number(queryFreq.has(a[0]))||b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,TERM_LIMIT)
 if(vocab.length<2||!vocab.some(([w])=>queryFreq.has(w)))return []
 const weight=(count:number,n:number)=>count>0?(1+Math.log(count))*(1+Math.log((1+sample.length)/(1+n))):0
 const matrix=new Matrix(vocab.map(([w,n])=>sample.map(d=>weight(d.freq.get(w)??0,n))))
 try{
  const svd=new SingularValueDecomposition(matrix,{autoTranspose:true})
  const u=svd.leftSingularVectors,v=svd.rightSingularVectors,values=svd.diagonal
  const rank=values.filter(x=>x>values[0]*1e-4).length
  // At least one component must be discarded for latent (rather than exact lexical) matching.
  const k=Math.min(14,Math.max(2,Math.floor(Math.sqrt(sample.length))),rank-1)
  if(k<2)return []
  const q=new Array<number>(k).fill(0)
  for(const [i,[word,n]] of vocab.entries()){
   const w=weight(queryFreq.get(word)??0,n)
   if(w)for(let f=0;f<k;f++)q[f]+=u.get(i,f)*w
  }
  const qnorm=Math.hypot(...q)
  if(qnorm<=1e-6)return []
  const direct=new Set(anchors)
  return sample.map((d,i)=>{
   let dot=0,norm=0
   for(let f=0;f<k;f++){
    const x=v.get(i,f)*values[f];dot+=x*q[f];norm+=x*x
   }
   return {id:d.id,score:norm>1e-9?dot/(Math.sqrt(norm)*qnorm):0}
  }).filter(x=>!direct.has(x.id)&&x.score>=0.20).sort((a,b)=>b.score-a.score).slice(0,2).map(x=>x.id)
 }catch{return []} // A numerical boundary must not disable the lexical route.
}

export function rankProject<T extends IndexDoc>(index:MiniSearch<T>,docs:T[],q:string){
 const query=q.slice(0,3000)
 const options={prefix:(t:string)=>t.length>=4&&!/^\p{N}+$/u.test(t),boost:{body:2,name:1}}
 const precise=index.search(query,options)
 // Typo tolerance is a second local index lookup, never an additional model request.
 const matches=precise.length?precise:index.search(query,{...options,fuzzy:t=>t.length>=5&&!/\p{N}/u.test(t)?0.18:false})
 const lexical=matches.map(x=>String(x.id)),semantic=latentCandidates(docs,query,lexical)
 return {ids:[...lexical.slice(0,3),...semantic,...lexical.slice(3)],semantic}
}

// Charge the fragment as serialized, including provenance and space for its generated source ID.
export function excerptCost(e:ProjectExcerpt){return JSON.stringify(e).length+48}
