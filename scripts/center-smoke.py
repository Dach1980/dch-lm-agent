import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--allow-file-access-from-files'])
 page=b.new_page()
 page.set_default_timeout(6000)
 page.on('pageerror',lambda err: print(str(err)[:160]))
 page.add_init_script("""window.calls=0;window.api={catalog:async()=>[{path:'docs/tasks/family-tour-pro/FTP-001.md',sha:'test'}],sources:async()=>['Только чтение'],profile:async()=>'default',folder:async()=>'ok',stream:async({withTools})=>(window.calls++,{ok:!withTools,content:'["Step one"]'}),onDelta(){},onToolChunk(){},attach:{onPaths(){}},getSettings:async()=>({githubRepo:'x/y',githubBranch:'main',workDir:'demo',toolsEnabled:true,readOnly:false,mcpUrl:'http://localhost:5000',githubEnabled:true,githubPublish:true}),setSettings(){},github:{status:async()=>true},shells:async()=>({platform:'linux'}),chats:{list:async()=>[]},models:async()=>({ok:true,models:['qwen']}),runTool:async({name})=>name==='mcp_discover'?'Недоверенные данные MCP; {"tools":[{"name":"a","inputSchema":{"type":"object"}}]}':'Отклонено пользователем'}""")
 page.goto(Path('out/renderer/index.html').resolve().as_uri())
 page.evaluate("""() => {
 window.records=[]
 window.api.catalog=async()=>[{path:'docs/tasks/FTP-002.md',sha:'test'}]
 window.api.sources=async()=>['Generate report']
 window.api.stream=async()=>({ok:true,content:++window.calls===1?'draft':'OK'})
 window.api.runTool=async p=>{
   records.push(JSON.parse(p.args))
   return ['Отклонено пользователем','GitHub HTTP 403','Публикация не подтверждена.', 'Отчёт опубликован: https://github.com/x/y/blob/'+'a'.repeat(40)+'/docs/audit/reports/test.md'][records.length-1]
 }
 }""")
 page.click('#openCenter')
 page.check('#queue input')
 page.click('#batch')
 for _ in range(3): page.click('#deliver')
 assert page.is_disabled('#deliver')
 assert page.is_visible('#unlock')
 page.on("dialog",lambda dialog:dialog.accept())
 page.click('#unlock')
 page.click('#deliver')
 page.wait_for_selector('#openReceipt')
 assert page.is_disabled('#deliver')
 assert page.evaluate('records.length')==4
 assert 'draft' in page.evaluate('records[3].content')
 page.reload()
 page.evaluate("window.api.catalog=async()=>[{path:'docs/tasks/FTP-002.md',sha:'test'}];void 0")
 page.click('#openCenter')
 page.wait_for_selector('#openReceipt')
 assert page.is_disabled('#deliver')
 print('GITHUB UI PASS (mock)')
 b.close()
