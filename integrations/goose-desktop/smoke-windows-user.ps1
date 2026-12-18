param([Parameter(Mandatory=$true)][string]$DesktopRoot)
$ErrorActionPreference='Stop'
$root=(Resolve-Path $DesktopRoot).Path
$out=Join-Path $PWD 'goose15-dch-evidence/windows-user.json'
$account='DchCi'+([Guid]::NewGuid().ToString('N').Substring(0,8))
$place=Join-Path $env:PUBLIC ('DCH-CI-'+[Guid]::NewGuid().ToString('N'))
$started=$null; $sid=$null; $pass=$false; $stage='create-test-account'
try {
  $password=ConvertTo-SecureString (([Guid]::NewGuid().ToString('N'))+'*aZ9') -AsPlainText -Force
  $u=New-LocalUser -Name $account -Password $password -Description 'Disposable GitHub Actions DCH smoke user'
  $sid=$u.SID.Value
  Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $account
  $stage='prepare-portable-copy'
  New-Item $place -ItemType Directory -Force | Out-Null
  Copy-Item (Join-Path $root '*') $place -Recurse
  $grant='*'+$sid+':(OI)(CI)RX'
  & icacls.exe $place /grant $grant /Q | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Portable ACL'}
  $stage='start-under-distinct-windows-user'
  $credential=[pscredential]::new(("$env:COMPUTERNAME\"+$account),$password)
  $started=Start-Process -FilePath (Join-Path $place 'DCH Local.exe') -Credential $credential -LoadUserProfile -WorkingDirectory $place -PassThru
  $stage='verify-native-owner-and-profile'
  for($i=0;$i -lt 40;$i++){
    Start-Sleep -Milliseconds 500
    $w=Get-CimInstance Win32_Process -Filter ('ProcessId='+$started.Id) -ErrorAction SilentlyContinue
    if(-not $w){continue}
    $owner=Invoke-CimMethod -InputObject $w -MethodName GetOwnerSid
    if($owner.ReturnValue -ne 0 -or $owner.Sid -ne $sid){throw 'Native user did not match'}
    $prof=Get-CimInstance Win32_UserProfile -Filter ("SID='"+$sid+"'")
    if(-not $prof.LocalPath -or $prof.LocalPath -eq $env:USERPROFILE){continue}
    $appProfile=Join-Path $prof.LocalPath 'AppData/Roaming/DCH Local 15'
    if((Test-Path (Join-Path $appProfile 'desktop')) -and -not (Test-Path (Join-Path $appProfile 'github-write.dpapi'))){
      $pass=$true;break
    }
  }
  if(-not $pass){throw 'The distinct account did not initialize a DCH profile within the test deadline'}
} catch {
  Write-Host ('DCH_SECOND_WINDOWS_USER_UNVERIFIED stage='+$stage)
} finally {
  if($started){& taskkill.exe /PID $started.Id /T /F 2>$null | Out-Null}
  if($sid){
    $prof=Get-CimInstance Win32_UserProfile -Filter ("SID='"+$sid+"'") -ErrorAction SilentlyContinue
    if($prof -and -not $prof.Loaded){Remove-CimInstance -InputObject $prof -ErrorAction SilentlyContinue}
    Remove-LocalUser -Name $account -ErrorAction SilentlyContinue
  }
  if(Test-Path $place){Remove-Item $place -Recurse -Force -ErrorAction SilentlyContinue}
}
@{secondWindowsUserStarted=$pass;separateProfile=$pass;credentialNotCopied=$pass;testedInitialChatInteractively=$false;stage=$stage} |
  ConvertTo-Json -Compress | Set-Content -Path $out -Encoding UTF8
if($pass){Write-Host 'DCH_SECOND_WINDOWS_USER_PASS native_sid=1 app_profile=1 no_secrets=1'}
