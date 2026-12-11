import {it,expect} from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import ExcelJS from 'exceljs'
import {inspectOffice,inspectDxf,checkZip} from './office'
it('reads a generated spreadsheet',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dch-office-'))
 try{const w=new ExcelJS.Workbook();w.addWorksheet('Data').addRow(['Кран',42]);await w.xlsx.writeFile(path.join(dir,'x.xlsx'));const r=await inspectOffice(dir,{path:'x.xlsx'});expect(r).toMatchObject({format:'xlsx',sheets:[{name:'Data',preview:[['Кран','42']]}]})}finally{fs.rmSync(dir,{recursive:true,force:true})}
})
it('rejects invalid OOXML',async()=>expect(checkZip(Buffer.from('bad'))).rejects.toThrow())
it('counts top-level DXF entities',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dch-dxf-'))
 try{fs.writeFileSync(path.join(dir,'x.dxf'),'0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nPIPES\n10\n0\n20\n0\n11\n1\n21\n1\n0\nENDSEC\n0\nEOF\n');expect(inspectDxf(dir,{path:'x.dxf'})).toMatchObject({entities:1,types:{LINE:1},layers:{PIPES:1}})}finally{fs.rmSync(dir,{recursive:true,force:true})}
})
