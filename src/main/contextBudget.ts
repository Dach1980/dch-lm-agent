// Estimate for Russian and Latin prose. Server-side context limits still apply.
export function budget(text:string,windowSize:number,requested:number){
 const input=Math.ceil(Array.from(text).length/2.5)+192
 const remaining=Math.floor(windowSize-input)
 if(!Number.isInteger(windowSize)||windowSize<1024||windowSize>262144||remaining<Math.min(requested,512))
   throw Error('Недостаточно контекста (оценка входа '+input+'). Увеличьте окно в LM Studio и Центре или разделите задание.')
 return Math.min(requested,remaining)
}
