import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { safePath } from './paths'
const fileName=z.string().min(1).max(1024)
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
export function readBounded(root:string,p:string,max=2_000_000) {
 const target=safePath(root,p)
 if(!fs.statSync(target).isFile())throw Error('Not a regular file')
 const fd=fs.openSync(target,'r')
 try {
  if(!fs.fstatSync(fd).isFile())throw Error('Not a regular file')
  const buf=Buffer.alloc(max+1);let n=0
  while(n<buf.length){const k=fs.readSync(fd,buf,n,buf.length-n,null);if(!k)break;n+=k}
  if(n>max)throw Error('File size limit exceeded')
  return buf.subarray(0,n)
 }finally{fs.closeSync(fd)}
}
export function textFile(root:string,p:string){
 if(!['.txt','.md','.json','.csv','.jsonl'].includes(path.extname(p).toLowerCase()))throw Error('Expected UTF-8 text artifact')
 const b=readBounded(root,p)
 return {text:new TextDecoder('utf-8',{fatal:true}).decode(b).replace(/^\uFEFF/,''),sha256:hash(b)}
}
const tokens=(s:string)=>s.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
export function searchCorpus(root:string,args:unknown){
 const a=z.object({paths:z.array(fileName).min(1).max(20),query:z.string().min(1).max(500),limit:z.number().int().min(1).max(20).default(5)}).strict().parse(args)
 const q=[...new Set(tokens(a.query))];if(!q.length)throw Error('Empty search terms')
 const hits:{path:string;sha256:string;line:number;score:number;text:string}[]=[]
 for(const p of [...new Set(a.paths)]){
  const doc=textFile(root,p)
  for(const [i,line] of doc.text.split(/\r?\n/).entries()){
   const words=new Set(tokens(line)),score=q.filter(t=>words.has(t)).length
   if(score)hits.push({path:p,sha256:doc.sha256,line:i+1,score,text:line.slice(0,1000)})
  }
 }
 hits.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.line-b.line)
 return {method:'lexical exact token overlap (not vector RAG)',matched:hits.length,hits:hits.slice(0,a.limit)}
}
function distance(a:string[],b:string[]){
 if(!a.length)return b.length
 if(!b.length)return a.length
 if(a.length*b.length>25_000_000)throw Error('Comparison exceeds computation limit; split into sections')
 let prev=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=next}
 return prev[b.length]
}
export function compareOcr(root:string,args:unknown){
 const a=z.object({reference:fileName,candidate:fileName}).strict().parse(args)
 const ref=textFile(root,a.reference),cand=textFile(root,a.candidate)
 const normalize=(s:string)=>s.normalize('NFC').replace(/\r\n/g,'\n').trim()
 const x=normalize(ref.text),y=normalize(cand.text)
 if(!x)throw Error('Ground truth is empty')
 const chars=Array.from(x),words=x.split(/\s+/),ce=distance(chars,Array.from(y)),we=distance(words,y?y.split(/\s+/):[])
 return {referenceSha256:ref.sha256,candidateSha256:cand.sha256,referenceCharacters:chars.length,referenceWords:words.length,characterErrors:ce,wordErrors:we,cer:ce/chars.length,wer:we/words.length,normalization:'NFC, CRLF to LF, outer trim; case-sensitive; words split on whitespace'}
}
export function evaluateRetrieval(args:unknown){
 const a=z.object({expected:z.array(z.string().min(1).max(1024)).min(1).max(1000),retrieved:z.array(z.string().min(1).max(1024)).max(1000),k:z.number().int().min(1).max(1000)}).strict().parse(args)
 const expected=new Set(a.expected),top=a.retrieved.slice(0,a.k),found=new Set(top.filter(id=>expected.has(id))),rank=top.findIndex(id=>expected.has(id))
 return {k:a.k,relevant:expected.size,retrieved:top.length,uniqueRelevant:found.size,precisionAtK:found.size/a.k,recallAtK:found.size/expected.size,reciprocalRank:rank<0?0:1/(rank+1),duplicates:top.length-new Set(top).size}
}

export async function extractDocument(root:string,args:unknown){
 const a=z.object({path:fileName,startPage:z.number().int().min(1).max(10000).default(1),pageCount:z.number().int().min(1).max(10).default(3)}).strict().parse(args)
 const ext=path.extname(a.path).toLowerCase()
 if(ext!=='.pdf')throw Error('Only digital PDF supported; OCR not performed')
 const bytes=readBounded(root,a.path,10_000_000)
 return readPdfBytes(bytes,a.startPage,a.pageCount)
}
export async function readPdfBytes(bytes:Buffer,startPage:number,pageCount:number){
 const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs')
 const require=createRequire(typeof __filename==='string'?__filename:import.meta.url)
 const pdfRoot=path.dirname(require.resolve('pdfjs-dist/package.json'))
 const loading=pdfjs.getDocument({standardFontDataUrl:path.join(pdfRoot,'standard_fonts')+path.sep,cMapUrl:path.join(pdfRoot,'cmaps')+path.sep,cMapPacked:true,data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true})
 try{
  const doc=await loading.promise
  if(startPage>doc.numPages)throw Error('Page outside document')
  const pages:{page:number;text:string;truncated:boolean}[]=[]
  for(let n=startPage;n<=Math.min(doc.numPages,startPage+pageCount-1);n++){
   const page=await doc.getPage(n)
   const items=await page.getTextContent()
   const text=items.items.map(i=>'str' in i?i.str+(i.hasEOL?'\n':' '):'').join('').trim()
   pages.push({page:n,text:text.slice(0,4000),truncated:text.length>4000})
   page.cleanup()
  }
  return {sha256:hash(bytes),totalPages:doc.numPages,pages,method:'PDF embedded text only; empty text does not confirm a scanned page'}
 }finally{await loading.destroy()}
}
