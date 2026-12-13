import {createHash,randomUUID} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export function snapshot(root:string,key:string,data?:string){
 const folder=path.join(root,'queue37')
 const file=path.join(folder,createHash('sha256').update(key).digest('hex')+'.json')
 if(data===undefined){
   if(!fs.existsSync(file))return null
   const value=JSON.parse(fs.readFileSync(file,'utf8'))
   if(value.version!==1||!Array.isArray(value.jobs))throw Error('Неверная версия очереди')
   return JSON.stringify(value.jobs)
 }
 if(Buffer.byteLength(data)>32*1024*1024||!Array.isArray(JSON.parse(data)))throw Error('Проверьте размер и формат очереди')
 fs.mkdirSync(folder,{recursive:true})
 const tmp=file+'.'+randomUUID()
 try{
   fs.writeFileSync(tmp,'{"version":1,"jobs":'+data+'}',{mode:0o600,flag:'wx',flush:true})
   if(fs.existsSync(file))fs.copyFileSync(file,file+'.bak')
   fs.renameSync(tmp,file)
 }finally{fs.rmSync(tmp,{force:true})}
 return data
}
