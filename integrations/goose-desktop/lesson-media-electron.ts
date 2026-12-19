import {BrowserWindow,session} from 'electron'
import {randomUUID} from 'node:crypto'
import type {z} from 'zod'
import {bytesHash,SCHOOL_SVG_SHA,diagramSpec} from './lesson-media'

async function inLocalDocument<T>(code:string,signal:AbortSignal):Promise<T>{
 const profile=session.fromPartition('dch16-media-'+randomUUID())
 profile.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!d.url.startsWith('data:')}))
 const win=new BrowserWindow({show:false,webPreferences:{session:profile,sandbox:true,contextIsolation:true,nodeIntegration:false}})
 const stop=()=>{if(!win.isDestroyed())win.destroy()}
 signal.addEventListener('abort',stop,{once:true})
 try{
  signal.throwIfAborted()
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  const doc='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>:root{--lds-ink:#17283d;--lds-muted:#364e68;--lds-surface:#edf3fa;--lds-line:#9eb4cc;--lds-accent:#275c93}</style><main></main>'
  await win.loadURL('data:text/html;base64,'+Buffer.from(doc).toString('base64'))
  return await win.webContents.executeJavaScript(code)
 }finally{
  signal.removeEventListener('abort',stop);stop();profile.webRequest.onBeforeRequest(null)
 }
}
export async function schoolSvg(pinned:string,input:z.infer<typeof diagramSpec>,signal:AbortSignal){
 if(bytesHash(pinned)!==SCHOOL_SVG_SHA)throw Error('Учебный SVG-рендерер не подтвердил версию.')
 const spec={id:'dch-fig',type:'dch-lesson-figure',layout:'grid',title:input.title,description:input.alt,caption:input.caption,
  nodes:input.nodes.map((n,i)=>({...n,id:'n'+i}))}
 const data=await inLocalDocument<{svg:string;width:number;height:number}>(
  pinned+'\n;(()=>{const fig=window.DCHLessonSVG.render('+JSON.stringify(spec)+');document.querySelector("main").append(fig);'+
  'const svg=fig.querySelector("svg");for(const e of [svg,...svg.querySelectorAll("*")])for(const a of ["fill","stroke"])'+
  'if(e.getAttribute(a)?.includes("var("))e.setAttribute(a,getComputedStyle(e)[a]);'+
  'const [,,width,height]=svg.viewBox.baseVal?Array.from(svg.getAttribute("viewBox").split(" "),Number):[];'+
  'for(const t of svg.querySelectorAll("text")){const b=t.getBBox();if(b.x<0||b.y<0||b.x+b.width>width||b.y+b.height>height)throw Error("SVG_LABEL_OVERFLOW")}'+
  'return {svg:new XMLSerializer().serializeToString(svg),width,height};})()',signal)
 if(data.width!==720||![268,438].includes(data.height)||typeof data.svg!=='string'||data.svg.length>38_000||
    /<\/?(?:script|image|foreignObject)\b|(?:href|onload)=|var\(/i.test(data.svg))throw Error('SVG_ASSET_UNVERIFIED')
 return data
}
export async function localWebP(png:Buffer,signal:AbortSignal){
 const url='data:image/png;base64,'+png.toString('base64')
 const out=await inLocalDocument<string>(
  '(async()=>{const image=new Image();image.src='+JSON.stringify(url)+';await image.decode();'+
  'if(image.naturalWidth!==768||image.naturalHeight!==512)throw Error("COMFY_SIZE");'+
  'const canvas=document.createElement("canvas");canvas.width=768;canvas.height=512;'+
  'canvas.getContext("2d").drawImage(image,0,0);return canvas.toDataURL("image/webp",0.86);})()',signal)
 const m=/^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(out)
 const bytes=m?Buffer.from(m[1],'base64'):null
 if(!m||!bytes||bytes.length>700_000||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('COMFY_WEBP_UNVERIFIED')
 return m[1]
}
