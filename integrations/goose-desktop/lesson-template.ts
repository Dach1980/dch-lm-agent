import {z} from 'zod'
import {parse,type DefaultTreeAdapterTypes as T} from 'parse5'

const sentence=z.string().trim().min(2).max(900)
const list=(min:number,max:number)=>z.array(sentence).min(min).max(max)
const data=z.object({
 description:sentence,title:sentence,lead:sentence,metadata:z.tuple([sentence,sentence,sentence]),
 outcomes:list(3,5),sections:z.array(z.object({title:sentence,paragraphs:list(1,5)}).strict()).min(3).max(12),
 glossary:z.array(z.object({term:sentence,definition:sentence}).strict()).min(2).max(12),
 questions:z.array(z.object({question:sentence,answer:sentence}).strict()).min(2).max(12),
 sources:z.array(z.object({label:sentence,url:z.string().url().max(800)}).strict()).min(1).max(8)
}).strict()
const def=z.object({
 code:z.string().regex(/^[1-9]\d?\.[1-9]\d?\.[1-9]\d?$/),
 track:z.enum(['A','B','C']),id:z.string().regex(/^les-[abc]-[0-9]{4}$/),
 locales:z.object({ru:data,en:data,zh:data}).strict()
}).strict()
type Locale='ru'|'en'|'zh'
const ui={
 ru:['Меню','К программе','Планета урока','Карта обучения','Результаты обучения','После урока вы сможете:','Источники','Навигация урока','Самопроверка','Объяснимый ИИ: теория и практика','Куда дальше','Практика','Предложение для редакции'],
 en:['Menu','Back to program','Lesson planet','Learning map','Learning outcomes','After this lesson you can:','Sources','Lesson navigation','Self-check','Explainable AI: theory and practice','Next steps','Practice','Editorial draft'],
 zh:['菜单','返回课程','课程星球','学习地图','学习成果','学完后你将能够：','参考资料','课程导航','自我检查','可解释 AI：理论与实践','下一步','练习','编辑草稿']
}
const esc=(x:string)=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const wrap=(tag:string,s:string)=>'<'+tag+'>'+esc(s)+'</'+tag+'>'
const link=(href:string,label:string)=>'<a href="'+esc(href)+'">'+esc(label)+'</a>'
const paths=['ru','en','zh'] as const
const descendants=(n:T.Node):T.Element[]=>'childNodes' in n?n.childNodes.flatMap(e=>('tagName' in e?[e]:[]).concat(descendants(e))):[]
const isSafeSource=(s:string)=>{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password}
export function renderReviewTemplate(template:string,input:unknown){
 const d=def.parse(input)
 if(Buffer.byteLength(template)>40_000||d.id[4]!==d.track.toLowerCase())throw Error('LESSON_TEMPLATE_INVALID')
 const stem=d.track.toLowerCase()+'-'+d.code.replaceAll('.','-')+'-'+d.id
 const url=(l:Locale)=>'https://dchai.ru/lessons/'+stem+(l==='ru'?'':'-'+l)+'.html'
 const [theme,module]=d.code.split('.')
 return paths.map(l=>{
  const x=d.locales[l],t=ui[l],self=url(l),root=l==='ru'?'https://dchai.ru/':'https://dchai.ru/'+l+'/'
  const pages=paths.map(z=>'<link rel="alternate" hreflang="'+(z==='zh'?'zh-Hans':z)+'" href="'+url(z)+'">').join('\n')
  if(x.sources.some(s=>!isSafeSource(s.url)))throw Error('LESSON_TEMPLATE_SOURCE_INVALID')
  const labels={LOCALE:l,PAGE_DESCRIPTION:esc(x.description),CANONICAL_URL:self,LESSON_CODE:d.code,TRACK_CODE:d.track,
   THEME_CODE:theme,MODULE_CODE:theme+'.'+module,LESSON_TITLE:esc(x.title),LESSON_LEAD:esc(x.lead),
   HOME_URL:root,TRACK_URL:root,MENU_LABEL:t[0],BACK_TO_TRACK_LABEL:t[1],PLANET_LABEL:t[2],PLANET_DESCRIPTION:t[12],
   LEARNING_MAP_URL:root,LEARNING_MAP_LABEL:t[3],LEARNING_OUTCOMES_HEADING:t[4],LEARNING_OUTCOMES_INTRO:t[5],
   SOURCES_HEADING:t[6],LESSON_NAV_LABEL:t[7],SELF_CHECK_HEADING:t[8],FOOTER_TAGLINE:t[9],
   LESSON_METADATA:x.metadata.map(v=>wrap('span',v)).join(''),
   LEARNING_OUTCOMES:x.outcomes.map(v=>wrap('li',v)).join(''),
   LECTURE_CONTENT:x.sections.map((s,i)=>'<section>'+wrap('h2',(i+1)+'. '+s.title)+s.paragraphs.map(p=>wrap('p',p)).join('')+'</section>').join(''),
   SOURCES:x.sources.map(s=>'<li>'+link(s.url,s.label)+'</li>').join(''),
   LESSON_NAVIGATION:link(root,t[10])+paths.map(z=>link(url(z),z)).join(' '),
   SITE_NAVIGATION:paths.map(z=>link(url(z),z)).join(' '),
   GLOSSARY_CARDS:x.glossary.map(g=>'<p><strong>'+esc(g.term)+'</strong>: '+esc(g.definition)+'</p>').join(''),
   SELF_CHECK_QUESTIONS:x.questions.map(q=>'<details>'+wrap('summary',q.question)+wrap('p',q.answer)+'</details>').join('')
  }
  const expanded=template.replace(/\{\{([A-Z_]+)\}\}/g,(_raw:string,k:keyof typeof labels)=>{
   if(!Object.hasOwn(labels,k))throw Error('LESSON_TEMPLATE_TOKEN_MISSING:'+k)
   return labels[k]
  })
  if(expanded.includes('{{')||expanded.split('</head>').length!==2)throw Error('LESSON_TEMPLATE_UNRESOLVED')
  const html=expanded.replace('</head>',pages+'\n</head>')
  const doc=descendants(parse(html))
  const get=(e:T.Element,k:string)=>e.attrs.find(a=>a.name===k)?.value
  if(doc.filter(e=>e.tagName==='main').length!==1||doc.filter(e=>e.tagName==='h1').length!==1||
    doc.filter(e=>e.tagName==='link'&&get(e,'rel')==='canonical'&&get(e,'href')===self).length!==1||
    doc.filter(e=>e.tagName==='link'&&get(e,'rel')==='alternate').length!==3||
    doc.some(e=>e.tagName==='script'&&(!get(e,'src')?.startsWith('../scripts/')||e.childNodes.length)))throw Error('LESSON_TEMPLATE_SHAPE_INVALID')
  return {locale:l,html,path:new URL(self).pathname.slice(1),status:'review' as const}
 })
}

export const newLessonInput=def
