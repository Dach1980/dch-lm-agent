export type Approve=(name:string)=>Promise<boolean>

function nameOf(title:unknown){
  if(typeof title!=='string')return
  const match=/^(?:dch: dch |dch__dch_|dch_)(status|draft|evidence)$/.exec(title)
  return match && 'dch_'+match[1]
}

export function reviewPermissions(active:()=>string,approve:Approve|undefined,log:(s:string)=>void){
  const calls=new Map<string,string>()
  const used=new Set<string>()
  let queue=Promise.resolve()
  return {
    remember(id:string,title:string){
      if(id)calls.set(id,calls.has(id)?'':nameOf(title)||'')
    },
    request(p:any,respond:(outcome:object)=>void){
      const cancel=()=>respond({outcome:'cancelled'})
      const call=p?.toolCall,id=call?.toolCallId
      const known=calls.get(id)
      const name=call?.title===undefined?known:nameOf(call.title)
      const opts=Array.isArray(p?.options)?p.options:[]
      const once=opts.find((o:any)=>o?.kind==='allow_once')?.optionId
      const valid=()=>!!p?.sessionId && active()===p.sessionId
      if(!approve||!valid()||typeof id!=='string'||!id||used.has(id)||!name||
         (known!==undefined&&known!==name)||typeof once!=='string'||!once||
         opts.filter((o:any)=>o?.optionId===once).length!==1){
        log('Запрос заблокирован адаптером DCH')
        return cancel()
      }
      used.add(id)
      queue=queue.then(async()=>{
        if(!valid())return cancel()
        log('Запрос разрешения · '+name)
        let yes=false
        try{yes=await approve(name)}catch{log('Ошибка окна подтверждения');return cancel()}
        if(!valid())return cancel()
        log((yes?'Разрешено один раз · ':'Отклонено в диалоге · ')+name)
        if(yes)respond({outcome:'selected',optionId:once})
        else cancel()
      }).catch(()=>{log('Ошибка обработки разрешения')})
    }
  }
}
