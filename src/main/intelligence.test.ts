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
it('recognizes digits offline with the bundled Russian worker',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ocr-'))
 try{
  // Synthetic 470x100 PNG, text TEST 123
  fs.writeFileSync(path.join(root,'digits.png'),Buffer.from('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','base64'))
  const result=await recognize(root,'digits.png',new AbortController().signal)
  expect(result.text).toContain('123')
 }finally{fs.rmSync(root,{recursive:true})}
},30000)
