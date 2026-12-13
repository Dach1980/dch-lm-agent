import os from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'

function sample() {
  let total = 0,
    idle = 0
  for (const { times } of os.cpus()) {
    total += Object.values(times).reduce((a, b) => a + b, 0)
    idle += times.idle
  }
  return { total, idle }
}
let last = sample()
const gib = (n: number) => (n / 1024 ** 3).toFixed(1)
export async function resources(processes = false) {
  const now = sample()
  const cpu = Math.round(
    100 * (1 - (now.idle - last.idle) / Math.max(1, now.total - last.total)),
  )
  last = now
  const lines = [
    'CPU ' +
      cpu +
      '% · RAM ' +
      gib(os.totalmem() - os.freemem()) +
      ' / ' +
      gib(os.totalmem()) +
      ' ГиБ',
  ]
  if(os.freemem()<2*1024**3)lines.push('⚠ Свободно менее 2 ГиБ RAM')
  if (process.platform !== 'win32') return lines.join('\n')
  const system = join(process.env.SystemRoot || 'C:\\Windows', 'System32')
  const run = async (name: string, args: string[]) =>
    (
      await promisify(execFile)(join(system, name), args, {
        windowsHide: true,
        timeout: 6000,
        maxBuffer: 65536,
      })
    ).stdout
  try {
    const rows = await run('nvidia-smi.exe', [
      '--query-gpu=index,memory.used,memory.total,utilization.gpu',
      '--format=csv,noheader,nounits',
    ])
    for (const row of rows.trim().split(/\r?\n/)) {
      const [index, used, total, load] = row.split(/,\s*/)
      if(Number(total)-Number(used)<1024)lines.push('⚠ Менее 1 ГиБ VRAM на GPU '+index)
      lines.push(
        'GPU ' +
          index +
          ' · ' +
          load +
          '% · VRAM ' +
          used +
          ' / ' +
          total +
          ' МиБ',
      )
    }
  } catch {
    lines.push('Данные NVIDIA недоступны')
  }
  if (processes) {
    try {
      const output = await run('WindowsPowerShell\\v1.0\\powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory | Sort-Object DedicatedUsage -Descending | Select-Object -First 10 | ForEach-Object { if ($_.Name -match 'pid_(\\d+)' -and $_.DedicatedUsage -gt 1MB) { $p=Get-Process -Id $Matches[1] -ErrorAction SilentlyContinue; if ($p) { '{0} ({1})  {2} MiB' -f $p.ProcessName,$p.Id,[math]::Round($_.DedicatedUsage/1MB) } } }",
      ])
      lines.push(output.trim() || 'Нет данных по процессам')
    } catch {
      lines.push('Счётчики Windows недоступны')
    }
  }
  return lines.join('\n')
}
