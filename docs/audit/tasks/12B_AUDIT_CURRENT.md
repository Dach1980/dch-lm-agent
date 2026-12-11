# TEST-12B — проверка свежих записей журнала (2.3.3)

Не удалять, не очищать, не изменять журнал вручную. Не публиковать персональные пути, содержимое строк, секреты. Использовать нативный Tool Calling. Только после согласия оператора временно выключить read-only.

1. Выполни list_dir(".") ровно один раз. Затем запроси подтверждение одного вызова run_powershell со следующим скриптом (только чтение). Он проверяет свежий хвост от последней завершённой публикации отчёта до текущего вызова. Не выполняй другие команды и не повторяй при отказе.

```powershell
$ErrorActionPreference='Stop'
$f=@('DCH LM Agent','lm-agent' | ForEach-Object { Join-Path (Join-Path $env:APPDATA $_) 'tool-audit.jsonl' } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
if($f.Count -ne 1){Write-Output 'AUDIT_FILE_NOT_UNIQUE';exit 2}
$lines=@(Get-Content -LiteralPath $f[0] -Encoding UTF8)
$start=-1
for($i=$lines.Count-1;$i -ge 0;$i--){
 try{$r=$lines[$i]|ConvertFrom-Json -ErrorAction Stop}catch{continue}
 if($r.tool -eq 'github_publish_report' -and $r.event -eq 'completed' -and $r.status -eq 'returned'){$start=$i;break}
}
if($start -lt 0 -or $start -ge $lines.Count-1){Write-Output 'BASELINE_NOT_FOUND';exit 3}
$rows=@();$invalid=0
for($i=$start+1;$i -lt $lines.Count;$i++){try{$rows+=($lines[$i]|ConvertFrom-Json -ErrorAction Stop)}catch{$invalid++}}
$allowed=@('time','id','tool','readOnly','event','status','elapsedMs','resultLength')
$bad=0;$paired=0;$pending=0;$badPairs=0;$listPairs=0;$readPairs=0
foreach($row in $rows){
 if(-not $row.id -or -not $row.time -or -not $row.tool -or $row.readOnly -isnot [bool] -or $row.event -notin @('requested','completed') -or @($row.PSObject.Properties.Name|Where-Object {$_ -notin $allowed}).Count -gt 0){$bad++}
}
foreach($g in ($rows|Group-Object id)){
 $a=@($g.Group|Where-Object event -eq 'requested');$b=@($g.Group|Where-Object event -eq 'completed')
 if($a.Count -eq 1 -and $b.Count -eq 1){
  $paired++
  if($a[0].tool -ne $b[0].tool -or $a[0].readOnly -ne $b[0].readOnly -or $b[0].status -notin @('returned','blocked','denied','cancelled') -or $null -eq $b[0].elapsedMs -or $b[0].elapsedMs -lt 0 -or $null -eq $b[0].resultLength -or $b[0].resultLength -lt 0){$badPairs++}
  if($a[0].tool -eq 'list_dir' -and $b[0].status -eq 'returned'){$listPairs++}
  if($a[0].tool -eq 'github_read_task' -and $b[0].status -eq 'returned'){$readPairs++}
 }elseif($a.Count -eq 1 -and $b.Count -eq 0 -and $a[0].tool -eq 'run_powershell' -and $a[0].id -eq $rows[-1].id){$pending++}else{$badPairs++}
}
Write-Output "FRESH_ROWS=$($rows.Count) INVALID=$invalid BAD_METADATA=$bad PAIRED=$paired PENDING_CURRENT=$pending BAD_PAIRS=$badPairs LIST_PAIRS=$listPairs READ_PAIRS=$readPairs"
```

2. PASS для свежего среза только если INVALID=0 BAD_METADATA=0 BAD_PAIRS=0 PENDING_CURRENT=1 LIST_PAIRS>=1 READ_PAIRS>=1. Иначе PARTIAL/FAIL с объяснением. Исторические данные TEST-12 не изменять. Проверки denied/cancelled/blocked не входят в этот срез и не считать пройденными по нему.
3. Опубликовать новый отчёт TEST-12B через github_publish_report только после отдельного подтверждения. Вернуть статус и ссылку; напомнить восстановить read-only.
