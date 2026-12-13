// Estimate for Russian and Latin prose. Server-side context limits still apply.
export function budget(text:string,windowSize:number,requested:number){
 const input=Math.ceil(Array.from(text).length/2.5)+192
 const remaining=Math.floor(windowSize-input)
 if(!Number.isInteger(windowSize)||windowSize<1024||windowSize>1048576||remaining<Math.min(requested,512))
   throw Error('Недостаточно контекста (оценка входа '+input+'). Увеличьте окно в LM Studio и Центре или разделите задание.')
 return Math.min(requested,remaining)
}

export function loadedWindow(raw:unknown,model:string):number|undefined{
 const models=(raw as {models?:unknown})?.models
 if(!model||!Array.isArray(models))return
 const hits=models.flatMap(m=>Array.isArray(m?.loaded_instances)
   ?m.loaded_instances.filter((v:any)=>v&&(v.id===model||m.key===model)) : [])
 const value=hits[0]?.config?.context_length
 if(hits.length===1&&Number.isSafeInteger(value)&&value>=1024&&value<=1048576)return value
}
