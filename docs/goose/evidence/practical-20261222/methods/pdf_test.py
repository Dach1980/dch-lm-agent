import asyncio, json, os, hashlib, re
from pathlib import Path
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
R=Path.cwd();out=R/'evidence/pdf'; (R/'cache/pdf-tmp').mkdir(exist_ok=True)
async def main():
 p=out/'synthetic-project.pdf'; before=hashlib.sha256(p.read_bytes()).hexdigest()
 async with stdio_client(StdioServerParameters(command=str(R/'pdfenv/bin/mcp-read-pdf'),env={'PATH':os.environ['PATH'],'HOME':str(R/'cache/home'),'TMPDIR':str(R/'cache/pdf-tmp')})) as (read,write):
  async with ClientSession(read,write) as s:
   hello=await s.initialize(); tools=await s.list_tools(); print('server',hello.serverInfo,'tools',[t.name for t in tools.tools]);
   def data(r):
    if r.structuredContent is not None:return r.structuredContent.get('result',r.structuredContent)
    return json.loads(r.content[0].text)
   full=data(await s.call_tool('read_pdf',{'file_path':str(p)})); print('full',full)
   text=Path(full['content_file']).read_text(); (out/'extracted.txt').write_text(text)
   pages=data(await s.call_tool('read_pdf',{'file_path':str(p),'pages':[2,4]})); pages_text=Path(pages['content_file']).read_text();(out/'selected-2-4.txt').write_text(pages_text)
   relative=data(await s.call_tool('read_pdf',{'file_path':'synthetic-project.pdf'})); invalid=data(await s.call_tool('read_pdf',{'file_path':str(p),'pages':[99]}))
   after=hashlib.sha256(p.read_bytes()).hexdigest()
   markers={
    'text':{x:x in text for x in ['учебный склад','120 м²','2400 м³/ч','18,5 м','Ø100 мм']},
    'table':{x:x in text for x in ['Поз.','Воздуховод','Решётка','Ø250 мм','300×200','18 м','5 шт.']},
    'raster':{x:x in text for x in ['+3,450','160 мм','РАСТР-73']},
    'vector_labels':{x:x in text for x in ['К1-1','К1-2','Ø100','i=0,02','6000']}}
   sanit=lambda x:{k:(Path(v).name if k=='content_file' else '<temporary_directory>' if k=='temp_dir' else v) for k,v in x.items()}
   result={'server':hello.serverInfo.model_dump(mode='json'),'tool_names':[t.name for t in tools.tools],'package':'mcp-read-pdf==0.1.1','source_sha256_before':before,'source_sha256_after':after,'full':sanit(full),'selected_2_4':sanit(pages),'selected_headers':re.findall(r'--- PAGE (\d+) ---',pages_text),'relative_path':relative,'invalid_page':{**sanit(invalid),'output_bytes':Path(invalid['content_file']).stat().st_size if invalid.get('content_file') else None},'markers':markers}
   (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)); print(json.dumps(result,ensure_ascii=False,indent=2))
asyncio.run(main())
