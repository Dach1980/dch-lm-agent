/** Windows-путь → путь внутри WSL (C:\Users\a → /mnt/c/Users/a; \\wsl$\Ubuntu\home\a → /home/a). */
export function toWslPath(p: string): string {
  const unc = p.match(/^\\\\(?:wsl\$|wsl\.localhost)\\[^\\]+(\\.*)?$/i)
  if (unc) return (unc[1] ?? '/').replace(/\\/g, '/')
  const drv = p.match(/^([A-Za-z]):[\\/]*(.*)$/)
  if (drv) return `/mnt/${drv[1].toLowerCase()}/${drv[2].replace(/\\/g, '/')}`.replace(/\/+$/, '')
  return p.replace(/\\/g, '/')
}

/** Путь внутри WSL → Windows-путь (/mnt/c/x → C:\x; /home/a → \\wsl.localhost\<distro>\home\a). */
export function fromWslPath(p: string, distro: string): string {
  const m = p.match(/^\/mnt\/([a-z])(?:\/(.*))?$/)
  if (m) return `${m[1].toUpperCase()}:\\${(m[2] ?? '').replace(/\//g, '\\')}`
  return `\\\\wsl.localhost\\${distro}${p.replace(/\//g, '\\')}`
}
