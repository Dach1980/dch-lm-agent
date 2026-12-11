import { describe, it, expect } from 'vitest'
import { parseLaunchArgs } from './launch'

const exists = (p: string) => p.startsWith('/ok')
describe('parseLaunchArgs', () => {
  it('берёт существующий абсолютный путь', () => expect(parseLaunchArgs(['/ok/a.txt'], exists)).toEqual(['/ok/a.txt']))
  it('пропускает флаги и несуществующие', () => expect(parseLaunchArgs(['--no-sandbox', '/nope/x', 'rel/path'], exists)).toEqual([]))
  it('разбирает lmagent://', () => expect(parseLaunchArgs(['lmagent://open?path=%2Fok%2Fdir'], exists)).toEqual(['/ok/dir']))
  it('убирает дубли', () => expect(parseLaunchArgs(['/ok/a', '/ok/a'], exists)).toEqual(['/ok/a']))
  it('не падает на мусоре', () => expect(parseLaunchArgs(['lmagent://', 'http://'], exists)).toEqual([]))
})
