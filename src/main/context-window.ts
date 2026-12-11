import type {Message} from '../shared/types'
/** Keep whole user turns; never orphan tool messages. Stored history is unchanged. */
export function boundedHistory(messages:Message[],maxChars=100000){
 const size=(m:Message)=>JSON.stringify(m).length
 let start=0,total=messages.reduce((n,m)=>n+size(m),0)
 while(total>maxChars){
  const next=messages.findIndex((m,i)=>i>start&&m.role==='user')
  if(next<0)throw Error('Текущий этап превышает лимит контекста; сохраните checkpoint и начните новый чат')
  for(let i=start;i<next;i++)total-=size(messages[i])
  start=next
 }
 return {messages:messages.slice(start),omitted:start}
}
