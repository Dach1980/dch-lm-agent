import { describe,it,expect } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { profileData } from './analytics'
function fixture(name:string,content:string,fn:(root:string)=>void) {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-data-'))
 try {fs.writeFileSync(path.join(root,name),content);fn(root)} finally {fs.rmSync(root,{recursive:true,force:true})}
}
describe('dataset profiling',()=>{
 it('profiles CSV and preserves identifier strings',()=>fixture('a.csv','id;value\n001;2\n002;4\n003;\n',root=>{
 const r=profileData(root,{path:'a.csv',format:'csv',delimiter:';'})
 expect(r.rows).toBe(3);expect(r.columns[0].numeric).toBe(0);expect(r.columns[1]).toMatchObject({missing:1,numeric:2,min:2,max:4,mean:3});expect(r.sha256).toHaveLength(64)
 }))
 it('profiles JSONL with missing keys',()=>fixture('a.jsonl','{"x":1}\n{"y":2}\n',root=>expect(profileData(root,{path:'a.jsonl',format:'jsonl'}).columns[0].missing).toBe(1)))
 it('rejects non-object array',()=>fixture('a.json','[1]',root=>expect(()=>profileData(root,{path:'a.json',format:'json'})).toThrow()))
 it('rejects traversal',()=>fixture('a.json','[]',root=>expect(()=>profileData(root,{path:'../a.json',format:'json'})).toThrow()))
 it('rejects unknown arguments',()=>fixture('a.json','[]',root=>expect(()=>profileData(root,{path:'a.json',format:'json',sql:'select 1'})).toThrow()))
})
