#!/usr/bin/env python3
"""Loopback-only regression fixture for official Goose CLI, no network/real data."""
import http.server, json, os, pathlib, subprocess, sys, threading, tempfile
FILES={'README.md':'README-SYNTHETIC-R17', 'capabilities.csv':'name,value\nfixture,CSV-SYNTHETIC-C29'}
PAIRS=list(FILES)
COMMANDS={name:f'cat -- {name}' for name in PAIRS}
def run(binary):
  report=[]
  for scenario,cycles,limit in [('one_pair',1,None),('repeat_unchanged',3,None),('repeat_limit_16k',3,'16384')]:
    records=[]; errors=[]
    class Server(http.server.BaseHTTPRequestHandler):
      def log_message(self,*a): pass
      def reply(self,data):
          b=json.dumps(data).encode()
          self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
      def complete(self,req,ident,resp,reason,usage):
          if not req.get('stream'):
              self.reply({'id':ident,'object':'chat.completion','created':1,'model':'fixture-local','choices':[{'index':0,'message':resp,'finish_reason':reason}],'usage':usage})
              return
          delta=dict(resp)
          if 'tool_calls' in delta:
              delta['tool_calls']=[dict(tc,index=i) for i,tc in enumerate(delta['tool_calls'])]
          base={'id':ident,'object':'chat.completion.chunk','created':1,'model':'fixture-local'}
          events=[dict(base,choices=[{'index':0,'delta':delta,'finish_reason':None}]),dict(base,choices=[{'index':0,'delta':{},'finish_reason':reason}]),dict(base,choices=[],usage=usage)]
          data=(''.join(f'data: {json.dumps(event)}\n\n' for event in events)+'data: [DONE]\n\n').encode()
          self.send_response(200); self.send_header('Content-Type','text/event-stream');self.send_header('Content-Length',str(len(data))); self.end_headers();self.wfile.write(data)
      def do_GET(self):
          self.reply({'object':'list','data':[{'id':'fixture-local','object':'model'}]})
      def do_POST(self):
        if self.path!='/v1/chat/completions':
          self.send_error(404);return
        req=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        msgs=req.get('messages',[]); tools=[t['function']['name'] for t in req.get('tools',[])]
        tool=next((t for t in tools if t in ('shell','developer__shell')),None)
        if not tool:
            self.complete(req,'aux',{'role':'assistant','content':'Synthetic control'},'stop',{'prompt_tokens':32,'completion_tokens':3,'total_tokens':35})
            return
        hist=[]
        for msg in msgs:
            for tc in msg.get('tool_calls',[]):hist.append((tc['id'],json.loads(tc['function']['arguments'])))
        res={msg.get('tool_call_id'):msg.get('content','') for msg in msgs if msg.get('role')=='tool'}
        prior=records[-1]['issued'] if records else []
        matched=[(id,name) for id,name in prior if id in res and FILES[name] in str(res[id]) and (id,{'command':COMMANDS[name]}) in hist]
        if len(matched)!=len(prior):errors.append({'missing_from_followup':prior,'matched':matched})
        n=len(records)
        served={'previous_expected':prior,'matched':matched,'history_result_count':len(res),'declared_tools':tools,'issued':[],'debug_hist':hist,'debug_res':res}
        resp={'role':'assistant','content':'PROBE-COMPLETE'}; reason='stop'
        if n<cycles:
            tool=next((t for t in tools if t in ('shell','developer__shell')),None)
            if not tool:
                errors.append({'missing_tool':tools})
            else:
                served['issued']=[(f'call_{n}_{k}',name) for k,name in enumerate(PAIRS)]
                resp={'role':'assistant','content':None,'tool_calls':[{'id':id,'type':'function','function':{'name':tool,'arguments':json.dumps({'command':COMMANDS[name]})}} for id,name in served['issued']]}
                reason='tool_calls'
        # Keep input tiny; this fixture never simulates truncation or real inference.
        records.append(served)
        self.complete(req,f'fixture_{n}',resp,reason,{'prompt_tokens':512+n*100,'completion_tokens':30,'total_tokens':542+n*100})
    with tempfile.TemporaryDirectory(prefix='g16-synthetic-') as tmp, http.server.ThreadingHTTPServer(('127.0.0.1',0),Server) as hserver:
        for name,value in FILES.items(): pathlib.Path(tmp,name).write_text(value)
        os.mkdir(tmp+'/home')
        port=hserver.server_address[1]
        env=dict(os.environ,HOME=tmp+'/home',GOOSE_PATH_ROOT=tmp+'/profile',GOOSE_MODE='auto',GOOSE_TELEMETRY_ENABLED='false',GOOSE_PROVIDER='lmstudio',GOOSE_MODEL='fixture-local',LMSTUDIO_HOST=f'http://127.0.0.1:{port}',GOOSE_DISABLE_KEYRING='true',NO_PROXY='127.0.0.1,localhost')
        env.pop('GOOSE_CONTEXT_LIMIT',None)
        if limit:env['GOOSE_CONTEXT_LIMIT']=limit
        server=threading.Thread(target=hserver.serve_forever,daemon=True); server.start()
        args=[str(binary),'run','--no-profile','--with-builtin','developer','--text','Read README.md and capabilities.csv using the shell, then reply with their synthetic marker.', '--output-format','text']
        try: p=subprocess.run(args,cwd=tmp,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=45)
        finally: hserver.shutdown()
        report.append(dict(scenario=scenario,goose_context_limit=limit,exit=p.returncode,requests=records,errors=errors,terminal_marker='PROBE-COMPLETE' in p.stdout,diagnostic=p.stderr[-1500:]))
  print(json.dumps(report,indent=2))
  assert all(not r['errors'] and r['exit']==0 and r['terminal_marker'] and len(r['requests'])==(2 if r['scenario']=='one_pair' else 4) for r in report)
if __name__=='__main__':
    run(pathlib.Path(sys.argv[1]).resolve())
