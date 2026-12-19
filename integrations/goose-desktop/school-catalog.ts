import {applyEdits,modify,parseTree,getNodeValue,findNodeAtLocation,type ParseError} from 'jsonc-parser/lib/esm/main.js'
import {newLessonInput,renderReviewTemplate} from './lesson-template'
import {catalogPath} from './lesson-pr'

export function stageNewLesson(template:string,catalog:string,input:unknown,exists:(path:string)=>boolean){
 const parsed=newLessonInput.parse(input),errors:ParseError[]=[]
 const root=parseTree(catalog,errors,{disallowComments:true,allowTrailingComma:false})
 if(!root||errors.length||getNodeValue(findNodeAtLocation(root,['schema_version'])!)!==3||
    getNodeValue(findNodeAtLocation(root,['status'])!)!=='migration_staging')throw Error('Каталог школы не подтверждён как staging v3.')
 const pages=renderReviewTemplate(template,parsed)
 if(pages.some(f=>exists(f.path)))throw Error('Урок с таким путём существует; для него используйте точечную правку.')
 const lessons=findNodeAtLocation(root,['lessons'])
 if(!lessons||lessons.type!=='array')throw Error('Не найден раздел уроков каталога.')
 const candidates=(lessons.children??[]).flatMap((node,index)=>{
  const row=getNodeValue(node)
  return row.code===parsed.code&&row.track_uid==='trk-'+parsed.track.toLowerCase()?[{row,index}]:[]
 })
 if(candidates.length>1||candidates.length===1&&(candidates[0].row.uid!==parsed.id||
    !['planned','draft'].includes(candidates[0].row.status)||candidates[0].row.content_state!=='outline_only'||
    Object.keys(candidates[0].row.url_i18n??{}).length))throw Error('Код уже используется в каталоге.')
 const trackUid='trk-'+parsed.track.toLowerCase(),moduleCode=parsed.code.split('.').slice(0,2).join('.')
 const rows=(key:string)=>findNodeAtLocation(root,[key])?.children?.map(x=>getNodeValue(x))??[]
 const [themeNum,modNum]=moduleCode.split('.')
 const themes=rows('themes').filter(x=>x.track_uid===trackUid&&x.code===themeNum)
 const modules=rows('modules').filter(x=>themes.length===1&&x.theme_uid===themes[0].uid&&x.number===Number(modNum))
 if(modules.length!==1||!rows('themes').some(x=>x.uid===modules[0].theme_uid&&x.track_uid===trackUid)||
    candidates.length===0&&rows('lessons').some(x=>x.uid===parsed.id))throw Error('Ветка каталога или новый UID не подтверждены.')
 const {row,index}=candidates[0]??{row:{uid:parsed.id,track_uid:trackUid,theme_uid:modules[0].theme_uid,module_uid:modules[0].uid,
   code:parsed.code,access:'registered',level:'beginner',prerequisite_uids:[]},index:-1}
 const formattingOptions={insertSpaces:true,tabSize:2,eol:catalog.includes('\r\n')?'\r\n':'\n'}
 const replacement={...row,status:'draft',content_state:'localized',title:parsed.locales.ru.title,
  title_i18n:{ru:parsed.locales.ru.title,en:parsed.locales.en.title,zh:parsed.locales.zh.title},
  learning_outcomes:parsed.locales.ru.outcomes,url_i18n:Object.fromEntries(pages.map(f=>[f.locale,f.path]))}
 const modified=applyEdits(catalog,modify(catalog,['lessons',index],replacement,{formattingOptions,isArrayInsertion:index<0}))
 return {files:[...pages.map(f=>({path:f.path,body:f.html})),{path:catalogPath,body:modified}],modified,
  summaries:pages.map(f=>({locale:f.locale,path:f.path}))}
}
