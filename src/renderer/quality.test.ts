import { it, expect } from 'vitest'
import {
  count,
  duplicate,
  execute,
  initial,
  intervals,
  sections,
  validate,
} from './quality'
import { order } from './center'
import { profileId } from '../shared/projects'
const good = [
  '0-2 Примут ли в клуб ребёнка 5 лет?\n2-15 Карточка с 4 лет, памятка с 6 лет. Уточним.',
  'С какого возраста принимаете детей? Обязательно ли присутствие родителей?',
  'Сравни {источник} и {памятку}.',
  'Номер 38 м². Одна двуспальная и одна двухъярусная кровать. Включены завтраки. До общественного пляжа 450 м пешком через дорогу.',
  '0-10 Вопрос\n10-20 Уточнение',
  'Карточка указывает с 4 лет, памятка с 6 лет. Уточним у отеля.',
  '| A | B | C |',
  'Найдите противоречие между двумя источниками и задайте вопрос.',
  'Возраст различается. До уточнения не обещаем посещение.',
  'Цена, присмотр без родителей, трансфер, глубина, время в пути.',
]
const make = (values = good) =>
  sections
    .map((s, i) => '## ' + s + '\nУчебный пример\n' + values[i])
    .join('\n')
it('accepts a structurally complete fixture', () =>
  expect(validate(make(), true).issues).toEqual([]))
it('counts code points including spaces', () => expect(count('а ☀🌐')).toBe(4))
it('finds a 354-character reply despite a 349 claim', () => {
  const b = good.slice()
  b[5] = '349 знаков ' + 'я'.repeat(328)
  const v = validate(make(b), true)
  expect(v.stats).toContain('Семья 354/350')
  expect(v.issues.join()).toContain('сократи')
})
it('flags missing parent question, template and price', () => {
  const v = validate(
    make()
      .replace('родителей?', 'взрослых?')
      .replaceAll(/[{}]/g, '')
      .replace('Цена', ''),
    true,
  )
  expect(v.issues.length).toBeGreaterThanOrEqual(3)
})
it('rejects gaps and overlaps', () => {
  for (const t of ['0-5\n6-20', '0-6\n5-20', '0-5\n5-19'])
    expect(intervals(t, 20)).toBe(false)
})
it('repairs despite a false OK', async () => {
  const state = initial(),
    answers = ['rules', 'bad', 'OK', make(), 'OK']
  await execute(
    'source',
    true,
    state,
    async () => ({ content: answers.shift()! }),
    () => {},
  )
  expect(state.round).toBe(1)
  expect(state.stage).toBe('На приёмку')
})
it('stops after three corrections', async () => {
  const state = initial()
  await execute(
    'source',
    true,
    state,
    async () => ({ content: 'bad' }),
    () => {},
  )
  expect(state.round).toBe(3)
  expect(state.stage).toBe('Нужна правка')
})
it('recovers at review after interruption', async () => {
  const state = initial()
  state.requirements = 'rules'
  state.draft = 'draft'
  await execute(
    'data',
    false,
    state,
    async (p) => {
      expect(p).toContain('Независимо')
      return { content: 'OK' }
    },
    () => {},
  )
  expect(state.stage).toBe('На приёмку')
})
it('does not trust unsupported publication claims', () =>
  expect(validate('Отчёт опубликован', false).issues.length).toBe(1))
it('blocks repeat calls regardless of argument order', () => {
  const s = new Set<string>()
  expect(duplicate(s, 'a', '{"a":1,"b":2}')).toBe(false)
  expect(duplicate(s, 'a', '{"b":2,"a":1}')).toBe(true)
})
it('rejects profile traversal', () =>
  expect(() => profileId('../foo')).toThrow())
const job = (path: string, depends = '', priority = 2) => ({
  path,
  depends,
  priority,
  sha: 'a',
  selected: true,
  state: initial(),
})
it('runs dependencies before priorities and skips completed work', () => {
  const a = job('a', 'b', 1),
    b = job('b'),
    c = job('c', '', 1)
  expect(order([a, b, c])).toEqual([c, b, a])
  b.state.stage = 'На приёмку'
  expect(order([a, b])).toEqual([a])
})
it('refuses circular batches', () =>
  expect(() => order([job('a', 'b'), job('b', 'a')])).toThrow())
import { evidence } from './quality'
it('separates claims from calls and publication receipts', () => {
  const r = evidence('github_read_task FAIL\nОтчёт опубликован', [
    { name: 'list_dir', out: 'ENOENT' },
  ])
  expect(r).toContain('Нет вызова github_read_task')
  expect(r).toContain('Нет подтверждения публикации')
})
