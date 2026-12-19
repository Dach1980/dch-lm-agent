import {createHash,randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {z} from 'zod'

export const mediaText=z.string().trim().min(2).max(400)
const uid=z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,80}$/)
const short=z.string().trim().min(1).max(100)
export const diagramSpec=z.object({
 section:uid,figure:uid.optional(),sourceScript:z.string().max(120).optional(),title:short,alt:mediaText,caption:short,
 nodes:z.array(z.object({title:short.max(42),detail:short}).strict()).min(2).max(4)
}).strict()
export const artworkSpec=z.object({section:uid,figure:uid.optional(),alt:mediaText,caption:short,prompt:mediaText}).strict()
export const SCHOOL_SVG_SHA='56dfedd86710c605382144ca679654297aeeb9cd527bd15695682a639850e5d2'
export const bytesHash=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex')

async function bounded(response:Response,limit:number){
 if(!response.body)throw Error('COMFY_EMPTY_RESPONSE')
 const r=response.body.getReader(),chunks:Buffer[]=[];let size=0
 try{
  while(true){
   const {done,value}=await r.read()
   if(done)return Buffer.concat(chunks,size)
   size+=value.length
   if(size>limit){await r.cancel();throw Error('COMFY_RESPONSE_LIMIT')}
   chunks.push(Buffer.from(value))
  }
 }finally{r.releaseLock()}
}
// ComfyUI standard loopback API. The model supplies prose, never executable
// workflow, node names, checkpoint paths, local file names, URLs or API keys.
export async function comfyArtwork(prompt:string,checkpoint:string|undefined,scope:AbortSignal,fetcher:typeof fetch=fetch){
 if(!checkpoint||!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,160}\.safetensors$/.test(checkpoint)||checkpoint.includes('..'))
  throw Error('ComfyUI не настроен: нужен локальный совместимый checkpoint. SVG остаётся доступен.')
 const text=mediaText.parse(prompt),signal=AbortSignal.any([scope,AbortSignal.timeout(42_000)])
 const client=randomUUID()
 const graph={
  '1':{class_type:'CheckpointLoaderSimple',inputs:{ckpt_name:checkpoint}},
  '2':{class_type:'CLIPTextEncode',inputs:{clip:['1',1],text}},
  '3':{class_type:'CLIPTextEncode',inputs:{clip:['1',1],text:'text overlay, watermark, logo, low resolution'}},
  '4':{class_type:'EmptyLatentImage',inputs:{width:768,height:512,batch_size:1}},
  '5':{class_type:'KSampler',inputs:{model:['1',0],positive:['2',0],negative:['3',0],latent_image:['4',0],seed:12910,steps:18,cfg:6,sampler_name:'euler',scheduler:'normal',denoise:1}},
  '6':{class_type:'VAEDecode',inputs:{samples:['5',0],vae:['1',2]}},
  '7':{class_type:'PreviewImage',inputs:{images:['6',0]}}
 }
 async function request(route:string,init?:RequestInit){
  try{
   const r=await fetcher('http://127.0.0.1:8188'+route,{...init,signal,redirect:'error'})
   if(!r.ok)throw Error('COMFY_HTTP_'+r.status)
   return r
  }catch{throw Error('Локальный ComfyUI недоступен или отклонил запрос. SVG остаётся доступен.')}
 }
 const json=async(route:string,init?:RequestInit)=>JSON.parse((await bounded(await request(route,init),750_000)).toString('utf8'))
 const job=await json('/prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:client,prompt:graph})})
 const id=z.string().uuid().safeParse(job?.prompt_id)
 if(!id.success||Object.keys(job?.node_errors??{}).length)throw Error('ComfyUI не принял локальный workflow.')
 while(!signal.aborted){
  const job=(await json('/history/'+id.data))?.[id.data]
  if(job?.status?.status_str==='error')throw Error('ComfyUI завершился с ошибкой. SVG остаётся доступен.')
  if(job?.status?.completed===true){
   const images=job?.outputs?.['7']?.images
   const image=Array.isArray(images)&&images.length===1?images[0]:null
   if(!image||image.type!=='temp'||image.subfolder!==''||!/^[a-zA-Z0-9_.-]{1,140}\.png$/.test(image.filename)||image.filename.includes('..'))
    throw Error('COMFY_RESULT_UNVERIFIED')
   const png=await bounded(await request('/view?'+new URLSearchParams({filename:image.filename,type:'temp',subfolder:''})),4_000_000)
   if(png.length<33||!png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||
      png.toString('ascii',12,16)!=='IHDR'||png.readUInt32BE(16)!==768||png.readUInt32BE(20)!==512)throw Error('COMFY_PNG_UNVERIFIED')
   return png
  }
  await delay(500,undefined,{signal})
 }
 throw Error('ComfyUI не вернул изображение вовремя. SVG остаётся доступен.')
}
