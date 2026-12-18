import path from 'node:path'
import {DCH_REPORT_MARKER} from '../shared/project-report'
import {isDchReportDocx} from './project-report-docx'
import {readPdfBytes} from './engineering'
import {checkZip} from './office'
import mammoth from 'mammoth'
import {workbookEngine} from './workbook'
import type {SourceLocator} from '../shared/project-context'

export type Segment={text:string;at:Omit<SourceLocator,'path'|'revision'>}
export const projectFormats=/\.(?:md|txt|rst|csv|ts|tsx|js|jsx|mjs|cjs|py|ps1|sh|cs|java|cpp|c|h|go|rs|sql|html|css|json|ya?ml|toml|xml|pdf|docx|xlsx)$/i
export async function projectSegments(name:string,bytes:Buffer){
 const ext=path.extname(name).toLowerCase(),segments:Segment[]=[],warnings:string[]=[]
 const add=(text:string,at:Segment['at'])=>{
  // A locator may contain more text than the selected excerpt; the stored excerpt is literal.
  if(text.trim()&&segments.length<300)segments.push({text:text.slice(0,760),at})
  if(text.length>760&&!warnings.includes('LONG_FRAGMENT'))warnings.push('LONG_FRAGMENT')
 }
 if(ext==='.md'&&bytes.subarray(0,96).toString('utf8').replace(/^\uFEFF/,'').startsWith(DCH_REPORT_MARKER))return {segments,warnings:['OWN_DCH_REPORT']}
 if(ext==='.pdf'){
  const pdf=await readPdfBytes(bytes,1,80)
  for(const p of pdf.pages){
   if(!p.text){warnings.push('NO_TEXT_PAGE_'+p.page);continue}
   for(let i=0;i<p.text.length;i+=650)add(p.text.slice(i,i+650),{kind:'page',start:p.page})
   if(p.truncated)warnings.push('PAGE_TRUNCATED_'+p.page)
  }
  if(pdf.totalPages>pdf.pages.length)warnings.push('PAGE_LIMIT')
 }else if(ext==='.docx'){
  await checkZip(bytes)
  if(await isDchReportDocx(bytes))return {segments,warnings:['OWN_DCH_REPORT']}
  const doc=await mammoth.extractRawText({buffer:bytes})
  for(const [i,t] of doc.value.split(/\r?\n\s*\r?\n/).entries()){
   for(let offset=0;offset<t.length;offset+=650)add(t.slice(offset,offset+650),{kind:'paragraphs',start:i+1})
  }
  if(doc.messages.length)warnings.push('DOCX_EXTRACTION_WARNINGS')
 }else if(ext==='.xlsx'){
  await checkZip(bytes)
  const ExcelJS=await workbookEngine(),book=new ExcelJS.Workbook()
  await book.xlsx.load(bytes as any)
  for(const sheet of book.worksheets){
   sheet.eachRow((row,number)=>row.eachCell(c=>{
    if(segments.length>=300)return
    if(c.formula&&!('result' in (c.value as object)))warnings.includes('FORMULA_WITHOUT_CACHE')||warnings.push('FORMULA_WITHOUT_CACHE')
    const value=c.text
    if(value)add(value,{kind:'cells',start:number,sheet:sheet.name,cell:c.address})
   }))
  }
 }else{
  const lines=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'').split(/\r?\n/)
  let section:string|undefined
  for(let i=0;i<lines.length;){
   const heading=ext==='.md'?lines[i].match(/^#{1,6}\s+(.+)$/):null
   if(heading)section=heading[1].slice(0,120)
   let stop=i+1,size=lines[i].length
   while(stop<lines.length&&stop-i<8&&size+lines[stop].length+1<=650&&!(ext==='.md'&&/^#{1,6}\s+/.test(lines[stop]))){size+=lines[stop++].length+1}
   const passage=lines.slice(i,stop).join('\n')
   for(let offset=0;offset<passage.length;offset+=650)add(passage.slice(offset,offset+650),{kind:'lines',start:i+1,end:stop,section})
   i=stop
  }
 }
 if(segments.length===300)warnings.push('FRAGMENT_LIMIT')
 if(!segments.length)warnings.push('NO_INDEXABLE_TEXT')
 return {segments,warnings:warnings.slice(0,25)}
}
