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

import fs from 'node:fs'
import os from 'node:os'
it('blocks existing symlink and new files below it', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-path-'))
  try {
    const root = path.join(tmp, 'root'), outside = path.join(tmp, 'outside')
    fs.mkdirSync(root); fs.mkdirSync(outside)
    fs.symlinkSync(outside, path.join(root, 'link'), 'junction')
    expect(() => safePath(root, 'link')).toThrow()
    expect(() => safePath(root, 'link/new.txt')).toThrow()
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})
