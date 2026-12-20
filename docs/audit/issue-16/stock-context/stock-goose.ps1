[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)]
  [string]$Dist,
  [ValidateRange(1, 2147483647)]
  [int]$ContextLimit
)
$ErrorActionPreference = 'Stop'
$dir = (Resolve-Path -LiteralPath $Dist).ProviderPath
$exe = Join-Path $dir 'Goose.exe'
if (-not (Test-Path -LiteralPath (Join-Path $dir 'resources\app.asar') -PathType Leaf)) {
  throw 'Pass the extracted dist-windows folder, not the ZIP or a standalone EXE.'
}
if ((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ne '432b2fde411299a34eb0b400b57190bd8aa8eedf5f788bc4fc5f3c58a2d8757d') {
  throw 'Goose.exe does not match the official v1.63.0 Windows x64 ZIP.'
}
if (Get-Process -Name Goose -ErrorAction SilentlyContinue) {
  throw 'Close Goose using Quit (including the tray), then retry. Nothing has been stopped.'
}
$root = Join-Path $env:LOCALAPPDATA 'Goose-Official-Control-v1.63.0'
$appData = Join-Path $root 'electron'
$gooseRoot = Join-Path $root 'goose'
$oldRoot = [Environment]::GetEnvironmentVariable('GOOSE_PATH_ROOT','Process')
$oldLimit = [Environment]::GetEnvironmentVariable('GOOSE_CONTEXT_LIMIT','Process')
if (-not $PSBoundParameters.ContainsKey('ContextLimit') -and $oldLimit) {
  throw 'GOOSE_CONTEXT_LIMIT is already set in this shell. Use a clean shell for the baseline (no global settings are changed).'
}
try {
  [Environment]::SetEnvironmentVariable('GOOSE_PATH_ROOT',$gooseRoot,'Process')
  if ($PSBoundParameters.ContainsKey('ContextLimit')) {
    [Environment]::SetEnvironmentVariable('GOOSE_CONTEXT_LIMIT',[string]$ContextLimit,'Process')
  }
  $flag = '--user-data-dir="{0}"' -f $appData
  Start-Process -FilePath $exe -WorkingDirectory $dir -ArgumentList $flag
} finally {
  [Environment]::SetEnvironmentVariable('GOOSE_PATH_ROOT',$oldRoot,'Process')
  [Environment]::SetEnvironmentVariable('GOOSE_CONTEXT_LIMIT',$oldLimit,'Process')
}
