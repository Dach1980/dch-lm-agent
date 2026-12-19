import type {Browser} from 'playwright'
import type {z} from 'zod'
import {bytesHash,SCHOOL_SVG_SHA,diagramSpec} from '../goose-desktop/lesson-media'

type Diagram=z.infer<typeof diagramSpec>
const markup='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>:root{--lds-ink:#17283d;--lds-muted:#364e68;--lds-surface:#edf3fa;--lds-line:#9eb4cc;--lds-accent:#275c93}</style><main></main>'
export function schoolBrowserRenderer(browser:Browser,pinned:string){
 if(bytesHash(pinned)!==SCHOOL_SVG_SHA)throw Error('SCHOOL_RENDERER_SHA')
 return async(input:Diagram)=>{
  const session=await browser.newContext({serviceWorkers:'block',acceptDownloads:false})
  const timeout=setTimeout(()=>{void session.close().catch(()=>{})},20_000)
  try{
   await session.route('**/*',route=>route.abort())
   const page=await session.newPage()
   await page.setContent(markup,{timeout:5000})
   // Same renderer, CSS variable materialization, and bounds check as the Electron adapter.
   const spec={id:'dch-fig',type:'dch-lesson-figure',layout:'grid',title:input.title,description:input.alt,caption:input.caption,
    nodes:input.nodes.map((n,i)=>({...n,id:'n'+i}))}
   const data=await page.evaluate(pinned+'\n;(()=>{const fig=window.DCHLessonSVG.render('+JSON.stringify(spec)+');document.querySelector("main").append(fig);'+
    'const svg=fig.querySelector("svg");for(const e of [svg,...svg.querySelectorAll("*")])for(const a of ["fill","stroke"])'+
    'if(e.getAttribute(a)?.includes("var("))e.setAttribute(a,getComputedStyle(e)[a]);'+
    'const [,,width,height]=Array.from(svg.getAttribute("viewBox").split(" "),Number);'+
    'for(const t of svg.querySelectorAll("text")){const b=t.getBBox();if(b.x<0||b.y<0||b.x+b.width>width||b.y+b.height>height)throw Error("SVG_LABEL_OVERFLOW")}'+
    'return {svg:new XMLSerializer().serializeToString(svg),width,height};})()') as {svg:string;width:number;height:number}
   if(data.width!==720||![268,438].includes(data.height)||data.svg.length>38_000||
     /<\/?(?:script|image|foreignObject)\b|(?:href|onload)=|var\(/i.test(data.svg))throw Error('SVG_ASSET_UNVERIFIED')
   return data
  }finally{clearTimeout(timeout);await session.close().catch(()=>{})}
 }
}
