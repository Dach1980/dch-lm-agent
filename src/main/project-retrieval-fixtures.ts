// Synthetic acceptance data only. Project-A/B reproduce the byte content of the 640c7f3 ZIP.
export const naturalQuestion='Изучи документы по выставке. Когда она открывается для посетителей и когда допускается персонал? Если есть противоречия, подготовь письмо организатору для уточнения.'
export const followupQuestion='А какое время мне указать в объявлении для посетителей?'
export const unrelatedQuestion='Где находится ближайший круглосуточный роддом?'
export const largeQuestion='Как часто калибруют манометры?'
export const exhibitA={
 'notice.md':'# Exhibit M-18\nExhibit M-18 · public opening 15:00.\nExhibit M-18 · staff access 13:30.\n',
 'schedule.md':'# Exhibit M-18\nExhibit M-18 · public opening 14:00.\n'
}
export const exhibitB={
 'notice.md':'# Exhibit M-18\nExhibit M-18 · public opening 17:00.\n',
 'schedule.md':'# Exhibit M-18\nExhibit M-18 · public opening 17:00.\n'
}
export const retrievalBridge='Манометр. Калибровка манометра. Поверка приборов, контроль давления и периодичность поверки оформляются отдельно.'
export const retrievalAnswer='Поверка приборов. Контроль давления. Интервал поверки средств измерений: 18 месяцев.'
export const largeCorpus={
 ...Object.fromEntries(Array.from({length:28},(_,i)=>['appendix-'+String(i+1).padStart(2,'0')+'.txt',
  ('Техническая эксплуатация цифровых систем. Резервное копирование, схема архивирования, отчётность и журнал обновлений. ').repeat(4)+' № '+(i+1)])),
 'procedure.txt':retrievalBridge,
 'registry.txt':retrievalAnswer
}
