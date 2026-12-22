#!/usr/bin/env python3
"""Read effective context budget via stock Goose ACP, using synthetic /v1/models."""
import http.server,json,os,pathlib,select,subprocess,sys,tempfile,threading
def run(binary):
  out=[]
  for override, advertised, expected in [(None,None,128000),(None,16384,16384),('16384',32768,16384)]:
    requests=[]
    class Handler(http.server.BaseHTTPRequestHandler):
      def log_message(self,*args): pass
      def do_GET(self):
        requests.append(self.path)
        item={'id':'fixture-local','object':'model'}
        if advertised: item['meta']={'n_ctx':advertised}
        payload=json.dumps({'object':'list','data':[item]}).encode()
        self.send_response(200); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(payload)));self.end_headers(); self.wfile.write(payload)
      def do_POST(self):
        self.send_error(501)
    with tempfile.TemporaryDirectory(prefix='goose-context-') as tmp,http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
      env=dict(os.environ,HOME=tmp,GOOSE_PATH_ROOT=tmp+'/profile',GOOSE_PROVIDER='lmstudio',GOOSE_MODEL='fixture-local',LMSTUDIO_HOST=f'http://127.0.0.1:{server.server_address[1]}',GOOSE_DISABLE_KEYRING='true',GOOSE_TELEMETRY_ENABLED='false',NO_PROXY='127.0.0.1,localhost')
      env.pop('GOOSE_CONTEXT_LIMIT',None)
      if override: env['GOOSE_CONTEXT_LIMIT']=override
      threading.Thread(target=server.serve_forever,daemon=True).start()
      p=subprocess.Popen([str(binary),'acp'],cwd=tmp,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0)
      def rpc(i,method,params):
        p.stdin.write((json.dumps({'jsonrpc':'2.0','id':i,'method':method,'params':params})+'\n').encode())
        for _ in range(30):
          if not select.select([p.stdout],[],[],15)[0]: raise TimeoutError(method)
          line=p.stdout.readline()
          if not line: raise RuntimeError('ACP process exited')
          r=json.loads(line)
          if r.get('id')==i:
            if 'error' in r: raise RuntimeError(r['error'])
            return r['result']
        raise RuntimeError('No JSON-RPC result')
      try:
        rpc(1,'initialize',{'protocolVersion':1,'clientCapabilities':{}})
        sid=rpc(2,'session/new',{'cwd':tmp,'mcpServers':[]})['sessionId']
        got=rpc(3,'_goose/unstable/context/report',{'sessionId':sid})['model']['contextLimit']
      finally:
        p.terminate(); p.wait(timeout=10); server.shutdown()
      out.append(dict(override=override,models_meta_n_ctx=advertised,expected=expected,measured_goose_context_limit=got,model_list_requests=requests))
  print(json.dumps(out,indent=2))
  assert all(x['expected']==x['measured_goose_context_limit'] for x in out)
if __name__=='__main__': run(pathlib.Path(sys.argv[1]).resolve())
