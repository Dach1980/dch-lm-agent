import {parse as parseJs,type Node} from 'acorn'
import {parse as parseHtml,type DefaultTreeAdapterTypes as H} from 'parse5'

export const companion=/^scripts\/xai-[a-z0-9][a-z0-9_-]{1,90}-lesson\.js$/
type AST=Node&Record<string,any>
function* nodes(x:unknown):Generator<AST>{
 if(Array.isArray(x)){for(const e of x)yield* nodes(e);return}
 if(!x||typeof x!=='object'||!('type' in x))return
 yield x as AST
 for(const value of Object.values(x))if(value&&typeof value==='object')yield* nodes(value)
}
function* htmlNodes(x:H.Node):Generator<H.Element>{
 if('tagName' in x)yield x
 if('childNodes' in x)for(const e of x.childNodes)yield* htmlNodes(e)
}
const identifier=(x:AST|undefined,n:string)=>x?.type==='Identifier'&&x.name===n
const member=(x:AST|undefined,n:string)=>x?.type==='MemberExpression'&&!x.computed&&identifier(x.property,n)
const callToRenderer=(x:AST)=>x.type==='CallExpression'&&member(x.callee,'render')&&member(x.callee.object,'DCHLessonSVG')&&identifier(x.callee.object.object,'window')
const idOf=(x:AST)=>{
 const arg=x.arguments?.[0]
 if(x.arguments.length!==1||arg?.type!=='ObjectExpression')return null
 const ids=arg.properties.filter((p:AST)=>p.type==='Property'&&!p.computed&&(identifier(p.key,'id')||p.key?.value==='id'))
 return ids.length===1&&ids[0].value?.type==='Literal'&&typeof ids[0].value.value==='string'?ids[0].value.value:null
}
export function schoolFigureIds(source:string){
 if(Buffer.byteLength(source)>96_000)throw Error('Скрипт урока слишком велик.')
 return [...nodes(parseJs(source,{ecmaVersion:'latest',sourceType:'script'}))].filter(callToRenderer).map(idOf).filter((x):x is string=>x!==null)
}
export function replaceSchoolFigure(source:string,id:string,asset:string,alt:string,caption:string,width:number,height:number){
 if(Buffer.byteLength(source)>96_000||!/^(?:\.\.\/){0,4}assets\/dch-[a-f0-9]{24}\.svg$/.test(asset)||
    width!==720||![268,438].includes(height))throw Error('Некорректный ресурс схемы.')
 const ast=[...nodes(parseJs(source,{ecmaVersion:'latest',sourceType:'script'}))]
 const hits=ast.filter(x=>callToRenderer(x)&&idOf(x)===id)
 if(hits.length!==1||ast.some(x=>x.type==='ImportExpression'))throw Error('Не найдена однозначная статическая конфигурация схемы в скрипте урока.')
 const n=hits[0]
 // A pure expression returns a figure, preserving the original append/insert call
 // and every other code point in the site's companion script.
 const replacement='(()=>{const f=document.createElement("figure"),i=document.createElement("img"),c=document.createElement("figcaption");'+
  'f.className="pfi-figure pfi-figure--shared";i.alt='+JSON.stringify(alt)+';i.src='+JSON.stringify(asset)+';'+
  'i.width='+width+';i.height='+height+';i.loading="lazy";i.style.maxWidth="100%";i.style.height="auto";c.textContent='+JSON.stringify(caption)+';f.append(i,c);return f;})()'
 const updated=source.slice(0,n.start)+replacement+source.slice(n.end)
 parseJs(updated,{ecmaVersion:'latest',sourceType:'script'})
 return {updated,before:source.slice(n.start,n.end),after:replacement}
}
export function pointAtFigureScript(html:string,prior:string,revised:string){
 if(!companion.test(prior)||!/^scripts\/dch-[a-f0-9]{24}-lesson\.js$/.test(revised))throw Error('Скрипт вне области урока.')
 const script=[...htmlNodes(parseHtml(html,{sourceCodeLocationInfo:true}))].filter(e=>e.tagName==='script'&&e.attrs.some(a=>a.name==='src'&&a.value==='../'+prior))
 const loc=script[0]?.sourceCodeLocation?.attrs?.src
 if(script.length!==1||!loc||script[0].attrs.some(a=>['integrity','nonce'].includes(a.name)))throw Error('Ссылка на скрипт не подтверждена.')
 return html.slice(0,loc.startOffset)+'src="../'+revised+'"'+html.slice(loc.endOffset)
}
