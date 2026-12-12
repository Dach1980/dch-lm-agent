import {it,expect,vi} from 'vitest'
import {distribution} from './analytics'
import {recognize} from './ocr'
import {vectorSearch} from './vector-search'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
it('computes a fixed DuckDB distribution without external SQL',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'stats-'))
 try{
 fs.writeFileSync(path.join(root,'a.csv'),'value\n1\n3\nNA\n5')
 const a={path:'a.csv',format:'csv'}
 expect(await distribution(root,a,'value')).toMatchObject({median:3,total:9,count:3,excluded:1})
 await expect(distribution(root,a,'unknown')).rejects.toThrow()
 await expect(recognize(root,'a.csv',new AbortController().signal)).rejects.toThrow('PNG')
 }finally{fs.rmSync(root,{recursive:true})}
})
it('reuses document embeddings only for identical source and model',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'vec-'))
 const sizes:number[]=[]
 vi.stubGlobal('fetch',async(_:unknown,o:any)=>{
 const batch=JSON.parse(o.body).input
 sizes.push(batch.length)
 return Response.json({data:batch.map((_:unknown,index:number)=>({index,embedding:[1,2]}))})
 })
 try{
 const file=path.join(root,'a.txt')
 fs.writeFileSync(file,'one')
 const search=(model='m')=>vectorSearch(root,'http://localhost:1234/v1','',{paths:['a.txt'],query:'q',model},new AbortController().signal,root)
 await search();expect((await search()).cacheHit).toBe(true)
 fs.writeFileSync(file,'two');await search();await search('other')
 expect(sizes).toEqual([2,1,2,2])
 }finally{vi.unstubAllGlobals();fs.rmSync(root,{recursive:true})}
})
