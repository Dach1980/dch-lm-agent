import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--allow-file-access-from-files'])
 page=b.new_page()
 page.set_default_timeout(6000)
 page.on('pageerror',lambda err: print(str(err)[:160]))
 page.add_init_script("""window.calls=0;window.api={catalog:async()=>[{path:'docs/tasks/family-tour-pro/FTP-001.md',sha:'test'}],sources:async()=>['Только чтение'],profile:async()=>'default',folder:async()=>'ok',stream:async({withTools})=>(window.calls++,{ok:!withTools,content:'["Step one"]'}),onDelta(){},onToolChunk(){},attach:{onPaths(){}},getSettings:async()=>({baseUrl:'http://localhost:1234/v1',apiKey:'',githubRepo:'demo/demo',githubBranch:'main',workDir:'demo',toolsEnabled:true,readOnly:false,mcpUrl:'http://localhost:5000',githubEnabled:true,githubPublish:true}),setSettings(){},github:{status:async()=>true},shells:async()=>({platform:'linux'}),chats:{list:async()=>[]},models:async()=>({ok:true,models:['qwen']}),runTool:async({name})=>name==='mcp_discover'?'Недоверенные данные MCP; {"tools":[{"name":"a","inputSchema":{"type":"object"}}]}':'Отклонено пользователем'}""")
 page.goto(Path('out/renderer/index.html').resolve().as_uri())
 page.click('#openSettings')
 page.wait_for_selector('#panel-lm')
 page.evaluate("""() => {window.api.detect=async()=>{throw Error('test failure')}}""")
 page.click('#detect')
 page.wait_for_function("document.getElementById('status').textContent.includes('test failure')")
 page.evaluate("""() => {window.api.detect=async()=>'http://127.0.0.1:1234/v1'}""")
 page.fill('#apiKey','')
 page.click('#detect')
 page.wait_for_function("document.getElementById('status').textContent.includes('Подключено')")
 assert page.input_value('#baseUrl')=='http://127.0.0.1:1234/v1'
 for width,height in [(1100,760),(860,540),(580,520)]:
  page.set_viewport_size(dict(width=width,height=height))
  for tab in ['lm','agent','files','git','mcp','engines','ui']:
   page.click('#tab-'+tab)
   assert page.is_visible('#panel-'+tab)
   assert page.locator('#settings section:visible').count()==1
   assert page.locator('#closeSettings').bounding_box()['y']+38<height
   if tab=='git':
    page.locator('#githubPublish').scroll_into_view_if_needed()
    assert page.locator('#githubPublish').evaluate('(el)=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+5,r.y+5)===el}')
 page.click('#closeSettings')
 print('SETTINGS PASS')
 b.close()
