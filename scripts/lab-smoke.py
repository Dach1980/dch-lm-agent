import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--allow-file-access-from-files'])
 page=b.new_page()
 page.set_default_timeout(6000)
 page.on('pageerror',lambda err: print(str(err)[:160]))
 page.add_init_script("""window.api={onDelta(){},onToolChunk(){},attach:{onPaths(){}},getSettings:async()=>({workDir:'demo',toolsEnabled:true,readOnly:false,mcpUrl:'http://localhost:5000',githubEnabled:true,githubPublish:true}),setSettings(){},github:{status:async()=>true},shells:async()=>({platform:'linux'}),chats:{list:async()=>[]},models:async()=>({ok:true,models:['qwen']}),runTool:async({name})=>name==='mcp_discover'?'Недоверенные данные MCP; {"tools":[{"name":"a","inputSchema":{"type":"object"}}]}':'Отклонено пользователем'}""")
 page.goto(Path('out/renderer/index.html').resolve().as_uri())
 page.click('#openLab')
 page.click('#fresh')
 page.wait_for_selector('#flow svg')
 page.wait_for_selector('#times canvas')
 assert page.inner_text('#summary').count('DENIED')==1
 page.fill('#memo','point')
 page.reload()
 page.click('#openLab')
 assert page.input_value('#memo')=='point'
 page.select_option('#project','PEA')
 assert not page.input_value('#memo')
 page.select_option('#project','BIONIC')
 for _ in range(4): page.click('#resume')
 assert 'PASS' in page.inner_text('#summary')
 page.click('#context')
 assert 'point' in page.input_value('#input')
 print('UI PASS')
 b.close()
