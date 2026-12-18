export const DCH_REPORT_MARKER='<!-- DCH_PROJECT_REPORT_V1 -->'
export const DCH_REPORT_CREATOR='DCH Project Report v1'
export const reportIsLong=(markdown:string)=>markdown.length>1150||markdown.split(/\r?\n/).length>27
export type DeliveryKind='report'|'blind'
export type DeliveryPreview={canPublish:boolean;token:string;repo:string;branch:string;path:string;body:string;digest:string;kind:DeliveryKind}

const compact=(s:string,n:number)=>s.length>n?s.slice(0,n).trimEnd()+'…':s
export function compactResult(answer:string,claims:{kind:string;statement:string}[]){
 const apart=claims.filter(c=>c.kind==='UNKNOWN'||c.kind==='CONDITIONAL').map(c=>compact(c.statement,210)).slice(0,2)
 const sentences=claims.filter(c=>c.kind==='DIRECT'||c.kind==='RECOMMENDATION').map(c=>c.statement.trim())
 const heading=answer.split(/\r?\n/).map(x=>x.trim()).find(x=>x&&!/^(#|\||[-*_]{3}|!\[)/.test(x))
 return {summary:compact(sentences.slice(0,2).join(' ')||(!apart.length?heading:undefined)||'Полный результат в отчёте.',380),
  caveats:[...new Set(apart)]}
}
