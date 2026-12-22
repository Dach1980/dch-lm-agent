import json,os,shlex,subprocess,hashlib
from pathlib import Path
R=Path.cwd();goose=R/'goose-cli/goose';out=R/'evidence/goose-stock';out.mkdir(exist_ok=True)
env={'PATH':os.environ['PATH'],'HOME':str(R/'cache/home'),'TMPDIR':str(R/'cache'),'GOOSE_TELEMETRY_ENABLED':'false','GOOSE_PATH_ROOT':str(R/'cache/goose-profile')}
for k in ('XDG_CONFIG_HOME','XDG_DATA_HOME','XDG_STATE_HOME','XDG_CACHE_HOME'):
 p=R/'cache'/k.lower();p.mkdir(exist_ok=True);env[k]=str(p)
# No model, only listTools. One bounded read call for PDF and one for Excalidraw read_me.
def tool(name,args):return {'action':'callTool','name':name,'arguments':args}
configs=[('pdf',[str(R/'pdfenv/bin/mcp-read-pdf')],[tool('read_pdf',{'file_path':str(R/'evidence/pdf/synthetic-project.pdf'),'pages':[1]})]),('repomix',[str(R/'runtime/node_modules/.bin/repomix'),'--mcp'],[]),('playwright',[str(R/'runtime/node_modules/.bin/playwright-mcp'),'--headless','--isolated','--executable-path',str(R/'cache/chromium')],[]),('devtools',[str(R/'runtime/node_modules/.bin/chrome-devtools-mcp'),'--headless','--isolated','--executablePath',str(R/'cache/chromium'),'--no-usage-statistics','--no-performance-crux'],[]),('excalidraw',['node',str(R/'excalidraw/dist/index.js'),'--stdio'],[tool('read_me',{})])]
results=[]
for name,cmd,actions in configs:
 try:
  r=subprocess.run([str(goose),'mcp-probe',shlex.join(cmd),'--script','-'],input=json.dumps({'steps':[{'action':'listTools'},*actions]}),env=env,cwd=R,text=True,capture_output=True,timeout=45); row={'name':name,'exit':r.returncode}
  if r.returncode==0:
   data=json.loads(r.stdout); ts=data['results'][0]['result']['tools']; row['tools']=[t['name'] for t in ts];row['tool_count']=len(ts); row['calls']=[{'name':a['name'],'isError':b['result'].get('isError',False),'response_sha256':hashlib.sha256(json.dumps(b['result'],sort_keys=True).encode()).hexdigest()} for a,b in zip(actions,data['results'][1:])]
  else: row['error']=r.stderr[-800:].replace(str(R),'<lab>')
 except Exception as e:row={'name':name,'error':str(e).replace(str(R),'<lab>')}
 results.append(row);print(name,row.get('exit'),row.get('tool_count'),row.get('calls'),row.get('error'),flush=True)
(out/'discovery.json').write_text(json.dumps({'goose':'1.63.0','official_release_archive_sha256':'8d193e48ebb5deb9fe8f1f151b49127d04c7cfa8d174beb9084ab0c7e7f0842e','no_llm':True,'results':results},ensure_ascii=False,indent=2))
