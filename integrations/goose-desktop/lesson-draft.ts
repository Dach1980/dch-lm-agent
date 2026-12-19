import {createHash} from 'node:crypto'
import {parse,type DefaultTreeAdapterTypes as T} from 'parse5'
import {createTwoFilesPatch} from 'diff'
import {z} from 'zod'
import {projectLink} from '../../src/main/github'

export const lessonPath=z.string().regex(/^lessons\/(?:[a-z0-9][a-z0-9_-]*\/){0,4}[a-z0-9][a-z0-9_-]{1,110}\.html$/)
// History accepts repository URLs and one unambiguous blob form. Slash-containing
// refs must be URL encoded; the validated file portion can never select another repo.
export function lessonGitHubLink(input:string){
 const m=/^https:\/\/github\.com\/([A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+)\/blob\/([^/\s?#]+)\/(lessons\/[^?#\s]+)(?:#L\d+(?:-L\d+)?)?$/.exec(input)
 if(!m||!lessonPath.safeParse(m[3]).success)return null
 const repoUrl='https://github.com/'+m[1]+'/tree/'+m[2]
 const link=projectLink(repoUrl)
 return {repoUrl,file:m[3],link}
}
const action=z.object({section:z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,80}$/),anchor:z.string().min(8).max(2800),
 prose:z.array(z.string().trim().min(3).max(1600)).min(1).max(4),
 operation:z.enum(['replace','append'])}).strict()
export const edits=z.array(action).min(1).max(5)
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ph=(s:string)=>'<p>'+escape(s)+'</p>'
function list(n:T.Node):T.Element[]{
 const children='childNodes' in n?n.childNodes:[]
 return children.flatMap(c=>('tagName' in c?[c]:[]).concat(list(c)))
}
const attr=(e:T.Element,k:string)=>e.attrs.find(a=>a.name===k)?.value
const excerpt=(n:T.Node):string=>n.nodeName==='#text'&&'value' in n?n.value:'childNodes' in n?n.childNodes.map(excerpt).join(''):''
const norm=(s:string)=>s.replace(/\s+/gu,' ').trim()
function editable(e:T.Element){
 return e.tagName==='p'&&e.attrs.length===0&&e.childNodes.every(n=>n.nodeName==='#text')&&!!e.sourceCodeLocation?.endTag
}
function lesson(html:string){
 if(Buffer.byteLength(html)>120_000)throw Error('Размер урока превышает лимит.')
 const tree=list(parse(html,{sourceCodeLocationInfo:true}))
 const main=tree.filter(e=>e.tagName==='main')
 if(main.length!==1||!main[0].sourceCodeLocation?.endTag)throw Error('Не найдена однозначная область урока.')
 return {tree,main:main[0]}
}
export function readLesson(html:string){
 const {tree,main}=lesson(html)
 return {
  assets:tree.filter(e=>e.tagName==='script'||e.tagName==='link').flatMap(e=>{
   const name=attr(e,e.tagName==='script'?'src':'href')
   return name&&/^\.\.\/(?:scripts|styles)\/[a-z0-9_-]+\.(?:js|css)$/.test(name)?[name.slice(3)]:[]
  }),
  paragraphs:list(main).filter(e=>e.tagName==='section'&&attr(e,'id')).slice(0,35)
   .map(e=>({section:attr(e,'id'),anchors:list(e).filter(editable).slice(0,6).map(p=>norm(excerpt(p)).slice(0,2800))}))
 }
}
export function reviseLesson(html:string,raw:unknown){
 const {main}=lesson(html),nodes=list(main)
 const ranges=edits.parse(raw).map(edit=>{
  const sections=nodes.filter(e=>e.tagName==='section'&&attr(e,'id')===edit.section)
  if(sections.length!==1)throw Error('Раздел не найден или неоднозначен.')
  const matches=list(sections[0]).filter(e=>editable(e)&&norm(excerpt(e))===norm(edit.anchor))
  if(matches.length!==1)throw Error('Исходный абзац не найден или неоднозначен. Прочитайте файл ещё раз.')
  const loc=matches[0].sourceCodeLocation!,start=edit.operation==='replace'?loc.startOffset:loc.endOffset
  return {start,end:loc.endOffset,html:(edit.operation==='append'?'\n':'')+edit.prose.map(ph).join('\n')}
 }).sort((a,b)=>a.start-b.start)
 for(let i=1;i<ranges.length;i++)if(ranges[i].start<=ranges[i-1].end)throw Error('Правки пересекаются.')
 let after=html
 for(const r of ranges.reverse())after=after.slice(0,r.start)+r.html+after.slice(r.end)
 if(after===html||Buffer.byteLength(after)>130_000)throw Error('Нет допустимых изменений.')
 return after
}
export function lessonDiff(file:string,before:string,after:string){
 const safe=lessonPath.parse(file)
 const diff=createTwoFilesPatch('a/'+safe,'b/'+safe,before,after,undefined,undefined,{context:1})
 if(Buffer.byteLength(diff)>65_000)throw Error('Слишком большой diff; сократите изменение.')
 return {path:safe,diff,digest:createHash('sha256').update(JSON.stringify([safe,before,after])).digest('hex')}
}


export function figureInLesson(html:string,section:string,replaceId:string|undefined,asset:string,alt:string,caption:string,width:number,height:number){
 const {main}=lesson(html)
 const sections=list(main).filter(e=>e.tagName==='section'&&attr(e,'id')===section)
 if(sections.length!==1||!sections[0].sourceCodeLocation?.endTag||
  !/^(?:\.\.\/){0,4}assets\/dch-[a-f0-9]{24}\.(?:svg|webp)$/.test(asset)||
  !Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>2500||height>2500)
  throw Error('Не найдена секция для иллюстрации.')
 const figures=replaceId?list(sections[0]).filter(e=>e.tagName==='figure'&&attr(e,'id')===replaceId):[]
 if(replaceId&&figures.length!==1)throw Error('Найдена не статическая фигура. Динамическая схема не изменена.')
 const previous=figures[0]?.sourceCodeLocation
 if(replaceId&&!previous?.endTag)throw Error('Границы фигуры не подтверждены.')
 if(replaceId&&list(figures[0]).some(e=>['script','form','input','button','canvas','iframe','video'].includes(e.tagName)||e.attrs.some(a=>a.name.startsWith('on'))))
  throw Error('Схема интерактивна; автоматическая замена её сломает.')
 const start=previous?.startOffset??sections[0].sourceCodeLocation.endTag.startOffset
 const end=previous?.endOffset??start
 const fig='<figure'+(replaceId?' id="'+escape(replaceId)+'"':'')+' class="pfi-figure pfi-figure--shared"><img src="'+asset+'" alt="'+escape(alt)+'" width="'+width+'" height="'+height+'" style="max-width:100%;height:auto" loading="lazy"><figcaption>'+escape(caption)+'</figcaption></figure>'
 return html.slice(0,start)+fig+html.slice(end)
}
