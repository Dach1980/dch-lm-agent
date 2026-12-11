import path from 'node:path'

/** Из аргументов запуска (без пути к exe/приложению) достаёт существующие пути: Проводник, lmagent://open?path=... */
export function parseLaunchArgs(args: string[], exists: (p: string) => boolean): string[] {
  const out: string[] = []
  for (const a of args) {
    if (a.startsWith('--')) continue
    try {
      if (a.startsWith('lmagent://')) {
        const p = new URL(a).searchParams.get('path')
        if (p && path.isAbsolute(p) && exists(p)) out.push(p)
      } else if (path.isAbsolute(a) && exists(a)) out.push(a)
    } catch { /* некорректный аргумент пропускаем */ }
  }
  return [...new Set(out)]
}
