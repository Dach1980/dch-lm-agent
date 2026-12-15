import {marked} from 'marked'
type Link={claimId:string,claim:string,sourceId:string,quote:string}

// Keep archived identifiers stable. Separate structural links without mutating the snapshot.
export function classifyLinks(draft:string, links:Link[]){
 const headers=new Set<string>()
 const rows=new Set<string>()
 marked.walkTokens(marked.lexer(draft),token=>{
   if(token.type!=='table')return
   const [header,,...body]=token.raw.split(/\r?\n/)
   headers.add(header.trim())
   for(const line of body)rows.add(line.trim())
 })
 const structural:Record<string,number>={}
 const facts=links.filter(link=>{
   const line=link.claim.trim()
   if(!headers.has(line)||rows.has(line))return true
   structural[link.claimId]=(structural[link.claimId]||0)+1
   return false
 })
 return {facts,structural}
}

// Cursor is an offset in this immutable view. Never truncate a quote silently.
export function evidencePage(links:Link[],offset:number){
 const groups=new Map<string,{claimId:string,claim:string,refs:[string,string][]}>()
 let cursor=offset
 if(offset>links.length)throw Error('Смещение вне выборки')
 for(const item of links.slice(offset,offset+24)){
   const key=JSON.stringify([item.claimId,item.claim])
   const group=groups.get(key)??{claimId:item.claimId,claim:item.claim,refs:[]}
   groups.set(key,group)
   group.refs.push([item.sourceId,item.quote])
   if(JSON.stringify([...groups.values()]).length>3200){
     if(cursor===offset)throw Error('Связь слишком велика для пакета. Запросите '+item.claimId+' отдельно.')
     group.refs.pop()
     if(!group.refs.length)groups.delete(key)
     break
   }
   cursor++
 }
 return {groups:[...groups.values()],offset,total:links.length,next:cursor<links.length?cursor:null}
}
