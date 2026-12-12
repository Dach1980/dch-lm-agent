import { parse } from 'csv-parse/sync'
import { z } from 'zod'
import fs from 'node:fs'
import { safePath } from './paths'
import { createHash } from 'node:crypto'

const input = z.object({ path: z.string().min(1).max(1024), format: z.enum(['csv','json','jsonl']), delimiter: z.enum([',',';','\t']).optional() }).strict()
const MAX_BYTES = 2_000_000
function dataset(root: string, args: unknown) {
  const a = input.parse(args)
  const fd = fs.openSync(safePath(root,a.path), 'r')
  let bytes: Buffer
  try {
    if (!fs.fstatSync(fd).isFile()) throw Error('Not a regular file')
    const buffer = Buffer.alloc(MAX_BYTES+1)
    let n=0
    while(n<buffer.length) { const k=fs.readSync(fd,buffer,n,buffer.length-n,null); if(!k) break; n+=k }
    if(n>MAX_BYTES) throw Error('Dataset exceeds 2 MB limit')
    bytes=buffer.subarray(0,n)
  } finally { fs.closeSync(fd) }
  const raw = new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'')
  const rows: unknown = a.format==='csv' ? parse(raw,{columns:true,delimiter:a.delimiter??',',skip_empty_lines:true,bom:true,cast:(v,c)=>!c.header && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v) && Number.isFinite(Number(v)) ? Number(v):v}) : a.format==='jsonl' ? raw.split(/\r?\n/).filter(x=>x.trim()).map(x=>JSON.parse(x)) : JSON.parse(raw)
  if(!Array.isArray(rows)||rows.length>20000||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r))) throw Error('Expected up to 20000 object rows')
  const keys = new Set<string>()
  for(const r of rows) for(const k of Object.keys(r)) { keys.add(k); if(keys.size>100) throw Error('Too many columns') }
  return {a,rows,keys,bytes}
}
export function profileData(root:string,args:unknown){
  const {a,rows,keys,bytes}=dataset(root,args)
  const columns = Array.from(keys).map(name=>{
    let missing=0,numeric=0,min=Infinity,max=-Infinity,mean=0
    const types=new Map<string,number>()
    for(const row of rows) {
      const v=Object.prototype.hasOwnProperty.call(row,name)?row[name]:undefined
      if(v===undefined||v===null||v==='') {missing++;continue}
      const t=Array.isArray(v)?'array':typeof v
      types.set(t,(types.get(t)??0)+1)
      if(typeof v==='number'&&Number.isFinite(v)) {numeric++;min=Math.min(min,v);max=Math.max(max,v);mean=mean*(1-1/numeric)+v/numeric}
    }
    return {name,missing,numeric,types:Object.fromEntries(types),min:numeric?min:null,max:numeric?max:null,mean:numeric&&Number.isFinite(mean)?mean:null}
  })
  return {format:a.format,rows:rows.length,sha256:createHash('sha256').update(bytes).digest('hex'),columns}
}

// No SQL, identifiers or filesystem paths are accepted by the database.
export async function distribution(root:string,args:unknown,column:string) {
 const {rows,keys,bytes}=dataset(root,args)
 if(!keys.has(column))throw Error('Unknown column')
 const values=rows.map(r=>r[column]).filter(v=>typeof v==='number'&&Number.isFinite(v))
 if(!values.length)throw Error('No numeric observations')
 const {DuckDBInstance}=await import('@duckdb/node-api')
 const db=await DuckDBInstance.create(':memory:',{enable_external_access:'false',threads:'1'})
 try {
  const c=await db.connect()
  try {
   const result=await c.runAndReadAll('SELECT median(v) AS median, quantile_cont(v,0.95) AS p95, stddev_pop(v) AS deviation, sum(v) AS total FROM unnest($1::DOUBLE[]) AS x(v)',[JSON.stringify(values)])
   return {column,count:values.length,excluded:rows.length-values.length,sha256:createHash('sha256').update(bytes).digest('hex'),...result.getRowObjectsJson()[0]}
  } finally {c.closeSync()}
 } finally {db.closeSync()}
}
