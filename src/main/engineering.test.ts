import { it,expect } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { searchCorpus,compareOcr,evaluateRetrieval } from './engineering'
function fixture(fn:(p:string)=>void){
 const p=fs.mkdtempSync(path.join(os.tmpdir(),'dch-eng-'))
 try{fs.writeFileSync(path.join(p,'ref.txt'),'Кран 123\nТруба 20');fs.writeFileSync(path.join(p,'ocr.txt'),'Кран 124\nТруба 20');fn(p)}finally{fs.rmSync(p,{recursive:true,force:true})}
}
it('finds Cyrillic evidence with line and hash',()=>fixture(p=>{const r=searchCorpus(p,{paths:['ref.txt'],query:'труба 20'});expect(r.hits[0]).toMatchObject({line:2,score:2,text:'Труба 20'});expect(r.hits[0].sha256).toHaveLength(64)}))
it('computes OCR character and word errors',()=>fixture(p=>{const r=compareOcr(p,{reference:'ref.txt',candidate:'ocr.txt'});expect(r.characterErrors).toBe(1);expect(r.wordErrors).toBe(1);expect(r.wer).toBe(.25)}))
it('rejects workspace traversal',()=>fixture(p=>expect(()=>searchCorpus(p,{paths:['../ref.txt'],query:'Кран'})).toThrow()))
it('evaluates retrieval without duplicate credit',()=>expect(evaluateRetrieval({expected:['a','b'],retrieved:['x','a','a','b'],k:3})).toMatchObject({precisionAtK:1/3,recallAtK:.5,reciprocalRank:.5,duplicates:1}))
it('rejects empty ground truth',()=>expect(()=>evaluateRetrieval({expected:[],retrieved:[],k:3})).toThrow())
import { extractDocument } from './engineering'
it('extracts digital PDF text with page provenance',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'dch-pdf-'))
 try{
  const stream='BT /F1 12 Tf 20 100 Td (DCH PDF TEST) Tj ET'
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream']
  let pdf='%PDF-1.4\n';const offsets=[0]
  for(const [i,o] of objects.entries()){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'}
  const xref=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  fs.writeFileSync(path.join(root,'a.pdf'),pdf)
  const r=await extractDocument(root,{path:'a.pdf'})
  expect(r.totalPages).toBe(1);expect(r.pages[0]).toMatchObject({page:1,text:'DCH PDF TEST',truncated:false})
 }finally{fs.rmSync(root,{recursive:true,force:true})}
},15000)
