export const steps=['Python','Docker','Pods','Services','MCP']
export const commands=[
 'python3 --version',
 "docker info --format '{{.ServerVersion}} {{.ContainersRunning}}'",
 "kubectl --request-timeout=8s get pods --no-headers",
 "kubectl --request-timeout=8s get services -o name"
]
export type Row={status:string,detail:string,ms:number,at:string}
export function check(i:number,out:string):[string,string]{
 if(out.startsWith('Отклонено'))return ['DENIED','']
 if(/^(Заблокировано|Инструмент|WSL не найден)/.test(out))return ['BLOCKED','']
 if(out.includes('Остановлено'))return ['CANCELLED','']
 if(i===4){
  try{
   if(!out.startsWith('Недоверенные данные MCP;'))throw Error()
   const {tools,nextCursor}=JSON.parse(out.slice(out.indexOf('{')))
   if(!Array.isArray(tools)||tools.some(t=>!t?.name||t.inputSchema?.type!=='object'))throw Error()
   return [tools.length&&!nextCursor?'PASS':'PARTIAL','Схем получено — '+tools.length]
  }catch{return ['FAIL','Нет подтверждённого каталога']}
 }
 const match=out.match(/\n\[код выхода: (\d+)\]$/)
 if(!match||match[1]!=='0')return ['FAIL',match?'exit '+match[1]:'Нет кода завершения']
 const body=out.slice(0,match.index).trim()
 if(!body||body.includes('вывод обрезан'))return ['PARTIAL','Пустой или неполный ответ']
 if(i===0&&/^Python \d+\.\d+\.\d+$/.test(body))return ['PASS',body]
 if(i===1&&/^\d+\.\d+\.\d+ \d+$/.test(body))return ['PASS','Версия и число контейнеров — '+body]
 const lines=body.split(/\r?\n/)
 if(i===2){
  const ready=lines.filter(line=>{
   const [,ratio,status]=line.trim().split(/\s+/)
   const [a,b]=(ratio||'').split('/')
   return status==='Running'&&Number(a)>0&&a===b
  }).length
  return [ready===lines.length?'PASS':'PARTIAL','Running и готовы — '+ready+'/'+lines.length]
 }
 if(i===3&&lines.every(l=>/^service\/[\w.-]+$/.test(l)))return ['PASS','Сервисов — '+lines.length]
 return ['PARTIAL','Формат требует проверки']
}
export function report(project:string,rows:Row[],previous:Row[]){
 return ['# '+project+' · DCH 3.3.0','Проверка среды и доступности каталога. Функции MCP не вызывались.','','Этап | UTC | Статус | Данные | мс | Ранее','---|---|---|---|---|---',...steps.map((s,i)=>[s,rows[i]?.at,rows[i]?.status||'NOT TESTED',rows[i]?.detail,rows[i]?.ms,previous[i]?.status].join(' | '))].join('\n')
}
export function route(ids:string[],task:string){
 const chat=ids.filter(id=>!/(embed|rerank)/i.test(id))
 const rule=/код|typescript|python|\bgit\b/i.test(task)?/coder|codex/i:/изображ|скан|чертеж/i.test(task)?/vision|\bvl\b/i:null
 return rule?chat.find(id=>rule.test(id)):undefined
}

export function parsePlan(raw:string):string[]{
 const data=JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\x60{3}$/,''))
 if(!Array.isArray(data)||!data.length||data.length>8||data.some(v=>typeof v!=='string'||!v.trim()||v.length>320))throw Error('Нужен массив из 1–8 коротких этапов')
 return data.map(v=>v.trim())
}
