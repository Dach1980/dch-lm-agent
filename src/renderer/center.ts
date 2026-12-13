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
  privateOnly?: boolean
}
const el = (id: string) => document.getElementById(id)!
const btn = (id: string) => el(id) as HTMLButtonElement
const field = (id: string) => el(id) as HTMLSelectElement
const label = (v: string) => v.split('/').pop()!
const done = (j: Job) => j.state.stage === 'На приёмку'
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
  function details() {
    const job = jobs[index]
    el('focusJob').textContent = job?.path || 'Выберите задание'
    el('validation').textContent = job
      ? summary(job.state) + '\n' + (job.receipt || '')
      : ''
    el('output').textContent = job?.state.draft || ''
    el('criteria').textContent = job?.state.requirements || ''
    btn('toChat').disabled = running || !job?.state.draft
    btn('deliver').disabled =
      running ||
      !job ||
      !done(job) ||
      !!job.receipt ||
      !!job.privateOnly ||
      !s.githubPublish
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
  btn('batch').onclick = () =>
    action(async () => {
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
        await execute(
          context,
          j.path.endsWith('/FTP-001.md'),
          j.state,
          async (content) => {
            guard()
            id = crypto.randomUUID()
            const result = await api.stream({
              id,
              withTools: false,
              messages: [{ role: 'user', content }],
            })
            guard()
            if (!result.ok) throw Error(result.error)
            return result
          },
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
    save()
    draw()
  }
  btn('deliver').onclick = () =>
    action(async () => {
      const j = jobs[index]
      if (!done(j) || j.privateOnly || j.receipt) return
      j.receipt = 'Проверьте GitHub перед повтором'
      save()
      id = crypto.randomUUID()
      const result = await api.runTool({
        id,
        name: 'github_publish_report',
        args: JSON.stringify({
          task_id: label(j.path)
            .replace(/\.md$/, '')
            .replace(/[^a-zA-Z0-9_-]/g, '-')
            .slice(0, 64),
          content: '# ' + j.path + ' @ ' + j.sha + '\n\n' + j.state.draft,
        }),
      })
      j.receipt = result.startsWith('Отклонено') ? '' : result
      save()
      message(result)
    })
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
