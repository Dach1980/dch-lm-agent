import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path.cwd();out=R/'evidence/excalidraw'; receipts=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=str(R/'cache/chromium'),headless=True,env={'PATH':os.environ['PATH'],'HOME':str(R/'cache/browser-home'),'TMPDIR':str(R/'cache')});
 for version in (1,2):
  page=b.new_page(viewport={'width':1200,'height':1000});errors=[];remote=[]; page.on('pageerror',lambda e: errors.append(str(e))); page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
  def restrict(route):
   if route.request.url.startswith('http://127.0.0.1:4179/') or route.request.url.startswith('data:'): route.continue_()
   else: remote.append(route.request.url.split('?')[0]);route.abort()
  page.route('**/*',restrict);page.goto(f'http://127.0.0.1:4179/lab.html?v={version}',wait_until='domcontentloaded',timeout=30000);page.wait_for_function('window.labExport != null',timeout=45000); data=page.evaluate('window.labExport');
  (out/f'diagram-v{version}.svg').write_text(data['svg']); (out/f'diagram-v{version}.excalidraw').write_text(data['scene']);page.screenshot(path=str(out/f'diagram-v{version}.png'),full_page=True);receipts.append({'version':version,'element_count':data['elementCount'],'texts':data['texts'],'viewBox':data['viewBox'],'external_blocked_count':len(remote),'errors':errors});page.close()
 b.close()
(out/'render-check.json').write_text(json.dumps(receipts,ensure_ascii=False,indent=2));print(json.dumps(receipts,ensure_ascii=False,indent=2))
