import re, json, os, subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin,urlsplit
from playwright.sync_api import sync_playwright
base=Path('school16').resolve()
after=Path('school16-after').resolve()
evidence=Path('school16-proof').resolve()
evidence.mkdir(exist_ok=True)
host='https://dchai.ru'
names=['a-11-1-2-les-a-0189.html','a-11-1-1-les-a-0188.html']
urls={'/assets/brand/titanium-v3/dch-titanium-v3-metallic-transparent.png',
      '/data/catalog/catalog-v3.json','/styles/code-blocks.css','/styles/lesson-visual-palette.css','/styles/theme-system.css'}
for name in names:
 html=(base/'lessons'/name).read_text()
 for ref in re.findall(r'(?:src|href)=[\'"]([^\'"]+)',html):
  u=urlsplit(urljoin(host+'/lessons/'+name,ref))
  if u.hostname=='dchai.ru' and u.path.startswith(('/styles/','/scripts/','/assets/','/lessons/practice/')): urls.add(u.path)
def grab(x):
 file=base/x.lstrip('/')
 if not file.exists():
  file.parent.mkdir(parents=True,exist_ok=True)
  tmp=file.with_suffix(file.suffix+'.tmp')
  if subprocess.run(['curl','-fsS','--max-time','20',host+x,'-o',str(tmp)],capture_output=True).returncode==0:tmp.replace(file)
with ThreadPoolExecutor(12) as pool:list(pool.map(grab,sorted(urls)))
rows=[]
svg=None
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('DCH_CHROMIUM') or None,args=['--disable-gpu','--no-sandbox','--disable-dev-shm-usage'])
 for name in names:
  for stage in ['before','text','svg'] if name==names[0] else ['before','text']:
   for width in [390,1440]:
    context=b.new_context(viewport={'width':width,'height':920},service_workers='block',locale='ru-RU')
    page=context.new_page()
    faults=[];blocked=set();missing=set()
    page.on('pageerror',lambda err:faults.append(str(err)))
    def route(r):
     u=urlsplit(r.request.url)
     if u.hostname!='dch-preview.test':
      blocked.add(u.hostname);r.abort();return
     p=base/u.path.lstrip('/')
     if u.path=='/lessons/'+name and stage!='before':p=after/name
     if p.is_file():r.fulfill(path=p)
     else:missing.add(u.path);r.fulfill(status=404,body='not in offline snapshot')
    page.route('**/*',route)
    page.goto('http://dch-preview.test/lessons/'+name,wait_until='load')
    if name==names[0]:
     assert page.locator('#anchor-threshold').count()
     page.select_option('#anchor-threshold','0.9')
     result=page.locator('#anchor-result').inner_text()
     assert '100%' in result and '25%' in result,result
     diagram=page.locator('[data-diagram-type="anchors-comparison"]')
     assert diagram.count()==1
     if stage=='before':
      diagram.screenshot(path=evidence/f'anchors-diagram-before-{width}.png')
     if stage=='svg':
      svg=page.evaluate("""() => {
        const find=root=>{const el=root.querySelector('[data-diagram-type="anchors-comparison"]');return el.closest('figure')||el;};
        const original=find(document);
        const revised=window.DCHLessonSVG.render({
          id:'dch-test-comparison',type:'anchors-comparison',layout:'grid',title:'Точность и охват',
          description:'Из восьми вариантов a=1 покрывает четыре с тремя совпадениями; a=1 и b=1 покрывает два, оба совпадают.',
          caption:'Точность / охват',
          nodes:[{id:'a',title:'Только a=1',detail:'75% / 50%'},{id:'ab',title:'a=1 и b=1',detail:'100% / 25%'}]
        });
        const before=document.querySelector('main').cloneNode(true);
        find(before).remove();
        original.replaceWith(revised);
        const after=document.querySelector('main').cloneNode(true);
        find(after).remove();
        if (before.outerHTML!==after.outerHTML) throw Error('A section outside the diagram changed');
        const drawn=revised.querySelector('svg')||revised;
        const standalone=drawn.cloneNode(true);
        const live=[drawn,...drawn.querySelectorAll('*')], copied=[standalone,...standalone.querySelectorAll('*')];
        live.forEach((v,i)=>['fill','stroke'].forEach(attr=>{
          if(v.getAttribute(attr)?.includes('var('))copied[i].setAttribute(attr,getComputedStyle(v)[attr]);
        }));
        return new XMLSerializer().serializeToString(standalone);
      }""")
      assert '75%' in svg and '25%' in svg
      diagram=page.locator('[data-diagram-type="anchors-comparison"]')
      diagram.scroll_into_view_if_needed()
      diagram.screenshot(path=evidence/f'anchors-diagram-{width}.png')
      # Test the exact saved SVG as a standalone image, not just inline DOM.
      asset_path=base/'lessons/assets/anchors-comparison.svg'
      asset_path.parent.mkdir(exist_ok=True)
      asset_path.write_text(svg,encoding='utf-8')
      info=page.evaluate('''async () => {
        const image=new Image(720,268);
        image.src='assets/anchors-comparison.svg';
        image.alt='Точность и охват: 75% и 50%; 100% и 25%.';
        await image.decode();
        const figure=document.querySelector('[data-diagram-type="anchors-comparison"]').closest('figure');
        figure.after(image);
        const ok=image.naturalWidth===720 && image.naturalHeight===268 && !!image.alt;
        image.remove();
        return ok;
      }''')
      assert info,'standalone SVG did not decode'
    if name==names[0]:
     if stage=='svg':
      page.locator('#anchors-1112-3').scroll_into_view_if_needed()
     else:
      page.locator('#anchors-1112-0').scroll_into_view_if_needed()
    page.screenshot(path=evidence/f'{name[:-5]}-{stage}-{width}.png',animations='disabled',full_page=False)
    state=page.evaluate("""() => ({
     overflow:document.documentElement.scrollWidth>innerWidth,
     h1:document.querySelector('h1')?.textContent,
     languages:[...document.querySelectorAll('link[hreflang]')].map(e=>e.getAttribute('hreflang')),
     brokenImages:[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src'))
    })""")
    assert not state['overflow'] and not faults and not missing and not state['brokenImages'],(name,width,state,faults,missing)
    assert state['languages']==['ru','en','zh-Hans'],state
    rows.append(dict(file=name,stage=stage,width=width,**state,errors=faults,blocked=sorted(str(x) for x in blocked),missing=sorted(missing),threshold=name==names[0],standalone_svg=stage=='svg'))
    context.close()
 b.close()
if svg:(evidence/'anchors-comparison.svg').write_text(svg)
(evidence/'results.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
print(json.dumps(rows,ensure_ascii=False))
