import {Document,ExternalHyperlink,HeadingLevel,Packer,Paragraph,Table,TableCell,TableRow,TextRun,WidthType} from 'docx'
import {marked,type Token,type Tokens} from 'marked'
import yauzl from 'yauzl'
import {DCH_REPORT_CREATOR} from '../shared/project-report'
import {reportMarkdown,type ProjectReport} from './project-report'

function safeLink(href:string){
 try{
  const u=new URL(href)
  if(u.protocol==='https:'&&!u.username&&!u.password&&href.length<1200)return u.href
 }catch{/* render the label, not a clickable local file path */}
}
function plain(text:string){
 return text.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&')
}
type Run=TextRun|ExternalHyperlink
function inline(tokens:Token[],bold=false,italic=false,sup=false):Run[]{
 return tokens.flatMap((token):Run[]=>{
  const t=token as Token&{text?:string;tokens?:Token[];href?:string}
  if(t.type==='br'||t.type==='html'&&/^<br\s*\/?>$/i.test(t.raw))return [new TextRun({break:1})]
  if(t.type==='html'){
   if(/^<sup>$/i.test(t.raw))sup=true
   if(/^<\/sup>$/i.test(t.raw))sup=false
   return []
  }
  if(t.type==='link'){
   const href=safeLink(t.href??''),label=plain(t.text??'Ссылка')
   return href?[new ExternalHyperlink({link:href,children:[new TextRun({text:label,style:'Hyperlink'})]})]:[new TextRun(label)]
  }
  if(t.type==='strong'||t.type==='em')return inline(t.tokens??[],bold||t.type==='strong',italic||t.type==='em',sup)
  if(t.tokens?.length)return inline(t.tokens,bold,italic,sup)
  return [new TextRun({text:plain(t.text??t.raw),bold,italics:italic,superScript:sup,...(t.type==='codespan'?{font:'Consolas'}:{})})]
 })
}
const headings=[HeadingLevel.HEADING_1,HeadingLevel.HEADING_2,HeadingLevel.HEADING_3,HeadingLevel.HEADING_4,HeadingLevel.HEADING_5,HeadingLevel.HEADING_6]
function blocks(ts:Token[],level=0):(Paragraph|Table)[]{
 const out:(Paragraph|Table)[]=[]
 for(const raw of ts){
  if(raw.type==='space'||raw.type==='html')continue
  if(raw.type==='heading'){
   const t=raw as Tokens.Heading
   out.push(new Paragraph({children:inline(t.tokens),heading:headings[t.depth-1]??HeadingLevel.HEADING_3,
    pageBreakBefore:t.depth===2&&t.text==='Источники и проверяемые утверждения'}));continue
  }
  if(raw.type==='table'){
   const table=raw as Tokens.Table
   const row=(cells:Tokens.TableCell[],header:boolean)=>new TableRow({tableHeader:header,children:cells.map(cell=>new TableCell({
    children:[new Paragraph({children:inline(cell.tokens,header),spacing:{before:60,after:60}})]
   }))})
   out.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:[row(table.header,true),...table.rows.map(r=>row(r,false))]}));continue
  }
  if(raw.type==='list'){
   const list=raw as Tokens.List
   for(const [i,t] of list.items.entries()){
    const lead=list.ordered?String(Number(list.start||1)+i)+'. ':'• '
    let started=false
    const emit=(children:Run[])=>{
     out.push(new Paragraph({children:[...(started?[]:[new TextRun(lead)]),...children],
      indent:{left:260+level*280},spacing:{after:100}}))
     started=true
    }
    for(const entry of t.tokens){
     if(entry.type==='space')continue
     if(entry.type==='list'){
      if(!started)emit([])
      out.push(...blocks([entry],level+1));continue
     }
     if(entry.type==='code'||entry.type==='table'||entry.type==='blockquote'){
      if(!started)emit([])
      out.push(...blocks([entry],level+1));continue
     }
     const part=entry as Token&{tokens?:Token[]}
     emit(inline(part.tokens??[part]))
    }
    if(!started)emit([])
   }
   continue
  }
  if(raw.type==='code'){
   for(const line of (raw as Tokens.Code).text.split('\n'))out.push(new Paragraph({children:[new TextRun({text:line,font:'Consolas'})]}))
   continue
  }
  if(raw.type==='blockquote'){out.push(...blocks((raw as Tokens.Blockquote).tokens));continue}
  const t=raw as Token&{tokens?:Token[];text?:string}
  out.push(new Paragraph({children:t.tokens?inline(t.tokens):[new TextRun(plain(t.text??t.raw))],spacing:{after:100}}))
 }
 return out
}
export async function makeReportDocx(report:ProjectReport){
 const doc=new Document({creator:DCH_REPORT_CREATOR,title:'Локальный отчёт DCH',description:'DCH_PROJECT_REPORT_V1',
  styles:{default:{document:{run:{font:'Calibri',size:22}}}},
  sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1050,right:950,bottom:1050,left:950}}},
   children:blocks(marked.lexer(reportMarkdown(report),{gfm:true}))}]})
 return Packer.toBuffer(doc)
}

// Called only after checkZip bounded the archive. No external links are fetched.
export function isDchReportDocx(bytes:Buffer):Promise<boolean>{
 return new Promise((resolve,reject)=>yauzl.fromBuffer(bytes,{lazyEntries:true,validateEntrySizes:true},(error,zip)=>{
  if(error||!zip){reject(Error('DOCX_METADATA_INVALID'));return}
  let settled=false
  const stop=(result:boolean)=>{if(settled)return;settled=true;zip.close();resolve(result)}
  zip.on('error',()=>stop(false));zip.on('end',()=>stop(false))
  zip.on('entry',entry=>{
   if(entry.fileName!=='docProps/core.xml'){zip.readEntry();return}
   if(entry.uncompressedSize>16_384){stop(false);return}
   zip.openReadStream(entry,(err,stream)=>{
    if(err||!stream){stop(false);return}
    const data:Buffer[]=[];let size=0
    stream.on('error',()=>stop(false))
    stream.on('data',(b:Buffer)=>{size+=b.length;if(size>16_384){stream.destroy();stop(false)}else data.push(b)})
    stream.on('end',()=>stop(/<dc:creator>DCH Project Report v1<\/dc:creator>/.test(Buffer.concat(data).toString('utf8'))))
   })
  })
  zip.readEntry()
 }))
}
