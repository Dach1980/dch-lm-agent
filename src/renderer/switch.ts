import type {Listing} from '../shared/switch'
export function installSwitch(){
 const api=window.api
 const modal=document.createElement('dialog')
 modal.style.cssText='width:min(920px,94vw);padding:20px;max-height:88vh;overflow:auto'
 modal.id="switchPanel"
 modal.innerHTML=`<div class="taskbar"><strong>DCH Switch 0.2 · GitHub → Goose</strong><button id="sw-close">Закрыть</button></div>
 <p id="sw-scope"></p><div class="taskbar"><button id="sw-refresh">Обновить</button>
 <label><input id="sw-watch" type="checkbox" checked> Опрос каждую минуту при открытой очереди</label></div>
 <p id="sw-budget"></p><select id="sw-items" size="6" style="width:100%;height:auto"></select>
 <p id="sw-info" style="overflow-wrap:anywhere"></p>
 <div class="taskbar"><button id="sw-view">Прочитать</button><button id="sw-run" class="primary">Передать Goose</button>
 <button id="sw-stop">Стоп</button><button id="sw-answer">Ответ</button><button id="sw-publish">Опубликовать ответ…</button></div>
 <p id="sw-hint"></p><p id="sw-status" role="status"></p><pre id="sw-body" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:35vh;overflow:auto"></pre>`
 document.body.append(modal)
 const el=(id:string)=>modal.querySelector<HTMLElement>('#sw-'+id)!
 const items=el('items') as HTMLSelectElement
 let list:Listing|undefined,profile='',running='',busy=false,viewed='',timer=0
 const row=()=>list?.rows.find(x=>x.id===items.value)
 function paint(){
  const r=row()
  el('info').textContent=r?[r.path,r.sha,r.state,r.local].filter(Boolean).join(' · '):'Нет записей'
  for(const key of ['refresh','view','run','answer','publish','close','stop']){
   ;(el(key) as HTMLButtonElement).disabled=key==='stop'?!running:busy||(key!=='refresh'&&key!=='close'&&(!r||
    (key==='run'&&(viewed!==r.id||!!r.local||r.state!=='Новое'))||
    (['answer','publish'].includes(key)&&r.local!=='Готово локально')||
    (key==='publish'&&(r.state==='Опубликовано'||viewed!=='answer'+r.id))))
  }
  el('hint').textContent=r&&r.state==='Новое'&&!r.local&&viewed!==r.id&&!busy?'Сначала нажмите «Прочитать», затем «Передать Goose».':''
  items.disabled=busy
 }
 function clear(){viewed='';el('body').textContent='';paint()}
 async function refresh(){
  const data=await api.switchQueue(profile,'list') as Listing
  const old=items.value
  list=data
  const u=data.usage
  el('scope').textContent=data.scope+' · '+data.rows.filter(x=>!x.local&&x.state==='Новое').length+' новых · '+new Date().toLocaleTimeString()
  el('budget').textContent='Сегодня UTC · попытки '+u.count+'/5 · ввод '+u.chars+'/36 000 знаков · 8 мин на попытку. Стоимость провайдера неизвестна.'
  items.replaceChildren(...data.rows.map(x=>new Option((x.local||x.state)+' · '+x.path.split('/').pop(),x.id)))
  items.value=data.rows.some(x=>x.id===old)?old:data.rows[0]?.id||''
  if(old!==items.value)clear()
 }
 async function act(action:string){
  if(busy)return
  busy=true
  const id=items.value
  running=action==='run'?'switch-'+id:''
  paint()
  try{
   if(action==='list'){await refresh();return}
   el('status').textContent=action==='run'?'Проверяю выбранную рецензию и настройки Goose…':'Запрос…'
   const result=await api.switchQueue(profile,action,id) as string
   el('body').textContent=result
   viewed=action==='view'?id:'answer'+id
   el('status').textContent=action==='view'?'Проверьте источник перед передачей. Имя файла не подтверждает автора.':action==='run'?'Ответ сохранён локально.':action==='publish'?'Опубликовано':'Ответ Goose'
  }catch(e){el('status').textContent=String(e)}
  finally{
   running=''
   if(action==='run'||action==='publish')try{await refresh()}catch(e){el('status').textContent+=' · '+String(e)}
   busy=false;paint()
  }
 }
 api.onAgentStep?.((id,label)=>{if(running&&id===running)el('status').textContent=label})
 items.onchange=()=>{clear();el('status').textContent=''}
 for(const key of ['run','view','publish','answer'])el(key).onclick=()=>void act(key)
 el('refresh').onclick=()=>void act('list')
 el('stop').onclick=()=>api.abort(running)
 modal.oncancel=e=>{if(busy)e.preventDefault()}
 modal.onclose=()=>window.clearInterval(timer)
 el('close').onclick=()=>modal.close()
 document.getElementById('switchOpen')!.onclick=()=>{
  profile=(document.getElementById('profile') as HTMLSelectElement).value
  list=undefined;items.replaceChildren();clear()
  for(const key of ['scope','budget','status'])el(key).textContent=''
  modal.showModal();void act('list')
  timer=window.setInterval(()=>{if((el('watch') as HTMLInputElement).checked)void act('list')},60000)
 }
}
