import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--allow-file-access-from-files'])
 page=b.new_page()
 page.set_default_timeout(6000)
 page.on('pageerror',lambda err: print(str(err)[:160]))
 page.add_init_script("""window.calls=0;window.api={catalog:async()=>[{path:'docs/tasks/family-tour-pro/FTP-001.md',sha:'test'}],sources:async()=>['Только чтение'],profile:async()=>'pro',folder:async()=>'ok',stream:async({withTools})=>(window.calls++,{ok:!withTools,content:'["Step one"]'}),onDelta(){},onToolChunk(){},attach:{onPaths(){}},getSettings:async()=>({baseUrl:'http://localhost:1234/v1',apiKey:'',githubRepo:'demo/demo',githubBranch:'main',workDir:'demo',toolsEnabled:true,readOnly:false,mcpUrl:'http://localhost:5000',githubEnabled:true,githubPublish:true}),setSettings(){},github:{status:async()=>true},shells:async()=>({platform:'linux'}),chats:{save:async x=>window.saved=x,list:async()=>[]},models:async()=>({ok:true,models:['qwen']}),runTool:async({name})=>name==='mcp_discover'?'Недоверенные данные MCP; {"tools":[{"name":"a","inputSchema":{"type":"object"}}]}':'Отклонено пользователем'}""")
 page.goto(Path('out/renderer/index.html').resolve().as_uri())
 page.wait_for_function("document.getElementById('engine').onchange!==null")
 page.evaluate("window.api.agentTurn=async (...args)=>{window.args=args;return 'Проверено '+args[2]}")
 for w in [1240,860]:
  page.set_viewport_size(dict(width=w,height=650))
  for name in ['goose','codex','chatgpt','native']:
   page.select_option('#engine',name)
   assert page.is_visible('#reviewChoice')==(name=='goose')
   assert page.is_visible('#model')==(name=='native')
   assert page.locator('#send').bounding_box()['x']<w
   if name=='goose':page.check('#reviewBridge')
   if name in ['goose','codex']:
    page.fill('#input','Проверка '+name)
    page.click('#send')
    page.wait_for_function("name=>window.saved?.messages.at(-1).content==='Проверено '+name",arg=name)
    assert page.evaluate('window.args[4]')==(name=='goose')
    assert page.evaluate('window.args[3]')=='Проверка '+name
   print(w,name,'OK')
 b.close()
