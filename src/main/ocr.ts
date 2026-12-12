import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {readBounded} from './engineering'

export async function recognize(root:string,file:string,signal:AbortSignal,lang='rus'){
 const image=readBounded(root,file,8_000_000)
 if(!/\.png$/i.test(file)||image.length<33||image.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||image.toString('ascii',12,16)!=='IHDR')throw Error('Expected PNG')
 const w=image.readUInt32BE(16),h=image.readUInt32BE(20)
 if(!w||!h||w>10000||h>10000||w*h>16000000)throw Error('PNG dimensions exceed limits')
 signal.throwIfAborted()
 const req=createRequire(import.meta.url)
 if(lang!=='rus'&&lang!=='eng')throw Error('Expected rus or eng')
 const langPath=join(dirname(req.resolve('@tesseract.js-data/'+lang)),'4.0.0_best_int').replace('app.asar/','app.asar.unpacked/').replace('app.asar\\','app.asar.unpacked\\')
 const {createWorker}=await import('tesseract.js')
 const workerPath=join(dirname(req.resolve('tesseract.js')),'worker-script','node','index.js').replace(/app\.asar(?=[\\\/])/,'app.asar.unpacked')
 const worker=await createWorker(lang,1,{workerPath,langPath,cacheMethod:'none',errorHandler:()=>{}})
 const stop=AbortSignal.any([signal,AbortSignal.timeout(60000)])
 try{
  stop.throwIfAborted()
  const {data}=await Promise.race([worker.recognize(image),new Promise<never>((_,reject)=>stop.addEventListener('abort',()=>reject(stop.reason),{once:true}))])
  return {sha256:createHash('sha256').update(image).digest('hex'),confidence:data.confidence,text:data.text.slice(0,20000),truncated:data.text.length>20000}
 }finally{await worker.terminate()}
}
