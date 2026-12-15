import type {ReportRef} from '../shared/types'
export function reportActions(parent:HTMLElement,ref:ReportRef,profile:string){
 const row=document.createElement('div')
 row.className='reportActions'
 const result=document.createElement('span')
 result.setAttribute('role','status')
 const api=window.api
 function button(host:HTMLElement,label:string,work:()=>Promise<void>){
  const btn=document.createElement('button')
  btn.type='button'
  btn.textContent=label
  btn.onclick=async()=>{
   btn.disabled=true
   try{await work()}catch(e){alert(String(e))}finally{btn.disabled=false}
  }
  host.append(btn)
 }
 async function save(){
  const path=await api.report(profile,ref,'save')
  if(path)result.textContent='Сохранено · '+path
 }
 async function open(){
  const raw=await api.report(profile,ref,'view')
  const box=document.createElement('dialog')
  box.className='planReport'
  const head=document.createElement('div')
  head.className='reportActions'
  const title=document.createElement('strong')
  title.textContent='Полный отчёт · Markdown'
  head.append(title)
  const pre=document.createElement('pre')
  pre.textContent=raw
  const status=document.createElement('div')
  status.setAttribute('role','status')
  button(head,'Сохранить .md',async()=>{await save();status.textContent=result.textContent})
  button(head,'Опубликовать на GitHub…',async()=>{
   const url=await api.report(profile,ref,'publish')
   if(!url)return
   for(const el of [result,status]){
    el.textContent='Отчёт в GitHub · '
    button(el,'Открыть',()=>api.github.openReport(url))
   }
  })
  button(head,'Закрыть',async()=>box.close())
  box.append(head,status,pre)
  box.onclose=()=>box.remove()
  document.body.append(box)
  box.showModal()
 }
 button(row,'Отчёт и GitHub…',open)
 button(row,'Сохранить .md',save)
 row.append(result)
 parent.append(row)
}
