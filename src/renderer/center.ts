import { execute, initial, type State } from './quality'
import type { Settings } from '../shared/types'
type Row = { path: string; sha: string }
type Job = Row & {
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
  return ''
}
let receive: ((delta: import('../shared/types').Delta) => void) | undefined
let subscribed = false
export function order(jobs: Job[]) {
  const selected = jobs
    .filter((j) => j.selected && !done(j) && j.state.stage !== 'Нужна правка')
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
    ...s.issues,
    ...s.metrics,
  ].join('\n')
}
export function openCenter(
  s: Settings,
  profile: string,
  insert: (v: string) => void,
) {
  const dlg = el('center') as HTMLDialogElement
  const api = window.api
  const key = JSON.stringify([
    'queue36',
    profile,
    s.githubRepo,
    s.githubBranch,
    s.workDir,
  ])
  let jobs: Job[] = JSON.parse(localStorage.getItem(key) || '[]'),
    index = 0,
    running = false,
    stop = false,
    id = ''
  const message = (v: string) => (el('notice').textContent = v)
  el('target').textContent =
    s.githubRepo + ' / ' + s.githubBranch + ' · ' + s.model + ' · ' + s.role
  const save = () => localStorage.setItem(key, JSON.stringify(jobs))
  const pace = field('pace'),
    helper = field('helper'),
    deadline = el('deadline') as HTMLInputElement
  const prefs = JSON.parse(localStorage.getItem(key + '-options') || '{}')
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
        minutes: deadline.value,
      }),
    )
  }
  pace.onchange = helper.onchange = deadline.onchange = preferences
  preferences()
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
  async function generate(content: string, job: Job) {
    guard()
    const stage = job.state.stage
    const model = stage === 'Подготовка' ? s.model : helper.value || s.model
    const limit =
      stage === 'Требования' ? 1024 : stage === 'Проверка' ? 768 : 4096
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
        stageLimit: limit,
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
    el('output').textContent = job?.state.draft || ''
    el('criteria').textContent = job?.state.requirements || ''
    btn('toChat').disabled = running || !job?.state.draft
    const reason = deliveryBlock(job, s)
    const timingOnly = reason.startsWith('Задание запрещает')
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
      !job ||
      done(job) ||
      job.state.stage === 'Нужна правка' ||
      job.state.stage === 'Новое'
    pace.disabled = helper.disabled = deadline.disabled = running
    btn('redo').disabled = running || !job || !job.state.draft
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
      c.disabled = running || done(j) || j.state.stage === 'Нужна правка'
      c.setAttribute('aria-label', j.path)
      c.onchange = () => {
        j.selected = c.checked
        save()
      }
      b.textContent =
        label(j.path) + ' · ' + j.state.stage + (j.review ? ' • отзыв' : '')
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
    } catch (e) {
      message(String(e))
    } finally {
      running = false
      draw()
    }
  }
  function guard() {
    if (stop) throw Error('Остановлено. Прогресс сохранён.')
  }
  const scan = () =>
    action(async () => {
      message('Чтение каталога GitHub…')
      const rows = await api.catalog()
      guard()
      const next = rows
        .filter((r) => r.path.includes('/tasks/'))
        .map((row) => {
          const review = rows.find(
            (r) => r.path === row.path.replace('/tasks/', '/reviews/'),
          )
          const old = jobs.find((j) => j.path === row.path)
          if (old && old.sha === row.sha && old.review?.sha === review?.sha)
            return old
          const state = initial()
          if (review && old?.sha === row.sha && old.state.draft) {
            state.draft = old.state.draft
            state.issues = ['Учти новый отзыв в исходных данных']
          }
          return {
            ...row,
            review,
            priority: old?.priority || 2,
            depends: old?.depends || '',
            selected: false,
            state,
          }
        })
      if (jobs.some((j) => j.state.draft && !next.includes(j)))
        localStorage.setItem(key + '-backup', JSON.stringify(jobs))
      jobs = next
      index = 0
      save()
      message('Заданий — ' + jobs.length + ' · отметьте нужные слева')
    })
  btn('scan').onclick = scan
  field('rank').onchange = () => {
    jobs[index].priority = Number(field('rank').value)
    save()
  }
  field('afterJob').onchange = () => {
    jobs[index].depends = field('afterJob').value
    save()
  }
  btn('resumeJob').onclick = () => {
    for (const job of jobs) job.selected = job === jobs[index]
    save()
    btn('batch').click()
  }
  btn('batch').onclick = () =>
    action(async () => {
      if (!deadline.value || !deadline.reportValidity())
        throw Error('Укажите лимит от 1 до 60 минут')
      const list = order(jobs),
        rows = list.flatMap((j) => (j.review ? [j, j.review] : [j]))
      const inputs = await api.sources(
        rows.map(({ path, sha }) => ({ path, sha })),
      )
      guard()
      for (const j of list) {
        guard()
        index = jobs.indexOf(j)
        const prev = jobs.find((p) => p.path === j.depends)
        if (j.depends && (!prev || !done(prev)))
          throw Error('Сначала завершите ' + j.depends)
        const source = inputs.shift()!,
          review = j.review ? inputs.shift() : ''
        j.privateOnly =
          /не публику|не вызывай.*публикац|только в чате|только чтение/i.test(
            source + '\n' + review,
          ) ||
          !!prev?.privateOnly ||
          j.path.endsWith('/FTP-001.md')
        const context = JSON.stringify({
          source,
          review,
          previous: prev?.state.draft.slice(0, 8000),
        })
        message('Обработка ' + label(j.path))
        j.state.fast = pace.value === 'fast'
        await execute(
          context,
          j.path.endsWith('/FTP-001.md'),
          j.state,
          (content) => generate(content, j),
          () => {
            save()
            draw()
          },
        )
        j.selected = false
        save()
      }
      message('Пакет завершён. Проверьте замечания перед приёмкой.')
    })
  btn('redo').onclick = () => {
    const j = jobs[index]
    if (!j || !confirm('Начать новый прогон? Текущий результат будет заменён.'))
      return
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
      if (timingOnly ? !block.startsWith('Задание запрещает') : !!block) return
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
          j.privateOnly = true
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
    if (id) api.abort(id)
    message('Остановка…')
  }
  btn('leaveCenter').onclick = () => dlg.close()
  btn('toChat').onclick = () => {
    dlg.close()
    insert(jobs[index].state.draft)
  }
  dlg.oncancel = (e) => {
    if (running) e.preventDefault()
  }
  dlg.showModal()
  message('')
  draw()
  if (s.githubEnabled && s.toolsEnabled) void scan()
}
