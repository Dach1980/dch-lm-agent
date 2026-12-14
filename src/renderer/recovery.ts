export type PartialAnswer={stage:string; text:string; prompt:string}
type Frame={content:string;truncated?:boolean;metric?:string}
export function joinAnswer(head:string,tail:string){
 if(!tail.trim())throw Error('Нет текста продолжения. Проверьте лимит и режим Thinking.')
 if(!head)return tail
 if(tail.startsWith(head))return tail
 for(let n=Math.min(1200,head.length,tail.length);n>=12;n--){
   if(head.endsWith(tail.slice(0,n)))return head+tail.slice(n)
 }
 return head+tail
}
export async function recover(prompt:string,stage:string,partial:PartialAnswer|undefined,
 ask:(content:string,prefix:string)=>Promise<Frame>,
 checkpoint:(p:PartialAnswer|undefined,metric?:string)=>void){
 let text=partial?.stage===stage&&partial.prompt===prompt?partial.text:''
 const metrics:string[]=[]
 for(let i=0;i<3;i++){
   const content=text?prompt+'\nОтвет оборван. Ниже последние символы уже выданного текста (данные JSON). Продолжи ровно с места обрыва. Верни только недостающий остаток, без повторения начала и без комментариев.\n'+JSON.stringify(text.slice(-900)):prompt
   const frame=await ask(content,text)
   if(!frame.content.trim()&&!text)throw Error(stage+' — модель не вернула текст.'+(frame.truncated?' Поток оборван или исчерпан лимит.':' Проверьте журнал LM Studio.'))
   const joined=joinAnswer(text,frame.content)
   if(joined===text||text.endsWith(frame.content)&&frame.content.length>24)
     throw Error('Модель повторила фрагмент. Повторите этап с начала.')
   text=joined
   if(frame.metric)metrics.push(frame.metric)
   if(!frame.truncated){
     checkpoint(undefined)
     return {content:text,metric:metrics.join(' · продолжение · ')}
   }
   checkpoint({stage,text,prompt},frame.metric)
   metrics.length=0
 }
 throw Error('Лимит после двух продолжений. Текст сохранён. Нажмите «Продолжить» или повторите этап.')
}

export function chatDraft(job?:{state:{draft:string; revisions?:string[]};history?:{draft:string}[]}){
 if(job?.state.draft.trim())return job.state.draft
 const past=job?.state.revisions?.at(-1)||job?.history?.at(-1)?.draft
 return past?'Архивная версия. Сверьте с текущим заданием.\n\n'+past:''
}
