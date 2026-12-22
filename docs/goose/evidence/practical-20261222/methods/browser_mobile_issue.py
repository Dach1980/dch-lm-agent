import asyncio, json, os, sys,re
from pathlib import Path
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.types import ListRootsResult,Root
async def roots(ctx):return ListRootsResult(roots=[Root(uri=Path.cwd().as_uri(),name='Goose synthetic test')])
R=Path.cwd();out=R/'evidence/browser';env={'PATH':os.environ['PATH'],'HOME':str(R/'cache/browser-home'),'TMPDIR':str(R/'cache'),'PLAYWRIGHT_BROWSERS_PATH':str(R/'cache/browser')};
for key in ('HTTPS_PROXY','HTTP_PROXY','NO_PROXY','https_proxy','http_proxy','no_proxy'):
 if key in os.environ: env[key]=os.environ[key]
proxy=os.environ.get('HTTPS_PROXY') or ''; url='https://dchai.ru/'
probe='''() => ({url: location.href,title:document.title, viewport:{width:innerWidth,height:innerHeight}, scrollWidth: document.documentElement.scrollWidth, h1: [...document.querySelectorAll('h1')].map(e=>e.innerText), images:[...document.images].length, brokenImages:[...document.images].filter(e=>e.complete&&!e.naturalWidth).map(e=>e.getAttribute('src')), horizontalOverflow:[...document.querySelectorAll('body *')].filter(e=>{let r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right>innerWidth+2&&r.width>8}).slice(0,12).map(e=>({tag:e.tagName,text:e.innerText?.trim().slice(0,100),href:e.getAttribute('href'),parent:e.parentElement?.className,cls:typeof e.className==='string'?e.className:'',width:Math.round(e.getBoundingClientRect().width),right:Math.round(e.getBoundingClientRect().right)})), links:[...document.querySelectorAll('a[href]')].length, nav:[...document.querySelectorAll('nav a')].slice(0,12).map(e=>({text:e.innerText,href:e.getAttribute('href')})), load:performance.getEntriesByType('navigation').map(n=>({status:n.responseStatus,dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd)}))})'''
async def main(which):
 if which=='pw':args=['--headless','--isolated','--executable-path',str(R/'cache/chromium'),'--viewport-size','1365x900','--output-dir',str(out),'--timeout-navigation','25000'];command='playwright-mcp';args+=['--proxy-server',proxy] if proxy else []
 else:args=['--headless','--isolated','--executablePath',str(R/'cache/chromium'),'--viewport','1365x900','--no-usage-statistics','--no-performance-crux'];command='chrome-devtools-mcp';args+=['--proxyServer',proxy] if proxy else []
 receipt=[]
 async with stdio_client(StdioServerParameters(command=str(R/'runtime/node_modules/.bin'/command),args=args,cwd=str(R),env=env)) as (read,write):
  async with ClientSession(read,write,list_roots_callback=roots) as s:
   h=await s.initialize(); t=await s.list_tools(); print(h.serverInfo.name,h.serverInfo.version,'tools:',len(t.tools))
   async def call(name,args):
    try:
     async with asyncio.timeout(45): r=await s.call_tool(name,args)
     a=[c.text for c in r.content if c.type=='text']; result={'name':name,'args':args,'isError':r.isError,'text':a};receipt.append(result); print(name,'err',r.isError, 'text',str(a)[:800],flush=True); (out/(which+'-overflow-receipt.json')).write_text(json.dumps(receipt,ensure_ascii=False,indent=2)); return result
    except Exception as e: print('exception',name,type(e),str(e),flush=True);receipt.append({'name':name,'exception':str(e)});(out/(which+'-overflow-receipt.json')).write_text(json.dumps(receipt,ensure_ascii=False,indent=2));return {'isError':True,'text':[str(e)]}
   if which=='pw':
    nav=await call('browser_navigate',{'url':url});
    if nav['isError']:return
    await call('browser_resize',{'width':390,'height':844});await call('browser_evaluate',{'function':"() => {const a=[...document.querySelectorAll('.topline a')].find(x=>x.innerText.includes('Все публикации'));if(!a)return null;window.scrollTo({top:window.scrollY+a.getBoundingClientRect().top-220,left:0,behavior:'instant'});const r=a.getBoundingClientRect();return {text:a.innerText,right:r.right,top:r.top,scrollY:window.scrollY,width:innerWidth,scrollWidth:document.documentElement.scrollWidth}}"});await call('browser_take_screenshot',{'scale':'css','filename':'evidence/browser/pw-mobile-overflow.jpg','type':'jpeg'});await call('browser_close',{})
   else:
    nav=await call('new_page',{'url':url,'timeout':25000});
    if nav['isError']:return
    pg=await call('list_pages',{}); txt=' '.join(pg['text']); match=re.search(r'(\d+):[^\n]*https://dchai\.ru',txt); print('page match',str(match));
    if not match:return
    n=int(match.group(1)); await call('evaluate_script',{'pageId':n,'function':probe,'waitForStableDom':False});await call('list_console_messages',{'pageId':n,'types':['error','warn'],'pageSize':30});await call('list_network_requests',{'pageId':n,'pageSize':100});await call('take_screenshot',{'pageId':n,'format':'jpeg','quality':82,'filePath':'evidence/browser/cdp-desktop.jpg'});await call('performance_start_trace',{'pageId':n,'reload':True,'autoStop':True});await call('resize_page',{'pageId':n,'width':390,'height':844});await call('evaluate_script',{'pageId':n,'function':probe,'waitForStableDom':False});await call('take_screenshot',{'pageId':n,'format':'jpeg','quality':82,'filePath':'evidence/browser/cdp-mobile.jpg'})
asyncio.run(main(sys.argv[1]))
