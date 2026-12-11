import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { safePath } from './paths'

const root = path.resolve('/work')
describe('safePath', () => {
  it('разрешает вложенный путь', () => expect(safePath(root, 'a/b.txt')).toBe(path.join(root, 'a', 'b.txt')))
  it('разрешает корень', () => expect(safePath(root, '.')).toBe(root))
  it('блокирует ..', () => expect(() => safePath(root, '../x')).toThrow())
  it('блокирует вложенный выход', () => expect(() => safePath(root, 'a/../../x')).toThrow())
  it('блокирует абсолютный путь снаружи', () => expect(() => safePath(root, path.resolve('/etc/passwd'))).toThrow())
  it('не путает файл "..a" с выходом', () => expect(safePath(root, '..a')).toBe(path.join(root, '..a')))
})
