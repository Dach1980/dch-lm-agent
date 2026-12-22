import asyncio, json, os, re,hashlib,shutil
from pathlib import Path
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
R=Path.cwd();out=R/'evidence/excalidraw';out.mkdir(exist_ok=True)
def box(i,x,y,w,h,label,fill):return {'type':'rectangle','id':i,'x':x,'y':y,'width':w,'height':h,'roundness':{'type':3},'backgroundColor':fill,'fillStyle':'solid','strokeColor':'#19324d','strokeWidth':2,'label':{'text':label,'fontSize':24,'fontFamily':2}}
def arrow(i,x,y,dx,dy):return {'type':'arrow','id':i,'x':x,'y':y,'width':abs(dx),'height':abs(dy),'points':[[0,0],[dx,dy]],'strokeColor':'#42627f','strokeWidth':2,'endArrowhead':'arrow'}
def text(i,x,y,value,size=26):return {'type':'text','id':i,'x':x,'y':y,'text':value,'fontSize':size,'fontFamily':2,'strokeColor':'#19324d'}
first=[{'type':'cameraUpdate','x':0,'y':0,'width':1200,'height':900},text('title',100,40,'Локальный ИИ-помощник проектировщика',32),text('sub',100,88,'DCH • Goose Desktop / LM Studio / MCP',22),box('user',420,135,360,70,'Инженер / ГИП','#dbe4ff'),arrow('a1',600,205,0,35),box('goose',420,240,360,90,'Goose Desktop\nуправление задачей','#d0bfff'),arrow('a2',420,280,-110,0),box('llm',60,240,250,90,'LM Studio\nлокальная Qwen','#a5d8ff'),text('llm-role',62,344,'Анализ и планирование',20),arrow('a3',600,330,0,52),box('mcp',420,382,360,84,'MCP\nинженерные инструменты','#c3fae8'),arrow('a4',435,466,-240,72),box('docs',55,538,280,100,'PDF / DOCX\nТаблицы','#b2f2bb'),arrow('a5',600,466,0,72),box('cad',460,538,280,100,'AutoCAD 2023\nDWG / DXF','#b2f2bb'),arrow('a6',765,466,240,72),box('bim',865,538,280,100,'Bonsai / IFC\nМодель и геометрия','#b2f2bb'),text('old-note',160,740,'Результат: отчёт по данным инструментов.',24)]
# change only the bottom note and add explicit independent validation step. No external API or export call.
new=[{'type':'delete','ids':'old-note'},box('verify',310,712,580,80,'Независимая проверка и согласование ГИПом','#fff3bf'),arrow('a7',600,638,0,74),arrow('a8',195,638,135,74),arrow('a9',1005,638,-135,74),text('new-note',146,835,'Учебные копии • оригиналы не изменяются • локальная модель',23)]
async def main():
 async with stdio_client(StdioServerParameters(command='node',args=[str(R/'excalidraw/dist/index.js'),'--stdio'],cwd=str(R/'excalidraw'),env={'PATH':os.environ['PATH'],'HOME':str(R/'cache/home'),'TMPDIR':str(R/'cache')})) as (read,write):
  async with ClientSession(read,write) as s:
   h=await s.initialize(); t=await s.list_tools(); r=await s.call_tool('read_me',{}); print('read_me',not r.isError,len(r.content[0].text));
   receipt={'upstream':'157aa23ceb1976008aadc89eb05e3444060f09d6','server':h.serverInfo.name,'tools':[x.name for x in t.tools],'read_me_ok':not r.isError}
   # actual MCP create and edit through restore + delete, independent checkpoint file read by harness.
   a=await s.call_tool('create_view',{'elements':json.dumps(first,ensure_ascii=False)}); assert not a.isError,a.content; i=a.structuredContent['checkpointId']; pa=R/'cache/excalidraw-mcp-checkpoints'/(i+'.json');old=json.loads(pa.read_text());(out/'diagram-v1-checkpoint.json').write_text(json.dumps(old,ensure_ascii=False,indent=2));
   b=await s.call_tool('create_view',{'elements':json.dumps([{'type':'restoreCheckpoint','id':i},*new],ensure_ascii=False)}); assert not b.isError,b.content; j=b.structuredContent['checkpointId']; pb=R/'cache/excalidraw-mcp-checkpoints'/(j+'.json'); latest=json.loads(pb.read_text());(out/'diagram-v2-checkpoint.json').write_text(json.dumps(latest,ensure_ascii=False,indent=2));
   ids=lambda x:{e['id'] for e in x['elements'] if 'id' in e}
   preserved=all(e in latest['elements'] for e in old['elements'] if e.get('id')!='old-note');receipt.update({'first_checkpoint':i,'second_checkpoint':j,'v1_elements':len(old['elements']),'v2_elements':len(latest['elements']),'added':sorted(ids(latest)-ids(old)),'removed':sorted(ids(old)-ids(latest)),'unchanged_elements_preserved':preserved,'old_checkpoint_unchanged':json.loads(pa.read_text())==old,'create_ui_resource':next((x.meta for x in t.tools if x.name=='create_view'),None),'export_remote_not_called':True})
   # get the upstream MCP App HTML resource via read_resource to prove it is provided; not render yet
   resources=await s.list_resources(); receipt['resources']=[x.uri for x in resources.resources];
   if resources.resources:
    ui=await s.read_resource(resources.resources[0].uri); html=ui.contents[0].text;receipt['ui_html_bytes']=len(html.encode());receipt['ui_html_sha256']=hashlib.sha256(html.encode()).hexdigest()
   (out/'result.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2,default=str));print(json.dumps(receipt,ensure_ascii=False,indent=2,default=str))
asyncio.run(main())
