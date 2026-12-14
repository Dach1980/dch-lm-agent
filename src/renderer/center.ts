import {changes,edited} from './editor'
import {chatDraft,recover,type PartialAnswer} from './recovery'
import {budget} from '../main/contextBudget'
import {taskSpec} from '../shared/taskSpec'
import {eligible,revision} from '../shared/jobQueue'
import { execute, initial, type State } from './quality'
import type { Settings } from '../shared/types'
type Row = { path: string; sha: string }
type Job = Row & {
  archived?:boolean
  failure?:string
  partial?:PartialAnswer
  attempted?: boolean
  history?: {draft:string;receipt?:string;sha:string}[]
  review?: Row
  priority: number
  depends: string
  selected: boolean
  state: State
  receipt?: string
  timingOnly?: boolean
  uncertain?: boolean
  privateOnly?: boolean
}
const el = (id: string) => document.getElementById(id)!
const btn = (id: string) => el(id) as HTMLButtonElement
const field = (id: string) => el(id) as HTMLSelectElement
const label = (v: string) => v.split('/').pop()!
const done = (j: Job) => j.state.stage === 'На приёмку'
export function timingReport(state: State) {
  const times = state.metrics
    .map((line) => line.match(/ · (\d+(?:\.\d+)?) с(?: ·|$)/)?.[1])
    .filter(Boolean)
  return [
    '# DCH LM Agent · статистика выполнения',
    '',
    'Правок — ' + Number(state.round),
    'Замеров — ' + times.length,
    'Ошибок — '+state.issues.length+' · рекомендаций — '+(state.review?.warnings.length??0),
    'Цитат — '+(state.review?.evidence.length??0),
    ...times.map((seconds, i) => 'Этап ' + (i + 1) + ' — ' + seconds + ' с'),
  ].join('\n')
}
export function reportURL(receipt = '') {
  return receipt.match(
    /^Отчёт опубликован: (https:\/\/github\.com\/[\w-]+\/[\w.-]+\/blob\/[a-f0-9]{40}\/docs\/audit\/reports\/[\w-]+\.md)(?:\n|$)/,
  )?.[1]
}
export function deliveryBlock(job: Job | undefined, s: Settings) {
  if (!job) return 'Выберите задание'
  if(job.archived)return 'Задание отсутствует в каталоге'
  if (reportURL(job.receipt))
    return job.timingOnly
      ? 'Опубликована только статистика выполнения.'
      : 'Отчёт опубликован. Ссылка закреплена за коммитом.'
  if (!s.toolsEnabled || !s.githubEnabled || !s.githubPublish)
    return 'В настройках включите инструменты, чтение GitHub и публикацию с подтверждением.'
  if (
    job.uncertain ||
    /не подтверждена|проверьте GitHub перед повтором/i.test(job.receipt || '')
  )
    return 'Сначала проверьте docs/audit/reports в выбранной ветке.'
  if (!job.state.draft || (!done(job) && job.state.stage !== 'Нужна правка'))
    return 'Завершите подготовку и проверку отчёта.'
  if (job.privateOnly || /\/FTP-001\.md$/i.test(job.path))
    return 'Задание запрещает публикацию. Результат доступен через «В чат».'
  if(job.state.stage==='Нужна правка'&&job.state.issues.length)return 'Исправьте замечания перед публикацией полного отчёта.'
  return ''
}
function canSendStats(j:Job|undefined,s:Settings){
  return !!j&&!j.uncertain&&!j.receipt&&!j.archived&&!!s.toolsEnabled&&!!s.githubEnabled&&!!s.githubPublish&&
    (deliveryBlock(j,s).startsWith('Задание запрещает')||['BLOCKED','Нужна правка'].includes(j.state.stage))
}
let receive: ((delta: import('../shared/types').Delta) => void) | undefined
let subscribed = false
export function order(jobs: Job[]) {
  const selected = jobs
    .filter((j) => !j.archived && j.selected && !done(j) && j.state.stage !== 'BLOCKED' && j.state.stage !== 'Нужна правка')
    .sort((a, b) => a.priority - b.priority)
  const list: Job[] = []
  while (selected.length) {
    const i = selected.findIndex(
      (j) =>
        !j.depends ||
        list.some((p) => p.path === j.depends) ||
        jobs.some((p) => p.path === j.depends && done(p)),
    )
    if (i < 0) throw Error('Цикл зависимостей или не выбран предыдущий этап')
    list.push(...selected.splice(i, 1))
  }
  if (!list.length) throw Error('Выберите незавершённое задание')
  return list
}
export function summary(s: State) {
  return [
    s.stage + ' · исправлений ' + s.round,
    s.stats.join(' · '),
    ...(s.review?['Рецензент · '+s.review.verdict+' · цитат '+s.review.evidence.length,...s.review.warnings.map(x=>'Рекомендация · '+x),...s.review.evidence.map(e=>e.section+' · '+(e.claimId||'')+' «'+e.claim+'» ← '+(e.sourceId||e.source)+' «'+e.quote+'» '+(e.support||''))]:[]),
    ...s.issues,
    ...s.metrics,
  ].join('\n')
}
export function openCenter(
  s: Settings,
  profile: string,
  insert: (v: string) => void,
) {
  const editor=el('draftEditor') as HTMLDialogElement
  const dlg = el('center') as HTMLDialogElement
  const api = window.api
  const key = JSON.stringify([
    'queue36',
    profile,
    s.githubRepo,
    s.githubBranch,
    s.workDir,
  ])
  let stored:string|null|undefined
  try{stored=api.queueSnapshot?.(key)}catch(e){alert(String(e));return}
  let jobs: Job[] = JSON.parse(stored??localStorage.getItem(key)??'[]'),
    index = 0,
    running = false,
    stop = false,
    id = ''
  const message = (v: string) => (el('notice').textContent = v)
  el('target').textContent =
    s.githubRepo + ' / ' + s.githubBranch + ' · ' + s.model + ' · ' + s.role
  const save = () => {
    const data=JSON.stringify(jobs)
    if(api.queueSnapshot){
      if(api.queueSnapshot(key,data)!==data)throw Error('Ошибка сохранения очереди')
    }else localStorage.setItem(key,data)
  }
  if(stored===null){try{save()}catch(e){alert(String(e));return}}
  const input=(id:string)=>el(id) as HTMLInputElement
  const watch=input('watchQueue'), auto=input('autoQueue'), folder=input('autoFolder'), size=input('windowSize')
  let automatic='', failures=0, nextPoll=0
  function archive(job:Job){
    if(job.state.draft)job.history=[...(job.history||[]),{draft:job.state.draft,receipt:job.receipt,sha:job.sha}].slice(-8)
  }
  const pace = field('pace'),
    helper = field('helper'),
    deadline = el('deadline') as HTMLInputElement
  const prefs = JSON.parse(localStorage.getItem(key + '-options') || '{}')
  watch.checked=!!prefs.watch
  auto.checked=false
  folder.value=prefs.folder||'docs/tasks/family-tour-pro/'
  folder.disabled=false
  size.value=prefs.size||'8192'
  helper.replaceChildren(new Option('Основная', ''))
  for (const item of Array.from(field('model').options))
    if (item.value && item.value !== s.model)
      helper.add(new Option(item.text, item.value))
  helper.value = prefs.helper || ''
  pace.value = prefs.pace || 'fast'
  deadline.value = prefs.minutes || '8'
  function preferences() {
    el('paceHint').textContent =
      pace.value === 'fast'
        ? 'Быстро — сразу черновик, затем проверка.'
        : 'Качество — сначала отдельное извлечение требований.'
    localStorage.setItem(
      key + '-options',
      JSON.stringify({
        pace: pace.value,
        helper: helper.value,
        minutes: deadline.value,watch:watch.checked,folder:folder.value,size:size.value,
      }),
    )
  }
  pace.onchange = helper.onchange = deadline.onchange = preferences
  preferences()
  watch.onchange=folder.onchange=size.onchange=preferences
  auto.onchange=()=>action(async()=>{
    const requested=auto.checked
    auto.checked=false
    folder.disabled=false
    watch.disabled=false
    if(await api.grant(requested?folder.value:'')){
      auto.checked=watch.checked=true
      watch.disabled=folder.disabled=true
      preferences()
      message('Автозапуск разрешён. Первый опрос через минуту.')
    }
  })
  if (!subscribed) {
    api.onDelta((d) => receive?.(d))
    subscribed = true
  }
  const monitor = el('monitor') as HTMLDetailsElement
  let polling = false
  async function measure() {
    if (!monitor.open || !dlg.open || polling) return
    polling = true
    try {
      el('resources').textContent = await api.resources()
    } catch {
      el('resources').textContent = 'Метрики недоступны'
    } finally {
      polling = false
    }
  }
  monitor.ontoggle = () => void measure()
  const poll = window.setInterval(measure, 4000)
  dlg.onclose = () => {
    clearInterval(poll)
    clearInterval(timer)
    void api.grant?.('')
    receive = undefined
    el('gpuList').textContent = ''
  }
  btn('processes').onclick = async () => {
    btn('processes').disabled = true
    try {
      el('gpuList').textContent = await api.resources(true)
    } catch {
      el('gpuList').textContent = 'Диагностика недоступна'
    } finally {
      btn('processes').disabled = false
    }
  }
  async function probe(model:string){
    const value=await api.modelWindow?.(model).catch(()=>undefined)
    const actual=value??Number(size.value)
    el('contextInfo').textContent=model+' · '+actual+' токенов · '+(value?'загруженное окно LM Studio':'ручная настройка')
    return actual
  }
  void probe(s.model).catch(()=>{el('contextInfo').textContent='Используется ручное окно'})
  async function generate(prompt:string,job:Job,fields?:string[]|'review'){
    const stage=job.state.stage
    const model=automatic||stage==='Подготовка'?s.model:helper.value||s.model
    const windowSize=await probe(model)
    const checkpoint=(part?:PartialAnswer,metric?:string)=>{
      job.partial=part
      if(metric)job.state.metrics.push(stage+' · '+metric)
      save()
    }
    if(fields){
      job.partial=undefined
      return fragment(prompt,job,model,windowSize,()=>{},fields)
    }
    return recover(prompt,stage,job.partial,async(content,prefix)=>{
      let streamed='',lastSave=Date.now()
      try{
        return await fragment(content,job,model,windowSize,(delta)=>{
          streamed+=delta
          if(Date.now()-lastSave>=5000){
            checkpoint({stage,prompt,text:prefix+streamed})
            lastSave=Date.now()
          }
        })
      }catch(e){
        if(streamed.trim())checkpoint({stage,prompt,text:prefix+streamed})
        throw e
      }
    },checkpoint)
  }
  async function fragment(content:string,job:Job,model:string,windowSize:number,record:(delta:string)=>void,fields?:string[]|'review') {
    guard()
    const stage = job.state.stage
    const limit =
      stage === 'Требования' ? 1536 : stage === 'Проверка' ? 4096 : 8192
    const approx=JSON.stringify([{role:'system',content:s.systemPrompt},{role:'user',content}])
    const used=Math.ceil(Array.from(approx).length/2.5)+192
    el('tokenMeter').textContent='Окно '+windowSize+' · вход ≈ '+used+' · свободно ≈ '+Math.max(0,windowSize-used)+' · ответ до '+Math.min(limit,Math.max(0,windowSize-used))+' токенов'
    budget(approx,windowSize,limit)
    const requestId = (id = crypto.randomUUID())
    const started = Date.now(),
      preview = el('live')
    let last = started,
      first = 0,
      expired = false
    preview.textContent = ''
    preview.hidden = true
    receive = (d) => {
      if (d.id !== requestId || stop || expired) return
      last = Date.now()
      first ||= last
      if (d.type === 'content') {
        record(d.text)
        preview.hidden = false
        preview.textContent = (preview.textContent + d.text).slice(-4000)
        preview.scrollTop = preview.scrollHeight
      }
    }
    function tick() {
      const now = Date.now(),
        idle = Math.floor((now - last) / 1000)
      el('progress').textContent = [
        stage,
        model,
        Math.floor((now - started) / 1000) + ' с',
        first
          ? 'Первый токен ' + ((first - started) / 1000).toFixed(2) + ' с'
          : 'Ожидание ответа',
        idle >= 45 ? 'Нет новых данных ' + idle + ' с' : '',
      ]
        .filter(Boolean)
        .join(' · ')
    }
    tick()
    const interval = window.setInterval(tick, 1000)
    const timeout = window.setTimeout(
      () => {
        expired = true
        api.abort(requestId)
      },
      Number(deadline.value) * 60000,
    )
    try {
      const result = await api.stream({
        id: requestId,
        withTools: false,
        stageModel: model,
        fields,stageLimit: limit,windowSize,autoFolder:automatic,
        messages: [{ role: 'user', content }],
      })
      guard()
      if (expired)
        throw Error('Истёк лимит этапа. Можно продолжить с сохранённой точки.')
      if (!result.ok) throw Error(result.error)
      return result
    } finally {
      clearTimeout(timeout)
      clearInterval(interval)
      receive = undefined
      preview.hidden = true
      el('progress').textContent = ''
      id = ''
    }
  }
  function details() {
    const job = jobs[index]
    el('focusJob').textContent = job?.path || 'Выберите задание'
    el('validation').textContent = job
      ? summary(job.state) + '\n' + (job.receipt || '')
      : ''
    el('partialBox').hidden=!job?.partial
    el('partialText').textContent=job?.partial?.text||''
    btn('reviewDraft').disabled=running||!job?.state.draft||!!job.archived||!!job.uncertain||!!job.receipt&&!job.timingOnly
    btn('editDraft').disabled=btn('reviewDraft').disabled
    btn('repairDraft').hidden=job?.state.stage!=='Нужна правка'||!job.state.review||!job.state.issues.length
    btn('repairDraft').disabled=btn('reviewDraft').disabled
    btn('retryStage').disabled=running||!job||!!job.archived||!(job.failure||job.partial||/^(Правка|Проверка|Подготовка|Требования)/.test(job.state.stage))
    if(job?.failure)el('validation').textContent+='\n'+job.failure
    el('output').textContent = job?.state.draft || ''
    const versions=[...(job?.history||[]),...(job?.state.revisions||[]).map(draft=>({draft,receipt:'',sha:job.sha}))]
    el('past').hidden=!versions.length
    const picker=field('revision')
    picker.replaceChildren(...versions.map((v,i)=>new Option('Версия '+(i+1)+' · '+v.sha.slice(0,8),String(i))))
    picker.onchange=()=>{const v=versions[Number(picker.value)];el('pastText').textContent=v? [v.receipt,v.draft].join('\n'):''}
    picker.dispatchEvent(new Event('change'))
    auto.disabled=size.disabled=running
    watch.disabled=folder.disabled=running||auto.checked
    el('criteria').textContent = job?.state.requirements || ''
    btn('toChat').disabled = running || !chatDraft(job)
    btn('toChat').textContent = !job?.state.draft && chatDraft(job)?'Архив в чат':'В чат'
    const reason = deliveryBlock(job, s)
    const timingOnly = canSendStats(job,s)
    btn('sendTiming').hidden = !timingOnly
    btn('sendTiming').disabled = running
    btn('deliver').disabled = running || !!reason
    el('deliveryHint').textContent =
      reason ||
      'После подтверждения · ' +
        s.githubRepo +
        ' / ' +
        s.githubBranch +
        ' · ' +
        job.state.stage
    btn('openReceipt').hidden = !reportURL(job?.receipt)
    btn('unlock').hidden = !reason.startsWith('Сначала проверьте')
    btn('unlock').disabled = running
    btn('resumeJob').disabled =
      running ||
      !job || job.archived ||
      done(job) ||
      job.state.stage === 'BLOCKED' || job.state.stage === 'Нужна правка' ||
      job.state.stage === 'Новое'
    pace.disabled = helper.disabled = deadline.disabled = running
    btn('redo').disabled = !!job?.archived || !!job?.uncertain || running || !job || !job.state.draft
    field('afterJob').replaceChildren(new Option('Без зависимости', ''))
    for (const p of jobs)
      if (p !== job) field('afterJob').add(new Option(label(p.path), p.path))
    field('afterJob').value = job?.depends || ''
    field('rank').value = String(job?.priority || 2)
    field('rank').disabled = field('afterJob').disabled = running || !job
  }
  function draw() {
    const box = el('queue')
    box.replaceChildren()
    jobs.forEach((j, i) => {
      const row = document.createElement('div'),
        c = document.createElement('input'),
        b = document.createElement('button')
      c.type = 'checkbox'
      c.checked = j.selected
      c.disabled = !!j.archived || running || done(j) || j.state.stage === 'BLOCKED' || j.state.stage === 'Нужна правка'
      c.setAttribute('aria-label', j.path)
      c.onchange = () => {
        j.selected = c.checked
        save()
      }
      b.textContent =
        label(j.path) + ' · ' + (j.archived?'В архиве':j.failure?'Ошибка · '+j.state.stage:j.state.stage) + (j.review ? ' • отзыв' : '')
      b.title = j.path
      b.classList.toggle('picked', i === index)
      b.onclick = () => {
        index = i
        draw()
      }
      row.append(c, b)
      box.append(row)
    })
    for (const name of ['scan', 'batch', 'leaveCenter'])
      btn(name).disabled = running
    btn('interrupt').disabled = !running
    details()
  }
  async function action(fn: () => Promise<void>) {
    if (running) return
    running = true
    stop = false
    draw()
    message('')
    try {
      await fn()
      failures=0
    } catch (e) {
      failures++
      message(String(e))
    } finally {
      running = false
      draw()
    }
  }
  function guard() {
    if (stop) throw Error('Остановлено. Прогресс сохранён.')
  }
  async function refresh() {
      message('Чтение каталога GitHub…')
      const rows = await api.catalog()
      guard()
      const next = rows
        .filter((r) => r.path.includes('/tasks/'))
        .map((row):Job => {
          const review = rows.find(
            (r) => r.path === row.path.replace('/tasks/', '/reviews/'),
          )
          const old = jobs.find((j) => j.path === row.path)
          if(old)old.archived=false
          if (old && revision(old)===revision({...row,review}))
            return old
          if(old?.uncertain)return old
          if(old)archive(old)
          const state = initial()
          if (review && old?.sha === row.sha && old.state.draft) {
            state.draft = old.state.draft
            state.issues = ['Учти новый отзыв в исходных данных']
          }
          return {
            ...row,
            review,
            history:old?.history,privateOnly:old?.privateOnly,
            priority: old?.priority || 2,
            depends: old?.depends || '',
            selected: false,
            state,
          }
        })
      const focus=jobs[index]?.path
      // Preserve deleted tasks for later inspection without making them runnable.
      for(const j of jobs)if(!next.some(n=>n.path===j.path)&&(chatDraft(j)||j.uncertain)){
        j.selected=false
        j.archived=true
        next.push(j)
      }
      jobs = next
      index = Math.max(0,jobs.findIndex(j=>j.path===focus))
      save()
      message('Заданий — ' + jobs.length + ' · отметьте нужные слева')
  }
  const scan=()=>action(refresh)
  const timer=window.setInterval(()=>{
    if(editor.open||!watch.checked||!dlg.open||running||Date.now()<nextPoll)return
    void action(async()=>{
      await refresh()
      if(!auto.checked||stop)return
      const ready=jobs.filter(j=>!j.archived&&eligible(j,folder.value)&&(!j.depends||jobs.some(k=>!k.archived&&k.path===j.depends&&k.path.startsWith(folder.value)&&done(k)))).slice(0,10)
      if(!ready.length)return
      automatic=folder.value
      try{await batch(ready)}finally{automatic=''}
    }).finally(()=>{nextPoll=Date.now()+60000*Math.min(8,2**failures)-1000})
  },60000)
  btn('scan').onclick = scan
  field('rank').onchange = () => {
    jobs[index].priority = Number(field('rank').value)
    save()
  }
  field('afterJob').onchange = () => {
    jobs[index].depends = field('afterJob').value
    save()
  }
  btn('retryStage').onclick=()=>{
    const j=jobs[index]
    if(!j||!confirm('Повторить текущий этап с начала? Незавершённый фрагмент будет сброшен.'))return
    j.partial=undefined
    j.failure=undefined
    for(const job of jobs)job.selected=job===j
    save()
    btn('batch').click()
  }
  btn('resumeJob').onclick = () => {
    for (const job of jobs) job.selected = job === jobs[index]
    save()
    btn('batch').click()
  }
  btn('editDraft').onclick=()=>{
    const job=jobs[index]
    if(running||!job?.state.draft||job.archived||job.uncertain||job.receipt&&!job.timingOnly)return
    const box=el('editText') as HTMLTextAreaElement, preview=el('editChanges')
    const original=job.state.draft
    box.value=original
    preview.replaceChildren()
    box.oninput=()=>preview.replaceChildren()
    el('editTitle').textContent='Редактирование · '+label(job.path)
    btn('cancelEdit').onclick=()=>editor.close()
    btn('previewEdit').onclick=()=>{
      const diff=changes(original,box.value.trim())
      preview.replaceChildren()
      if(!diff){preview.textContent='Слишком много изменений для сравнения.';return}
      for(const part of diff){
        const span=document.createElement('span')
        span.className=part.added?'added':part.removed?'removed':''
        span.textContent=part.value.split(/(?<=\n)/).map(line=>(part.added?'+ ':part.removed?'− ':'  ')+line).join('')+(part.value.endsWith('\n')?'':'\n')
        preview.append(span)
      }
    }
    const commit=(check:boolean)=>{
      if(running||jobs[index]!==job||job.state.draft!==original)return
      const previous=jobs[index]
      try{
        jobs[index]={...job,state:edited(job.state,box.value),partial:undefined,failure:undefined,attempted:true,selected:false}
        save()
      }catch(e){jobs[index]=previous;preview.textContent=String(e);return}
      editor.close()
      draw()
      message('Изменения сохранены. Проверьте черновик перед публикацией.')
      if(check)btn('reviewDraft').click()
    }
    btn('saveEdit').onclick=()=>commit(false)
    btn('checkEdit').onclick=()=>commit(true)
    editor.showModal()
  }
  btn('reviewDraft').onclick=()=>{
    const job=jobs[index]
    if(!job?.state.draft||job.archived||job.receipt&&!job.timingOnly||job.uncertain)return
    void action(()=>batch([job],true))
  }
  btn('repairDraft').onclick=()=>{
    const job=jobs[index]
    if(!job?.state.review||job.archived||job.receipt&&!job.timingOnly||job.uncertain)return
    void action(()=>batch([job],false,true))
  }
  async function batch(ready?:Job[],reviewOnly=false,repairOnce=false) {
      if(!size.value||!size.reportValidity())throw Error('Проверьте размер контекста')
      if (!deadline.value || !deadline.reportValidity())
        throw Error('Укажите лимит от 1 до 60 минут')
      const list = ready?.sort((a,b)=>a.priority-b.priority)??order(jobs),
        rows = list.flatMap((j) => (j.review ? [j, j.review] : [j]))
      const inputs = automatic?[]:await api.sources(
        rows.map(({ path, sha }) => ({ path, sha })), automatic,
      )
      guard()
      const failuresInBatch:string[]=[]
      for (const j of list) {
        try{
        j.failure=undefined
        if(automatic){
          const selected=[j,...(j.review?[j.review]:[])]
          inputs.push(...await api.sources(selected.map(({path,sha})=>({path,sha})),automatic))
        }
        const source = inputs.shift()!, review = j.review ? inputs.shift() : ''
        guard()
        index = jobs.indexOf(j)
        const prev = jobs.find((p) => p.path === j.depends)
        if (j.depends && (!prev || prev.archived || !done(prev)))
          throw Error('Сначала завершите ' + j.depends)
        j.attempted=true
        save()
        if(api.resources){
          try{el('resources').textContent=await api.resources()
          if(el('resources').textContent?.includes('⚠'))monitor.open=true}catch{el('resources').textContent='Метрики недоступны'}
        }
        guard()
        j.privateOnly = !!j.privateOnly ||
          /не публику|не вызывай.*публикац|только в чате|только чтение/i.test(
            source + '\n' + review,
          ) ||
          !!prev?.privateOnly ||
          j.path.endsWith('/FTP-001.md')
        const context = JSON.stringify({
          source,
          review,
          previous: prev?.state.draft,
        })
        message('Обработка ' + label(j.path))
        if(reviewOnly||repairOnce){
          j.partial=undefined
          if(j.timingOnly&&j.receipt&&!j.uncertain){
            j.history=[...(j.history||[]),{draft:j.state.draft,receipt:j.receipt,sha:j.sha}].slice(-8)
            j.receipt=undefined
            j.timingOnly=false
          }
        }
        j.state.fast = pace.value === 'fast'
        await execute(
          context,
          j.path.endsWith('/FTP-001.md') || taskSpec(j.path,source) || false,
          j.state,
          (content,fields) => generate(content, j,fields),
          () => {
            save()
            draw()
          },
          reviewOnly,repairOnce,
        )
        j.selected = false
        save()
        }catch(e){
          j.failure=String(e)
          j.selected=false
          save()
          if(stop)throw e
          failuresInBatch.push(label(j.path)+' · '+String(e))
        }
      }
      if(failuresInBatch.length){message(failuresInBatch.join('\n'));return}
      message('Пакет завершён. Проверьте замечания перед приёмкой.')
  }
  btn('batch').onclick=()=>action(()=>batch())
  btn('redo').onclick = () => {
    const j = jobs[index]
    if (!j || !confirm('Начать новый прогон? Текущий результат будет заменён.'))
      return
    archive(j)
    j.partial=undefined
    j.failure=undefined
    j.attempted=false
    j.state = initial()
    j.selected = true
    j.receipt = undefined
    j.uncertain = false
    save()
    draw()
  }
  btn('openReceipt').onclick = () => {
    const url = reportURL(jobs[index]?.receipt)
    if (url) void api.github.openReport(url)
  }
  btn('unlock').onclick = () => {
    if (!confirm('Подтверждаете, что проверили ветку и отчёт отсутствует?'))
      return
    const j = jobs[index]
    j.uncertain = false
    j.receipt = undefined
    save()
    draw()
  }
  const publish = (timingOnly: boolean) =>
    action(async () => {
      const j = jobs[index]
      const block = deliveryBlock(j, s)
      if (timingOnly ? !canSendStats(j,s) : !!block) return
      if (!(await api.github.status()))
        throw Error('Сохраните токен в настройках GitHub.')
      const current = await api.getSettings()
      if (
        current.githubRepo !== s.githubRepo ||
        current.githubBranch !== s.githubBranch
      )
        throw Error('Цель изменилась. Откройте центр заново.')
      if (!timingOnly) {
        const refs = [j, ...(j.review ? [j.review] : [])]
        const checked = await api.sources(
          refs.map(({ path, sha }) => ({ path, sha })),
        )
        guard()
        if (
          checked.some((t) =>
            /не публику|не вызывай.*публикац|только в чате|только чтение|публикация запрещена|do not publish/i.test(
              t,
            ),
          )
        ) {
          j.privateOnly = !!j.privateOnly || true
          save()
          throw Error('Исходное задание запрещает публикацию.')
        }
      }
      guard()
      j.timingOnly = timingOnly
      j.uncertain = true
      j.receipt = 'Проверьте GitHub перед повтором'
      save()
      id = crypto.randomUUID()
      const result = await api.runTool({
        id,
        name: 'github_publish_report',
        args: JSON.stringify({
          sourceRows:timingOnly?undefined:[j,...(j.review?[j.review]:[])].map(({path,sha})=>({path,sha})),
          task_id: timingOnly
            ? 'DCH-TIMING'
            : label(j.path)
                .replace(/\.md$/, '')
                .replace(/[^a-zA-Z0-9_-]/g, '-')
                .slice(0, 64),
          content: timingOnly
            ? timingReport(j.state)
            : '# ' +
              j.path +
              ' @ ' +
              j.sha +
              '\n\n' +
              summary(j.state) +
              '\n\n' +
              j.state.draft,
        }),
      })
      j.uncertain = /Публикация не подтверждена/i.test(result)
      j.receipt = reportURL(result) || j.uncertain ? result : undefined
      id = ''
      save()
      message(result)
    })
  btn('deliver').onclick = () => publish(false)
  btn('sendTiming').onclick = () => publish(true)
  btn('interrupt').onclick = () => {
    stop = true
    if(auto.checked){auto.checked=false;void api.grant('')}
    if (id) api.abort(id)
    message('Остановка…')
  }
  btn('leaveCenter').onclick = () => dlg.close()
  btn('toChat').onclick = () => {
    dlg.close()
    insert(chatDraft(jobs[index]))
  }
  dlg.oncancel = (e) => {
    if (running) e.preventDefault()
  }
  dlg.showModal()
  message('')
  draw()
  if (s.githubEnabled && s.toolsEnabled) void scan()
}
