export const managerTopics = {
 early: {title:'Раннее заселение', checks:['местное время прибытия и стандартного заселения','подтверждение раннего доступа на эту дату','стоимость и условия']},
 late: {title:'Поздний выезд', checks:['стандартное время освобождения номера','возможность продления и стоимость','хранение багажа: спросить, не обещать']},
 transfer: {title:'Трансфер', checks:['действующее местное расписание и место встречи','требуется ли подтверждённая заявка','условия и цена альтернативы']},
 children: {title:'Условия для детей', checks:['точный возраст и действующие правила','нужно ли присутствие взрослого','присмотр и безопасность не обещать']},
} as const
export type ManagerTopic=keyof typeof managerTopics
type Source={text:string,date:string,confirmed:boolean}
type Intake={topic:ManagerTopic,question:string,sources:Source[],conflict:boolean}
export function managerDraft(input:Intake){
 const topic=managerTopics[input.topic]
 if(!topic||!input.question.trim())throw Error('Введите обезличенный вопрос семьи')
 const sources=input.sources.map((row,i)=>({...row,text:row.text.trim(),id:String.fromCharCode(65+i)})).filter(s=>s.text)
 const evidence=sources.map(s=>`${s.id} · ${s.date||'нет даты'} · ${s.confirmed&&s.date&&!input.conflict?'отмечено подтверждённым':'нужна проверка'}: ${s.text}`)
 const confirmed=sources.filter(s=>s.confirmed&&s.date&&!input.conflict)
 const label=input.conflict?'Источники расходятся. Обе версии сохранены в карточке.':confirmed.length===sources.length&&sources.length?'Сведения отмечены менеджером как подтверждённые.':'Есть неподтверждённые сведения.'
 const supplier=`Здравствуйте! Уточните, пожалуйста, условия по вопросу «${topic.title}»: ${topic.checks.join('; ')}. Просьба подтвердить письменно и указать, на какие даты действуют условия.`
 const family=confirmed.length
   ? 'Здравствуйте! По вашему вопросу поставщик подтвердил: '+confirmed.map(s=>s.text).join('; ')+(confirmed.length<sources.length?' Остальные условия уточняем.':'')
   : 'Здравствуйте! Уточняем условия у поставщика. Пока подтверждения нет; сообщим, когда получим ответ.'
 return {internal:[label,...(evidence.length?evidence:['Источники не внесены.']),'Проверьте даты, условия и формулировки перед отправкой.'].join('\n'),supplier,family}
}
