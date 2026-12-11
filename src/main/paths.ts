import path from 'node:path'
import fs from 'node:fs'

/** Lexical containment plus existing ancestor realpath checks (including junctions). */
export function safePath(root: string, p = '.'): string {
  if (typeof p !== 'string' || p.includes('\0')) throw new Error('Некорректный путь')
  const base = path.resolve(root)
  const full = path.resolve(base, p)
  function inside(parent: string, child: string) {
    const rel = path.relative(parent, child)
    if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) throw new Error('Путь вне рабочей папки')
  }
  inside(base, full)
  if (!fs.existsSync(base)) return full
  const realBase = fs.realpathSync(base)
  let current = base
  for (const part of path.relative(base, full).split(path.sep).filter(Boolean)) {
    current = path.join(current, part)
    try { fs.lstatSync(current) } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') break
      throw error
    }
    inside(realBase, fs.realpathSync(current))
  }
  return full
}
