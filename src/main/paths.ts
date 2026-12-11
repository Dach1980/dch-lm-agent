import path from 'node:path'

/** Разрешает путь внутри root; выход за пределы папки — ошибка. */
export function safePath(root: string, p?: string): string {
  const full = path.resolve(root, p || '.')
  const rel = path.relative(root, full)
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) throw new Error('Путь вне рабочей папки')
  return full
}
