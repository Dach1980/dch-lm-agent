param([Parameter(Mandatory=$true)][string]$DesktopRoot)
# Only for a disposable Windows CI runner. No changes to the verified application.
$ErrorActionPreference='Stop'
$root=(Resolve-Path $DesktopRoot).Path
$out=Join-Path $PWD 'second-account-proof.json'
$account='DchPf'+([Guid]::NewGuid().ToString('N').Substring(0,8))
$place=Join-Path $env:PUBLIC ('DCH-Profile-'+[Guid]::NewGuid().ToString('N'))
$started=$null; $sid=$null; $task=$null
$summary=[ordered]@{authenticatedWindowsUser=$false;windowsProfileDifferent=$false;applicationProfileInitialized=$false;credentialNotCopied=$false;failure=$null}
try {
  $password=ConvertTo-SecureString (([Guid]::NewGuid().ToString('N'))+'*aZ9') -AsPlainText -Force
  $u=New-LocalUser -Name $account -Password $password -Description 'Disposable GitHub Actions DCH profile probe'
  $sid=$u.SID.Value
  Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $account
  $appPath=Join-Path $place 'Portable DCH'
  $proof=Join-Path $place 'Proof'
  New-Item $appPath,$proof -ItemType Directory -Force | Out-Null
  Copy-Item (Join-Path $root '*') $appPath -Recurse
  $rx='*'+$sid+':(OI)(CI)RX'; $mod='*'+$sid+':(OI)(CI)M'
  & icacls.exe $place /grant $rx /Q | Out-Null
  & icacls.exe $proof /grant $mod /Q | Out-Null
  $quotedApp=$appPath.Replace("'","''");$quotedProof=$proof.Replace("'","''")
  # Run an account-owned wrapper so its environment is derived from the new SID,
  # rather than any GitHub Runner environment variables inherited by Electron.
  $launch=@'
$ErrorActionPreference='Stop'
$app='##APP##'
$proof='##PROOF##'
$state=[ordered]@{sid=$null;profile=$null;appdata=$null;appCreated=$false;credentialNotCopied=$false;exitCode=$null;stage='identify'}
$p=$null
try {
 $state.sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 $state.profile=[Environment]::GetFolderPath([Environment+SpecialFolder]::UserProfile)
 $state.appdata=[Environment]::GetFolderPath([Environment+SpecialFolder]::ApplicationData,[Environment+SpecialFolderOption]::Create)
 $env:USERPROFILE=$state.profile
 $env:HOME=$state.profile
 $env:APPDATA=$state.appdata
 $env:LOCALAPPDATA=[Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData,[Environment+SpecialFolderOption]::Create)
 Remove-Item Env:DCH_CI_ROOT,Env:ENABLE_PLAYWRIGHT,Env:GOOSE_BINARY -ErrorAction SilentlyContinue
 $state.stage='launch'
 $p=Start-Process -FilePath (Join-Path $app 'DCH Local.exe') -WorkingDirectory $app -ArgumentList '--enable-logging=stderr' -RedirectStandardOutput (Join-Path $proof 'stdout.txt') -RedirectStandardError (Join-Path $proof 'stderr.txt') -PassThru
 $state.stage='wait-for-private-profile'
 for($i=0;$i -lt 50;$i++){
  $target=Join-Path $env:APPDATA 'DCH Local 15'
  if(Test-Path (Join-Path $target 'desktop')){
   $state.appCreated=$true
   $state.credentialNotCopied=-not(Test-Path (Join-Path $target 'github-write.dpapi'))
   break
  }
  $p.Refresh();if($p.HasExited){$state.exitCode=$p.ExitCode;break}
  Start-Sleep -Milliseconds 400
 }
} catch { $state.stage=$state.stage+'-error-'+$_.Exception.GetType().Name } finally {
 if($p){Start-Process taskkill.exe -ArgumentList @('/PID',$p.Id,'/T','/F') -WindowStyle Hidden -ErrorAction SilentlyContinue}
 $state|ConvertTo-Json -Compress|Set-Content (Join-Path $proof 'receipt.json') -Encoding UTF8
}
'@
  $launch=$launch.Replace('##APP##',$quotedApp).Replace('##PROOF##',$quotedProof)
  $encoded=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($launch))
  $exe=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
  $task='DCH-Profile-Probe-'+([Guid]::NewGuid().ToString('N').Substring(0,8))
  $action=New-ScheduledTaskAction -Execute $exe -Argument ('-NoProfile -NonInteractive -EncodedCommand '+$encoded) -WorkingDirectory $proof
  $clearPassword=ConvertFrom-SecureString -SecureString $password -AsPlainText
  try {
   Register-ScheduledTask -TaskName $task -Action $action -User ("$env:COMPUTERNAME\"+$account) -Password $clearPassword -RunLevel Limited | Out-Null
  } finally { Remove-Variable clearPassword -ErrorAction SilentlyContinue }
  Start-ScheduledTask -TaskName $task
  $result=Join-Path $proof 'receipt.json'
  for($i=0;$i -lt 65 -and -not(Test-Path $result);$i++){Start-Sleep -Milliseconds 500}
  if(-not(Test-Path $result)){
    $info=Get-ScheduledTaskInfo -TaskName $task
    $summary.lastTaskResult=$info.LastTaskResult
    throw 'wrapper-no-receipt'
  }
  $receipt=Get-Content $result -Raw|ConvertFrom-Json
  $summary.authenticatedWindowsUser=$receipt.sid -eq $sid
  $summary.windowsProfileDifferent=$receipt.profile -and $receipt.profile -ne $env:USERPROFILE
  $summary.applicationProfileInitialized=$receipt.appCreated
  $summary.credentialNotCopied=$receipt.credentialNotCopied
  if(-not $receipt.appCreated){
    $summary.failure=$receipt.stage
    $summary.exitCode=$receipt.exitCode
    $stderr=Join-Path $proof 'stderr.txt'
    if(Test-Path $stderr){$summary.electronDiagnostics=(Get-Content $stderr -Tail 10|ForEach-Object {$_ -replace [regex]::Escape($place),'[test-copy]' -replace [regex]::Escape($account),'[test-user]'})}
  }
} catch {$summary.failure=$_.Exception.GetType().Name+':'+$_.Exception.Message} finally {
  if($task){
   Stop-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
   Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
  }
  if($started){$started.Refresh();if(-not $started.HasExited){& taskkill.exe /PID $started.Id /T /F 2>$null|Out-Null}}
  if($sid){
   $prof=Get-CimInstance Win32_UserProfile -Filter ("SID='"+$sid+"'") -ErrorAction SilentlyContinue
   if($prof -and -not $prof.Loaded){Remove-CimInstance -InputObject $prof -ErrorAction SilentlyContinue}
   Remove-LocalUser -Name $account -ErrorAction SilentlyContinue
  }
  if(Test-Path $place){Remove-Item $place -Recurse -Force -ErrorAction SilentlyContinue}
}
$summary|ConvertTo-Json -Depth 3|Set-Content $out -Encoding UTF8
$summary|ConvertTo-Json -Depth 3|Write-Host
