import {managerDraft,managerTopics,type ManagerTopic} from '../shared/family-manager'

export function installFamilyManager(){
 const trigger=document.getElementById('familyManagerOpen') as HTMLButtonElement
 const profile=document.getElementById('profile') as HTMLSelectElement
 const dialog=document.createElement('dialog')
 dialog.style.cssText='max-width:min(780px,94vw);max-height:88vh;overflow:auto;padding:20px'
 dialog.setAttribute('aria-labelledby','fm-title')
 dialog.innerHTML=`
 <div class="taskbar"><strong id="fm-title">Family Tour Pro · помощник менеджера</strong><button type="button" id="fm-close">Закрыть</button></div>
 <p>Работает без модели и отправки данных. Используйте обезличенный вопрос. Данные очищаются при закрытии.</p>
 <label for="fm-topic">Библиотека знаний: сценарий</label> <select id="fm-topic"></select>
 <details open><summary>Что проверить по сценарию</summary><ul id="fm-knowledge"></ul></details>
 <form id="fm-form">
 <label for="fm-question">Вопрос семьи (без личных данных)</label><textarea id="fm-question" rows="2" required maxlength="600" style="width:100%"></textarea>
 <fieldset><legend>Источник A</legend><label>Дата <input aria-label="Дата A" type="date" id="fm-date-a"></label> <label><input id="fm-confirm-a" type="checkbox"> Письменно подтверждено на нужный период</label><textarea aria-label="Выдержка A" maxlength="800" rows="2" id="fm-source-a" style="width:100%"></textarea></fieldset>
 <fieldset><legend>Источник B</legend><label>Дата <input aria-label="Дата B" type="date" id="fm-date-b"></label> <label><input id="fm-confirm-b" type="checkbox"> Письменно подтверждено на нужный период</label><textarea aria-label="Выдержка B" maxlength="800" rows="2" id="fm-source-b" style="width:100%"></textarea></fieldset>
 <label><input id="fm-conflict" type="checkbox"> Источники расходятся</label>
 <div><button type="submit" class="primary">Подготовить черновики</button></div>
 </form><p id="fm-status" role="status"></p>
 <section id="fm-output" hidden>
 <label for="fm-internal">Карточка для менеджера (не отправлять семье)</label><textarea id="fm-internal" readonly rows="5" style="width:100%"></textarea>
 <label for="fm-supplier">Запрос поставщику</label><textarea id="fm-supplier" readonly rows="3" style="width:100%"></textarea>
 <label for="fm-family">Ответ семье · только после проверки менеджером</label><textarea id="fm-family" readonly rows="3" style="width:100%"></textarea>
 </section>`
 document.body.append(dialog)
 const el=<T extends HTMLElement=HTMLElement>(id:string)=>dialog.querySelector<T>('#fm-'+id)!
 const field=(id:string)=>el<HTMLInputElement>(id)
 const topic=el<HTMLSelectElement>('topic')
 Object.entries(managerTopics).forEach(([key,entry])=>topic.add(new Option(entry.title,key)))
 const paint=()=>el('knowledge').replaceChildren(...managerTopics[topic.value as ManagerTopic].checks.map(check=>{
  const li=document.createElement('li');li.textContent=check;return li
 }))
 const form=el<HTMLFormElement>('form')
 const clear=()=>{el('output').hidden=true;el('status').textContent='';for(const id of ['internal','supplier','family'])field(id).value=''}
 topic.onchange=()=>{paint();clear()}
 form.oninput=clear
 form.onsubmit=e=>{
  e.preventDefault()
  try{
   const draft=managerDraft({topic:topic.value as ManagerTopic,question:field('question').value,conflict:field('conflict').checked,
    sources:['a','b'].map(key=>({text:field('source-'+key).value,date:field('date-'+key).value,confirmed:field('confirm-'+key).checked}))})
   for(const [key,value] of Object.entries(draft))field(key).value=value
   el('output').hidden=false
   el('status').textContent='Черновики готовы. Ничего не отправлено.'
  }catch(error){el('status').textContent=String(error)}
 }
 el('close').onclick=()=>dialog.close()
 dialog.onclose=()=>{form.reset();topic.selectedIndex=0;paint();clear()}
 trigger.onclick=()=>{if(profile.value==='pro'){paint();dialog.showModal()}}
}
