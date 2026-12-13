import { readBounded } from './engineering'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { z } from 'zod'
import yauzl from 'yauzl'
import mammoth from 'mammoth'
import {workbookEngine} from './workbook'
import DxfParser from 'dxf-parser'
const schema=z.object({path:z.string().min(1).max(1024)}).strict()
export function checkZip(bytes:Buffer):Promise<void>{
 return new Promise((resolve,reject)=>yauzl.fromBuffer(bytes,{lazyEntries:true,validateEntrySizes:true},(err,zip)=>{
  if(err||!zip)return reject(Error('Invalid OOXML archive'))
  let size=0,count=0,done=false
  const fail=()=>{if(!done){done=true;zip.close();reject(Error('Invalid or oversized OOXML archive'))}}
  zip.on('error',fail)
  zip.on('entry',e=>{size+=e.uncompressedSize;count++;if(size>40_000_000||count>1500||e.uncompressedSize>10_000_000||e.generalPurposeBitFlag&1)return fail();zip.readEntry()})
  zip.on('end',()=>{if(!done){done=true;resolve()}})
  zip.readEntry()
 }))
}
export async function inspectOffice(root:string,args:unknown){
 const a=schema.parse(args),ext=path.extname(a.path).toLowerCase()
 if(!['.docx','.xlsx'].includes(ext))throw Error('Expected DOCX or XLSX')
 const bytes=readBounded(root,a.path,8_000_000);await checkZip(bytes)
 const sha256=createHash('sha256').update(bytes).digest('hex')
 if(ext==='.docx'){
  const r=await mammoth.extractRawText({buffer:bytes})
  return {format:'docx',sha256,text:r.value.slice(0,16000),truncated:r.value.length>16000,warnings:r.messages.length}
 }
 const ExcelJS=await workbookEngine()
 const w=new ExcelJS.Workbook()
 await w.xlsx.load(bytes as any)
 return {format:'xlsx',sha256,totalSheets:w.worksheets.length,sheets:w.worksheets.slice(0,20).map(s=>({name:s.name,rowCount:s.rowCount,columnCount:s.columnCount,preview:Array.from({length:Math.min(s.rowCount,10)},(_,i)=>Array.from({length:Math.min(s.columnCount,20)},(_,j)=>{const c=s.getCell(i+1,j+1);return c.text.slice(0,200)}))}))}
}
export function inspectDxf(root:string,args:unknown){
 const a=schema.parse(args)
 if(path.extname(a.path).toLowerCase()!=='.dxf')throw Error('Expected ASCII DXF')
 const bytes=readBounded(root,a.path,2_000_000)
 const data=new DxfParser().parseSync(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
 if(!data)throw Error('Invalid DXF')
 const counts=new Map<string,number>(),layers=new Map<string,number>()
 for(const e of data.entities??[]){counts.set(e.type,(counts.get(e.type)??0)+1);layers.set(e.layer??'',(layers.get(e.layer??'')??0)+1)}
 return {sha256:createHash('sha256').update(bytes).digest('hex'),entities:(data.entities??[]).length,types:Object.fromEntries(counts),layers:Object.fromEntries(layers),scope:'top-level entities only; no block expansion, quantities or normative conclusions'}
}
