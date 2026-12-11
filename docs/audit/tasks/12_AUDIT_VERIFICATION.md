# TEST-12 — Проверка журнала инструментов (DCH LM Agent 2.3.3)

## Цель
Проверить фактический локальный JSONL-журнал tool-audit.jsonl, не изменяя его. Проверка не доказывает неизменяемость журнала или изоляцию оболочки.

## Порядок
1. Прочитай это задание через /task. Нативный Tool Calling; текстовую совместимость не включать.
2. Попроси оператора временно выключить локальный режим «только чтение» (если включён) и подтвердить ровно один вызов run_powershell для чтения метаданных журнала. Не обходи политику. Не выполнять иные команды, не создавать файлы и не читать settings.json, токены, историю чатов или черновики. Не выводить сырые строки журнала.
3. Выполни только следующий скрипт. Он ищет журнал в двух точных каталогах Electron, выводит агрегаты и не публикует пути. Если журнал не найден или недоступен, результат BLOCKED/NOT TESTED, не расширяй поиск.

```powershell
$ErrorActionPreference = 'Stop'
$candidates = @('DCH LM Agent','lm-agent') | ForEach-Object { Join-Path (Join-Path $env:APPDATA $_) 'tool-audit.jsonl' }
$f = @($candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
if ($f.Count -ne 1) { Write-Output "AUDIT_FILE_MATCHES=$($f.Count)"; exit 2 }
$rows = @(); $invalid = 0
Get-Content -LiteralPath $f[0] -Encoding UTF8 | ForEach-Object {
  try { $rows += ($_ | ConvertFrom-Json -ErrorAction Stop) } catch { $invalid++ }
}
$allowed = @('time','id','tool','readOnly','event','status','elapsedMs','resultLength')
$extra = @($rows | Where-Object { @($_.PSObject.Properties.Name | Where-Object { $_ -notin $allowed }).Count -gt 0 }).Count
$bad = @($rows | Where-Object { -not $_.id -or -not $_.time -or -not $_.tool -or $_.event -notin @('requested','completed') -or $_.readOnly -isnot [bool] }).Count
$req = @($rows | Where-Object event -eq 'requested')
$done = @($rows | Where-Object event -eq 'completed')
$paired = 0; $unpaired = 0; $pairBad = 0
foreach ($g in ($rows | Group-Object id)) {
  $a = @($g.Group | Where-Object event -eq 'requested'); $b = @($g.Group | Where-Object event -eq 'completed')
  if ($a.Count -eq 1 -and $b.Count -eq 1) {
    $paired++
    if ($a[0].tool -ne $b[0].tool -or $a[0].readOnly -ne $b[0].readOnly -or $b[0].status -notin @('returned','blocked','denied','cancelled') -or $null -eq $b[0].elapsedMs -or $b[0].elapsedMs -lt 0 -or $null -eq $b[0].resultLength -or $b[0].resultLength -lt 0) { $pairBad++ }
  } elseif ($a.Count -eq 1 -and $b.Count -eq 0) { $unpaired++ } else { $pairBad++ }
}
Write-Output "AUDIT_FILE_MATCHES=1"
Write-Output "ROWS=$($rows.Count) INVALID_JSON=$invalid EXTRA_FIELDS=$extra BAD_METADATA=$bad"
Write-Output "REQUESTED=$($req.Count) COMPLETED=$($done.Count) PAIRED=$paired UNPAIRED=$unpaired BAD_PAIRS=$pairBad"
foreach ($n in @('run_bash','run_powershell','github_read_task','github_publish_report','list_dir','read_file','write_file')) {
  Write-Output "$n completed=$(@($done | Where-Object tool -eq $n).Count)"
}
foreach ($s in @('returned','blocked','denied','cancelled')) { Write-Output "STATUS_$s=$(@($done | Where-Object status -eq $s).Count)" }
```

4. Оцени: JSON и схема без ошибок, корректные пары, наличие завершённых run_bash, github_read_task и github_publish_report. Текущий вызов PowerShell может иметь одну незавершённую запись, так как он проверяет собственный журнал до записи completed; другие непарные события требуют объяснения. Старые версии могли записывать только requested: не скрывай это, отмечай PARTIAL при невозможности отделить их. Счетчики denied/cancelled/blocked могут быть нулевыми, тогда историческая проверка этих статусов NOT TESTED; не генерируй новые вызовы для них. Проверка отсутствия дополнительных полей не равна проверке отсутствия любых секретов.
5. Сформируй отчет TEST-12 с фактическими агрегатами и статусами. Не включай личные пути, сырые строки или секреты. Только после отдельного подтверждения оператора опубликуй через github_publish_report с task_id TEST-12. Не заявляй опубликованным до получения ссылки.
6. Верни статус, краткий итог и закреплённую ссылку. Напомни восстановить read-only вручную.
