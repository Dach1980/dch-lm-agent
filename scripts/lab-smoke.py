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
 page.click('#openLab')
 page.click('#fresh')
 page.wait_for_selector('#flow svg')
 page.wait_for_selector('#times canvas')
 assert page.inner_text('#summary').count('DENIED')==1
 page.fill('#memo','point')
 page.get_by_text('План исследования · LM Studio').click()
 page.fill('#goal','Check readiness')
 page.click('#generate')
 page.check('#agenda input')
 page.reload()
 page.click('#openLab')
 assert page.input_value('#memo')=='point'
 assert page.is_checked('#agenda input')
 page.select_option('#project','PEA')
 assert not page.input_value('#memo')
 page.select_option('#project','BIONIC')
 for _ in range(4): page.click('#resume')
 assert 'PASS' in page.inner_text('#summary')
 page.click('#context')
 assert 'point' in page.input_value('#input')
 page.click('#openCenter')
 page.check('#queue input')
 page.click('#batch')
 page.wait_for_function("document.querySelector('#validation').innerText.includes('Нужна правка')")
 assert page.evaluate('window.calls')==2
 assert page.is_disabled('#deliver')
 assert page.is_visible('#sendTiming')
 page.evaluate("window.api.runTool=async p=>{window.payload=JSON.parse(p.args);return 'Отклонено пользователем'};void 0")
 page.click('#sendTiming')
 assert page.evaluate('payload.task_id')=='DCH-TIMING'
 assert 'Step one' not in page.evaluate('payload.content')
 page.reload()
 page.click('#openCenter')
 page.wait_for_function("document.querySelector('#validation').innerText.includes('Нужна правка')")
 assert page.is_disabled('#queue input')
 assert page.evaluate('window.calls')==0
 page.click('#leaveCenter')
 page.evaluate('''window.api.runTool=async()=> 'Недоверенные данные GitHub; задача';
 window.api.chats.save=async()=>{};
 window.api.stream=async p=>{if(p.withTools||p.messages.length!==1)throw Error('isolation');window.calls++;return {ok:true,content:['rules','draft','OK'][window.calls-1]}};void 0''')
 page.fill('#input','/task docs/tasks/test.md')
 page.click('#send')
 page.wait_for_function("document.querySelector('#chat').innerText.includes('На приёмку')")
 assert page.evaluate('window.calls')==3
 print('UI PASS')
 b.close()
