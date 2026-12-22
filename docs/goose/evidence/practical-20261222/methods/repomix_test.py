import asyncio, json, os, subprocess, hashlib, re, shutil
from pathlib import Path
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
R=Path.cwd(); out=R/'evidence/repomix';out.mkdir(exist_ok=True)
async def main():
 async with stdio_client(StdioServerParameters(command=str(R/'runtime/node_modules/.bin/repomix'),args=['--mcp'],cwd=str(R),env={'PATH':os.environ['PATH'],'HOME':str(R/'cache/home'),'TMPDIR':str(R/'cache')})) as (read,write):
  async with ClientSession(read,write) as s:
   hello=await s.initialize(); tools=await s.list_tools(); print('server',hello.serverInfo.name,hello.serverInfo.version,'tools',[t.name for t in tools.tools]); receipt={}
   for name, compress in [('full',False),('compressed',True)]:
    r=await s.call_tool('pack_codebase',{'directory':str(R/'repo'),'includePatterns':'src/**','compress':compress,'style':'json'}); x=r.structuredContent or json.loads(r.content[0].text); print(name, 'error=',r.isError, 'keys=',list(x)); print('desc',x.get('description'), 'totalFiles',x.get('totalFiles'),'totalTokens',x.get('totalTokens'))
    if r.isError or 'outputFilePath' not in x: print(x); raise RuntimeError('pack failed')
    shutil.copyfile(x['outputFilePath'],out/(name+'.json')); receipt[name]={k:v for k,v in x.items() if k not in ['outputFilePath','outputId']}; parsed=json.loads((out/(name+'.json')).read_text());print('packed keys',list(parsed),'file shape',type(parsed.get('files')),list(parsed.get('files',{}))[:3]);
   receipt['repo_sha']=subprocess.check_output(['git','-C',str(R/'repo'),'rev-parse','HEAD'],text=True).strip(); receipt['repo_clean']=not bool(subprocess.check_output(['git','-C',str(R/'repo'),'status','--porcelain'],text=True).strip()); (out/'receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2));
asyncio.run(main())
