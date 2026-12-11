const PATTERNS: RegExp[] = [
  /\brm\s+-[a-z]*[rf]/i, /Remove-Item\b.*-Recurse/i, /\b(del|erase|rmdir|rd)\b.*\/s\b/i,
  /\bformat(\.com)?\s+[a-z]:/i, /\bmkfs\b/i, /\bdd\s+if=/i, />\s*\/dev\/sd/i,
  /\b(shutdown|reboot|Restart-Computer|Stop-Computer)\b/i,
  /git\s+push\b.*(--force|\s-f\b)/i, /git\s+reset\s+--hard/i, /git\s+clean\s+-[a-z]*f/i,
  /\breg(\.exe)?\s+(add|delete|import)\b/i, /Set-ItemProperty.*HK(LM|CU)/i,
  /\bsudo\b/i, /chmod\s+-R\s+777/i,
  /(curl|wget|iwr|Invoke-WebRequest)[^|]*\|\s*(sh|bash|iex|Invoke-Expression)/i, /\b(iex|Invoke-Expression)\b/i
]
/** Команда потенциально разрушительна: подтверждение с предупреждением. */
export const isDangerous = (cmd: string): boolean => PATTERNS.some(p => p.test(cmd))
